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

export interface SitioDelDiaDetalle extends SitioDelDia {
  nombre: string;
  cliente: string;
  lat: number | null;
  lng: number | null;
  /** ¿Ya llegó y dejó evidencia? Las llegadas se marcan desde A-132. */
  visitado: boolean;
  /** Hora de la llegada (ISO), si ya la marcó. */
  llegadaEn: string | null;
}

export interface DiaDeRuta {
  fecha: string;
  supervisorId: number;
  nombre: string;
  sitios: SitioDelDiaDetalle[];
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
  visitados: number;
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
