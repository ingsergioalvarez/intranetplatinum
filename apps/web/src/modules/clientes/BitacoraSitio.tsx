import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TIPOS_EVENTO_SITIO, TIPO_EVENTO_SITIO_LABEL, type Asignacion, type Sitio, type TipoEventoSitio } from '@platinum/shared';
import { mensajeDeError } from '../../core/api';
import { formatFecha, formatFechaHora, hoyLocal } from '../../core/format/fechas';
import { Badge, Button, Spinner, cn, type BadgeTone } from '../../components/ui';
import { sitiosService } from './clientes.service';

/** Cuántas líneas de cambios se muestran de entrada; "Ver más" trae las siguientes. */
const PAGINA = 30;

const nombreDe = (a: Asignacion) => (a.grupo ? `Grupo ${a.grupo.nombre}` : (a.guardia?.nombre ?? '—'));

function estadoDe(a: Asignacion, hoy: string): { label: string; tone: BadgeTone } {
  if (a.vigente) return { label: 'Vigente', tone: 'success' };
  if (a.desde > hoy) return { label: 'Programada', tone: 'info' };
  return { label: 'Terminada', tone: 'neutral' };
}

/**
 * Pestaña "Bitácora" del sitio (A-112): quién está y quién estuvo (con su puesto y fechas) y la línea de cambios
 * del sitio, sus puestos, sus guardias y sus suplencias. Solo lectura.
 */
export function BitacoraSitio({ sitio }: { sitio: Sitio }) {
  const hoy = hoyLocal();
  const [filtro, setFiltro] = useState<TipoEventoSitio | 'todo'>('todo');
  const [visibles, setVisibles] = useState(PAGINA);

  const asignaciones = useQuery({ queryKey: sitiosService.keys.guardias(sitio.id, true), queryFn: () => sitiosService.asignaciones(sitio.id, true) });
  const puestos = useQuery({ queryKey: sitiosService.keys.puestos(sitio.id), queryFn: () => sitiosService.puestos(sitio.id) });
  const cambios = useQuery({ queryKey: sitiosService.keys.bitacora(sitio.id), queryFn: () => sitiosService.bitacora(sitio.id) });

  if (asignaciones.isPending || cambios.isPending) {
    return (
      <div className="flex justify-center py-8 text-brand-600">
        <Spinner className="size-6" />
      </div>
    );
  }
  const error = asignaciones.error ?? cambios.error;
  if (error) return <p className="text-sm text-red-600">{mensajeDeError(error)}</p>;

  const nombrePuesto = new Map((puestos.data ?? []).map((p) => [p.id, p.nombre]));
  // Primero los vigentes, luego los programados y al final los terminados (el más reciente primero).
  const orden = (a: Asignacion) => (a.vigente ? 0 : a.desde > hoy ? 1 : 2);
  const guardias = (asignaciones.data ?? [])
    .filter((a) => a.tipo !== 'eventual')
    .sort((x, y) => orden(x) - orden(y) || (y.desde > x.desde ? 1 : -1));

  const eventos = (cambios.data ?? []).filter((e) => filtro === 'todo' || e.tipo === filtro);

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">Quién está y quién estuvo</h3>
        {guardias.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500">Todavía no hay guardias en este sitio.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {guardias.map((a) => {
              const estado = estadoDe(a, hoy);
              return (
                <li key={a.id} className="flex items-start justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-medium text-slate-900">{nombreDe(a)}</p>
                    <p className="text-xs text-slate-500">
                      {(a.puestoId && nombrePuesto.get(a.puestoId)) || 'Sin puesto'}
                      {a.turnoCatalogo ? ` · ${a.turnoCatalogo.nombre}` : ''} · desde {formatFecha(a.desde)}
                      {a.hasta ? ` hasta ${formatFecha(a.hasta)}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0">
                    <Badge tone={estado.tone}>{estado.label}</Badge>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">Cambios</h3>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar cambios">
          {(['todo', ...TIPOS_EVENTO_SITIO] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={filtro === t}
              onClick={() => {
                setFiltro(t);
                setVisibles(PAGINA);
              }}
              className={cn(
                'rounded-full px-3 py-1.5 text-xs font-medium',
                filtro === t ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
              )}
            >
              {t === 'todo' ? 'Todo' : TIPO_EVENTO_SITIO_LABEL[t]}
            </button>
          ))}
        </div>
        {eventos.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500">Sin cambios registrados.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {eventos.slice(0, visibles).map((e) => (
              <li key={e.id} className="px-3 py-2.5 text-sm">
                <p className="text-slate-900">{e.texto}</p>
                <p className="text-xs text-slate-500">
                  {formatFechaHora(e.fecha)}
                  {e.autor ? ` · ${e.autor}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
        {eventos.length > visibles && (
          <Button variant="secondary" size="sm" onClick={() => setVisibles((v) => v + PAGINA)}>
            Ver más
          </Button>
        )}
      </section>
    </div>
  );
}
