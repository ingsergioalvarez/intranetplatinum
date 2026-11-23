import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import {
  PERMISOS,
  agregarSupervisorSchema,
  asignarZonasSchema,
  idParamSchema,
  supervisorDeZonaParamSchema,
  zonaSchema,
  type AgregarSupervisorInput,
  type AsignarZonasData,
  type IdParam,
  type ZonaData,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  HttpError,
  PrismaAuditLogger,
  authenticate,
  carteraDe,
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
      await this.service.vista(!!this.query<{ bajas?: string }>(req).bajas, alcance?.sitioIds ?? null, tienePermiso(usuario, PERMISOS.CLIENTES_VER), carteraDe(usuario)),
    );
  };

  catalogo = async (_req: Request, res: Response) => this.ok(res, await this.service.catalogo());

  supervisores = async (req: Request, res: Response) => this.ok(res, await this.service.supervisoresConZonas(carteraDe(this.currentUser(req))));

  asignar = async (req: Request, res: Response) =>
    this.ok(res, await this.service.asignarZonas(this.params<{ id: number }>(req).id, this.body<AsignarZonasData>(req).zonaIds, this.accionCtx(req), carteraDe(this.currentUser(req))));

  deZona = async (req: Request, res: Response) =>
    this.ok(res, await this.service.supervisoresDeZona(this.params<IdParam>(req).id, carteraDe(this.currentUser(req))));

  agregar = async (req: Request, res: Response) => {
    await this.service.agregarSupervisor(this.params<IdParam>(req).id, this.body<AgregarSupervisorInput & { usuarioId: number }>(req).usuarioId, this.accionCtx(req), carteraDe(this.currentUser(req)));
    return this.noContent(res);
  };

  quitar = async (req: Request, res: Response) => {
    const p = this.params<{ id: number; usuarioId: number }>(req);
    await this.service.quitarSupervisor(p.id, p.usuarioId, this.accionCtx(req), carteraDe(this.currentUser(req)));
    return this.noContent(res);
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

/** Deja pasar a quien tenga cualquiera de esos permisos (para lo que también se usa desde Usuarios). */
function algunPermiso(...permisos: string[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(HttpError.unauthorized());
    if (!permisos.some((p) => tienePermiso(req.user!, p))) return next(HttpError.forbidden());
    next();
  };
}

/**
 * Zonas donde checan supervisores y administradores (A-117): solo quien tiene `zonas.gestionar`. Las zonas de cada
 * supervisor (A-118) también se piden y se fijan desde Usuarios, al crear o editar a la persona.
 */
export function createZonasModule({
  repo = new PrismaZonasRepository(),
  audit = new PrismaAuditLogger(),
  alcance = alcanceConPrisma,
}: ZonasModuleDeps = {}): AppModule {
  const c = new ZonasController(new ZonasService(repo, audit), alcance);
  const gestionar = requirePermission(PERMISOS.ZONAS_GESTIONAR);
  const id = validate({ params: idParamSchema });

  // Lo que usa Usuarios al crear o editar a un supervisor: basta con poder crear o editar usuarios.
  const desdeUsuarios = algunPermiso(PERMISOS.ZONAS_GESTIONAR, PERMISOS.USUARIOS_CREAR, PERMISOS.USUARIOS_EDITAR);
  const verDesdeUsuarios = algunPermiso(PERMISOS.ZONAS_GESTIONAR, PERMISOS.USUARIOS_VER);

  const router = Router();
  router.use(authenticate);
  router.get('/', gestionar, validate({ query: filtroSchema }), c.list);
  router.post('/', gestionar, validate({ body: zonaSchema }), c.create);
  router.get('/catalogo', desdeUsuarios, c.catalogo);
  router.get('/supervisores', verDesdeUsuarios, c.supervisores);
  router.put('/supervisores/:id', desdeUsuarios, validate({ params: idParamSchema, body: asignarZonasSchema }), c.asignar);
  router.put('/:id', gestionar, validate({ params: idParamSchema, body: zonaSchema }), c.update);
  router.patch('/:id/baja', gestionar, id, c.baja);
  router.patch('/:id/reactivar', gestionar, id, c.reactivar);
  router.get('/:id/supervisores', gestionar, id, c.deZona);
  router.post('/:id/supervisores', gestionar, validate({ params: idParamSchema, body: agregarSupervisorSchema }), c.agregar);
  router.delete('/:id/supervisores/:usuarioId', gestionar, validate({ params: supervisorDeZonaParamSchema }), c.quitar);

  return { name: 'zonas', basePath: 'zonas', router };
}

export const zonasModule = createZonasModule();
