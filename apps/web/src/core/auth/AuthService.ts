import { PIN_MAX_INTENTOS, type AuthSession, type CambiarPasswordInput, type LoginInput } from '@platinum/shared';
import { ApiError, api, queryClient, type ApiClient } from '../api';
import { useAuthStore } from './authStore';
import { registrarEsteCelular, soltarEsteCelularSiNoEstaGuardada } from '../push/vincular';
import { verificarPin } from './pinLocal';
import {
  actualizarPerfil,
  guardarPerfil as guardarTarjeta,
  guardarVerificador,
  perfilDeUsuario,
  perfilPorCorreo,
  registrarFalloLocal,
  type PerfilRapido,
} from './perfiles';
import { marcarEntradaSala } from './entradaSala';

const PERFIL = 'offline.perfil';

/**
 * Perfil de quien tiene la sesión abierta, para abrir Checar sin señal (AS2-01, A-157: todos los roles menos el cliente,
 * que no lo necesita). Las checadas se envían al volver la red.
 */
const guardarPerfil = (user: AuthSession['user']) => {
  try {
    if (user.rol !== 'cliente') localStorage.setItem(PERFIL, JSON.stringify(user));
    else localStorage.removeItem(PERFIL);
  } catch {
    // Sin almacenamiento: sin modo sin señal.
  }
};
const leerPerfil = (): AuthSession['user'] | null => {
  try {
    return JSON.parse(localStorage.getItem(PERFIL) ?? 'null');
  } catch {
    return null;
  }
};

/**
 * Sesión del lado del cliente. El access token vive en memoria (store) y el refresh token
 * en una cookie httpOnly que solo el backend lee (`/api/auth/*`).
 */
export class AuthService {
  private refreshing: Promise<boolean> | null = null;
  /** El último intento de renovar falló por falta de red (no porque la sesión expiró). */
  private sinRed = false;
  /**
   * Quien entró sin internet con su PIN (sin sesión real): el PIN se guarda solo en memoria para abrir la sesión de verdad
   * en cuanto vuelva la red y poder enviar lo que haya checado. Si se cierra la app, se vuelve a pedir.
   */
  private reautenticar: { perfil: PerfilRapido; pin: string } | null = null;

  constructor(private readonly http: ApiClient) {
    http.setRefreshSession(() => this.refresh());
  }

  async login(input: LoginInput) {
    // Si este celular ya tiene perfil rápido de ese correo, manda su clave para reutilizarlo (A-40).
    const previo = perfilPorCorreo(input.email);
    const sesion = await this.http.post<AuthSession>(
      '/auth/login',
      { ...input, ...(previo && { dispositivoToken: previo.token }) },
      { skipAuthRefresh: true },
    );
    this.recordarPerfil(sesion, previo);
    this.aplicar(sesion);
    // El perfil se guarda solo en este celular (A-157); el aviso de que se guardó va en la pantalla de crear el PIN.
    void this.asegurarPerfil();
    // La cuenta del C2 recibe el aviso de que su pantalla sonará con cada SOS (A-99).
    if (sesion.user.rol === 'c2') marcarEntradaSala();
    return sesion.user;
  }

  private perfilEnCurso: Promise<void> | null = null;

  /**
   * Guarda este celular para la persona en sesión, si todavía no lo tiene (A-157): todos menos el cliente. Varias llamadas
   * a la vez comparten una sola (si no, se crearían dos celulares).
   */
  asegurarPerfil(): Promise<void> {
    this.perfilEnCurso ??= (async () => {
      const user = useAuthStore.getState().user;
      if (!user || user.rol === 'cliente' || user.debeCambiarPassword || perfilDeUsuario(user.id)) return;
      await this.guardarPerfilEnEsteCelular().catch(() => undefined);
    })().finally(() => {
      this.perfilEnCurso = null;
    });
    return this.perfilEnCurso;
  }

