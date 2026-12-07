import { z } from 'zod';
import { fechaSchema, idCoerce } from './comunes';

/**
 * Planeación de rutas (A-131). A cada persona que recorre sitios (permiso `rutas.hacer`) se le arma una **semana tipo**:
 * para cada día, de lunes a domingo, la lista de sitios que visita. Esa semana se repite sola. Cada sitio puede llevar una
 * nota corta («cada 15 días», «1 vez al mes»), solo como texto. Encima hay **ajustes por fecha**, que usa «pasar un día a
 * otro supervisor». El orden de la lista es orientativo: se visitan en el orden que le convenga a quien recorre.
 */

/** Días de la semana: 1 = lunes … 7 = domingo. */
export const DIAS_SEMANA_RUTA = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;

export type TipoAjusteRuta = 'agregar' | 'quitar';

export interface AjusteRuta {
  fecha: string;
  supervisorId: number;
  sitioId: number;
  tipo: TipoAjusteRuta;
}

/** Un sitio en la semana tipo de alguien. */
export interface PlanRutaFila {
  id: number;
  supervisorId: number;
  /** 1 = lunes … 7 = domingo. */
  diaSemana: number;
  sitioId: number;
  /** Posición en la lista de ese día (orientativa). */
  orden: number;
  nota: string | null;
}

const MS_DIA = 86_400_000;
const aUTC = (fecha: string) => {
  const [a, m, d] = fecha.split('-').map(Number);
  return Date.UTC(a!, m! - 1, d!);
};

/** Día de la semana de una fecha AAAA-MM-DD: 1 = lunes … 7 = domingo. */
export function diaSemanaDe(fecha: string): number {
  const d = new Date(aUTC(fecha)).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Suma (o resta) días a una fecha AAAA-MM-DD. */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(aUTC(fecha) + dias * MS_DIA).toISOString().slice(0, 10);
}

export interface SitioDelDia {
  sitioId: number;
  /** De dónde viene: de su semana tipo o de un ajuste para esa fecha (cubrir a otro). */
  origen: 'plan' | 'ajuste';
  planId: number | null;
  nota: string | null;
}

/**
 * Sitios que le tocan a alguien en una fecha: los de su semana tipo para ese día de la semana (en su orden), menos los
 * quitados ese día y más los agregados ese día.
 */
export function sitiosDelDia(fecha: string, supervisorId: number, plan: PlanRutaFila[], ajustes: AjusteRuta[]): SitioDelDia[] {
  const delDia = ajustes.filter((a) => a.fecha === fecha && a.supervisorId === supervisorId);
  const quitados = new Set(delDia.filter((a) => a.tipo === 'quitar').map((a) => a.sitioId));
  const dia = diaSemanaDe(fecha);
  const lista = new Map<number, SitioDelDia>();
  const deHoy = plan.filter((p) => p.supervisorId === supervisorId && p.diaSemana === dia).sort((a, b) => a.orden - b.orden || a.id - b.id);
  for (const p of deHoy) {
    if (quitados.has(p.sitioId) || lista.has(p.sitioId)) continue;
    lista.set(p.sitioId, { sitioId: p.sitioId, origen: 'plan', planId: p.id, nota: p.nota });
  }
  for (const a of delDia) {
    if (a.tipo === 'agregar' && !lista.has(a.sitioId)) lista.set(a.sitioId, { sitioId: a.sitioId, origen: 'ajuste', planId: null, nota: null });
  }
  return [...lista.values()];
}

// ---------------------------------------------------------------------------------------------------------------------
// Datos de la API
// ---------------------------------------------------------------------------------------------------------------------

/** Alguien que recorre sitios (o ya tiene ruta armada). */
export interface PersonaRuta {
  id: number;
  nombre: string;
  rol: string;
  /** Sitios en su semana tipo (suma de todos los días). */
  sitiosAsignados: number;
}

export interface SitioRuta {
  id: number;
  nombre: string;
  cliente: string;
  lat: number | null;
  lng: number | null;
  /** Qué tan cerca debe estar quien recorre para poder marcar su llegada (A-132). */
  radioM: number;
}

