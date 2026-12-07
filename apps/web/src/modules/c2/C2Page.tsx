import { Fragment, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, CircleHelp, Search, Volume2, VolumeX } from 'lucide-react';
import { C2_CLIENTES_POR_HOJA, emergenciaSuena, type ClienteC2, type FilaSitioC2, type SitioC2 } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { useAuthStore } from '../../core/auth/authStore';
import { Button, Card, EmptyState, Input, Pagination, Spinner, cn } from '../../components/ui';
import { formatHora } from '../asistencia/formato';
import { AyudaC2 } from './AyudaC2';
import { AccionesSitio, type AccionC2 } from './AccionesSitio';
import { BitacoraC2 } from './BitacoraC2';
import { EnSitio } from './EnSitio';
import { AvisarModal, NotaModal } from './ModalesC2';
import { ReporteC2Modal } from './ReporteC2Modal';
import { SosC2 } from './SosC2';
import { c2Service } from './c2.service';
import { ayudaYaVista, marcarAyudaVista, useAhora } from './c2.estilos';
import { useSonidoC2 } from './sonidoC2';

const REFRESCO_MS = 15_000;

const conSos = (s: SitioC2) => s.estado === 'sos';

function Contador({ n, etiqueta, tono }: { n: number; etiqueta: string; tono: 'red' | 'dark' }) {
  const colores = {
    red: n > 0 ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-500',
    dark: 'bg-slate-100 text-slate-700',
  }[tono];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold', colores)}>
      <span className="text-base tabular-nums">{n}</span> {etiqueta}
    </span>
  );
}

type AlAccionar = (accion: AccionC2, sitio: SitioC2, cliente: string) => void;

/** Una fila de la tabla de escritorio. El nombre del cliente se oculta en la vista agrupada (ya sale arriba). */
function FilaSitio({ cliente, mostrarCliente = true, sitio, onAccion }: { cliente: string; mostrarCliente?: boolean; sitio: SitioC2; onAccion: AlAccionar }) {
  const sos = conSos(sitio);
  return (
    <tr className={cn('border-t border-slate-100 align-top', sos && 'bg-red-100')}>
      <td className={cn('border-l-4 py-3 pl-3 pr-2 text-sm font-bold uppercase tracking-wide text-slate-700', sos ? 'border-l-red-600' : 'border-l-transparent')}>
        {mostrarCliente ? cliente : ''}
      </td>
      <td className="px-2 py-3">
        <p className="text-sm font-semibold text-slate-900">{sitio.nombre}</p>
        {sos && <p className="text-xs font-bold uppercase text-red-700">SOS activo</p>}
      </td>
      <td className="px-2 py-3">
        <EnSitio sitio={sitio} />
      </td>
      <td className="py-3 pr-3 pl-2">
        <AccionesSitio sitio={sitio} onAccion={(a) => onAccion(a, sitio, cliente)} />
      </td>
    </tr>
  );
}

function TarjetaSitio({ cliente, mostrarCliente = true, sitio, onAccion }: { cliente: string; mostrarCliente?: boolean; sitio: SitioC2; onAccion: AlAccionar }) {
  const sos = conSos(sitio);
  return (
    <div className={cn('rounded-xl border border-slate-200 border-l-4 p-3', sos ? 'border-l-red-600 bg-red-100' : 'border-l-transparent bg-white')}>
      <div className="min-w-0">
        {mostrarCliente && <p className="truncate text-xs font-bold uppercase tracking-wide text-slate-500">{cliente}</p>}
        <p className="truncate text-sm font-semibold text-slate-900">{sitio.nombre}</p>
        {sos && <p className="text-xs font-bold uppercase text-red-700">SOS activo</p>}
      </div>
      <div className="mt-3">
        <EnSitio sitio={sitio} />
      </div>
      <div className="mt-3 border-t border-slate-200/70 pt-2">
        <AccionesSitio sitio={sitio} onAccion={(a) => onAccion(a, sitio, cliente)} />
      </div>
    </div>
  );
}

