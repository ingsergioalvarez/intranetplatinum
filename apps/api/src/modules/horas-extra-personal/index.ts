import { Router, type Request, type Response } from 'express';
import {
  PERMISOS,
  horasExtraPersonalQuerySchema,
  idParamSchema,
  resolverHoraExtraSchema,
  type HorasExtraPersonalQuery,
  type IdParam,
  type ResolverHoraExtraInput,
} from '@platinum/shared';
import { AuditLogger, BaseController, PrismaAuditLogger, authenticate, requireAnyPermission, tienePermiso, validate, type AppModule } from '../../core';
import { avisarConPrisma, type AvisarUsuarios } from '../avisos/avisar';
import { HorasExtraPersonalService } from './horasExtraPersonal.service';
import { HorasExtraPersonalRepository, PrismaHorasExtraPersonalRepository } from './horasExtraPersonal.repository';

class HorasExtraPersonalController extends BaseController {
  constructor(private readonly service: HorasExtraPersonalService) {
    super();
  }

  /** Decide quien tiene `horas_extra.decidir`; RH (`horas_extra.desatorar`) solo las que llevan 12 h sin respuesta (A-202). */
  private soloEscaladas(req: Request) {
    return !tienePermiso(this.currentUser(req), PERMISOS.HORAS_EXTRA_DECIDIR);
  }

  listar = async (req: Request, res: Response) => this.ok(res, await this.service.listar(this.query<HorasExtraPersonalQuery>(req), this.currentUser(req), this.soloEscaladas(req)));

  resolver = async (req: Request, res: Response) =>
    this.ok(res, await this.service.resolver(this.params<IdParam>(req).id, this.body<ResolverHoraExtraInput>(req), this.accionCtx(req), this.currentUser(req), this.soloEscaladas(req)));
}

export interface HorasExtraPersonalDeps {
  repo?: HorasExtraPersonalRepository;
  audit?: AuditLogger;
  avisar?: AvisarUsuarios;
  ahora?: () => Date;
}

/** El servicio de producción: lo usan el módulo, las checadas (al salir) y la vigilancia del servidor. */
export function crearServicioHorasExtraPersonal({
  repo = new PrismaHorasExtraPersonalRepository(),
  audit = new PrismaAuditLogger(),
  avisar = avisarConPrisma,
  ahora,
}: HorasExtraPersonalDeps = {}) {
  return new HorasExtraPersonalService(repo, audit, avisar, ahora);
}

/** Horas extra de supervisores, administradores y RH con turno (A-148): quien tiene `asistencia.horas_extra_personal`. */
export function createHorasExtraPersonalModule(deps: HorasExtraPersonalDeps = {}): AppModule {
  const c = new HorasExtraPersonalController(crearServicioHorasExtraPersonal(deps));
  const revisar = requireAnyPermission(PERMISOS.HORAS_EXTRA_DECIDIR, PERMISOS.HORAS_EXTRA_DESATORAR);
  const router = Router();
  router.use(authenticate);
  router.get('/', revisar, validate({ query: horasExtraPersonalQuerySchema }), c.listar);
  router.post('/:id/resolver', revisar, validate({ params: idParamSchema, body: resolverHoraExtraSchema }), c.resolver);
  return { name: 'horas-extra-personal', basePath: 'horas-extra-personal', router };
}

export const horasExtraPersonalModule = createHorasExtraPersonalModule();

/** Cada minuto revisa quién sigue en turno pasada su hora de salida, quién no checó salida y qué horas extra llevan sin respuesta. */
export function iniciarVigilanciaHorasExtraPersonal() {
  const servicio = crearServicioHorasExtraPersonal();
  let corriendo = false;
  const revisar = async () => {
    if (corriendo) return;
    corriendo = true;
    try {
      await servicio.revisar();
    } catch (err) {
      console.error('[horas extra del personal] Falló la revisión', err);
    } finally {
      corriendo = false;
    }
  };
  void revisar();
  return setInterval(() => void revisar(), 60_000);
}
