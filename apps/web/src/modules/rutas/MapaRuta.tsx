import { useEffect, useRef } from 'react';
import type { SitioDelDiaDetalle } from '@platinum/shared';
import { L, crearMapa } from '../zonas/leafletBase';

const COLOR_VISITADO = '#16a34a';
const COLOR_PENDIENTE = '#1d4ed8';

/**
 * Mapa de la ruta de un día (A-131): cada sitio es un punto, azul si falta y verde si ya se visitó con evidencia (las
 * llegadas se marcan desde A-132). Los sitios sin coordenadas no salen.
 */
export function MapaRuta({ sitios, className }: { sitios: SitioDelDiaDetalle[]; className?: string }) {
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
    for (const s of sitios) {
      if (s.lat === null || s.lng === null) continue;
      L.circleMarker([s.lat, s.lng], {
        radius: 9,
        color: '#fff',
        weight: 2,
        fillColor: s.visitado ? COLOR_VISITADO : COLOR_PENDIENTE,
        fillOpacity: 1,
        bubblingMouseEvents: false,
      })
        .bindTooltip(`${s.nombre} · ${s.cliente}${s.visitado ? ' (visitado)' : ''}`)
        .addTo(g);
      limites.extend([s.lat, s.lng]);
    }
    if (limites.isValid()) m.fitBounds(limites, { padding: [40, 40], maxZoom: 14 });
  }, [sitios]);

  return <div ref={contenedor} className={className} role="application" aria-label="Mapa de los sitios del día" />;
}
