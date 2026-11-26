import { useEffect, useRef } from 'react';
import { TIPO_MARCACION_LABEL, textoRadio, type ChecadaZona, type SitioEnMapa, type Zona } from '@platinum/shared';
import { COLOR_SIN_ZONA, colorZona } from '../zonas/colores';
import { L, crearMapa } from '../zonas/leafletBase';
import { horaDe } from './tableroUtil';
import { colorDe, conUbicacion, ultimaConUbicacion, type ItemMapa } from './mapaUtil';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Texto corto de una checada para el globito del mapa. */
const textoChecada = (c: ChecadaZona, nombre: string, n?: number) =>
  `<b>${n ? `${n}. ` : ''}${esc(nombre)}</b><br>${esc(TIPO_MARCACION_LABEL[c.tipo])} · ${horaDe(c.registradaEn)}<br>${
    c.zona ? esc(c.zona.nombre) : c.fueraDeZona ? `Fuera de zona${c.motivoFuera ? ` · ${esc(c.motivoFuera)}` : ''}` : 'Sin ubicación'
  }`;

const iconoNumero = (n: number, color: string) =>
  L.divIcon({
    className: '',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${color};color:#fff;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45);font:600 12px/22px system-ui,sans-serif;text-align:center">${n}</div>`,
  });

/**
 * Mapa de quién está dónde (A-130): un punto por persona en su última checada (verde en zona, ámbar fuera de zona), con las
 * zonas y los sitios como capas opcionales. Al elegir a alguien se dibuja su recorrido del día numerado y unido con una línea
 * punteada. Se reutiliza para las rutas (A-131).
 */
