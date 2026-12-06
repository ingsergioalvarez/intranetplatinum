import { z } from 'zod';
import type { ConclusionIncidencia, MotivoIncidencia } from './asistencia';
import { paginationQuerySchema } from './pagination';
import {
  MOTIVOS_FALTA,
  MOTIVOS_JUSTIFICAR,
  MOTIVOS_REVERTIR,
  medidaSchema,
  notaSchema,
  pedirNotaSiOtro,
} from './medidas';

/** Bitácora del guardia (DA-41): control interno de admin y supervisor; el guardia no la ve. */
export const TIPOS_EVENTO_BITACORA = [
  'retardo',
  'salida_anticipada',
  'comida_fuera',
  'racha',
  'falta',
  'no_se_presento',
  'incidencia_rostro',
  'rostro_registrado',
  'rostro_aprobado',
  'rostro_rechazado',
  'rostro_eliminado',
  'asignacion',
  'asignacion_cambio',
  'asignacion_fin',
  'grupo_alta',
  'grupo_baja',
  'cobertura',
  'cobertura_cancelada',
  'comida_sin_cierre',
  'sin_comida',
  'jornada_cerrada',
  'horas_extra',
  'medida_disciplinaria',
  'ausencia',
] as const;
export type TipoEventoBitacora = (typeof TIPOS_EVENTO_BITACORA)[number];

/** Los que el supervisor puede justificar; justificados no cuentan en el resumen ni en reportes. */
export const TIPOS_JUSTIFICABLES: readonly TipoEventoBitacora[] = [
  'retardo',
  'salida_anticipada',
  'comida_fuera',
  'falta',
  'no_se_presento',
];

/**
 * Incidencia = todo lo que salió mal con el guardia (DA-42): de asistencia (se justifican) o de
 * rostro (se revisan). Lo demás son movimientos administrativos (rostro, sitios, horarios, grupos).
 */
export const CATEGORIAS_BITACORA = ['incidencias', 'movimientos'] as const;
export type CategoriaBitacora = (typeof CATEGORIAS_BITACORA)[number];

export const CATEGORIA_BITACORA_LABEL: Record<CategoriaBitacora, string> = {
  incidencias: 'Incidencias',
  movimientos: 'Movimientos',
};

export const CLASES_INCIDENCIA = ['asistencia', 'rostro'] as const;
export type ClaseIncidencia = (typeof CLASES_INCIDENCIA)[number];

export const CLASE_INCIDENCIA_LABEL: Record<ClaseIncidencia, string> = {
  asistencia: 'Asistencia',
  rostro: 'Rostro',
};

export const TIPOS_INCIDENCIA: readonly TipoEventoBitacora[] = [
  'retardo',
  'salida_anticipada',
  'comida_fuera',
  'racha',
  'falta',
  'no_se_presento',
  'incidencia_rostro',
];

/** Clase de incidencia del evento, o null si es un movimiento. */
export const claseIncidencia = (tipo: TipoEventoBitacora): ClaseIncidencia | null =>
  tipo === 'incidencia_rostro' ? 'rostro' : TIPOS_INCIDENCIA.includes(tipo) ? 'asistencia' : null;

export const categoriaDeEvento = (tipo: TipoEventoBitacora): CategoriaBitacora =>
  claseIncidencia(tipo) ? 'incidencias' : 'movimientos';

export const ESTADOS_INCIDENCIA = ['pendientes', 'atendidas'] as const;
export type EstadoIncidencia = (typeof ESTADOS_INCIDENCIA)[number];

export const ESTADO_INCIDENCIA_LABEL: Record<EstadoIncidencia, string> = {
  pendientes: 'Sin atender',
  atendidas: 'Atendidas',
};

/**
 * Falta atenderla: la de rostro, mientras no se revise; la de asistencia, mientras no se justifique
 * (una nota no la atiende; las que no se pueden justificar sí salen con una nota).
 */
export function incidenciaPendiente(
  e: Pick<EventoBitacora, 'tipo' | 'incidencia' | 'justificacion' | 'comentarios' | 'decision'>,
) {
  const clase = claseIncidencia(e.tipo);
  if (clase === 'rostro') return !e.incidencia?.revisadaEn;
  if (clase !== 'asistencia' || e.justificacion || e.decision) return false;
  return TIPOS_JUSTIFICABLES.includes(e.tipo) || e.comentarios.length === 0;
}

