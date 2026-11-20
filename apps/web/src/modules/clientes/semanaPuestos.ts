import { puestoRequiereDia, type Puesto } from '@platinum/shared';

/** "viernes 20 de noviembre" */
export const diaLargo = (f: string) =>
  new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${f}T12:00:00`));

/** Horario del hueco de un puesto un día (su primer tramo sin cubrir) para precargar "Enviar a cubrir". */
export function datosDelHueco(p: Puesto, fecha: string): { horaInicio: string; horas: number } {
  const tramo = p.huecos.find((h) => h.fecha === fecha)?.tramos[0];
  if (!tramo) return { horaInicio: p.horaEntrada ?? '', horas: p.horas ?? 12 };
  const min = (minutos(tramo.hasta) - minutos(tramo.desde) + 1440) % 1440 || 1440;
  return { horaInicio: tramo.desde, horas: Math.min(24, Math.max(1, Math.ceil(min / 60))) };
}

export type EstadoDia = 'cubierto' | 'a_medias' | 'sin_cubrir' | 'no_aplica';

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Cómo está cubierto un puesto un día (a partir de los huecos de los próximos 14 días que trae el puesto). */
export function estadoDelDia(p: Puesto, fecha: string): EstadoDia {
  if (!p.horas || !p.horaEntrada || !puestoRequiereDia(fecha, p.dias)) return 'no_aplica';
  const hueco = p.huecos.find((h) => h.fecha === fecha);
  if (!hueco) return 'cubierto';
  const sinCubrir = hueco.tramos.reduce((n, t) => n + ((minutos(t.hasta) - minutos(t.desde) + 1440) % 1440 || 1440), 0);
  return sinCubrir >= p.horas * 60 ? 'sin_cubrir' : 'a_medias';
}
