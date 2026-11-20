import { useState } from 'react';
import { horaSalida, puestoSchema, type DiasPuesto, type PuestoData } from '@platinum/shared';
import { LUNES_A_VIERNES, type TipoDias } from './usePuestoForm';

/** Cómo se vigila el sitio (A-105): cada esquema crea de 1 a 3 puestos. */
export type Esquema = 'dia24' | 'dia' | 'noche' | 'diaynoche' | 'tres' | 'otro';

/** Un puesto que se creará. `clave` solo decide el color y el ícono. */
export interface FilaVigilancia {
  clave: 'dia' | 'tarde' | 'noche' | 'general';
  nombre: string;
  horas: number;
  hora: string;
}

/** Hora de arranque con la que abre cada esquema ("Las 24 horas" arranca a las 00:00 y no la pide). */
export const INICIO_POR_DEFECTO: Record<Esquema, string> = {
  dia24: '00:00',
  dia: '08:00',
  noche: '20:00',
  diaynoche: '08:00',
  tres: '06:00',
  otro: '',
};

/** Los puestos de un esquema a partir de la hora de arranque (los siguientes la continúan). */
export function filasDe(esquema: Esquema, inicio: string, horasOtro: number): FilaVigilancia[] {
  const desde = (tras: number) => (inicio ? horaSalida(tras, inicio) : '');
  switch (esquema) {
    case 'dia24':
      return [{ clave: 'general', nombre: 'General', horas: 24, hora: inicio }];
    case 'dia':
      return [{ clave: 'dia', nombre: 'Día', horas: 12, hora: inicio }];
    case 'noche':
      return [{ clave: 'noche', nombre: 'Noche', horas: 12, hora: inicio }];
    case 'diaynoche':
      return [
        { clave: 'dia', nombre: 'Día', horas: 12, hora: inicio },
        { clave: 'noche', nombre: 'Noche', horas: 12, hora: desde(12) },
      ];
    case 'tres':
      return [
        { clave: 'dia', nombre: 'Mañana', horas: 8, hora: inicio },
        { clave: 'tarde', nombre: 'Tarde', horas: 8, hora: desde(8) },
        { clave: 'noche', nombre: 'Noche', horas: 8, hora: desde(16) },
      ];
    case 'otro':
      return [{ clave: 'general', nombre: 'General', horas: horasOtro, hora: inicio }];
  }
}

/** Estado del paso 2 del alta de un sitio: esquema de vigilancia, guardias por horario y días (A-105). */
export function useVigilanciaForm() {
  const [esquema, setEsquemaEstado] = useState<Esquema>('dia24');
  const [inicio, setInicio] = useState(INICIO_POR_DEFECTO.dia24);
  const [horasOtro, setHorasOtro] = useState('8');
  const [tipoDias, setTipoDias] = useState<TipoDias>('diario');
  const [semana, setSemana] = useState<number[]>(LUNES_A_VIERNES);
  const [presentes, setPresentes] = useState(['1', '1', '1']);
  const [errores, setErrores] = useState<Record<string, string>>({});

  const setEsquema = (e: Esquema) => {
    setEsquemaEstado(e);
    setInicio(INICIO_POR_DEFECTO[e]);
    setErrores({});
  };
  const setPresentesDe = (i: number, v: string) => setPresentes((p) => p.map((x, k) => (k === i ? v : x)));

  const filas = filasDe(esquema, inicio, Number(horasOtro));
  const dias: DiasPuesto = tipoDias === 'diario' ? { tipo: 'diario' } : { tipo: 'semanal', semana: tipoDias === 'lv' ? LUNES_A_VIERNES : semana };

  /** Valida y devuelve los puestos a crear; si falla, marca los errores y devuelve null. */
  const validar = (): PuestoData[] | null => {
    const errs: Record<string, string> = {};
    if (esquema !== 'dia24' && !inicio) errs.inicio = 'Elige a qué hora empieza';
    const resultados = filas.map((f, i) => puestoSchema.safeParse({ nombre: f.nombre, horas: f.horas, horaEntrada: f.hora, dias, presentes: presentes[i] }));
    resultados.forEach((r, i) => {
      if (r.success) return;
      for (const issue of r.error.issues) {
        const campo = String(issue.path[0]);
        if (campo === 'presentes') errs[`presentes${i}`] ??= issue.message;
        else if (campo === 'dias') errs.dias ??= issue.message;
        else if (campo === 'horas') errs.horas ??= issue.message;
        else errs.inicio ??= 'Elige a qué hora empieza';
      }
    });
    setErrores(errs);
    if (Object.keys(errs).length > 0) return null;
    return resultados.flatMap((r) => (r.success ? [r.data] : []));
  };

  return { esquema, setEsquema, inicio, setInicio, horasOtro, setHorasOtro, tipoDias, setTipoDias, semana, setSemana, presentes, setPresentesDe, errores, filas, validar };
}

export type VigilanciaForm = ReturnType<typeof useVigilanciaForm>;
