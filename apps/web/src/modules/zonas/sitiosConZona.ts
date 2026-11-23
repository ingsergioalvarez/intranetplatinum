import { puntoEnZona, type SitioDeZona, type SitioEnMapa, type Zona } from '@platinum/shared';

/** Un sitio con las zonas donde cae (ninguna si no tiene coordenadas). */
export type ConZonas = SitioDeZona & { zonas: Zona[] };

/** Cada sitio (con y sin coordenadas) con las zonas donde cae; la zona sale de dónde está, no se asigna. */
export function conZonas(zonas: Zona[], sitios: SitioEnMapa[], sinCoordenadas: SitioDeZona[]): ConZonas[] {
  return [...sitios, ...sinCoordenadas].map((s) => ({
    ...s,
    zonas: s.lat !== null && s.lng !== null ? zonas.filter((z) => puntoEnZona(z, { lat: s.lat!, lng: s.lng! })) : [],
  }));
}
