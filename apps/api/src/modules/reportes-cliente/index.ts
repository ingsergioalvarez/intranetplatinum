import { Router, type Request, type Response } from 'express';
import {
  MAX_FOTOS_REPORTE,
  PERMISOS,
  atenderReporteClienteSchema,
  idParamSchema,
  reporteClienteCreateSchema,
  type AtenderReporteClienteData,
  type IdParam,
  type ReporteClienteCreateData,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  LocalStorageService,
  PrismaAuditLogger,
  StorageService,
  authenticate,
  requirePermission,
  uploadImages,
  validate,
  type AppModule,
} from '../../core';
import { atencionConPrisma, type AvisosAtencion } from '../avisos/atencion';
import { avisarConPrisma, type AvisarUsuarios } from '../avisos/avisar';
import { PrismaReportesClienteRepository, ReportesClienteRepository } from './reportesCliente.repository';
import { ReportesClienteService, type ArchivoSubido } from './reportesCliente.service';

const archivos = (req: Request) => (req.files as ArchivoSubido[] | undefined) ?? [];

class ReportesClienteController extends BaseController {
  constructor(private readonly service: ReportesClienteService) {
    super();
  }

  listar = async (req: Request, res: Response) => this.ok(res, await this.service.listar(this.currentUser(req)));

  opciones = async (req: Request, res: Response) => this.ok(res, await this.service.opciones(this.currentUser(req)));

  crear = async (req: Request, res: Response) =>
    this.created(
      res,
      await this.service.crear(this.currentUser(req), this.body<ReporteClienteCreateData>(req), this.accionCtx(req), archivos(req)),
    );

  atender = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.atender(
        this.params<IdParam>(req).id,
        this.currentUser(req),
        this.body<AtenderReporteClienteData>(req),
        this.accionCtx(req),
      ),
    );
}

export interface ReportesClienteDeps {
  repo?: ReportesClienteRepository;
  storage?: StorageService;
  audit?: AuditLogger;
  avisar?: AvisarUsuarios;
  atencion?: AvisosAtencion;
  hoy?: () => string;
  ahora?: () => Date;
}

/**
 * Reportes del cliente sobre el servicio o un guardia (A-59). El cliente los levanta; el supervisor del sitio y el
 * admin dueño del cliente los atienden. El guardia no tiene acceso.
 */
export function createReportesClienteModule({
  repo = new PrismaReportesClienteRepository(),
  storage = new LocalStorageService(),
  audit = new PrismaAuditLogger(),
  avisar = avisarConPrisma,
  atencion = atencionConPrisma,
  hoy,
  ahora,
}: ReportesClienteDeps = {}): AppModule {
  const c = new ReportesClienteController(new ReportesClienteService(repo, storage, audit, avisar, atencion, hoy, ahora));
  const router = Router();
  router.use(authenticate);
  router.get('/', requirePermission(PERMISOS.QUEJAS_VER), c.listar);
  router.get('/opciones', requirePermission(PERMISOS.QUEJAS_CREAR), c.opciones);
  // Las fotos llegan en el mismo formulario; el servicio limita a 5 (el tope de 10 es del lector de archivos).
  router.post(
    '/',
    requirePermission(PERMISOS.QUEJAS_CREAR),
    uploadImages.array('fotos', MAX_FOTOS_REPORTE),
    validate({ body: reporteClienteCreateSchema }),
    c.crear,
  );
  router.post(
    '/:id/atender',
    requirePermission(PERMISOS.QUEJAS_GESTIONAR),
    validate({ params: idParamSchema, body: atenderReporteClienteSchema }),
    c.atender,
  );
  return { name: 'reportes-cliente', basePath: 'reportes-cliente', router };
}

export const reportesClienteModule = createReportesClienteModule();
