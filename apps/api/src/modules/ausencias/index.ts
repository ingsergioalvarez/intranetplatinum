import { Router, type Request, type Response } from 'express';
import {
  PERMISOS,
  ausenciaCreateSchema,
  cancelarAusenciaSchema,
  idParamSchema,
  resolverAusenciaSchema,
  vistaPreviaAusenciaQuerySchema,
  type AusenciaCreateData,
  type CancelarAusenciaInput,
  type IdParam,
  type ResolverAusenciaInput,
  type VistaPreviaAusenciaQuery,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  LocalStorageService,
  PrismaAuditLogger,
  StorageService,
  authenticate,
  requireAnyPermission,
  requirePermission,
  uploadImages,
  validate,
  type AppModule,
} from '../../core';
import { atencionConPrisma, type AvisosAtencion } from '../avisos/atencion';
import { avisarConPrisma, type AvisarUsuarios } from '../avisos/avisar';
import { bitacoraConPrisma, type RegistrarBitacora } from '../bitacora/registrar';
import { alcanceConPrisma, type AlcanceFn } from '../sitios/alcance';
import { AusenciasRepository, PrismaAusenciasRepository } from './ausencias.repository';
import { AusenciasService, type ArchivoComprobante } from './ausencias.service';

class AusenciasController extends BaseController {
  constructor(
    private readonly service: AusenciasService,
    /** Supervisor: solo sus guardias; admin: los de su cartera; super admin: sin límite. */
    private readonly alcanceDe: AlcanceFn,
  ) {
    super();
  }

  private alcance(req: Request) {
    return this.alcanceDe(this.currentUser(req));
  }

  listar = async (req: Request, res: Response) =>
    this.ok(res, await this.service.listar(this.currentUser(req), await this.alcance(req)));

  vistaPrevia = async (req: Request, res: Response) => {
    const q = this.query<VistaPreviaAusenciaQuery>(req);
    return this.ok(res, await this.service.vistaPrevia(q.usuarioId, q.desde, q.hasta, await this.alcance(req)));
  };

  crear = async (req: Request, res: Response) =>
    this.created(
      res,
      await this.service.crear(
        this.body<AusenciaCreateData>(req),
        req.file as ArchivoComprobante | undefined,
        this.currentUser(req),
        this.accionCtx(req),
        await this.alcance(req),
      ),
    );

  resolver = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.resolver(
        this.params<IdParam>(req).id,
        this.body<ResolverAusenciaInput>(req),
        this.accionCtx(req),
        await this.alcance(req),
      ),
    );

  cancelar = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.cancelar(
        this.params<IdParam>(req).id,
        this.body<CancelarAusenciaInput>(req),
        this.currentUser(req),
        this.accionCtx(req),
        await this.alcance(req),
      ),
    );
}

export interface AusenciasDeps {
  repo?: AusenciasRepository;
  storage?: StorageService;
  audit?: AuditLogger;
  avisar?: AvisarUsuarios;
  bitacora?: RegistrarBitacora;
  atencion?: AvisosAtencion;
  alcance?: AlcanceFn;
  hoy?: () => string;
  ahora?: () => Date;
}

/**
 * Ausencias justificadas por adelantado (A-43). El guardia pide la suya, el supervisor la de un guardia
 * suyo y el admin las registra o las aprueba.
 */
export function createAusenciasModule({
  repo = new PrismaAusenciasRepository(),
  storage = new LocalStorageService(),
  audit = new PrismaAuditLogger(),
  avisar = avisarConPrisma,
  bitacora = bitacoraConPrisma,
  atencion = atencionConPrisma,
  alcance = alcanceConPrisma,
  hoy,
  ahora,
}: AusenciasDeps = {}): AppModule {
  const c = new AusenciasController(new AusenciasService(repo, storage, audit, avisar, bitacora, atencion, hoy, ahora), alcance);
  const router = Router();
  router.use(authenticate);
  const usar = requirePermission(PERMISOS.AUSENCIAS_USAR);
  // Recursos Humanos las ve ya resueltas, sin pedir ni resolver (`ausencias.ver`, A-196).
  router.get('/', requireAnyPermission(PERMISOS.AUSENCIAS_USAR, PERMISOS.AUSENCIAS_VER), c.listar);
  router.get(
    '/vista-previa',
    usar,
    requirePermission(PERMISOS.ASISTENCIA_GESTIONAR),
    validate({ query: vistaPreviaAusenciaQuerySchema }),
    c.vistaPrevia,
  );
  // Comprobante opcional según el tipo: una sola foto; multer no hace nada si la petición no la trae.
  router.post('/', usar, uploadImages.single('foto'), validate({ body: ausenciaCreateSchema }), c.crear);
  router.post('/:id/resolver', usar, requirePermission(PERMISOS.AUSENCIAS_RESOLVER), validate({ params: idParamSchema, body: resolverAusenciaSchema }), c.resolver);
  router.post('/:id/cancelar', usar, validate({ params: idParamSchema, body: cancelarAusenciaSchema }), c.cancelar);
  return { name: 'ausencias', basePath: 'ausencias', router };
}

export const ausenciasModule = createAusenciasModule();
