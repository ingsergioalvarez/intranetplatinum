import { Router, type NextFunction, type Request, type Response } from 'express';
import { cargaLeerSchema, cargaSchema, type CargaInput } from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  HttpError,
  PrismaAuditLogger,
  authenticate,
  esSuperAdmin,
  uploadExcel,
  validate,
  type AppModule,
} from '../../core';
import { avisarConPrisma, type AvisarUsuarios } from '../avisos/avisar';
import { CargaRepository, PrismaCargaRepository } from './carga.repository';
import { CargaService } from './carga.service';

class CargaController extends BaseController {
  constructor(private readonly service: CargaService) {
    super();
  }

  /** Lee el Excel y lo revisa, sin guardar nada. */
  leer = async (req: Request, res: Response) => {
    if (!req.file) throw HttpError.badRequest('Datos inválidos', [{ path: 'archivo', message: 'Elige el archivo de Excel' }]);
    return this.ok(res, await this.service.leer(req.file.buffer, this.body<{ administradorId: number }>(req).administradorId));
  };

  /** Vuelve a revisar los datos ya corregidos en la tabla. */
  validar = async (req: Request, res: Response) => this.ok(res, await this.service.validar(this.body<CargaInput>(req)));

  cargar = async (req: Request, res: Response) => this.ok(res, await this.service.cargar(this.body<CargaInput>(req), this.accionCtx(req)));

  /** Excel con las filas que siguen con error. */
  errores = async (req: Request, res: Response) => this.ok(res, await this.service.errores(this.body<CargaInput>(req)));
}

interface CargaModuleDeps {
  repo?: CargaRepository;
  audit?: AuditLogger;
  avisar?: AvisarUsuarios;
}

/** Carga masiva de clientes, sitios, supervisores y guardias (A-126): solo el super administrador. */
export function createCargaModule({
  repo = new PrismaCargaRepository(),
  audit = new PrismaAuditLogger(),
  avisar = avisarConPrisma,
}: CargaModuleDeps = {}): AppModule {
  const c = new CargaController(new CargaService(repo, audit, avisar));
  const soloSuperAdmin = (req: Request, _res: Response, next: NextFunction) =>
    esSuperAdmin(req.user ?? {}) ? next() : next(HttpError.forbidden('Solo el super administrador puede cargar datos'));

  const router = Router();
  router.use(authenticate, soloSuperAdmin);
  router.post('/leer', uploadExcel.single('archivo'), validate({ body: cargaLeerSchema }), c.leer);
  router.post('/validar', validate({ body: cargaSchema }), c.validar);
  router.post('/cargar', validate({ body: cargaSchema }), c.cargar);
  router.post('/errores', validate({ body: cargaSchema }), c.errores);

  return { name: 'carga', basePath: 'carga', router };
}

export const cargaModule = createCargaModule();
