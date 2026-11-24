import { Router, type Request, type Response } from 'express';
import { MUESTRAS_ROSTRO_MAX, PERMISOS, checadaZonaCreateSchema, rostroRegistroSchema, type ChecadaZonaCreateData, type RostroRegistroInput } from '@platinum/shared';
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
import { ChecadasService, type RostrosPuerto } from './checadas.service';

class ChecadasController extends BaseController {
  constructor(private readonly service: ChecadasService) {
    super();
  }

  estado = async (req: Request, res: Response) => this.ok(res, await this.service.estado(this.currentUser(req).id));

  /** Primer registro del propio rostro (pendiente de revisión). */
  miRostro = async (req: Request, res: Response) =>
    this.created(res, await this.service.registrarRostro(this.currentUser(req).id, this.body<RostroRegistroInput>(req), req.files as Parameters<ChecadasService['registrarRostro']>[2], requestContext(req)));

  /** Comida: JSON. Entrada y salida: multipart con `foto`. */
  checar = async (req: Request, res: Response) =>
    this.created(res, await this.service.checar(this.currentUser(req).id, this.body<ChecadaZonaCreateData>(req), req.file, requestContext(req)));
}

/** El reconocimiento facial de los guardias, el mismo, para las checadas en zonas (A-119a). */
function rostrosDeAsistencia(storage: StorageService, audit: AuditLogger): RostrosPuerto {
  const asistencia = new AsistenciaService(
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
  rostros = rostrosDeAsistencia(storage, audit),
  ahora,
  avisoAceptado = avisoAceptadoConPrisma,
}: ChecadasModuleDeps = {}): AppModule {
  const c = new ChecadasController(new ChecadasService(repo, rostros, storage, ahora));
  const checar = requirePermission(PERMISOS.ASISTENCIA_CHECAR_ZONA);
  const conAviso = requireAvisoAceptado(avisoAceptado);
  const foto = uploadImages.single('foto');

  const router = Router();
  router.use(authenticate);
  router.get('/estado', checar, c.estado);
  router.post('/mi-rostro', checar, conAviso, uploadImages.array('fotos', MUESTRAS_ROSTRO_MAX), validate({ body: rostroRegistroSchema }), c.miRostro);
  router.post('/', checar, conAviso, foto, validate({ body: checadaZonaCreateSchema }), c.checar);

  return { name: 'checadas', basePath: 'checadas', router };
}

export const checadasModule = createChecadasModule();
