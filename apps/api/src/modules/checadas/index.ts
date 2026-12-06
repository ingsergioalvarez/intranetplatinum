import { Router, type Request, type Response } from 'express';
import {
  MUESTRAS_ROSTRO_MAX,
  PERMISOS,
  checadaOficinaCreateSchema,
  checadaZonaCreateSchema,
  configChecadasSchema,
  diaSinTrabajoSchema,
  idParamSchema,
  noChecaZonaSchema,
  personalDelDiaQuerySchema,
  rostroRegistroSchema,
  tableroChecadasFiltroSchema,
  type ChecadaOficinaCreateData,
  type ChecadaZonaCreateData,
  type ConfigChecadas,
  type DiaSinTrabajoInput,
  type IdParam,
  type PersonalDelDiaQuery,
  type RostroRegistroInput,
  type TableroChecadasFiltro,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  LocalStorageService,
  PrismaAuditLogger,
  StorageService,
  authenticate,
  carteraDe,
  hoyISO,
  requestContext,
  requirePermission,
  uploadImages,
  validate,
  type AppModule,
} from '../../core';
import { AsistenciaService } from '../asistencia/asistencia.service';
import { PrismaAsistenciaRepository } from '../asistencia/asistencia.repository';
import { atencionConPrisma } from '../avisos/atencion';
import { bitacoraConPrisma } from '../bitacora/registrar';
import { sinHorasExtra } from '../horas-extra/puerto';
import { crearServicioHorasExtraPersonal } from '../horas-extra-personal';
import { sinHorasExtraPersonal, type HorasExtraPersonalPuerto } from '../horas-extra-personal/puerto';
import { medidasConPrisma } from '../medidas/medidas';
import { avisoAceptadoConPrisma, requireAvisoAceptado, type AvisoAceptado } from '../privacidad/aceptado';
import { crearServicioSolicitudes } from '../solicitudes-cobertura';
import { PrismaSitiosRepository } from '../sitios/sitios.repository';
import { ChecadasRepository, PrismaChecadasRepository } from './checadas.repository';
import { ChecadasService, type AvisosPuerto, type RostrosPuerto } from './checadas.service';
import { PrismaTableroRepository, TableroRepository } from './tablero.repository';
import { TableroChecadasService } from './tablero.service';
import { PersonalDelDiaService, type GuardiasDelDia } from './personal.service';

class ChecadasController extends BaseController {
  constructor(private readonly service: ChecadasService) {
    super();
  }

  estado = async (req: Request, res: Response) => this.ok(res, await this.service.estado(this.currentUser(req).id));

  /** Primer registro del propio rostro (pendiente de revisión). */
  miRostro = async (req: Request, res: Response) =>
    this.created(res, await this.service.registrarRostro(this.currentUser(req).id, this.body<RostroRegistroInput>(req), req.files as Parameters<ChecadasService['registrarRostro']>[2], requestContext(req)));

  estadoOficina = async (req: Request, res: Response) => this.ok(res, await this.service.estadoOficina(this.currentUser(req).id));

  /** Un guardia checa en las oficinas: multipart con `foto`. */
  checarOficina = async (req: Request, res: Response) =>
    this.created(res, await this.service.checarOficina(this.currentUser(req).id, this.body<ChecadaOficinaCreateData>(req), req.file, requestContext(req)));

  /** Comida: JSON. Entrada y salida: multipart con `foto`. */
  checar = async (req: Request, res: Response) =>
    this.created(res, await this.service.checar(this.currentUser(req).id, this.body<ChecadaZonaCreateData>(req), req.file, requestContext(req)));
}

/** Asistencia de todo el personal en una sola tabla (A-197). */
class PersonalController extends BaseController {
  constructor(private readonly service: PersonalDelDiaService) {
    super();
  }

  personal = async (req: Request, res: Response) =>
    this.ok(res, await this.service.personal(this.query<PersonalDelDiaQuery>(req), carteraDe(this.currentUser(req))));
}

/** Quién checó dónde y sus ajustes (A-119c): para la jefa y los administradores. */
class TableroController extends BaseController {
  constructor(private readonly service: TableroChecadasService) {
    super();
  }

  tablero = async (req: Request, res: Response) =>
    this.ok(res, await this.service.tablero(this.query<TableroChecadasFiltro>(req), carteraDe(this.currentUser(req))));

  ajustes = async (req: Request, res: Response) => this.ok(res, await this.service.ajustes(carteraDe(this.currentUser(req))));

  guardarConfig = async (req: Request, res: Response) => this.ok(res, await this.service.guardarConfig(this.body<ConfigChecadas>(req), this.accionCtx(req)));

  agregarDia = async (req: Request, res: Response) => this.created(res, await this.service.agregarDia(this.body<DiaSinTrabajoInput>(req), this.accionCtx(req)));

  quitarDia = async (req: Request, res: Response) => {
    await this.service.quitarDia(this.params<IdParam>(req).id, this.accionCtx(req));
    this.noContent(res);
  };

  noChecaZona = async (req: Request, res: Response) =>
    this.ok(res, await this.service.fijarNoChecaZona(this.params<IdParam>(req).id, this.body<{ noChecaZona: boolean }>(req).noChecaZona, this.accionCtx(req), carteraDe(this.currentUser(req))));
}

/** El servicio de asistencia de los guardias: de él salen el reconocimiento facial y los avisos de las checadas en zonas (A-119a). */
function asistenciaDe(storage: StorageService, audit: AuditLogger) {
  return new AsistenciaService(
    new PrismaAsistenciaRepository(),
    (usuarioId, hoy) => new PrismaSitiosRepository().misSitios(usuarioId, hoy),
    storage,
    audit,
    undefined,
    undefined,
    bitacoraConPrisma,
    async () => undefined,
    sinHorasExtra,
    medidasConPrisma,
    atencionConPrisma,
    crearServicioSolicitudes(),
  );
}

