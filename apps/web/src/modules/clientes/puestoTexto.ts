import { horaLegible, horaSalida, textoDias, type DiasPuesto } from '@platinum/shared';

/** Lo mínimo de un puesto para mostrarlo y sumarlo (sirve un `Puesto` de la API o un `PuestoData` del alta). */
export interface PuestoVista {
  nombre: string;
  horas: number | null;
  horaEntrada: string | null;
  dias: DiasPuesto;
  presentes: number;
}

/** "Las 24 horas", "8:00 a.m. a 8:00 p.m." o "Sin horario". */
export function textoRango(p: Pick<PuestoVista, 'horas' | 'horaEntrada'>) {
  if (!p.horas || !p.horaEntrada) return 'Sin horario';
  if (p.horas >= 24) return 'Las 24 horas';
  return `${horaLegible(p.horaEntrada)} a ${horaLegible(horaSalida(p.horas, p.horaEntrada))}`;
}

/** "8:00 a.m. a 8:00 p.m. · Lun a Vie · 2 guardias a la vez" */
export function textoPuesto(p: PuestoVista) {
  const n = p.presentes;
  return `${textoRango(p)} · ${textoDias(p.dias)} · ${n} ${n === 1 ? 'guardia' : 'guardias'} a la vez`;
}

/** Guardias presentes por día de la semana (0 = domingo) y hora (0 a 23), sumando todos los puestos con horario. */
export function presentesPorHora(puestos: PuestoVista[]): number[][] {
  const m = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const p of puestos) {
    if (!p.horas || !p.horaEntrada) continue;
    const ini = Number(p.horaEntrada.slice(0, 2));
    const dias = p.dias.tipo === 'diario' ? [0, 1, 2, 3, 4, 5, 6] : p.dias.semana;
    for (const d of dias) {
      for (let k = 0; k < Math.min(p.horas, 24); k++) {
        const abs = ini + k;
        // Las horas que pasan de medianoche cuentan en el día siguiente.
        m[(d + Math.floor(abs / 24)) % 7][abs % 24] += p.presentes;
      }
    }
  }
  return m;
}

export interface GrupoSemana {
  etiqueta: string;
  /** Guardias presentes en cada hora (24 valores). */
  horas: number[];
}

/** Junta los días de la semana que tienen la misma suma por hora ("Lun a Vie", "Sáb, Dom"). */
export function gruposDeSemana(puestos: PuestoVista[]): GrupoSemana[] {
  const m = presentesPorHora(puestos);
  const porFirma = new Map<string, number[]>();
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const firma = m[d].join(',');
    porFirma.set(firma, [...(porFirma.get(firma) ?? []), d]);
  }
  return [...porFirma.entries()].map(([firma, dias]) => ({
    etiqueta: dias.length === 7 ? 'Todos los días' : textoDias({ tipo: 'semanal', semana: dias }),
    horas: firma.split(',').map(Number),
  }));
}

/** Un color por puesto (el mismo en su tarjeta y en la barra del día); se repite pasado el décimo. */
export const COLORES_PUESTO = [
  'bg-amber-400',
  'bg-indigo-600',
  'bg-emerald-500',
  'bg-rose-500',
  'bg-sky-500',
  'bg-orange-500',
  'bg-violet-500',
  'bg-teal-600',
  'bg-lime-500',
  'bg-fuchsia-500',
];
export const colorPuesto = (i: number) => COLORES_PUESTO[i % COLORES_PUESTO.length];
