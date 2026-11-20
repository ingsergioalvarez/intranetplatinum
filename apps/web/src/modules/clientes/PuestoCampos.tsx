import { useState } from 'react';
import { HORAS_SUGERIDAS, PRESENTES_MAX, horaLegible, horaSalida, textoDias } from '@platinum/shared';
import { FormField, Input, Select, cn } from '../../components/ui';
import { DiasCampos } from './DiasCampos';
import { aMinutos, opcionesHora } from './horasMenu';
import type { PuestoForm } from './usePuestoForm';

const boton = (activo: boolean) =>
  cn(
    'rounded-lg border-2 px-3 py-2 text-sm font-medium',
    activo ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-600',
  );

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
  // 24 horas desde las 00:00: no hace falta preguntar la hora.
  const sin24 = !otro && nHoras === 24 && form.hora === '00:00';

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
                // "24 horas" arranca a las 00:00 y no pide hora; al pasar a 12 u 8 horas se sugieren las 8:00 a.m.
                if (h === 24 && !form.hora) form.setHora('00:00');
                if (h !== 24 && (!form.hora || form.hora === '00:00')) form.setHora('08:00');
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
        <div className={cn('grid grid-cols-1 gap-3', sin24 ? 'sm:grid-cols-1' : 'sm:grid-cols-3')}>
          {!sin24 && (
            <FormField label="Empieza a las" required error={errores.horaEntrada}>
              <Select value={form.hora} onChange={(e) => form.setHora(e.target.value)} placeholder="Elige la hora" options={opcionesHora(form.hora)} />
            </FormField>
          )}
          {!sin24 && (
            <FormField label="Termina a las" error={errores.horas && !horasValidas ? errores.horas : undefined} hint={!form.hora ? 'Primero elige cuándo empieza.' : undefined}>
              {otro ? (
                <Select value={hasta} onChange={(e) => cambiarHasta(e.target.value)} disabled={!form.hora} placeholder="Elige la hora" options={opcionesHora(hasta)} />
              ) : (
                <Input value={hasta ? horaLegible(hasta) : ''} readOnly disabled placeholder="Se calcula sola" />
              )}
            </FormField>
          )}
          <FormField label="Horas en total">
            <Input value={horasValidas ? `${nHoras} ${nHoras === 1 ? 'hora' : 'horas'}` : ''} readOnly disabled placeholder="—" />
          </FormField>
        </div>
        <p className="text-xs text-slate-500">
          {otro ? 'Si empieza y termina a la misma hora, son las 24 horas.' : sin24 ? 'Vigilancia todo el día, sin hora de inicio.' : 'La hora en que termina se calcula sola.'}
        </p>
      </div>

      <DiasCampos tipoDias={form.tipoDias} setTipoDias={form.setTipoDias} semana={form.semana} setSemana={form.setSemana} error={errores.dias} />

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
