import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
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
