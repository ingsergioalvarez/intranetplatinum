import { useEffect, useRef } from 'react';
import { ZONA_RADIO_MAX_M, ZONA_RADIO_MIN_M, textoRadio, type FormaZona, type PuntoZona, type SitioEnMapa, type Zona } from '@platinum/shared';
import { L, alEste, crearMapa, iconoPunto } from './leafletBase';
import { colorZona } from './colores';

interface Props {
  forma: FormaZona;
  /** Centro del círculo (null si las coordenadas escritas no sirven todavía). */
  centro: { lat: number; lng: number } | null;
  radioM: number | null;
  puntos: PuntoZona[];
  /** Color de la zona que se edita. */
  color: string;
  /** Las demás zonas y los sitios, de fondo, para ubicarse. */
  contexto: { zonas: Zona[]; sitios: SitioEnMapa[] };
  onCentro: (lat: number, lng: number) => void;
  onRadio: (metros: number) => void;
  onPuntos: (puntos: PuntoZona[]) => void;
  className?: string;
}

const redondea = (n: number) => Math.round(n * 1e7) / 1e7;
const punto = (p: L.LatLng): PuntoZona => ({ lat: redondea(p.lat), lng: redondea(p.lng) });

/**
 * Mapa para poner una zona (A-117). Círculo: se toca el mapa para poner el centro, se arrastra el punto central para
 * moverlo y el cuadrito del borde para agrandarlo o achicarlo. Dibujada: se toca el mapa para poner cada esquina, se
 * arrastra una esquina para moverla y con clic derecho se quita. Todo se puede hacer también con los campos del formulario.
 */
export function EditorZonaMapa({ forma, centro, radioM, puntos, color, contexto, onCentro, onRadio, onPuntos, className }: Props) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const fondo = useRef<L.LayerGroup | null>(null);
  const forma_ = useRef<L.LayerGroup | null>(null);
  const encuadrado = useRef(false);
  // El mapa se crea una sola vez: lo que cambia (formas y funciones) se lee desde aquí.
  const vivo = useRef({ forma, puntos, onCentro, onPuntos });
  vivo.current = { forma, puntos, onCentro, onPuntos };

  useEffect(() => {
    if (!contenedor.current) return;
    const m = crearMapa(contenedor.current);
    mapa.current = m;
    fondo.current = L.layerGroup().addTo(m);
    forma_.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => {
      const v = vivo.current;
      if (v.forma === 'circulo') v.onCentro(redondea(e.latlng.lat), redondea(e.latlng.lng));
      else v.onPuntos([...v.puntos, punto(e.latlng)]);
    });
    return () => {
      m.remove();
      mapa.current = null;
      fondo.current = null;
      forma_.current = null;
      encuadrado.current = false;
    };
  }, []);

  // De fondo: las otras zonas (tenues) y los sitios.
  useEffect(() => {
    const g = fondo.current;
    if (!g) return;
    g.clearLayers();
    for (const z of contexto.zonas.filter((x) => !x.deletedAt)) {
      const estilo: L.PathOptions = { color: colorZona(z.orden), weight: 1.5, fillOpacity: 0.06, dashArray: '4 4', interactive: false };
      const capa =
        z.forma === 'circulo' && z.radioM
          ? L.circle([z.lat, z.lng], { ...estilo, radius: z.radioM })
          : L.polygon((z.puntos ?? []).map((p) => [p.lat, p.lng] as L.LatLngTuple), estilo);
      capa.addTo(g);
    }
    for (const s of contexto.sitios) {
      L.circleMarker([s.lat, s.lng], { radius: 4, color: '#fff', weight: 1.5, fillColor: '#64748b', fillOpacity: 0.9, interactive: false }).addTo(g);
    }
  }, [contexto]);

  // La zona que se edita, con sus puntos para moverla.
  useEffect(() => {
    const m = mapa.current;
    const g = forma_.current;
    if (!m || !g) return;
    g.clearLayers();
    let limites: L.LatLngBounds | null = null;

    if (forma === 'circulo' && centro && radioM) {
      const c = L.latLng(centro.lat, centro.lng);
      const circulo = L.circle(c, { radius: radioM, color, weight: 3, fillColor: color, fillOpacity: 0.2, interactive: false }).addTo(g);
      const marcaCentro = L.marker(c, { icon: iconoPunto(color, 20), draggable: true, title: 'Arrastra para mover la zona' }).addTo(g);
      const asa = L.marker(alEste(c, radioM), { icon: iconoPunto(color, 18, true), draggable: true, title: 'Arrastra para cambiar el radio' }).addTo(g);
      asa.bindTooltip(textoRadio(radioM), { permanent: true, direction: 'right', offset: [10, 0] });

      marcaCentro.on('drag', () => {
        const nuevo = marcaCentro.getLatLng();
        circulo.setLatLng(nuevo);
        asa.setLatLng(alEste(nuevo, circulo.getRadius()));
      });
      marcaCentro.on('dragend', () => {
        const p = marcaCentro.getLatLng();
        vivo.current.onCentro(redondea(p.lat), redondea(p.lng));
      });
      let enVivo = radioM;
      asa.on('drag', () => {
        enVivo = Math.round(Math.min(ZONA_RADIO_MAX_M, Math.max(ZONA_RADIO_MIN_M, marcaCentro.getLatLng().distanceTo(asa.getLatLng()))));
        circulo.setRadius(enVivo);
        asa.setTooltipContent(textoRadio(enVivo));
      });
      asa.on('dragend', () => onRadio(enVivo));
      limites = circulo.getBounds();
    }

    if (forma === 'poligono' && puntos.length > 0) {
      const ll = puntos.map((p) => L.latLng(p.lat, p.lng));
      const figura = ll.length >= 3 ? L.polygon(ll, { color, weight: 3, fillColor: color, fillOpacity: 0.2, interactive: false }) : L.polyline(ll, { color, weight: 3, interactive: false });
      figura.addTo(g);
      puntos.forEach((p, i) => {
        const esquina = L.marker([p.lat, p.lng], { icon: iconoPunto(color, 18), draggable: true, title: 'Arrastra para mover; clic derecho para quitar' }).addTo(g);
        esquina.on('drag', () => {
          const copia = ll.slice();
          copia[i] = esquina.getLatLng();
          figura.setLatLngs(copia);
        });
        esquina.on('dragend', () => {
          const nuevos = vivo.current.puntos.slice();
          nuevos[i] = punto(esquina.getLatLng());
          vivo.current.onPuntos(nuevos);
        });
        esquina.on('contextmenu', () => vivo.current.onPuntos(vivo.current.puntos.filter((_, j) => j !== i)));
      });
      limites = L.latLngBounds(ll);
    }

    // La primera vez se encuadra lo que ya existe; después, solo se sigue a la zona si se sale de la vista.
    if (limites?.isValid()) {
      if (!encuadrado.current) {
        m.fitBounds(limites, { padding: [30, 30], maxZoom: 15 });
        encuadrado.current = true;
      } else if (!m.getBounds().contains(limites.getCenter())) {
        m.panTo(limites.getCenter());
      }
    }
    // `onRadio` solo se lee al terminar de arrastrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forma, centro?.lat, centro?.lng, radioM, puntos, color]);

  return <div ref={contenedor} className={className} role="application" aria-label="Mapa para poner la zona" />;
}
