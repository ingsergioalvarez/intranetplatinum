import type {
  AccesoClienteCreado,
  AccesoClienteData,
  UsuarioClienteDisponible,
  Asignacion,
  AsignacionCreate,
  AsignacionUpdate,
  AsignarTurnoInput,
  EstadoSitio,
  EventoBitacoraSitio,
  Puesto,
  SitioMapa,
  PuestoInput,
  ClienteCreado,
  ClienteCreate,
  ClienteDetalle,
  ClienteResumen,
  ClienteUpdate,
  Contacto,
  ContactoCreado,
  GuardiaDisponible,
  GuardiaPendiente,
  ContactoInput,
  ContactoNuevoInput,
  MiSitio,
  ReglasAviso,
  ReglasAvisoInput,
  Sitio,
  SitioCrearInput,
  SitioInput,
  SitioConMisGuardias,
  SupervisorOpcion,
} from '@platinum/shared';
import { api, CrudService } from '../../core/api';

class ClientesService extends CrudService<ClienteResumen, ClienteCreate, ClienteUpdate> {
  /** Ficha completa: datos, contactos y sitios. */
  detalle(id: number) {
    return this.api.get<ClienteDetalle>(`${this.resource}/${id}`);
  }

  /** Alta de cliente con su contacto principal y su acceso a la intranet (A-101). */
  crearConPrincipal(data: ClienteCreate) {
    return this.api.post<ClienteCreado>(this.resource, data);
  }

  reglasAviso(clienteId: number, reglas: ReglasAvisoInput) {
    return this.api.put<ReglasAviso>(`${this.resource}/${clienteId}/avisos`, reglas);
  }

  /** Usuarios cliente sin cliente asignado, que se pueden ligar (A-29). */
  accesosDisponibles(clienteId: number) {
    return this.api.get<UsuarioClienteDisponible[]>(`${this.resource}/${clienteId}/accesos/disponibles`);
  }

  /** Da acceso a la intranet a una persona del cliente (A-29). */
  crearAcceso(clienteId: number, data: AccesoClienteData) {
    return this.api.post<AccesoClienteCreado>(`${this.resource}/${clienteId}/accesos`, data);
  }

  crearContacto(clienteId: number, data: ContactoNuevoInput) {
    return this.api.post<ContactoCreado>(`${this.resource}/${clienteId}/contactos`, data);
  }

  /** Da (o devuelve) el acceso a la intranet a un contacto; trae la contraseña temporal una sola vez (A-101). */
  darAcceso(clienteId: number, id: number) {
    return this.api.post<ContactoCreado>(`${this.resource}/${clienteId}/contactos/${id}/acceso`);
  }

  quitarAcceso(clienteId: number, id: number) {
    return this.api.delete<Contacto>(`${this.resource}/${clienteId}/contactos/${id}/acceso`);
  }

  actualizarContacto(clienteId: number, id: number, data: ContactoInput) {
    return this.api.put<Contacto>(`${this.resource}/${clienteId}/contactos/${id}`, data);
  }

  eliminarContacto(clienteId: number, id: number) {
    return this.api.delete(`${this.resource}/${clienteId}/contactos/${id}`);
  }

  /** Crea el sitio con sus puestos, de 1 a 3 (A-103, A-105). */
  crearSitio(clienteId: number, data: SitioCrearInput) {
    return this.api.post<Sitio>(`${this.resource}/${clienteId}/sitios`, data);
  }

  actualizarSitio(clienteId: number, id: number, data: SitioInput) {
    return this.api.put<Sitio>(`${this.resource}/${clienteId}/sitios/${id}`, data);
  }

  bajaSitio(clienteId: number, id: number) {
    return this.api.patch<void>(`${this.resource}/${clienteId}/sitios/${id}/baja`);
  }

  reactivarSitio(clienteId: number, id: number) {
    return this.api.patch<void>(`${this.resource}/${clienteId}/sitios/${id}/reactivar`);
  }
}

export const clientesService = new ClientesService(api, '/clientes');