/** Un sitio de un día de la semana tipo, ya con sus nombres. */
export interface SitioPlan {
  id: number;
  sitioId: number;
  nombre: string;
  cliente: string;
  nota: string | null;
  orden: number;
  lat: number | null;
  lng: number | null;
}

/** La semana tipo de alguien: `dias[0]` es el lunes … `dias[6]` el domingo. */
export interface PlanSemana {
  supervisorId: number;
  dias: SitioPlan[][];
}


/** Por qué una llegada quedó sin verificar. */
export const MOTIVOS_SIN_VERIFICAR = ['fuera_de_radio', 'sin_ubicacion', 'gps_impreciso', 'sitio_sin_ubicacion', 'ubicacion_antigua'] as const;
export type MotivoSinVerificar = (typeof MOTIVOS_SIN_VERIFICAR)[number];

export const MOTIVO_SIN_VERIFICAR_LABEL: Record<MotivoSinVerificar, string> = {
  fuera_de_radio: 'Estaba fuera del radio del sitio',
  sin_ubicacion: 'No había ubicación',
  gps_impreciso: 'El GPS era impreciso',
  sitio_sin_ubicacion: 'El sitio no tiene ubicación registrada',
  ubicacion_antigua: 'La ubicación era la última conocida, no una lectura al marcar',
};

export type Verificacion = 'verificada' | 'sin_verificar';
/** La revisión del jefe de una llegada sin verificar. */
export type RevisionLlegada = 'pendiente' | 'aceptada' | 'rechazada';

/** Por qué el jefe rechaza una llegada. */
export const MOTIVOS_RECHAZO_LLEGADA = ['no_estaba_en_el_sitio', 'foto_no_corresponde', 'sin_evidencia', 'otro'] as const;
export type MotivoRechazoLlegada = (typeof MOTIVOS_RECHAZO_LLEGADA)[number];

export const MOTIVO_RECHAZO_LLEGADA_LABEL: Record<MotivoRechazoLlegada, string> = {
  no_estaba_en_el_sitio: 'No estaba en el sitio',
  foto_no_corresponde: 'La foto no corresponde al sitio',
  sin_evidencia: 'No hay evidencia suficiente',
  otro: 'Otro',
};

/** Advertencias automáticas (A-161): solo muestran y avisan, no bloquean a nadie. */
export const TIPOS_ADVERTENCIA = ['imposible', 'coordenadas_repetidas', 'misma_foto', 'muchas_sin_verificar', 'foto_sin_camara'] as const;
export type TipoAdvertencia = (typeof TIPOS_ADVERTENCIA)[number];

export const TITULO_ADVERTENCIA: Record<TipoAdvertencia, string> = {
  imposible: 'Imposible llegar a tiempo',
  coordenadas_repetidas: 'Coordenadas repetidas',
  misma_foto: 'Misma foto',
  muchas_sin_verificar: 'Muchas sin verificar',
  foto_sin_camara: 'Foto sin cámara de la app',
};

export interface AdvertenciaLlegada {
  tipo: TipoAdvertencia;
  /** Qué se encontró, en una frase. */
  texto: string;
}

/** Desde cuántas llegadas sin verificar en 30 días se advierte. */
export const MUCHAS_SIN_VERIFICAR = 5;

/** Una llegada (o visita extra) con lo que sabe el jefe: dónde marcó, cómo y qué se decidió. */
export interface LlegadaDetalle {
  id: number;
  sitioId: number;
  /** Cuándo marcó (ISO). */
  llegadaEn: string;
  /** Foto del sitio (URL firmada). */
  foto: string | null;
  verificacion: Verificacion;
  motivoSinVerificar: MotivoSinVerificar | null;
  /** Distancia al sitio al marcar, en metros (null si no había ubicación). */
  distanciaM: number | null;
  /** Dónde marcó realmente. */
  lat: number | null;
  lng: number | null;
  precisionM: number | null;
  /** 'gps' = lectura al momento de marcar; 'ultima' = la última conocida (con su hora en `ubicacionEn`). */
  ubicacionOrigen: 'gps' | 'ultima' | null;
  ubicacionEn: string | null;
  /** Desde cuándo no hablaba con el servidor (si marcó sin conexión). */
  sinConexionDesde: string | null;
  revision: RevisionLlegada | null;
  revisadaPor: string | null;
  revisadaEn: string | null;
  /** Motivo del rechazo, ya en texto. */
  revisionMotivo: string | null;
  /** Advertencias automáticas (solo las ve el jefe; puede faltar en respuestas viejas). */
  advertencias?: AdvertenciaLlegada[];
}

