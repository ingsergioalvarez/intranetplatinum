import { z } from 'zod';
import { fechaSchema, idCoerce } from './comunes';

/**
 * Planeación de rutas (A-131). A cada supervisor (o administrador que recorre sitios) se le asignan sitios, cada uno con
 * su frecuencia: **cada semana** (un día de la semana), **cada quincena** (cada 15 días contados desde una fecha) o **una vez
 * al mes** (un día del mes). Encima de eso hay **ajustes por fecha**: agregar un sitio solo ese día o quitárselo solo ese día.
 * Los sitios se visitan sin orden fijo.
 */
export const FRECUENCIAS_RUTA = ['semanal', 'quincenal', 'mensual'] as const;
export type FrecuenciaRuta = (typeof FRECUENCIAS_RUTA)[number];

export const TEXTO_FRECUENCIA: Record<FrecuenciaRuta, string> = {
  semanal: 'Cada semana',
  quincenal: 'Cada 15 días',
  mensual: 'Una vez al mes',
};

/** Días de la semana: 1 = lunes … 7 = domingo. */
export const DIAS_SEMANA_RUTA = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;

export interface ReglaRuta {
  id: number;
  supervisorId: number;
  sitioId: number;
  frecuencia: FrecuenciaRuta;
  /** 1–7 (semanal). */
  diaSemana: number | null;
  /** 1–31 (mensual); en un mes más corto toca el último día. */
  diaMes: number | null;
  /** Primer día en que cuenta (AAAA-MM-DD). En la quincenal, es el día de la primera visita. */
  desde: string;
  /** Último día en que cuenta; null = sigue vigente. */
  hasta: string | null;
}

export type TipoAjusteRuta = 'agregar' | 'quitar';

export interface AjusteRuta {
  fecha: string;
  supervisorId: number;
  sitioId: number;
  tipo: TipoAjusteRuta;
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

/** Días que hay del primero al segundo (negativo si la segunda es anterior). */
export function diasDeDiferencia(desde: string, hasta: string): number {
  return Math.round((aUTC(hasta) - aUTC(desde)) / MS_DIA);
}

/** Suma (o resta) días a una fecha AAAA-MM-DD. */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(aUTC(fecha) + dias * MS_DIA).toISOString().slice(0, 10);
}

function ultimoDiaDelMes(fecha: string): number {
  const [a, m] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a!, m!, 0)).getUTCDate();
}

/** ¿Esta regla manda al supervisor a ese sitio en esa fecha? (sin contar los ajustes por fecha). */
export function reglaToca(regla: Pick<ReglaRuta, 'frecuencia' | 'diaSemana' | 'diaMes' | 'desde' | 'hasta'>, fecha: string): boolean {
  if (fecha < regla.desde) return false;
  if (regla.hasta && fecha > regla.hasta) return false;
  switch (regla.frecuencia) {
    case 'semanal':
      return diaSemanaDe(fecha) === regla.diaSemana;
    case 'quincenal':
      return diasDeDiferencia(regla.desde, fecha) % 15 === 0;
    case 'mensual': {
      if (!regla.diaMes) return false;
      const dia = Number(fecha.slice(8, 10));
      return dia === Math.min(regla.diaMes, ultimoDiaDelMes(fecha));
    }
    default:
      return false;
  }
}

export interface SitioDelDia {
  sitioId: number;
  /** De dónde viene: de su regla fija o de un ajuste para esa fecha. */
  origen: 'regla' | 'ajuste';
  reglaId: number | null;
}

/** Sitios que le tocan a un supervisor en una fecha: lo que dicen sus reglas, menos lo quitado y más lo agregado ese día. */
export function sitiosDelDia(fecha: string, supervisorId: number, reglas: ReglaRuta[], ajustes: AjusteRuta[]): SitioDelDia[] {
  const delDia = ajustes.filter((a) => a.fecha === fecha && a.supervisorId === supervisorId);
  const quitados = new Set(delDia.filter((a) => a.tipo === 'quitar').map((a) => a.sitioId));
  const lista = new Map<number, SitioDelDia>();
  for (const r of reglas) {
    if (r.supervisorId !== supervisorId || quitados.has(r.sitioId) || lista.has(r.sitioId)) continue;
    if (reglaToca(r, fecha)) lista.set(r.sitioId, { sitioId: r.sitioId, origen: 'regla', reglaId: r.id });
  }
  for (const a of delDia) {
    if (a.tipo === 'agregar' && !lista.has(a.sitioId)) lista.set(a.sitioId, { sitioId: a.sitioId, origen: 'ajuste', reglaId: null });
  }
  return [...lista.values()];
}

