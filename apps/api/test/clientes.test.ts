import type { EventoNuevo } from '../src/modules/bitacora/registrar';
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  PERMISOS,
  PERMISOS_POR_ROL,
  ROLES,
  type AccesoCliente,
  type ClienteCreateData,
  type ClienteResumen,
  type Contacto,
  type ContactoData,
  type ReglasAviso,
  type Rol,
  type Sitio,
  type SitioData,
} from '@platinum/shared';
import { createApp } from '../src/app';
import { createClientesModule } from '../src/modules/clientes';
import {
  ClientesRepository,
  type ClienteFiltroData,
  type ClienteNuevoData,
  type NuevoContactoRow,
  type SitioGuardar,
} from '../src/modules/clientes/clientes.repository';
import { createSitiosModule } from '../src/modules/sitios';
import {
  SitiosRepository,
  type AsignacionData,
  type AsignacionDeGuardia,
  type CambioAsignacion,
  type TurnoEstado,
  type GuardiaEstado,
  type RangoAsignacion,
  type SitioDelClienteRow,
} from '../src/modules/sitios/sitios.repository';
import { calcularCambios, hoyISO, signAccessToken } from '../src/core';
import { MemoryAuditLogger } from './helpers/memoryAudit';

const HOY = '2026-10-12';
const UNO_Y_UNO = { tipo: 'ciclo' as const, trabaja: 1, descansa: 1 };
const DIARIO = { tipo: 'diario' as const };

// ---------- Dobles en memoria ----------
class MemoryClientesRepository extends ClientesRepository {
  clientes: ClienteResumen[] = [];
  contactos: (Contacto & { deletedAt: string | null; usuarioId?: number | null })[] = [];
  /** El contacto como lo entrega el repositorio: con su acceso a la intranet (A-101). */
  private vista({ deletedAt: _d, usuarioId, ...c }: Contacto & { deletedAt: string | null; usuarioId?: number | null }): Contacto {
    const u = usuarioId ? this.usuarios.find((x) => x.id === usuarioId) : undefined;
    return { ...c, acceso: u ? { usuarioId: u.id, activo: !u.deletedAt, ultimoAcceso: null, debeCambiarPassword: true } : null };
  }
  sitios: Sitio[] = [];
  terminados: number[] = [];

  async findById(id: number) {
    return this.clientes.find((c) => c.id === id) ?? null;
  }
  async findByRfc(rfc: string) {
    return this.clientes.find((c) => c.rfc === rfc) ?? null;
  }
  /** Un supervisor ve los clientes de sus sitios y los que aún no tienen sitios (A-163). */
  async visibleParaSupervisor(clienteId: number, supervisorId: number) {
    const suyos = this.sitios.filter((s) => s.clienteId === clienteId && !s.deletedAt);
    return suyos.length === 0 || suyos.some((s) => s.supervisor?.id === supervisorId);
  }
  async findPaged({ cartera, supervisor, propietarioId, sinAsignar }: ClienteFiltroData = { estado: 'activos' }) {
    const items = this.clientes
      .filter((c) => cartera === undefined || c.propietario?.id === cartera)
      .filter((c) => {
        if (supervisor === undefined) return true;
        const suyos = this.sitios.filter((s) => s.clienteId === c.id && !s.deletedAt);
        return suyos.length === 0 || suyos.some((s) => s.supervisor?.id === supervisor);
      })
      .filter((c) => (cartera === undefined && sinAsignar ? !c.propietario : true))
      .filter((c) => (cartera === undefined && !sinAsignar && propietarioId ? c.propietario?.id === propietarioId : true));
    return { items, total: items.length, page: 1, limit: 20 };
  }
  async create({ propietarioId, ...data }: ClienteNuevoData) {
    const c: ClienteResumen = {
      id: this.clientes.length + 1,
      rfc: null,
      giro: null,
      direccionFiscal: null,
      telefono: null,
      email: null,
      notas: null,
      ...data,
      logoUrl: null,
      createdAt: new Date().toISOString(),
      deletedAt: null,
      totalSitios: 0,
      totalContactos: 0,
      responsable: null,
      propietario: propietarioId ? { id: propietarioId, nombre: `Admin ${propietarioId}` } : null,
    };
    this.clientes.push(c);
    return c;
  }
  async update(id: number, data: Partial<ClienteCreateData>) {
    return Object.assign((await this.findById(id))!, data);
  }
  async softDelete(id: number) {
    (await this.findById(id))!.deletedAt = new Date().toISOString();
  }
  async restore(id: number) {
    (await this.findById(id))!.deletedAt = null;
  }
  async listContactos(clienteId: number) {
    return this.contactos.filter((c) => c.clienteId === clienteId && !c.deletedAt).map((c) => this.vista(c));
  }
  async findContacto(id: number) {
    const c = this.contactos.find((x) => x.id === id && !x.deletedAt);
    return c ? this.vista(c) : null;
  }
  async createContacto(clienteId: number, data: NuevoContactoRow) {
    const c = { id: this.contactos.length + 1, clienteId, deletedAt: null, usuarioId: null, acceso: null, celular: null, ...data } as Contacto & {
      deletedAt: null;
      usuarioId: number | null;
    };
    this.contactos.push(c);
    return this.vista(c);
  }
  async updateContacto(id: number, data: ContactoData) {
    Object.assign(this.contactos.find((c) => c.id === id)!, data);
    return (await this.findContacto(id))!;
  }
  async nombreDe(usuarioId: number) {
    return `Usuario ${usuarioId}`;
  }
  async administradores() {
    return [7, 10, 11];
  }
  async vincularContacto(contactoId: number, usuarioId: number | null) {
    this.contactos.find((c) => c.id === contactoId)!.usuarioId = usuarioId;
  }
  async bajaAcceso(usuarioId: number) {
    this.usuarios.find((u) => u.id === usuarioId)!.deletedAt = 'x';
  }
  async reactivarAcceso(usuarioId: number) {
    this.usuarios.find((u) => u.id === usuarioId)!.deletedAt = null;
  }
  async actualizarAcceso(usuarioId: number, { nombre, email }: { nombre: string; email: string }) {
    Object.assign(this.usuarios.find((u) => u.id === usuarioId)!, { nombre, email });
  }
  async softDeleteContacto(id: number) {
    this.contactos.find((c) => c.id === id)!.deletedAt = 'x';
  }
  async listSitios(clienteId: number) {
    return this.sitios.filter((s) => s.clienteId === clienteId);
  }
  async findSitio(id: number) {
    return this.sitios.find((s) => s.id === id) ?? null;
  }
  puestosCreados: unknown[] = [];
  async createSitio(clienteId: number, data: SitioGuardar, puestos?: unknown[], supervisorId?: number) {
    if (puestos) this.puestosCreados.push(...puestos);
    const s = {
      id: this.sitios.length + 1,
      clienteId,
      calle: null,
      numExterior: null,
      numInterior: null,
      colonia: null,
      codigoPostal: null,
      municipio: null,
      estado: null,
      referencias: null,
      ...data,
      deletedAt: null,
      asignacionesVigentes: 0,
      supervisor: supervisorId === undefined ? null : { id: supervisorId, nombre: `Supervisor ${supervisorId}` },
    } as Sitio;
    this.sitios.push(s);
    return s;
  }
  async updateSitio(id: number, data: Partial<SitioData>) {
    Object.assign((await this.findSitio(id))!, data);
  }
  async softDeleteSitio(id: number) {
    (await this.findSitio(id))!.deletedAt = 'x';
    this.terminados.push(id);
  }
  async restoreSitio(id: number) {
    (await this.findSitio(id))!.deletedAt = null;
  }
  usuarios: {
    id: number;
    nombre: string;
    email: string;
    rol: string;
    clienteId: number | null;
    deletedAt: string | null;
  }[] = [];
  private acceso(u: (typeof this.usuarios)[number]): AccesoCliente {
    return {
      id: u.id,
      nombre: u.nombre,
      email: u.email,
      activo: !u.deletedAt,
      ultimoAcceso: null,
      debeCambiarPassword: true,
    };
  }
  async listAccesos(clienteId: number) {
    return this.usuarios.filter((u) => u.clienteId === clienteId && u.rol === ROLES.CLIENTE).map((u) => this.acceso(u));
  }
  async findUsuarioPorEmail(email: string) {
    return this.usuarios.find((u) => u.email === email) ?? null;
  }
  async findUsuarioPorId(id: number) {
    return this.usuarios.find((u) => u.id === id) ?? null;
  }
  async listClientesDisponibles(cartera?: number) {
    return this.usuarios
      .filter((u) => u.rol === ROLES.CLIENTE && !u.clienteId && !u.deletedAt)
      .filter((u) => cartera === undefined || (u as { propietarioId?: number }).propietarioId === cartera)
      .map(({ id, nombre, email }) => ({ id, nombre, email }));
  }
  async crearAcceso(
    clienteId: number,
    data: { nombre: string; email: string; passwordHash: string; propietarioId?: number | null },
  ) {
    const u = {
      id: 100 + this.usuarios.length,
      nombre: data.nombre,
      email: data.email,
      rol: ROLES.CLIENTE,
      clienteId,
      deletedAt: null,
      propietarioId: data.propietarioId ?? null,
    };
    this.usuarios.push(u);
    return this.acceso(u);
  }
  async ligarAcceso(usuarioId: number, clienteId: number) {
    const u = this.usuarios.find((x) => x.id === usuarioId)!;
    u.clienteId = clienteId;
    return this.acceso(u);
  }
  reglas = new Map<number, ReglasAviso>();
  async getReglasAviso(id: number) {
    return this.reglas.get(id) ?? { porDefecto: 'supervisor' as const, porPrioridad: {} };
  }
  async setReglasAviso(id: number, r: ReglasAviso) {
    this.reglas.set(id, r);
  }
}

