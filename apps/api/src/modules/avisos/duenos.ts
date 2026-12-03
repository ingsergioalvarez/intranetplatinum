import { ROLES } from '@platinum/shared';
import { getPrisma } from '../../core/data/prisma';

/** De qué cosa se avisa. */
export interface ContextoDueno {
  guardiaId?: number | null;
  sitioId?: number | null;
  /** El permiso de la función de la que se avisa (A-168): le llega a quien lo tenga. Sin él, a todos los administradores. */
  permiso?: string | readonly string[];
}

/** Quienes trabajan por sus sitios y ya reciben los avisos por el sitio: no entran en el «aviso de oficina». */
const POR_SITIO = [ROLES.SUPERVISOR, ROLES.GUARDIA];

/**
 * El aviso de oficina (A-168): **quien tenga el permiso de la función**, sea del rol que sea (administradores, RH o un rol
 * nuevo). Cuenta lo que el rol da más lo que se le concedió a la persona, menos lo que se le quitó; el super administrador lo
 * tiene siempre (salvo que se le haya quitado). Los supervisores y los guardias no entran aquí: a ellos les llega por su sitio.
 * Con varios permisos, hay que tenerlos todos.
 */
export async function oficinaConPermiso(...permisos: string[]): Promise<number[]> {
  const tiene = (clave: string) => ({
    AND: [
      {
        OR: [
          { esSuperAdmin: true },
          { rol: { permisos: { some: { permiso: { clave } } } } },
          { permisosPersonales: { some: { concedido: true, permiso: { clave } } } },
        ],
      },
      { permisosPersonales: { none: { concedido: false, permiso: { clave } } } },
    ],
  });
  const rows = await getPrisma().usuario.findMany({
    where: { activo: true, deletedAt: null, rol: { clave: { notIn: POR_SITIO } }, AND: permisos.map(tiene) },
    select: { id: true },
  });
  return rows.map((u) => u.id);
}

/**
 * A quién le toca enterarse de algo en la oficina: con `permiso` en el contexto, a quien tenga ese permiso (A-168); sin él,
 * a todos los administradores activos (A-150). Lo demás del contexto se conserva para no tocar a quien llama.
 */
export async function adminsDe(contexto?: ContextoDueno): Promise<number[]> {
  if (contexto?.permiso) return oficinaConPermiso(...(typeof contexto.permiso === 'string' ? [contexto.permiso] : contexto.permiso));
  const activos = { activo: true, deletedAt: null, rol: { clave: ROLES.ADMIN } };
  return (await getPrisma().usuario.findMany({ where: activos, select: { id: true } })).map((u) => u.id);
}