  /** El primer PIN de este celular, justo al crear la contraseña (A-157): guarda el perfil si falta y no pide la contraseña. */
  async crearPinInicial(pin: string) {
    const user = useAuthStore.getState().user;
    if (!user) return;
    await this.asegurarPerfil();
    const perfil = perfilDeUsuario(user.id);
    if (!perfil) throw new Error('Este celular no pudo guardar tu perfil.');
    await this.http.put<void>(`/auth/dispositivos/${perfil.dispositivoId}/pin`, { pin });
    // Primero la copia para entrar sin internet; después el PIN queda activo.
    await guardarVerificador(user.id, pin);
    actualizarPerfil(user.id, { tienePin: true, bloqueado: false });
  }

  /** Guarda este celular para el usuario en sesión. */
  async guardarPerfilEnEsteCelular() {
    const user = useAuthStore.getState().user;
    if (!user) return;
    const d = await this.http.post<NonNullable<AuthSession['dispositivo']>>('/auth/dispositivos');
    if (!d.token) return;
    guardarTarjeta({
      usuarioId: user.id,
      nombre: user.nombre,
      email: user.email,
      rol: user.rol,
      dispositivoId: d.id,
      token: d.token,
      tienePin: false,
      bloqueado: false,
      usuario: user,
    });
    // Con el perfil guardado, este celular sigue recibiendo sus avisos aunque cierre sesión (A-77).
    void registrarEsteCelular().catch(() => undefined);
  }

  /** Entra con la tarjeta de un perfil guardado en este celular y su PIN (A-40). */
  async loginConPin(perfil: PerfilRapido, pin: string) {
    let sesion: AuthSession;
    try {
      sesion = await this.http.post<AuthSession>('/auth/perfil-rapido', { token: perfil.token, pin }, { skipAuthRefresh: true });
    } catch (e) {
      // Sin internet: el PIN se comprueba en el celular con la copia que guardó al escribirlo con señal (A-157).
      if (e instanceof ApiError && e.code === 'NETWORK_ERROR') return this.entrarSinConexion(perfil, pin);
      throw e;
    }
    this.reautenticar = null;
    actualizarPerfil(perfil.usuarioId, { tienePin: true, bloqueado: false, nombre: sesion.user.nombre, rol: sesion.user.rol });
    // Con el PIN bien escrito y señal, el celular guarda su copia para la próxima vez sin internet.
    await guardarVerificador(perfil.usuarioId, pin);
    this.aplicar(sesion);
    if (sesion.user.rol === 'c2') marcarEntradaSala();
    return sesion.user;
  }

  /** Entrada sin internet con el PIN de la tarjeta (A-157): sesión sin token, solo para Checar; se abre de verdad al volver la red. */
  private async entrarSinConexion(perfil: PerfilRapido, pin: string) {
    const { verificador, usuario } = perfil;
    if (!verificador || !usuario) throw ApiError.network();
    const bloqueo = 'Tu PIN se bloqueó. Entra con tu contraseña cuando tengas internet.';
    if (perfil.bloqueado || (perfil.intentosLocales ?? 0) >= PIN_MAX_INTENTOS) throw new ApiError(423, 'PIN_BLOCKED', bloqueo);
    if (!(await verificarPin(pin, verificador))) {
      const restantes = registrarFalloLocal(perfil.usuarioId);
      if (restantes === 0) throw new ApiError(423, 'PIN_BLOCKED', bloqueo);
      throw new ApiError(401, 'PIN_INVALID', `PIN incorrecto. Te quedan ${restantes} ${restantes === 1 ? 'intento' : 'intentos'}.`);
    }
    actualizarPerfil(perfil.usuarioId, { intentosLocales: 0 });
    this.reautenticar = { perfil, pin };
    guardarPerfil(usuario);
    useAuthStore.getState().setSession(usuario, '');
    return usuario;
  }

  /** El celular recuerda a la persona sin preguntar: guarda su tarjeta con el estado que dice el servidor. */
  private recordarPerfil(sesion: AuthSession, previo: PerfilRapido | undefined) {
    const d = sesion.dispositivo;
    const token = d?.token ?? previo?.token;
    if (!d || !token) return;
    guardarTarjeta({
      usuarioId: sesion.user.id,
      nombre: sesion.user.nombre,
      email: sesion.user.email,
      rol: sesion.user.rol,
      dispositivoId: d.id,
      token,
      tienePin: d.tienePin,
      bloqueado: false,
      usuario: sesion.user,
      // La copia del PIN para entrar sin internet se conserva al volver a entrar con contraseña.
      verificador: previo?.verificador,
    });
  }

