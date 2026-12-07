import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { SitioMapa } from '@platinum/shared';
import './mapa.css';

export { L };

/** Centro por omisión cuando todavía no hay nada que mostrar: la República Mexicana. */
export const CENTRO_MX = L.latLng(23.6, -102.5);
export const ZOOM_MX = 5;

/** Crea el mapa con las calles de OpenStreetMap (necesita internet para bajar los mosaicos). */
export function crearMapa(el: HTMLElement): L.Map {
  const mapa = L.map(el, { center: CENTRO_MX, zoom: ZOOM_MX, zoomControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
  }).addTo(mapa);
  // En un modal o en una pestaña el contenedor todavía no tiene su tamaño final al crearse.
  setTimeout(() => mapa.invalidateSize(), 150);
  return mapa;
}

/** El punto que queda a `metros` al este de otro (para poner el asa del radio de un círculo). */
export function alEste(centro: L.LatLng, metros: number): L.LatLng {
  const grados = metros / (111_320 * Math.cos((centro.lat * Math.PI) / 180));
  return L.latLng(centro.lat, centro.lng + grados);
}

/** Un punto redondo para mover (centro, esquina o asa). */
export function iconoPunto(color: string, tamano = 18, cuadrado = false): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [tamano, tamano],
    iconAnchor: [tamano / 2, tamano / 2],
    html: `<div style="width:${tamano}px;height:${tamano}px;border-radius:${cuadrado ? '4px' : '9999px'};background:#fff;border:3px solid ${color};box-shadow:0 1px 3px rgba(0,0,0,.4);cursor:grab"></div>`,
  });
}

const COLOR_SITIO = '#64748b';

/**
 * Dibuja los sitios reales de fondo (A-217): un punto discreto con su nombre al pasar el cursor o tocarlo y, muy acercado, el círculo de su
 * radio. `excluir` son los sitios que el mapa ya dibuja con su propio color. Con `interactivos` en falso (el editor de zonas) no
 * reciben toques ni muestran nombre, para no estorbar el dibujo.
 */
export function pintarSitios(mapa: L.Map, grupo: L.LayerGroup, sitios: SitioMapa[], excluir: ReadonlySet<number> = new Set(), interactivos = true) {
  grupo.clearLayers();
  const cerca = mapa.getZoom() >= 15;
  for (const s of sitios) {
    if (excluir.has(s.id)) continue;
    if (cerca) L.circle([s.lat, s.lng], { radius: s.radioM, color: COLOR_SITIO, weight: 1, fillColor: COLOR_SITIO, fillOpacity: 0.06, interactive: false }).addTo(grupo);
    const punto = L.circleMarker([s.lat, s.lng], { radius: 5, color: '#fff', weight: 1.5, fillColor: COLOR_SITIO, fillOpacity: 0.8, interactive: interactivos, bubblingMouseEvents: false });
    if (interactivos) punto.bindTooltip(`${s.nombre} · ${s.cliente}`);
    punto.addTo(grupo);
  }
}

/** Interruptor «Mostrar sitios» dentro del mapa (esquina de abajo a la izquierda). */
export function interruptorSitios(inicial: boolean, total: number, alCambiar: (ver: boolean) => void): L.Control {
  const control = new L.Control({ position: 'bottomleft' });
  control.onAdd = () => {
    const caja = L.DomUtil.create('label', 'interruptor-sitios');
    const casilla = L.DomUtil.create('input', '', caja) as HTMLInputElement;
    casilla.type = 'checkbox';
    casilla.checked = inicial;
    casilla.addEventListener('change', () => alCambiar(casilla.checked));
    caja.append(` Mostrar sitios (${total})`);
    L.DomEvent.disableClickPropagation(caja);
    return caja;
  };
  return control;
}
