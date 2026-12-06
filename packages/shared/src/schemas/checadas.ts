import { z } from 'zod';
import { descriptorSchema, desdeJson, type AlertaMarcacion, type MiRostro, type TipoMarcacion } from './asistencia';
import { puntoEnZona, type Zona } from './zonas';

// ---------- Checadas de supervisores y administradores en zonas (A-119a) ----------

/** Por qué checó fuera de todas las zonas (solo se pide si hay señal y no está en ninguna zona registrada). */
export const MOTIVOS_FUERA_ZONA = ['visita_cliente', 'en_ruta', 'reunion_externa', 'otro'] as const;
export type MotivoFueraZona = (typeof MOTIVOS_FUERA_ZONA)[number];

export const MOTIVO_FUERA_ZONA_LABEL: Record<MotivoFueraZona, string> = {
  visita_cliente: 'Visita a un cliente',
  en_ruta: 'En ruta',
  reunion_externa: 'Reunión externa',
  otro: 'Otro',
};

/** Una checada en zonas llega como multipart (con `foto` en entrada y salida): por eso los números se convierten. */
export const checadaZonaCreateSchema = z
  .object({
    /** Generado en el dispositivo: evita duplicados si la misma checada se envía dos veces. */
    idCliente: z.uuid('Identificador inválido'),
    tipo: z.enum(['entrada', 'inicio_comida', 'fin_comida', 'salida'], 'Tipo de checada inválido'),
    // La ubicación es opcional: sin GPS o sin señal nunca se bloquea, queda con la alerta "sin ubicación".
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    precisionM: z.coerce.number().min(0).max(1_000_000).optional(),
    intento: z.coerce.number().int().min(1).max(99).default(1),
    descriptor: desdeJson(descriptorSchema).optional(),
    sinLentes: z.stringbool().optional(),
    conLentes: z.stringbool().optional(),
    posiblePantalla: z.stringbool().optional(),
    vidaPantalla: z.coerce.number().min(0).max(1).optional(),
    horaCelular: z.iso.datetime({ offset: true }).optional(),
    /** Solo si se checó sin conexión: hora estimada de la checada (nunca en el futuro ni más de 72 h atrás). */
    capturadaEn: z.iso.datetime({ offset: true }).optional(),
    /** Motivo de estar fuera de todas las zonas (obligatorio solo en ese caso, con señal). */
    motivoFuera: z.enum(MOTIVOS_FUERA_ZONA).optional(),
    motivoTexto: z
      .string()
      .trim()
      .max(150, 'Máximo 150 caracteres')
      .optional()
      .transform((v) => v || undefined),
    /** Nota opcional (por ejemplo, por qué no hay ubicación). */
    nota: z
      .string()
      .trim()
      .max(200, 'Máximo 200 caracteres')
      .optional()
      .transform((v) => v || undefined),
  })
  .superRefine((v, ctx) => {
    if ((v.lat === undefined) !== (v.lng === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['lat'], message: 'Faltan las dos coordenadas' });
    }
    if (v.motivoFuera === 'otro' && (v.motivoTexto?.length ?? 0) < 3) {
      ctx.addIssue({ code: 'custom', path: ['motivoTexto'], message: 'Escribe el motivo' });
    }
  });
export type ChecadaZonaCreate = z.input<typeof checadaZonaCreateSchema>;
export type ChecadaZonaCreateData = z.output<typeof checadaZonaCreateSchema>;

/** "Visita a un cliente", o el texto escrito si eligió "Otro". */
export const textoMotivoFuera = (motivo: MotivoFueraZona, texto?: string | null) =>
  motivo === 'otro' ? (texto?.trim() ?? '') : MOTIVO_FUERA_ZONA_LABEL[motivo];

// ---------- Guardias que checan en las oficinas de Platinum (A-119b) ----------

/** Por qué un guardia checa en las oficinas: obligatorio, una sola lista para todos los guardias. */
export const MOTIVOS_OFICINA = ['capacitacion', 'uniforme_equipo', 'tramite', 'reunion', 'otro'] as const;
export type MotivoOficina = (typeof MOTIVOS_OFICINA)[number];

export const MOTIVO_OFICINA_LABEL: Record<MotivoOficina, string> = {
  capacitacion: 'Capacitación',
  uniforme_equipo: 'Entrega o recepción de uniforme o equipo',
  tramite: 'Trámite administrativo (documentos, nómina)',
  reunion: 'Reunión con mi supervisor o administrador',
  otro: 'Otro',
};