/** Una llegada que espera la decisión del jefe, con quién es y de qué sitio. */
export interface LlegadaPorRevisar {
  llegada: LlegadaDetalle;
  fecha: string;
  supervisorId: number;
  persona: string;
  sitio: string;
  cliente: string;
  sitioLat: number | null;
  sitioLng: number | null;
  radioM: number;
  /** Visita extra (no era de su ruta). */
  extra: boolean;
}

export interface SitioDelDiaDetalle extends SitioDelDia {
  nombre: string;
  cliente: string;
  lat: number | null;
  lng: number | null;
  /** ¿Ya llegó y dejó evidencia? */
  visitado: boolean;
  /** Hora de la llegada (ISO), si ya la marcó. */
  llegadaEn: string | null;
  /** Foto de la llegada (URL firmada). */
  foto: string | null;
  /** Cómo y desde dónde marcó, y la decisión del jefe si no estaba verificada. */
  llegada: LlegadaDetalle | null;
}

export interface DiaDeRuta {
  fecha: string;
  supervisorId: number;
  nombre: string;
  sitios: SitioDelDiaDetalle[];
  /** Visitas extra de ese día (sitios que no le tocaban). */
  extras: VisitaExtraDetalle[];
}

/** Una fila de la tabla «Semana» del panel: cuántos sitios tiene cada día. */
export interface FilaSemana {
  supervisorId: number;
  nombre: string;
  rol: string;
  /** Sitios por día: `dias[0]` es el lunes … `dias[6]` el domingo. */
  dias: number[];
  total: number;
}

/** Una tarjeta del panel general: quién tiene ruta ese día y cuánto lleva. */
export interface TarjetaRuta {
  supervisorId: number;
  nombre: string;
  rol: string;
  total: number;
  /** Llegadas que cuentan: verificadas o aceptadas por el jefe. */
  visitados: number;
  /** Llegadas sin verificar que esperan la decisión del jefe. */
  porRevisar: number;
  /** Llegadas sin verificar de esa persona en los últimos 30 días (A-161). */
  sinVerificar30: number;
  /** Último sitio donde marcó llegada (nombre), si hay. */
  ultimo: string | null;
}

export interface PanelRutas {
  fecha: string;
  tarjetas: TarjetaRuta[];
  /** Quienes recorren sitios pero ese día no tienen ruta. */
  sinRuta: { id: number; nombre: string }[];
}

const nota = z
  .string()
  .trim()
  .max(60, 'Máximo 60 caracteres')
  .transform((v) => (v === '' ? null : v));

/** Agregar un sitio a un día de la semana tipo. */
export const planSitioSchema = z.object({
  supervisorId: idCoerce(),
  diaSemana: z.number().int().min(1, 'Elige el día').max(7, 'Elige el día'),
  sitioId: idCoerce(),
  nota: nota.nullish().transform((v) => v ?? null),
});
export type PlanSitioData = z.infer<typeof planSitioSchema>;

/** Cambiar la nota de un sitio de la ruta (vacía = sin nota). */
export const notaPlanSchema = z.object({ nota: nota.nullish().transform((v) => v ?? null) });
export type NotaPlanData = z.infer<typeof notaPlanSchema>;

/** Subir o bajar un sitio en la lista de su día. */
export const moverPlanSchema = z.object({ direccion: z.enum(['arriba', 'abajo']) });
export type MoverPlanData = z.infer<typeof moverPlanSchema>;

