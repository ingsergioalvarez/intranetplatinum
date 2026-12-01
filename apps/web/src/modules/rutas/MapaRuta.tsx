import { useEffect, useRef } from 'react';
import type { SitioDelDiaDetalle, SitioRuta } from '@platinum/shared';
import { L, crearMapa } from '../zonas/leafletBase';

const COLOR_DEL_DIA = '#1d4ed8';
const COLOR_OTRO = '#94a3b8';

/**
 * Mapa de la planeación de rutas (A-131): los sitios que le tocan ese día van en azul y los demás sitios con coordenadas, en
 * gris. Tocar un punto gris pide agregarlo a ese día; tocar uno azul no hace nada (se quita desde la lista).
 */
export function MapaRuta({
  delDia,
  otros,
  onAgregar,
  className,
}: {
  delDia: SitioDelDiaDetalle[];
  otros: SitioRuta[];
  onAgregar: (sitioId: number) => void;
  className?: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);
  const encuadrado = useRef(false);
  const alAgregar = useRef(onAgregar);
  alAgregar.current = onAgregar;

  useEffect(() => {
    if (!contenedor.current) return;
    const m = crearMapa(contenedor.current);
    mapa.current = m;
    capa.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      mapa.current = null;
      capa.current = null;
      encuadrado.current = false;
    };
  }, []);

  useEffect(() => {
    const m = mapa.current;
    const g = capa.current;
    if (!m || !g) return;
    g.clearLayers();
    const limites = L.latLngBounds([]);
    const delDiaIds = new Set(delDia.map((s) => s.sitioId));

    for (const s of otros) {
      if (s.lat === null || s.lng === null || delDiaIds.has(s.id)) continue;
      L.circleMarker([s.lat, s.lng], { radius: 6, color: '#fff', weight: 2, fillColor: COLOR_OTRO, fillOpacity: 0.9, bubblingMouseEvents: false })
        .bindTooltip(`${s.nombre} · ${s.cliente} (toca para agregarlo a este día)`)
        .on('click', () => alAgregar.current(s.id))
        .addTo(g);
    }
    for (const s of delDia) {
      if (s.lat === null || s.lng === null) continue;
      L.circleMarker([s.lat, s.lng], { radius: 9, color: '#fff', weight: 2, fillColor: COLOR_DEL_DIA, fillOpacity: 1, bubblingMouseEvents: false })
        .bindTooltip(`${s.nombre} · ${s.cliente}`)
        .addTo(g);
      limites.extend([s.lat, s.lng]);
    }

    // Solo la primera vez que hay con qué se encuadra: después la persona mueve el mapa como quiera.
    if (!encuadrado.current) {
      if (limites.isValid()) {
        m.fitBounds(limites, { padding: [40, 40], maxZoom: 14 });
        encuadrado.current = true;
      } else {
        const todos = L.latLngBounds(otros.filter((s) => s.lat !== null && s.lng !== null).map((s) => [s.lat!, s.lng!] as L.LatLngTuple));
        if (todos.isValid()) {
          m.fitBounds(todos, { padding: [30, 30], maxZoom: 12 });
          encuadrado.current = true;
        }
      }
    }
  }, [delDia, otros]);

  return <div ref={contenedor} className={className} role="application" aria-label="Mapa de los sitios del día" />;
}
