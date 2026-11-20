import { Moon, Sun, Sunset, type LucideIcon } from 'lucide-react';
import { PRESENTES_MAX, horaLegible, horaSalida, textoDias } from '@platinum/shared';
import { FormField, Input, Select, cn } from '../../components/ui';
import { DiasCampos } from './DiasCampos';
import { aMinutos, opcionesHora } from './horasMenu';
import { INICIO_POR_DEFECTO, filasDe, type Esquema, type FilaVigilancia, type VigilanciaForm } from './useVigilanciaForm';

const COLOR: Record<FilaVigilancia['clave'], string> = {
  dia: 'bg-amber-400',
  tarde: 'bg-orange-500',
  noche: 'bg-indigo-700',
  general: 'bg-brand-600',
};
const ICONO: Record<FilaVigilancia['clave'], LucideIcon | null> = { dia: Sun, tarde: Sunset, noche: Moon, general: null };

const TARJETAS: { id: Esquema; titulo: string; detalle: string }[] = [
  { id: 'dia24', titulo: 'Las 24 horas', detalle: 'Todo el día' },
  { id: 'dia', titulo: 'Solo de día', detalle: '12 horas' },
  { id: 'noche', titulo: 'Solo de noche', detalle: '12 horas' },
  { id: 'diaynoche', titulo: 'Día y noche', detalle: '2 horarios' },
  { id: 'tres', titulo: '3 turnos de 8 h', detalle: 'Mañana, tarde, noche' },
  { id: 'otro', titulo: 'Otro horario', detalle: 'Tú eliges' },
];

const rangoTexto = (f: FilaVigilancia) => {
  if (f.horas === 24) return 'las 24 horas';
  const fin = horaSalida(f.horas, f.hora);
  return `de ${horaLegible(f.hora)} a ${horaLegible(fin)}`;
};

/** Barra de las 24 horas del día: lo que cubre cada puesto y lo que queda sin vigilancia. */
function BarraDia({ filas, grande }: { filas: FilaVigilancia[]; grande?: boolean }) {
  const celdas: (string | null)[] = Array.from({ length: 24 }, () => null);
  for (const f of filas) {
    if (!f.hora || !(f.horas >= 1)) continue;
    const ini = Number(f.hora.slice(0, 2));
    for (let i = 0; i < Math.min(f.horas, 24); i++) celdas[(ini + i) % 24] = COLOR[f.clave];
  }
  return (
    <div className="flex gap-px overflow-hidden rounded-full" aria-hidden>
      {celdas.map((c, i) => (
        <span key={i} className={cn('flex-1', grande ? 'h-2.5' : 'h-1.5', c ?? 'bg-slate-200')} />
      ))}
    </div>
  );
}

/**
 * Paso 2 del alta de un sitio (A-105): "¿Cómo se vigila este sitio?" con tarjetas, la hora de arranque, cuántos guardias
 * a la vez en cada horario, los días y un resumen de lo que hará el sistema.
 */
