import { cn } from '../../components/ui';
import { type TipoDias } from './usePuestoForm';

const SEMANA = [
  [1, 'L'],
  [2, 'M'],
  [3, 'M'],
  [4, 'J'],
  [5, 'V'],
  [6, 'S'],
  [0, 'D'],
] as const;
const NOMBRE_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** "¿Qué días?": todos, lunes a viernes o los que se elijan (puestos y alta de sitio). */
export function DiasCampos({
  tipoDias,
  setTipoDias,
  semana,
  setSemana,
  error,
}: {
  tipoDias: TipoDias;
  setTipoDias: (t: TipoDias) => void;
  semana: number[];
  setSemana: (s: number[]) => void;
  error?: string;
}) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium text-slate-700">¿Qué días?</p>
      <div className="flex flex-col gap-x-6 md:flex-row md:flex-wrap">
        {(
          [
            ['diario', 'Todos los días'],
            ['lv', 'Lunes a viernes'],
            ['semanal', 'Elegir días'],
          ] as const
        ).map(([t, label]) => (
          <label key={t} className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5">
            <input type="radio" name="dias-puesto" className="size-4 accent-brand-700" checked={tipoDias === t} onChange={() => setTipoDias(t)} />
            <span className="text-sm text-slate-800">{label}</span>
          </label>
        ))}
      </div>
      {tipoDias === 'semanal' && (
        <div className="flex flex-wrap gap-1.5 pl-1" role="group" aria-label="Días de la semana">
          {SEMANA.map(([dia, letra]) => {
            const activo = semana.includes(dia);
            return (
              <button
                key={dia}
                type="button"
                aria-pressed={activo}
                aria-label={NOMBRE_DIA[dia]}
                onClick={() => setSemana(activo ? semana.filter((x) => x !== dia) : [...semana, dia])}
                className={cn('size-10 rounded-full text-sm font-semibold', activo ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600')}
              >
                {letra}
              </button>
            );
          })}
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}


