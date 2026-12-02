import { Router, type Request, type Response } from 'express';
import {
  PERMISOS,
  copiarPlanSchema,
  diaQuerySchema,
  idParamSchema,
  moverPlanSchema,
  notaPlanSchema,
  panelQuerySchema,
  pasarDiaSchema,
  planQuerySchema,
  planSitioSchema,
  type CopiarPlanData,
  type DiaQuery,
  type IdParam,
  type MoverPlanData,
  type NotaPlanData,
  type PanelQuery,
  type PasarDiaData,
  type PlanSitioData,
} from '@platinum/shared';
import { AuditLogger, BaseController, PrismaAuditLogger, authenticate, requirePermission, validate, type AppModule } from '../../core';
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

  panel = async (req: Request, res: Response) => this.ok(res, await this.service.panel(this.query<PanelQuery>(req).fecha));

  pasarDia = async (req: Request, res: Response) => this.ok(res, await this.service.pasarDia(this.body<PasarDiaData>(req), this.accionCtx(req)));
}

interface RutasModuleDeps {
  repo?: RutasRepository;
  audit?: AuditLogger;
}

/** Planeación de rutas (A-131): solo quien tiene `rutas.gestionar`. */
export function createRutasModule({ repo = new PrismaRutasRepository(), audit = new PrismaAuditLogger() }: RutasModuleDeps = {}): AppModule {
  const c = new RutasController(new RutasService(repo, audit));
  const gestionar = requirePermission(PERMISOS.RUTAS_GESTIONAR);

  const router = Router();
  router.use(authenticate, gestionar);
  router.get('/personas', c.personas);
  router.get('/sitios', c.sitios);
  router.get('/semana', c.semana);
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
