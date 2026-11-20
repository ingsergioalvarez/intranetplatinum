import { cn } from '../../components/ui';
import { gruposDeSemana, type PuestoVista } from './puestoTexto';

const COLOR = ['bg-slate-100 text-slate-400', 'bg-brand-100 text-brand-900', 'bg-brand-200 text-brand-900', 'bg-brand-300 text-brand-900'];
const colorDe = (n: number) => (n >= COLOR.length ? 'bg-brand-600 text-white' : COLOR[n]);

/** Tramos seguidos con el mismo número de guardias: [{ n: 2, largo: 8 }, …]. */
function tramos(horas: number[]) {
  const r: { n: number; largo: number }[] = [];
  for (const n of horas) {
    const ultimo = r.at(-1);
    if (ultimo && ultimo.n === n) ultimo.largo += 1;
    else r.push({ n, largo: 1 });
  }
  return r;
}

/**
 * Cuántos guardias hay presentes en cada hora, sumando todos los puestos (A-106). Los días con la misma suma se
 * juntan en una sola barra. Sirve para ver si lo que se pidió coincide con lo que el cliente necesita.
 */
export function SumaGuardias({ puestos }: { puestos: PuestoVista[] }) {
  if (!puestos.some((p) => p.horas && p.horaEntrada)) return null;
  const grupos = gruposDeSemana(puestos);
  const hayCero = grupos.some((g) => g.horas.includes(0));
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-slate-700">Guardias presentes en total, según la hora</p>
      {grupos.map((g) => (
        <div key={g.etiqueta} className="space-y-1">
          <p className="text-xs font-semibold text-slate-600">{g.etiqueta}</p>
          <div className="grid gap-px" style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }} role="img" aria-label={`${g.etiqueta}: ${g.horas.join(', ')} guardias por hora, de las 12 de la noche a las 11 de la noche`}>
            {tramos(g.horas).map((t, i) => (
              <div
                key={i}
                style={{ gridColumn: `span ${t.largo} / span ${t.largo}` }}
                className={cn('flex h-7 items-center justify-center overflow-hidden rounded text-xs font-semibold', colorDe(t.n))}
              >
                {t.largo >= 2 ? t.n : ''}
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="flex justify-between text-[10px] text-slate-500" aria-hidden>
        <span>12 a.m.</span>
        <span>6 a.m.</span>
        <span>12 p.m.</span>
        <span>6 p.m.</span>
        <span>12 a.m.</span>
      </div>
      {hayCero && <p className="text-xs text-slate-500">0 = esas horas no tienen vigilancia.</p>}
    </div>
  );
}
