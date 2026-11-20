import type { PuestoData } from '@platinum/shared';

const comun = { dias: { tipo: 'diario' as const }, presentes: 1 };

export type AtajoId = '24' | 'dia' | 'noche' | 'diaynoche' | 'tres';

/** Puestos de partida del alta del sitio (A-106): se agregan a la lista y luego se ajustan. */
export const ATAJOS: { id: AtajoId; titulo: string; puestos: PuestoData[] }[] = [
  { id: '24', titulo: '24 horas', puestos: [{ nombre: 'General', horas: 24, horaEntrada: '00:00', ...comun }] },
  { id: 'dia', titulo: 'Día', puestos: [{ nombre: 'Día', horas: 12, horaEntrada: '08:00', ...comun }] },
  { id: 'noche', titulo: 'Noche', puestos: [{ nombre: 'Noche', horas: 12, horaEntrada: '20:00', ...comun }] },
  {
    id: 'diaynoche',
    titulo: 'Día y noche',
    puestos: [
      { nombre: 'Día', horas: 12, horaEntrada: '08:00', ...comun },
      { nombre: 'Noche', horas: 12, horaEntrada: '20:00', ...comun },
    ],
  },
  {
    id: 'tres',
    titulo: '3 turnos',
    puestos: [
      { nombre: 'Mañana', horas: 8, horaEntrada: '06:00', ...comun },
      { nombre: 'Tarde', horas: 8, horaEntrada: '14:00', ...comun },
      { nombre: 'Noche', horas: 8, horaEntrada: '22:00', ...comun },
    ],
  },
];

/** Si el nombre ya existe en la lista, le agrega un número ("Día 2"). */
export function nombreLibre(nombre: string, existentes: string[]) {
  const usados = new Set(existentes.map((n) => n.toLowerCase()));
  if (!usados.has(nombre.toLowerCase())) return nombre;
  let n = 2;
  while (usados.has(`${nombre} ${n}`.toLowerCase())) n += 1;
  return `${nombre} ${n}`;
}