/** Encabezado del cliente en la vista agrupada. */
function ResumenCliente({ c }: { c: ClienteC2 }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
      <span className="text-sm font-bold uppercase tracking-wide text-slate-800">{c.nombre}</span>
      <span className="text-xs text-slate-500">
        {c.sitios.length} sitio{c.sitios.length > 1 ? 's' : ''}
      </span>
      {c.sos > 0 && <span className="text-xs font-bold text-red-700">{c.sos} SOS</span>}
    </span>
  );
}

const ENCABEZADOS = ['Cliente', 'Sitio', 'En el sitio', 'Acciones'];

function EnVivo({ onAyuda }: { onAyuda: () => void }) {
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState<number>(C2_CLIENTES_POR_HOJA[0]);
  const [soloSos, setSoloSos] = useState(false);
  const [agrupar, setAgrupar] = useState(false);
  const [manual, setManual] = useState<Record<number, boolean>>({});
  const ahora = useAhora();
  // Acción del C2 en curso (nota, aviso o reporte) sobre un sitio.
  const [accion, setAccion] = useState<{ tipo: AccionC2; sitio: SitioC2; cliente: string } | null>(null);
  const alAccionar: AlAccionar = (tipo, sitio, cliente) => setAccion({ tipo, sitio, cliente });

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(texto.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [texto]);

  const consulta = { q: q || undefined, page, limit, conSos: soloSos, agrupar };
  const tablero = useQuery({
    queryKey: c2Service.keys.tablero(consulta),
    queryFn: () => c2Service.tablero(consulta),
    refetchInterval: REFRESCO_MS,
    placeholderData: keepPreviousData,
  });
  const datos = tablero.data;

  // Qué está pendiente ahora: cada SOS. Sirve para el sonido (no depende de la hoja ni del filtro).
  const alertas = useMemo(() => (datos?.emergencias ?? []).filter(emergenciaSuena).map((e) => `sos:${e.id}`), [datos]);
  // La cuenta del C2 tiene el sonido siempre armado en toda la app (A-99): aquí no hay botones. Admin conserva el suyo.
  const esC2 = useAuthStore((s) => s.user?.rol) === 'c2';
  const sonido = useSonidoC2(esC2 ? [] : alertas);

  const cambiar = <T,>(poner: (v: T) => void) => (v: T) => {
    poner(v);
    setPage(1);
  };
  // Un cliente con SOS arranca abierto; los demás, cerrados hasta que se toquen.
  const abierto = (c: ClienteC2) => manual[c.id] ?? c.sos > 0;
  const total = datos?.total ?? 0;
  const vacio = !datos || total === 0;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 md:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar cliente, sitio o guardia…"
            aria-label="Buscar cliente, sitio o guardia"
            className="pl-9"
          />
        </div>
        <Contador n={datos?.resumen.sos ?? 0} etiqueta="SOS" tono="red" />
        <Contador n={datos?.resumen.sitios ?? 0} etiqueta="sitios" tono="dark" />
        <div className="ml-auto flex items-center gap-2">
          {!esC2 && sonido.activo && sonido.sonando && (
            <Button variant="danger" size="sm" onClick={sonido.silenciar}>
              <VolumeX className="size-4" aria-hidden /> Silenciar
            </Button>
          )}
          {!esC2 && (
            <Button variant={sonido.activo ? 'secondary' : 'primary'} size="sm" onClick={sonido.alternar} aria-pressed={sonido.activo}>
              {sonido.activo ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
              {sonido.activo ? 'Sonido activo' : 'Activar sonido'}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onAyuda} aria-label="Ayuda: cómo leer esta pantalla">
            <CircleHelp className="size-4" aria-hidden /> <span className="hidden sm:inline">Ayuda</span>
          </Button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="inline-flex items-center gap-2 text-sm text-slate-600">
          Ver:
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Qué sitios ver">
            {(
              [
                [false, 'Todos'],
                [true, 'Con SOS'],
              ] as const
            ).map(([valor, etiqueta]) => (
              <button
                key={etiqueta}
                type="button"
                aria-pressed={soloSos === valor}
                onClick={() => cambiar(setSoloSos)(valor)}
                className={cn(
                  'rounded-md px-3 py-1 text-sm font-medium',
                  soloSos === valor ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900',
                )}
              >
                {etiqueta}
              </button>
            ))}
          </div>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={agrupar}
            onChange={(e) => cambiar(setAgrupar)(e.target.checked)}
            className="size-4 rounded border-slate-300 accent-brand-700"
          />
          Agrupar por cliente
        </label>
      </div>

      {!esC2 && sonido.bloqueado && (
        <p role="alert" className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
          El navegador no deja sonar. Toca cualquier parte de la pantalla.
        </p>
      )}
      {!esC2 && !sonido.activo && alertas.length > 0 && (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 ring-1 ring-red-200">
          Hay un SOS sin atender y el sonido está apagado.
        </p>
      )}

      {datos && datos.emergencias.length > 0 && <SosC2 emergencias={datos.emergencias} ahora={ahora} />}

      <Card className="overflow-hidden">
        {tablero.isPending ? (
          <div className="flex justify-center py-12 text-brand-600">
            <Spinner className="size-6" />
          </div>
        ) : tablero.isError ? (
          <EmptyState title="No se pudo cargar" description="Se volverá a intentar solo en unos segundos." />
        ) : vacio ? (
          <EmptyState
            title={q || soloSos ? 'Sin resultados' : 'Todavía no hay sitios'}
            description={
              q
                ? 'Prueba con otro nombre.'
                : soloSos
                  ? 'Ningún sitio tiene un SOS ahora.'
                  : 'Cuando haya clientes y sitios activos aparecerán aquí.'
            }
          />
        ) : (
          <>
            {/* Escritorio: tabla con anchos fijos para que encabezado y filas coincidan */}
            <table className="hidden w-full table-fixed text-left md:table">
              <colgroup>
                <col className="w-[18%]" />
                <col className="w-[18%]" />
                <col />
                <col className="w-[10.5rem]" />
              </colgroup>
              <thead className="bg-slate-900 text-xs font-semibold uppercase tracking-wide text-white">
                <tr>
                  {ENCABEZADOS.map((h, i) => (
                    <th key={h} className={cn('py-3', i === 0 ? 'pl-4 pr-2' : 'px-2', i === ENCABEZADOS.length - 1 && 'pr-4 text-right')}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!agrupar && datos.sitios.map((f: FilaSitioC2) => <FilaSitio key={f.sitio.id} cliente={f.cliente.nombre} sitio={f.sitio} onAccion={alAccionar} />)}
                {agrupar &&
                  datos.clientes.map((c) => (
                    <Fragment key={c.id}>
                      <tr className={cn('border-t border-slate-200', c.sos > 0 ? 'bg-red-100' : 'bg-slate-50')}>
                        <td colSpan={ENCABEZADOS.length} className="p-0">
                          <button
                            type="button"
                            onClick={() => setManual((m) => ({ ...m, [c.id]: !abierto(c) }))}
                            aria-expanded={abierto(c)}
                            className="flex w-full items-center gap-2 px-4 py-2.5 text-left"
                          >
                            {abierto(c) ? <ChevronDown className="size-4 shrink-0" aria-hidden /> : <ChevronRight className="size-4 shrink-0" aria-hidden />}
                            <ResumenCliente c={c} />
                          </button>
                        </td>
                      </tr>
                      {abierto(c) && c.sitios.map((s) => <FilaSitio key={s.id} cliente={c.nombre} mostrarCliente={false} sitio={s} onAccion={alAccionar} />)}
                    </Fragment>
                  ))}
              </tbody>
            </table>

            {/* Celular: tarjetas */}
            <div className="md:hidden">
              {!agrupar && (
                <div className="grid grid-cols-1 gap-2 p-3">
                  {datos.sitios.map((f) => (
                    <TarjetaSitio key={f.sitio.id} cliente={f.cliente.nombre} sitio={f.sitio} onAccion={alAccionar} />
                  ))}
                </div>
              )}
              {agrupar &&
                datos.clientes.map((c) => (
                  <div key={c.id} className="border-t border-slate-200 first:border-t-0">
                    <button
                      type="button"
                      onClick={() => setManual((m) => ({ ...m, [c.id]: !abierto(c) }))}
                      aria-expanded={abierto(c)}
                      className={cn('flex w-full items-start gap-2 px-3 py-3 text-left', c.sos > 0 ? 'bg-red-100' : 'bg-slate-50')}
                    >
                      {abierto(c) ? <ChevronDown className="mt-0.5 size-4 shrink-0" aria-hidden /> : <ChevronRight className="mt-0.5 size-4 shrink-0" aria-hidden />}
                      <ResumenCliente c={c} />
                    </button>
                    {abierto(c) && (
                      <div className="grid grid-cols-1 gap-2 p-3">
                        {c.sitios.map((s) => (
                          <TarjetaSitio key={s.id} cliente={c.nombre} mostrarCliente={false} sitio={s} onAccion={alAccionar} />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </>
        )}
        {datos && total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pr-4">
            <Pagination page={page} limit={limit} total={total} onPageChange={setPage} />
            <div className="flex items-center gap-1 text-sm text-slate-500">
              <span className="hidden sm:inline">{agrupar ? 'Clientes' : 'Sitios'} por hoja:</span>
              <span className="sm:hidden">Mostrar:</span>
              {C2_CLIENTES_POR_HOJA.map((n) => (
                <Button key={n} size="sm" variant={n === limit ? 'primary' : 'ghost'} onClick={() => cambiar(setLimit)(n)} aria-pressed={n === limit}>
                  {n}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Card>
      {datos && (
        <p className="mt-2 text-xs text-slate-400">
          Actualizado {formatHora(datos.generadoEn)} · se actualiza solo cada 15 segundos
        </p>
      )}
      {accion?.tipo === 'nota' && <NotaModal sitio={{ id: accion.sitio.id, nombre: accion.sitio.nombre, cliente: accion.cliente }} onClose={() => setAccion(null)} />}
      {accion?.tipo === 'avisar' && (
        <AvisarModal
          sitio={{ id: accion.sitio.id, nombre: accion.sitio.nombre, cliente: accion.cliente }}
          supervisor={accion.sitio.supervisor?.nombre ?? null}
          onClose={() => setAccion(null)}
        />
      )}
      {accion?.tipo === 'reporte' && <ReporteC2Modal sitio={{ id: accion.sitio.id, nombre: accion.sitio.nombre, cliente: accion.cliente }} onClose={() => setAccion(null)} />}
    </>
  );
}

/** Sala de emergencias del C2 (A-61, A-97): los SOS arriba y la lista de sitios con quién está en cada uno. */
export function C2Page() {
  const [buscar] = useSearchParams();
  const [vista, setVista] = useState<'vivo' | 'bitacora'>(() => (buscar.get('vista') === 'bitacora' ? 'bitacora' : 'vivo'));
  // La ayuda se abre sola la primera vez que se entra.
  const [ayuda, setAyuda] = useState(() => !ayudaYaVista());
  const cerrarAyuda = () => {
    marcarAyudaVista();
    setAyuda(false);
  };
  return (
    <>
      <PageHeader
        title="C2 · Sala de emergencias"
        subtitle="Los SOS aparecen arriba"
        actions={
          <div className="inline-flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Vista">
            {(
              [
                ['vivo', 'En vivo'],
                ['bitacora', 'Bitácora'],
              ] as const
            ).map(([clave, etiqueta]) => (
              <button
                key={clave}
                type="button"
                role="tab"
                aria-selected={vista === clave}
                onClick={() => setVista(clave)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm font-medium',
                  vista === clave ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900',
                )}
              >
                {etiqueta}
              </button>
            ))}
          </div>
        }
      />
      {vista === 'vivo' ? <EnVivo onAyuda={() => setAyuda(true)} /> : <BitacoraC2 />}
      <AyudaC2 open={ayuda} onClose={cerrarAyuda} />
    </>
  );
}