/** Asignación de guardias a sitios y sitios del guardia en sesión. */
export const sitiosService = {
  keys: {
    all: ['sitios'] as const,
    guardias: (sitioId: number, historial: boolean) => ['sitios', sitioId, 'guardias', historial] as const,
    mios: ['sitios', 'mios'] as const,
    misGuardias: ['sitios', 'del-cliente'] as const,
    disponibles: ['sitios', 'guardias-disponibles'] as const,
    supervisores: ['sitios', 'supervisores'] as const,
    responsables: ['sitios', 'responsables'] as const,
    pendientes: (sitioId: number) => ['sitios', sitioId, 'pendientes'] as const,
    puestos: (sitioId: number) => ['sitios', sitioId, 'puestos'] as const,
    bitacora: (sitioId: number) => ['sitios', sitioId, 'bitacora'] as const,
    estadoCobertura: (clienteId: number) => ['sitios', 'estado-cobertura', clienteId] as const,
    mapa: ['sitios', 'mapa'] as const,
  },
  /** Los sitios con coordenadas para marcarlos en los mapas: todos (RH y administrador) o solo los del supervisor (A-217). */
  mapa: () => api.get<SitioMapa[]>('/sitios/mapa'),
  asignaciones: (sitioId: number, historial = false) =>
    api.get<Asignacion[]>(`/sitios/${sitioId}/guardias`, { query: { historial } }),
  asignar: (sitioId: number, data: AsignacionCreate) =>
    api.post<Asignacion>(`/sitios/${sitioId}/guardias`, data),
  actualizarAsignacion: (sitioId: number, id: number, data: AsignacionUpdate) =>
    api.patch<Asignacion>(`/sitios/${sitioId}/guardias/${id}`, data),
  /** Cancela una asignación que aún no empieza. */
  cancelarAsignacion: (sitioId: number, id: number) => api.delete(`/sitios/${sitioId}/guardias/${id}`),
  /** Asigna un turno del catálogo a varios guardias y/o grupos (DA-37). */
  asignarTurno: (sitioId: number, data: AsignarTurnoInput) =>
    api.post<Asignacion[]>(`/sitios/${sitioId}/turnos`, data),
  /** Puestos del sitio (lo que necesita cubrir) con su estado de cobertura (A-102). */
  puestos: (sitioId: number) => api.get<Puesto[]>(`/sitios/${sitioId}/puestos`),
  crearPuesto: (sitioId: number, data: PuestoInput) => api.post<Puesto>(`/sitios/${sitioId}/puestos`, data),
  actualizarPuesto: (sitioId: number, id: number, data: PuestoInput) => api.put<Puesto>(`/sitios/${sitioId}/puestos/${id}`, data),
  eliminarPuesto: (sitioId: number, id: number) => api.delete(`/sitios/${sitioId}/puestos/${id}`),
  /** Qué ha pasado con el sitio, sus puestos, guardias y suplencias (A-112). */
  bitacora: (sitioId: number) => api.get<EventoBitacoraSitio[]>(`/sitios/${sitioId}/bitacora`),
  /** Cómo va la cobertura de los sitios de un cliente. */
  estadoCobertura: (clienteId: number) => api.get<EstadoSitio[]>('/sitios/estado-cobertura', { query: { clienteId } }),
  /** Guardias activos con su foto y lo que ya tienen asignado. */
  guardiasDisponibles: () => api.get<GuardiaDisponible[]>('/sitios/guardias-disponibles'),
  mios: () => api.get<MiSitio[]>('/sitios/mios'),
  /** Portal del cliente (A-38): los guardias de los sitios de su empresa. */
  misGuardias: () => api.get<SitioConMisGuardias[]>('/sitios/del-cliente'),
  /** Guardias del sitio que esperan su turno (A-127). */
  pendientes: (sitioId: number) => api.get<GuardiaPendiente[]>(`/sitios/${sitioId}/pendientes`),
  /** Supervisores que se pueden asignar a un sitio (DA-45). */
  supervisores: () => api.get<SupervisorOpcion[]>('/sitios/supervisores'),
  /** Supervisores y administradores: quien puede ser responsable de un sitio (A-141). */
  responsables: () => api.get<SupervisorOpcion[]>('/sitios/responsables'),
  asignarSupervisor: (sitioId: number, supervisorId: number | null) =>
    api.put<void>(`/sitios/${sitioId}/supervisor`, { supervisorId }),
};