/**
 * Cuenta en el resumen y en reportes: no justificada y no aceptada. Una falta sin revisar todavía no
 * cuenta (A-51): solo al confirmarla el supervisor. "No se presentó" es un aviso y no cuenta aparte.
 */
export const incidenciaCuenta = (e: Pick<EventoBitacora, 'tipo' | 'justificacion' | 'decision'>) => {
  if (e.tipo === 'no_se_presento') return false;
  if (e.tipo === 'falta' && e.decision?.tipo !== 'falta') return false;
  return !e.justificacion && e.decision?.tipo !== 'asistencia' && e.decision?.tipo !== 'superado';
};

/**
 * "No se presentó" que ya no es un aviso aparte (A-48): pasó a falta o el guardia llegó. Lo pone el
 * sistema, no una persona.
 */
export const DECISION_SUPERADO = 'superado' as const;

/** Falta con llegada tarde (DA-45): el supervisor acepta la asistencia o deja la falta. */
export const DECISIONES_FALTA = ['asistencia', 'falta'] as const;
export type DecisionFalta = (typeof DECISIONES_FALTA)[number];

export const decidirFaltaSchema = z.object({
  decision: z.enum(DECISIONES_FALTA, 'Elige aceptar la asistencia o dejar la falta'),
});
export type DecidirFaltaInput = z.infer<typeof decidirFaltaSchema>;

/**
 * Qué decide el supervisor ante un retardo (A-25), además de justificarlo: aceptarlo (el guardia se
 * queda y el retardo sigue contando, pero ya está atendido) o mandarlo a casa (cierra su jornada y
 * cuenta como falta; sus horas no cuentan).
 */
export const DECISIONES_RETARDO = ['aceptado', 'enviado_a_casa'] as const;
export type DecisionRetardo = (typeof DECISIONES_RETARDO)[number];

/** Si al mandarlo a casa el sitio queda sin guardia: quién se hace cargo. */
export const RESPONSABILIDADES_SITIO = ['queda_solo', 'cubrire', 'pedir_a_admin'] as const;
export type ResponsabilidadSitio = (typeof RESPONSABILIDADES_SITIO)[number];

export const decidirRetardoSchema = z
  .object({
    decision: z.enum(DECISIONES_RETARDO, 'Elige qué hacer con el retardo'),
    /** Obligatorio al mandarlo a casa; queda en la bitácora y en el aviso al guardia. */
    motivo: z.string().trim().max(200, 'Máximo 200 caracteres').optional(),
    responsabilidad: z.enum(RESPONSABILIDADES_SITIO).optional(),
  })
  .superRefine((d, ctx) => {
    if (d.decision === 'enviado_a_casa' && (d.motivo?.length ?? 0) < 3) {
      ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Escribe el motivo' });
    }
  });
export type DecidirRetardoInput = z.infer<typeof decidirRetardoSchema>;

/** Resultado de decidir un retardo. */
export interface ResultadoDecisionRetardo {
  /** El sitio se quedó sin guardia al mandarlo a casa. */
  sitioSolo: boolean;
}

export const TIPO_EVENTO_BITACORA_LABEL: Record<TipoEventoBitacora, string> = {
  retardo: 'Retardo',
  salida_anticipada: 'Salida anticipada',
  comida_fuera: 'Comida fuera del sitio',
  racha: 'Patrón',
  falta: 'Falta',
  no_se_presento: 'No se presentó',
  incidencia_rostro: 'Incidencia de rostro',
  rostro_registrado: 'Rostro registrado',
  rostro_aprobado: 'Rostro aprobado',
  rostro_rechazado: 'Rostro rechazado',
  rostro_eliminado: 'Rostro eliminado',
  asignacion: 'Asignación',
  asignacion_cambio: 'Cambio de horario',
  asignacion_fin: 'Fin de asignación',
  grupo_alta: 'Entró a grupo',
  grupo_baja: 'Salió de grupo',
  cobertura: 'Cobertura',
  cobertura_cancelada: 'Cobertura cancelada',
  comida_sin_cierre: 'Comida sin cierre',
  sin_comida: 'No registró comida',
  jornada_cerrada: 'Jornada cerrada',
  horas_extra: 'Horas extra',
  medida_disciplinaria: 'Medida disciplinaria',
  ausencia: 'Ausencia justificada',
};

const mesSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mes inválido (AAAA-MM)');

export const bitacoraQuerySchema = z.object({ mes: mesSchema });
export type BitacoraQuery = z.infer<typeof bitacoraQuerySchema>;

