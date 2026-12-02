import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarCheck, ChevronLeft, ChevronRight, Route } from 'lucide-react';
import { sumarDias, type TarjetaRuta } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Button, Card, EmptyState, Spinner, cn } from '../../components/ui';
import { hoyLocal } from '../../core/format/fechas';
import { tituloDia } from './fechasRuta';
import { rutasService } from './rutas.service';

/** Cambiar de día con flechas, y volver a hoy. */
export function CambiarDia({ fecha, onCambiar }: { fecha: string; onCambiar: (f: string) => void }) {
  const hoy = hoyLocal();
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="sm" icon={<ChevronLeft className="size-4" />} aria-label="Día anterior" onClick={() => onCambiar(sumarDias(fecha, -1))} />
      <div className="min-w-0 px-1 text-center">
        <p className="text-sm font-semibold text-slate-900">{tituloDia(fecha)}</p>
        {fecha !== hoy ? (
          <button type="button" className="text-xs font-medium text-brand-700 hover:underline" onClick={() => onCambiar(hoy)}>
            Ir a hoy
          </button>
        ) : (
          <p className="text-xs text-slate-500">Hoy</p>
        )}
      </div>
      <Button variant="ghost" size="sm" icon={<ChevronRight className="size-4" />} aria-label="Día siguiente" onClick={() => onCambiar(sumarDias(fecha, 1))} />
    </div>
  );
}

/**
 * Panel general de rutas (A-131): quién tiene ruta ese día y cuánto lleva. Al tocar una tarjeta se ve su ruta en el mapa.
 * Solo quien tiene `rutas.gestionar`.
 */
export function PanelRutasPage() {
  const navigate = useNavigate();
  const [fecha, setFecha] = useState(hoyLocal());
  const panel = useQuery({ queryKey: rutasService.keys.panel(fecha), queryFn: () => rutasService.panel(fecha), refetchInterval: 60_000 });

  return (
    <>
      <PageHeader
        title="Rutas"
        subtitle="Quién recorre qué sitios ese día y cuánto lleva."
        actions={
          <Button icon={<Route className="size-4" />} onClick={() => navigate('/rutas/planear')}>
            Planear rutas
          </Button>
        }
      />

      <div className="mb-4">
        <CambiarDia fecha={fecha} onCambiar={setFecha} />
      </div>

      {panel.isPending ? (
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner className="size-8" />
        </div>
      ) : panel.isError ? (
        <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />
      ) : panel.data.tarjetas.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck className="size-10" />}
          title="Nadie tiene ruta ese día"
          description="Arma la ruta de cada supervisor con «Planear rutas»."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {panel.data.tarjetas.map((t) => (
            <TarjetaPersona key={t.supervisorId} tarjeta={t} fecha={fecha} />
          ))}
        </div>
      )}

      {panel.data && panel.data.sinRuta.length > 0 && panel.data.tarjetas.length > 0 && (
        <p className="mt-4 text-sm text-slate-600">
          <span className="font-medium">Sin ruta ese día:</span> {panel.data.sinRuta.map((p) => p.nombre).join(', ')}
        </p>
      )}
      <p className="mt-2 text-xs text-slate-500">El avance se llena cuando los supervisores marcan su llegada a cada sitio.</p>
    </>
  );
}

function TarjetaPersona({ tarjeta: t, fecha }: { tarjeta: TarjetaRuta; fecha: string }) {
  const completa = t.visitados >= t.total;
  const porcentaje = Math.round((t.visitados / t.total) * 100);
  return (
    <Link
      to={`/rutas/ver/${t.supervisorId}?fecha=${fecha}`}
      className="block rounded-xl focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
      aria-label={`Ver la ruta de ${t.nombre}: ${t.visitados} de ${t.total} sitios`}
    >
      <Card className="h-full p-4 transition-colors hover:bg-slate-50">
        <p className="truncate font-semibold text-slate-900">{t.nombre}</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
          <div className={cn('h-full rounded-full', completa ? 'bg-green-500' : 'bg-brand-500')} style={{ width: `${porcentaje}%` }} />
        </div>
        <p className="mt-2 text-sm text-slate-700">
          <span className="font-semibold">
            {t.visitados} de {t.total}
          </span>{' '}
          {t.total === 1 ? 'sitio' : 'sitios'}
          {completa && ' ✔'}
        </p>
        <p className="truncate text-xs text-slate-500">{t.ultimo ? `Último: ${t.ultimo}` : 'Aún no marca ninguna llegada'}</p>
      </Card>
    </Link>
  );
}