class MemorySitiosRepository extends SitiosRepository {
  sitiosCliente: SitioDelClienteRow[] = [];
  async guardiasDelCliente() {
    return this.sitiosCliente;
  }
  clienteUsuarios: number[] = [];
  async usuariosDelCliente() {
    return this.clienteUsuarios;
  }
  sitio = {
    id: 1,
    nombre: 'Torre Norte',
    clienteId: 1,
    deletedAt: null as Date | null,
    clienteDeBaja: false,
    supervisorId: 2 as number | null,
  };
  guardias: GuardiaEstado[] = [
    { id: 3, nombre: 'Gabriel', rol: ROLES.GUARDIA, deletedAt: null, propietarioId: 7 },
    { id: 4, nombre: 'Lucía', rol: ROLES.GUARDIA, deletedAt: null, propietarioId: 7 },
    { id: 2, nombre: 'Sofía', rol: ROLES.SUPERVISOR, deletedAt: null, propietarioId: 7 },
    { id: 5, nombre: 'Guardia de otro admin', rol: ROLES.GUARDIA, deletedAt: null, propietarioId: 11 },
  ];
  /** Dueño del cliente del sitio de prueba (A-65). */
  duenoDelCliente: number | null = 7;
  async duenoDeSitio(id: number) {
    return id === 1 ? { propietarioId: this.duenoDelCliente, supervisorId: this.sitio.supervisorId } : null;
  }
  turnos = new Map<number, TurnoEstado>([
    [1, { id: 1, nombre: '24 h · 8:00', horas: 24, horaEntrada: '08:00', dias: UNO_Y_UNO, activo: true }],
    [2, { id: 2, nombre: '12 h noche', horas: 12, horaEntrada: '20:00', dias: DIARIO, activo: true }],
    [3, { id: 3, nombre: 'Viejo', horas: 12, horaEntrada: '07:00', dias: DIARIO, activo: false }],
    [4, { id: 4, nombre: '12 h día', horas: 12, horaEntrada: '08:00', dias: DIARIO, activo: true }],
  ]);
  grupos = [
    { id: 7, nombre: 'Nocturno Norte', deletedAt: null as Date | null },
    { id: 8, nombre: 'Eventos', deletedAt: new Date() as Date | null },
  ];
  asignaciones: (AsignacionData & { id: number })[] = [];
  /** Puestos del sitio de prueba (A-102). */
  puestos = [
    { id: 10, sitioId: 1 },
    { id: 11, sitioId: 1 },
  ];
  async resolverPuesto(sitioId: number, puestoId: number | null) {
    const p = this.puestos.find((x) => x.sitioId === sitioId && (!puestoId || x.id === puestoId));
    return p?.id ?? null;
  }

  async findSitio(id: number) {
    return id === 1 ? this.sitio : null;
  }
  async supervisores(cartera?: number) {
    return this.guardias
      .filter((g) => g.rol === ROLES.SUPERVISOR)
      .filter((g) => cartera === undefined || g.propietarioId === cartera)
      .map((g) => ({ id: g.id, nombre: g.nombre, email: `${g.id}@x.mx`, sitios: 0 }));
  }
  /** Guardias con la jornada abierta (A-151); la prueba los pone a mano. */
  abiertas: { id: number; nombre: string }[] = [];
  async jornadasAbiertas(usuarioIds: number[]) {
    return this.abiertas.filter((a) => usuarioIds.includes(a.id));
  }
  async setSupervisor(_sitioId: number, supervisorId: number | null) {
    this.sitio.supervisorId = supervisorId;
  }
  async findGuardia(id: number) {
    return this.guardias.find((g) => g.id === id) ?? null;
  }
  async findGrupo(id: number) {
    return this.grupos.find((g) => g.id === id) ?? null;
  }
  async integrantesGrupo(id: number) {
    return id === 7 ? [3, 4] : [];
  }
  private dto(a: AsignacionData & { id: number }, hoy: string) {
    return {
      id: a.id,
      sitioId: a.sitioId,
      tipo: a.tipo,
      guardia: a.usuarioId ? { id: a.usuarioId, nombre: 'G', email: 'g@x', telefono: null } : null,
      grupo: a.grupoId ? { id: a.grupoId, nombre: 'Grupo', integrantes: 2 } : null,
      turnoCatalogo: a.turnoId ? { id: a.turnoId, nombre: this.turnos.get(a.turnoId)!.nombre } : null,
      horas: a.horas ?? null,
      dias: a.dias ?? null,
      turno: a.turno ?? null,
      horaInicio: a.horaInicio ?? null,
      horaFin: a.horaFin ?? null,
      desde: a.desde,
      hasta: a.hasta ?? null,
      vigenteHasta: a.vigenteHasta,
      vigente: a.desde <= hoy && (!a.vigenteHasta || a.vigenteHasta >= hoy),
    };
  }
  async listAsignaciones(sitioId: number, hoy: string) {
    return this.asignaciones.filter((a) => a.sitioId === sitioId).map((a) => this.dto(a, hoy));
  }
  async findAsignacion(id: number, hoy: string) {
    const a = this.asignaciones.find((x) => x.id === id);
    return a ? this.dto(a, hoy) : null;
  }
  async haySolape(r: RangoAsignacion, excluirId?: number) {
    return this.asignaciones.some(
      (a) =>
        a.id !== excluirId &&
        a.sitioId === r.sitioId &&
        (r.usuarioId ? a.usuarioId === r.usuarioId : a.grupoId === r.grupoId) &&
        (!r.vigenteHasta || a.desde <= r.vigenteHasta) &&
        (!a.vigenteHasta || a.vigenteHasta >= r.desde),
    );
  }
  async createAsignacion(data: AsignacionData, hoy: string) {
    const a = { id: this.asignaciones.length + 1, ...data };
    this.asignaciones.push(a);
    return this.dto(a, hoy);
  }
  async updateAsignacion(id: number, data: CambioAsignacion) {
    const a = this.asignaciones.find((x) => x.id === id)!;
    if (data.turnoId) a.turnoId = data.turnoId;
    if (data.horas) a.horas = data.horas;
    if (data.dias) a.dias = data.dias;
    if (data.turno !== undefined) a.turno = data.turno;
    if (data.horaInicio) a.horaInicio = data.horaInicio;
    if (data.horaFin) a.horaFin = data.horaFin;
    if (data.hasta !== undefined) a.hasta = data.hasta;
    if (data.vigenteHasta !== undefined) a.vigenteHasta = data.vigenteHasta;
  }
  async misSitios() {
    return [];
  }
  async findTurno(id: number) {
    return this.turnos.get(id) ?? null;
  }
  async asignacionesDeGuardias(ids: number[], hoy: string) {
    const mapa = new Map<number, AsignacionDeGuardia[]>(ids.map((id) => [id, []]));
    for (const a of this.asignaciones.filter((x) => !x.vigenteHasta || x.vigenteHasta >= hoy)) {
      const de = a.usuarioId ? [a.usuarioId] : a.grupoId ? await this.integrantesGrupo(a.grupoId) : [];
      for (const id of de)
        mapa.get(id)?.push({
          asignacionId: a.id,
          tipo: a.tipo,
          turno: a.turno ?? null,
          horas: a.horas ?? null,
          dias: a.dias ?? null,
          horaInicio: a.horaInicio ?? null,
          horaFin: a.horaFin ?? null,
          desde: a.desde,
          hasta: a.hasta ?? null,
          sitio: { id: a.sitioId, nombre: a.sitioId === 1 ? this.sitio.nombre : 'Plaza Sur' },
          grupo: a.grupoId ? this.grupos.find((g) => g.id === a.grupoId)!.nombre : null,
          turnoId: a.turnoId ?? null,
          turnoNombre: a.turnoId ? this.turnos.get(a.turnoId)!.nombre : null,
        });
    }
    return mapa;
  }
  async guardiasActivos(cartera?: number) {
    return this.guardias
      .filter((g) => g.rol === ROLES.GUARDIA)
      .filter((g) => cartera === undefined || g.propietarioId === cartera)
      .map((g) => ({ id: g.id, nombre: g.nombre, email: `u${g.id}@x.mx`, fotoClave: null }));
  }
  async eliminarAsignacion(id: number) {
    this.asignaciones = this.asignaciones.filter((a) => a.id !== id);
  }
}

// ---------- Utilidades ----------
let clientes: MemoryClientesRepository;
let sitios: MemorySitiosRepository;
let audit: MemoryAuditLogger;
let avisos: { usuarioIds: number[]; tipo: string; mensaje: string }[];
let bitacora: EventoNuevo[];
let app: ReturnType<typeof createApp>;

const tokenDe = (id: number, rol: Rol, extra: { esSuperAdmin?: boolean; propietarioId?: number } = {}) =>
  signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol], ...extra });
/** Los clientes de prueba son del admin 7: el supervisor de las pruebas viejas es de ese admin y el admin 1 es super admin. */
const SUPERVISOR = tokenDe(2, ROLES.SUPERVISOR, { propietarioId: 7 });
const GUARDIA = tokenDe(3, ROLES.GUARDIA);
const ADMIN = tokenDe(1, ROLES.ADMIN, { esSuperAdmin: true });

/** Contacto con los datos obligatorios (A-101); el correo cambia por persona para no chocar entre pruebas. */
const contacto = (nombre: string, extra: object = {}) => ({
  nombre,
  puesto: 'Gerente',
  telefono: '5512345678',
  email: `${nombre.toLowerCase().replace(/\s+/g, '.')}@cliente.mx`,
  ...extra,
});
const PRINCIPAL = contacto('Ana Principal');

/** Puestos de un sitio nuevo (A-103, A-105): al menos uno es obligatorio. */
const PUESTO = { nombre: 'General', horas: 24, horaEntrada: '08:00', dias: { tipo: 'diario' }, presentes: 1 };
const sitioNuevo = (extra: object = {}) => ({ nombre: 'Torre', lat: 19.4326, lng: -99.1332, puestos: [PUESTO], ...extra });

let avisosClientes: { usuarioIds: number[]; titulo?: string; mensaje: string }[] = [];

const como = (t: string) => ({
  get: (u: string) => request(app).get(`/api${u}`).set('Authorization', `Bearer ${t}`),
  post: (u: string, b?: object) => request(app).post(`/api${u}`).set('Authorization', `Bearer ${t}`).send(b),
  put: (u: string, b?: object) => request(app).put(`/api${u}`).set('Authorization', `Bearer ${t}`).send(b),
  patch: (u: string, b?: object) =>
    request(app).patch(`/api${u}`).set('Authorization', `Bearer ${t}`).send(b),
  delete: (u: string) => request(app).delete(`/api${u}`).set('Authorization', `Bearer ${t}`),
});

beforeEach(async () => {
  avisosClientes = [];
  clientes = new MemoryClientesRepository();
  sitios = new MemorySitiosRepository();
  audit = new MemoryAuditLogger();
  avisos = [];
  bitacora = [];
  app = createApp([
    createClientesModule({
      repo: clientes,
      audit,
      hoy: () => HOY,
      avisar: async (usuarioIds, a) => void avisosClientes.push({ usuarioIds, titulo: a.titulo, mensaje: a.mensaje }),
    }),
    createSitiosModule({
      repo: sitios,
      audit,
      hoy: () => HOY,
      avisar: async (usuarioIds, { tipo, mensaje }) => void avisos.push({ usuarioIds, tipo, mensaje }),
      bitacora: async (e) => void bitacora.push(e),
    }),
  ]);
  await clientes.create({
    nombreComercial: 'Plaza Uno',
    razonSocial: 'Plaza Uno SA',
    rfc: 'PUN010101AB1',
    estatus: 'activo',
    propietarioId: 7,
  });
  await clientes.create({
    nombreComercial: 'Torre Dos',
    razonSocial: 'Torre Dos SA',
    estatus: 'activo',
    propietarioId: 7,
  });
});

