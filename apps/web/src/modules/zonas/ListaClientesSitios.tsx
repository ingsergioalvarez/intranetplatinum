import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Copy, ExternalLink, LocateFixed, Search } from 'lucide-react';
import { puntoEnZona, type SitioDeZona, type SitioEnMapa, type Zona } from '@platinum/shared';
import { Button, Card, Checkbox, EmptyState, Input, Select, cn, toast } from '../../components/ui';
import { COLOR_SIN_ZONA, colorZona } from './colores';

type ConZonas = SitioDeZona & { zonas: Zona[] };

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const coords = (s: SitioDeZona) => (s.lat !== null && s.lng !== null ? `${s.lat.toFixed(6)}, ${s.lng.toFixed(6)}` : null);

/** Lo que dice la fila de un cliente a la derecha: cuántos sitios y en qué zonas caen. */
function resumenDe(sitios: ConZonas[]): string {
  const zonas = [...new Set(sitios.flatMap((s) => s.zonas.map((z) => z.nombre)))];
  const partes = [`${sitios.length} ${sitios.length === 1 ? 'sitio' : 'sitios'}`];
  if (zonas.length > 0) partes.push(zonas.join(', '));
  if (sitios.some((s) => s.lat !== null && s.zonas.length === 0)) partes.push('fuera de las zonas');
  if (sitios.some((s) => s.lat === null)) partes.push('sin coordenadas');
  return partes.join(' · ');
}

/**
 * Clientes y sitios de las zonas (A-117b): cada cliente se abre para ver sus sitios con sus coordenadas, la zona donde caen
 * y su supervisor. Filtros por zona, cliente y texto, y los que caen fuera de las zonas o no tienen coordenadas. Tocar un
 * sitio lo resalta; "Ver en el mapa" lo centra. Solo lectura: la zona de un sitio sale de dónde está, no se asigna.
 */
