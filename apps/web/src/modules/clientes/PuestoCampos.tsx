import { useState } from 'react';
import { HORAS_SUGERIDAS, PRESENTES_MAX, horaLegible, horaSalida, textoDias } from '@platinum/shared';
import { FormField, Input, Select, cn } from '../../components/ui';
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

const aMinutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Horas enteras del día (00:00 a 23:00); si el valor actual trae minutos (datos viejos), también aparece. */
const opcionesHora = (actual: string) => {
  const horas = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
  if (actual && !horas.includes(actual)) horas.push(actual);
  return horas.map((v) => ({ value: v, label: horaLegible(v) }));
};

/**
 * Campos de lo que el sitio necesita cubrir (A-102, A-104), escritos como preguntas: horario (desde / hasta, con
 * atajos), días y cuántos guardias a la vez, con un resumen de lo que quedó. `conNombre` pide el nombre del puesto
 * (solo al agregar otros: el primero del sitio se llama "General").
 */
export function PuestoCampos({ form, conNombre = true }: { form: PuestoForm; conNombre?: boolean }) {
  const { errores } = form;
  const [otro, setOtro] = useState(!HORAS_SUGERIDAS.some((h) => String(h) === form.horas));
  const nHoras = Number(form.horas);
  const horasValidas = Number.isInteger(nHoras) && nHoras >= 1 && nHoras <= 24;
  const hasta = horasValidas && form.hora ? horaSalida(nHoras, form.hora) : '';
  const nPresentes = Number(form.presentes);

  // Con "Otro horario", "Termina a las" define las horas; la misma hora que "Empieza" son las 24 horas.
  const cambiarHasta = (valor: string) => {
    if (!valor || !form.hora) return;
    const dif = (aMinutos(valor) - aMinutos(form.hora) + 1440) % 1440;
    form.setHoras(String(dif === 0 ? 24 : Math.max(1, Math.round(dif / 60))));
  };

  const dias = form.tipoDias === 'diario' ? { tipo: 'diario' as const } : { tipo: 'semanal' as const, semana: form.tipoDias === 'lv' ? [1, 2, 3, 4, 5] : form.semana };
  const resumen =
    hasta && form.presentes && Number.isInteger(nPresentes) && nPresentes >= 1 && (form.tipoDias !== 'semanal' || form.semana.length > 0)
      ? `Vigilancia de ${horaLegible(form.hora)} a ${horaLegible(hasta)}${hasta <= form.hora ? ' del día siguiente' : ''} (${nHoras} h) · ${textoDias(dias)} · ${nPresentes} ${nPresentes === 1 ? 'guardia' : 'guardias'} a la vez.`
      : null;

  return (
    <div className="space-y-5">
      {conNombre && (
        <FormField label="¿Qué parte del sitio es?" required error={errores.nombre} hint="Ejemplo: Caseta principal, Recorrido de noche.">
          <Input value={form.nombre} onChange={(e) => form.setNombre(e.target.value)} placeholder="Ej. Caseta principal" autoComplete="off" />
        </FormField>
      )}

      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700">
          ¿En qué horario necesita vigilancia? <span className="text-red-600">*</span>
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Horario de vigilancia">
          {HORAS_SUGERIDAS.map((h) => (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={!otro && form.horas === String(h)}
              onClick={() => {
                setOtro(false);
                form.setHoras(String(h));
              }}
              className={boton(!otro && form.horas === String(h))}
            >
              {h} horas
            </button>
          ))}
          <button type="button" role="radio" aria-checked={otro} onClick={() => setOtro(true)} className={boton(otro)}>
            Otro horario
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="Empieza a las" required error={errores.horaEntrada}>
            <Select value={form.hora} onChange={(e) => form.setHora(e.target.value)} placeholder="Elige la hora" options={opcionesHora(form.hora)} />
          </FormField>
          <FormField label="Termina a las" error={errores.horas && !horasValidas ? errores.horas : undefined} hint={!form.hora ? 'Primero elige cuándo empieza.' : undefined}>
            {otro ? (
              <Select value={hasta} onChange={(e) => cambiarHasta(e.target.value)} disabled={!form.hora} placeholder="Elige la hora" options={opcionesHora(hasta)} />
            ) : (
              <Input value={hasta ? horaLegible(hasta) : ''} readOnly disabled placeholder="Se calcula sola" />
            )}
          </FormField>
          <FormField label="Horas en total">
            <Input value={horasValidas ? `${nHoras} ${nHoras === 1 ? 'hora' : 'horas'}` : ''} readOnly disabled placeholder="—" />
          </FormField>
        </div>
        <p className="text-xs text-slate-500">
          {otro ? 'Si empieza y termina a la misma hora, son las 24 horas.' : 'Con 24 horas, es la hora en que arranca y termina cada jornada.'}
        </p>
      </div>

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

      <FormField
        label="¿Cuántos guardias a la vez?"
        required
        error={errores.presentes}
        hint={`Casi siempre es 1. Pon más solo si exige varias personas juntas (máximo ${PRESENTES_MAX}).`}
      >
        <Input type="number" inputMode="numeric" min={1} max={PRESENTES_MAX} value={form.presentes} onChange={(e) => form.setPresentes(e.target.value)} className="sm:max-w-40" />
      </FormField>

      {resumen && (
        <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm font-medium text-brand-900 ring-1 ring-brand-200 ring-inset">
          <span className="font-semibold">Resumen:</span> {resumen}
        </p>
      )}
    </div>
  );
}
