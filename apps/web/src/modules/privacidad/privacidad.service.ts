import type { AvisoPrivacidadLista, EstadoAvisoPrivacidad, FiltroAvisoPrivacidad } from '@platinum/shared';
import { api } from '../../core/api';

/** Aviso de privacidad por el uso del rostro (A-68). */
export const privacidadService = {
  keys: {
    all: ['privacidad'] as const,
    estado: ['privacidad', 'estado'] as const,
    personal: (filtro: FiltroAvisoPrivacidad) => ['privacidad', 'personal', filtro] as const,
  },
  estado: () => api.get<EstadoAvisoPrivacidad>('/privacidad/estado'),
  aceptar: (version: string) => api.post<EstadoAvisoPrivacidad>('/privacidad/aceptar', { version }),
  /** Quién aceptó y quién falta: todo el personal que checa (A-189). */
  personal: (filtro: FiltroAvisoPrivacidad) =>
    api.get<AvisoPrivacidadLista>(`/privacidad/personal${filtro === 'pendientes' ? '?filtro=pendientes' : ''}`),
};
