import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarCheck, ChevronLeft, ChevronRight, Pencil, Route, TriangleAlert } from 'lucide-react';
import { MOTIVO_SIN_VERIFICAR_LABEL, MUCHAS_SIN_VERIFICAR, diaSemanaDe, sumarDias, type FilaSemana, type LlegadaPorRevisar, type TarjetaRuta } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Button, Card, EmptyState, Spinner, cn } from '../../components/ui';
import { formatFecha, hoyLocal } from '../../core/format/fechas';
import { tituloDia } from './fechasRuta';
import { AdvertenciasLlegada } from './AdvertenciasLlegada';
import { RevisarLlegadaModal } from './RevisarLlegadaModal';
import { CumplimientoTab } from './CumplimientoTab';
import { rutasService } from './rutas.service';

const DIAS_CORTOS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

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
 * Panel general de rutas (A-131). Pestaña «Hoy»: quién tiene ruta ese día y cuánto lleva. Pestaña «Semana»: cuántos sitios
 * tiene cada persona cada día. Desde cualquiera se abre la ruta de la persona, que ahí mismo se edita. Solo quien tiene
 * `rutas.gestionar`.
 */
export function PanelRutasPage() {
  const navigate = useNavigate();
  const [pestana, setPestana] = useState<'hoy' | 'semana' | 'cumplimiento'>('hoy');

  return (
    <>
      <PageHeader
        title="Rutas"
        subtitle="Quién recorre qué sitios y cuánto lleva."
        actions={
          <Button icon={<Route className="size-4" />} onClick={() => navigate('/rutas/persona')}>
            Planear rutas
          </Button>
        }
      />

      <div className="mb-4 inline-flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Vista del panel">
        {(['hoy', 'semana', 'cumplimiento'] as const).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={pestana === p}
            onClick={() => setPestana(p)}
            className={cn('rounded-md px-4 py-1.5 text-sm font-medium transition-colors', pestana === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
          >
            {p === 'hoy' ? 'Hoy' : p === 'semana' ? 'Semana' : 'Cumplimiento'}
          </button>
        ))}
      </div>

      {pestana === 'hoy' ? <PestanaHoy /> : pestana === 'semana' ? <PestanaSemana /> : <CumplimientoTab />}
    </>
  );
}

