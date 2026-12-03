import type {
  ListaRostros,
  RostrosListaQuery,
  EstadoAsistencia,
  Jornada,
  Marcacion,
  AsistenciaGuardia,
  ConclusionIncidencia,
  CerrarJornadaBody,
  ConfirmarFaltaInput,
  JustificarBitacoraInput,
  RevertirDecisionInput,
  MedidaDisciplinaria,
  ResultadoCerrarJornada,
  TableroAsistencia,
  DecisionFalta,
  DecidirRetardoInput,
  ResultadoDecisionRetardo,
  EventoBitacora,
  IncidenciasDeGuardia,
  FilaAsistencia,
  IncidenciaRostro,
  IntentoRostro,
  MarcacionCreate,
  Paginated,
  ResultadoVerificacion,
  RostroPendiente,
  RostroRegistro,
} from '@platinum/shared';
import { ApiError, api, type ListParams } from '../../core/api';
import { useAuthStore } from '../../core/auth/authStore';

const claveEstado = () => `offline.estado.${useAuthStore.getState().user?.id ?? 0}`;

/**
 * Estado del Checador. Se guarda la última respuesta para que, sin señal, la pantalla siga mostrando
 * el sitio, las coordenadas y el turno (AS2-01).
 */
async function estadoConRespaldo() {
  try {
    const estado = await api.get<EstadoAsistencia>('/asistencia/estado');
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
        if (guardado) return JSON.parse(guardado) as EstadoAsistencia;
      } catch {
        // Respaldo ilegible: se informa el error de red.
      }
    }
    throw err;
  }
}

