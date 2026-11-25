import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Copy, Download, ExternalLink, LocateFixed, Search } from 'lucide-react';
import type { SitioDeZona, Zona } from '@platinum/shared';
import { Button, Checkbox, EmptyState, Input, Select, cn, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { COLOR_SIN_ZONA, colorZona } from './colores';
import type { ConZonas } from './sitiosConZona';
import { zonasService } from './zonas.service';

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const coords = (s: SitioDeZona) => (s.lat !== null && s.lng !== null ? `${s.lat.toFixed(6)}, ${s.lng.toFixed(6)}` : null);

/** Lo que dice la fila de un cliente debajo de su nombre: cuántos sitios y en qué zonas caen. */
function resumenDe(sitios: ConZonas[]): string {
  const zonas = [...new Set(sitios.flatMap((s) => s.zonas.map((z) => z.nombre)))];
  const partes = [`${sitios.length} ${sitios.length === 1 ? 'sitio' : 'sitios'}`];
  if (zonas.length > 0) partes.push(zonas.join(', '));
  if (sitios.some((s) => s.lat !== null && s.zonas.length === 0)) partes.push('fuera de las zonas');
  if (sitios.some((s) => s.lat === null)) partes.push('sin coordenadas');
  return partes.join(' · ');
}

/**
 * Clientes y sitios de las zonas (A-117b, A-117c): cada cliente se abre para ver sus sitios con sus coordenadas, la zona
 * donde caen y su supervisor. Filtros por zona, cliente y texto, y los que caen fuera de las zonas o no tienen coordenadas.
 * Tocar un sitio lo resalta; "Ver" lo centra en el mapa. Solo lectura: la zona de un sitio sale de dónde está, no se asigna.
 * Va dentro del panel de la pantalla Zonas, que ya trae su propio recuadro y su scroll.
 */
export function ListaClientesSitios({
  zonas,
  todos,
  zonaFiltro,
  onZonaFiltro,
  elegido,
  onElegir,
  onVerEnMapa,
}: {
  /** Zonas activas. */
  zonas: Zona[];
  todos: ConZonas[];
  zonaFiltro: string;
  onZonaFiltro: (id: string) => void;
  elegido: number | null;
  /** `null` = quitar la selección. */
  onElegir: (id: number | null) => void;
  onVerEnMapa: (id: number) => void;
}) {
  const [texto, setTexto] = useState('');
  const [clienteFiltro, setClienteFiltro] = useState('');
  const [soloFuera, setSoloFuera] = useState(false);
  const [soloSin, setSoloSin] = useState(false);
  const [abiertos, setAbiertos] = useState<Set<number>>(new Set());
  const [bajando, setBajando] = useState(false);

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
  // Al elegir un sitio (por ejemplo, al tocar su punto en el mapa) se abre su cliente y el sitio queda a la vista. Abrir es
  // solo eso: el cliente se puede volver a cerrar en cualquier momento.
  useEffect(() => {
    if (elegido === null || clienteDelElegido === undefined) return;
    setAbiertos((a) => (a.has(clienteDelElegido) ? a : new Set(a).add(clienteDelElegido)));
    document.getElementById(`sitio-${elegido}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [elegido, clienteDelElegido]);

  // Al poner un filtro o una búsqueda se abren los clientes que salen; después se pueden cerrar.
  const visibles = useRef<number[]>([]);
  visibles.current = clientes.map((c) => c.id);
  const claveFiltro = `${q}|${clienteFiltro}|${zonaFiltro}|${soloFuera}|${soloSin}`;
  useEffect(() => {
    if (claveFiltro === '|||false|false') return;
    setAbiertos((a) => new Set([...a, ...visibles.current]));
  }, [claveFiltro]);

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

  // El Excel baja lo mismo que se ve: con los filtros puestos (los sitios dados de baja van en otra hoja).
  const descargarExcel = async () => {
    setBajando(true);
    try {
      await zonasService.descargarExcel({ zonaId: zonaFiltro, clienteId: clienteFiltro, q: texto, fuera: soloFuera, sinCoordenadas: soloSin });
    } catch (e) {
      toast.error(mensajeDeError(e));
    } finally {
      setBajando(false);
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
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Select
          aria-label="Zona"
          value={zonaFiltro}
          onChange={(e) => onZonaFiltro(e.target.value)}
          placeholder="Todas las zonas"
          options={zonas.map((z) => ({ value: String(z.id), label: z.nombre }))}
        />
        <Select aria-label="Cliente" value={clienteFiltro} onChange={(e) => setClienteFiltro(e.target.value)} placeholder="Todos los clientes" options={opcionesCliente} />
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input type="search" aria-label="Buscar cliente, sitio o supervisor" placeholder="Buscar cliente, sitio o supervisor" value={texto} onChange={(e) => setTexto(e.target.value)} className="pl-9" />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Checkbox label="Fuera de las zonas" checked={soloFuera} onChange={(e) => setSoloFuera(e.target.checked)} />
        <Checkbox label="Sin coordenadas" checked={soloSin} onChange={(e) => setSoloSin(e.target.checked)} />
        {hayFiltro && (
          <Button variant="ghost" size="sm" onClick={limpiar} className="ml-auto">
            Quitar filtros
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {filtrados.length} {filtrados.length === 1 ? 'sitio' : 'sitios'} · {clientes.length} {clientes.length === 1 ? 'cliente' : 'clientes'}
        </p>
        <Button variant="secondary" size="sm" icon={<Download className="size-3.5" />} loading={bajando} onClick={() => void descargarExcel()}>
          Descargar Excel
        </Button>
      </div>

      {clientes.length === 0 ? (
        <EmptyState title="Sin resultados" description={hayFiltro ? 'Ningún sitio cumple los filtros.' : 'Todavía no hay sitios.'} />
      ) : (
        <ul className="divide-y divide-slate-100 border-y border-slate-100">
          {clientes.map((c) => {
            const abierto = abiertos.has(c.id);
            return (
              <li key={c.id}>
                <button type="button" aria-expanded={abierto} onClick={() => alternar(c.id)} className="flex w-full items-start gap-2 py-2.5 text-left">
                  <ChevronDown className={cn('mt-1 size-4 shrink-0 text-slate-400 transition-transform', !abierto && '-rotate-90')} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900">{c.nombre}</span>
                    {c.razonSocial && c.razonSocial !== c.nombre && <span className="block truncate text-xs text-slate-500">{c.razonSocial}</span>}
                    <span className="mt-0.5 block text-xs text-slate-600">{resumenDe(c.sitios)}</span>
                  </span>
                </button>
                {abierto && (
                  <ul className="mb-2 ml-6 space-y-2">
                    {c.sitios.map((s) => (
                      <li
                        key={s.id}
                        id={`sitio-${s.id}`}
                        className={cn('space-y-1.5 rounded-lg border px-3 py-2', s.id === elegido ? 'border-brand-300 bg-brand-50' : 'border-slate-200 bg-white')}
                      >
                        <button type="button" onClick={() => onElegir(s.id === elegido ? null : s.id)} aria-pressed={s.id === elegido} className="block w-full min-w-0 text-left">
                          <span className="block truncate text-sm font-medium text-slate-900">{s.nombre}</span>
                          <span className="block truncate text-xs text-slate-500">{s.supervisor ? `Supervisor: ${s.supervisor.nombre}` : 'Sin supervisor'}</span>
                        </button>
                        <p className={cn('text-xs tabular-nums', coords(s) ? 'text-slate-700' : 'text-amber-700')}>{coords(s) ?? 'Sin coordenadas'}</p>
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                          {s.lat === null ? null : s.zonas.length === 0 ? (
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
                        </p>
                        {coords(s) && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <Button variant="secondary" size="sm" aria-label={`Copiar coordenadas de ${s.nombre}`} icon={<Copy className="size-3.5" />} onClick={() => void copiar(s)}>
                              Copiar
                            </Button>
                            <a
                              href={`https://www.google.com/maps?q=${s.lat},${s.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Abrir ${s.nombre} en Google Maps`}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <ExternalLink className="size-3.5" aria-hidden />
                              Maps
                            </a>
                            <Button variant="secondary" size="sm" aria-label={`Ver ${s.nombre} en el mapa`} icon={<LocateFixed className="size-3.5" />} onClick={() => onVerEnMapa(s.id)}>
                              Ver
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
