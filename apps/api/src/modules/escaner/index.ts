import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { PERMISOS } from '@platinum/shared';
import { env } from '../../config/env';
import {
  AuditLogger,
  BaseController,
  PrismaAuditLogger,
  authenticate,
  requireAnyPermission,
  validate,
  type AppModule,
} from '../../core';
import { getPrisma } from '../../core/data/prisma';
import { EscanerService, type DatosDeUsuario, type DestinoEscaner, type EscanerConfig } from './escaner.service';

const querySchema = z.object({ destino: z.enum(['app', 'panel']).optional() });

class EscanerController extends BaseController {
  constructor(private readonly service: EscanerService) {
    super();
  }

  pase = async (req: Request, res: Response) =>
    this.ok(res, await this.service.pase(this.currentUser(req), this.query<{ destino?: DestinoEscaner }>(req).destino, this.accionCtx(req)));
}

const datosConPrisma: DatosDeUsuario = async (id) => {
  const u = await getPrisma().usuario.findUnique({ where: { id }, select: { nombre: true, email: true, activo: true, deletedAt: true } });
  return u && { nombre: u.nombre, email: u.email, activo: u.activo && !u.deletedAt };
};

export interface EscanerDeps {
  config?: EscanerConfig;
  datos?: DatosDeUsuario;
  audit?: AuditLogger;
  ahora?: () => number;
}

/**
 * Entrar al Escáner PDR con la sesión de Platinum (A-171): `GET /api/escaner/pase` devuelve la dirección de Escáner con un pase
 * firmado de un minuto. Solo quien tiene el permiso de inspeccionar o el de administrar.
 */
export function createEscanerModule({
  config = { llavePrivada: env.ESCANER_SSO_PRIVATE_KEY, issuer: env.ESCANER_ISSUER, url: env.ESCANER_URL },
  datos = datosConPrisma,
  audit = new PrismaAuditLogger(),
  ahora,
}: EscanerDeps = {}): AppModule {
  const c = new EscanerController(new EscanerService(config, datos, audit, ahora));
  const router = Router();
  router.use(authenticate);
  router.get('/pase', requireAnyPermission(PERMISOS.ESCANER_INSPECCIONAR, PERMISOS.ESCANER_ADMINISTRAR), validate({ query: querySchema }), c.pase);
  return { name: 'escaner', basePath: 'escaner', router };
}

export const escanerModule = createEscanerModule();
