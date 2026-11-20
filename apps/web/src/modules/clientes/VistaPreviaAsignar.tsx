import { Check, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { type PatronTurno, type Puesto } from '@platinum/shared';
import { cn } from '../../components/ui';
import { diaLargo, semanaDelPuesto, type EstadoDia } from './semanaPuestos';

const ESTILO: Record<EstadoDia, { clase: string; icono: LucideIcon | null; texto: string }> = {
  cubierto: { clase: 'bg-emerald-100 text-emerald-700', icono: Check, texto: 'cubierto' },
  a_medias: { clase: 'bg-amber-100 text-amber-700', icono: TriangleAlert, texto: 'a medias' },
  sin_cubrir: { clase: 'bg-red-100 text-red-700', icono: X, texto: 'sin cubrir' },
  no_aplica: { clase: 'bg-slate-100 text-slate-300', icono: null, texto: 'no se cubre ese día' },
};

const diaSemana = (f: string) => new Intl.DateTimeFormat('es-MX', { weekday: 'narrow' }).format(new Date(`${f}T12:00:00`));

function Fila({ titulo, dias }: { titulo: string; dias: { fecha: string; estado: EstadoDia }[] }) {
  return (
    <div className="grid grid-cols-[6.5rem_repeat(7,minmax(0,1fr))] items-center gap-1">
      <span className="text-xs font-medium text-slate-700">{titulo}</span>
      {dias.map(({ fecha, estado }) => {
        const { clase, icono: Icono, texto } = ESTILO[estado];
        return (
          <span
            key={fecha}
            role="img"
            aria-label={`${titulo}, ${diaLargo(fecha)}: ${texto}`}
            className={cn('flex h-8 items-center justify-center rounded-md', clase)}
          >
            {Icono ? <Icono className="size-3.5" aria-hidden /> : <span aria-hidden>–</span>}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Vista previa al asignar (A-114): la semana del puesto con lo que ya hay y, si se eligió a alguien, cómo quedaría. Así se
 * ve qué días queda cubierto antes de guardar. No cuenta ausencias ni suplencias: es una referencia de los turnos.
 */
export function VistaPreviaAsignar({
  puesto,
  hoy,
  actuales,
  nuevos,
  faltan,
}: {
  puesto: Puesto;
  hoy: string;
  actuales: PatronTurno[];
  nuevos: PatronTurno[];
  /** Guardias que todavía faltan con este horario (≤ 0: el puesto queda completo). */
  faltan: number;
}) {
  const antes = semanaDelPuesto(puesto, hoy, actuales);
  const despues = nuevos.length > 0 ? semanaDelPuesto(puesto, hoy, [...actuales, ...nuevos]) : null;
  const dias = antes.map((d) => d.fecha);
  return (
    <section className="space-y-2 rounded-xl bg-slate-50 p-3" aria-label="Vista previa de la semana">
      <h3 className="text-sm font-semibold text-slate-800">Así queda {puesto.nombre} esta semana</h3>
      <div className="grid grid-cols-[6.5rem_repeat(7,minmax(0,1fr))] gap-1 text-center text-[11px] leading-tight text-slate-500">
        <span />
        {dias.map((f) => (
          <span key={f}>
            <span className="block uppercase">{diaSemana(f)}</span>
            <span className="block font-semibold text-slate-700">{Number(f.slice(8, 10))}</span>
          </span>
        ))}
      </div>
      <Fila titulo="Ahora" dias={antes} />
      {despues && <Fila titulo="Con tu selección" dias={despues} />}
      <p className="text-xs text-slate-600">
        {nuevos.length === 0
          ? 'Marca guardias para ver cómo quedaría.'
          : faltan > 0
            ? `Con este horario todavía ${faltan === 1 ? 'falta 1 guardia' : `faltan ${faltan} guardias`} para completar el puesto.`
            : 'Con este horario el puesto queda completo.'}
      </p>
    </section>
  );
}