// ---------- Clientes ----------
describe('clientes (F2-02)', () => {
  it('permisos: supervisor administra; guardia no tiene acceso', async () => {
    expect((await como(SUPERVISOR).get('/clientes')).status).toBe(200);
    expect((await como(GUARDIA).get('/clientes')).status).toBe(403);
    expect((await como(GUARDIA).post('/clientes', {})).status).toBe(403);
  });

  it('crea normalizando RFC y rechaza RFC duplicado en el campo', async () => {
    const ok = await como(SUPERVISOR).post('/clientes', {
      nombreComercial: 'Nuevo',
      razonSocial: 'Nuevo SA',
      rfc: ' nue010101ab1 ',
      email: '',
      contactoPrincipal: PRINCIPAL,
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ rfc: 'NUE010101AB1', email: null, estatus: 'activo' });
    expect(audit.acciones()).toContain('clientes.crear');

    const dup = await como(SUPERVISOR).post('/clientes', {
      nombreComercial: 'Otro',
      razonSocial: 'Otro SA',
      rfc: 'PUN010101AB1',
      contactoPrincipal: contacto('Otra Persona'),
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.details[0].path).toBe('rfc');
  });

  it('PATCH parcial no reactiva un cliente suspendido y audita solo cambios', async () => {
    clientes.clientes[0].estatus = 'suspendido';
    const res = await como(SUPERVISOR).patch('/clientes/1', { giro: 'Comercial' });
    expect(res.body.data).toMatchObject({ estatus: 'suspendido', giro: 'Comercial' });
    expect(audit.eventos.at(-1)?.datos).toEqual({ antes: { giro: null }, despues: { giro: 'Comercial' } });
  });

  it('cliente de baja: no se edita ni se le agregan contactos/sitios; reactivar lo permite', async () => {
    expect((await como(SUPERVISOR).patch('/clientes/1/baja')).status).toBe(204);
    expect((await como(SUPERVISOR).patch('/clientes/1', { giro: 'X' })).status).toBe(409);
    expect((await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Ana'))).status).toBe(409);
    expect((await como(SUPERVISOR).post('/clientes/1/sitios', sitioNuevo())).status).toBe(409);
    expect((await como(SUPERVISOR).patch('/clientes/1/reactivar')).status).toBe(204);
    expect((await como(SUPERVISOR).patch('/clientes/1', { giro: 'X' })).status).toBe(200);
  });

  it('detalle incluye contactos y sitios; 404 si no existe', async () => {
    await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Laura'));
    await como(SUPERVISOR).post('/clientes/1/sitios', sitioNuevo({ nombre: 'Torre A' }));
    const res = await como(SUPERVISOR).get('/clientes/1');
    expect(res.body.data.contactos).toHaveLength(1);
    expect(res.body.data.sitios).toHaveLength(1);
    expect(res.body.data.totalSitios).toBeUndefined();
    expect((await como(SUPERVISOR).get('/clientes/99')).status).toBe(404);
  });
});

describe('reglas de aviso (F3-09)', () => {
  it('guarda la regla por defecto y descarta excepciones iguales a ella', async () => {
    const res = await como(ADMIN).put('/clientes/1/avisos', {
      porDefecto: 'supervisor',
      porPrioridad: { critica: 'ambos', baja: 'supervisor', media: null },
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ porDefecto: 'supervisor', porPrioridad: { critica: 'ambos' } });
    expect((await como(SUPERVISOR).get('/clientes/1')).body.data.reglasAviso.porPrioridad).toEqual({
      critica: 'ambos',
    });
    expect(audit.acciones()).toContain('clientes.reglas_aviso');
  });

  it('valida destinos y permisos', async () => {
    expect((await como(ADMIN).put('/clientes/1/avisos', { porDefecto: 'nadie' })).status).toBe(400);
    expect((await como(GUARDIA).put('/clientes/1/avisos', { porDefecto: 'ambos' })).status).toBe(403);
  });

  it('el supervisor puede cambiar a quién se avisa (A-101: ya tiene el permiso de accesos); un guardia no (A-30)', async () => {
    const res = await como(SUPERVISOR).put('/clientes/1/avisos', { porDefecto: 'supervisor' });
    expect(res.status).toBe(200);
    expect(clientes.reglas.has(1)).toBe(true);
    clientes.reglas.clear();
    expect((await como(GUARDIA).put('/clientes/1/avisos', { porDefecto: 'supervisor' })).status).toBe(403);
    expect(clientes.reglas.has(1)).toBe(false);
  });
});

describe('acceso del cliente (A-29)', () => {
  const alta = { nombre: 'Marta Ríos', email: 'MARTA@cliente.mx' };

  it('crea el usuario cliente con contraseña temporal y su contacto que recibe avisos', async () => {
    const res = await como(ADMIN).post('/clientes/1/accesos', alta);
    expect(res.status).toBe(201);
    expect(res.body.data.acceso).toMatchObject({ nombre: 'Marta Ríos', email: 'marta@cliente.mx' });
    expect(res.body.data.passwordTemporal).toHaveLength(12);
    const detalle = (await como(ADMIN).get('/clientes/1')).body.data;
    expect(detalle.accesos).toHaveLength(1);
    expect(detalle.contactos).toMatchObject([
      { email: 'marta@cliente.mx', recibeNotificaciones: true, esResponsable: true },
    ]);
    expect(audit.acciones()).toContain('clientes.acceso_crear');
  });

  it('liga a un usuario cliente elegido de la lista, sin contraseña nueva', async () => {
    clientes.usuarios.push({ id: 9, nombre: 'Comunicalo', email: 'comunicalo@platinum.com', rol: ROLES.CLIENTE, clienteId: null, deletedAt: null });
    const res = await como(ADMIN).post('/clientes/1/accesos', { usuarioId: 9 });
    expect(res.status).toBe(201);
    expect(res.body.data.passwordTemporal).toBeNull();
    expect(clientes.usuarios[0].clienteId).toBe(1);
    expect((await como(ADMIN).get('/clientes/1')).body.data.contactos).toMatchObject([
      { email: 'comunicalo@platinum.com', recibeNotificaciones: true },
    ]);
  });

  it('la lista de disponibles solo trae usuarios cliente sin cliente asignado', async () => {
    clientes.usuarios.push(
      { id: 9, nombre: 'Libre', email: 'libre@x.mx', rol: ROLES.CLIENTE, clienteId: null, deletedAt: null },
      { id: 10, nombre: 'Ocupado', email: 'ocupado@x.mx', rol: ROLES.CLIENTE, clienteId: 2, deletedAt: null },
      { id: 11, nombre: 'Sofía', email: 'sofia@x.mx', rol: ROLES.SUPERVISOR, clienteId: null, deletedAt: null },
      { id: 12, nombre: 'De baja', email: 'baja@x.mx', rol: ROLES.CLIENTE, clienteId: null, deletedAt: 'x' },
    );
    const res = await como(ADMIN).get('/clientes/1/accesos/disponibles');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([{ id: 9, nombre: 'Libre', email: 'libre@x.mx' }]);
    expect((await como(GUARDIA).get('/clientes/1/accesos/disponibles')).status).toBe(403);
  });

  it('máximo 2 usuarios activos por cliente', async () => {
    expect((await como(ADMIN).post('/clientes/1/accesos', alta)).status).toBe(201);
    expect((await como(ADMIN).post('/clientes/1/accesos', { nombre: 'Luis', email: 'luis@cliente.mx' })).status).toBe(201);
    const res = await como(ADMIN).post('/clientes/1/accesos', { nombre: 'Ana', email: 'ana@cliente.mx' });
    expect(res.status).toBe(409);
  });

  it('un correo que ya existe no se liga escribiéndolo: se elige de la lista', async () => {
    clientes.usuarios.push({ id: 5, nombre: 'Sofía', email: 'sofia@x.mx', rol: ROLES.SUPERVISOR, clienteId: null, deletedAt: null });
    clientes.usuarios.push({ id: 6, nombre: 'Libre', email: 'libre@x.mx', rol: ROLES.CLIENTE, clienteId: null, deletedAt: null });
    const supervisor = await como(ADMIN).post('/clientes/1/accesos', { nombre: 'Sofía', email: 'sofia@x.mx' });
    expect(supervisor.status).toBe(409);
    expect(supervisor.body.error.message).toContain('no es cliente');
    const cliente = await como(ADMIN).post('/clientes/1/accesos', { nombre: 'Libre', email: 'libre@x.mx' });
    expect(cliente.status).toBe(409);
    expect(cliente.body.error.message).toContain('elígelo de la lista');
    expect(clientes.usuarios.every((u) => u.clienteId === null)).toBe(true);
  });

  it('por id solo se liga a un usuario cliente libre', async () => {
    clientes.usuarios.push({ id: 5, nombre: 'Sofía', email: 'sofia@x.mx', rol: ROLES.SUPERVISOR, clienteId: null, deletedAt: null });
    clientes.usuarios.push({ id: 6, nombre: 'Otro', email: 'otro@x.mx', rol: ROLES.CLIENTE, clienteId: 2, deletedAt: null });
    expect((await como(ADMIN).post('/clientes/1/accesos', { usuarioId: 5 })).status).toBe(404);
    expect((await como(ADMIN).post('/clientes/1/accesos', { usuarioId: 6 })).status).toBe(409);
    expect((await como(ADMIN).post('/clientes/1/accesos', { usuarioId: 99 })).status).toBe(404);
  });

  it('da acceso quien tiene el permiso (administrador y supervisor); un guardia no', async () => {
    expect((await como(GUARDIA).post('/clientes/1/accesos', alta)).status).toBe(403);
    expect((await como(ADMIN).post('/clientes/1/accesos', { nombre: 'X', email: 'no-es-correo' })).status).toBe(400);
  });
});

describe('contactos (F2-03)', () => {
  it('varios contactos por cliente; puesto, teléfono de la empresa y correo son obligatorios', async () => {
    expect((await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Laura'))).status).toBe(201);
    expect((await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Pedro', { celular: '5500000000' }))).status).toBe(201);
    const sinPuesto = await como(SUPERVISOR).post('/clientes/1/contactos', { ...contacto('Ana'), puesto: '' });
    expect(sinPuesto.status).toBe(400);
    expect(sinPuesto.body.error.details[0].path).toBe('puesto');
    const sinTelefono = await como(SUPERVISOR).post('/clientes/1/contactos', { ...contacto('Ana'), telefono: '' });
    expect(sinTelefono.body.error.details[0].path).toBe('telefono');
    const sinCorreo = await como(SUPERVISOR).post('/clientes/1/contactos', { ...contacto('Ana'), email: '' });
    expect(sinCorreo.status).toBe(400);
    expect(sinCorreo.body.error.details[0].path).toBe('email');
    expect(await clientes.listContactos(1)).toHaveLength(2);
  });

  it('no permite editar o borrar un contacto de otro cliente', async () => {
    await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Laura'));
    expect((await como(SUPERVISOR).put('/clientes/2/contactos/1', contacto('Xavier'))).status).toBe(404);
    expect((await como(SUPERVISOR).delete('/clientes/2/contactos/1')).status).toBe(404);
    expect((await como(SUPERVISOR).delete('/clientes/1/contactos/1')).status).toBe(204);
    expect(await clientes.listContactos(1)).toHaveLength(0);
  });
});

describe('sitios (F2-04)', () => {
  it('las coordenadas y al menos un puesto son obligatorios', async () => {
    const c = como(SUPERVISOR);
    const campo = (r: { body: { error: { details: { path: string }[] } } }) => r.body.error.details.map((d) => d.path);
    const lejos = await c.post('/clientes/1/sitios', sitioNuevo({ lat: 200 }));
    expect(lejos.status).toBe(400);
    expect(campo(lejos)).toEqual(['lat']);
    const sinLat = await c.post('/clientes/1/sitios', sitioNuevo({ lat: '' }));
    expect(campo(sinLat)).toEqual(['lat']);
    expect(sinLat.body.error.details[0].message).toBe('Escribe la latitud');
    expect(campo(await c.post('/clientes/1/sitios', { nombre: 'Torre', puestos: [PUESTO] }))).toEqual(['lat', 'lng']);
    const sinPuesto = await c.post('/clientes/1/sitios', { nombre: 'Torre', lat: 19.4, lng: -99.1 });
    expect(sinPuesto.status).toBe(400);
    expect(campo(sinPuesto)[0]).toBe('puestos');
    expect(clientes.sitios).toHaveLength(0);
  });

  it('crea el sitio con su primer puesto (coordenadas como texto o número)', async () => {
    const r = await como(SUPERVISOR).post('/clientes/1/sitios', sitioNuevo({ lat: '19.4', lng: '-99.1' }));
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ nombre: 'Torre', lat: 19.4, lng: -99.1, radioM: 100, direccion: null });
    expect(clientes.puestosCreados).toEqual([PUESTO]);
    expect(audit.acciones()).toContain('clientes.sitio_crear');
  });

  it('el puesto del alta se valida igual que al agregarlo después', async () => {
    const c = como(SUPERVISOR);
    expect((await c.post('/clientes/1/sitios', sitioNuevo({ puestos: [{ ...PUESTO, horas: 30 }] }))).status).toBe(400);
    expect((await c.post('/clientes/1/sitios', sitioNuevo({ puestos: [{ ...PUESTO, horaEntrada: '8am' }] }))).status).toBe(400);
    expect((await c.post('/clientes/1/sitios', sitioNuevo({ puestos: [{ ...PUESTO, presentes: 0 }] }))).status).toBe(400);
  });

  it('crea el sitio con varios puestos (día y noche, tres turnos) y rechaza vacío, repetidos o más de diez (A-105, A-106)', async () => {
    const c = como(SUPERVISOR);
    const dia = { ...PUESTO, nombre: 'Día', horas: 12, presentes: 2 };
    const noche = { ...PUESTO, nombre: 'Noche', horas: 12, horaEntrada: '20:00' };
    expect((await c.post('/clientes/1/sitios', sitioNuevo({ puestos: [] }))).status).toBe(400);
    expect((await c.post('/clientes/1/sitios', sitioNuevo({ puestos: [dia, { ...noche, nombre: 'día' }] }))).status).toBe(400);
    expect((await c.post('/clientes/1/sitios', sitioNuevo({ puestos: Array.from({ length: 11 }, (_, i) => ({ ...noche, nombre: `P${i}` })) }))).status).toBe(400);
    expect(clientes.sitios).toHaveLength(0);
    const r = await c.post('/clientes/1/sitios', sitioNuevo({ puestos: [dia, noche] }));
    expect(r.status).toBe(201);
    expect(clientes.puestosCreados).toEqual([dia, noche]);
  });

  it('la dirección va en campos opcionales y el servidor arma la dirección completa', async () => {
    const c = como(SUPERVISOR);
    const r = await c.post(
      '/clientes/1/sitios',
      sitioNuevo({ calle: 'Reforma', numExterior: '100', numInterior: '4', colonia: 'Juárez', codigoPostal: '06600', municipio: 'Cuauhtémoc', estado: 'Ciudad de México' }),
    );
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ calle: 'Reforma', codigoPostal: '06600', direccion: 'Reforma 100 Int. 4, Col. Juárez, C.P. 06600, Cuauhtémoc, Ciudad de México' });
    const edit = await c.put('/clientes/1/sitios/1', { nombre: 'Torre', lat: 19.4, lng: -99.1, calle: 'Insurgentes', colonia: 'Roma' });
    expect(edit.body.data.direccion).toBe('Insurgentes, Col. Roma');
    expect((await c.post('/clientes/1/sitios', sitioNuevo({ codigoPostal: '123' }))).body.error.details[0].path).toBe('codigoPostal');
    expect((await c.post('/clientes/1/sitios', sitioNuevo({ estado: 'Narnia' }))).body.error.details[0].path).toBe('estado');
  });

  it('al editar también se exigen las coordenadas', async () => {
    const c = como(SUPERVISOR);
    await c.post('/clientes/1/sitios', sitioNuevo());
    const r = await c.put('/clientes/1/sitios/1', { nombre: 'Torre' });
    expect(r.status).toBe(400);
    expect(r.body.error.details.map((d: { path: string }) => d.path)).toEqual(['lat', 'lng']);
  });

  it('da de baja terminando asignaciones', async () => {
    await como(SUPERVISOR).post('/clientes/1/sitios', sitioNuevo());
    expect((await como(SUPERVISOR).patch('/clientes/1/sitios/1/baja')).status).toBe(204);
    expect(clientes.terminados).toEqual([1]);
    expect((await como(SUPERVISOR).put('/clientes/1/sitios/1', sitioNuevo({ nombre: 'Otro' }))).status).toBe(409);
    expect((await como(SUPERVISOR).patch('/clientes/2/sitios/1/reactivar')).status).toBe(404);
    expect((await como(SUPERVISOR).patch('/clientes/1/sitios/1/reactivar')).status).toBe(204);
  });
});

// ---------- Asignaciones ----------
describe('asignación de sitios (F2-05, F2-07)', () => {
  const asignar = (b: object) => como(SUPERVISOR).post('/sitios/1/guardias', b);
  const fija = (b: object = {}) => ({
    usuarioId: 3,
    tipo: 'fija',
    turno: '24x24',
    horaInicio: '08:00',
    desde: HOY,
    ...b,
  });

  it('asigna solo a guardias activos o grupos activos, en sitios activos', async () => {
    const noGuardia = await asignar(fija({ usuarioId: 2 }));
    expect(noGuardia.status).toBe(400);
    expect(noGuardia.body.error.details[0].path).toBe('usuarioId');
    const grupoBaja = await asignar(fija({ usuarioId: undefined, grupoId: 8 }));
    expect(grupoBaja.body.error.details[0].path).toBe('grupoId');

    const ok = await asignar(fija({ turno: '24x24' }));
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ vigente: true, tipo: 'fija', turno: '24x24', hasta: null });
    expect(audit.acciones()).toContain('sitios.asignar');

    const grupo = await asignar(fija({ usuarioId: undefined, grupoId: 7 }));
    expect(grupo.status).toBe(201);
    expect(grupo.body.data.grupo).toMatchObject({ id: 7 });

    sitios.sitio.clienteDeBaja = true;
    expect((await asignar(fija({ desde: '2027-01-01' }))).status).toBe(409);
  });

  it('exige guardia o grupo (no ambos ni ninguno)', async () => {
    expect((await asignar(fija({ usuarioId: undefined }))).status).toBe(400);
    expect((await asignar(fija({ grupoId: 7 }))).body.error.details[0].path).toBe('usuarioId');
  });

  it('reglas por tipo: fija sin fin, temporal con fin; los eventos ya no se crean (A-103)', async () => {
    expect((await asignar(fija({ hasta: '2026-12-31' }))).body.error.details[0].path).toBe('hasta');
    expect((await asignar(fija({ tipo: 'temporal' }))).body.error.details[0].path).toBe('hasta');
    const ev = await asignar({ usuarioId: 3, tipo: 'eventual', desde: '2026-10-20', horaInicio: '18:00', horaFin: '02:00' });
    expect(ev.status).toBe(400);
    expect(ev.body.error.details).toEqual([
      { path: 'tipo', message: 'Los eventos ya no se crean: para cubrir unos días usa una cobertura' },
    ]);
    expect(sitios.asignaciones).toHaveLength(0);
  });

  it('rechaza cruces del mismo guardia o grupo; permite consecutivas', async () => {
    await asignar(fija({ tipo: 'temporal', desde: '2026-10-01', hasta: '2026-10-31' }));
    expect((await asignar(fija({ desde: '2026-10-31' }))).status).toBe(409);
    expect((await asignar(fija({ tipo: 'temporal', desde: '2026-09-01', hasta: '2026-10-01' }))).status).toBe(
      409,
    );
    expect((await asignar(fija({ desde: '2026-11-01' }))).status).toBe(201);
    // Otro destinatario (grupo) en las mismas fechas sí se permite.
    expect((await asignar(fija({ usuarioId: undefined, grupoId: 7, desde: '2026-10-05' }))).status).toBe(201);
  });

  it('terminar o cambiar turno; solo una fija puede quedar sin término', async () => {
    await asignar(fija({ desde: '2026-10-01' }));
    expect((await como(SUPERVISOR).patch('/sitios/1/guardias/1', { hasta: '2026-09-01' })).status).toBe(400);
    const fin = await como(SUPERVISOR).patch('/sitios/1/guardias/1', { hasta: HOY, turno: '12x12' });
    expect(fin.body.data).toMatchObject({ hasta: HOY, turno: '12x12', horaFin: '20:00', vigente: true });
    expect(audit.eventos.at(-1)?.datos).toMatchObject({ antes: { hasta: null }, despues: { hasta: HOY } });
    expect((await como(SUPERVISOR).patch('/sitios/2/guardias/1', { hasta: HOY })).status).toBe(404);

    await asignar(fija({ tipo: 'temporal', desde: '2026-11-01', hasta: '2026-11-30' }));
    expect((await como(SUPERVISOR).patch('/sitios/1/guardias/2', { hasta: null })).status).toBe(400);
  });

  it('guardia: solo /sitios/mios; no puede ver ni asignar', async () => {
    expect((await como(GUARDIA).get('/sitios/mios')).status).toBe(200);
    expect((await como(GUARDIA).get('/sitios/1/guardias')).status).toBe(403);
    expect((await como(GUARDIA).post('/sitios/1/guardias', {})).status).toBe(403);
  });
});

describe('utilidades', () => {
  it('hoyISO usa la zona del negocio', () => {
    const casiMedianocheUTC = new Date('2026-10-13T03:30:00Z'); // 21:30 del 12 en CDMX
    expect(hoyISO('America/Mexico_City', casiMedianocheUTC)).toBe('2026-10-12');
    expect(hoyISO('UTC', casiMedianocheUTC)).toBe('2026-10-13');
  });

  it('calcularCambios ignora undefined y valores iguales', () => {
    expect(calcularCambios({ a: 1, b: 'x', c: null }, { a: 1, b: 'y', c: undefined })).toEqual({
      antes: { b: 'x' },
      despues: { b: 'y' },
      hayCambios: true,
    });
  });
});

describe('horario del turno y avisos al guardia (DA-32, DA-34)', () => {
  const asignar = (b: object) => como(SUPERVISOR).post('/sitios/1/guardias', b);
  const base = { usuarioId: 3, tipo: 'fija', desde: '2026-10-22' };

  it('fija/temporal exigen turno de 24 o 12 h y hora de entrada; la salida se calcula', async () => {
    const sin = await asignar({ ...base, turno: 'diurno' });
    expect(sin.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'horaInicio',
      'turno',
    ]);
    const t24 = await asignar({ ...base, turno: '24x24', horaInicio: '08:00' });
    expect(t24.body.data).toMatchObject({ turno: '24x24', horaInicio: '08:00', horaFin: '08:00' });
    const t12 = await asignar({
      ...base,
      usuarioId: undefined,
      grupoId: 7,
      turno: '12x12',
      horaInicio: '20:00',
    });
    expect(t12.body.data).toMatchObject({ turno: '12x12', horaInicio: '20:00', horaFin: '08:00' });
  });

  it('avisa al guardia o a los integrantes del grupo al asignar y al cambiar el horario', async () => {
    await asignar({ ...base, turno: '24x24', horaInicio: '08:00' });
    expect(avisos[0]).toEqual({
      usuarioIds: [3],
      tipo: 'asignacion',
      mensaje: 'Te asignaron a Torre Norte: Turno de 24 h · entrada 8:00 a.m. · desde el 22 oct',
    });
    await asignar({ ...base, usuarioId: undefined, grupoId: 7, turno: '12x12', horaInicio: '19:30' });
    expect(avisos[1]).toMatchObject({
      usuarioIds: [3, 4],
      mensaje:
        'Tu grupo Grupo fue asignado a Torre Norte: Turno de 12 h · entrada 7:30 p.m. · desde el 22 oct',
    });

    await como(SUPERVISOR).patch('/sitios/1/guardias/1', { horaInicio: '07:00' });
    expect(avisos[2].mensaje).toBe(
      'Tu asignación en Torre Norte: nuevo horario: Turno de 24 h · entrada 7:00 a.m.',
    );
    expect(sitios.asignaciones[0]).toMatchObject({ horaInicio: '07:00', horaFin: '07:00' });
  });
});

