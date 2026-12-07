import { useEffect, useMemo, useRef } from 'react';
import { L, crearMapa, interruptorSitios, pintarSitios } from '../zonas/leafletBase';
import { useMostrarSitios, useSitiosMapa } from '../zonas/sitiosMapa';

const COLOR_VISITADO = '#16a34a';
const COLOR_PENDIENTE = '#1d4ed8';
const COLOR_POR_REVISAR = '#d97706';
const COLOR_NO_VISITADO = '#dc2626';
const COLOR_EXTRA = '#7c3aed';

export interface PuntoMapa {
  id: number;
  lat: number | null;
  lng: number | null;
  /** Lo que dice al pasar el dedo o el cursor encima. */
  titulo: string;
  /** Ya se visitó con evidencia (verde); si no, azul. Atajo de `estado`. */
  visitado?: boolean;
  /** Verde = visitado, ámbar = llegada sin verificar que espera al jefe, azul = pendiente, rojo = no se visitó al cerrar el día, morado = visita extra. */
  estado?: 'visitado' | 'por_revisar' | 'pendiente' | 'no_visitado' | 'extra';
}

/** Dónde marcó realmente la persona: un punto con el círculo de la precisión del GPS y, si se quiere, una línea al sitio. */
export interface MarcaMapa {
  lat: number;
  lng: number;
  precisionM: number | null;
  titulo: string;
  /** El sitio al que decía llegar (se une con una línea punteada). */
  hacia?: { lat: number; lng: number };
}

const colorDe = (p: PuntoMapa) => {
  const estado = p.estado ?? (p.visitado ? 'visitado' : 'pendiente');
  if (estado === 'no_visitado') return COLOR_NO_VISITADO;
  if (estado === 'extra') return COLOR_EXTRA;
  return estado === 'visitado' ? COLOR_VISITADO : estado === 'por_revisar' ? COLOR_POR_REVISAR : COLOR_PENDIENTE;
};

/**
 * Mapa de la ruta (A-131): cada sitio es un punto (azul si falta, verde si ya se visitó con evidencia, ámbar si la llegada espera
 * la decisión del jefe). Los sitios sin coordenadas no salen. `marcas` dibuja dónde marcó realmente la persona (A-160). Se
 * reencuadra cada vez que cambian los puntos. Además, de fondo y discretos, salen los demás sitios reales (los de la persona que mira:
 * todos para RH y administrador, los suyos para el supervisor), con el interruptor «Mostrar sitios» (A-217).
 */
export function MapaRuta({ puntos, marcas = [], className, conSitios = true }: { puntos: PuntoMapa[]; marcas?: MarcaMapa[]; className?: string; conSitios?: boolean }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);
  const capaSitios = useRef<L.LayerGroup | null>(null);
  const redibujarSitios = useRef<() => void>(() => undefined);
  const [ver, cambiarVer] = useMostrarSitios();
  const verAhora = useRef(ver);
  verAhora.current = ver;
  const sitiosMapa = useSitiosMapa(conSitios);
  const sitios = useMemo(() => sitiosMapa.data ?? [], [sitiosMapa.data]);
  // Los sitios que ya salen como puntos de la ruta no se repiten de fondo.
  const propios = useMemo(() => new Set(puntos.filter((p) => p.id > 0).map((p) => p.id)), [puntos]);
  const hayPropio = puntos.some((p) => p.lat !== null && p.lng !== null) || marcas.length > 0;

  useEffect(() => {
    if (!contenedor.current) return;
    const m = crearMapa(contenedor.current);
    mapa.current = m;
    // Los sitios de fondo van debajo de los puntos de la ruta.
    capaSitios.current = L.layerGroup().addTo(m);
    capa.current = L.layerGroup().addTo(m);
    // Muy acercado se dibuja también el radio de cada sitio.
    m.on('zoomend', () => redibujarSitios.current());
    return () => {
      m.remove();
      mapa.current = null;
      capa.current = null;
      capaSitios.current = null;
    };
  }, []);

  // Los sitios de fondo y su interruptor.
  useEffect(() => {
    const m = mapa.current;
    const g = capaSitios.current;
    if (!m || !g) return;
    redibujarSitios.current = () => (ver && sitios.length > 0 ? pintarSitios(m, g, sitios, propios) : g.clearLayers());
    redibujarSitios.current();
  }, [sitios, propios, ver]);

  useEffect(() => {
    const m = mapa.current;
    if (!m || !conSitios || sitios.length === 0) return;
    const control = interruptorSitios(verAhora.current, sitios.length, cambiarVer);
    control.addTo(m);
    return () => {
      control.remove();
    };
  }, [conSitios, sitios.length, cambiarVer]);

  // Si la ruta no tiene nada que mostrar, el mapa se acerca a los sitios en vez de quedarse en todo el país.
  useEffect(() => {
    const m = mapa.current;
    if (!m || hayPropio || !ver || sitios.length === 0) return;
    m.fitBounds(L.latLngBounds(sitios.map((s) => [s.lat, s.lng] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 14 });
  }, [sitios, hayPropio, ver]);

  useEffect(() => {
    const m = mapa.current;
    const g = capa.current;
    if (!m || !g) return;
    g.clearLayers();
    const limites = L.latLngBounds([]);
    for (const p of puntos) {
      if (p.lat === null || p.lng === null) continue;
      L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 2, fillColor: colorDe(p), fillOpacity: 1, bubblingMouseEvents: false })
        .bindTooltip(p.titulo)
        .addTo(g);
      limites.extend([p.lat, p.lng]);
    }
    for (const x of marcas) {
      if (x.hacia) L.polyline([[x.lat, x.lng], [x.hacia.lat, x.hacia.lng]], { color: COLOR_POR_REVISAR, weight: 2, dashArray: '4 6', opacity: 0.8 }).addTo(g);
      if (x.precisionM) L.circle([x.lat, x.lng], { radius: Math.max(5, x.precisionM), color: COLOR_POR_REVISAR, weight: 1, fillColor: COLOR_POR_REVISAR, fillOpacity: 0.12 }).addTo(g);
      L.circleMarker([x.lat, x.lng], { radius: 6, color: COLOR_POR_REVISAR, weight: 3, fillColor: '#fff', fillOpacity: 1, bubblingMouseEvents: false }).bindTooltip(x.titulo).addTo(g);
      limites.extend([x.lat, x.lng]);
    }
    if (limites.isValid()) m.fitBounds(limites, { padding: [40, 40], maxZoom: 16 });
  }, [puntos, marcas]);

  return <div ref={contenedor} className={className} role="application" aria-label="Mapa de los sitios de la ruta" />;
}
