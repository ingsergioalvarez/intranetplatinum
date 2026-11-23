import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPinned, Pencil, Plus, TriangleAlert } from 'lucide-react';
import { FORMA_ZONA_LABEL, textoRadio, type Zona } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Button, Card, Checkbox, EmptyState, Spinner, cn } from '../../components/ui';
import { ListaClientesSitios } from './ListaClientesSitios';
import { MapaZonas } from './MapaZonas';
import { ZonaModal } from './ZonaModal';
import { colorZona } from './colores';
import { zonasService } from './zonas.service';

/**
 * Zonas (A-117, A-117b): dónde pueden checar supervisores y administradores. A la izquierda la lista y a la derecha el mapa
 * con las zonas y los sitios que tienen coordenadas; en celular, el mapa arriba y la lista abajo. Debajo, los clientes y
 * sus sitios (con su zona y sus coordenadas) para saber qué abarca cada zona. Solo el administrador.
 */
export function ZonasPage() {
  const [bajas, setBajas] = useState(false);
  const [mostrarZonas, setMostrarZonas] = useState(true);
  const [mostrarSitios, setMostrarSitios] = useState(true);
  const [seleccionada, setSeleccionada] = useState<number | null>(null);
  const [editando, setEditando] = useState<Zona | 'nueva' | null>(null);
  const [sitioElegido, setSitioElegido] = useState<number | null>(null);
  const [enfoque, setEnfoque] = useState<{ id: number; n: number } | null>(null);
  const [zonaFiltro, setZonaFiltro] = useState('');
  // Siempre llegan también las de baja: el color se cuenta entre todas, así una zona nueva toma el siguiente de la lista.
  const zonas = useQuery({ queryKey: zonasService.keys.lista(true), queryFn: () => zonasService.list(true) });

  const data = zonas.data;
  const siguienteOrden = data ? Math.max(-1, ...data.zonas.map((z) => z.orden)) + 1 : 0;
  const visibles = data ? data.zonas.filter((z) => bajas || !z.deletedAt) : [];
  const activas = data ? data.zonas.filter((z) => !z.deletedAt) : [];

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
        <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <div className="order-2 space-y-3 lg:order-1">
            {visibles.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<MapPinned className="size-10" />}
                  title="Sin zonas"
                  description="Crea la primera: por ejemplo, la base (las oficinas de Platinum) o la Zona A."
                />
              </Card>
            ) : (
              <Card className="divide-y divide-slate-100">
                {visibles.map((z) => (
                  <div
                    key={z.id}
                    className={cn('flex items-start gap-3 px-4 py-3', z.id === seleccionada && 'bg-brand-50', z.deletedAt && 'opacity-60')}
                  >
                    <button type="button" onClick={() => {
                        setSeleccionada(z.id);
                        setZonaFiltro(String(z.id));
                      }}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left">
                      <span
                        className="mt-1 size-3 shrink-0 rounded-full"
                        style={{ background: z.deletedAt ? '#94a3b8' : colorZona(z.orden) }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-semibold text-slate-900">{z.nombre}</span>
                          {z.esBase && <Badge tone="brand">Base principal</Badge>}
                          {z.deletedAt && <Badge>De baja</Badge>}
                        </span>
                        <span className="block text-sm text-slate-600">
                          {z.radioM ? textoRadio(z.radioM) : FORMA_ZONA_LABEL[z.forma]}
                          {data.clientes && (
                            <>
                              {' '}
                              · {z.sitios} {z.sitios === 1 ? 'sitio' : 'sitios'} · {z.clientes} {z.clientes === 1 ? 'cliente' : 'clientes'}
                            </>
                          )}
                        </span>
                        {z.notas && <span className="block truncate text-xs text-slate-500">{z.notas}</span>}
                      </span>
                    </button>
                    <Button variant="ghost" size="sm" aria-label={`Editar ${z.nombre}`} icon={<Pencil className="size-4" />} onClick={() => setEditando(z)}>
                      <span className="hidden sm:inline">{z.deletedAt ? 'Ver' : 'Editar'}</span>
                    </Button>
                  </div>
                ))}
              </Card>
            )}
            <Checkbox label="Ver también las zonas de baja" checked={bajas} onChange={(e) => setBajas(e.target.checked)} />
          </div>

          <div className="order-1 space-y-2 lg:order-2">
            <MapaZonas
              className="h-[55vh] min-h-80 w-full overflow-hidden rounded-xl border border-slate-200 lg:h-[calc(100vh-15rem)]"
              zonas={visibles}
              sitios={data.sitios}
              mostrarZonas={mostrarZonas}
              mostrarSitios={mostrarSitios}
              seleccionada={seleccionada}
              onSeleccionar={(id) => {
                setSeleccionada(id);
                setZonaFiltro(String(id));
              }}
              sitioElegido={sitioElegido}
              onSitio={setSitioElegido}
              enfoque={enfoque}
            />
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <Checkbox label="Zonas" checked={mostrarZonas} onChange={(e) => setMostrarZonas(e.target.checked)} />
              <Checkbox label={`Sitios (${data.sitios.length})`} checked={mostrarSitios} onChange={(e) => setMostrarSitios(e.target.checked)} />
            </div>
            {data.sinCoordenadas > 0 && (
              <p className="flex items-center gap-1.5 text-sm text-amber-800">
                <TriangleAlert className="size-4 shrink-0" aria-hidden />
                {data.sinCoordenadas} {data.sinCoordenadas === 1 ? 'sitio no tiene' : 'sitios no tienen'} coordenadas y no {data.sinCoordenadas === 1 ? 'sale' : 'salen'} en el mapa.
              </p>
            )}
          </div>
        </div>

        {data.clientes && (
          <ListaClientesSitios
            zonas={activas}
            sitios={data.sitios}
            sinCoordenadas={data.sitiosSinCoordenadas}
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
            }}
          />
        )}
        </div>
      )}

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
