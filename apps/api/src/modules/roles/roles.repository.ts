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

/** Acceso a la matriz rol-permiso (A-88). */
export abstract class RolesRepository {
  abstract listar(): Promise<RolFila[]>;
  /** Deja al rol exactamente con estos permisos. */
  abstract reemplazarPermisos(clave: Rol, permisos: string[]): Promise<void>;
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