/** Incidencias de todos los guardias en un mes (lista general). */
export const incidenciasMesQuerySchema = paginationQuerySchema.extend({
  mes: mesSchema,
  clase: z.enum(CLASES_INCIDENCIA).optional(),
  estado: z.enum(ESTADOS_INCIDENCIA).optional(),
  /** Nombre o correo del guardia, o sitio. */
  q: z.string().trim().max(100).optional(),
});
export type IncidenciasMesQuery = z.infer<typeof incidenciasMesQuerySchema>;

/** Una fila por guardia en "Incidencias": cuántas tuvo en el mes y cuántas faltan por atender. */
export interface IncidenciasDeGuardia {
  guardia: { id: number; nombre: string; email: string; foto: string | null };
  asistencia: number;
  rostro: number;
  /** Sin atender, de las dos clases juntas. */
  pendientes: number;
  /** Sin atender de cada clase (A-200): el número de las pestañas de Incidencias cuenta solo lo pendiente. */
  pendientesAsistencia: number;
  pendientesRostro: number;
}

export const comentarioBitacoraSchema = z.object({
  texto: z.string().trim().min(1, 'Escribe el comentario').max(500, 'Máximo 500 caracteres'),
});
export type ComentarioBitacoraInput = z.infer<typeof comentarioBitacoraSchema>;

export const justificarBitacoraSchema = z
  .object({
    categoria: z.enum(MOTIVOS_JUSTIFICAR, 'Elige el motivo'),
    /** Obligatoria con "otro". */
    nota: notaSchema,
  })
  .superRefine(pedirNotaSiOtro);
export type JustificarBitacoraInput = z.infer<typeof justificarBitacoraSchema>;

/**
 * Confirmar una falta (A-48): lo contrario de justificarla. Cuenta como falta; el motivo es obligatorio
 * y puede llevar una medida disciplinaria.
 */
export const confirmarFaltaSchema = z
  .object({
    categoria: z.enum(MOTIVOS_FALTA, 'Elige el motivo'),
    nota: notaSchema,
    medida: medidaSchema,
  })
  .superRefine(pedirNotaSiOtro);
export type ConfirmarFaltaInput = z.infer<typeof confirmarFaltaSchema>;

/**
 * Revertir una decisión ya tomada (A-52): solo el admin, con motivo. El evento vuelve a quedar sin atender.
 * No se revierte lo que cerró una jornada (mandar a casa) ni lo que decidió el sistema.
 */
export const revertirDecisionSchema = z
  .object({
    categoria: z.enum(MOTIVOS_REVERTIR, 'Elige el motivo'),
    nota: notaSchema,
  })
  .superRefine(pedirNotaSiOtro);
export type RevertirDecisionInput = z.infer<typeof revertirDecisionSchema>;

/** ¿Se puede ofrecer "Revertir decisión" (al admin)? Hay decisión o justificación, y no es del sistema ni cerró la jornada. */
export const decisionRevertible = (e: Pick<EventoBitacora, 'justificacion' | 'decision'>) =>
  (!!e.justificacion || !!e.decision) && e.decision?.tipo !== 'superado' && e.decision?.tipo !== 'enviado_a_casa';

export interface ComentarioBitacora {
  id: number;
  texto: string;
  autor: string | null;
  createdAt: string;
}

export interface EventoBitacora {
  id: number;
  guardia: { id: number; nombre: string };
  tipo: TipoEventoBitacora;
  ocurrioEn: string;
  detalle: string;
  datos: Record<string, unknown> | null;
  sitio: { id: number; nombre: string } | null;
  /** Quién lo hizo (supervisor/admin); null si fue el sistema o el propio guardia. */
  actor: string | null;
  /** Foto de la marca o de la incidencia (URL firmada). */
  foto: string | null;
  marcacionId: number | null;
  incidencia: {
    id: number;
    motivo: MotivoIncidencia;
    revisadaPor: string | null;
    revisadaEn: string | null;
    conclusion: ConclusionIncidencia | null;
    nota: string | null;
  } | null;
  justificacion: { motivo: string; por: string | null; en: string } | null;
  /** Falta con llegada tarde: qué decidió el supervisor (DA-45). */
  decision: {
    tipo: DecisionFalta | DecisionRetardo | typeof DECISION_SUPERADO;
    por: string | null;
    en: string;
    /** Por qué se confirmó la falta (A-48). */
    motivo?: string | null;
  } | null;
  comentarios: ComentarioBitacora[];
}
