import type { HistorialCliente, HistorialSitio, HistorialUsuario } from '@platinum/shared';
import {
  AuditLogger,
  BaseService,
  HttpError,
  StorageService,
  carteraDe,
  type AccionCtx,
  type AuthUser,
} from '../../core';
import type { AdminRepository } from './admin.repository';

/** Acciones exclusivas del administrador. */
export class AdminService extends BaseService {
  constructor(
    private readonly repo: AdminRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditLogger,
  ) {
    super();
  }

  /** Lo que se perdería al eliminar al usuario (para mostrarlo en la confirmación). */
  async historial(id: number, actor: AuthUser): Promise<HistorialUsuario> {
    await this.usuario(id, actor);
    return this.repo.historial(id);
  }

  /**
   * Elimina definitivamente al usuario con todo su historial (marcas, rostros, reportes...).
   * Pensado para limpiar cuentas de prueba; para personal real se usa "Dar de baja".
   */
  async eliminarUsuario(id: number, ctx: AccionCtx): Promise<void> {
    if (id === ctx.actorId) throw HttpError.badRequest('No puedes eliminar tu propia cuenta');
    const usuario = await this.usuario(id, ctx.actor!);
    if (
      usuario.rol === 'admin' &&
      usuario.activo &&
      !usuario.deletedAt &&
      (await this.repo.adminsActivos()) <= 1
    ) {
      throw HttpError.conflict('No se puede eliminar al único administrador activo');
    }
    // El cliente siempre conserva al menos un acceso a la intranet (A-101).
    if (usuario.rol === 'cliente' && usuario.clienteId && usuario.activo && !usuario.deletedAt && (await this.repo.accesosActivosDe(usuario.clienteId)) <= 1) {
      throw HttpError.conflict('Es el único acceso de su cliente. Da acceso a otro contacto del cliente primero.');
    }
    const historial = await this.repo.historial(id);
    const archivos = await this.repo.eliminarUsuario(id);
    await Promise.all(archivos.map((a) => this.storage.eliminar(a).catch(() => undefined)));
    await this.audit.registrarAccion(ctx, 'usuarios.eliminar_definitivo', 'usuarios', id, {
      nombre: usuario.nombre,
      email: usuario.email,
      rol: usuario.rol,
      ...historial,
      archivos: archivos.length,
    });
    this.log('Usuario eliminado definitivamente', { id, email: usuario.email });
  }

  /** Un admin solo toca a los suyos; nadie borra al super admin ni toca a otro admin (A-65). */
  private async usuario(id: number, actor: AuthUser) {
    const u = await this.repo.findUsuario(id);
    if (!u) throw HttpError.notFound('Usuario no encontrado');
    const cartera = carteraDe(actor);
    if (cartera !== undefined && u.propietarioId !== cartera) throw HttpError.notFound('Usuario no encontrado');
    if (u.esSuperAdmin && u.id !== actor.id) throw HttpError.forbidden('Nadie más puede modificar la cuenta del super admin');
    return u;
  }

  /** Un admin solo toca lo de sus clientes (A-65). */
  private exigirDueno(propietarioId: number | null | undefined, actor: AuthUser, que: string) {
    const cartera = carteraDe(actor);
    if (cartera !== undefined && (propietarioId ?? null) !== cartera) throw HttpError.notFound(`${que} no encontrado`);
  }

  // ---------- Sitios y clientes (DA-50) ----------

  async historialSitio(id: number, actor: AuthUser): Promise<HistorialSitio> {
    await this.sitio(id, actor);
    return this.repo.historialSitio(id);
  }

  async historialCliente(id: number, actor: AuthUser): Promise<HistorialCliente> {
    await this.cliente(id, actor);
    return this.repo.historialCliente(id);
  }

  /**
   * Elimina definitivamente el sitio con su historial (asignaciones, checadas, reportes...). Pensado
   * para limpiar pruebas o errores de captura; para un sitio que dejó de atenderse se usa "Dar de baja".
   */
  async eliminarSitio(id: number, ctx: AccionCtx): Promise<void> {
    const sitio = await this.sitio(id, ctx.actor!);
    const historial = await this.repo.historialSitio(id);
    const archivos = await this.repo.eliminarSitio(id);
    await this.borrarArchivos(archivos);
    await this.audit.registrarAccion(ctx, 'sitios.eliminar_definitivo', 'sitios', id, {
      nombre: sitio.nombre,
      clienteId: sitio.clienteId,
      ...historial,
      archivos: archivos.length,
    });
    this.log('Sitio eliminado definitivamente', { id, nombre: sitio.nombre });
  }

  /** Elimina definitivamente al cliente con todos sus sitios, reportes y contactos. */
  async eliminarCliente(id: number, ctx: AccionCtx): Promise<void> {
    const cliente = await this.cliente(id, ctx.actor!);
    const historial = await this.repo.historialCliente(id);
    const archivos = await this.repo.eliminarCliente(id);
    await this.borrarArchivos(archivos);
    await this.audit.registrarAccion(ctx, 'clientes.eliminar_definitivo', 'clientes', id, {
      nombre: cliente.nombre,
      ...historial,
      archivos: archivos.length,
    });
    this.log('Cliente eliminado definitivamente', { id, nombre: cliente.nombre });
  }

  private borrarArchivos(archivos: string[]) {
    return Promise.all(archivos.map((a) => this.storage.eliminar(a).catch(() => undefined)));
  }

  private async sitio(id: number, actor: AuthUser) {
    const s = await this.repo.findSitio(id);
    if (!s) throw HttpError.notFound('Sitio no encontrado');
    this.exigirDueno(s.propietarioId, actor, 'Sitio');
    return s;
  }

  private async cliente(id: number, actor: AuthUser) {
    const c = await this.repo.findCliente(id);
    if (!c) throw HttpError.notFound('Cliente no encontrado');
    this.exigirDueno(c.propietarioId, actor, 'Cliente');
    return c;
  }
}
