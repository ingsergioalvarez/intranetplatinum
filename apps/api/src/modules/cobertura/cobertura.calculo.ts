import {
  diasDe,
  duracionPatronMin,
  horaLegible,
  puestoRequiereDia,
  sumarDiasFecha,
  trabajaEl,
  type CoberturaSitio,
  type DiasPuesto,
  type DiaCobertura,
  type GuardiaCobertura,
  type SituacionGuardia,
  type TurnoCobertura,
  type TurnoDiaCobertura,
} from '@platinum/shared';
import { inicioDelDia } from '../../core';
import { MIN_FALTA, MIN_NO_SE_PRESENTO, type TurnoProgramado } from '../asistencia/vigilancia';

/** Lo que realmente pasó en el sitio, para pintar los días que ya empezaron. */
export interface RealesCobertura {
  turnosDia: {
    usuarioId: number;
    programadaEntrada: Date;
    entradaId: number | null;
    noSePresentoEn: Date | null;
    faltaEn: Date | null;
  }[];
  entradas: { usuarioId: number; registradaEn: Date }[];
  /** Jornadas del sitio con su entrada y su salida final (null = sigue abierta), para quien sigue en horas extra. */
  jornadas?: { usuarioId: number; desde: Date; hasta: Date | null }[];
  /** Horas extra no rechazadas, por guardia y día de la jornada. */
  extras: { usuarioId: number; fecha: string }[];
}

/** Lo que un sitio necesita cubrir (A-102): un puesto con horario. */
export interface PuestoCobertura {
  id: number;
  sitio: { id: number; nombre: string };
  nombre: string;
  horas: number;
  horaEntrada: string;
  dias: DiasPuesto;
  /** Posición entre todos los puestos del sitio (A-113): le da su color en pantalla. */
  orden?: number;
  /** Guardias que deben estar a la vez (A-116); 1 si no se indica. */
  presentes?: number;
}

export interface EntradaCobertura {
  sitio: { id: number; nombre: string };
  desde: string;
  hasta: string;
  turnos: TurnoProgramado[];
  /** Puestos con horario del sitio: exigen su franja aunque nadie esté asignado. */
  puestos?: PuestoCobertura[];
  reales: RealesCobertura;
  ahora: Date;
}

/** Una entrada hasta 3 h antes de la hora cuenta para el turno (igual que la vigilancia). */
const ANTES_MS = 3 * 3_600_000;
/** Tope de la ventana para ligar una entrada con el turno cuando no hay registro del turno. */
const DESPUES_MAX_MIN = 6 * 60;
/** Pasado este tiempo sin entrada ni registro del turno, ya no se sabe qué pasó. */
const VENTANA_SIN_REGISTRO_MIN = MIN_FALTA + 30;

const minutosDe = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

interface Franja extends TurnoCobertura {
  durMin: number;
  /** Turno fijo del sitio: si nadie lo cubre un día de su vigencia, es un hueco. */
  base: boolean;
}

const claveDe = (horaInicio: string, durMin: number) => `${horaInicio}|${durMin}`;

