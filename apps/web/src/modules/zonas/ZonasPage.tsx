import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { MapPinned, Pencil, Plus, TriangleAlert } from 'lucide-react';
import { FORMA_ZONA_LABEL, textoRadio, type Zona } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Button, Card, Checkbox, EmptyState, Spinner, cn } from '../../components/ui';
import { ErrorDelMapa } from './ErrorDelMapa';
import { ListaClientesSitios } from './ListaClientesSitios';
import { MapaZonas } from './MapaZonas';
import { SupervisoresZonaModal } from './SupervisoresZonaModal';
import { ZonaModal } from './ZonaModal';
import { colorZona } from './colores';
import { conZonas } from './sitiosConZona';
import { zonasService } from './zonas.service';

type Pestana = 'zonas' | 'clientes';

/**
 * Zonas (A-117, A-117b, A-117c): dónde pueden checar supervisores y administradores. Panel con pestañas a la izquierda
 * ("Zonas" y "Clientes", con su propio scroll) y el mapa a la derecha, a la misma altura; las casillas del mapa flotan
 * sobre él. En celular, el mapa arriba y el panel debajo. Solo el administrador.
 */
export function ZonasPage() {
  const [pestana, setPestana] = useState<Pestana>('zonas');
  const [bajas, setBajas] = useState(false);
  const [mostrarZonas, setMostrarZonas] = useState(true);
  const [mostrarSitios, setMostrarSitios] = useState(true);
  const [seleccionada, setSeleccionada] = useState<number | null>(null);
  const [editando, setEditando] = useState<Zona | 'nueva' | null>(null);
  const [supervisoresDe, setSupervisoresDe] = useState<Zona | null>(null);
  // "?nueva=1" abre directo el alta de zona (el enlace de Usuarios cuando todavía no hay zonas).
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get('nueva')) {
      setEditando('nueva');
      setParams({}, { replace: true });
    }
  }, [params, setParams]);
  const [sitioElegido, setSitioElegido] = useState<number | null>(null);
  const [enfoque, setEnfoque] = useState<{ id: number; n: number } | null>(null);
  const [zonaFiltro, setZonaFiltro] = useState('');
  const zonaMapa = useRef<HTMLDivElement>(null);
  // Siempre llegan también las de baja: el color se cuenta entre todas, así una zona nueva toma el siguiente de la lista.
  const zonas = useQuery({ queryKey: zonasService.keys.lista(true), queryFn: () => zonasService.list(true) });

  const data = zonas.data;
  const siguienteOrden = data ? Math.max(-1, ...data.zonas.map((z) => z.orden)) + 1 : 0;
  const visibles = data ? data.zonas.filter((z) => bajas || !z.deletedAt) : [];
  const activas = useMemo(() => (data ? data.zonas.filter((z) => !z.deletedAt) : []), [data]);
  const todos = useMemo(() => (data ? conZonas(activas, data.sitios, data.sitiosSinCoordenadas) : []), [data, activas]);
  const nClientes = new Set(todos.map((s) => s.cliente.id)).size;

  const elegirZona = (id: number) => {
    setSeleccionada(id);
    setZonaFiltro(String(id));
  };
  // Tocar la zona que ya está elegida la quita (y quita su filtro).
  const alternarZona = (id: number) => {
    if (seleccionada === id) {
      setSeleccionada(null);
      setZonaFiltro('');
    } else elegirZona(id);
  };

  const pestanas: { clave: Pestana; texto: string }[] = [
    { clave: 'zonas', texto: `Zonas (${activas.length})` },
    ...(data?.clientes ? [{ clave: 'clientes' as const, texto: `Clientes (${nClientes})` }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Zonas"
        subtitle="Dónde pueden checar supervisores y administradores"
        actions={
          <Button aria-label="Nueva zona" icon={<Plus className="size-4" />} onClick={() => setEditando('nueva')}>
            <span className="hidden sm:inline">Nueva zona</span>
          </Button>
        }
      />

      {zonas.isPending ? (
        <div className="flex justify-center py-12 text-brand-600">
          <Spinner className="size-7" />
        </div>
      ) : zonas.isError || !data ? (
        <EmptyState title="No se pudieron cargar las zonas" description="Revisa tu conexión." />
      ) : (
        <>
        {data.supervisoresSinZona.length > 0 && (
          <div role="alert" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200 ring-inset">
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">
              {data.supervisoresSinZona.length === 1 ? '1 supervisor sin zona activa' : `${data.supervisoresSinZona.length} supervisores sin zona activa`}:{' '}
              {data.supervisoresSinZona.map((s) => s.nombre).join(', ')}. Sus checadas saldrán como "fuera de zona" hasta que les asignes una.
            </span>
            <Link to="/usuarios" className="font-semibold underline">
              Ver en Usuarios
            </Link>
          </div>
        )}
        <div className={cn('grid grid-cols-1 gap-4 lg:min-h-[34rem] lg:grid-cols-[24rem_minmax(0,1fr)]', data.supervisoresSinZona.length > 0 ? 'lg:h-[calc(100vh-15rem)]' : 'lg:h-[calc(100vh-11rem)]')}>
          <Card className="order-2 flex min-h-0 flex-col overflow-hidden lg:order-1">
            <div role="tablist" className="grid shrink-0 border-b border-slate-100 text-sm font-medium" style={{ gridTemplateColumns: `repeat(${pestanas.length}, minmax(0, 1fr))` }}>
              {pestanas.map((p) => (
                <button
                  key={p.clave}
                  type="button"
                  role="tab"
                  aria-selected={pestana === p.clave}
                  onClick={() => setPestana(p.clave)}
                  className={cn(
                    'border-b-2 px-3 py-3',
                    pestana === p.clave ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-500 hover:text-slate-800',
                  )}
                >
                  {p.texto}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {pestana === 'zonas' || !data.clientes ? (
                <>
                  {visibles.length === 0 ? (
                    <EmptyState
                      icon={<MapPinned className="size-10" />}
                      title="Sin zonas"
                      description="Crea la primera: por ejemplo, la base (las oficinas de Platinum) o la Zona A."
                    />
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {visibles.map((z) => (
                        <li key={z.id} className={cn('-mx-3 flex items-start gap-2 px-3 py-3', z.id === seleccionada && 'bg-brand-50', z.deletedAt && 'opacity-60')}>
                          <button type="button" onClick={() => alternarZona(z.id)} aria-pressed={z.id === seleccionada} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                            <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: z.deletedAt ? '#94a3b8' : colorZona(z.orden) }} aria-hidden />
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate font-semibold text-slate-900">{z.nombre}</span>
                                {z.esBase && <Badge tone="brand">Base principal</Badge>}
                                {z.deletedAt && <Badge>De baja</Badge>}
                              </span>
                              <span className="block text-sm text-slate-600">{z.radioM ? textoRadio(z.radioM) : FORMA_ZONA_LABEL[z.forma]}</span>
                              {data.clientes && (
                                <span className="block text-sm text-slate-600">
                                  {z.sitios} {z.sitios === 1 ? 'sitio' : 'sitios'} · {z.clientes} {z.clientes === 1 ? 'cliente' : 'clientes'}
                                </span>
                              )}
                              {!z.deletedAt && (
                                <span className="block text-sm text-slate-600">
                                  {z.supervisores} {z.supervisores === 1 ? 'supervisor' : 'supervisores'}
                                </span>
                              )}
                              {z.notas && <span className="block truncate text-xs text-slate-500">{z.notas}</span>}
                            </span>
                          </button>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <Button variant="ghost" size="sm" aria-label={`${z.deletedAt ? 'Ver' : 'Editar'} ${z.nombre}`} icon={<Pencil className="size-4" />} onClick={() => setEditando(z)}>
                              {z.deletedAt ? 'Ver' : 'Editar'}
                            </Button>
                            {!z.deletedAt && (
                              <button type="button" onClick={() => setSupervisoresDe(z)} className="text-xs font-medium text-brand-700 hover:underline">
                                Supervisores
                              </button>
                            )}
                            {data.clientes && !z.deletedAt && z.sitios > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  elegirZona(z.id);
                                  setPestana('clientes');
                                }}
                                className="text-xs font-medium text-brand-700 hover:underline"
                              >
                                Ver clientes
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3">
                    <Checkbox label="Ver también las zonas de baja" checked={bajas} onChange={(e) => setBajas(e.target.checked)} />
                  </div>
                </>
              ) : (
                <ListaClientesSitios
                  zonas={activas}
                  todos={todos}
                  zonaFiltro={zonaFiltro}
                  onZonaFiltro={(id) => {
                    setZonaFiltro(id);
                    setSeleccionada(id ? Number(id) : null);
                  }}
                  elegido={sitioElegido}
                  onElegir={setSitioElegido}
                  onVerEnMapa={(id) => {
                    setSitioElegido(id);
                    setEnfoque((e) => ({ id, n: (e?.n ?? 0) + 1 }));
                    // En celular el mapa queda arriba: se sube a verlo.
                    zonaMapa.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                  }}
                />
              )}
            </div>
          </Card>

          <div ref={zonaMapa} className="relative order-1 h-[40vh] min-h-72 scroll-mt-20 lg:order-2 lg:h-full">
            <ErrorDelMapa className="h-full w-full">
            <MapaZonas
              className="h-full w-full overflow-hidden rounded-xl border border-slate-200"
              zonas={visibles}
              sitios={data.sitios}
              mostrarZonas={mostrarZonas}
              mostrarSitios={mostrarSitios}
              seleccionada={seleccionada}
              onSeleccionar={(id) => {
                alternarZona(id);
                setPestana('zonas');
              }}
              sitioElegido={sitioElegido}
              onSitio={(id) => {
                setSitioElegido(id);
                if (id !== null) setPestana('clientes');
              }}
              enfoque={enfoque}
            />
            </ErrorDelMapa>
            {/* Sobre el mapa (esquina de abajo a la izquierda): qué capas ver y cuántos sitios faltan de coordenadas. */}
            <div className="absolute bottom-6 left-3 z-10 space-y-1 rounded-lg bg-white/95 px-3 py-2 text-sm shadow-md ring-1 ring-slate-200">
              <div className="flex items-center gap-4">
                <label className="flex cursor-pointer items-center gap-1.5 text-slate-700">
                  <input type="checkbox" className="size-4 accent-brand-700" checked={mostrarZonas} onChange={(e) => setMostrarZonas(e.target.checked)} />
                  Zonas
                </label>
                {data.clientes && (
                  <label className="flex cursor-pointer items-center gap-1.5 text-slate-700">
                    <input type="checkbox" className="size-4 accent-brand-700" checked={mostrarSitios} onChange={(e) => setMostrarSitios(e.target.checked)} />
                    Sitios ({data.sitios.length})
                  </label>
                )}
              </div>
              {data.sinCoordenadas > 0 && (
                <p className="flex items-center gap-1.5 text-xs text-amber-800">
                  <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                  {data.sinCoordenadas} {data.sinCoordenadas === 1 ? 'sitio sin coordenadas' : 'sitios sin coordenadas'}
                </p>
              )}
            </div>
          </div>
        </div>
        </>
      )}

      {supervisoresDe && <SupervisoresZonaModal zona={supervisoresDe} onClose={() => setSupervisoresDe(null)} />}

      {editando && data && (
        <ZonaModal
          zona={editando === 'nueva' ? null : editando}
          contexto={{ zonas: data.zonas, sitios: data.sitios }}
          siguienteOrden={siguienteOrden}
          onClose={() => setEditando(null)}
        />
      )}
    </>
  );
}
