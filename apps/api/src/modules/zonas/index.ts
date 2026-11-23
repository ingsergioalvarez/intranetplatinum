import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { PERMISOS, idParamSchema, zonaSchema, type IdParam, type ZonaData } from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  PrismaAuditLogger,
  authenticate,
  requirePermission,
  tienePermiso,
  validate,
  type AppModule,
} from '../../core';
import { alcanceConPrisma, type AlcanceFn } from '../sitios/alcance';
import { PrismaZonasRepository, ZonasRepository } from './zonas.repository';
import { ZonasService } from './zonas.service';

const filtroSchema = z.object({ bajas: z.enum(['1', 'true']).optional() });

class ZonasController extends BaseController {
  constructor(
    private readonly service: ZonasService,
    /** Un admin de cartera solo ve en el mapa los sitios de sus clientes. */
    private readonly alcanceDe: AlcanceFn,
  ) {
    super();
  }

  list = async (req: Request, res: Response) => {
    const alcance = await this.alcanceDe(this.currentUser(req));
    const usuario = this.currentUser(req);
    return this.ok(
      res,
      await this.service.vista(!!this.query<{ bajas?: string }>(req).bajas, alcance?.sitioIds ?? null, tienePermiso(usuario, PERMISOS.CLIENTES_VER)),
    );
  };

  create = async (req: Request, res: Response) => this.created(res, await this.service.crear(this.body<ZonaData>(req), this.accionCtx(req)));

  update = async (req: Request, res: Response) =>
    this.ok(res, await this.service.actualizar(this.params<IdParam>(req).id, this.body<ZonaData>(req), this.accionCtx(req)));

  baja = async (req: Request, res: Response) => {
    await this.service.darDeBaja(this.params<IdParam>(req).id, this.accionCtx(req));
    return this.noContent(res);
  };

  reactivar = async (req: Request, res: Response) => {
    await this.service.reactivar(this.params<IdParam>(req).id, this.accionCtx(req));
    return this.noContent(res);
  };
}

interface ZonasModuleDeps {
  repo?: ZonasRepository;
  audit?: AuditLogger;
  alcance?: AlcanceFn;
}

/** Zonas donde checan supervisores y administradores (A-117): solo quien tiene `zonas.gestionar`. */
export function createZonasModule({
  repo = new PrismaZonasRepository(),
  audit = new PrismaAuditLogger(),
  alcance = alcanceConPrisma,
}: ZonasModuleDeps = {}): AppModule {
  const c = new ZonasController(new ZonasService(repo, audit), alcance);
  const gestionar = requirePermission(PERMISOS.ZONAS_GESTIONAR);
  const id = validate({ params: idParamSchema });

  const router = Router();
  router.use(authenticate, gestionar);
  router.get('/', validate({ query: filtroSchema }), c.list);
  router.post('/', validate({ body: zonaSchema }), c.create);
  router.put('/:id', validate({ params: idParamSchema, body: zonaSchema }), c.update);
  router.patch('/:id/baja', id, c.baja);
  router.patch('/:id/reactivar', id, c.reactivar);

  return { name: 'zonas', basePath: 'zonas', router };
}

export const zonasModule = createZonasModule();