/** Checada de un guardia en las oficinas (multipart con `foto`): solo entrada y salida, con ubicación y motivo obligatorios. */
export const checadaOficinaCreateSchema = z
  .object({
    idCliente: z.uuid('Identificador inválido'),
    tipo: z.enum(['entrada', 'salida'], 'Tipo de checada inválido'),
    lat: z.coerce.number('Falta la ubicación').min(-90).max(90),
    lng: z.coerce.number('Falta la ubicación').min(-180).max(180),
    precisionM: z.coerce.number().min(0).max(1_000_000).optional(),
    intento: z.coerce.number().int().min(1).max(99).default(1),
    descriptor: desdeJson(descriptorSchema).optional(),
    sinLentes: z.stringbool().optional(),
    conLentes: z.stringbool().optional(),
    posiblePantalla: z.stringbool().optional(),
    vidaPantalla: z.coerce.number().min(0).max(1).optional(),
    horaCelular: z.iso.datetime({ offset: true }).optional(),
    /** El motivo viaja en el mismo campo que el de las zonas para compartir la cámara. */
    motivoFuera: z.enum(MOTIVOS_OFICINA, 'Elige el motivo'),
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
    if (v.motivoFuera === 'otro' && (v.motivoTexto?.length ?? 0) < 3) {
      ctx.addIssue({ code: 'custom', path: ['motivoTexto'], message: 'Escribe el motivo' });
    }
  });
export type ChecadaOficinaCreate = z.input<typeof checadaOficinaCreateSchema>;
export type ChecadaOficinaCreateData = z.output<typeof checadaOficinaCreateSchema>;

/** "Capacitación", o el texto escrito si eligió "Otro". */
export const textoMotivoOficina = (motivo: MotivoOficina, texto?: string | null) =>
  motivo === 'otro' ? (texto?.trim() ?? '') : MOTIVO_OFICINA_LABEL[motivo];

/** Una checada ya registrada. */
export interface ChecadaZona {
  id: number;
  tipo: TipoMarcacion;
  /** Hora del servidor (ISO). */
  registradaEn: string;
  /** Zona donde estaba, con el nombre que tenía al checar; null si estaba fuera de todas o sin ubicación. */
  zona: { id: number | null; nombre: string } | null;
  fueraDeZona: boolean;
  motivoFuera: string | null;
  nota: string | null;
  lat: number | null;
  lng: number | null;
  precisionM: number | null;
  alertas: AlertaMarcacion[];
  /** URL firmada de la foto (entrada y salida). */
  foto: string | null;
}

/** La jornada de hoy de una persona que checa en zonas. */
export interface JornadaZona {
  entrada: ChecadaZona;
  inicioComida: ChecadaZona | null;
  finComida: ChecadaZona | null;
  salida: ChecadaZona | null;
}

/** Una zona activa con su forma, para saber en qué zona se está (también sin conexión). */
export type ZonaParaChecar = Pick<Zona, 'id' | 'nombre' | 'esBase' | 'forma' | 'lat' | 'lng' | 'radioM' | 'puntos' | 'orden'>;

export interface EstadoChecadaZona {
  jornada: JornadaZona | null;
  permitidas: TipoMarcacion[];
  rostro: MiRostro;
  /** Todas las zonas activas (la clasificación se hace con todas, no solo con la propia). */
  zonas: ZonaParaChecar[];
  /** Ids de las zonas que tiene asignadas (solo es una referencia). */
  misZonas: number[];
}

/** Qué se puede checar después de cada tipo; la comida es opcional (quien anda en ruta puede no comer en un lugar fijo). */
export function permitidasEnZona(ultima: TipoMarcacion | null): TipoMarcacion[] {
  switch (ultima) {
    case 'entrada':
      return ['inicio_comida', 'salida'];
    case 'inicio_comida':
      return ['fin_comida'];
    case 'fin_comida':
      return ['salida'];
    default:
      return ['entrada'];
  }
}

/**
 * En qué zona está un punto: la suya si cae en ella; si no, la que lo contiene (la de menor área aproximada si hay varias);
 * null si está fuera de todas. `otra` = cayó en una zona que no es ninguna de las suyas (solo si tiene alguna).
 */
export function clasificarPunto(
  zonas: ZonaParaChecar[],
  misZonas: number[],
  punto: { lat: number; lng: number },
): { zona: ZonaParaChecar | null; otra: boolean } {
  const dentro = zonas.filter((z) => puntoEnZona(z, punto));
  if (dentro.length === 0) return { zona: null, otra: false };
  const suya = dentro.find((z) => misZonas.includes(z.id));
  const elegida = suya ?? [...dentro].sort((a, b) => (a.radioM ?? Infinity) - (b.radioM ?? Infinity))[0];
  return { zona: elegida, otra: !suya && misZonas.length > 0 };
}