export function ListaClientesSitios({
  zonas,
  sitios,
  sinCoordenadas,
  zonaFiltro,
  onZonaFiltro,
  elegido,
  onElegir,
  onVerEnMapa,
}: {
  /** Zonas activas. */
  zonas: Zona[];
  sitios: SitioEnMapa[];
  sinCoordenadas: SitioDeZona[];
  zonaFiltro: string;
  onZonaFiltro: (id: string) => void;
  elegido: number | null;
  onElegir: (id: number) => void;
  onVerEnMapa: (id: number) => void;
}) {
  const [texto, setTexto] = useState('');
  const [clienteFiltro, setClienteFiltro] = useState('');
  const [soloFuera, setSoloFuera] = useState(false);
  const [soloSin, setSoloSin] = useState(false);
  const [abiertos, setAbiertos] = useState<Set<number>>(new Set());

  const todos: ConZonas[] = useMemo(
    () => [...sitios, ...sinCoordenadas].map((s) => ({ ...s, zonas: s.lat !== null && s.lng !== null ? zonas.filter((z) => puntoEnZona(z, { lat: s.lat!, lng: s.lng! })) : [] })),
    [zonas, sitios, sinCoordenadas],
  );

  const q = sinAcentos(texto.trim());
  const hayFiltro = !!(q || clienteFiltro || zonaFiltro || soloFuera || soloSin);
  const filtrados = todos.filter(
    (s) =>
      (!clienteFiltro || String(s.cliente.id) === clienteFiltro) &&
      (!zonaFiltro || s.zonas.some((z) => String(z.id) === zonaFiltro)) &&
      (!soloFuera || (s.lat !== null && s.zonas.length === 0)) &&
      (!soloSin || s.lat === null) &&
      (!q || sinAcentos(`${s.cliente.nombre} ${s.cliente.razonSocial} ${s.nombre} ${s.supervisor?.nombre ?? ''}`).includes(q)),
  );

  const clientes = useMemo(() => {
    const mapa = new Map<number, { id: number; nombre: string; razonSocial: string; sitios: ConZonas[] }>();
    for (const s of filtrados) {
      const c = mapa.get(s.cliente.id) ?? { ...s.cliente, sitios: [] };
      c.sitios.push(s);
      mapa.set(s.cliente.id, c);
    }
    return [...mapa.values()]
      .map((c) => ({ ...c, sitios: c.sitios.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [filtrados]);

  const opcionesCliente = useMemo(() => {
    const m = new Map(todos.map((s) => [s.cliente.id, s.cliente.nombre]));
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([id, nombre]) => ({ value: String(id), label: nombre }));
  }, [todos]);

  const clienteDelElegido = todos.find((s) => s.id === elegido)?.cliente.id;
  // Al tocar un pin, la lista abre a ese cliente y lo deja a la vista.
  useEffect(() => {
    if (elegido === null) return;
    document.getElementById(`sitio-${elegido}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [elegido, clienteDelElegido]);

  const alternar = (id: number) =>
    setAbiertos((a) => {
      const n = new Set(a);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const copiar = async (s: SitioDeZona) => {
    const c = coords(s);
    if (!c) return;
    try {
      await navigator.clipboard.writeText(c);
      toast.success('Coordenadas copiadas');
    } catch {
      toast.error('No se pudieron copiar. Selecciónalas y cópialas a mano.');
    }
  };

  const limpiar = () => {
    setTexto('');
    setClienteFiltro('');
    setSoloFuera(false);
    setSoloSin(false);
    onZonaFiltro('');
  };

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Clientes y sitios</h2>
        <p className="text-sm text-slate-500">
          {filtrados.length} {filtrados.length === 1 ? 'sitio' : 'sitios'} · {clientes.length} {clientes.length === 1 ? 'cliente' : 'clientes'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          aria-label="Zona"
          value={zonaFiltro}
          onChange={(e) => onZonaFiltro(e.target.value)}
          placeholder="Todas las zonas"
          options={zonas.map((z) => ({ value: String(z.id), label: z.nombre }))}
        />
        <Select aria-label="Cliente" value={clienteFiltro} onChange={(e) => setClienteFiltro(e.target.value)} placeholder="Todos los clientes" options={opcionesCliente} />
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input type="search" aria-label="Buscar cliente o sitio" placeholder="Buscar cliente, sitio o supervisor" value={texto} onChange={(e) => setTexto(e.target.value)} className="pl-9" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <Checkbox label="Solo fuera de las zonas" checked={soloFuera} onChange={(e) => setSoloFuera(e.target.checked)} />
        <Checkbox label="Solo sin coordenadas" checked={soloSin} onChange={(e) => setSoloSin(e.target.checked)} />
        {hayFiltro && (
          <Button variant="ghost" size="sm" onClick={limpiar}>
            Quitar filtros
          </Button>
        )}
      </div>

      {clientes.length === 0 ? (
        <EmptyState title="Sin resultados" description={hayFiltro ? 'Ningún sitio cumple los filtros.' : 'Todavía no hay sitios.'} />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {clientes.map((c) => {
            const abierto = hayFiltro || abiertos.has(c.id) || clienteDelElegido === c.id;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  aria-expanded={abierto}
                  onClick={() => alternar(c.id)}
                  className="flex w-full items-start gap-2 px-3 py-2.5 text-left hover:bg-slate-50"
                >
                  <ChevronDown className={cn('mt-1 size-4 shrink-0 text-slate-500 transition-transform', !abierto && '-rotate-90')} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900">{c.nombre}</span>
                    {c.razonSocial && c.razonSocial !== c.nombre && <span className="block truncate text-xs text-slate-500">{c.razonSocial}</span>}
                  </span>
                  <span className="max-w-[55%] text-right text-xs text-slate-600">{resumenDe(c.sitios)}</span>
                </button>
                {abierto && (
                  <ul className="divide-y divide-slate-100 bg-slate-50/50 pl-4">
                    {c.sitios.map((s) => (
                      <li
                        key={s.id}
                        id={`sitio-${s.id}`}
                        className={cn('grid grid-cols-1 gap-x-4 gap-y-1 px-3 py-2.5 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-center', s.id === elegido && 'bg-brand-50')}
                      >
                        <button type="button" onClick={() => onElegir(s.id)} className="min-w-0 text-left">
                          <span className="block truncate font-medium text-slate-900">{s.nombre}</span>
                          <span className="block truncate text-xs text-slate-500">{s.supervisor ? `Supervisor: ${s.supervisor.nombre}` : 'Sin supervisor'}</span>
                        </button>
                        <span className={cn('text-sm tabular-nums', coords(s) ? 'text-slate-700' : 'text-amber-700')}>{coords(s) ?? 'Sin coordenadas'}</span>
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
                          {s.lat === null ? (
                            <span className="text-slate-400">—</span>
                          ) : s.zonas.length === 0 ? (
                            <span className="flex items-center gap-1.5">
                              <span className="size-2.5 rounded-full" style={{ background: COLOR_SIN_ZONA }} aria-hidden />
                              Fuera de las zonas
                            </span>
                          ) : (
                            s.zonas.map((z) => (
                              <span key={z.id} className="flex items-center gap-1.5">
                                <span className="size-2.5 rounded-full" style={{ background: colorZona(z.orden) }} aria-hidden />
                                {z.nombre}
                              </span>
                            ))
                          )}
                        </span>
                        <span className="flex flex-wrap items-center gap-1">
                          {coords(s) && (
                            <>
                              <Button variant="ghost" size="sm" aria-label={`Copiar coordenadas de ${s.nombre}`} icon={<Copy className="size-4" />} onClick={() => void copiar(s)}>
                                <span className="hidden xl:inline">Copiar</span>
                              </Button>
                              <a
                                href={`https://www.google.com/maps?q=${s.lat},${s.lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Abrir ${s.nombre} en Google Maps`}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <ExternalLink className="size-4" aria-hidden />
                                <span className="hidden xl:inline">Google Maps</span>
                              </a>
                              <Button variant="ghost" size="sm" aria-label={`Ver ${s.nombre} en el mapa`} icon={<LocateFixed className="size-4" />} onClick={() => onVerEnMapa(s.id)}>
                                <span className="hidden xl:inline">Ver en el mapa</span>
                              </Button>
                            </>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
