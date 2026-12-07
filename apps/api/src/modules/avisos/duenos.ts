import { PERMISOS, ROLES } from '@platinum/shared';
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

/** Quien tiene el permiso: el de su rol o el que se le concedió, nunca el que se le quitó; el super administrador lo tiene siempre (salvo que se le quite). */
const tiene = (clave: string, incluirSuper: boolean) => ({
  AND: [
    {
      OR: [
        ...(incluirSuper ? [{ esSuperAdmin: true }] : []),
        { rol: { permisos: { some: { permiso: { clave } } } } },
        { permisosPersonales: { some: { concedido: true, permiso: { clave } } } },
      ],
    },
    { permisosPersonales: { none: { concedido: false, permiso: { clave } } } },
  ],
});

/**
 * El aviso de oficina (A-168, A-216): **quien tenga el permiso de la función**, sea del rol que sea (administradores, RH o un rol
 * nuevo). Cuenta lo que el rol da más lo que se le concedió a la persona, menos lo que se le quitó. Los supervisores y los guardias
 * no entran aquí: a ellos les llega por su sitio. Con varios permisos, hay que tenerlos todos.
 * El super administrador **no entra mientras haya alguien más con el permiso**: solo recibe el aviso cuando nadie más puede atenderlo,
 * para que no le llegue todo lo de la empresa (A-216).
 */
export async function oficinaConPermiso(...permisos: string[]): Promise<number[]> {
  const buscar = async (incluirSuper: boolean) =>
    (
      await getPrisma().usuario.findMany({
        where: {
          activo: true,
          deletedAt: null,
          rol: { clave: { notIn: POR_SITIO } },
          ...(incluirSuper ? {} : { esSuperAdmin: false }),
          AND: permisos.map((p) => tiene(p, incluirSuper)),
        },
        select: { id: true },
      })
    ).map((u) => u.id);
  const normales = await buscar(false);
  return normales.length > 0 ? normales : buscar(true);
}

/**
 * Quienes coordinan la cobertura de todos los sitios (A-222): tienen el permiso aunque su rol sea de supervisor (por eso no entran
 * en `oficinaConPermiso`). Se suman a los avisos de cobertura: turno sin cubrir, relevo que no llega y solicitudes de cobertura.
 */
export async function coordinadoresDeCobertura(): Promise<number[]> {
  return (
    await getPrisma().usuario.findMany({
      where: { activo: true, deletedAt: null, esSuperAdmin: false, AND: [tiene(PERMISOS.COBERTURAS_TODOS_LOS_SITIOS, false)] },
      select: { id: true },
    })
  ).map((u) => u.id);
}

/** Une dos listas de personas sin repetir. */
export const sinRepetir = (...listas: number[][]): number[] => [...new Set(listas.flat())];

/** De estas personas, a quiénes les corresponde de verdad ese permiso (el de su rol o el concedido, menos el quitado; el super administrador también cuenta). */
export async function conPermisoEntre(ids: number[], permiso: string): Promise<number[]> {
  if (ids.length === 0) return [];
  const filas = await getPrisma().usuario.findMany({
    where: { id: { in: ids }, activo: true, deletedAt: null, AND: [tiene(permiso, true)] },
    select: { id: true },
  });
  return filas.map((u) => u.id);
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