/** Copiar la semana tipo de alguien a otra persona (solo agrega lo que le falte). */
export const copiarPlanSchema = z
  .object({ desdeSupervisorId: idCoerce(), haciaSupervisorId: idCoerce() })
  .refine((v) => v.desdeSupervisorId !== v.haciaSupervisorId, { message: 'Elige a otra persona', path: ['desdeSupervisorId'] });
export type CopiarPlanData = z.infer<typeof copiarPlanSchema>;

/** Pasar todos los sitios de un día de una persona a otra (cubrir una ausencia), solo para esa fecha. */
export const pasarDiaSchema = z
  .object({ fecha: fechaSchema, deSupervisorId: idCoerce(), aSupervisorId: idCoerce() })
  .refine((v) => v.deSupervisorId !== v.aSupervisorId, { message: 'Elige a otro supervisor', path: ['aSupervisorId'] });
export type PasarDiaData = z.infer<typeof pasarDiaSchema>;

export const planQuerySchema = z.object({ supervisorId: idCoerce() });
export const diaQuerySchema = z.object({ supervisorId: idCoerce(), fecha: fechaSchema });
export type DiaQuery = z.infer<typeof diaQuerySchema>;
export const panelQuerySchema = z.object({ fecha: fechaSchema.optional() });
export type PanelQuery = z.infer<typeof panelQuerySchema>;

// ---------------------------------------------------------------------------------------------------------------------
// Cumplimiento de las rutas (A-133)
// ---------------------------------------------------------------------------------------------------------------------

/** Cuántos días como máximo se pueden ver de una vez. */
export const MAX_DIAS_CUMPLIMIENTO = 62;

export const cumplimientoQuerySchema = z
  .object({ desde: fechaSchema, hasta: fechaSchema, supervisorId: idCoerce().optional() })
  .refine((v) => v.desde <= v.hasta, { message: 'La fecha inicial no puede ser después de la final', path: ['desde'] })
  .refine((v) => sumarDias(v.desde, MAX_DIAS_CUMPLIMIENTO - 1) >= v.hasta, { message: `Pide como máximo ${MAX_DIAS_CUMPLIMIENTO} días`, path: ['hasta'] });
export type CumplimientoQuery = z.infer<typeof cumplimientoQuerySchema>;

/** Un día de una persona: lo planeado contra lo que cuenta como cumplido. */
export interface CeldaCumplimiento {
  fecha: string;
  /** Sitios que le tocaban ese día. */
  total: number;
  /** Llegadas que cuentan: verificadas o aceptadas por el jefe. */
  cumplidos: number;
  /** Llegadas sin verificar que esperan al jefe (no cuentan todavía). */
  porRevisar: number;
  /** Visitas extra de ese día (no cuentan para el porcentaje). */
  extras: number;
}

export interface FilaCumplimiento {
  supervisorId: number;
  nombre: string;
  /** Solo los días con ruta o con visitas extra. */
  dias: CeldaCumplimiento[];
  planeados: number;
  cumplidos: number;
  porRevisar: number;
  /** Llegadas rechazadas por el jefe en el periodo (no cuentan). */
  rechazadas: number;
  extras: number;
}

export interface CumplimientoRutas {
  desde: string;
  /** El último día que se cuenta (nunca después de hoy). */
  hasta: string;
  filas: FilaCumplimiento[];
  planeados: number;
  cumplidos: number;
  porRevisar: number;
}

// ---------------------------------------------------------------------------------------------------------------------
// Mi ruta y marcar llegada (A-132)
// ---------------------------------------------------------------------------------------------------------------------

/** Por qué visitó un sitio que no le tocaba (visita extra). */
export const MOTIVOS_VISITA_EXTRA = ['supervision_adicional', 'incidente', 'apoyo_guardia', 'solicitud_cliente', 'otro'] as const;
export type MotivoVisitaExtra = (typeof MOTIVOS_VISITA_EXTRA)[number];

