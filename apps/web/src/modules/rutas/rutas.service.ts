import type {
  AjusteRutaData,
  ConteoDia,
  DiaDeRuta,
  PasarDiaData,
  PersonaRuta,
  ReglaRutaData,
  ReglaRutaDetalle,
  SitioRuta,
} from '@platinum/shared';
import { api } from '../../core/api';

/** Planeación de rutas (A-131): quién recorre qué sitios y cada cuánto. */
export const rutasService = {
  keys: {
    todos: ['rutas'] as const,
    personas: ['rutas', 'personas'] as const,
    sitios: ['rutas', 'sitios'] as const,
    reglas: (supervisorId: number) => ['rutas', 'reglas', supervisorId] as const,
    dia: (supervisorId: number, fecha: string) => ['rutas', 'dia', supervisorId, fecha] as const,
    calendario: (supervisorId: number, desde: string, hasta: string) => ['rutas', 'calendario', supervisorId, desde, hasta] as const,
  },
  personas: () => api.get<PersonaRuta[]>('/rutas/personas'),
  sitios: () => api.get<SitioRuta[]>('/rutas/sitios'),
  reglas: (supervisorId: number) => api.get<ReglaRutaDetalle[]>('/rutas/reglas', { query: { supervisorId } }),
  dia: (supervisorId: number, fecha: string) => api.get<DiaDeRuta>('/rutas/dia', { query: { supervisorId, fecha } }),
  calendario: (supervisorId: number, desde: string, hasta: string) =>
    api.get<ConteoDia[]>('/rutas/calendario', { query: { supervisorId, desde, hasta } }),
  crearRegla: (data: ReglaRutaData) => api.post<ReglaRutaDetalle>('/rutas/reglas', data),
  /** A partir de `fecha` el sitio deja de tocar por esa regla. */
  terminarRegla: (id: number, fecha: string) => api.patch<void>(`/rutas/reglas/${id}/terminar`, { fecha }),
  ajustar: (data: AjusteRutaData) => api.post<DiaDeRuta>('/rutas/ajustes', data),
  pasarDia: (data: PasarDiaData) => api.post<{ de: DiaDeRuta; a: DiaDeRuta }>('/rutas/pasar-dia', data),
};