/** Las llegadas sin verificar que esperan la decisión del jefe, de cualquier día (A-160). */
function PorRevisar() {
  const lista = useQuery({ queryKey: rutasService.keys.porRevisar, queryFn: rutasService.porRevisar, refetchInterval: 60_000 });
  const [revisando, setRevisando] = useState<LlegadaPorRevisar | null>(null);
  if (!lista.data || lista.data.length === 0) return null;
  return (
    <>
      <Card className="mb-4 border-amber-300 bg-amber-50/60 p-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <TriangleAlert className="size-5 text-amber-600" aria-hidden /> Llegadas por revisar ({lista.data.length})
        </h2>
        <p className="mb-2 text-xs text-slate-600">Marcadas sin poder confirmar la ubicación. Solo cuentan para el cumplimiento si las aceptas.</p>
        <ul className="grid grid-cols-1 divide-y divide-amber-100">
          {lista.data.map((x) => (
            <li key={x.llegada.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {x.persona} · {x.sitio}
                  {x.extra && <span className="text-xs font-normal text-amber-700"> (visita extra)</span>}
                </p>
                <p className="truncate text-xs text-slate-600">
                  {formatFecha(x.fecha)} ·{' '}
                  {x.llegada.motivoSinVerificar ? MOTIVO_SIN_VERIFICAR_LABEL[x.llegada.motivoSinVerificar] : 'Sin verificar'}
                  {x.llegada.distanciaM !== null && ` (a ${x.llegada.distanciaM} m)`}
                </p>
                <AdvertenciasLlegada lista={x.llegada.advertencias} compacto />
              </div>
              <Button size="sm" variant="secondary" onClick={() => setRevisando(x)}>
                Revisar
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      {revisando && <RevisarLlegadaModal item={revisando} onClose={() => setRevisando(null)} />}
    </>
  );
}

function PestanaHoy() {
  const [fecha, setFecha] = useState(hoyLocal());
  const panel = useQuery({ queryKey: rutasService.keys.panel(fecha), queryFn: () => rutasService.panel(fecha), refetchInterval: 60_000 });

  return (
    <>
      <PorRevisar />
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
        <EmptyState icon={<CalendarCheck className="size-10" />} title="Nadie tiene ruta ese día" description="Arma la ruta de cada supervisor con «Planear rutas»." />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {panel.data.tarjetas.map((t) => (
            <TarjetaPersona key={t.supervisorId} tarjeta={t} fecha={fecha} />
          ))}
        </div>
      )}

      {panel.data && panel.data.sinRuta.length > 0 && (
        <details className="mt-4 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700">
          <summary className="cursor-pointer font-medium">
            {panel.data.sinRuta.length} {panel.data.sinRuta.length === 1 ? 'persona sin ruta' : 'personas sin ruta'} ese día
          </summary>
          <ul className="mt-2 flex flex-wrap gap-2">
            {panel.data.sinRuta.map((p) => (
              <li key={p.id}>
                <Link to={`/rutas/persona/${p.id}`} className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700 hover:bg-slate-200">
                  {p.nombre}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="mt-3 text-xs text-slate-500">El avance se llena cuando los supervisores marcan su llegada a cada sitio.</p>
    </>
  );
}

function TarjetaPersona({ tarjeta: t, fecha }: { tarjeta: TarjetaRuta; fecha: string }) {
  const completa = t.visitados >= t.total;
  const porcentaje = Math.round((t.visitados / t.total) * 100);
  const dia = diaSemanaDe(fecha);
  return (
    <Card className="flex h-full flex-col p-4">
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
      {t.porRevisar > 0 && (
        <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
          <TriangleAlert className="size-3.5" aria-hidden /> {t.porRevisar} {t.porRevisar === 1 ? 'por revisar' : 'por revisar'}
        </p>
      )}
      {t.sinVerificar30 >= 3 && (
        <p className={cn('mt-1 text-xs', t.sinVerificar30 >= MUCHAS_SIN_VERIFICAR ? 'font-semibold text-red-700' : 'text-slate-600')}>
          {t.sinVerificar30} sin verificar en 30 días
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          to={`/rutas/persona/${t.supervisorId}?dia=${dia}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          <Pencil className="size-4" aria-hidden /> Ver y editar ruta
        </Link>
      </div>
    </Card>
  );
}

function PestanaSemana() {
  const semana = useQuery({ queryKey: rutasService.keys.semana, queryFn: rutasService.semana });
  const hoyDia = diaSemanaDe(hoyLocal());

  if (semana.isPending) {
    return (
      <div className="flex justify-center py-16 text-brand-600">
        <Spinner className="size-8" />
      </div>
    );
  }
  if (semana.isError) return <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />;
  if (semana.data.length === 0) {
    return (
      <EmptyState
        title="Nadie recorre sitios todavía"
        description="Los supervisores aparecen aquí solos. A un administrador, dale el permiso «Recorrer una ruta de sitios» en Roles y permisos, Por persona."
      />
    );
  }

  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full min-w-[26rem] text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-xs text-slate-500">
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Persona
            </th>
            {DIAS_CORTOS.map((d, i) => (
              <th key={i} scope="col" className={cn('w-10 px-1 py-2 text-center font-medium', i + 1 === hoyDia && 'text-brand-700')}>
                {d}
              </th>
            ))}
            <th scope="col" className="w-14 px-3 py-2 text-right font-medium">
              Total
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {semana.data.map((f) => (
            <FilaDeSemana key={f.supervisorId} fila={f} hoyDia={hoyDia} />
          ))}
        </tbody>
      </table>
      <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
        Cada número es cuántos sitios tiene esa persona ese día de la semana. Toca un número para abrir su ruta en ese día.
      </p>
    </Card>
  );
}

function FilaDeSemana({ fila: f, hoyDia }: { fila: FilaSemana; hoyDia: number }) {
  return (
    <tr>
      <th scope="row" className="px-3 py-2 text-left font-medium text-slate-900">
        <Link to={`/rutas/persona/${f.supervisorId}`} className="hover:underline">
          {f.nombre}
        </Link>
      </th>
      {f.dias.map((n, i) => (
        <td key={i} className={cn('px-1 py-1 text-center', i + 1 === hoyDia && 'bg-brand-50')}>
          <Link
            to={`/rutas/persona/${f.supervisorId}?dia=${i + 1}`}
            aria-label={`${f.nombre}, día ${i + 1} de la semana: ${n} ${n === 1 ? 'sitio' : 'sitios'}`}
            className={cn('block rounded-md py-1 hover:bg-slate-100', n > 0 ? 'font-semibold text-slate-900' : 'text-slate-300')}
          >
            {n > 0 ? n : '·'}
          </Link>
        </td>
      ))}
      <td className="px-3 py-2 text-right font-semibold text-slate-900">
        {f.total === 0 ? (
          <span className="inline-flex items-center gap-1 text-amber-700" title="No tiene sitios en toda la semana">
            <TriangleAlert className="size-4" aria-hidden />0
          </span>
        ) : (
          f.total
        )}
      </td>
    </tr>
  );
}
