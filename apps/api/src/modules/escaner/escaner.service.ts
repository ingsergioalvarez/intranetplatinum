import { HttpError, tienePermiso, type AccionCtx, type AuditLogger, type AuthUser } from '../../core';
import { firmarPase, nivelEscaner } from './escaner.pase';

/** De dónde sale el nombre y el correo de quien entra (la sesión no los trae). */
export interface DatosDeUsuario {
  (usuarioId: number): Promise<{ nombre: string; email: string; activo: boolean } | null>;
}

export interface EscanerConfig {
  llavePrivada: string | undefined;
  issuer: string;
  /** Dirección de Escáner, sin diagonal al final. */
  url: string;
}

export type DestinoEscaner = 'app' | 'panel';

/** Entrar al Escáner PDR con la sesión de Platinum (A-171): arma la dirección con el pase firmado. */
export class EscanerService {
  constructor(
    private readonly config: EscanerConfig,
    private readonly datos: DatosDeUsuario,
    private readonly audit: AuditLogger,
    private readonly ahora: () => number = () => Date.now(),
  ) {}

  /** ¿Platinum ya puede firmar pases? Sin llave, el acceso a Escáner no está configurado. */
  get configurado() {
    return !!this.config.llavePrivada?.trim();
  }

  async pase(user: AuthUser, destino: DestinoEscaner | undefined, ctx: AccionCtx): Promise<{ url: string; nivel: 'inspector' | 'admin' }> {
    const nivel = nivelEscaner((p) => tienePermiso(user, p));
    if (!nivel) throw HttpError.forbidden('No tienes acceso al Escáner PDR');
    if (!this.configurado) throw new HttpError(503, 'ESCANER_NO_CONFIGURADO', 'El acceso al Escáner PDR aún no está configurado');
    const persona = await this.datos(user.id);
    if (!persona || !persona.activo) throw HttpError.forbidden('Tu usuario no está activo');

    const pase = firmarPase(this.config.llavePrivada!, this.config.issuer, { sub: String(user.id), name: persona.nombre, email: persona.email, nivel }, this.ahora());
    // El inspector solo usa la app; el administrador entra al panel salvo que se pida la app.
    const destinoFinal: DestinoEscaner = nivel === 'inspector' ? 'app' : (destino ?? 'panel');
    await this.audit.registrarAccion(ctx, 'escaner.entrar', 'usuarios', user.id, { nivel, destino: destinoFinal });
    return { url: `${this.config.url.replace(/\/+$/, '')}/entrar?pase=${encodeURIComponent(pase)}&destino=${destinoFinal}`, nivel };
  }
}