function franjasDe(turnos: TurnoProgramado[], puestos: PuestoCobertura[] = []): Franja[] {
  const mapa = new Map<string, Franja>();
  for (const t of turnos) {
    const dur = t.patron.horaInicio ? duracionPatronMin(t.patron) : null;
    if (!t.patron.horaInicio || !dur) continue;
    const clave = claveDe(t.patron.horaInicio, dur);
    const base = !t.coberturaId && t.patron.tipo !== 'eventual';
    const actual = mapa.get(clave);
    if (actual) {
      actual.base ||= base;
      continue;
    }
    const horas = Math.round((dur / 60) * 10) / 10;
    mapa.set(clave, {
      clave,
      horaInicio: t.patron.horaInicio,
      horas,
      durMin: dur,
      base,
      etiqueta: `${horaLegible(t.patron.horaInicio)} · ${horas} h`,
      puestos: [],
    });
  }
  // Cada puesto con horario es una franja que el sitio exige (A-102); la franja lleva el nombre de los puestos que la piden (A-108).
  for (const p of puestos) {
    const durMin = p.horas * 60;
    const clave = claveDe(p.horaEntrada, durMin);
    let franja = mapa.get(clave);
    if (franja) {
      franja.base = true;
    } else {
      franja = { clave, horaInicio: p.horaEntrada, horas: p.horas, durMin, base: true, etiqueta: `${horaLegible(p.horaEntrada)} · ${p.horas} h`, puestos: [] };
      mapa.set(clave, franja);
    }
    franja.puestos.push({ id: p.id, nombre: p.nombre, orden: p.orden ?? 0 });
  }
  for (const f of mapa.values()) {
    if (f.puestos.length > 0) f.etiqueta = `${f.puestos.map((p) => p.nombre).join(' / ')} · ${f.etiqueta}`;
  }
  return [...mapa.values()].sort((a, b) => minutosDe(a.horaInicio) - minutosDe(b.horaInicio) || a.durMin - b.durMin);
}

function situacionDe(
  guardiaId: number,
  inicio: Date,
  durMin: number,
  ahora: Date,
  reales: RealesCobertura,
  turnosDia: Map<string, RealesCobertura['turnosDia'][number]>,
  entradasDe: Map<number, Date[]>,
): SituacionGuardia {
  const min = Math.floor((ahora.getTime() - inicio.getTime()) / 60_000);
  if (min < 0) return 'programado';
  const fila = turnosDia.get(`${guardiaId}|${inicio.getTime()}`);
  // En turnos largos (24 h) llegar muy tarde sigue siendo ese turno: la ventana crece a la mitad del turno.
  const hasta = inicio.getTime() + Math.min(durMin, Math.max(DESPUES_MAX_MIN, durMin / 2)) * 60_000;
  const entro = (entradasDe.get(guardiaId) ?? []).some((e) => e.getTime() >= inicio.getTime() - ANTES_MS && e.getTime() < hasta);
  // Seguía en una jornada que empezó antes y no había cerrado cuando empezó este turno (horas extra).
  const continua = (reales.jornadas ?? []).some(
    (j) => j.usuarioId === guardiaId && j.desde.getTime() <= inicio.getTime() && (!j.hasta || j.hasta.getTime() > inicio.getTime()),
  );
  if (fila?.entradaId || entro || continua) return 'presente';
  if (fila?.faltaEn) return 'falta';
  if (fila?.noSePresentoEn) return 'ausente';
  if (min < MIN_NO_SE_PRESENTO) return 'programado';
  return min <= VENTANA_SIN_REGISTRO_MIN ? 'ausente' : 'sin_registro';
}

/**
 * Cobertura de un sitio por día y turno (AS6-01). Cada turno del sitio (misma hora y duración) sale
 * una vez por día: cubierto, cubierto por una cobertura, con horas extra o sin cubrir. Los días que
 * ya empezaron se miden con lo que pasó (entradas, faltas); los demás, con lo planeado.
 */
