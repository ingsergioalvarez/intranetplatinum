import { useState } from 'react';
import { puestoSchema, type DiasPuesto, type PuestoData } from '@platinum/shared';

export const LUNES_A_VIERNES = [1, 2, 3, 4, 5];

export type TipoDias = 'diario' | 'lv' | 'semanal';

const tipoInicial = (d: DiasPuesto | undefined): TipoDias =>
  !d || d.tipo === 'diario' ? 'diario' : d.semana.join() === LUNES_A_VIERNES.join() ? 'lv' : 'semanal';

/** Lo que el formulario necesita de un puesto existente (sirve un `Puesto` de la API o un `PuestoData` del alta). */
export interface PuestoBase {
  nombre: string;
  horas: number | null;
  horaEntrada: string | null;
  dias: DiasPuesto;
  presentes: number;
}

/** Estado del formulario de un puesto (A-102): lo comparten "Nuevo puesto", "Qué necesita este puesto" y el alta de sitio. */
export function usePuestoForm(puesto: PuestoBase | null = null, nombreInicial = '') {
  const [nombre, setNombre] = useState(puesto?.nombre ?? nombreInicial);
  const [horas, setHoras] = useState(String(puesto?.horas ?? 24));
  const [hora, setHora] = useState(puesto?.horaEntrada ?? '00:00');
  const [tipoDias, setTipoDias] = useState<TipoDias>(tipoInicial(puesto?.dias));
  const [semana, setSemana] = useState<number[]>(puesto?.dias.tipo === 'semanal' ? puesto.dias.semana : LUNES_A_VIERNES);
  const [presentes, setPresentes] = useState(String(puesto?.presentes ?? 1));
  const [errores, setErrores] = useState<Record<string, string>>({});

  const dias: DiasPuesto =
    tipoDias === 'diario' ? { tipo: 'diario' } : { tipo: 'semanal', semana: tipoDias === 'lv' ? LUNES_A_VIERNES : semana };

  /** Valida y devuelve el puesto; si falla, marca los errores y devuelve null. */
  const validar = (): PuestoData | null => {
    const r = puestoSchema.safeParse({ nombre, horas, horaEntrada: hora, dias, presentes });
    if (r.success) {
      setErrores({});
      return r.data;
    }
    setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
    return null;
  };

  return { nombre, setNombre, horas, setHoras, hora, setHora, tipoDias, setTipoDias, semana, setSemana, presentes, setPresentes, errores, setErrores, validar };
}

export type PuestoForm = ReturnType<typeof usePuestoForm>;