export function VigilanciaCampos({ form }: { form: VigilanciaForm }) {
  const { esquema, errores, filas } = form;
  const nOtro = Number(form.horasOtro);
  const pideInicio = esquema !== 'dia24';
  const hastaOtro = esquema === 'otro' && form.inicio && nOtro >= 1 ? horaSalida(nOtro, form.inicio) : '';

  const cambiarHasta = (valor: string) => {
    if (!valor || !form.inicio) return;
    const dif = (aMinutos(valor) - aMinutos(form.inicio) + 1440) % 1440;
    form.setHorasOtro(String(dif === 0 ? 24 : Math.max(1, Math.round(dif / 60))));
  };

  const etiquetaInicio = esquema === 'diaynoche' ? 'El día empieza a las' : esquema === 'tres' ? 'El primer turno empieza a las' : 'Empieza a las';
  const pistaInicio = esquema === 'diaynoche' ? 'La noche sigue sola, 12 horas después.' : esquema === 'tres' ? 'Los otros dos turnos siguen solos, de 8 horas cada uno.' : undefined;

  const presentesValidos = filas.every((_, i) => {
    const n = Number(form.presentes[i]);
    return Number.isInteger(n) && n >= 1 && n <= PRESENTES_MAX;
  });
  const hayResumen = (!pideInicio || !!form.inicio) && presentesValidos && filas.every((f) => f.horas >= 1 && f.horas <= 24) && (form.tipoDias !== 'semanal' || form.semana.length > 0);
  const guardias = (i: number) => {
    const n = Number(form.presentes[i]);
    return `${n} ${n === 1 ? 'guardia' : 'guardias'}`;
  };
  const dias = form.tipoDias === 'diario' ? { tipo: 'diario' as const } : { tipo: 'semanal' as const, semana: form.tipoDias === 'lv' ? [1, 2, 3, 4, 5] : form.semana };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700">
          ¿Cómo se vigila este sitio? <span className="text-red-600">*</span>
        </p>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3" role="radiogroup" aria-label="Cómo se vigila el sitio">
          {TARJETAS.map((t) => {
            const activa = esquema === t.id;
            const vista = filasDe(t.id, activa ? form.inicio : INICIO_POR_DEFECTO[t.id], 8);
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={activa}
                onClick={() => form.setEsquema(t.id)}
                className={cn(
                  'flex flex-col gap-2 rounded-xl border-2 p-3 text-left',
                  activa ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:border-slate-300',
                )}
              >
                <span className={cn('text-sm font-semibold', activa ? 'text-brand-800' : 'text-slate-800')}>{t.titulo}</span>
                {t.id === 'otro' ? (
                  <span className="flex gap-px overflow-hidden rounded-full" aria-hidden>
                    {Array.from({ length: 24 }, (_, i) => (
                      <span key={i} className={cn('h-1.5 flex-1', i >= 9 && i < 17 ? 'bg-brand-600' : 'bg-slate-200')} />
                    ))}
                  </span>
                ) : (
                  <BarraDia filas={vista} />
                )}
                <span className="text-xs text-slate-500">{t.detalle}</span>
              </button>
            );
          })}
        </div>
      </div>

      {pideInicio && esquema !== 'otro' && (
        <FormField label={etiquetaInicio} required error={errores.inicio} hint={pistaInicio}>
          <Select value={form.inicio} onChange={(e) => form.setInicio(e.target.value)} placeholder="Elige la hora" options={opcionesHora(form.inicio)} className="sm:max-w-60" />
        </FormField>
      )}

      {esquema === 'otro' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="Empieza a las" required error={errores.inicio}>
            <Select value={form.inicio} onChange={(e) => form.setInicio(e.target.value)} placeholder="Elige la hora" options={opcionesHora(form.inicio)} />
          </FormField>
          <FormField label="Termina a las" error={errores.horas} hint={!form.inicio ? 'Primero elige cuándo empieza.' : 'Si empieza y termina a la misma hora, son las 24 horas.'}>
            <Select value={hastaOtro} onChange={(e) => cambiarHasta(e.target.value)} disabled={!form.inicio} placeholder="Elige la hora" options={opcionesHora(hastaOtro)} />
          </FormField>
          <FormField label="Horas en total">
            <Input value={nOtro >= 1 ? `${nOtro} ${nOtro === 1 ? 'hora' : 'horas'}` : ''} readOnly disabled placeholder="—" />
          </FormField>
        </div>
      )}

      <div className="space-y-2">
        {filas.map((f, i) => {
          const Icono = ICONO[f.clave];
          return (
            <div key={f.nombre} className="grid grid-cols-1 items-start gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_auto]">
              <div className="flex items-center gap-2">
                {Icono && <Icono className="size-4 shrink-0 text-slate-500" aria-hidden />}
                <p className="text-sm text-slate-800">
                  {filas.length > 1 && <span className="font-semibold">{f.nombre} </span>}
                  <span className={filas.length > 1 ? 'text-slate-600' : 'font-medium'}>{f.hora ? rangoTexto(f) : 'Elige primero la hora'}</span>
                </p>
              </div>
              <FormField label="Guardias a la vez" required error={errores[`presentes${i}`]}>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={PRESENTES_MAX}
                  value={form.presentes[i]}
                  onChange={(e) => form.setPresentesDe(i, e.target.value)}
                  className="sm:w-32"
                />
              </FormField>
            </div>
          );
        })}
        <p className="text-xs text-slate-500">
          Casi siempre es 1. Pon más solo si ese horario exige varias personas juntas (máximo {PRESENTES_MAX}).
        </p>
      </div>

      {(pideInicio ? !!form.inicio : true) && (
        <div className="space-y-1">
          <BarraDia filas={filas} grande />
        </div>
      )}

      <DiasCampos tipoDias={form.tipoDias} setTipoDias={form.setTipoDias} semana={form.semana} setSemana={form.setSemana} error={errores.dias} />

      {hayResumen && (
        <div className="space-y-1 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900 ring-1 ring-brand-200 ring-inset">
          <p className="font-semibold">Resumen</p>
          {filas.map((f, i) => (
            <p key={f.nombre}>
              {filas.length > 1 ? `${f.nombre}: ` : 'Vigilancia '}
              {guardias(i)} a la vez, {rangoTexto(f)}
              {f.horas < 24 && f.hora && horaSalida(f.horas, f.hora) <= f.hora ? ' (termina al día siguiente)' : ''}.
            </p>
          ))}
          <p>{textoDias(dias)}.</p>
          {filas.length > 1 && <p>Se crean {filas.length} puestos: {filas.map((f) => `«${f.nombre}»`).join(', ')}.</p>}
          <p className="text-brand-800">
            Qué hará el sistema: marca «Sin asignar» mientras falte un guardia y te avisa cada día si algún horario queda sin cubrir.
          </p>
        </div>
      )}
    </div>
  );
}