describe('portal del cliente: sus guardias y avisos de cambios (A-38)', () => {
  const CLIENTE = signAccessToken({
    id: 20,
    email: 'c@x.mx',
    rol: ROLES.CLIENTE,
    permisos: PERMISOS_POR_ROL[ROLES.CLIENTE],
    clienteId: 1,
  });
  const asignarGuardia = (b: object) => como(SUPERVISOR).post('/sitios/1/guardias', { tipo: 'fija', ...b });
  const fila = (o: Partial<SitioDelClienteRow['guardias'][number]>): SitioDelClienteRow['guardias'][number] => ({
    id: 3,
    nombre: 'Gabriel',
    fotoClave: null,
    tipo: 'fija',
    turno: '24x24',
    horaInicio: '08:00',
    horaFin: '08:00',
    horas: 24,
    dias: UNO_Y_UNO,
    desde: '2026-01-01',
    hasta: null,
    grupo: null,
    cobertura: false,
    ...o,
  });

  it('el cliente ve los guardias de sus sitios con datos básicos, foto firmada, próximos y coberturas', async () => {
    sitios.sitiosCliente = [
      {
        id: 1,
        nombre: 'Torre Norte',
        guardias: [
          fila({ id: 9, nombre: 'Zoe', fotoClave: 'rostros/a.jpg', desde: HOY, cobertura: false }),
          fila({ id: 3, nombre: 'Gabriel' }),
          fila({ id: 3, nombre: 'Gabriel' }),
          fila({ id: 5, nombre: 'Lucía', desde: '2999-01-01' }),
          fila({ id: 6, nombre: 'Rosa', cobertura: true, desde: HOY, hasta: HOY }),
        ],
      },
    ];
    const res = await como(CLIENTE).get('/sitios/del-cliente');
    expect(res.status).toBe(200);
    const [sitio] = res.body.data;
    expect(sitio.nombre).toBe('Torre Norte');
    // Sin repetir a Gabriel; los que ya están primero (por nombre) y los próximos al final.
    expect(sitio.guardias.map((g: { nombre: string }) => g.nombre)).toEqual(['Gabriel', 'Rosa', 'Zoe', 'Lucía']);
    const por = (n: string) => sitio.guardias.find((g: { nombre: string }) => g.nombre === n);
    expect(por('Zoe')).toMatchObject({ nuevo: true, programada: false });
    expect(por('Zoe').foto).toMatch(/^\/api\/archivos\/rostros\/a\.jpg\?exp=\d+&sig=/);
    expect(por('Gabriel').foto).toBeNull();
    expect(por('Lucía')).toMatchObject({ programada: true, nuevo: false });
    expect(por('Rosa')).toMatchObject({ cobertura: true, nuevo: false });
    // Nada de contacto ni de rostro: solo lo básico.
    expect(Object.keys(por('Zoe')).sort()).not.toContain('email');
    expect(JSON.stringify(res.body)).not.toMatch(/telefono|email|fotoClave/);
  });

  it('solo el rol cliente lo ve', async () => {
    // Ni el admin ni el super admin entran al portal del cliente: es una herramienta del puesto, no un nivel de acceso.
    expect((await como(ADMIN).get('/sitios/del-cliente')).status).toBe(403);
    expect((await como(SUPERVISOR).get('/sitios/del-cliente')).status).toBe(403);
    expect((await request(app).get('/api/sitios/del-cliente')).status).toBe(401);
  });

  it('el cliente recibe aviso cuando asignan, cambian o quitan a un guardia de su sitio', async () => {
    sitios.clienteUsuarios = [20, 21];
    await asignarGuardia({ usuarioId: 3, turno: '24x24', horaInicio: '08:00', desde: HOY });
    const alta = avisos.find((a) => a.usuarioIds.join() === '20,21');
    expect(alta).toMatchObject({
      tipo: 'asignacion',
      mensaje: expect.stringContaining('G fue asignado a Torre Norte'),
    });
    await como(SUPERVISOR).patch('/sitios/1/guardias/1', { horaInicio: '07:00' });
    expect(avisos.filter((a) => a.usuarioIds.join() === '20,21').at(-1)?.mensaje).toContain('G en Torre Norte');
    expect((await como(ADMIN).delete('/sitios/1/guardias/1')).status).toBe(204);
    expect(avisos.filter((a) => a.usuarioIds.join() === '20,21').at(-1)?.mensaje).toBe(
      'G ya no está asignado a Torre Norte',
    );
  });

  it('sin usuarios del portal no se manda ningún aviso al cliente', async () => {
    sitios.clienteUsuarios = [];
    await asignarGuardia({ usuarioId: 3, turno: '24x24', horaInicio: '08:00', desde: HOY });
    expect(avisos.every((a) => a.mensaje.startsWith('Te asignaron'))).toBe(true);
  });
});

