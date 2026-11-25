import type { SupervisorConZonas, SupervisoresDeZona, Zona, ZonaCatalogo, ZonaInput, ZonasVista } from '@platinum/shared';
import { api } from '../../core/api';

/** Lo que se pide al bajar el Excel: los mismos filtros de la pestaña Clientes. */
export interface FiltrosExcelZonas {
  zonaId: string;
  clienteId: string;
  q: string;
  fuera: boolean;
  sinCoordenadas: boolean;
}

/** Zonas donde checan supervisores y administradores (A-117). */
export const zonasService = {
  keys: {
    all: ['zonas'] as const,
    lista: (bajas: boolean) => ['zonas', { bajas }] as const,
    catalogo: ['zonas', 'catalogo'] as const,
    supervisores: ['zonas', 'supervisores'] as const,
    deZona: (id: number) => ['zonas', id, 'supervisores'] as const,
  },
  /** Las zonas (con las de baja si se piden), los sitios con coordenadas y cuántos no tienen. */
  list: (bajas: boolean) => api.get<ZonasVista>(`/zonas${bajas ? '?bajas=1' : ''}`),
  crear: (data: ZonaInput) => api.post<Zona>('/zonas', data),
  actualizar: (id: number, data: ZonaInput) => api.put<Zona>(`/zonas/${id}`, data),
  baja: (id: number) => api.patch<void>(`/zonas/${id}/baja`),
  reactivar: (id: number) => api.patch<void>(`/zonas/${id}/reactivar`),
  /** Baja el Excel de clientes y sitios con los filtros puestos (A-121). */
  async descargarExcel(f: FiltrosExcelZonas) {
    const params = new URLSearchParams();
    if (f.zonaId) params.set('zonaId', f.zonaId);
    if (f.clienteId) params.set('clienteId', f.clienteId);
    if (f.q.trim()) params.set('q', f.q.trim());
    if (f.fuera) params.set('fuera', '1');
    if (f.sinCoordenadas) params.set('sinCoordenadas', '1');
    const blob = await api.blob(`/zonas/excel${params.size ? `?${params.toString()}` : ''}`);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sitios-por-zona-${new Intl.DateTimeFormat('en-CA').format(new Date())}.xlsx`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  /** Zonas activas, para elegirlas al crear o editar a un supervisor (A-118). */
  catalogo: () => api.get<ZonaCatalogo[]>('/zonas/catalogo'),
  /** Los supervisores activos con sus zonas y si están sin zona. */
  supervisores: () => api.get<SupervisorConZonas[]>('/zonas/supervisores'),
  /** Fija las zonas de un supervisor (al menos una). */
  asignar: (usuarioId: number, zonaIds: number[]) => api.put<SupervisorConZonas>(`/zonas/supervisores/${usuarioId}`, { zonaIds }),
  /** Los supervisores de una zona y los que aún no la tienen. */
  deZona: (id: number) => api.get<SupervisoresDeZona>(`/zonas/${id}/supervisores`),
  agregar: (id: number, usuarioId: number) => api.post<void>(`/zonas/${id}/supervisores`, { usuarioId }),
  quitar: (id: number, usuarioId: number) => api.delete(`/zonas/${id}/supervisores/${usuarioId}`),
};
