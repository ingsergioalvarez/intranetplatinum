import { Router, type Request, type Response } from 'express';
import {
  PERMISOS,
  ROLES,
  capturaHoraExtraSchema,
  cortarHoraExtraSchema,
  extenderHorarioSchema,
  horasExtraQuerySchema,
  idParamSchema,
  reporteHorasExtraQuerySchema,
  resolverHoraExtraSchema,
  type CapturaHoraExtraInput,
  type CortarHoraExtraInput,
  type ExtenderHorarioInput,
  type HorasExtraQuery,
  type IdParam,
  type ReporteHorasExtraQuery,
  type ResolverHoraExtraInput,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  PrismaAuditLogger,
  authenticate,
  requireAnyPermission,
  requirePermission,
  tienePermiso,
  validate,
  type AppModule,
} from '../../core';
import { PrismaVigilanciaRepository } from '../asistencia/vigilancia.repository';
import { PrismaCasosCoberturaRepository } from '../casos-cobertura/casos.repository';
import type { CasoDeJornada } from './puerto';
import type { MisSitiosFn } from '../asistencia/asistencia.service';
import { avisarConPrisma, type AvisarUsuarios } from '../avisos/avisar';
import { atencionConPrisma, type AvisosAtencion } from '../avisos/atencion';
import { bitacoraConPrisma, type RegistrarBitacora } from '../bitacora/registrar';
import type { TurnosFn } from '../coberturas/coberturas.service';
import { alcanceConPrisma, type AlcanceFn } from '../sitios/alcance';
import { PrismaSitiosRepository } from '../sitios/sitios.repository';
import { HorasExtraRepository, PrismaHorasExtraRepository } from './horasExtra.repository';
import { HorasExtraService } from './horasExtra.service';

class HorasExtraController extends BaseController {
  constructor(
    private readonly service: HorasExtraService,
    private readonly alcanceDe: AlcanceFn,
  ) {
    super();
  }

  private alcance(req: Request) {
    return this.alcanceDe(this.currentUser(req));
  }

  opciones = async (req: Request, res: Response) => this.ok(res, await this.service.opciones(await this.alcance(req)));

  /** Solo decide quien tiene `horas_extra.decidir`; RH (`horas_extra.desatorar`) solo las que llevan 12 h sin respuesta (A-202). */
  private soloEscaladas(req: Request) {
    return !tienePermiso(this.currentUser(req), PERMISOS.HORAS_EXTRA_DECIDIR);
  }

  listar = async (req: Request, res: Response) => {
    const u = this.currentUser(req);
    const vista = tienePermiso(u, PERMISOS.HORAS_EXTRA_DECIDIR)
      ? u.rol === ROLES.SUPERVISOR
        ? 'por_decidir'
        : 'por_decidir_jefe'
      : tienePermiso(u, PERMISOS.HORAS_EXTRA_DESATORAR)
        ? 'sin_respuesta'
        : 'todo';
    this.ok(res, await this.service.listar(this.query<HorasExtraQuery>(req), await this.alcance(req), vista));
  };

  reporte = async (req: Request, res: Response) =>
    this.ok(res, await this.service.reporte(this.query<ReporteHorasExtraQuery>(req), await this.alcance(req)));

  capturar = async (req: Request, res: Response) =>
    this.created(
      res,
      await this.service.capturar(this.body<CapturaHoraExtraInput>(req), this.accionCtx(req), await this.alcance(req)),
    );

  resolver = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.resolver(
        this.params<IdParam>(req).id,
        this.body<ResolverHoraExtraInput>(req),
        this.accionCtx(req),
        await this.alcance(req),
        this.soloEscaladas(req),
      ),
    );

  cortar = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.cortar(
        this.params<IdParam>(req).id,
        this.body<CortarHoraExtraInput>(req),
        this.accionCtx(req),
        await this.alcance(req),
        this.soloEscaladas(req),
      ),
    );

  extender = async (req: Request, res: Response) =>
    this.ok(res, await this.service.extender(this.currentUser(req).id, this.body<ExtenderHorarioInput>(req)));
}

export interface HorasExtraDeps {
  repo?: HorasExtraRepository;
  turnos?: TurnosFn;
  misSitios?: MisSitiosFn;
  audit?: AuditLogger;
  avisar?: AvisarUsuarios;
  bitacora?: RegistrarBitacora;
  alcance?: AlcanceFn;
  ahora?: () => Date;
  casoDe?: CasoDeJornada;
  atencion?: AvisosAtencion;
}

/** El servicio con sus dependencias reales (lo usan las rutas, la asistencia y la vigilancia). */
export function crearServicioHorasExtra({
  repo = new PrismaHorasExtraRepository(),
  turnos = (desde, hasta) => new PrismaVigilanciaRepository().turnosVigentes(desde, hasta),
  misSitios = (usuarioId, hoy) => new PrismaSitiosRepository().misSitios(usuarioId, hoy),
  audit = new PrismaAuditLogger(),
  avisar = avisarConPrisma,
  bitacora = bitacoraConPrisma,
  ahora,
  casoDe = (entradaId) => new PrismaCasosCoberturaRepository().casoPorEntrada(entradaId),
  atencion = atencionConPrisma,
}: HorasExtraDeps = {}) {
  return new HorasExtraService(repo, turnos, misSitios, audit, avisar, bitacora, ahora, casoDe, atencion);
}

/**
 * Horas extra (AS5, DA-55): el guardia dice que sigue en turno; admin y supervisor las revisan,
 * las cortan o las capturan. El guardia no ve la sección.
 */
export function createHorasExtraModule({ alcance = alcanceConPrisma, ...deps }: HorasExtraDeps = {}): AppModule {
  const c = new HorasExtraController(crearServicioHorasExtra(deps), alcance);
  const router = Router();
  router.use(authenticate);
  router.post(
    '/extender',
    requirePermission(PERMISOS.ASISTENCIA_MARCAR),
    validate({ body: extenderHorarioSchema }),
    c.extender,
  );
  // A-202: decide quien tiene `decidir` (supervisor, administrador) y RH solo lo que lleva 12 h sin respuesta; el historial y el
  // reporte son del anexo (`informes.tiempo_extra`), no de una pantalla.
  const revision = [requireAnyPermission(PERMISOS.HORAS_EXTRA_DECIDIR, PERMISOS.HORAS_EXTRA_DESATORAR)];
  const capturan = [requirePermission(PERMISOS.HORAS_EXTRA_DECIDIR)];
  router.get('/opciones', ...capturan, c.opciones);
  router.get('/reporte', requirePermission(PERMISOS.INFORMES_TIEMPO_EXTRA), validate({ query: reporteHorasExtraQuerySchema }), c.reporte);
  router.get('/', requireAnyPermission(PERMISOS.HORAS_EXTRA_DECIDIR, PERMISOS.HORAS_EXTRA_DESATORAR, PERMISOS.INFORMES_TIEMPO_EXTRA), validate({ query: horasExtraQuerySchema }), c.listar);
  router.post('/', ...capturan, validate({ body: capturaHoraExtraSchema }), c.capturar);
  router.post('/:id/resolver', ...revision, validate({ params: idParamSchema, body: resolverHoraExtraSchema }), c.resolver);
  router.post('/:id/cortar', ...revision, validate({ params: idParamSchema, body: cortarHoraExtraSchema }), c.cortar);
  return { name: 'horas-extra', basePath: 'horas-extra', router };
}

export const horasExtraModule = createHorasExtraModule();
