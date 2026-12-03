import { Router, type Request, type Response } from 'express';
import {
  PERMISOS,
  cercanosQuerySchema,
  copiarPlanSchema,
  cumplimientoQuerySchema,
  diaQuerySchema,
  idParamSchema,
  llegadaCreateSchema,
  moverPlanSchema,
  notaPlanSchema,
  panelQuerySchema,
  pasarDiaSchema,
  planQuerySchema,
  planSitioSchema,
  revisarLlegadaSchema,
  visitaExtraCreateSchema,
  type CercanosQuery,
  type CopiarPlanData,
  type CumplimientoQuery,
  type DiaQuery,
  type IdParam,
  type LlegadaCreateData,
  type MoverPlanData,
  type NotaPlanData,
  type PanelQuery,
  type PasarDiaData,
  type PlanSitioData,
  type RevisarLlegadaData,
  type VisitaExtraCreateData,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  LocalStorageService,
  PrismaAuditLogger,
  StorageService,
  authenticate,
  requestContext,
  requirePermission,
  uploadImages,
  validate,
  type AppModule,
} from '../../core';
import { avisarConPrisma, type AvisarUsuarios } from '../avisos/avisar';
import { adminsDe } from '../avisos/duenos';
import { PrismaRutasRepository, RutasRepository } from './rutas.repository';
import { RutasService } from './rutas.service';

class RutasController extends BaseController {
  constructor(private readonly service: RutasService) {
    super();
  }

  personas = async (_req: Request, res: Response) => this.ok(res, await this.service.personas());

  sitios = async (_req: Request, res: Response) => this.ok(res, await this.service.sitios());

  plan = async (req: Request, res: Response) => this.ok(res, await this.service.plan(this.query<{ supervisorId: number }>(req).supervisorId));

  agregarAlPlan = async (req: Request, res: Response) => this.created(res, await this.service.agregarAlPlan(this.body<PlanSitioData>(req), this.accionCtx(req)));

  quitarDelPlan = async (req: Request, res: Response) => this.ok(res, await this.service.quitarDelPlan(this.params<IdParam>(req).id, this.accionCtx(req)));

  notaDelPlan = async (req: Request, res: Response) =>
    this.ok(res, await this.service.notaDelPlan(this.params<IdParam>(req).id, this.body<NotaPlanData>(req).nota, this.accionCtx(req)));

  moverEnPlan = async (req: Request, res: Response) =>
    this.ok(res, await this.service.moverEnPlan(this.params<IdParam>(req).id, this.body<MoverPlanData>(req).direccion, this.accionCtx(req)));

  copiarPlan = async (req: Request, res: Response) => this.ok(res, await this.service.copiarPlan(this.body<CopiarPlanData>(req), this.accionCtx(req)));

  dia = async (req: Request, res: Response) => {
    const q = this.query<DiaQuery>(req);
    return this.ok(res, await this.service.dia(q.supervisorId, q.fecha));
  };

  semana = async (_req: Request, res: Response) => this.ok(res, await this.service.semana());

  cumplimiento = async (req: Request, res: Response) => {
    const q = this.query<CumplimientoQuery>(req);
    this.ok(res, await this.service.cumplimiento(q.desde, q.hasta, q.supervisorId));
  };
  panel = async (req: Request, res: Response) => this.ok(res, await this.service.panel(this.query<PanelQuery>(req).fecha));

  pasarDia = async (req: Request, res: Response) => this.ok(res, await this.service.pasarDia(this.body<PasarDiaData>(req), this.accionCtx(req)));

  // Mi ruta y marcar llegada (A-132): quien recorre sitios.
  miRuta = async (req: Request, res: Response) => this.ok(res, await this.service.miRuta(this.currentUser(req).id));

  sitiosVisita = async (_req: Request, res: Response) => this.ok(res, await this.service.sitiosVisita());

  porRevisar = async (_req: Request, res: Response) => this.ok(res, await this.service.porRevisar());

  revisarLlegada = async (req: Request, res: Response) =>
    this.ok(res, await this.service.revisarLlegada(this.params<IdParam>(req).id, this.body<RevisarLlegadaData>(req), this.accionCtx(req)));

