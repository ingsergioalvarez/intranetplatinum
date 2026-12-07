/** Un sitio con coordenadas para dibujarlo en los mapas del sistema (A-217). */
export interface SitioMapa {
  id: number;
  nombre: string;
  /** Nombre comercial del cliente. */
  cliente: string;
  lat: number;
  lng: number;
  /** Radio dentro del cual se da por buena una llegada, en metros. */
  radioM: number;
}
