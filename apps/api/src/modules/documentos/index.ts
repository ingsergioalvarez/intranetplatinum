import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  PERMISOS,
  ROLES,
  documentoCorregirSchema,
  documentoCrearSchema,
  documentoGuardarSchema,
  documentosQuerySchema,
  idParamSchema,
  type DocumentoCorregirData,
  type DocumentoCrearData,
  type DocumentoGuardarData,
  type DocumentosQuery,
  type IdParam,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  PrismaAuditLogger,
  authenticate,
  rateLimit,
  requirePermission,
  requireRoles,
  validate,
  type AppModule,
} from '../../core';
import { DocumentosRepository, PrismaDocumentosRepository } from './documentos.repository';
import { DocumentosService } from './documentos.service';

const verificarParams = z.object({ folio: z.string().trim().regex(/^DOC-\d{4}-\d{6}$/, 'Folio inválido') });
const verificarQuery = z.object({ c: z.string().trim().max(20).optional() });

class DocumentosController extends BaseController {
  constructor(private readonly service: DocumentosService) {
    super();
  }

  listar = async (req: Request, res: Response) =>
    this.paginated(res, await this.service.listar(this.query<DocumentosQuery>(req), this.currentUser(req)));

  crear = async (req: Request, res: Response) =>
    this.created(res, await this.service.crear(this.body<DocumentoCrearData>(req), this.accionCtx(req)));

  obtener = async (req: Request, res: Response) =>
    this.ok(res, await this.service.obtener(this.params<IdParam>(req).id, this.currentUser(req)));

  guardar = async (req: Request, res: Response) =>
    this.ok(res, await this.service.guardar(this.params<IdParam>(req).id, this.body<DocumentoGuardarData>(req), this.currentUser(req)));

  emitir = async (req: Request, res: Response) =>
    this.ok(res, await this.service.emitir(this.params<IdParam>(req).id, this.accionCtx(req)));

  corregir = async (req: Request, res: Response) =>
    this.created(
      res,
      await this.service.corregir(this.params<IdParam>(req).id, this.body<DocumentoCorregirData>(req), this.accionCtx(req)),
    );

  pdf = async (req: Request, res: Response) => {
    const f = await this.service.pdf(this.params<IdParam>(req).id, this.accionCtx(req));
    res
      .status(200)
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${f.nombre}"`,
        'Cache-Control': 'private, no-store',
      })
      .send(f.buffer);
  };

  verificar = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.verificar(this.params<{ folio: string }>(req).folio, this.query<{ c?: string }>(req).c),
    );
}

interface DocumentosModuleDeps {
  repo?: DocumentosRepository;
  audit?: AuditLogger;
}

/** Documentos membretados (A-91): cartas e informes escritos en el editor y emitidos en PDF con folio y QR. */
export function createDocumentosModule({
  repo = new PrismaDocumentosRepository(),
  audit = new PrismaAuditLogger(),
}: DocumentosModuleDeps = {}): AppModule {
  const c = new DocumentosController(new DocumentosService(repo, audit));
  const id = idParamSchema;
  const router = Router();

  // Verificación pública (QR del PDF): sin sesión, con límite de intentos.
  router.get(
    '/verificar/:folio',
    rateLimit({ windowMin: 1, max: 30 }),
    validate({ params: verificarParams, query: verificarQuery }),
    c.verificar,
  );

  router.use(authenticate, requireRoles(ROLES.ADMIN, ROLES.SUPERVISOR));
  router.get('/', requirePermission(PERMISOS.DOCUMENTOS_VER), validate({ query: documentosQuerySchema }), c.listar);
  router.post('/', requirePermission(PERMISOS.DOCUMENTOS_CREAR), validate({ body: documentoCrearSchema }), c.crear);
  router.get('/:id', requirePermission(PERMISOS.DOCUMENTOS_VER), validate({ params: id }), c.obtener);
  router.patch(
    '/:id',
    requirePermission(PERMISOS.DOCUMENTOS_CREAR),
    validate({ params: id, body: documentoGuardarSchema }),
    c.guardar,
  );
  router.post('/:id/emitir', requirePermission(PERMISOS.DOCUMENTOS_EMITIR), validate({ params: id }), c.emitir);
  router.post(
    '/:id/corregir',
    requirePermission(PERMISOS.DOCUMENTOS_EMITIR),
    validate({ params: id, body: documentoCorregirSchema }),
    c.corregir,
  );
  router.get('/:id/pdf', requirePermission(PERMISOS.DOCUMENTOS_VER), validate({ params: id }), c.pdf);

  return { name: 'documentos', basePath: 'documentos', router };
}

export const documentosModule = createDocumentosModule();
