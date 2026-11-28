import { JORNADA_MAX_HORAS, type ConfigChecadas, type EstadoDiaChecada } from '@platinum/shared';
import { env } from '../../config/env';
import { inicioDelDia } from '../../core';
import type { ChecadaRow } from './checadas.repository';

/** Día de la semana de una fecha `AAAA-MM-DD`: 1 = lunes … 7 = domingo. */
export function diaSemanaISO(fecha: string): number {
  const d = new Date(`${fecha}T00:00:00.000Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** "HH:MM" → minutos desde la medianoche. */
export const horaAMinutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Minutos desde la medianoche, en la zona horaria de la app. */
export function minutosDelDia(d: Date, timeZone = env.APP_TIMEZONE): number {
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const h = Number(partes.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(partes.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
}

export interface JornadaDeDia {
  entrada: ChecadaRow | null;
  inicioComida: ChecadaRow | null;
  finComida: ChecadaRow | null;
  salida: ChecadaRow | null;
}

export interface EvaluacionDia {
  estado: EstadoDiaChecada;
  minutosTarde: number | null;
  minutosTrabajados: number | null;
  enCurso: boolean;
  sinSalida: boolean;
  minutosComida: number | null;
  comidaLarga: boolean;
}

/** El horario de quien lleva un turno del catálogo (A-144): hora de entrada y cuánto dura la jornada (puede cruzar la medianoche). */
export interface HorarioDeTurno {
  horaEntrada: string;
  minutosJornada: number;
}

const minutosEntre = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 60_000);

/**
 * Cómo le fue a una persona en un día según el horario base (A-119c). Se calcula al momento: no se guarda nada.
 * - Con entrada: "a tiempo" si llegó dentro de la tolerancia, si no "tarde" (los minutos se cuentan desde la hora de entrada).
 * - Sin entrada, en día laboral: "falta" cuando el día ya pasó o ya pasó la hora de salida; antes, "sin checar aún".
 * - Sin entrada y sin obligación (no checa, o día sin trabajo): lo dicen sus estados propios.
 */
export function evaluarDia(args: {
  config: ConfigChecadas;
  fecha: string;
  hoy: string;
  ahora: Date;
  esDiaLaboral: boolean;
  excluida: boolean;
  jornada: JornadaDeDia;
  /** Si lleva turno, se evalúa con su horario y no con el base (A-144). */
  horario?: HorarioDeTurno | null;
}): EvaluacionDia {
  const { config, fecha, hoy, ahora, esDiaLaboral, excluida, jornada, horario } = args;
  const { entrada, inicioComida, finComida, salida } = jornada;

  const comidaReal = inicioComida && finComida ? Math.max(0, minutosEntre(inicioComida.registradaEn, finComida.registradaEn)) : null;
  const base = {
    minutosComida: comidaReal,
    comidaLarga: comidaReal !== null && comidaReal > config.comidaMin,
  };

  if (!entrada) {
    let estado: EstadoDiaChecada;
    if (excluida) estado = 'excluida';
    else if (!esDiaLaboral) estado = 'dia_sin_trabajo';
    else if (horario) {
      // Con turno, la falta llega cuando termina su jornada, que puede acabar al día siguiente.
      const fin = inicioDelDia(fecha).getTime() + (horaAMinutos(horario.horaEntrada) + horario.minutosJornada) * 60_000;
      estado = ahora.getTime() >= fin ? 'falta' : 'pendiente';
    } else if (fecha < hoy) estado = 'falta';
    else if (fecha === hoy && minutosDelDia(ahora) >= horaAMinutos(config.horaSalida)) estado = 'falta';
    else estado = 'pendiente';
    return { estado, minutosTarde: null, minutosTrabajados: null, enCurso: false, sinSalida: false, ...base };
  }

  const tarde = minutosDelDia(entrada.registradaEn) - horaAMinutos(horario?.horaEntrada ?? config.horaEntrada);
  let estado: EstadoDiaChecada;
  let minutosTarde: number | null = null;
  if (!esDiaLaboral) estado = 'dia_sin_trabajo';
  else if (tarde > config.toleranciaMin) {
    estado = 'tarde';
    minutosTarde = tarde;
  } else estado = 'a_tiempo';

  // Con turno, una jornada que cruza la medianoche sigue en curso mientras la entrada sea reciente (igual que al checar).
  const enCurso = !salida && (fecha === hoy || (!!horario && ahora.getTime() - entrada.registradaEn.getTime() < JORNADA_MAX_HORAS * 3_600_000));
  const minutosTrabajados = salida ? Math.max(0, minutosEntre(entrada.registradaEn, salida.registradaEn) - (comidaReal ?? 0)) : null;
  return {
    estado,
    minutosTarde,
    minutosTrabajados,
    enCurso,
    sinSalida: !salida && !enCurso,
    ...base,
  };
}
