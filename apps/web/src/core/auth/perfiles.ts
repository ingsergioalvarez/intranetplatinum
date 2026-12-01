import { PIN_MAX_INTENTOS, type Rol, type SessionUser } from '@platinum/shared';
import { crearVerificador, type VerificadorPin } from './pinLocal';

/**
 * Perfiles rápidos (A-40): el celular recuerda a quienes han entrado en él para mostrar sus
 * tarjetas en la pantalla de entrada. Guarda la clave propia del celular (el servidor solo conserva su
 * hash); sin el PIN o la contraseña esa clave no abre nada. Cerrar sesión no borra la tarjeta.
 */
export interface PerfilRapido {
  usuarioId: number;
  nombre: string;
  email: string;
  /** Rol, para distinguir las tarjetas en un celular compartido (las guardadas antes eran de guardias). */
  rol?: Rol;
  /** Id del celular en el servidor (para sincronizar su estado). */
  dispositivoId: number;
  token: string;
  tienePin: boolean;
  /** Bloqueado por PIN incorrecto: pide la contraseña (al entrar con ella se libera). */
  bloqueado: boolean;
  /** Copia codificada del PIN para comprobarlo sin internet (A-157). Falta hasta que se escribe el PIN con señal. */
  verificador?: VerificadorPin;
  /** La persona tal como la conoce la app, para abrir Checar sin internet con su PIN (A-157). */
  usuario?: SessionUser;
  /** Errores de PIN comprobados en el celular (sin internet); a los 5 se bloquea y pide la contraseña con internet. */
  intentosLocales?: number;
}

const CLAVE = 'auth.perfiles';
const EVENTO = 'auth:perfiles';

/** Las pantallas que muestran algo de las tarjetas (como el aviso "Crea un PIN") se actualizan al cambiar. */
const notificar = () => window.dispatchEvent(new Event(EVENTO));

export const alCambiarPerfiles = (fn: () => void) => {
  window.addEventListener(EVENTO, fn);
  return () => window.removeEventListener(EVENTO, fn);
};

function leer(): PerfilRapido[] {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function escribir(lista: PerfilRapido[]) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista));
  } catch {
    // Sin almacenamiento (modo privado): no hay tarjetas, se entra con contraseña.
  }
  notificar();
}

/** Tarjetas de este celular, la más reciente primero. */
export const perfilesGuardados = () => leer();

export const perfilPorCorreo = (email: string) =>
  leer().find((p) => p.email.toLowerCase() === email.trim().toLowerCase());

export const perfilDeUsuario = (usuarioId: number) => leer().find((p) => p.usuarioId === usuarioId);

/** Guarda o actualiza la tarjeta y la sube al primer lugar. */
export function guardarPerfil(perfil: PerfilRapido) {
  escribir([perfil, ...leer().filter((p) => p.usuarioId !== perfil.usuarioId)]);
}

export function actualizarPerfil(usuarioId: number, cambios: Partial<PerfilRapido>) {
  escribir(leer().map((p) => (p.usuarioId === usuarioId ? { ...p, ...cambios } : p)));
}

export function quitarPerfil(usuarioId: number) {
  escribir(leer().filter((p) => p.usuarioId !== usuarioId));
}

/** Guarda en la tarjeta la copia codificada del PIN para poder comprobarlo sin internet (A-157). */
export async function guardarVerificador(usuarioId: number, pin: string) {
  const verificador = await crearVerificador(pin);
  if (verificador) actualizarPerfil(usuarioId, { verificador, intentosLocales: 0 });
}

/** Un PIN mal escrito sin internet: devuelve cuántos intentos quedan (0 = bloqueado, pide la contraseña con internet). */
export function registrarFalloLocal(usuarioId: number): number {
  const intentos = (perfilDeUsuario(usuarioId)?.intentosLocales ?? 0) + 1;
  const restantes = Math.max(0, PIN_MAX_INTENTOS - intentos);
  actualizarPerfil(usuarioId, { intentosLocales: intentos, ...(restantes === 0 && { bloqueado: true }) });
  return restantes;
}
