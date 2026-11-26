import type { ChecadaZona } from '@platinum/shared';

/** Alguien (o algo) con checadas en el día, listo para dibujarse en el mapa (A-130). Sirve igual para personas de zonas y guardias en oficina. */
export interface ItemMapa {
  key: string;
  nombre: string;
  /** Rol y zona, para la lista. */
  detalle: string;
  /** Sus checadas del día, en orden. */
  checadas: ChecadaZona[];
}

export const COLOR_EN_ZONA = '#16a34a';
export const COLOR_FUERA = '#d97706';
export const COLOR_OFICINA = '#7c3aed';

export const conUbicacion = (c: ChecadaZona) => c.lat !== null && c.lng !== null;

/** La última checada que sí trae ubicación: ahí se dibuja a la persona. */
export const ultimaConUbicacion = (i: ItemMapa) => [...i.checadas].reverse().find(conUbicacion) ?? null;

export const colorDe = (c: ChecadaZona, oficina: boolean) => (c.fueraDeZona ? COLOR_FUERA : oficina ? COLOR_OFICINA : COLOR_EN_ZONA);