function rostrosDeAsistencia(asistencia: AsistenciaService): RostrosPuerto {
  return {
    miRostro: (usuarioId) => asistencia.miRostro(usuarioId),
    registrar: (usuarioId, input, archivos, ctx) => asistencia.registrarMiRostro(usuarioId, input, archivos, ctx),
    identificar: (usuarioId, descriptor, conLentes) => asistencia.identificarRostro(usuarioId, descriptor, conLentes),
    incidencia: (usuarioId, datos, foto, ctx) => asistencia.incidenciaRostro(usuarioId, datos, foto, ctx),
    alertaDeRostro: (usuarioId, alerta, previas, ctx, vida) => asistencia.alertaDeRostro(usuarioId, alerta, previas, ctx, vida),
  };
}

interface ChecadasModuleDeps {
  repo?: ChecadasRepository;
  rostros?: RostrosPuerto;
  avisos?: AvisosPuerto;
  tablero?: TableroRepository;
  /** Horas extra del personal con turno (A-148); con la base real, las de producción; en pruebas, ninguna. */
  horasExtraPersonal?: HorasExtraPersonalPuerto;
  storage?: StorageService;
  audit?: AuditLogger;
  ahora?: () => Date;
  /** ¿Aceptó el aviso de privacidad? Sin aceptarlo no puede checar con su rostro (A-68); en pruebas, siempre. */
  avisoAceptado?: AvisoAceptado;
  /** Los guardias del día para la tabla de todo el personal (A-197); por omisión, la asistencia de los guardias. */
  guardiasDelDia?: GuardiasDelDia;
}

/** Checadas de supervisores y administradores en zonas (A-119a): solo quien tiene `asistencia.checar_zona`. */
export function createChecadasModule({
  repo = new PrismaChecadasRepository(),
  storage = new LocalStorageService(),
  audit = new PrismaAuditLogger(),
  avisos,
  tablero = new PrismaTableroRepository(),
  rostros,
  ahora,
  avisoAceptado = avisoAceptadoConPrisma,
  guardiasDelDia,
  horasExtraPersonal = repo instanceof PrismaChecadasRepository ? crearServicioHorasExtraPersonal() : sinHorasExtraPersonal,
}: ChecadasModuleDeps = {}): AppModule {
  let asistencia = rostros && avisos ? null : asistenciaDe(storage, audit);
  const puertoRostros = rostros ?? rostrosDeAsistencia(asistencia!);
  const puertoAvisos = avisos ?? { checadaOficina: (usuarioId, tipo, motivo) => asistencia!.avisarChecadaOficina(usuarioId, tipo, motivo) };
  const c = new ChecadasController(new ChecadasService(repo, puertoRostros, storage, ahora, puertoAvisos, horasExtraPersonal));
  const servicioTablero = new TableroChecadasService(tablero, audit, ahora);
  const t = new TableroController(servicioTablero);
  // La tabla de todo el personal junta a los guardias (su asistencia de siempre) con la oficina (este tablero), sin calcular nada propio.
  const losGuardias: GuardiasDelDia =
    guardiasDelDia ??
    (async ({ fecha, q, soloAlertas }) => {
      asistencia ??= asistenciaDe(storage, audit);
      return (await asistencia.dia({ fecha, q, soloAlertas, page: 1, limit: 5000 }, null)).items;
    });
  const p = new PersonalController(new PersonalDelDiaService(losGuardias, servicioTablero, ahora && (() => hoyISO(undefined, ahora()))));
  const checar = requirePermission(PERMISOS.ASISTENCIA_CHECAR_ZONA);
  const ver = requirePermission(PERMISOS.ASISTENCIA_VER_CHECADAS_ZONA);
  // Los guardias checan en las oficinas con su permiso de marcar (A-119b).
  const marcar = requirePermission(PERMISOS.ASISTENCIA_MARCAR);
  const conAviso = requireAvisoAceptado(avisoAceptado);
  const foto = uploadImages.single('foto');

  const router = Router();
  router.use(authenticate);
  router.get('/estado', checar, c.estado);
  // Quién checó dónde (A-119c): la jefa y los administradores.
  router.get('/tablero', ver, validate({ query: tableroChecadasFiltroSchema }), t.tablero);
  // Asistencia de todo el personal (A-197): guardias y oficina en una sola tabla, para RH y administradores.
  router.get('/personal', ver, validate({ query: personalDelDiaQuerySchema }), p.personal);
  router.get('/ajustes', ver, t.ajustes);
  router.put('/ajustes/config', ver, validate({ body: configChecadasSchema }), t.guardarConfig);
  router.post('/ajustes/dias-sin-trabajo', ver, validate({ body: diaSinTrabajoSchema }), t.agregarDia);
  router.delete('/ajustes/dias-sin-trabajo/:id', ver, validate({ params: idParamSchema }), t.quitarDia);
  router.patch('/ajustes/personas/:id/no-checa', ver, validate({ params: idParamSchema, body: noChecaZonaSchema }), t.noChecaZona);
  router.get('/oficina/estado', marcar, c.estadoOficina);
  router.post('/oficina', marcar, conAviso, foto, validate({ body: checadaOficinaCreateSchema }), c.checarOficina);
  router.post('/mi-rostro', checar, conAviso, uploadImages.array('fotos', MUESTRAS_ROSTRO_MAX), validate({ body: rostroRegistroSchema }), c.miRostro);
  router.post('/', checar, conAviso, foto, validate({ body: checadaZonaCreateSchema }), c.checar);

  return { name: 'checadas', basePath: 'checadas', router };
}

export const checadasModule = createChecadasModule();
