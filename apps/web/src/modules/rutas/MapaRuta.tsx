import { useEffect, useRef } from 'react';
import { L, crearMapa } from '../zonas/leafletBase';

const COLOR_VISITADO = '#16a34a';
const COLOR_PENDIENTE = '#1d4ed8';

export interface PuntoMapa {
  id: number;
  lat: number | null;
  lng: number | null;
  /** Lo que dice al pasar el dedo o el cursor encima. */
  titulo: string;
  /** Ya se visitó con evidencia (verde); si no, azul. Las llegadas se marcan desde A-132. */
  visitado?: boolean;
}

/**
 * Mapa de la ruta (A-131): cada sitio es un punto, azul si falta y verde si ya se visitó con evidencia. Los sitios sin
 * coordenadas no salen. Se reencuadra cada vez que cambian los puntos.
 */
export function MapaRuta({ puntos, className }: { puntos: PuntoMapa[]; className?: string }) {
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
      L.circleMarker([p.lat, p.lng], {
        radius: 9,
        color: '#fff',
        weight: 2,
        fillColor: p.visitado ? COLOR_VISITADO : COLOR_PENDIENTE,
        fillOpacity: 1,
        bubblingMouseEvents: false,
      })
        .bindTooltip(p.titulo)
        .addTo(g);
      limites.extend([p.lat, p.lng]);
    }
    if (limites.isValid()) m.fitBounds(limites, { padding: [40, 40], maxZoom: 14 });
  }, [puntos]);

  return <div ref={contenedor} className={className} role="application" aria-label="Mapa de los sitios de la ruta" />;
}
