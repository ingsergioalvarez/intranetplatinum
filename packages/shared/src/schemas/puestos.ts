import { z } from 'zod';
import { horaSchema, sitioSchema } from './clientes';
import { horaSalida, type DiasTurno } from './turnos';

// ---------- Puestos del sitio (A-102): lo que el sitio necesita cubrir ----------

/** Días que se cubre un puesto: todos los días o ciertos días de la semana (0 = domingo … 6 = sábado). */
export type DiasPuesto = Extract<DiasTurno, { tipo: 'diario' | 'semanal' }>;

export const diasPuestoSchema = z.discriminatedUnion(
  'tipo',
  [
    z.object({ tipo: z.literal('diario') }),
    z.object({
      tipo: z.literal('semanal'),
      semana: z
        .array(z.number().int().min(0).max(6))
        .min(1, 'Elige al menos un día')
        .transform((d) => [...new Set(d)].sort()),
    }),
  ],
  'Elige qué días se cubre',
);

export const PRESENTES_MAX = 10;

/** Alta y edición de un puesto (se manda completo en ambos casos). */
export const puestoSchema = z.object({
  nombre: z.string().trim().min(2, 'Escribe el nombre del puesto').max(80, 'Máximo 80 caracteres'),
  horas: z.coerce
    .number('Escribe las horas')
    .int('Solo horas enteras')
    .min(1, 'Mínimo 1 hora')
    .max(24, 'Máximo 24 horas'),
  horaEntrada: horaSchema,
  dias: diasPuestoSchema,
  presentes: z.coerce
    .number('Escribe cuántos guardias')
    .int('Solo números enteros')
    .min(1, 'Mínimo 1 guardia')
    .max(PRESENTES_MAX, `Máximo ${PRESENTES_MAX} guardias`),
});
export type PuestoInput = z.input<typeof puestoSchema>;
export type PuestoData = z.output<typeof puestoSchema>;

/** Cómo está cubierto un puesto en los próximos días. */
export const ESTADOS_PUESTO = ['sin_horario', 'cubierto', 'a_medias', 'sin_asignar'] as const;
export type EstadoPuesto = (typeof ESTADOS_PUESTO)[number];

export const ESTADO_PUESTO_LABEL: Record<EstadoPuesto, string> = {
  sin_horario: 'Sin horario',
  cubierto: 'Cubierto',
  a_medias: 'Cubierto a medias',
  sin_asignar: 'Sin asignar',
};

/** Por qué un día queda sin cubrir. */
export const MOTIVOS_HUECO = ['sin_asignar', 'descanso', 'ausencia', 'horas', 'guardias'] as const;
export type MotivoHueco = (typeof MOTIVOS_HUECO)[number];

export const MOTIVO_HUECO_LABEL: Record<MotivoHueco, string> = {
  sin_asignar: 'Nadie asignado',
  descanso: 'Los guardias asignados descansan',
  ausencia: 'Ausencia o cobertura en otro sitio',
  horas: 'Faltan horas del turno',
  guardias: 'Faltan guardias a la vez',
};

/** Un día con horas sin cubrir. */
export interface HuecoPuesto {
  fecha: string;
  tramos: { desde: string; hasta: string }[];
  motivo: MotivoHueco;
  /** true = en todo el horario no hay ni un guardia; false = hay alguien, pero menos de los que pide el puesto (A-114). */
  sinNadie: boolean;
}

/** Días hacia adelante (desde hoy) que se revisan para el estado y los avisos de un puesto. */
export const DIAS_REVISION_PUESTO = 14;

export interface Puesto {
  id: number;
  sitioId: number;
  nombre: string;
  /** null = el puesto aún no tiene horario y no exige nada. */
  horas: number | null;
  horaEntrada: string | null;
  horaSalida: string | null;
  dias: DiasPuesto;
  presentes: number;
  estado: EstadoPuesto;
  /** Días con horas sin cubrir en los próximos días revisados. */
  huecos: HuecoPuesto[];
  /** Guardias distintos asignados (vigentes o próximos) a este puesto. */
  asignados: number;
  /** Cuántos hacen falta según el turno con el que están asignados (null si aún no hay turno). */
  necesarios: number | null;
}

/** Estado de cobertura de un sitio: el peor de sus puestos con horario. */
export interface EstadoSitio {
  sitioId: number;
  estado: EstadoPuesto;
  /** Días con hueco en los próximos días revisados (el peor puesto). */
  diasConHueco: number;
}

/** Texto corto del horario de un puesto: "24 h · de 08:00 a 08:00". */
export const textoVentana = (horas: number, horaEntrada: string) => `${horas} h · de ${horaEntrada} a ${horaSalida(horas, horaEntrada)}`;

/** Puestos que puede crear el alta de un sitio (A-105, A-106). */
export const PUESTOS_ALTA_MAX = 10;

/**
 * Alta de un sitio (A-103, A-105): sus datos y sus puestos (de 1 a 10, con nombres distintos); es obligatorio al menos
 * uno, porque ningún sitio nace sin requerimiento.
 */
export const sitioCrearSchema = sitioSchema.extend({
  puestos: z
    .array(puestoSchema, 'Define qué necesita el sitio')
    .min(1, 'Define qué necesita el sitio')
    .max(PUESTOS_ALTA_MAX, `Máximo ${PUESTOS_ALTA_MAX} puestos al crear el sitio`)
    .refine((p) => new Set(p.map((x) => x.nombre.toLowerCase())).size === p.length, 'Los puestos deben llamarse distinto'),
});
export type SitioCrearInput = z.input<typeof sitioCrearSchema>;
export type SitioCrearData = z.output<typeof sitioCrearSchema>;
