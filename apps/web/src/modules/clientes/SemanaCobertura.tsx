import { Link } from 'react-router-dom';
import { Check, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { sumarDiasFecha, type Puesto } from '@platinum/shared';
import { cn } from '../../components/ui';
import { colorPuesto } from './puestoTexto';
import { diaLargo, estadoDelDia, type EstadoDia } from './semanaPuestos';

const ESTILO: Record<EstadoDia, { clase: string; icono: LucideIcon | null; texto: string }> = {
  cubierto: { clase: 'bg-emerald-100 text-emerald-700', icono: Check, texto: 'cubierto' },
  a_medias: { clase: 'bg-amber-100 text-amber-700', icono: TriangleAlert, texto: 'cubierto a medias' },
  sin_cubrir: { clase: 'bg-red-100 text-red-700', icono: X, texto: 'sin cubrir' },
  no_aplica: { clase: 'bg-slate-100 text-slate-300', icono: null, texto: 'no se cubre ese día' },
};

const diaSemana = (f: string) => new Intl.DateTimeFormat('es-MX', { weekday: 'narrow' }).format(new Date(`${f}T12:00:00`));
const diaNumero = (f: string) => Number(f.slice(8, 10));

/**
 * Los próximos 7 días de un vistazo (A-108): una fila por puesto y un cuadro por día (cubierto, a medias o sin cubrir).
 * Tocar un cuadro abre el detalle de ese día.
 */
export function SemanaCobertura({
  puestos,
  hoy,
  sitioId,
  onDia,
}: {
  puestos: Puesto[];
  hoy: string;
  sitioId: number;
  onDia: (puesto: Puesto, fecha: string) => void;
}) {
  const conHorario = puestos.map((p, i) => ({ p, i })).filter(({ p }) => p.horas && p.horaEntrada);
  if (conHorario.length === 0) return null;
  const dias = Array.from({ length: 7 }, (_, k) => sumarDiasFecha(hoy, k));
  // Nombre y guardias de ancho fijo; los 7 días se reparten todo el resto (sin hueco en medio).
  const columnas = { gridTemplateColumns: 'minmax(3.75rem, 7rem) 2.75rem repeat(7, minmax(1.6rem, 1fr))' };

  return (
    <section className="space-y-2 rounded-xl bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800">Esta semana</h3>
        <Link to={`/asistencia/calendario?sitio=${sitioId}`} className="text-xs font-medium text-brand-700 hover:underline">
          Ver calendario
        </Link>
      </div>
      <div className="overflow-x-auto">
        <div className="grid items-center gap-x-0.5 gap-y-1 sm:gap-x-1" style={columnas}>
          <span />
          <span className="text-center text-[11px] leading-tight text-slate-500">Guardias</span>
          {dias.map((f) => (
            <span key={f} className="text-center text-[11px] leading-tight text-slate-500">
              <span className="block uppercase">{diaSemana(f)}</span>
              <span className="block font-semibold text-slate-700">{diaNumero(f)}</span>
            </span>
          ))}
          {conHorario.map(({ p, i }) => (
            <div key={p.id} className="contents">
              <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-800">
                <span className={cn('size-2.5 shrink-0 rounded-full', colorPuesto(i))} aria-hidden />
                <span className="truncate">{p.nombre}</span>
              </span>
              <span className="text-center text-sm font-semibold text-slate-800">{p.presentes}</span>
              {dias.map((f) => {
                const estado = estadoDelDia(p, f);
                const { clase, icono: Icono, texto } = ESTILO[estado];
                return (
                  <button
                    key={f}
                    type="button"
                    disabled={estado === 'no_aplica'}
                    aria-label={`${p.nombre}, ${diaLargo(f)}: ${texto}`}
                    onClick={() => onDia(p, f)}
                    className={cn('flex h-9 w-full items-center justify-center rounded-lg', clase, estado !== 'no_aplica' && 'hover:ring-2 hover:ring-brand-400')}
                  >
                    {Icono ? <Icono className="size-4" aria-hidden /> : <span aria-hidden>–</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
        <span className="flex items-center gap-1"><Check className="size-3 text-emerald-700" aria-hidden /> Cubierto</span>
        <span className="flex items-center gap-1"><TriangleAlert className="size-3 text-amber-700" aria-hidden /> A medias</span>
        <span className="flex items-center gap-1"><X className="size-3 text-red-700" aria-hidden /> Sin cubrir</span>
        <span>Toca un día para verlo</span>
      </p>
    </section>
  );
}
