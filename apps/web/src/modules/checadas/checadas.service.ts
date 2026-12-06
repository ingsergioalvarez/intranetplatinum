import type {
  AjustesChecadas,
  ChecadaZona,
  ChecadaZonaCreate,
  ConfigChecadas,
  ConfigChecadasInput,
  DiaSinTrabajo,
  DiaSinTrabajoInput,
  EstadoChecadaZona,
  RostroRegistro,
  TableroChecadas,
  GrupoPersonal,
  PersonalDelDia,
} from '@platinum/shared';
import { ApiError, api } from '../../core/api';
import { useAuthStore } from '../../core/auth/authStore';

const claveEstado = () => `offline.estadoZona.${useAuthStore.getState().user?.id ?? 0}`;

/**
 * Estado del Checador de zonas. Se guarda la última respuesta (con las zonas) para que, sin señal, la pantalla siga sabiendo
 * en qué zona está la persona y qué le toca checar.
 */
async function estadoConRespaldo() {
  try {
    const estado = await api.get<EstadoChecadaZona>('/checadas/estado');
    try {
      localStorage.setItem(claveEstado(), JSON.stringify(estado));
    } catch {
      // Sin almacenamiento: solo funciona con señal.
    }
    return estado;
  } catch (err) {
    if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
      try {
        const guardado = localStorage.getItem(claveEstado());
        if (guardado) return JSON.parse(guardado) as EstadoChecadaZona;
      } catch {
        // Respaldo ilegible: se informa el error de red.
      }
    }
    throw err;
  }
}

/** Checadas de supervisores y administradores en zonas (A-119a). */
export const checadasService = {
  keys: {
    all: ['checadas'] as const,
    estado: ['checadas', 'estado'] as const,
    tablero: (fecha: string, zonaId: string, q: string) => ['checadas', 'tablero', { fecha, zonaId, q }] as const,
    personal: (q: unknown) => ['checadas', 'personal', q] as const,
    ajustes: ['checadas', 'ajustes'] as const,
  },
  estado: estadoConRespaldo,
  /** Primer registro del propio rostro (5 fotos); queda pendiente de revisión. */
  registrarRostro: (form: FormData) => api.upload<RostroRegistro>('/checadas/mi-rostro', form),
  /** Un guardia en las oficinas (A-119b): su estado y la zona base. */
  estadoOficina: () => api.get<EstadoChecadaZona>('/checadas/oficina/estado'),
  /** Un guardia checa en las oficinas: multipart con `foto`, ubicación y motivo. */
  checarOficinaConFoto: (form: FormData) => api.upload<ChecadaZona>('/checadas/oficina', form),
  /** Comida (sin foto). */
  checar: (data: ChecadaZonaCreate) => api.post<ChecadaZona>('/checadas', data),
  /** Entrada y salida: multipart con `foto` y `descriptor`. */
  checarConFoto: (form: FormData) => api.upload<ChecadaZona>('/checadas', form),
  /** Quién checó dónde en un día (A-119c): la jefa y los administradores. */
  tablero: (fecha: string, zonaId: string, q: string) => {
    const params = new URLSearchParams({ fecha });
    if (zonaId) params.set('zonaId', zonaId);
    if (q.trim()) params.set('q', q.trim());
    return api.get<TableroChecadas>(`/checadas/tablero?${params.toString()}`);
  },
  /** Asistencia de todo el personal en una sola tabla (A-197): guardias y oficina, para RH y administradores. */
  personal: (query: { fecha: string; q?: string; soloAlertas?: boolean; grupo: GrupoPersonal; page: number; limit: number }) =>
    api.get<PersonalDelDia>('/checadas/personal', { query }),
  ajustes: () => api.get<AjustesChecadas>('/checadas/ajustes'),
  guardarConfig: (data: ConfigChecadasInput) => api.put<ConfigChecadas>('/checadas/ajustes/config', data),
  agregarDia: (data: DiaSinTrabajoInput) => api.post<DiaSinTrabajo>('/checadas/ajustes/dias-sin-trabajo', data),
  quitarDia: (id: number) => api.delete(`/checadas/ajustes/dias-sin-trabajo/${id}`),
  noChecaZona: (id: number, noChecaZona: boolean) => api.patch<unknown>(`/checadas/ajustes/personas/${id}/no-checa`, { noChecaZona }),
};