export const MOTIVO_VISITA_EXTRA_LABEL: Record<MotivoVisitaExtra, string> = {
  supervision_adicional: 'Supervisión adicional',
  incidente: 'Incidente en el sitio',
  apoyo_guardia: 'Apoyo a un guardia',
  solicitud_cliente: 'Solicitud del cliente',
  otro: 'Otro',
};

/** Con una precisión peor que esta (en metros) el GPS no sirve para marcar: se pide reintentar. */
export const PRECISION_GPS_MAX_M = 150;

/** Un sitio de «Mi ruta» de hoy. */
export interface SitioMiRuta {
  sitioId: number;
  nombre: string;
  cliente: string;
  lat: number | null;
  lng: number | null;
  /** Qué tan cerca debe estar para poder marcar su llegada. */
  radioM: number;
  nota: string | null;
  /** Si hoy lo cubre en lugar de otra persona (pasar un día), el nombre de esa persona. */
  cubreA: string | null;
  visitado: boolean;
  /** Hora de su llegada (ISO). */
  llegadaEn: string | null;
  /** Foto de la llegada (URL firmada). */
  foto: string | null;
  /** La llegada quedó sin verificar (marcada sin conexión sin poder confirmar la ubicación). */
  sinVerificar: boolean;
  /** Decisión del jefe sobre una llegada sin verificar. */
  revision: RevisionLlegada | null;
  /** Si el jefe la rechazó, el motivo (y se puede volver a marcar). */
  rechazo: string | null;
}

/** Una visita extra: un sitio que no le tocaba hoy. */
export interface VisitaExtraDetalle {
  id: number;
  sitioId: number;
  sitio: string;
  cliente: string;
  motivo: MotivoVisitaExtra;
  motivoTexto: string | null;
  nota: string | null;
  registradaEn: string;
  foto: string | null;
  /** Cómo y desde dónde la hizo, y la decisión del jefe si no estaba verificada. */
  llegada: LlegadaDetalle;
  /** Quién la hizo (solo en la ruta de otra persona que ve el jefe). */
  persona?: string;
}

export interface MiRuta {
  fecha: string;
  sitios: SitioMiRuta[];
  extras: VisitaExtraDetalle[];
  visitados: number;
  total: number;
}

/** Un sitio cercano al que se puede hacer una visita extra. */
export interface SitioCercano {
  id: number;
  nombre: string;
  cliente: string;
  distanciaM: number;
}

const idCliente = z.uuid('Identificador inválido');
const iso = z.iso.datetime({ offset: true });
/** La ubicación es opcional solo en lo hecho sin conexión: ahí puede no haber GPS. */
const ubicacion = {
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  precisionM: z.coerce.number().min(0).max(1_000_000).optional(),
};
/**
 * Lo que dice el celular de una marca hecha sin conexión (A-160): que la persona confirmó que llegó aunque el GPS no lo pudo
 * confirmar, de dónde salió la ubicación y desde cuándo no hablaba con el servidor.
 */
const sinConexion = {
  /** La persona confirmó que llegó sin que el GPS lo verificara (solo sin conexión). */
  sinVerificar: z.stringbool().optional(),
  ubicacionOrigen: z.enum(['gps', 'ultima']).optional(),
  ubicacionEn: iso.optional(),
  sinConexionDesde: iso.optional(),
  /** De dónde salió la foto: 'app' = cámara en vivo de la app (con sitio, hora y coordenadas impresos); 'sistema' = la cámara o galería del celular (respaldo, A-162). */
  fotoOrigen: z.enum(['app', 'sistema']).optional(),
  /** Hora estimada de la marca si se hizo sin conexión (nunca en el futuro ni más de 72 h atrás; el servidor lo verifica). */
  capturadaEn: iso.optional(),
};

function revisarUbicacion(v: { lat?: number; lng?: number; precisionM?: number; sinVerificar?: boolean; capturadaEn?: string }, ctx: z.RefinementCtx) {
  if ((v.lat === undefined) !== (v.lng === undefined)) ctx.addIssue({ code: 'custom', path: ['lat'], message: 'Faltan las dos coordenadas' });
  if (!v.sinVerificar && (v.lat === undefined || v.lng === undefined || v.precisionM === undefined)) {
    ctx.addIssue({ code: 'custom', path: ['lat'], message: 'Falta tu ubicación' });
  }
  if (v.sinVerificar && !v.capturadaEn) ctx.addIssue({ code: 'custom', path: ['capturadaEn'], message: 'Falta la hora de la marca' });
}

