import type { Zona, ZonaInput, ZonasVista } from '@platinum/shared';
import { api } from '../../core/api';

/** Zonas donde checan supervisores y administradores (A-117). */
export const zonasService = {
  keys: {
    all: ['zonas'] as const,
    lista: (bajas: boolean) => ['zonas', { bajas }] as const,
  },
  /** Las zonas (con las de baja si se piden), los sitios con coordenadas y cuántos no tienen. */
  list: (bajas: boolean) => api.get<ZonasVista>(`/zonas${bajas ? '?bajas=1' : ''}`),
  crear: (data: ZonaInput) => api.post<Zona>('/zonas', data),
  actualizar: (id: number, data: ZonaInput) => api.put<Zona>(`/zonas/${id}`, data),
  baja: (id: number) => api.patch<void>(`/zonas/${id}/baja`),
  reactivar: (id: number) => api.patch<void>(`/zonas/${id}/reactivar`),
};
