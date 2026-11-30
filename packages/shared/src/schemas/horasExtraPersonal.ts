import { z } from 'zod';
import type { EstadoHoraExtra } from './horasExtra';

/**
 * Horas extra del personal que checa en zonas (A-148): supervisores, administradores y RH con turno. Pasada la hora de salida
 * de su turno (más la tolerancia de las horas extra de los guardias), lo que trabajan de más queda por aprobar.
 *
 * Decide primero: de un supervisor, el administrador de su cartera; de un administrador o RH, RH; si no hay quién, RH y, en
 * última instancia, los administradores. RH siempre ve todas y puede aprobar o rechazar con motivo.
 */
export interface HoraExtraPersonal {
  id: number;
  persona: { id: number; nombre: string; rol: string };
  /** Día de la jornada (el de su entrada). */
  fecha: string;
  /** Cuándo terminaba su turno: desde ahí cuentan las horas extra. */
  desde: string;
  /** Cuándo checó su salida; null mientras sigue en turno. */
  hasta: string | null;
  minutos: number | null;
  estado: EstadoHoraExtra;
  resolucion: { por: string | null; en: string; nota: string | null } | null;
  creadaEn: string;
}

export const VISTAS_HORAS_EXTRA_PERSONAL = ['por_aprobar', 'todas'] as const;

export const horasExtraPersonalQuerySchema = z.object({
  /** "Por aprobar" (por omisión) trae lo que sigue abierto; "todas", también lo ya resuelto. */
  vista: z.enum(VISTAS_HORAS_EXTRA_PERSONAL).default('por_aprobar'),
});
export type HorasExtraPersonalQuery = z.infer<typeof horasExtraPersonalQuerySchema>;
