import type {
  CopiarPlanData,
  DiaDeRuta,
  FilaSemana,
  PanelRutas,
  PasarDiaData,
  PersonaRuta,
  PlanSemana,
  PlanSitioData,
  SitioRuta,
} from '@platinum/shared';
import { api } from '../../core/api';

/** Planeación de rutas (A-131): la semana tipo de cada persona, el panel del día y pasar un día a otro. */
export const rutasService = {
  keys: {
    todos: ['rutas'] as const,
    personas: ['rutas', 'personas'] as const,
    sitios: ['rutas', 'sitios'] as const,
    plan: (supervisorId: number) => ['rutas', 'plan', supervisorId] as const,
    dia: (supervisorId: number, fecha: string) => ['rutas', 'dia', supervisorId, fecha] as const,
    panel: (fecha: string) => ['rutas', 'panel', fecha] as const,
    semana: ['rutas', 'semana'] as const,
  },
  personas: () => api.get<PersonaRuta[]>('/rutas/personas'),
  sitios: () => api.get<SitioRuta[]>('/rutas/sitios'),
  plan: (supervisorId: number) => api.get<PlanSemana>('/rutas/plan', { query: { supervisorId } }),
  agregar: (data: PlanSitioData) => api.post<PlanSemana>('/rutas/plan', data),
  quitar: (id: number) => api.delete<PlanSemana>(`/rutas/plan/${id}`),
  nota: (id: number, nota: string | null) => api.patch<PlanSemana>(`/rutas/plan/${id}/nota`, { nota }),
  mover: (id: number, direccion: 'arriba' | 'abajo') => api.patch<PlanSemana>(`/rutas/plan/${id}/mover`, { direccion }),
  copiar: (data: CopiarPlanData) => api.post<{ agregados: number; plan: PlanSemana }>('/rutas/plan/copiar', data),
  dia: (supervisorId: number, fecha: string) => api.get<DiaDeRuta>('/rutas/dia', { query: { supervisorId, fecha } }),
  semana: () => api.get<FilaSemana[]>('/rutas/semana'),
  panel: (fecha: string) => api.get<PanelRutas>('/rutas/panel', { query: { fecha } }),
  pasarDia: (data: PasarDiaData) => api.post<{ de: DiaDeRuta; a: DiaDeRuta }>('/rutas/pasar-dia', data),
};
