import { z } from 'zod';
import type { FilaAsistencia } from './asistencia';
import { fechaSchema } from './comunes';
import { paginationQuerySchema } from './pagination';
import type { Paginated } from '../types/api';
import type { FilaChecadasZona } from './tableroChecadas';

/**
 * Asistencia de todo el personal en una sola tabla (A-197): los guardias (por sitio y turno) y la oficina (supervisores,
 * administradores y RH, que checan en zonas), con el mismo formato de fila.
 */
export const GRUPOS_PERSONAL = ['todos', 'guardias', 'oficina'] as const;
export type GrupoPersonal = (typeof GRUPOS_PERSONAL)[number];

export const GRUPO_PERSONAL_LABEL: Record<GrupoPersonal, string> = {
  todos: 'Todo el personal',
  guardias: 'Guardias',
  oficina: 'Oficina',
};

export const personalDelDiaQuerySchema = paginationQuerySchema.extend({
  /** Día `AAAA-MM-DD`; sin él, hoy. */
  fecha: fechaSchema.optional(),
  /** Busca en el nombre (y en el correo o el sitio de los guardias). */
  q: z.string().trim().max(100).optional(),
  soloAlertas: z.stringbool().optional(),
  grupo: z.enum(GRUPOS_PERSONAL).default('todos'),
});
export type PersonalDelDiaQuery = z.infer<typeof personalDelDiaQuerySchema>;

/** Una fila de la tabla: un guardia (con su jornada o su turno) o una persona de oficina (con sus checadas en zonas). */
export type FilaPersonalDia = { tipo: 'guardia'; fila: FilaAsistencia } | { tipo: 'oficina'; fila: FilaChecadasZona };

export interface PersonalDelDia extends Paginated<FilaPersonalDia> {
  fecha: string;
  /** ¿Es día laboral de la oficina según su horario base? */
  esDiaLaboral: boolean;
  /** Nombre del día sin trabajo, si lo es. */
  diaSinTrabajo: string | null;
}
