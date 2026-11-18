import {
  PERMISOS_BASE_POR_ROL,
  PERMISOS_OPCIONALES_POR_ROL,
  PERMISOS_POR_ROL,
  ROLES_EDITABLES,
  type Permiso,
  type Rol,
  type RolConPermisos,
} from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, type AccionCtx } from '../../core';
import type { RolesRepository } from './roles.repository';

const ordenar = (a: readonly string[]) => [...a].sort();

/**
 * Roles y permisos (A-88). Cada rol trae una **base** que no se puede quitar y unos permisos **opcionales** que se
 * encienden o apagan; lo demás no se puede conceder a ese rol. Solo el super administrador llega aquí (lo exige la ruta).
 */
export class RolesService extends BaseService {
  constructor(
    private readonly repo: RolesRepository,
    private readonly audit: AuditLogger,
  ) {
    super();
  }

  async listar(): Promise<RolConPermisos[]> {
    const filas = await this.repo.listar();
    return ROLES_EDITABLES.flatMap((clave) => {
      const f = filas.find((x) => x.clave === clave);
      return f ? [{ clave, nombre: f.nombre, personas: f.personas, activos: ordenar(f.activos) as Permiso[] }] : [];
    });
  }

  private rolEditable(clave: Rol) {
    if (!ROLES_EDITABLES.includes(clave)) throw HttpError.notFound('Rol no encontrado');
  }

  /** Deja al rol con su base más los opcionales elegidos. */
  async guardar(clave: Rol, opcionalesElegidos: string[], ctx: AccionCtx): Promise<RolConPermisos> {
    this.rolEditable(clave);
    const opcionales = PERMISOS_OPCIONALES_POR_ROL[clave] as readonly string[];
    const fuera = opcionalesElegidos.filter((p) => !opcionales.includes(p));
    if (fuera.length > 0) {
      throw HttpError.badRequest(`Este rol no puede tener: ${fuera.join(', ')}`, [{ path: 'permisos', message: 'Permiso no disponible para este rol' }]);
    }
    return this.aplicar(clave, [...PERMISOS_BASE_POR_ROL[clave], ...opcionalesElegidos] as Permiso[], ctx, 'roles.permisos_editar');
  }

  /** Vuelve a los permisos de partida del rol. */
  async restablecer(clave: Rol, ctx: AccionCtx): Promise<RolConPermisos> {
    this.rolEditable(clave);
    return this.aplicar(clave, PERMISOS_POR_ROL[clave], ctx, 'roles.permisos_restablecer');
  }

  private async aplicar(clave: Rol, nuevos: Permiso[], ctx: AccionCtx, accion: string): Promise<RolConPermisos> {
    const actual = (await this.listar()).find((r) => r.clave === clave);
    if (!actual) throw HttpError.notFound('Rol no encontrado');
    const antes = new Set<string>(actual.activos);
    const despues = new Set<string>(nuevos);
    const agregados = [...despues].filter((p) => !antes.has(p));
    const quitados = [...antes].filter((p) => !despues.has(p));
    if (agregados.length > 0 || quitados.length > 0) {
      await this.repo.reemplazarPermisos(clave, [...despues]);
      await this.audit.registrarAccion(ctx, accion, 'rol', 0, { rol: clave, agregados: ordenar(agregados), quitados: ordenar(quitados) });
    }
    const hoy = (await this.listar()).find((r) => r.clave === clave);
    return hoy ?? actual;
  }
}