export function MapaChecadas({
  items,
  oficina,
  zonas,
  sitios,
  mostrarZonas,
  mostrarSitios,
  elegido,
  onElegir,
  className,
}: {
  items: ItemMapa[];
  /** Llaves de los items que son guardias en oficina. */
  oficina: ReadonlySet<string>;
  zonas: Zona[];
  sitios: SitioEnMapa[];
  mostrarZonas: boolean;
  mostrarSitios: boolean;
  elegido: string | null;
  /** `null` = se tocó el mapa vacío: volver a todos. */
  onElegir: (key: string | null) => void;
  className?: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capaFondo = useRef<L.LayerGroup | null>(null);
  const capaGente = useRef<L.LayerGroup | null>(null);
  const firmaEncuadre = useRef('');
  const alElegir = useRef(onElegir);
  alElegir.current = onElegir;

  useEffect(() => {
    if (!contenedor.current) return;
    const m = crearMapa(contenedor.current);
    mapa.current = m;
    capaFondo.current = L.layerGroup().addTo(m);
    capaGente.current = L.layerGroup().addTo(m);
    m.on('zoomend', () => m.getContainer().classList.toggle('sin-etiquetas', m.getZoom() >= 14));
    m.on('click', () => alElegir.current(null));
    return () => {
      m.remove();
      mapa.current = null;
      capaFondo.current = null;
      capaGente.current = null;
      firmaEncuadre.current = '';
    };
  }, []);

  // Fondo: zonas y sitios.
  useEffect(() => {
    const g = capaFondo.current;
    if (!g) return;
    g.clearLayers();
    if (mostrarZonas) {
      for (const z of zonas.filter((x) => !x.deletedAt)) {
        const color = colorZona(z.orden);
        const estilo: L.PathOptions = { color, weight: 2, fillColor: color, fillOpacity: 0.1, bubblingMouseEvents: false, interactive: false };
        const forma =
          z.forma === 'circulo' && z.radioM
            ? L.circle([z.lat, z.lng], { ...estilo, radius: z.radioM })
            : L.polygon((z.puntos ?? []).map((p) => [p.lat, p.lng] as L.LatLngTuple), estilo);
        forma.bindTooltip(`${z.nombre}${z.radioM ? ` · ${textoRadio(z.radioM)}` : ''}`, { permanent: true, direction: 'center', className: 'zona-etiqueta' });
        forma.addTo(g);
      }
    }
    // Si todavía nadie tiene punto, el mapa se acerca a las zonas y sitios en vez de mostrar todo el país.
    if (!firmaEncuadre.current) {
      const fondo = L.latLngBounds([]);
      for (const z of zonas.filter((x) => !x.deletedAt)) {
        if (z.forma === 'circulo' && z.radioM) fondo.extend(L.latLng(z.lat, z.lng).toBounds(z.radioM * 2));
        else for (const p of z.puntos ?? []) fondo.extend([p.lat, p.lng]);
      }
      for (const s of sitios) fondo.extend([s.lat, s.lng]);
      if (fondo.isValid()) mapa.current?.fitBounds(fondo, { padding: [40, 40], maxZoom: 14 });
    }
    if (mostrarSitios) {
      for (const s of sitios) {
        L.circleMarker([s.lat, s.lng], { radius: 5, color: '#fff', weight: 2, fillColor: COLOR_SIN_ZONA, fillOpacity: 1, bubblingMouseEvents: false })
          .bindTooltip(`${s.nombre} · ${s.cliente.nombre}`)
          .addTo(g);
      }
    }
  }, [zonas, sitios, mostrarZonas, mostrarSitios]);

  // Gente: un punto por persona o, si hay alguien elegido, su recorrido.
  useEffect(() => {
    const m = mapa.current;
    const g = capaGente.current;
    if (!m || !g) return;
    g.clearLayers();
    const limites = L.latLngBounds([]);
    const sel = items.find((i) => i.key === elegido) ?? null;

    for (const i of items) {
      if (sel && i.key === sel.key) continue;
      const c = ultimaConUbicacion(i);
      if (!c) continue;
      const color = colorDe(c, oficina.has(i.key));
      L.circleMarker([c.lat!, c.lng!], {
        radius: 8,
        color: '#fff',
        weight: 2,
        fillColor: color,
        fillOpacity: sel ? 0.35 : 1,
        opacity: sel ? 0.5 : 1,
        bubblingMouseEvents: false,
      })
        .bindTooltip(textoChecada(c, i.nombre))
        .on('click', () => alElegir.current(i.key))
        .addTo(g);
      if (!sel) limites.extend([c.lat!, c.lng!]);
    }

    if (sel) {
      const puntos = sel.checadas.filter(conUbicacion);
      const linea = puntos.map((c) => [c.lat!, c.lng!] as L.LatLngTuple);
      if (linea.length > 1) L.polyline(linea, { color: '#475569', weight: 3, dashArray: '6 6', interactive: false }).addTo(g);
      puntos.forEach((c, k) => {
        const color = colorDe(c, oficina.has(sel.key));
        if (c.precisionM && c.precisionM > 0) {
          L.circle([c.lat!, c.lng!], { radius: c.precisionM, color, weight: 1, fillColor: color, fillOpacity: 0.08, interactive: false }).addTo(g);
        }
        L.marker([c.lat!, c.lng!], { icon: iconoNumero(k + 1, color), bubblingMouseEvents: false })
          .bindTooltip(textoChecada(c, sel.nombre, k + 1))
          .addTo(g);
        limites.extend([c.lat!, c.lng!]);
      });
    }

    // Se encuadra al cambiar de día, de filtros o de selección; no cada minuto que se refresca la información.
    const firma = `${elegido ?? ''}|${items.map((i) => i.key).join(',')}`;
    if (firma !== firmaEncuadre.current && limites.isValid()) {
      m.fitBounds(limites, { padding: [40, 40], maxZoom: 16 });
      firmaEncuadre.current = firma;
    }
  }, [items, oficina, elegido]);

  return <div ref={contenedor} className={className} role="application" aria-label="Mapa de checadas" />;
}
