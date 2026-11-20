import { textoDias } from '@platinum/shared';
import { cn } from '../../components/ui';
import { colorPuesto, gruposDeSemana, type PuestoVista } from './puestoTexto';

const COLOR_TOTAL = ['bg-slate-100 text-slate-400', 'bg-brand-100 text-brand-900', 'bg-brand-200 text-brand-900', 'bg-brand-300 text-brand-900'];
const colorTotal = (n: number) => (n >= COLOR_TOTAL.length ? 'bg-brand-600 text-white' : COLOR_TOTAL[n]);

/** Tramos seguidos con el mismo valor: [{ n: 2, largo: 8 }, …]. */
function tramos(horas: number[]) {
  const r: { n: number; largo: number }[] = [];
  for (const n of horas) {
    const ultimo = r.at(-1);
    if (ultimo && ultimo.n === n) ultimo.largo += 1;
    else r.push({ n, largo: 1 });
  }
  return r;
}

/** Las 24 horas del día de un puesto: su número de guardias donde cubre y 0 donde no. */
function horasDe(p: PuestoVista) {
  const horas = Array<number>(24).fill(0);
  const ini = Number(p.horaEntrada!.slice(0, 2));
  for (let k = 0; k < Math.min(p.horas!, 24); k++) horas[(ini + k) % 24] = p.presentes;
  return horas;
}

function Barra({ horas, color, grande }: { horas: number[]; color: (n: number) => string; grande?: boolean }) {
  return (
    <div className="grid gap-px" style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}>
      {tramos(horas).map((t, i) => (
        <div
          key={i}
          style={{ gridColumn: `span ${t.largo} / span ${t.largo}` }}
          className={cn('flex items-center justify-center overflow-hidden rounded text-xs font-semibold', grande ? 'h-7' : 'h-5', color(t.n))}
        >
          {t.largo >= 2 && t.n > 0 ? t.n : ''}
        </div>
      ))}
    </div>
  );
}

function Eje() {
  return (
    <div className="flex justify-between text-[10px] text-slate-500" aria-hidden>
      <span>12 a.m.</span>
      <span>6 a.m.</span>
      <span>12 p.m.</span>
      <span>6 p.m.</span>
      <span>12 a.m.</span>
    </div>
  );
}

/**
 * Cómo se cubre el día (A-106, A-107): una barra por puesto, con el mismo color que su tarjeta, y debajo el total de
 * guardias presentes en cada hora (los días con la misma suma se juntan). Sirve para comparar con lo que pidió el cliente.
 */
export function SumaGuardias({ puestos }: { puestos: PuestoVista[] }) {
  // El color sale de la posición en la lista completa, aunque algún puesto aún no tenga horario.
  const conHorario = puestos.map((p, i) => ({ p, i })).filter(({ p }) => p.horas && p.horaEntrada);
  if (conHorario.length === 0) return null;
  const grupos = gruposDeSemana(puestos);
  const hayCero = grupos.some((g) => g.horas.includes(0));
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700">Cómo se cubre el día</p>
        {conHorario.map(({ p, i }) => (
          <div key={i} className="space-y-1">
            <p className="flex items-center gap-2 text-xs text-slate-700">
              <span className={cn('size-2.5 shrink-0 rounded-full', colorPuesto(i))} aria-hidden />
              <span className="min-w-0 truncate font-semibold">{p.nombre}</span>
              <span className="shrink-0 text-slate-500">
                {p.dias.tipo === 'semanal' ? `${textoDias(p.dias)} · ` : ''}
                {p.presentes} {p.presentes === 1 ? 'guardia' : 'guardias'}
              </span>
            </p>
            <Barra horas={horasDe(p)} color={(n) => (n > 0 ? `${colorPuesto(i)} text-white` : 'bg-slate-100')} />
          </div>
        ))}
        <Eje />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700">Total de guardias presentes, según la hora</p>
        {grupos.map((g) => (
          <div key={g.etiqueta} className="space-y-1" role="img" aria-label={`${g.etiqueta}: ${g.horas.join(', ')} guardias por hora, de las 12 de la noche a las 11 de la noche`}>
            <p className="text-xs font-semibold text-slate-600">{g.etiqueta}</p>
            <Barra horas={g.horas} color={colorTotal} grande />
          </div>
        ))}
        <Eje />
        {hayCero && <p className="text-xs text-slate-500">0 = esas horas no tienen vigilancia.</p>}
      </div>
    </div>
  );
}
