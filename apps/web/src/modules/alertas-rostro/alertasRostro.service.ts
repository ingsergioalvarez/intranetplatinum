import type { AlertasRostroQuery, DetalleAlertasRostro, ListaAlertasRostro } from '@platinum/shared';
import { api } from '../../core/api';

/** Alertas de rostro para Recursos Humanos (A-195). */
export const alertasRostroService = {
  keys: {
    all: ['alertas-rostro'] as const,
    lista: (q: AlertasRostroQuery) => ['alertas-rostro', 'lista', q] as const,
    detalle: (id: number) => ['alertas-rostro', 'detalle', id] as const,
  },
  lista: (query: AlertasRostroQuery) => api.get<ListaAlertasRostro>('/alertas-rostro', { query }),
  detalle: (id: number) => api.get<DetalleAlertasRostro>(`/alertas-rostro/${id}`),
  revisar: (id: number) => api.post<void>(`/alertas-rostro/${id}/revisar`),
};