export const asistenciaService = {
  keys: {
    all: ['asistencia'] as const,
    estado: ['asistencia', 'estado'] as const,
    mias: (mes: string) => ['asistencia', 'mias', mes] as const,
    dia: (params: ListParams) => ['asistencia', 'dia', params] as const,
    guardia: (id: number, mes: string) => ['asistencia', 'guardia', id, mes] as const,
    rostro: (id: number) => ['asistencia', 'rostro', id] as const,
    intentos: (id: number) => ['asistencia', 'intentos', id] as const,
    pendientes: ['asistencia', 'rostros-pendientes'] as const,
    lista: (params: Partial<RostrosListaQuery>) => ['asistencia', 'rostros-lista', params] as const,
    incidencias: (params: ListParams) => ['asistencia', 'incidencias', params] as const,
    incidencia: (id: number) => ['asistencia', 'incidencia', id] as const,
    tablero: ['asistencia', 'tablero'] as const,
    medidas: (id: number) => ['asistencia', 'medidas', id] as const,
    bitacora: (id: number, mes: string) => ['asistencia', 'bitacora', id, mes] as const,
    incidenciasPorGuardia: (mes: string) => ['asistencia', 'incidencias-guardias', mes] as const,
    incidenciasMes: (params: ListParams) => ['asistencia', 'incidencias-mes', params] as const,
  },
  estado: estadoConRespaldo,
  /** Verificación en vivo del titular con la cámara abierta (DA-28). */
  verificarRostro: (descriptor: number[], conLentes = false) =>
    api
      .post<{ resultado: ResultadoVerificacion }>('/asistencia/verificar-rostro', { descriptor, conLentes })
      .then((r) => r.resultado),
  /** Intento rechazado en la cámara (pantalla, no es el titular, gesto): foto y aviso al supervisor. */
  reportarIncidencia: (form: FormData) => api.upload<void>('/asistencia/incidencias', form),
  /** Comida (sin foto). */
  marcar: (data: MarcacionCreate) => api.post<Marcacion>('/asistencia/marcas', data),
  /** Entrada y salida: multipart con `foto` y `descriptor` (AS1-08). */
  marcarConFoto: (form: FormData) => api.upload<Marcacion>('/asistencia/marcas', form),
  mias: (mes: string) => api.get<Jornada[]>('/asistencia/mias', { query: { mes } }),
  /** Admin / supervisor (solo lectura): una fila por guardia del día. */
  dia: (params: ListParams) => api.get<Paginated<FilaAsistencia>>('/asistencia/dia', { query: params }),
  guardia: (id: number, mes: string) =>
    api.get<AsistenciaGuardia>(`/asistencia/guardias/${id}`, { query: { mes } }),
  /** Rostro registrado de un guardia (AS1-02). */
  rostro: (id: number) => api.get<RostroRegistro | null>(`/asistencia/rostros/${id}`),
  /** Intentos recientes en la cuenta de la persona o con su cara (perfil, A-165). */
  intentos: (id: number) => api.get<IntentoRostro[]>(`/asistencia/rostros/${id}/intentos`),
  /** Solo admin: borra el rostro (y su historial) del guardia. */
  eliminarRostro: (id: number) => api.delete(`/asistencia/rostros/${id}`),
  registrarRostro: (id: number, form: FormData) =>
    api.upload<RostroRegistro>(`/asistencia/rostros/${id}`, form),
  /** El guardia registra su propio rostro la primera vez (queda pendiente de revisión). */
  autoregistrarRostro: (form: FormData) => api.upload<RostroRegistro>('/asistencia/mi-rostro', form),
  /** Pantalla Rostros (A-167): todas las personas que checan con la situación de su rostro. */
  listaRostros: (params: Partial<RostrosListaQuery>) => api.get<ListaRostros>('/asistencia/rostros', { query: params }),
  rostrosPendientes: () => api.get<RostroPendiente[]>('/asistencia/rostros/pendientes'),
  aprobarRostro: (id: number) => api.post<RostroRegistro>(`/asistencia/rostros/${id}/aprobar`),
  rechazarRostro: (id: number, motivo: string) =>
    api.post<RostroRegistro>(`/asistencia/rostros/${id}/rechazar`, { motivo }),
  /** Incidencias de rostro: intentos rechazados con su foto (DA-31). */
  incidencias: (params: ListParams) =>
    api.get<Paginated<IncidenciaRostro>>('/asistencia/incidencias', { query: params }),
  incidencia: (id: number) => api.get<IncidenciaRostro>(`/asistencia/incidencias/${id}`),
  /** «No soy esa persona»: quien intentó pide que lo revisen en persona (A-164). */
  noSoy: (id: number) => api.post(`/asistencia/incidencias/${id}/no-soy`),
  revisarIncidencia: (id: number, conclusion: ConclusionIncidencia, nota: string) =>
    api.post<IncidenciaRostro>(`/asistencia/incidencias/${id}/revisar`, {
      conclusion,
      ...(nota && { nota }),
    }),
  /** Bitácora del guardia (DA-41): solo admin y supervisor. */
  bitacora: (id: number, mes: string) =>
    api.get<EventoBitacora[]>(`/bitacora/guardias/${id}`, { query: { mes } }),
  /** Incidencias del mes (DA-42): una fila por guardia, o todas con filtros. */
  incidenciasPorGuardia: (mes: string) =>
    api.get<IncidenciasDeGuardia[]>('/bitacora/incidencias/guardias', { query: { mes } }),
  incidenciasMes: (params: ListParams) =>
    api.get<Paginated<EventoBitacora>>('/bitacora/incidencias', { query: params }),
  comentarEvento: (id: number, texto: string) =>
    api.post<EventoBitacora>(`/bitacora/eventos/${id}/comentarios`, { texto }),
  /** Falta con llegada tarde: aceptar la asistencia o dejar la falta (DA-45). */
  /** Tablero del día para admin y supervisor (DA-51). */
  tablero: () => api.get<TableroAsistencia>('/asistencia/tablero'),
  /** Cerrar la jornada de un guardia que no pudo checar su salida (DA-49). */
  cerrarJornada: (entradaId: number, data: CerrarJornadaBody) =>
    api.post<ResultadoCerrarJornada>(`/asistencia/jornadas/${entradaId}/cerrar`, data),
  decidirFalta: (id: number, decision: DecisionFalta) =>
    api.post<EventoBitacora>(`/bitacora/eventos/${id}/decidir`, { decision }),
  decidirRetardo: (id: number, data: DecidirRetardoInput) =>
    api.post<ResultadoDecisionRetardo>(`/asistencia/retardos/${id}/decidir`, data),
  justificarEvento: (id: number, data: JustificarBitacoraInput) =>
    api.post<EventoBitacora>(`/bitacora/eventos/${id}/justificar`, data),
  /** Revertir una decisión ya tomada (A-52, solo admin). */
  revertirDecision: (id: number, data: RevertirDecisionInput) =>
    api.post<EventoBitacora>(`/bitacora/eventos/${id}/revertir`, data),
  /** Confirmar una falta, con motivo y medida opcional (A-48). */
  confirmarFalta: (id: number, data: ConfirmarFaltaInput) =>
    api.post<EventoBitacora>(`/bitacora/eventos/${id}/confirmar-falta`, data),
  /** Historial formal de medidas disciplinarias del guardia (A-48, A-49). */
  medidas: (id: number) => api.get<MedidaDisciplinaria[]>(`/bitacora/guardias/${id}/medidas`),
};