/** Visita extra: la ubicación es opcional (si no hay, la visita queda por revisar), pero las coordenadas van las dos o ninguna. */
function revisarUbicacionExtra(v: { lat?: number; lng?: number; sinVerificar?: boolean; capturadaEn?: string }, ctx: z.RefinementCtx) {
  if ((v.lat === undefined) !== (v.lng === undefined)) ctx.addIssue({ code: 'custom', path: ['lat'], message: 'Faltan las dos coordenadas' });
  if (v.sinVerificar && !v.capturadaEn) ctx.addIssue({ code: 'custom', path: ['capturadaEn'], message: 'Falta la hora de la marca' });
}

/** Marcar la llegada a un sitio de la ruta de hoy: llega como multipart con `foto`, por eso los números se convierten. */
export const llegadaCreateSchema = z
  .object({
    idCliente,
    sitioId: z.coerce.number().int().positive(),
    ...ubicacion,
    ...sinConexion,
  })
  .superRefine(revisarUbicacion);
export type LlegadaCreateData = z.output<typeof llegadaCreateSchema>;

/** Visita extra: un sitio donde está y no le tocaba hoy. Motivo de la lista; «otro» pide el texto. */
export const visitaExtraCreateSchema = z
  .object({
    idCliente,
    sitioId: z.coerce.number().int().positive(),
    ...ubicacion,
    ...sinConexion,
    motivo: z.enum(MOTIVOS_VISITA_EXTRA, 'Elige el motivo'),
    motivoTexto: z
      .string()
      .trim()
      .max(150, 'Máximo 150 caracteres')
      .optional()
      .transform((v) => v || undefined),
    nota: z
      .string()
      .trim()
      .max(200, 'Máximo 200 caracteres')
      .optional()
      .transform((v) => v || undefined),
  })
  .superRefine((v, ctx) => {
    revisarUbicacionExtra(v, ctx);
    if (v.motivo === 'otro' && (v.motivoTexto?.length ?? 0) < 3) ctx.addIssue({ code: 'custom', path: ['motivoTexto'], message: 'Escribe el motivo' });
  });
export type VisitaExtraCreateData = z.output<typeof visitaExtraCreateSchema>;

/** El jefe acepta o rechaza una llegada sin verificar. Rechazar pide el motivo (y «otro», el texto). */
export const revisarLlegadaSchema = z
  .object({
    decision: z.enum(['aceptar', 'rechazar'], 'Elige aceptar o rechazar'),
    motivo: z.enum(MOTIVOS_RECHAZO_LLEGADA).optional(),
    motivoTexto: z
      .string()
      .trim()
      .max(200, 'Máximo 200 caracteres')
      .optional()
      .transform((v) => v || undefined),
  })
  .superRefine((v, ctx) => {
    if (v.decision !== 'rechazar') return;
    if (!v.motivo) ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Elige el motivo' });
    else if (v.motivo === 'otro' && (v.motivoTexto?.length ?? 0) < 3) ctx.addIssue({ code: 'custom', path: ['motivoTexto'], message: 'Escribe el motivo' });
  });
export type RevisarLlegadaData = z.output<typeof revisarLlegadaSchema>;
/** Lo que manda la pantalla (sin los campos que el esquema completa). */
export type RevisarLlegadaInput = z.input<typeof revisarLlegadaSchema>;

/** Sitio de la lista que el celular guarda para la visita extra sin internet. */
export type SitioVisita = Pick<SitioRuta, 'id' | 'nombre' | 'cliente' | 'lat' | 'lng' | 'radioM'>;

export const cercanosQuerySchema = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });
export type CercanosQuery = z.output<typeof cercanosQuerySchema>;
