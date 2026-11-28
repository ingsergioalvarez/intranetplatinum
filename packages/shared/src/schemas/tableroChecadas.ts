import { z } from 'zod';
import type { ChecadaZona } from './checadas';
import { fechaSchema } from './comunes';

// ---------- Quién checó dónde (A-119c) ----------

/** Días de la semana: 1 = lunes … 7 = domingo. */
export const DIAS_SEMANA = [1, 2, 3, 4, 5, 6, 7] as const;
export const DIA_SEMANA_CORTO: Record<number, string> = { 1: 'L', 2: 'M', 3: 'M', 4: 'J', 5: 'V', 6: 'S', 7: 'D' };
export const DIA_SEMANA_LABEL: Record<number, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
};

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:MM)');

/** Horario base de las checadas en zonas: el mismo para todos. */
export const configChecadasSchema = z
  .object({
    horaEntrada: hora,
    horaSalida: hora,
    dias: z
      .array(z.number().int().min(1).max(7))
      .min(1, 'Elige al menos un día')
      .transform((d) => [...new Set(d)].sort((a, b) => a - b)),
    /** Minutos de tolerancia sobre la hora de entrada: dentro de ella no es retardo. */
    toleranciaMin: z.coerce.number('Escribe los minutos').int().min(0, 'Mínimo 0').max(120, 'Máximo 120'),
    /** Duración de la comida; más que esto se marca "comida larga". */
    comidaMin: z.coerce.number('Escribe los minutos').int().min(0, 'Mínimo 0').max(240, 'Máximo 240'),
  })
  .refine((v) => v.horaEntrada < v.horaSalida, { path: ['horaSalida'], message: 'La salida debe ser después de la entrada' });
export type ConfigChecadasInput = z.input<typeof configChecadasSchema>;
export type ConfigChecadas = z.output<typeof configChecadasSchema>;

/** Valores de partida mientras nadie edite el horario. */
export const CONFIG_CHECADAS_BASE: ConfigChecadas = {
  horaEntrada: '09:00',
  horaSalida: '18:00',
  dias: [1, 2, 3, 4, 5],
  toleranciaMin: 10,
  comidaMin: 60,
};

export const diaSinTrabajoSchema = z.object({
  fecha: fechaSchema,
  nombre: z.string().trim().min(2, 'Escribe el nombre').max(100, 'Máximo 100 caracteres'),
});
export type DiaSinTrabajoInput = z.input<typeof diaSinTrabajoSchema>;

export interface DiaSinTrabajo {
  id: number;
  fecha: string;
  nombre: string;
}

export const tableroChecadasFiltroSchema = z.object({
  /** Día a consultar (AAAA-MM-DD); sin él, hoy. */
  fecha: fechaSchema.optional(),
  zonaId: z.coerce.number().int().positive().optional(),
  /** Busca en el nombre. */
  q: z.string().trim().max(100).optional(),
});
export type TableroChecadasFiltro = z.infer<typeof tableroChecadasFiltroSchema>;

export const noChecaZonaSchema = z.object({ noChecaZona: z.boolean() });

export type EstadoDiaChecada = 'a_tiempo' | 'tarde' | 'falta' | 'pendiente' | 'excluida' | 'dia_sin_trabajo';

export const ESTADO_DIA_CHECADA_LABEL: Record<EstadoDiaChecada, string> = {
  a_tiempo: 'A tiempo',
  tarde: 'Tarde',
  falta: 'Falta',
  pendiente: 'Sin checar aún',
  excluida: 'No checa',
  dia_sin_trabajo: 'Día sin trabajo',
};

/** Un supervisor o administrador en el día consultado. */
export interface FilaChecadasZona {
  persona: { id: number; nombre: string; rol: string; noChecaZona: boolean };
  /** Su turno del catálogo (A-144) con la hora de entrada y la de salida; null = horario base. */
  turno: { id: number; nombre: string; horaEntrada: string; horaSalida: string } | null;
  estado: EstadoDiaChecada;
  /** Minutos después de la hora de entrada (solo si llegó pasada la tolerancia). */
  minutosTarde: number | null;
  entrada: ChecadaZona | null;
  inicioComida: ChecadaZona | null;
  finComida: ChecadaZona | null;
  salida: ChecadaZona | null;
  /** Entrada a salida menos la comida; null mientras no haya salida. */
  minutosTrabajados: number | null;
  /** Ya entró, no ha salido y el día consultado es hoy. */
  enCurso: boolean;
  /** Entró y no checó salida en un día que ya pasó. */
  sinSalida: boolean;
  /** Lo que duró la comida (si regresó). */
  minutosComida: number | null;
  comidaLarga: boolean;
}

/** Un guardia que checó en las oficinas de Platinum (A-119b). */
export interface FilaOficina {
  guardia: { id: number; nombre: string };
  entrada: ChecadaZona;
  salida: ChecadaZona | null;
  motivo: string | null;
  minutos: number | null;
}

export interface TableroChecadas {
  fecha: string;
  /** Día laboral según el horario base (y no es día sin trabajo). */
  esDiaLaboral: boolean;
  /** Nombre del día sin trabajo, si lo es. */
  diaSinTrabajo: string | null;
  config: ConfigChecadas;
  resumen: { aTiempo: number; tarde: number; falta: number; alertas: number };
  personas: FilaChecadasZona[];
  oficina: FilaOficina[];
}

export interface AjustesChecadas {
  config: ConfigChecadas;
  dias: DiaSinTrabajo[];
  /** Quién no checa en zonas (para apagarlo o encenderlo). */
  personas: { id: number; nombre: string; rol: string; noChecaZona: boolean }[];
}
