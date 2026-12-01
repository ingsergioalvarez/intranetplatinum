import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { ROLES, type Rol } from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  HttpError,
  PrismaAuditLogger,
  authenticate,
  esSuperAdmin,
  validate,
  type AppModule,
} from '../../core';
import { PrismaRolesRepository, RolesRepository } from './roles.repository';
import { RolesService } from './roles.service';

const claveParam = z.object({ clave: z.enum(Object.values(ROLES) as [Rol, ...Rol[]]) });
const guardarSchema = z.object({ permisos: z.array(z.string().trim().min(1).max(60)).max(100) });
const personaParam = z.object({ id: z.coerce.number().int().positive() });
const ajustesSchema = z.object({
  concedidos: z.array(z.string().trim().min(1).max(60)).max(100),
  quitados: z.array(z.string().trim().min(1).max(60)).max(100),
});

class RolesController extends BaseController {
  constructor(private readonly service: RolesService) {
    super();
  }

  listar = async (_req: Request, res: Response) => this.ok(res, await this.service.listar());

  guardar = async (req: Request, res: Response) =>
    this.ok(res, await this.service.guardar(this.params<{ clave: Rol }>(req).clave, this.body<{ permisos: string[] }>(req).permisos, this.accionCtx(req)));

  personas = async (_req: Request, res: Response) => this.ok(res, await this.service.personas());

  persona = async (req: Request, res: Response) => this.ok(res, await this.service.persona(this.params<{ id: number }>(req).id));

  guardarPersona = async (req: Request, res: Response) => {
    const b = this.body<{ concedidos: string[]; quitados: string[] }>(req);
    return this.ok(res, await this.service.guardarPersona(this.params<{ id: number }>(req).id, b.concedidos, b.quitados, this.accionCtx(req)));
  };

  restablecer = async (req: Request, res: Response) =>
    this.ok(res, await this.service.restablecer(this.params<{ clave: Rol }>(req).clave, this.accionCtx(req)));
}

export interface RolesDeps {
  repo?: RolesRepository;
  audit?: AuditLogger;
}

/** Roles y permisos (A-88): solo el super administrador, que es quien entrega el manejo de la plataforma. */
export function createRolesModule({ repo = new PrismaRolesRepository(), audit = new PrismaAuditLogger() }: RolesDeps = {}): AppModule {
  const c = new RolesController(new RolesService(repo, audit));
  const router = Router();
  router.use(authenticate, (req, _res, next) =>
    esSuperAdmin(req.user ?? {}) ? next() : next(HttpError.forbidden('Solo el super administrador puede administrar roles y permisos')),
  );
  router.get('/', c.listar);
  router.get('/personas', c.personas);
  router.get('/personas/:id', validate({ params: personaParam }), c.persona);
  router.put('/personas/:id', validate({ params: personaParam, body: ajustesSchema }), c.guardarPersona);
  router.put('/:clave/permisos', validate({ params: claveParam, body: guardarSchema }), c.guardar);
  router.post('/:clave/restablecer', validate({ params: claveParam }), c.restablecer);
  return { name: 'roles', basePath: 'roles', router };
}

export const rolesModule = createRolesModule();