  cercanos = async (req: Request, res: Response) => {
    const q = this.query<CercanosQuery>(req);
    return this.ok(res, await this.service.cercanos(q.lat, q.lng));
  };

  marcarLlegada = async (req: Request, res: Response) =>
    this.created(res, await this.service.marcarLlegada(this.currentUser(req).id, this.body<LlegadaCreateData>(req), req.file, requestContext(req)));

  visitaExtra = async (req: Request, res: Response) =>
    this.created(res, await this.service.visitaExtra(this.currentUser(req).id, this.body<VisitaExtraCreateData>(req), req.file, requestContext(req)));
}

interface RutasModuleDeps {
  repo?: RutasRepository;
  audit?: AuditLogger;
  storage?: StorageService;
  avisar?: AvisarUsuarios;
  /** Administradores a quienes avisar de una visita extra (en pruebas, los que se indiquen). */
  admins?: () => Promise<number[]>;
  ahora?: () => Date;
  /** Cuánto se juntan los cambios de ruta en un aviso (60 s; 0 = de inmediato). */
  ventanaAvisoMs?: number;
}

/**
 * Rutas de supervisión: la planeación (A-131) es de quien tiene `rutas.gestionar`; «Mi ruta», marcar la llegada y la visita
 * extra (A-132), de quien tiene `rutas.hacer`.
 */
export function createRutasModule({
  repo = new PrismaRutasRepository(),
  audit = new PrismaAuditLogger(),
  storage = new LocalStorageService(),
  avisar = avisarConPrisma,
  admins = () => adminsDe({ permiso: PERMISOS.RUTAS_GESTIONAR }),
  ahora,
  ventanaAvisoMs,
}: RutasModuleDeps = {}): AppModule {
  const c = new RutasController(new RutasService(repo, audit, storage, avisar, admins, ahora, ventanaAvisoMs));
  const gestionar = requirePermission(PERMISOS.RUTAS_GESTIONAR);
  const hacer = requirePermission(PERMISOS.RUTAS_HACER);
  const foto = uploadImages.single('foto');

  const router = Router();
  router.use(authenticate);
  // Quien recorre sitios (A-132).
  router.get('/mi-ruta', hacer, c.miRuta);
  router.get('/cercanos', hacer, validate({ query: cercanosQuerySchema }), c.cercanos);
  router.get('/sitios-visita', hacer, c.sitiosVisita);
  router.post('/llegadas', hacer, foto, validate({ body: llegadaCreateSchema }), c.marcarLlegada);
  router.post('/visitas-extra', hacer, foto, validate({ body: visitaExtraCreateSchema }), c.visitaExtra);
  // Quien planea (A-131).
  router.use(gestionar);
  router.get('/personas', c.personas);
  router.get('/sitios', c.sitios);
  router.get('/semana', c.semana);
  router.get('/por-revisar', c.porRevisar);
  router.post('/llegadas/:id/revision', validate({ params: idParamSchema, body: revisarLlegadaSchema }), c.revisarLlegada);
  router.get('/cumplimiento', validate({ query: cumplimientoQuerySchema }), c.cumplimiento);
  router.get('/panel', validate({ query: panelQuerySchema }), c.panel);
  router.get('/dia', validate({ query: diaQuerySchema }), c.dia);
  router.get('/plan', validate({ query: planQuerySchema }), c.plan);
  router.post('/plan', validate({ body: planSitioSchema }), c.agregarAlPlan);
  router.post('/plan/copiar', validate({ body: copiarPlanSchema }), c.copiarPlan);
  router.delete('/plan/:id', validate({ params: idParamSchema }), c.quitarDelPlan);
  router.patch('/plan/:id/nota', validate({ params: idParamSchema, body: notaPlanSchema }), c.notaDelPlan);
  router.patch('/plan/:id/mover', validate({ params: idParamSchema, body: moverPlanSchema }), c.moverEnPlan);
  router.post('/pasar-dia', validate({ body: pasarDiaSchema }), c.pasarDia);

  return { name: 'rutas', basePath: 'rutas', router };
}

export const rutasModule = createRutasModule();
