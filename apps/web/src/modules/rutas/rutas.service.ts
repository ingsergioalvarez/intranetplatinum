import type {
  CopiarPlanData,
  DiaDeRuta,
  FilaSemana,
  MiRuta,
  PanelRutas,
  PasarDiaData,
  PersonaRuta,
  PlanSemana,
  PlanSitioData,
  SitioCercano,
  SitioRuta,
} from '@platinum/shared';
import { ApiError, api } from '../../core/api';
import { useAuthStore } from '../../core/auth/authStore';
import { hoyLocal } from '../../core/format/fechas';

const claveMiRuta = () => `offline.miRuta.${useAuthStore.getState().user?.id ?? 0}`;

/**
 * «Mi ruta» de hoy. Se guarda la última respuesta del día para que, sin señal, la pantalla siga mostrando los sitios y se pueda
 * marcar la llegada (que queda guardada en el celular y se envía sola).
 */
async function miRutaConRespaldo() {
  try {
    const ruta = await api.get<MiRuta>('/rutas/mi-ruta');
    try {
      localStorage.setItem(claveMiRuta(), JSON.stringify(ruta));
    } catch {
      // Sin almacenamiento: solo funciona con señal.
    }
    return ruta;
  } catch (err) {
    if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
      try {
        const guardada = JSON.parse(localStorage.getItem(claveMiRuta()) ?? 'null') as MiRuta | null;
        if (guardada && guardada.fecha === hoyLocal()) return guardada;
      } catch {
        // Respaldo ilegible: se informa el error de red.
      }
    }
    throw err;
  }
}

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
    miRuta: ['rutas', 'mi-ruta'] as const,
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
  /** Mi ruta de hoy (A-132). */
  miRuta: miRutaConRespaldo,
  cercanos: (lat: number, lng: number) => api.get<SitioCercano[]>('/rutas/cercanos', { query: { lat, lng } }),
  /** Marcar la llegada a un sitio de mi ruta: multipart con `foto`. */
  llegada: (form: FormData) => api.upload<MiRuta>('/rutas/llegadas', form),
  /** Visita extra: multipart con `foto`. */
  visitaExtra: (form: FormData) => api.upload<MiRuta>('/rutas/visitas-extra', form),
  panel: (fecha: string) => api.get<PanelRutas>('/rutas/panel', { query: { fecha } }),
  pasarDia: (data: PasarDiaData) => api.post<{ de: DiaDeRuta; a: DiaDeRuta }>('/rutas/pasar-dia', data),
};
