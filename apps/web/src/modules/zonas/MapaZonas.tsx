import { useEffect, useRef } from 'react';
import { puntoEnZona, textoRadio, type SitioEnMapa, type Zona } from '@platinum/shared';
import { COLOR_SIN_ZONA, colorZona } from './colores';
import { L, crearMapa } from './leafletBase';

/**
 * Mapa de las zonas y de los sitios con coordenadas (A-117): cada zona es un círculo o una forma dibujada con su color;
 * cada sitio, un punto del color de la zona donde cae (gris si no cae en ninguna). Tocar una zona la selecciona.
 */
export function MapaZonas({
  zonas,
  sitios,
  mostrarZonas,
  mostrarSitios,
  seleccionada,
  onSeleccionar,
  className,
}: {
  zonas: Zona[];
  sitios: SitioEnMapa[];
  mostrarZonas: boolean;
  mostrarSitios: boolean;
  seleccionada: number | null;
  onSeleccionar: (id: number) => void;
  className?: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);
  const encuadrado = useRef(false);
  const alSeleccionar = useRef(onSeleccionar);
  alSeleccionar.current = onSeleccionar;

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
    const activas = zonas.filter((z) => !z.deletedAt);

    if (mostrarZonas) {
      for (const z of zonas) {
        const color = z.deletedAt ? '#94a3b8' : colorZona(z.orden);
        const elegida = z.id === seleccionada;
        const estilo: L.PathOptions = {
          color,
          weight: elegida ? 4 : z.esBase ? 3 : 2,
          fillColor: color,
          fillOpacity: elegida ? 0.28 : 0.14,
          dashArray: z.deletedAt ? '6 6' : undefined,
        };
        const capaZona =
          z.forma === 'circulo' && z.radioM
            ? L.circle([z.lat, z.lng], { ...estilo, radius: z.radioM })
            : L.polygon((z.puntos ?? []).map((p) => [p.lat, p.lng] as L.LatLngTuple), estilo);
        capaZona.bindTooltip(`${z.esBase ? '★ ' : ''}${z.nombre}${z.radioM ? ` · ${textoRadio(z.radioM)}` : ''}`, {
          permanent: true,
          direction: 'center',
          className: 'zona-etiqueta',
        });
        capaZona.on('click', () => alSeleccionar.current(z.id));
        capaZona.addTo(g);
        limites.extend(capaZona.getBounds());
      }
    }

    if (mostrarSitios) {
      for (const s of sitios) {
        const zona = activas.find((z) => puntoEnZona(z, s));
        const color = zona ? colorZona(zona.orden) : COLOR_SIN_ZONA;
        L.circleMarker([s.lat, s.lng], { radius: 6, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 })
          .bindTooltip(`${s.nombre} · ${s.cliente.nombre}${zona ? ` · ${zona.nombre}` : ' · fuera de las zonas'}`)
          .addTo(g);
        if (!mostrarZonas) limites.extend([s.lat, s.lng]);
      }
    }

    // Solo la primera vez se encuadra todo; después el usuario mueve el mapa como quiera.
    if (!encuadrado.current && limites.isValid()) {
      m.fitBounds(limites, { padding: [30, 30], maxZoom: 14 });
      encuadrado.current = true;
    }
  }, [zonas, sitios, mostrarZonas, mostrarSitios, seleccionada]);

  // Al elegir una zona de la lista, el mapa se acerca a ella.
  useEffect(() => {
    const m = mapa.current;
    const z = zonas.find((x) => x.id === seleccionada);
    if (!m || !z) return;
    const b =
      z.forma === 'circulo' && z.radioM
        ? L.circle([z.lat, z.lng], { radius: z.radioM }).getBounds()
        : L.latLngBounds((z.puntos ?? []).map((p) => [p.lat, p.lng] as L.LatLngTuple));
    if (b.isValid()) m.fitBounds(b, { padding: [40, 40], maxZoom: 15 });
    // Solo al cambiar la selección, no cada vez que se recarga la lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccionada]);

  return <div ref={contenedor} className={className} role="application" aria-label="Mapa de zonas y sitios" />;
}
