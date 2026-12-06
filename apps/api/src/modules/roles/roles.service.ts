import {
  PERMISOS_AGREGABLES,
  PERMISOS_BASE_POR_ROL,
  PERMISOS_POR_ROL,
  ROLES_EDITABLES,
  permisosDisponibles,
  permisosEfectivos,
  type Permiso,
  type PersonaPermisos,
  type PersonaPermisosFila,
  type Rol,
  type RolConPermisos,
} from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, type AccionCtx } from '../../core';
import type { PersonaFila, RolesRepository } from './roles.repository';

const ordenar = (a: readonly string[]) => [...a].sort();

/**
 * Roles y permisos (A-88). Cada rol parte de unos permisos **recomendados** (`PERMISOS_POR_ROL`), pero desde A-208 cualquier permiso
 * disponible para el rol se puede encender o apagar, también los que antes eran base; solo los de los puestos de guardia y cliente
 * son exclusivos de su rol. Solo el super administrador llega aquí (lo exige la ruta).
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

  /** Deja al rol exactamente con los permisos elegidos. */
  async guardar(clave: Rol, elegidos: string[], ctx: AccionCtx): Promise<RolConPermisos> {
    this.rolEditable(clave);
    const disponibles = permisosDisponibles(clave) as readonly string[];
    const fuera = elegidos.filter((p) => !disponibles.includes(p));
    if (fuera.length > 0) {
      throw HttpError.badRequest(`Este rol no puede tener: ${fuera.join(', ')}`, [{ path: 'permisos', message: 'Permiso no disponible para este rol' }]);
    }
    return this.aplicar(clave, [...new Set(elegidos)] as Permiso[], ctx, 'roles.permisos_editar');
  }

  /** Vuelve a los permisos de partida del rol. */
  async restablecer(clave: Rol, ctx: AccionCtx): Promise<RolConPermisos> {
    this.rolEditable(clave);
    return this.aplicar(clave, PERMISOS_POR_ROL[clave], ctx, 'roles.permisos_restablecer');
  }

  // ---------- Permisos por persona (A-156) ----------

  /**
   * Lo que trae la persona por su rol. Un super administrador (A-158) lo tiene todo menos lo de los puestos de guardia y
   * cliente: se muestra todo prendido y solo se le puede apagar.
   */
  private delRolDe(p: PersonaFila): string[] {
    return p.esSuperAdmin ? [...PERMISOS_AGREGABLES] : p.delRol;
  }

  private vistaPersona(p: PersonaFila): PersonaPermisos {
    const delRol = this.delRolDe(p);
    return {
      id: p.id,
      nombre: p.nombre,
      rol: p.rol,
      rolNombre: p.rolNombre,
      esSuperAdmin: p.esSuperAdmin,
      delRol: ordenar(delRol) as Permiso[],
      base: ordenar(PERMISOS_BASE_POR_ROL[p.rol]) as Permiso[],
      concedidos: ordenar(p.concedidos) as Permiso[],
      quitados: ordenar(p.quitados) as Permiso[],
      efectivos: ordenar(permisosEfectivos(delRol, p.concedidos, p.quitados)) as Permiso[],
    };
  }

  /** Las personas, con cuántos permisos distintos a su rol tiene cada una. */
  async personas(): Promise<PersonaPermisosFila[]> {
    return (await this.repo.personas()).map((p) => ({
      id: p.id,
      nombre: p.nombre,
      rol: p.rol,
      activo: p.activo,
      esSuperAdmin: p.esSuperAdmin,
      personalizados: p.concedidos.length + p.quitados.length,
    }));
  }

  private async personaOError(id: number): Promise<PersonaFila> {
    const p = await this.repo.persona(id);
    if (!p) throw HttpError.notFound('Persona no encontrada');
    return p;
  }

  async persona(id: number): Promise<PersonaPermisos> {
    return this.vistaPersona(await this.personaOError(id));
  }

  /**
   * Deja a la persona con estos ajustes sobre su rol. Se le puede AGREGAR cualquier permiso que su rol no traiga (menos los
   * de los puestos de guardia y cliente) y QUITAR cualquiera de los que trae su rol (base u opcional). Lo que ya trae el rol
   * al agregar, o lo que no trae al quitar, no se guarda.
   */
  async guardarPersona(id: number, concedidosPedidos: string[], quitadosPedidos: string[], ctx: AccionCtx): Promise<PersonaPermisos> {
    const actual = await this.personaOError(id);
    const delRol = new Set(this.delRolDe(actual));
    const agregables = new Set<string>(PERMISOS_AGREGABLES);

    // Un super administrador ya los tiene todos: no hay nada que agregarle, solo apagar (A-158).
    if (actual.esSuperAdmin && concedidosPedidos.length > 0) {
      throw HttpError.badRequest('A un super administrador solo se le pueden apagar permisos', [{ path: 'concedidos', message: 'Ya tiene todos' }]);
    }
    const noAgregables = concedidosPedidos.filter((p) => !agregables.has(p));
    if (noAgregables.length > 0) {
      throw HttpError.badRequest(`No se puede agregar: ${noAgregables.join(', ')}`, [{ path: 'concedidos', message: 'Permiso no disponible' }]);
    }
    const concedidos = ordenar([...new Set(concedidosPedidos)].filter((p) => !delRol.has(p)));
    const quitados = ordenar([...new Set(quitadosPedidos)].filter((p) => delRol.has(p)));

    const antes = { concedidos: actual.concedidos, quitados: actual.quitados };
    const cambio =
      JSON.stringify(ordenar(antes.concedidos)) !== JSON.stringify(concedidos) || JSON.stringify(ordenar(antes.quitados)) !== JSON.stringify(quitados);
    if (cambio) {
      await this.repo.reemplazarAjustes(id, concedidos, quitados);
      await this.audit.registrarAccion(ctx, 'roles.permisos_persona', 'usuarios', id, {
        persona: actual.nombre,
        rol: actual.rol,
        ...(actual.esSuperAdmin ? { superAdmin: true } : {}),
        antes: { concedidos: ordenar(antes.concedidos), quitados: ordenar(antes.quitados) },
        despues: { concedidos, quitados },
      });
    }
    return this.persona(id);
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
