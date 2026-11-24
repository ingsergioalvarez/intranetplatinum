import { Router, type Request, type Response } from 'express';
import { MUESTRAS_ROSTRO_MAX, PERMISOS, checadaOficinaCreateSchema, checadaZonaCreateSchema, type ChecadaOficinaCreateData, rostroRegistroSchema, type ChecadaZonaCreateData, type RostroRegistroInput } from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  LocalStorageService,
  PrismaAuditLogger,
  StorageService,
  authenticate,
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
import { medidasConPrisma } from '../medidas/medidas';
import { avisoAceptadoConPrisma, requireAvisoAceptado, type AvisoAceptado } from '../privacidad/aceptado';
import { crearServicioSolicitudes } from '../solicitudes-cobertura';
import { PrismaSitiosRepository } from '../sitios/sitios.repository';
import { ChecadasRepository, PrismaChecadasRepository } from './checadas.repository';
import { ChecadasService, type AvisosPuerto, type RostrosPuerto } from './checadas.service';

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
  };
}

interface ChecadasModuleDeps {
  repo?: ChecadasRepository;
  rostros?: RostrosPuerto;
  avisos?: AvisosPuerto;
  storage?: StorageService;
  audit?: AuditLogger;
  ahora?: () => Date;
  /** ¿Aceptó el aviso de privacidad? Sin aceptarlo no puede checar con su rostro (A-68); en pruebas, siempre. */
  avisoAceptado?: AvisoAceptado;
}

/** Checadas de supervisores y administradores en zonas (A-119a): solo quien tiene `asistencia.checar_zona`. */
export function createChecadasModule({
  repo = new PrismaChecadasRepository(),
  storage = new LocalStorageService(),
  audit = new PrismaAuditLogger(),
  avisos,
  rostros,
  ahora,
  avisoAceptado = avisoAceptadoConPrisma,
}: ChecadasModuleDeps = {}): AppModule {
  const asistencia = rostros && avisos ? null : asistenciaDe(storage, audit);
  const puertoRostros = rostros ?? rostrosDeAsistencia(asistencia!);
  const puertoAvisos = avisos ?? { checadaOficina: (usuarioId, tipo, motivo) => asistencia!.avisarChecadaOficina(usuarioId, tipo, motivo) };
  const c = new ChecadasController(new ChecadasService(repo, puertoRostros, storage, ahora, puertoAvisos));
  const checar = requirePermission(PERMISOS.ASISTENCIA_CHECAR_ZONA);
  // Los guardias checan en las oficinas con su permiso de marcar (A-119b).
  const marcar = requirePermission(PERMISOS.ASISTENCIA_MARCAR);
  const conAviso = requireAvisoAceptado(avisoAceptado);
  const foto = uploadImages.single('foto');

  const router = Router();
  router.use(authenticate);
  router.get('/estado', checar, c.estado);
  router.get('/oficina/estado', marcar, c.estadoOficina);
  router.post('/oficina', marcar, conAviso, foto, validate({ body: checadaOficinaCreateSchema }), c.checarOficina);
  router.post('/mi-rostro', checar, conAviso, uploadImages.array('fotos', MUESTRAS_ROSTRO_MAX), validate({ body: rostroRegistroSchema }), c.miRostro);
  router.post('/', checar, conAviso, foto, validate({ body: checadaZonaCreateSchema }), c.checar);

  return { name: 'checadas', basePath: 'checadas', router };
}

export const checadasModule = createChecadasModule();
