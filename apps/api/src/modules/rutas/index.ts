import { Router, type Request, type Response } from 'express';
import {
  PERMISOS,
  ajusteRutaSchema,
  calendarioQuerySchema,
  diaQuerySchema,
  idParamSchema,
  pasarDiaSchema,
  reglaRutaSchema,
  reglasQuerySchema,
  terminarReglaSchema,
  type AjusteRutaData,
  type CalendarioQuery,
  type DiaQuery,
  type IdParam,
  type PasarDiaData,
  type ReglaRutaData,
  type TerminarReglaData,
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

  reglas = async (req: Request, res: Response) => this.ok(res, await this.service.reglas(this.query<{ supervisorId: number }>(req).supervisorId));

  dia = async (req: Request, res: Response) => {
    const q = this.query<DiaQuery>(req);
    return this.ok(res, await this.service.dia(q.supervisorId, q.fecha));
  };

  calendario = async (req: Request, res: Response) => this.ok(res, await this.service.calendario(this.query<CalendarioQuery>(req)));

  crearRegla = async (req: Request, res: Response) => this.created(res, await this.service.crearRegla(this.body<ReglaRutaData>(req), this.accionCtx(req)));

  terminarRegla = async (req: Request, res: Response) => {
    await this.service.terminarRegla(this.params<IdParam>(req).id, this.body<TerminarReglaData>(req).fecha, this.accionCtx(req));
    return this.noContent(res);
  };

  ajustar = async (req: Request, res: Response) => this.ok(res, await this.service.ajustar(this.body<AjusteRutaData>(req), this.accionCtx(req)));

  pasarDia = async (req: Request, res: Response) => this.ok(res, await this.service.pasarDia(this.body<PasarDiaData>(req), this.accionCtx(req)));
}

interface RutasModuleDeps {
  repo?: RutasRepository;
  audit?: AuditLogger;
}

/** Planeación de rutas de supervisión (A-131): solo quien tiene `rutas.gestionar`. */
export function createRutasModule({ repo = new PrismaRutasRepository(), audit = new PrismaAuditLogger() }: RutasModuleDeps = {}): AppModule {
  const c = new RutasController(new RutasService(repo, audit));
  const gestionar = requirePermission(PERMISOS.RUTAS_GESTIONAR);

  const router = Router();
  router.use(authenticate, gestionar);
  router.get('/personas', c.personas);
  router.get('/sitios', c.sitios);
  router.get('/reglas', validate({ query: reglasQuerySchema }), c.reglas);
  router.get('/dia', validate({ query: diaQuerySchema }), c.dia);
  router.get('/calendario', validate({ query: calendarioQuerySchema }), c.calendario);
  router.post('/reglas', validate({ body: reglaRutaSchema }), c.crearRegla);
  router.patch('/reglas/:id/terminar', validate({ params: idParamSchema, body: terminarReglaSchema }), c.terminarRegla);
  router.post('/ajustes', validate({ body: ajusteRutaSchema }), c.ajustar);
  router.post('/pasar-dia', validate({ body: pasarDiaSchema }), c.pasarDia);

  return { name: 'rutas', basePath: 'rutas', router };
}

export const rutasModule = createRutasModule();