describe('turnos del catálogo en el sitio: asignar en lote (DA-37)', () => {
  const asignarTurno = (b: object) => como(SUPERVISOR).post('/sitios/1/turnos', b);

  it('asigna un turno a varios guardias (Día A / Día B), copia horas y días y avisa a cada uno', async () => {
    const res = await asignarTurno({
      turnoId: 1,
      guardias: [
        { usuarioId: 3, desde: '2026-10-12' },
        { usuarioId: 4, desde: '2026-10-13' },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toMatchObject({
      tipo: 'fija',
      horas: 24,
      dias: UNO_Y_UNO,
      horaInicio: '08:00',
      horaFin: '08:00',
      turnoCatalogo: { id: 1, nombre: '24 h · 8:00' },
      guardia: { id: 3 },
    });
    expect(avisos).toEqual([
      {
        usuarioIds: [3],
        tipo: 'asignacion',
        mensaje: 'Te asignaron a Torre Norte: 24 h · entrada 8:00 a.m. (un día sí, uno no) · desde el 12 oct',
      },
      expect.objectContaining({ usuarioIds: [4] }),
    ]);
    expect(audit.acciones().filter((a) => a === 'sitios.asignar')).toHaveLength(2);
  });

  it('liga la asignación al puesto elegido; sin elegir, al primero del sitio; uno ajeno se rechaza (A-102)', async () => {
    await asignarTurno({ turnoId: 1, guardias: [{ usuarioId: 3, desde: '2026-10-12' }] });
    expect(sitios.asignaciones[0].puestoId).toBe(10);
    await asignarTurno({ turnoId: 1, puestoId: 11, guardias: [{ usuarioId: 4, desde: '2026-10-13' }] });
    expect(sitios.asignaciones[1].puestoId).toBe(11);
    const ajeno = await asignarTurno({ turnoId: 1, puestoId: 99, guardias: [{ usuarioId: 3, desde: '2026-10-20' }] });
    expect(ajeno.status).toBe(400);
    expect(ajeno.body.error.details).toEqual([{ path: 'puestoId', message: 'Elige un puesto de este sitio' }]);
  });

  it('a un grupo: avisa a sus integrantes; con fecha de fin queda temporal', async () => {
    const res = await asignarTurno({ turnoId: 2, hasta: '2026-12-31', grupos: [{ grupoId: 7, desde: HOY }] });
    expect(res.body.data[0]).toMatchObject({
      tipo: 'temporal',
      horaInicio: '20:00',
      horaFin: '08:00',
      grupo: { id: 7 },
    });
    expect(avisos[0]).toMatchObject({
      usuarioIds: [3, 4],
      mensaje:
        'Tu grupo Nocturno Norte fue asignado a Torre Norte: 12 h · entrada 8:00 p.m. (todos los días) · desde el 12 oct',
    });
  });

  it('mismo sitio y mismo horario: pasa al grupo sin cambiarle nada (sin aviso de horario)', async () => {
    await asignarTurno({ turnoId: 4, guardias: [{ usuarioId: 3, desde: HOY }] });
    avisos.length = 0;
    const res = await asignarTurno({ turnoId: 4, grupos: [{ grupoId: 7, desde: HOY }] });
    expect(res.status).toBe(201);
    // Su asignación individual se reemplaza por la del grupo.
    expect(sitios.asignaciones.map((a) => [a.usuarioId ?? null, a.grupoId ?? null])).toEqual([[null, 7]]);
    // Solo Lucía (a quien sí le cambia) recibe el aviso de su nuevo horario.
    expect(avisos.map((a) => a.usuarioIds)).toEqual([[4]]);
  });

  it('mismo sitio y otro horario: hay que elegir cambiarlo; con "reemplazar" su turno anterior termina un día antes', async () => {
    await asignarTurno({ turnoId: 2, guardias: [{ usuarioId: 3, desde: HOY }] });
    const sinElegir = await asignarTurno({ turnoId: 4, grupos: [{ grupoId: 7, desde: '2026-10-14' }] });
    expect(sinElegir.status).toBe(409);
    expect(sinElegir.body.error.message).toBe(
      'Gabriel (de Grupo Nocturno Norte) ya tiene otro horario en este sitio (12 h noche). Elige si lo cambias a este horario.',
    );
    avisos.length = 0;
    const res = await asignarTurno({
      turnoId: 4,
      grupos: [{ grupoId: 7, desde: '2026-10-14' }],
      reemplazar: [3],
    });
    expect(res.status).toBe(201);
    expect(sitios.asignaciones[0]).toMatchObject({
      usuarioId: 3,
      hasta: '2026-10-13',
      vigenteHasta: '2026-10-13',
    });
    // Los dos reciben su nuevo horario (a Gabriel le cambia de noche a día).
    expect(avisos[0].usuarioIds).toEqual([3, 4]);
    expect(audit.acciones()).toContain('sitios.reasignar');
  });

  it('otro sitio: solo se rechaza si los horarios se enciman', async () => {
    sitios.asignaciones.push({
      id: 50,
      sitioId: 2,
      usuarioId: 3,
      tipo: 'fija',
      turnoId: 2,
      horas: 12,
      dias: DIARIO,
      horaInicio: '20:00',
      horaFin: '08:00',
      desde: HOY,
      hasta: null,
      vigenteHasta: null,
    });
    // 12 h de día (8 a 20) no se encima con su noche en Plaza Sur.
    expect((await asignarTurno({ turnoId: 4, guardias: [{ usuarioId: 3, desde: HOY }] })).status).toBe(201);
    // 24 h sí.
    const cruce = await asignarTurno({
      turnoId: 1,
      guardias: [{ usuarioId: 4, desde: HOY }],
      grupos: [{ grupoId: 7, desde: '2026-10-13' }],
    });
    expect(cruce.status).toBe(409);
    expect(cruce.body.error.message).toMatch(/Gabriel \(de Grupo Nocturno Norte\)/);
  });

  it('ya está en este turno: no se duplica', async () => {
    await asignarTurno({ turnoId: 1, guardias: [{ usuarioId: 3, desde: HOY }] });
    const res = await asignarTurno({ turnoId: 1, guardias: [{ usuarioId: 3, desde: HOY }] });
    expect(res.body.error.message).toBe('Gabriel ya está en este turno');
  });

  it('valida: turno activo y al menos un guardia o grupo', async () => {
    expect((await asignarTurno({ turnoId: 3, guardias: [{ usuarioId: 3, desde: HOY }] })).status).toBe(400);
    const vacio = await asignarTurno({ turnoId: 1 });
    expect(vacio.body.error.details[0]).toMatchObject({ path: 'guardias' });
    expect((await asignarTurno({ turnoId: 1, guardias: [{ usuarioId: 2, desde: HOY }] })).status).toBe(400);
  });

  it('cancelar una asignación que aún no empieza (avisa); la que ya empezó se termina', async () => {
    await asignarTurno({ turnoId: 1, guardias: [{ usuarioId: 3, desde: '2026-10-20' }] });
    await asignarTurno({ turnoId: 1, guardias: [{ usuarioId: 4, desde: HOY }] });
    avisos.length = 0;
    expect((await como(SUPERVISOR).delete('/sitios/1/guardias/1')).status).toBe(204);
    expect(sitios.asignaciones.map((a) => a.id)).toEqual([2]);
    expect(avisos[0]).toEqual({
      usuarioIds: [3],
      tipo: 'asignacion',
      mensaje: 'Se canceló tu asignación en Torre Norte que empezaba el 20 oct',
    });
    expect((await como(SUPERVISOR).delete('/sitios/1/guardias/2')).status).toBe(409);
  });

  it('supervisor del sitio: se asigna, se cambia y se avisa a ambos (DA-45)', async () => {
    sitios.sitio.supervisorId = null;
    expect((await como(SUPERVISOR).get('/sitios/supervisores')).body.data).toEqual([
      { id: 2, nombre: 'Sofía', email: '2@x.mx', sitios: 0 },
    ]);
    expect((await como(ADMIN).put('/sitios/1/supervisor', { supervisorId: 3 })).status).toBe(400);
    expect((await como(ADMIN).put('/sitios/1/supervisor', { supervisorId: 2 })).status).toBe(204);
    expect(sitios.sitio.supervisorId).toBe(2);
    expect(avisos).toEqual([
      expect.objectContaining({
        usuarioIds: [2],
        mensaje: expect.stringMatching(/^Ahora supervisas Torre Norte/),
      }),
    ]);
    avisos.length = 0;
    await como(ADMIN).put('/sitios/1/supervisor', { supervisorId: null });
    expect(avisos).toEqual([
      expect.objectContaining({ usuarioIds: [2], mensaje: 'Ya no supervisas Torre Norte' }),
    ]);
    expect(audit.acciones().filter((a) => a === 'sitios.supervisor')).toHaveLength(2);
  });

  it('un administrador también puede ser el responsable de un sitio (A-141)', async () => {
    sitios.guardias.push({ id: 9, nombre: 'Zamora', rol: ROLES.ADMIN, deletedAt: null, propietarioId: 7 });
    expect((await como(ADMIN).put('/sitios/1/supervisor', { supervisorId: 9 })).status).toBe(204);
    expect(sitios.sitio.supervisorId).toBe(9);
    expect(avisos).toContainEqual(expect.objectContaining({ usuarioIds: [9], mensaje: expect.stringMatching(/^Ahora supervisas Torre Norte/) }));
    // Un guardia sigue sin poder ser responsable.
    expect((await como(ADMIN).put('/sitios/1/supervisor', { supervisorId: 3 })).status).toBe(400);
  });

  it('el admin elimina al momento una asignación que ya empezó (aunque termine hoy) y avisa', async () => {
    await asignarTurno({ turnoId: 1, guardias: [{ usuarioId: 3, desde: '2026-10-01' }] });
    await como(SUPERVISOR).patch('/sitios/1/guardias/1', { hasta: HOY });
    avisos.length = 0;
    expect((await como(ADMIN).delete('/sitios/1/guardias/1')).status).toBe(204);
    expect(sitios.asignaciones).toEqual([]);
    expect(avisos).toEqual([
      { usuarioIds: [3], tipo: 'asignacion', mensaje: 'Ya no estás asignado a Torre Norte' },
    ]);
    expect(audit.acciones()).toContain('sitios.eliminar_asignacion');
    expect(bitacora.map((e) => [e.tipo, e.usuarioIds, e.detalle])).toEqual([
      ['asignacion', [3], expect.stringMatching(/^Asignado a Torre Norte: /)],
      ['asignacion_fin', [3], expect.stringMatching(/^Su asignación en Torre Norte termina el /)],
      ['asignacion_fin', [3], 'Lo quitaron de Torre Norte'],
    ]);
    expect(bitacora[2].actorId).toBe(1);
  });

  it('al quitar el turno a quien tiene la jornada abierta, se le dice que cheque su salida y quien lo quita se entera (A-151)', async () => {
    await asignarTurno({ turnoId: 1, guardias: [{ usuarioId: 3, desde: '2026-10-01' }] });
    await como(SUPERVISOR).patch('/sitios/1/guardias/1', { hasta: HOY });
    sitios.abiertas = [{ id: 3, nombre: 'Gabriel' }];
    avisos.length = 0;
    expect((await como(ADMIN).delete('/sitios/1/guardias/1')).status).toBe(204);
    expect(avisos).toHaveLength(2);
    expect(avisos[0]).toMatchObject({ usuarioIds: [3], tipo: 'asignacion' });
    expect(avisos[0].mensaje).toContain('Ya no estás asignado a Torre Norte');
    expect(avisos[0].mensaje).toContain('checa tu salida para cerrar tu jornada');
    expect(avisos[1]).toMatchObject({ usuarioIds: [1], tipo: 'asignacion' });
    expect(avisos[1].mensaje).toContain('Gabriel tenía la jornada abierta en Torre Norte');
  });

  it('elegir un turno del catálogo para una asignación anterior copia su horario y avisa', async () => {
    await como(SUPERVISOR).post('/sitios/1/guardias', {
      usuarioId: 3,
      tipo: 'fija',
      turno: '24x24',
      horaInicio: '09:00',
      desde: HOY,
    });
    avisos.length = 0;
    const res = await como(SUPERVISOR).patch('/sitios/1/guardias/1', { turnoId: 2 });
    expect(res.body.data).toMatchObject({
      turno: null,
      horas: 12,
      dias: DIARIO,
      horaInicio: '20:00',
      horaFin: '08:00',
      turnoCatalogo: { id: 2 },
    });
    expect(avisos[0].mensaje).toBe(
      'Tu asignación en Torre Norte: nuevo horario: 12 h · entrada 8:00 p.m. (todos los días)',
    );
  });

  it('guardias disponibles: con lo que ya tienen asignado; el guardia no puede verlos', async () => {
    await asignarTurno({ turnoId: 1, guardias: [{ usuarioId: 3, desde: HOY }] });
    const res = await como(SUPERVISOR).get('/sitios/guardias-disponibles');
    expect(res.body.data.map((g: { nombre: string }) => g.nombre)).toEqual(['Gabriel', 'Lucía', 'Guardia de otro admin']);
    expect(res.body.data[0].asignaciones[0]).toMatchObject({
      sitio: { nombre: 'Torre Norte' },
      turnoNombre: '24 h · 8:00',
      turnoId: 1,
    });
    expect(res.body.data[1].asignaciones).toEqual([]);
    expect((await como(GUARDIA).get('/sitios/guardias-disponibles')).status).toBe(403);
  });
});

// ---------- Carteras de los admin (A-65) ----------
describe('clientes: administradores sin carteras (A-65, A-150)', () => {
  // Los dos de siempre son del admin 7. Admin A = 10 y admin B = 11 tienen uno cada uno; hay uno sin dueño.
  const A = tokenDe(10, ROLES.ADMIN);
  const B = tokenDe(11, ROLES.ADMIN);

  beforeEach(async () => {
    await clientes.create({ nombreComercial: 'Cliente de A', razonSocial: 'A SA', estatus: 'activo', propietarioId: 10 });
    await clientes.create({ nombreComercial: 'Cliente de B', razonSocial: 'B SA', estatus: 'activo', propietarioId: 11 });
    await clientes.create({ nombreComercial: 'Sin dueño', razonSocial: 'S SA', estatus: 'activo' });
  });

  const nombres = (res: request.Response) => res.body.data.items.map((c: { nombreComercial: string }) => c.nombreComercial).sort();

  it('todos los administradores ven todos los clientes y pueden filtrar por dueño o sin asignar (A-150)', async () => {
    expect((await como(A).get('/clientes')).body.data.total).toBe(5);
    expect((await como(B).get('/clientes')).body.data.total).toBe(5);
    expect((await como(ADMIN).get('/clientes')).body.data.total).toBe(5);
    expect(nombres(await como(ADMIN).get('/clientes?propietarioId=10'))).toEqual(['Cliente de A']);
    expect(nombres(await como(ADMIN).get('/clientes?sinAsignar=true'))).toEqual(['Sin dueño']);
    expect(nombres(await como(A).get('/clientes?propietarioId=11'))).toEqual(['Cliente de B']);
  });

  it('un supervisor ve los clientes de sus sitios y los nuevos sin sitios, no por dueño (A-163)', async () => {
    // El cliente de A (3) y el de B (4) ya tienen sitio; el supervisor 2 supervisa el de A. «Sin dueño» (5) aún no tiene sitios.
    const sitio = (clienteId: number, supervisorId: number) =>
      clientes.sitios.push({ id: 100 + clienteId, clienteId, nombre: `Sitio ${clienteId}`, deletedAt: null, supervisor: { id: supervisorId, nombre: `Sup ${supervisorId}` } } as never);
    sitio(3, 2);
    sitio(4, 9);
    const sup = tokenDe(2, ROLES.SUPERVISOR, { propietarioId: 11 });
    const vistos = nombres(await como(sup).get('/clientes'));
    expect(vistos).toContain('Cliente de A');
    expect(vistos).toContain('Sin dueño');
    expect(vistos).not.toContain('Cliente de B');
    expect((await como(sup).get('/clientes/3')).status).toBe(200);
    expect((await como(sup).get('/clientes/4')).status).toBe(404);
    // Sin importar de qué administrador sea.
    const sinAdmin = tokenDe(2, ROLES.SUPERVISOR);
    expect(nombres(await como(sinAdmin).get('/clientes'))).toEqual(vistos);
  });

  it('con «Cobertura de todos los sitios» un supervisor ve todos los clientes y sitios, pero solo cambia los suyos (A-222)', async () => {
    const sitio = (clienteId: number, supervisorId: number) =>
      clientes.sitios.push({ id: 100 + clienteId, clienteId, nombre: `Sitio ${clienteId}`, deletedAt: null, supervisor: { id: supervisorId, nombre: `Sup ${supervisorId}` } } as never);
    sitio(3, 2);
    sitio(4, 9);
    const coordina = signAccessToken({
      id: 2,
      email: 'u2@x.mx',
      rol: ROLES.SUPERVISOR,
      permisos: [...PERMISOS_POR_ROL[ROLES.SUPERVISOR], PERMISOS.COBERTURAS_TODOS_LOS_SITIOS],
      propietarioId: 11,
    });
    // Lo ve todo, también el cliente de otro supervisor.
    expect(nombres(await como(coordina).get('/clientes'))).toContain('Cliente de B');
    expect((await como(coordina).get('/clientes/4')).status).toBe(200);
    // Los datos solo los cambia quien supervisa el cliente (o un administrador).
    const ajeno = await como(coordina).patch('/clientes/4', { nombreComercial: 'Cambiado' });
    expect(ajeno.status).toBe(403);
    expect(ajeno.body.error.message).toContain('solo los cambia su supervisor');
    expect((await como(coordina).post('/clientes/4/sitios', sitioNuevo())).status).toBe(403);
    expect((await como(coordina).patch('/clientes/3', { nombreComercial: 'Propio' })).status).toBe(200);
    // Sin el permiso sigue como antes: el cliente de otro supervisor no existe para él.
    const normal = tokenDe(2, ROLES.SUPERVISOR, { propietarioId: 11 });
    expect(nombres(await como(normal).get('/clientes'))).not.toContain('Cliente de B');
    expect((await como(normal).get('/clientes/4')).status).toBe(404);
    expect((await como(normal).patch('/clientes/4', { nombreComercial: 'Cambiado' })).status).toBe(404);
  });

  it('con «Cobertura de todos los sitios» arma puestos y guardias de cualquier sitio, pero no cambia su supervisor (A-222)', async () => {
    sitios.sitio.supervisorId = 9; // el sitio 1 es de otro supervisor
    sitios.guardiasPendientes = async () => [];
    const coordina = signAccessToken({
      id: 2,
      email: 'u2@x.mx',
      rol: ROLES.SUPERVISOR,
      permisos: [...PERMISOS_POR_ROL[ROLES.SUPERVISOR], PERMISOS.COBERTURAS_TODOS_LOS_SITIOS],
    });
    expect((await como(coordina).get('/sitios/1/pendientes')).status).toBe(200);
    // Sin el permiso, un sitio de otro supervisor no existe para él.
    expect((await como(SUPERVISOR).get('/sitios/1/pendientes')).status).toBe(404);
    // Cambiar quién supervisa un sitio sigue siendo de su supervisor o de un administrador.
    expect((await como(coordina).put('/sitios/1/supervisor', { supervisorId: 2 })).status).toBe(404);
  });

  it('un administrador ve y administra también el cliente de otro administrador o sin dueño (A-150)', async () => {
    // 3 = de A, 4 = de B, 5 = sin dueño.
    for (const id of [3, 4, 5]) {
      expect((await como(A).get(`/clientes/${id}`)).status).toBe(200);
      expect((await como(A).patch(`/clientes/${id}`, { nombreComercial: 'Nombre nuevo' })).status).toBe(200);
    }
    expect((await como(ADMIN).get('/clientes/4')).status).toBe(200);
  });

  it('lo que crea un admin queda a su nombre y todos lo ven; un supervisor crea para el admin de su cartera (A-150)', async () => {
    const nuevo = { nombreComercial: 'Nuevo de A', razonSocial: 'Nuevo SA', contactoPrincipal: contacto('Nuevo Uno') };
    const res = await como(A).post('/clientes', nuevo);
    expect(res.status).toBe(201);
    expect(res.body.data.propietario).toEqual({ id: 10, nombre: 'Admin 10' });
    expect(nombres(await como(B).get('/clientes'))).toContain('Nuevo de A');

    const supDeB = tokenDe(2, ROLES.SUPERVISOR, { propietarioId: 11 });
    const delSup = await como(supDeB).post('/clientes', {
      nombreComercial: 'Del sup',
      razonSocial: 'Sup SA',
      contactoPrincipal: contacto('Sup Uno'),
    });
    expect(delSup.body.data.propietario).toEqual({ id: 11, nombre: 'Admin 11' });
    expect(nombres(await como(B).get('/clientes'))).toContain('Del sup');
    expect(nombres(await como(A).get('/clientes'))).toContain('Del sup');
  });

  it('el acceso nuevo de un cliente queda del mismo dueño que el cliente', async () => {
    const res = await como(A).post('/clientes/3/accesos', { nombre: 'Ana', email: 'ana@cliente.mx' });
    expect(res.status).toBe(201);
    const creado = clientes.usuarios.find((u) => u.email === 'ana@cliente.mx') as { propietarioId?: number | null };
    expect(creado.propietarioId).toBe(10);
  });
});

describe('sitios: administradores sin carteras (A-65, A-150)', () => {
  // El cliente del sitio 1 es del admin 7; el guardia 5 es del admin 11.
  const A7 = tokenDe(7, ROLES.ADMIN);
  const A10 = tokenDe(10, ROLES.ADMIN);

  it('un administrador ve y toca también los sitios de los clientes de otro (A-150)', async () => {
    expect((await como(A7).get('/sitios/1/guardias')).status).toBe(200);
    expect((await como(A10).get('/sitios/1/guardias')).status).toBe(200);
    expect((await como(A10).put('/sitios/1/supervisor', { supervisorId: 2 })).status).toBe(204);
    expect((await como(ADMIN).get('/sitios/1/guardias')).status).toBe(200);
  });

  it('el supervisor del sitio sigue viéndolo aunque el cliente sea de otro admin', async () => {
    sitios.duenoDelCliente = 99;
    sitios.sitio.supervisorId = 2;
    expect((await como(SUPERVISOR).get('/sitios/1/guardias')).status).toBe(200);
    sitios.sitio.supervisorId = null;
    expect((await como(SUPERVISOR).get('/sitios/1/guardias')).status).toBe(404);
  });

  it('las listas para elegir traen a todos los guardias y supervisores, de cualquier administrador (A-150)', async () => {
    for (const token of [A7, A10, ADMIN]) {
      const guardias = (await como(token).get('/sitios/guardias-disponibles')).body.data.map((g: { id: number }) => g.id).sort();
      expect(guardias).toEqual([3, 4, 5]);
      expect((await como(token).get('/sitios/supervisores')).body.data.map((s: { id: number }) => s.id)).toEqual([2]);
    }
  });

  it('deja asignar a un guardia o supervisor que es de otro administrador, pero no a quien no es de ese rol (A-150)', async () => {
    const otroGuardia = await como(A7).post('/sitios/1/guardias', { tipo: 'fija', usuarioId: 5, turno: '24x24', horaInicio: '08:00', desde: HOY });
    expect(otroGuardia.status).toBe(201);
    sitios.guardias.push({ id: 6, nombre: 'Sup ajeno', rol: ROLES.SUPERVISOR, deletedAt: null, propietarioId: 11 });
    expect((await como(A7).put('/sitios/1/supervisor', { supervisorId: 6 })).status).toBe(204);
    // Un guardia no puede ser responsable del sitio.
    expect((await como(A7).put('/sitios/1/supervisor', { supervisorId: 3 })).status).toBe(400);
  });
});

describe('contactos con acceso a la intranet (A-101)', () => {
  const principal = (extra: object = {}) =>
    como(SUPERVISOR).post('/clientes', { nombreComercial: 'Cliente Nuevo', razonSocial: 'Nuevo SA', contactoPrincipal: PRINCIPAL, ...extra });
  const accesosActivos = () => clientes.usuarios.filter((u) => u.clienteId !== null && !u.deletedAt);

  it('un cliente nace con su contacto principal, que tiene acceso y contraseña temporal', async () => {
    const r = await principal();
    expect(r.status).toBe(201);
    expect(r.body.data.passwordTemporal).toHaveLength(12);
    expect(r.body.data.acceso).toMatchObject({ nombre: 'Ana Principal', email: 'ana.principal@cliente.mx' });
    const detalle = (await como(SUPERVISOR).get(`/clientes/${r.body.data.id}`)).body.data;
    expect(detalle.contactos).toMatchObject([
      { nombre: 'Ana Principal', puesto: 'Gerente', esResponsable: true, acceso: { activo: true } },
    ]);
  });

  it('sin contacto principal o con datos incompletos no se crea el cliente', async () => {
    const sin = await como(SUPERVISOR).post('/clientes', { nombreComercial: 'X', razonSocial: 'X SA' });
    expect(sin.status).toBe(400);
    const incompleto = await principal({ contactoPrincipal: { nombre: 'Ana', email: 'a@x.mx' } });
    expect(incompleto.status).toBe(400);
    expect(clientes.clientes).toHaveLength(2);
  });

  it('si el correo del principal ya es de otra cuenta, avisa en ese campo y no crea nada', async () => {
    clientes.usuarios.push({ id: 5, nombre: 'Sofía', email: 'ana.principal@cliente.mx', rol: ROLES.SUPERVISOR, clienteId: null, deletedAt: null });
    const r = await principal();
    expect(r.status).toBe(409);
    expect(r.body.error.details[0].path).toBe('contactoPrincipal.email');
    expect(clientes.clientes).toHaveLength(2);
  });

  it('cuando un supervisor crea un cliente, todos los administradores reciben un aviso (A-150)', async () => {
    await principal();
    const aviso = avisosClientes.find((a) => a.usuarioIds.includes(7));
    expect(aviso?.usuarioIds).toEqual([7, 10, 11]);
    expect(aviso?.mensaje).toContain('Cliente Nuevo');
    expect(aviso?.mensaje).toContain('Usuario 2');
  });

  it('un guardia no crea clientes ni da acceso', async () => {
    expect((await como(GUARDIA).post('/clientes', { nombreComercial: 'X', razonSocial: 'X SA', contactoPrincipal: PRINCIPAL })).status).toBe(403);
    expect((await como(GUARDIA).post('/clientes/1/contactos/1/acceso')).status).toBe(403);
  });

  it('un contacto nuevo puede nacer con acceso (hasta 2) o solo como respaldo', async () => {
    const uno = await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Laura', { conAcceso: true }));
    expect(uno.status).toBe(201);
    expect(uno.body.data.passwordTemporal).toHaveLength(12);
    expect(uno.body.data).toMatchObject({ esResponsable: true, acceso: { activo: true } });
    const respaldo = await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Pedro'));
    expect(respaldo.body.data).toMatchObject({ esResponsable: false, acceso: null, passwordTemporal: null });
    expect((await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Marta', { conAcceso: true }))).status).toBe(201);
    const tercero = await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Luis', { conAcceso: true }));
    expect(tercero.status).toBe(409);
    expect(accesosActivos()).toHaveLength(2);
  });

  it('darle acceso a un contacto de respaldo, y quitarlo sin dejar al cliente sin acceso', async () => {
    await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Laura', { conAcceso: true }));
    await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Pedro'));
    // Laura es el único acceso: no se puede quitar.
    const ultimo = await como(SUPERVISOR).delete('/clientes/1/contactos/1/acceso');
    expect(ultimo.status).toBe(409);
    expect(ultimo.body.error.message).toContain('al menos un contacto con acceso');
    // Pedro recibe acceso; ahora sí se le puede quitar a Laura.
    const da = await como(SUPERVISOR).post('/clientes/1/contactos/2/acceso');
    expect(da.status).toBe(201);
    expect(da.body.data.passwordTemporal).toHaveLength(12);
    expect(da.body.data.acceso.activo).toBe(true);
    const quita = await como(SUPERVISOR).delete('/clientes/1/contactos/1/acceso');
    expect(quita.status).toBe(200);
    expect(quita.body.data.acceso.activo).toBe(false);
    expect(audit.acciones()).toContain('clientes.acceso_quitar');
  });

  it('volver a dar acceso reactiva la misma cuenta con contraseña nueva', async () => {
    await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Laura', { conAcceso: true }));
    await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Pedro', { conAcceso: true }));
    await como(SUPERVISOR).delete('/clientes/1/contactos/1/acceso');
    const antes = clientes.usuarios.length;
    const otra = await como(SUPERVISOR).post('/clientes/1/contactos/1/acceso');
    expect(otra.status).toBe(201);
    expect(otra.body.data.acceso.activo).toBe(true);
    expect(clientes.usuarios).toHaveLength(antes);
  });

  it('cambiar el correo de un contacto con acceso cambia el correo con el que entra; si es de otra cuenta, se rechaza', async () => {
    await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Laura', { conAcceso: true }));
    const ok = await como(SUPERVISOR).put('/clientes/1/contactos/1', contacto('Laura', { email: 'nuevo@cliente.mx' }));
    expect(ok.status).toBe(200);
    expect(clientes.usuarios.find((u) => u.email === 'nuevo@cliente.mx')).toBeTruthy();
    clientes.usuarios.push({ id: 5, nombre: 'Sofía', email: 'sofia@x.mx', rol: ROLES.SUPERVISOR, clienteId: null, deletedAt: null });
    const choque = await como(SUPERVISOR).put('/clientes/1/contactos/1', contacto('Laura', { email: 'sofia@x.mx' }));
    expect(choque.status).toBe(409);
    expect(choque.body.error.details[0].path).toBe('email');
  });

  it('borrar un contacto con acceso lo da de baja, salvo que sea el único acceso', async () => {
    await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Laura', { conAcceso: true }));
    await como(SUPERVISOR).post('/clientes/1/contactos', contacto('Pedro', { conAcceso: true }));
    expect((await como(SUPERVISOR).delete('/clientes/1/contactos/1')).status).toBe(204);
    expect(accesosActivos()).toHaveLength(1);
    const ultimo = await como(SUPERVISOR).delete('/clientes/1/contactos/2');
    expect(ultimo.status).toBe(409);
    expect(await clientes.listContactos(1)).toHaveLength(1);
  });

  it('el permiso de dar acceso se puede quitar: sin él, ni el supervisor crea clientes con acceso', async () => {
    const sinPermiso = signAccessToken({
      id: 2,
      email: 'u2@x.mx',
      rol: ROLES.SUPERVISOR,
      permisos: PERMISOS_POR_ROL[ROLES.SUPERVISOR].filter((p) => p !== PERMISOS.CLIENTES_ACCESOS),
      propietarioId: 7,
    });
    expect((await como(sinPermiso).post('/clientes', { nombreComercial: 'Cliente Ye', razonSocial: 'Cliente Ye SA', contactoPrincipal: PRINCIPAL })).status).toBe(403);
    // Puede crear un contacto sin acceso, pero no con acceso.
    expect((await como(sinPermiso).post('/clientes/1/contactos', contacto('Solo Respaldo'))).status).toBe(201);
    expect((await como(sinPermiso).post('/clientes/1/contactos', contacto('Con Acceso', { conAcceso: true }))).status).toBe(403);
  });
});

describe('guardias pendientes de turno y sitios a elegir (A-127)', () => {
  it('un guardia sin sitio queda en el sitio donde le asignan su primer turno', async () => {
    const fijados: [number, number][] = [];
    sitios.fijarSitioSiNoTiene = async (usuarioId, sitioId) => void fijados.push([usuarioId, sitioId]);
    const res = await como(SUPERVISOR).post('/sitios/1/turnos', { turnoId: 1, guardias: [{ usuarioId: 3, desde: '2026-10-12' }] });
    expect(res.status).toBe(201);
    expect(fijados).toEqual([[3, 1]]);
  });

  it('lista los guardias del sitio que esperan turno; solo quien ve clientes', async () => {
    sitios.guardiasPendientes = async (sitioId) => (sitioId === 1 ? [{ id: 3, nombre: 'Gabriel', telefono: '5511111111' }] : []);
    const ok = await como(SUPERVISOR).get('/sitios/1/pendientes');
    expect(ok.status).toBe(200);
    expect(ok.body.data).toEqual([{ id: 3, nombre: 'Gabriel', telefono: '5511111111' }]);
    expect((await como(GUARDIA).get('/sitios/1/pendientes')).status).toBe(403);
  });

  it('los sitios a elegir al dar de alta un guardia: quien edita o crea usuarios; el supervisor solo ve los suyos', async () => {
    const pedidos: (number | undefined)[] = [];
    sitios.sitiosParaGuardias = async (supervisorId) => {
      pedidos.push(supervisorId);
      return [{ id: 1, nombre: 'Torre Norte', cliente: 'Plaza', supervisor: null }];
    };
    expect((await como(ADMIN).get('/sitios/opciones')).status).toBe(200);
    expect((await como(SUPERVISOR).get('/sitios/opciones')).status).toBe(200);
    expect((await como(GUARDIA).get('/sitios/opciones')).status).toBe(403);
    // Super admin: sin límite. Supervisor: solo los sitios que supervisa (A-163).
    expect(pedidos).toEqual([undefined, 2]);
  });
});
