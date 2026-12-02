import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CircleCheck, Circle } from 'lucide-react';
import { Card, EmptyState, Spinner, cn } from '../../components/ui';
import { formatFechaHora, hoyLocal } from '../../core/format/fechas';
import { ErrorDelMapa } from '../zonas/ErrorDelMapa';
import { CambiarDia } from './PanelRutasPage';
import { MapaRuta } from './MapaRuta';
import { rutasService } from './rutas.service';

/**
 * La ruta de una persona en un día (A-131): sus sitios en lista y en el mapa, en verde los ya visitados con evidencia.
 * Se llega desde una tarjeta del panel. Solo quien tiene `rutas.gestionar`.
 */
export function RutaDelDiaPage() {
  const { supervisorId } = useParams();
  const [params, setParams] = useSearchParams();
  const id = Number(supervisorId);
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(params.get('fecha') ?? '') ? params.get('fecha')! : hoyLocal();
  const dia = useQuery({
    queryKey: rutasService.keys.dia(id, fecha),
    queryFn: () => rutasService.dia(id, fecha),
    enabled: Number.isInteger(id) && id > 0,
    refetchInterval: 60_000,
  });

  const sitios = dia.data?.sitios ?? [];
  const visitados = sitios.filter((s) => s.visitado).length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link to="/rutas" className="mb-1 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> Rutas
          </Link>
          <h1 className="truncate text-xl font-bold text-slate-900 md:text-2xl">{dia.data?.nombre ?? 'Ruta'}</h1>
          <p className="text-sm text-slate-500">
            {dia.data ? `${visitados} de ${sitios.length} ${sitios.length === 1 ? 'sitio' : 'sitios'}` : ' '}
          </p>
        </div>
        <CambiarDia fecha={fecha} onCambiar={(f) => setParams({ fecha: f }, { replace: true })} />
      </div>

      {dia.isPending ? (
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner className="size-8" />
        </div>
      ) : dia.isError ? (
        <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />
      ) : sitios.length === 0 ? (
        <EmptyState title="Ese día no tiene sitios" description="Cámbiale el día o arma su ruta en «Planear rutas»." />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="min-w-0 p-4">
            <h2 className="mb-2 text-base font-semibold text-slate-900">Sitios del día</h2>
            <ul className="divide-y divide-slate-100">
              {sitios.map((s) => (
                <li key={s.sitioId} className="flex items-center gap-3 py-2.5">
                  {s.visitado ? (
                    <CircleCheck className="size-5 shrink-0 text-green-600" aria-label="Visitado" />
                  ) : (
                    <Circle className="size-5 shrink-0 text-slate-300" aria-label="Pendiente" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={cn('truncate text-sm font-medium', s.visitado ? 'text-slate-900' : 'text-slate-800')}>{s.nombre}</p>
                    <p className="truncate text-xs text-slate-500">
                      {s.cliente}
                      {s.nota ? ` · ${s.nota}` : ''}
                      {s.origen === 'ajuste' ? ' · lo cubre solo este día' : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">{s.visitado ? formatFechaHora(s.llegadaEn) : 'pendiente'}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="min-w-0 overflow-hidden p-0">
            <ErrorDelMapa className="h-[340px] lg:h-[460px]">
              <MapaRuta sitios={sitios} className="h-[340px] w-full lg:h-[460px]" />
            </ErrorDelMapa>
            <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
              <span className="font-medium text-green-700">Verde</span>: ya visitado con evidencia. <span className="font-medium text-blue-700">Azul</span>: pendiente.
            </p>
          </Card>
        </div>
      )}
    </>
  );
}