export function calcularCobertura(e: EntradaCobertura): CoberturaSitio {
  const franjas = franjasDe(e.turnos, e.puestos);
  const turnosDia = new Map(e.reales.turnosDia.map((t) => [`${t.usuarioId}|${t.programadaEntrada.getTime()}`, t]));
  const entradasDe = new Map<number, Date[]>();
  for (const x of e.reales.entradas) entradasDe.set(x.usuarioId, [...(entradasDe.get(x.usuarioId) ?? []), x.registradaEn]);
  const extras = new Set(e.reales.extras.map((x) => `${x.usuarioId}|${x.fecha}`));

  const dias: DiaCobertura[] = [];
  for (let fecha = e.desde; fecha <= e.hasta; fecha = sumarDiasFecha(fecha, 1)) {
    const turnosDelDia: TurnoDiaCobertura[] = franjas.map((f) => {
      const inicio = new Date(inicioDelDia(fecha).getTime() + minutosDe(f.horaInicio) * 60_000);
      const delTurno = e.turnos.filter((t) => t.patron.horaInicio && claveDe(t.patron.horaInicio, duracionPatronMin(t.patron) ?? 0) === f.clave);
      // Se exige el turno mientras alguna asignación fija suya esté vigente ese día. Las de días de la
      // semana (p. ej. lunes a viernes) solo lo exigen en sus días: sábado y domingo salen "sin turno".
      // Los ciclos (24x24, 12x12) y los diarios lo exigen siempre: ahí un día vacío sí es un hueco.
      const porAsignacion =
        f.base &&
        delTurno.some(
          (t) =>
            !t.coberturaId &&
            t.patron.tipo !== 'eventual' &&
            fecha >= t.patron.desde &&
            (!t.patron.hasta || fecha <= t.patron.hasta) &&
            (diasDe(t.patron).tipo !== 'semanal' || trabajaEl(fecha, t.patron)),
        );
      // El puesto exige su franja los días que se cubre, haya o no alguien asignado (A-102).
      const porPuesto = (e.puestos ?? []).some((p) => claveDe(p.horaEntrada, p.horas * 60) === f.clave && puestoRequiereDia(fecha, p.dias));
      const exigido = porAsignacion || porPuesto;
      // Cuántos guardias a la vez pide la franja ese día: lo que piden los puestos que la exigen (A-116).
      const delPuesto = (e.puestos ?? []).filter((p) => claveDe(p.horaEntrada, p.horas * 60) === f.clave && puestoRequiereDia(fecha, p.dias));
      const pide = delPuesto.length > 0 ? delPuesto.reduce((n, p) => n + (p.presentes ?? 1), 0) : 1;

      const guardias = new Map<string, GuardiaCobertura>();
      for (const t of delTurno) {
        if (!trabajaEl(fecha, t.patron)) continue;
        if (!t.coberturaId && t.pausas?.some((p) => fecha >= p.desde && fecha <= p.hasta)) continue;
        const origen = t.coberturaId ? 'cobertura' : 'turno';
        const llave = `${t.guardia.id}|${origen}`;
        if (guardias.has(llave)) continue;
        guardias.set(llave, {
          id: t.guardia.id,
          nombre: t.guardia.nombre,
          origen,
          situacion: situacionDe(t.guardia.id, inicio, f.durMin, e.ahora, e.reales, turnosDia, entradasDe),
          extra: extras.has(`${t.guardia.id}|${fecha}`),
        });
      }
      const lista = [...guardias.values()];
      const base = { clave: f.clave, pide, guardias: lista };

      if (lista.length === 0) {
        return exigido
          ? { ...base, estado: 'sin_cubrir', motivo: 'sin_asignar' }
          : { ...base, estado: 'sin_turno', motivo: null };
      }
      const cubre = lista.filter((g) => g.situacion === 'presente' || g.situacion === 'programado');
      if (cubre.length === 0) {
        if (lista.some((g) => g.situacion === 'falta')) return { ...base, estado: 'sin_cubrir', motivo: 'falta' };
        if (lista.some((g) => g.situacion === 'ausente')) return { ...base, estado: 'sin_cubrir', motivo: 'ausente' };
        return { ...base, estado: 'sin_registro', motivo: null };
      }
      // Hay alguien, pero menos de los que pide el puesto (A-116).
      if (cubre.length < pide) return { ...base, estado: 'a_medias', motivo: null };
      if (cubre.some((g) => g.extra)) return { ...base, estado: 'extra', motivo: null };
      if (cubre.some((g) => g.origen === 'cobertura')) return { ...base, estado: 'cobertura', motivo: null };
      return { ...base, estado: 'cubierto', motivo: null };
    });
    dias.push({ fecha, turnos: turnosDelDia });
  }

  return {
    sitio: e.sitio,
    desde: e.desde,
    hasta: e.hasta,
    turnos: franjas.map(({ clave, horaInicio, horas, etiqueta, puestos: delPuesto }) => ({ clave, horaInicio, horas, etiqueta, puestos: delPuesto })),
    dias,
  };
}
