import type { Rol } from '@platinum/shared';
import { getPrisma } from '../../core/data/prisma';

export interface RolFila {
  clave: Rol;
  nombre: string;
  /** Personas activas con este rol. */
  personas: number;
  /** Claves de los permisos que tiene hoy. */
  activos: string[];
}

/** Una persona con sus ajustes de permisos (A-156). */
export interface PersonaFila {
  id: number;
  nombre: string;
  rol: Rol;
  rolNombre: string;
  activo: boolean;
  /** Super administrador (A-158): lo pasa todo salvo lo que se le apague. */
  esSuperAdmin: boolean;
  /** Permisos que trae su rol hoy. */
  delRol: string[];
  concedidos: string[];
  quitados: string[];
}

/** Acceso a la matriz rol-permiso (A-88) y a los ajustes por persona (A-156). */
export abstract class RolesRepository {
  abstract listar(): Promise<RolFila[]>;
  /** Deja al rol exactamente con estos permisos. */
  abstract reemplazarPermisos(clave: Rol, permisos: string[]): Promise<void>;
  /** Personas (super administradores incluidos; sin las dadas de baja), con lo que se les ajustó. */
  abstract personas(): Promise<PersonaFila[]>;
  abstract persona(id: number): Promise<PersonaFila | null>;
  /** Deja a la persona exactamente con estos ajustes. */
  abstract reemplazarAjustes(usuarioId: number, concedidos: string[], quitados: string[]): Promise<void>;
}

export class PrismaRolesRepository extends RolesRepository {
  async listar() {
    const db = getPrisma();
    const [roles, personas] = await Promise.all([
      db.rol.findMany({ select: { id: true, clave: true, nombre: true, permisos: { select: { permiso: { select: { clave: true } } } } } }),
      db.usuario.groupBy({ by: ['rolId'], where: { deletedAt: null }, _count: { _all: true } }),
    ]);
    const porRol = new Map(personas.map((p) => [p.rolId, p._count._all]));
    return roles.map((r) => ({
      clave: r.clave as Rol,
      nombre: r.nombre,
      personas: porRol.get(r.id) ?? 0,
      activos: r.permisos.map((p) => p.permiso.clave).sort(),
    }));
  }

  private static readonly seleccionPersona = {
    id: true,
    nombre: true,
    activo: true,
    esSuperAdmin: true,
    rol: { select: { clave: true, nombre: true, permisos: { select: { permiso: { select: { clave: true } } } } } },
    permisosPersonales: { select: { concedido: true, permiso: { select: { clave: true } } } },
  } as const;

  private static aFila(u: {
    id: number;
    nombre: string;
    activo: boolean;
    esSuperAdmin: boolean;
    rol: { clave: string; nombre: string; permisos: { permiso: { clave: string } }[] };
    permisosPersonales: { concedido: boolean; permiso: { clave: string } }[];
  }): PersonaFila {
    return {
      id: u.id,
      nombre: u.nombre,
      rol: u.rol.clave as Rol,
      rolNombre: u.rol.nombre,
      activo: u.activo,
      esSuperAdmin: u.esSuperAdmin,
      delRol: u.rol.permisos.map((p) => p.permiso.clave).sort(),
      concedidos: u.permisosPersonales.filter((x) => x.concedido).map((x) => x.permiso.clave).sort(),
      quitados: u.permisosPersonales.filter((x) => !x.concedido).map((x) => x.permiso.clave).sort(),
    };
  }

  async personas() {
    const filas = await getPrisma().usuario.findMany({
      where: { deletedAt: null },
      select: PrismaRolesRepository.seleccionPersona,
      orderBy: { nombre: 'asc' },
    });
    return filas.map(PrismaRolesRepository.aFila);
  }

  async persona(id: number) {
    const u = await getPrisma().usuario.findFirst({
      where: { id, deletedAt: null },
      select: PrismaRolesRepository.seleccionPersona,
    });
    return u ? PrismaRolesRepository.aFila(u) : null;
  }

  async reemplazarAjustes(usuarioId: number, concedidos: string[], quitados: string[]) {
    await getPrisma().$transaction(async (tx) => {
      const ids = await tx.permiso.findMany({ where: { clave: { in: [...concedidos, ...quitados] } }, select: { id: true, clave: true } });
      const porClave = new Map(ids.map((p) => [p.clave, p.id]));
      await tx.usuarioPermiso.deleteMany({ where: { usuarioId } });
      await tx.usuarioPermiso.createMany({
        data: [
          ...concedidos.filter((c) => porClave.has(c)).map((c) => ({ usuarioId, permisoId: porClave.get(c)!, concedido: true })),
          ...quitados.filter((c) => porClave.has(c)).map((c) => ({ usuarioId, permisoId: porClave.get(c)!, concedido: false })),
        ],
      });
    });
  }

  async reemplazarPermisos(clave: Rol, permisos: string[]) {
    const db = getPrisma();
    await db.$transaction(async (tx) => {
      const rol = await tx.rol.findUniqueOrThrow({ where: { clave }, select: { id: true } });
      const ids = await tx.permiso.findMany({ where: { clave: { in: permisos } }, select: { id: true } });
      await tx.rolPermiso.deleteMany({ where: { rolId: rol.id } });
      await tx.rolPermiso.createMany({ data: ids.map((p) => ({ rolId: rol.id, permisoId: p.id })) });
    });
  }
}