  /** Cambia la contraseña propia; el servidor cierra las demás sesiones y entrega una nueva. */
  async cambiarPassword(input: CambiarPasswordInput) {
    const sesion = await this.http.post<AuthSession>('/auth/cambiar-password', input);
    this.aplicar(sesion);
    void this.asegurarPerfil();
    return sesion.user;
  }

  /** Renueva el access token con la cookie. Llamadas simultáneas comparten una sola petición. */
  refresh(): Promise<boolean> {
    this.refreshing ??= this.http
      .post<AuthSession>('/auth/refresh', undefined, { skipAuthRefresh: true })
      .then((sesion) => {
        this.aplicar(sesion);
        return true;
      })
      .catch(async (e) => {
        this.sinRed = e instanceof ApiError && e.code === 'NETWORK_ERROR';
        // Entró sin internet con su PIN y no hay sesión que renovar: con la red de vuelta, abre la sesión de verdad con él.
        if (!this.sinRed && this.reautenticar) {
          const { perfil, pin } = this.reautenticar;
          try {
            const sesion = await this.http.post<AuthSession>('/auth/perfil-rapido', { token: perfil.token, pin }, { skipAuthRefresh: true });
            this.reautenticar = null;
            this.aplicar(sesion);
            return true;
          } catch {
            return false;
          }
        }
        return false;
      })
      .finally(() => {
        this.refreshing = null;
      });
    return this.refreshing;
  }

  /** Al abrir la app: recupera la sesión si la cookie sigue vigente. */
  async restore() {
    const store = useAuthStore.getState();
    store.setRestoring(true);
    try {
      if (!(await this.refresh())) {
        // Sin señal al abrir: el guardia entra con su perfil guardado para poder checar; la sesión real
        // se renueva sola cuando vuelva la red (las checadas pendientes se envían entonces).
        const perfil = this.sinRed ? leerPerfil() : null;
        if (perfil) store.setSession(perfil, '');
        else store.clear();
      }
    } finally {
      store.setRestoring(false);
    }
  }

  /** Cierre voluntario: revoca la sesión en el servidor aunque falle la red, y limpia el cliente. */
  async logout() {
    // Si esta cuenta no tiene su perfil rápido en el celular, deja de recibir avisos aquí (A-77).
    await soltarEsteCelularSiNoEstaGuardada();
    try {
      await this.http.post('/auth/logout', undefined, { skipAuthRefresh: true });
    } catch {
      // Sin red: la cookie expira sola; la sesión local se cierra igual.
    }
    try {
      localStorage.removeItem(PERFIL);
    } catch {
      // Nada que limpiar.
    }
    this.reautenticar = null;
    useAuthStore.getState().logout();
    queryClient.clear();
  }

  /**
   * Otra cuenta quiere ver su aviso en este celular compartido (A-77): se cierra esta sesión, pero la pantalla de entrada
   * conserva el destino para abrirlo después (a diferencia de `logout`, que lo olvida).
   */
  async cambiarDeCuenta() {
    await soltarEsteCelularSiNoEstaGuardada();
    try {
      await this.http.post('/auth/logout', undefined, { skipAuthRefresh: true });
    } catch {
      // Sin red: la cookie expira sola; la sesión local se cierra igual.
    }
    try {
      localStorage.removeItem(PERFIL);
    } catch {
      // Nada que limpiar.
    }
    this.reautenticar = null;
    useAuthStore.getState().clear();
    queryClient.clear();
  }

  private aplicar({ user, accessToken }: AuthSession) {
    guardarPerfil(user);
    // La tarjeta lleva a la persona tal como la conoce la app (con sus permisos de ahora) para entrar sin internet.
    if (perfilDeUsuario(user.id)) actualizarPerfil(user.id, { usuario: user });
    useAuthStore.getState().setSession(user, accessToken);
  }
}

export const authService = new AuthService(api);
