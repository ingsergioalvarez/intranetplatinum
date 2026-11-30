import { ROLES } from '@platinum/shared';
import { getPrisma } from '../../core/data/prisma';

/** De qué cosa se avisa. Desde A-150 ya no importa: les toca a todos los administradores. */
export interface ContextoDueno {
  guardiaId?: number | null;
  sitioId?: number | null;
}

/**
 * Administradores a los que les toca enterarse de algo (A-65, A-150): **todos** los administradores activos, incluidos los
 * super administradores. Antes era solo el dueño del guardia y el del cliente del sitio; sin carteras, todo les llega a todos.
 * El contexto se conserva para no tocar a quien llama, pero ya no filtra.
 */
export async function adminsDe(_contexto?: ContextoDueno): Promise<number[]> {
  const activos = { activo: true, deletedAt: null, rol: { clave: ROLES.ADMIN } };
  return (await getPrisma().usuario.findMany({ where: activos, select: { id: true } })).map((u) => u.id);
}
