import { Router, type Request, type RequestHandler, type Response } from 'express';
import { PERMISOS, idParamSchema, type IdParam } from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  HttpError,
  LocalStorageService,
  PrismaAuditLogger,
  StorageService,
  authenticate,
  tienePermiso,
  validate,
  type AppModule,
} from '../../core';
import { AdminRepository, PrismaAdminRepository } from './admin.repository';
import { AdminService } from './admin.service';

class AdminController extends BaseController {
  constructor(private readonly service: AdminService) {
    super();
  }

  historial = async (req: Request, res: Response) => {
    return this.ok(res, await this.service.historial(this.params<IdParam>(req).id, this.currentUser(req)));
  };

  historialSitio = async (req: Request, res: Response) =>
    this.ok(res, await this.service.historialSitio(this.params<IdParam>(req).id, this.currentUser(req)));

  historialCliente = async (req: Request, res: Response) =>
    this.ok(res, await this.service.historialCliente(this.params<IdParam>(req).id, this.currentUser(req)));

  eliminarSitio = async (req: Request, res: Response) => {
    await this.service.eliminarSitio(this.params<IdParam>(req).id, this.accionCtx(req));
    return this.noContent(res);
  };

  eliminarCliente = async (req: Request, res: Response) => {
    await this.service.eliminarCliente(this.params<IdParam>(req).id, this.accionCtx(req));
    return this.noContent(res);
  };

  eliminarUsuario = async (req: Request, res: Response) => {
    await this.service.eliminarUsuario(this.params<IdParam>(req).id, this.accionCtx(req));
    return this.noContent(res);
  };
}

interface AdminModuleDeps {
  repo?: AdminRepository;
  storage?: StorageService;
  audit?: AuditLogger;
}

/**
 * Eliminar definitivamente requiere su propio permiso (A-86, A-88): el super administrador lo tiene siempre y se puede
 * conceder al rol admin desde Roles y permisos.
 */
const puedeEliminar: RequestHandler = (req, _res, next) => {
  if (!tienePermiso(req.user!, PERMISOS.DATOS_ELIMINAR_DEFINITIVO)) {
    return next(HttpError.forbidden('No tienes permiso para eliminar definitivamente. Puedes dar de baja.'));
  }
  next();
};

/**
 * Eliminar usuarios, sitios y clientes definitivamente: lo hace quien tenga el permiso (el super admin siempre; el admin
 * solo si se le concede en Roles y permisos). Quien no lo tiene da de baja, que se puede revertir (A-86, A-88).
 */
export function createAdminModule({
  repo = new PrismaAdminRepository(),
  storage = new LocalStorageService(),
  audit = new PrismaAuditLogger(),
}: AdminModuleDeps = {}): AppModule {
  const c = new AdminController(new AdminService(repo, storage, audit));
  const id = validate({ params: idParamSchema });

  const router = Router();
  router.use(authenticate, puedeEliminar);
  router.get('/usuarios/:id/historial', id, c.historial);
  router.delete('/usuarios/:id', id, c.eliminarUsuario);
  // Sitios y clientes: borrado definitivo con su historial (DA-50).
  router.get('/sitios/:id/historial', id, c.historialSitio);
  router.delete('/sitios/:id', id, c.eliminarSitio);
  router.get('/clientes/:id/historial', id, c.historialCliente);
  router.delete('/clientes/:id', id, c.eliminarCliente);

  return { name: 'admin', basePath: 'admin', router };
}

export const adminModule = createAdminModule();
