import { HORAS_SUGERIDAS, PRESENTES_MAX } from '@platinum/shared';
import { FormField, Input, cn } from '../../components/ui';
import { textoHorario } from '../catalogos/turnos.texto';
import type { PuestoForm } from './usePuestoForm';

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
const boton = (activo: boolean) =>
  cn(
    'rounded-lg border-2 px-3 py-2 text-sm font-medium',
    activo ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-600',
  );

/**
 * Campos de un puesto: lo que el sitio necesita cubrir. Con `ancho` se acomodan en dos columnas (alta de sitio);
 * sin él, en una (ventana angosta).
 */
export function PuestoCampos({ form, ancho = false }: { form: PuestoForm; ancho?: boolean }) {
  const { errores } = form;
  const nHoras = Number(form.horas);
  const horasValidas = Number.isInteger(nHoras) && nHoras >= 1 && nHoras <= 24;
  const dosColumnas = ancho ? 'md:grid-cols-2' : '';

  return (
    <div className="space-y-4">
      <div className={cn('grid grid-cols-1 gap-4', dosColumnas)}>
        <FormField label="Nombre del puesto" required error={errores.nombre}>
          <Input value={form.nombre} onChange={(e) => form.setNombre(e.target.value)} placeholder="Ej. Caseta principal" autoComplete="off" />
        </FormField>

        <FormField label="Hora de entrada" required error={errores.horaEntrada} hint={horasValidas && form.hora ? textoHorario(nHoras, form.hora) : undefined}>
          <Input type="time" value={form.hora} onChange={(e) => form.setHora(e.target.value)} />
        </FormField>

        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Horas que se cubren</p>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Horas que se cubren">
            {HORAS_SUGERIDAS.map((h) => (
              <button
                key={h}
                type="button"
                role="radio"
                aria-checked={form.horas === String(h)}
                onClick={() => form.setHoras(String(h))}
                className={boton(form.horas === String(h))}
              >
                {h} h
              </button>
            ))}
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={24}
              aria-label="Otra cantidad de horas"
              placeholder="Otra"
              value={HORAS_SUGERIDAS.some((h) => String(h) === form.horas) ? '' : form.horas}
              onChange={(e) => form.setHoras(e.target.value)}
              invalid={!horasValidas}
            />
          </div>
          {(errores.horas || !horasValidas) && <p className="mt-1 text-sm text-red-600">{errores.horas ?? 'De 1 a 24 horas'}</p>}
        </div>

        <FormField
          label="Guardias presentes a la vez"
          required
          error={errores.presentes}
          hint={`Casi siempre es 1. Pon más solo si el puesto exige varias personas juntas (máximo ${PRESENTES_MAX}).`}
        >
          <Input type="number" inputMode="numeric" min={1} max={PRESENTES_MAX} value={form.presentes} onChange={(e) => form.setPresentes(e.target.value)} />
        </FormField>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium text-slate-700">Días que se cubre</p>
        <div className="flex flex-col gap-x-6 md:flex-row md:flex-wrap">
          {(
            [
              ['diario', 'Todos los días'],
              ['lv', 'Lunes a viernes'],
              ['semanal', 'Días de la semana'],
            ] as const
          ).map(([t, label]) => (
            <label key={t} className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5">
              <input type="radio" name="dias-puesto" className="size-4 accent-brand-700" checked={form.tipoDias === t} onChange={() => form.setTipoDias(t)} />
              <span className="text-sm text-slate-800">{label}</span>
            </label>
          ))}
        </div>
        {form.tipoDias === 'semanal' && (
          <div className="flex flex-wrap gap-1.5 pl-1" role="group" aria-label="Días de la semana">
            {SEMANA.map(([dia, letra]) => {
              const activo = form.semana.includes(dia);
              return (
                <button
                  key={dia}
                  type="button"
                  aria-pressed={activo}
                  aria-label={NOMBRE_DIA[dia]}
                  onClick={() => form.setSemana(activo ? form.semana.filter((x) => x !== dia) : [...form.semana, dia])}
                  className={cn('size-10 rounded-full text-sm font-semibold', activo ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600')}
                >
                  {letra}
                </button>
              );
            })}
          </div>
        )}
        {errores.dias && <p className="text-sm text-red-600">{errores.dias}</p>}
      </div>
    </div>
  );
}
