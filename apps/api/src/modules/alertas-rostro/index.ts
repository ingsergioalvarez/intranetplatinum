import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { PERMISOS, alertasRostroQuerySchema, type AlertasRostroQuery } from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  PrismaAuditLogger,
  authenticate,
  requestContext,
  requirePermission,
  validate,
  type AppModule,
} from '../../core';
import { AlertasRostroRepository, PrismaAlertasRostroRepository } from './alertas-rostro.repository';
import { AlertasRostroService } from './alertas-rostro.service';

const usuarioParam = z.object({ usuarioId: z.coerce.number().int().positive() });

class AlertasRostroController extends BaseController {
  constructor(private readonly service: AlertasRostroService) {
    super();
  }

  lista = async (req: Request, res: Response) => this.ok(res, await this.service.lista(this.query<AlertasRostroQuery>(req)));

  detalle = async (req: Request, res: Response) => this.ok(res, await this.service.detalle(this.params<{ usuarioId: number }>(req).usuarioId));

  revisar = async (req: Request, res: Response) => {
    await this.service.marcarRevisadas(this.params<{ usuarioId: number }>(req).usuarioId, this.currentUser(req).id, requestContext(req));
    return this.noContent(res);
  };
}

export interface AlertasRostroDeps {
  repo?: AlertasRostroRepository;
  audit?: AuditLogger;
  ahora?: () => Date;
}

/**
 * Alertas de rostro para Recursos Humanos (A-195): `GET /api/alertas-rostro` (personas con checadas con «Verificación baja» o
 * «Posible pantalla» sin revisar), `GET /:usuarioId` (sus checadas con foto) y `POST /:usuarioId/revisar` (marcarlas revisadas).
 * Solo quien puede ver el perfil de las personas (RH y administradores); el supervisor no.
 */
export function createAlertasRostroModule({
  repo = new PrismaAlertasRostroRepository(),
  audit = new PrismaAuditLogger(),
  ahora,
}: AlertasRostroDeps = {}): AppModule {
  const c = new AlertasRostroController(new AlertasRostroService(repo, audit, ahora));
  const router = Router();
  router.use(authenticate);
  router.get('/', requirePermission(PERMISOS.USUARIOS_PERFIL), validate({ query: alertasRostroQuerySchema }), c.lista);
  router.get('/:usuarioId', requirePermission(PERMISOS.USUARIOS_PERFIL), validate({ params: usuarioParam }), c.detalle);
  router.post('/:usuarioId/revisar', requirePermission(PERMISOS.USUARIOS_PERFIL), validate({ params: usuarioParam }), c.revisar);
  return { name: 'alertas-rostro', basePath: 'alertas-rostro', router };
}

export const alertasRostroModule = createAlertasRostroModule();
