import type { Request, Response } from 'express';
import { ROLES, type SitioMapa } from '@platinum/shared';
import { BaseController, HttpError, type AuthUser } from '../../core';
import { getPrisma } from '../../core/data/prisma';

/**
 * Sitios para marcarlos en los mapas del sistema (A-217): RH y administradores (y el super administrador) ven todos; el supervisor,
 * solo los suyos. Los demás roles no tienen mapa (el guardia, el cliente y el C2 no entran aquí). Sin coordenadas no salen.
 */
export abstract class MapaSitiosRepository {
  /** `supervisorId` null = todos los sitios activos con coordenadas; con un id, solo los de ese supervisor. */
  abstract sitios(supervisorId: number | null): Promise<SitioMapa[]>;
}

export class PrismaMapaSitiosRepository extends MapaSitiosRepository {
  async sitios(supervisorId: number | null) {
    const filas = await getPrisma().sitio.findMany({
      where: {
        deletedAt: null,
        lat: { not: null },
        lng: { not: null },
        cliente: { deletedAt: null, estatus: 'activo' },
        ...(supervisorId !== null ? { supervisorId } : {}),
      },
      select: { id: true, nombre: true, lat: true, lng: true, radioM: true, cliente: { select: { nombreComercial: true } } },
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
    });
    return filas.map((s) => ({ id: s.id, nombre: s.nombre, cliente: s.cliente.nombreComercial, lat: Number(s.lat), lng: Number(s.lng), radioM: s.radioM }));
  }
}

/** Qué sitios ve esta persona en el mapa según su rol. */
export async function sitiosParaMapa(user: Pick<AuthUser, 'id' | 'rol'>, repo: MapaSitiosRepository): Promise<SitioMapa[]> {
  if (user.rol === ROLES.SUPERVISOR) return repo.sitios(user.id);
  if (user.rol === ROLES.ADMIN || user.rol === ROLES.RH) return repo.sitios(null);
  throw HttpError.forbidden('Tu rol no tiene mapa de sitios');
}

export class MapaSitiosController extends BaseController {
  constructor(private readonly repo: MapaSitiosRepository) {
    super();
  }

  listar = async (req: Request, res: Response) => this.ok(res, await sitiosParaMapa(this.currentUser(req), this.repo));
}
