import { useEffect, useRef } from 'react';
import { L, crearMapa } from '../zonas/leafletBase';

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
 * reencuadra cada vez que cambian los puntos.
 */
export function MapaRuta({ puntos, marcas = [], className }: { puntos: PuntoMapa[]; marcas?: MarcaMapa[]; className?: string }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!contenedor.current) return;
    const m = crearMapa(contenedor.current);
    mapa.current = m;
    capa.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      mapa.current = null;
      capa.current = null;
    };
  }, []);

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