/** Cómo se lee una regla: «Cada semana, martes», «Cada 15 días desde el 3 de diciembre», «Una vez al mes, día 10». */
export function textoRegla(r: Pick<ReglaRuta, 'frecuencia' | 'diaSemana' | 'diaMes' | 'desde'>): string {
  if (r.frecuencia === 'semanal') return `Cada semana, ${DIAS_SEMANA_RUTA[r.diaSemana ?? 0] ?? ''}`;
  if (r.frecuencia === 'mensual') return `Una vez al mes, día ${r.diaMes}`;
  return `Cada 15 días (desde el ${r.desde.split('-').reverse().join('/')})`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Datos de la API
// ---------------------------------------------------------------------------------------------------------------------

export interface PersonaRuta {
  id: number;
  nombre: string;
  rol: string;
  /** Sitios con regla vigente. */
  sitiosAsignados: number;
}

export interface SitioRuta {
  id: number;
  nombre: string;
  cliente: string;
  lat: number | null;
  lng: number | null;
}

export interface SitioDelDiaDetalle extends SitioDelDia {
  nombre: string;
  cliente: string;
  lat: number | null;
  lng: number | null;
  /** «Cada semana, martes», o «Solo este día» si es un ajuste. */
  texto: string;
}

export interface DiaDeRuta {
  fecha: string;
  supervisorId: number;
  sitios: SitioDelDiaDetalle[];
}

export interface ReglaRutaDetalle extends ReglaRuta {
  sitio: string;
  cliente: string;
  texto: string;
}

export interface ConteoDia {
  fecha: string;
  total: number;
}

const fechaOpcional = fechaSchema.optional();

/** Una regla nueva. Se valida lo que pide cada frecuencia. */
export const reglaRutaSchema = z
  .object({
    supervisorId: idCoerce(),
    sitioId: idCoerce(),
    frecuencia: z.enum(FRECUENCIAS_RUTA, 'Elige cada cuándo'),
    diaSemana: z.number().int().min(1).max(7).optional(),
    diaMes: z.number().int().min(1).max(31).optional(),
    /** Desde cuándo cuenta. Si falta, desde hoy (en la quincenal es obligatoria: es la primera visita). */
    desde: fechaOpcional,
  })
  .superRefine((v, ctx) => {
    if (v.frecuencia === 'semanal' && !v.diaSemana) ctx.addIssue({ code: 'custom', path: ['diaSemana'], message: 'Elige el día de la semana' });
    if (v.frecuencia === 'mensual' && !v.diaMes) ctx.addIssue({ code: 'custom', path: ['diaMes'], message: 'Elige el día del mes' });
    if (v.frecuencia === 'quincenal' && !v.desde) ctx.addIssue({ code: 'custom', path: ['desde'], message: 'Elige la fecha de la primera visita' });
  });
export type ReglaRutaData = z.infer<typeof reglaRutaSchema>;

/** Dar por terminada una regla a partir de una fecha (ese día ya no cuenta). */
export const terminarReglaSchema = z.object({ fecha: fechaSchema });
export type TerminarReglaData = z.infer<typeof terminarReglaSchema>;

/** Agregar un sitio a un día, o quitarlo de ese día (solo esa fecha). */
export const ajusteRutaSchema = z.object({
  fecha: fechaSchema,
  supervisorId: idCoerce(),
  sitioId: idCoerce(),
  tipo: z.enum(['agregar', 'quitar']),
});
export type AjusteRutaData = z.infer<typeof ajusteRutaSchema>;

/** Pasar todos los sitios de un día de un supervisor a otro (cubrir una ausencia). */
export const pasarDiaSchema = z
  .object({ fecha: fechaSchema, deSupervisorId: idCoerce(), aSupervisorId: idCoerce() })
  .refine((v) => v.deSupervisorId !== v.aSupervisorId, { message: 'Elige a otro supervisor', path: ['aSupervisorId'] });
export type PasarDiaData = z.infer<typeof pasarDiaSchema>;

export const diaQuerySchema = z.object({ supervisorId: idCoerce(), fecha: fechaSchema });
export type DiaQuery = z.infer<typeof diaQuerySchema>;

export const reglasQuerySchema = z.object({ supervisorId: idCoerce() });

/** El calendario del mes (o de la semana): cuántos sitios le tocan cada día. Hasta 62 días. */
export const calendarioQuerySchema = z
  .object({ supervisorId: idCoerce(), desde: fechaSchema, hasta: fechaSchema })
  .refine((v) => v.hasta >= v.desde && diasDeDiferencia(v.desde, v.hasta) <= 62, { message: 'Rango de fechas inválido', path: ['hasta'] });
export type CalendarioQuery = z.infer<typeof calendarioQuerySchema>;
