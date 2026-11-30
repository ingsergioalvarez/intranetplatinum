import type { HoraExtraPersonal, ResolverHoraExtraInput } from '@platinum/shared';
import { api } from '../../core/api';

/** Horas extra de supervisores, administradores y RH con turno (A-148). */
export const horasExtraPersonalService = {
  keys: {
    all: ['horas-extra-personal'] as const,
    lista: (vista: string) => ['horas-extra-personal', vista] as const,
  },
  list: (vista: 'por_aprobar' | 'todas') => api.get<HoraExtraPersonal[]>('/horas-extra-personal', { query: { vista } }),
  resolver: (id: number, input: ResolverHoraExtraInput) => api.post<HoraExtraPersonal>(`/horas-extra-personal/${id}/resolver`, input),
};
