import { z } from 'zod';
import { PRIORIDAD_REPORTE, type PrioridadReporte } from '../constants/reportes';

// ---------- Reglas de aviso por cliente (F3-09, D-016) ----------

export const DESTINOS_AVISO = ['supervisor', 'cliente', 'ambos'] as const;
export type DestinoAviso = (typeof DESTINOS_AVISO)[number];

export const DESTINO_AVISO_LABEL: Record<DestinoAviso, string> = {
  supervisor: 'Solo supervisor',
  cliente: 'Solo cliente',
  ambos: 'Supervisor y cliente',
};

export interface ReglasAviso {
  porDefecto: DestinoAviso;
  /** Excepciones por prioridad; si falta, aplica `porDefecto`. */
  porPrioridad: Partial<Record<PrioridadReporte, DestinoAviso>>;
}

export const reglasAvisoSchema = z.object({
  porDefecto: z.enum(DESTINOS_AVISO, 'Elige a quién se avisa'),
  porPrioridad: z
    .object(
      Object.fromEntries(PRIORIDAD_REPORTE.map((p) => [p, z.enum(DESTINOS_AVISO).nullish()])) as Record<
        PrioridadReporte,
        z.ZodOptional<z.ZodNullable<z.ZodEnum<{ [K in DestinoAviso]: K }>>>
      >,
    )
    .default({}),
});

export type ReglasAvisoInput = z.input<typeof reglasAvisoSchema>;

/** A quién se avisa de un reporte de esta prioridad. */
export function resolverDestino(reglas: ReglasAviso, prioridad: PrioridadReporte): DestinoAviso {
  return reglas.porPrioridad[prioridad] ?? reglas.porDefecto;
}

export const avisaASupervisor = (d: DestinoAviso) => d === 'supervisor' || d === 'ambos';
export const avisaACliente = (d: DestinoAviso) => d === 'cliente' || d === 'ambos';

// ---------- Avisos en la app (F3-10) ----------

export const TIPOS_AVISO = [
  'reporte_nuevo',
  'reporte_estatus',
  'reporte_comentario',
  // Asistencia (A-17)
  'rostro_pendiente',
  'rostro_suplantacion',
  'rostro_duplicado',
  'rostro_pantalla',
  'rostro_reto',
  // Para el guardia (DA-34) y retardo para supervisores (DA-33)
  'rostro_aprobado',
  'rostro_rechazado',
  'cuenta_intento',
  'asignacion',
  'grupo',
  'retardo',
  'marca_alerta',
  'horas_extra',
  'cobertura',
  'emergencia',
  // Monitoreo del C2 (A-61): un sitio se quedó sin guardia o ya tiene uno.
  'c2_sitio',
  // Rutas de supervisión (A-132): ruta completa y visitas extra.
  'ruta',
] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number];

export interface Aviso {
  id: number;
  tipo: TipoAviso;
  /** Título del aviso: el propio si lo tiene (A-22) o el genérico del tipo; siempre viene lleno. */
  titulo: string;
  mensaje: string;
  reporteId: number | null;
  /** Pantalla a la que lleva el aviso (avisos que no son de un reporte). */
  ruta?: string | null;
  /** Miniatura de la foto de evidencia (incidencias de rostro), URL firmada. */
  foto?: string | null;
  leido: boolean;
  /** Ya lo atendió alguien (A-54): quién, cuándo y con qué resultado ("Aprobado", "Falta confirmada"…). */
  atendido?: { por: string | null; en: string; resultado: string } | null;
  createdAt: string;
}

export interface BandejaAvisos {
  items: Aviso[];
  noLeidos: number;
}

/** Título del aviso: el propio (A-22) o, si no tiene, el genérico de su tipo. Largo máximo de la columna. */
export const TITULO_AVISO_MAX = 80;
export const tituloDeAviso = (tipo: TipoAviso, titulo?: string | null) =>
  titulo?.trim().slice(0, TITULO_AVISO_MAX) || TITULO_AVISO[tipo];

/** Título genérico de cada tipo de aviso, cuando el aviso no trae uno propio (A-20, A-22). */
export const TITULO_AVISO: Record<TipoAviso, string> = {
  reporte_nuevo: 'Nuevo reporte',
  reporte_estatus: 'Reporte actualizado',
  reporte_comentario: 'Nuevo comentario',
  rostro_pendiente: 'Rostro por revisar',
  rostro_suplantacion: 'Posible suplantación',
  rostro_duplicado: 'Rostro ya registrado',
  rostro_pantalla: 'Pantalla o foto',
  rostro_reto: 'Gesto no completado',
  rostro_aprobado: 'Rostro aprobado',
  rostro_rechazado: 'Rostro rechazado',
  cuenta_intento: 'Intento con tu cuenta',
  asignacion: 'Tu sitio y horario',
  grupo: 'Tu grupo',
  retardo: 'Retardo',
  marca_alerta: 'Marca con alerta',
  horas_extra: 'Horas extra',
  cobertura: 'Turno sin cubrir',
  emergencia: 'Emergencia',
  c2_sitio: 'Sitio del C2',
  ruta: 'Ruta de supervisión',
};

// ---------- Notificaciones push (A-20) ----------

/** Suscripción de un navegador (`PushSubscription.toJSON()`). */
export const suscripcionPushSchema = z.object({
  endpoint: z.url('Suscripción inválida').max(2000),
  keys: z.object({
    p256dh: z.string().min(10).max(255),
    auth: z.string().min(8).max(255),
  }),
  /** Perfil rápido guardado en este celular: mientras exista, este celular recibe los avisos de la cuenta (A-77). */
  dispositivoId: z.coerce.number().int().positive().optional(),
});
export type SuscripcionPushInput = z.infer<typeof suscripcionPushSchema>;

export const quitarSuscripcionPushSchema = z.object({ endpoint: z.url().max(2000) });
export type QuitarSuscripcionPushInput = z.infer<typeof quitarSuscripcionPushSchema>;

/** Clave pública del servicio; `null` si el servidor no tiene push configurado. */
export interface ClavePush {
  publicKey: string | null;
}

/** Lo que el service worker recibe en cada push. */
export interface PayloadPush {
  titulo: string;
  cuerpo: string;
  /** Pantalla a la que lleva al tocar la notificación. */
  ruta: string;
  tipo: TipoAviso | 'tip';
  /** Alerta urgente (A-60): suena, vibra y no se descarta sola. */
  urgente?: boolean;
  /** Celular compartido (A-77): a qué cuenta pertenece el aviso, para pedir su PIN al tocarlo. */
  para?: number;
}
