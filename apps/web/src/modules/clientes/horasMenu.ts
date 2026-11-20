import { horaLegible } from '@platinum/shared';

/** Horas enteras del día (00:00 a 23:00) para un menú; si el valor actual trae minutos (datos viejos), también aparece. */
export const opcionesHora = (actual: string) => {
  const horas = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
  if (actual && !horas.includes(actual)) horas.push(actual);
  return horas.map((v) => ({ value: v, label: horaLegible(v) }));
};

export const aMinutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
