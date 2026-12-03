import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import {
  PERMISOS_POR_ROL,
  ROLES,
  passwordSchema,
  type Paginated,
  type PaginationQuery,
  type Rol,
  type Usuario,
} from '@platinum/shared';
import { createApp } from '../src/app';
import { createUsuariosModule } from '../src/modules/usuarios';
import type { AsignacionDelGuardia, GuardiaSitioPuerto } from '../src/modules/usuarios/guardia-sitio';
import {
  UsuariosRepository,
  type UsuarioCreateData,
  type UsuarioFiltroData,
  type UsuarioUpdateData,
} from '../src/modules/usuarios/usuarios.repository';
import { generateTemporaryPassword, signAccessToken } from '../src/core';
import { MemoryAuditLogger } from './helpers/memoryAudit';

// ---------- Doble en memoria ----------
type Fila = Usuario & { passwordHash: string; sesionesActivas: number };

/** Nombre de cada usuario de la cartera de prueba (para `propietario`). */
const NOMBRE_DE = (filas: Fila[], id: number | null | undefined) =>
  id ? { id, nombre: filas.find((f) => f.id === id)?.nombre ?? `Usuario ${id}` } : null;

class MemoryUsuariosRepository extends UsuariosRepository {
  filas: Fila[] = [];

  private pub = ({ passwordHash: _p, sesionesActivas: _s, ...u }: Fila): Usuario => u;
  private fila = (id: number) => this.filas.find((f) => f.id === id)!;

  async findById(id: number) {
    const f = this.filas.find((x) => x.id === id);
    return f ? this.pub(f) : null;
  }
  async findByEmail(email: string) {
    const f = this.filas.find((x) => x.email === email);
    return f ? this.pub(f) : null;
  }
  async findPaged(
    { q, rol, estado, propietarioId, sinAsignar, cartera }: UsuarioFiltroData,
    { page, limit }: PaginationQuery,
  ) {
    const items = this.filas
      .filter((f) => !cartera || f.propietario?.id === cartera.adminId || [cartera.adminId, ...cartera.tambien].includes(f.id))
      .filter((f) => !cartera && sinAsignar ? !f.propietario && !f.esSuperAdmin : true)
      .filter((f) => !cartera && !sinAsignar && propietarioId ? f.propietario?.id === propietarioId : true)
      .filter((f) => (estado === 'activos' ? !f.deletedAt : estado === 'baja' ? !!f.deletedAt : true))
      .filter((f) => !rol || f.rol === rol)
      .filter((f) => !q || f.nombre.includes(q) || f.email.includes(q))
      .map(this.pub);
    const page_: Paginated<Usuario> = {
      items: items.slice((page - 1) * limit, page * limit),
      total: items.length,
      page,
      limit,
    };
    return page_;
  }
  async create({ propietarioId, sitioId, supervisorId, ...data }: UsuarioCreateData) {
    const f: Fila = {
      sitio: sitioId ? { id: sitioId, nombre: SITIOS[sitioId]?.nombre ?? `Sitio ${sitioId}`, cliente: 'MG' } : null,
      supervisor: supervisorId ? { id: supervisorId, nombre: `Usuario ${supervisorId}` } : null,
      id: this.filas.length + 1,
      esSuperAdmin: false,
      propietario: NOMBRE_DE(this.filas, propietarioId),
      activo: true,
      bloqueadoHasta: null,
      ultimoAcceso: null,
      createdAt: new Date().toISOString(),
      deletedAt: null,
      sesionesActivas: 0,
      ...data,
      telefono: data.telefono ?? null,
      telefonoPersonal: data.telefonoPersonal ?? null,
    };
    this.filas.push(f);
    return this.pub(f);
  }
  async update(id: number, { sitioId, supervisorId, ...data }: UsuarioUpdateData) {
    Object.assign(this.fila(id), data);
    if (sitioId !== undefined) this.fila(id).sitio = sitioId ? { id: sitioId, nombre: SITIOS[sitioId]?.nombre ?? `Sitio ${sitioId}`, cliente: 'MG' } : null;
    if (supervisorId !== undefined) this.fila(id).supervisor = supervisorId ? { id: supervisorId, nombre: `Usuario ${supervisorId}` } : null;
    return this.pub(this.fila(id));
  }
  async softDelete(id: number) {
    Object.assign(this.fila(id), { activo: false, deletedAt: new Date().toISOString() });
  }
  async restore(id: number) {
    Object.assign(this.fila(id), { activo: true, deletedAt: null });
  }
  async countAdminsActivos() {
    return this.filas.filter((f) => f.rol === 'admin' && !f.deletedAt).length;
  }
  async countAccesosActivos(clienteId: number) {
    return this.filas.filter((f) => f.rol === 'cliente' && f.cliente?.id === clienteId && f.activo && !f.deletedAt).length;
  }
  async countSuperAdmins() {
    return this.filas.filter((f) => f.esSuperAdmin && !f.deletedAt).length;
  }
  async setSuperAdmin(id: number, valor: boolean) {
    Object.assign(this.fila(id), { esSuperAdmin: valor });
  }
  async setPasswordTemporal(id: number, passwordHash: string) {
    Object.assign(this.fila(id), { passwordHash, debeCambiarPassword: true, bloqueadoHasta: null });
  }
  async revocarSesiones(id: number) {
    this.fila(id).sesionesActivas = 0;
  }
  async soltarCartera(adminId: number) {
    const suyos = this.filas.filter((f) => f.propietario?.id === adminId);
    suyos.forEach((f) => (f.propietario = null));
    return { usuarios: suyos.length, clientes: 0, grupos: 0 };
  }
}

/** Sitios de la prueba: el 50 es del super admin (1), el 51 y el 52 del admin A (10) y el 53 del admin B (11). */
const SITIOS: Record<number, { nombre: string; propietarioId: number; supervisorId: number | null; baja?: boolean }> = {
  50: { nombre: 'MG Atizapán', propietarioId: 1, supervisorId: null },
  51: { nombre: 'MG Satélite', propietarioId: 10, supervisorId: 20 },
  52: { nombre: 'MG La Villa', propietarioId: 10, supervisorId: null },
  53: { nombre: 'Hyundai Pedregal', propietarioId: 11, supervisorId: 30 },
  54: { nombre: 'Sitio cerrado', propietarioId: 10, supervisorId: null, baja: true },
};

/** Lo que el servicio hizo con los sitios: qué turnos cerró y a quién avisó. */
class SitiosDeMentira implements GuardiaSitioPuerto {
  /** Turnos (asignaciones directas) de cada guardia: `${guardia}:${sitio}`. */
  turnos = new Map<string, AsignacionDelGuardia[]>();
  cerradas: AsignacionDelGuardia[] = [];
  avisos: { ids: number[]; titulo?: string; mensaje: string }[] = [];
  async sitio(id: number) {
    const s = SITIOS[id];
    return s
      ? { id, nombre: s.nombre, cliente: 'MG', deletedAt: s.baja ? new Date() : null, clienteDeBaja: false, propietarioId: s.propietarioId, supervisorId: s.supervisorId }
      : null;
  }
  async supervisor(id: number) {
    const f = repo.filas.find((x) => x.id === id && x.rol === 'supervisor' && x.activo && !x.deletedAt);
    return f ? { id: f.id, nombre: f.nombre, propietarioId: f.propietario?.id ?? null } : null;
  }
  async asignacionesEnSitio(usuarioId: number, sitioId: number) {
    return this.turnos.get(`${usuarioId}:${sitioId}`) ?? [];
  }
  async terminar(a: AsignacionDelGuardia) {
    this.cerradas.push(a);
  }
  async supervisorDelSitio(sitioId: number) {
    return SITIOS[sitioId]?.supervisorId ?? null;
  }
  avisar = async (ids: number[], aviso: { titulo?: string; mensaje: string }) => void this.avisos.push({ ids, ...aviso });
  hoy = () => '2026-11-25';
}

// ---------- Utilidades ----------
let sitios: SitiosDeMentira;
let repo: MemoryUsuariosRepository;
let audit: MemoryAuditLogger;
let app: ReturnType<typeof createApp>;

function semilla(id: number, rol: Rol, over: Partial<Fila> = {}): Fila {
  return {
    id,
    nombre: `Usuario ${id}`,
    email: `u${id}@platinum.local`,
    telefono: null,
    telefonoPersonal: null,
    rol,
    esSuperAdmin: false,
    propietario: null,
    activo: true,
    debeCambiarPassword: false,
    bloqueadoHasta: null,
    ultimoAcceso: null,
    createdAt: new Date().toISOString(),
    deletedAt: null,
    passwordHash: 'x',
    sesionesActivas: 2,
    ...over,
  };
}

const tokenDe = (id: number, rol: Rol, extra: { esSuperAdmin?: boolean; propietarioId?: number } = {}) =>
  signAccessToken({ id, email: `u${id}@platinum.local`, rol, permisos: PERMISOS_POR_ROL[rol], ...extra });

/** Admin 1 = super admin: las pruebas de antes siguen igual. */
const ADMIN = tokenDe(1, ROLES.ADMIN, { esSuperAdmin: true });
const SUPERVISOR = tokenDe(2, ROLES.SUPERVISOR);
const GUARDIA = tokenDe(3, ROLES.GUARDIA);

const como = (token: string) => ({
  get: (url: string) => request(app).get(`/api/usuarios${url}`).set('Authorization', `Bearer ${token}`),
  post: (url: string, body?: object) =>
    request(app).post(`/api/usuarios${url}`).set('Authorization', `Bearer ${token}`).send(body),
  patch: (url: string, body?: object) =>
    request(app).patch(`/api/usuarios${url}`).set('Authorization', `Bearer ${token}`).send(body),
});

beforeEach(() => {
  repo = new MemoryUsuariosRepository();
  audit = new MemoryAuditLogger();
  repo.filas.push(
    semilla(1, ROLES.ADMIN, { nombre: 'Admin Principal', esSuperAdmin: true }),
    semilla(2, ROLES.SUPERVISOR, { nombre: 'Sofía Supervisora' }),
    semilla(3, ROLES.GUARDIA, { nombre: 'Gabriel Guardia' }),
    semilla(4, ROLES.GUARDIA, { nombre: 'Baja Antigua', deletedAt: new Date().toISOString(), activo: false }),
  );
  sitios = new SitiosDeMentira();
  app = createApp([createUsuariosModule({ repo, audit, sitios })]);
});

// ---------- Pruebas ----------
describe('permisos', () => {
  it('sin token → 401; guardia → 403; supervisor puede ver pero no crear', async () => {
    expect((await request(app).get('/api/usuarios')).status).toBe(401);
    expect((await como(GUARDIA).get('/')).status).toBe(403);
    expect((await como(SUPERVISOR).get('/')).status).toBe(200);
    expect(
      (await como(SUPERVISOR).post('/', { nombre: 'Nuevo', email: 'n@x.mx', rol: 'guardia' })).status,
    ).toBe(403);
    expect((await como(SUPERVISOR).patch('/3/baja')).status).toBe(403);
  });

  it('con contraseña temporal pendiente → 403 PASSWORD_CHANGE_REQUIRED', async () => {
    const t = signAccessToken({
      id: 1,
      email: 'u1@platinum.local',
      rol: ROLES.ADMIN,
      permisos: PERMISOS_POR_ROL.admin,
      debeCambiarPassword: true,
    });
    const res = await como(t).get('/');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });
});

describe('GET /api/usuarios (F1-07)', () => {
  it('lista activos por defecto, paginado', async () => {
    const res = await como(ADMIN).get('/?limit=2');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.items[0].passwordHash).toBeUndefined();
  });

  it('filtra por estado, rol y búsqueda', async () => {
    expect((await como(ADMIN).get('/?estado=baja')).body.data.total).toBe(1);
    expect((await como(ADMIN).get('/?estado=todos')).body.data.total).toBe(4);
    expect((await como(ADMIN).get('/?rol=guardia')).body.data.total).toBe(1);
    expect((await como(ADMIN).get('/?q=Sof')).body.data.items[0].id).toBe(2);
  });

  it('valida filtros y obtiene por id (404 si no existe)', async () => {
    expect((await como(ADMIN).get('/?rol=jefe')).status).toBe(400);
    expect((await como(ADMIN).get('/3')).body.data.nombre).toBe('Gabriel Guardia');
    expect((await como(ADMIN).get('/99')).status).toBe(404);
  });
});

describe('POST /api/usuarios (F1-08)', () => {
  it('crea con contraseña temporal que cumple la regla y lo audita', async () => {
    const res = await como(ADMIN).post('/', {
      nombre: '  Nora Nueva ',
      email: 'NORA@PlatinumAgency.com.mx',
      telefono: '5559998888',
      rol: 'guardia',
      sitioId: 50,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.usuario).toMatchObject({
      nombre: 'Nora Nueva',
      email: 'nora@platinumagency.com.mx',
      telefono: '5559998888',
      telefonoPersonal: null,
      debeCambiarPassword: true,
    });
    const { passwordTemporal } = res.body.data;
    expect(passwordSchema.safeParse(passwordTemporal).success).toBe(true);
    const fila = repo.filas.at(-1)!;
    expect(await bcrypt.compare(passwordTemporal, fila.passwordHash)).toBe(true);
    expect(audit.eventos.at(-1)).toMatchObject({
      usuarioId: 1,
      accion: 'usuarios.crear',
      entidadId: fila.id,
    });
  });

  it('turno de checadas (A-144): lo llevan supervisores, administradores y RH; un guardia no', async () => {
    const sup = await como(ADMIN).post('/', { nombre: 'Edgar Noche', email: 'edgar.noche@platinumagency.com.mx', telefono: '5559990000', rol: 'supervisor', turnoId: 4 });
    expect(sup.status).toBe(201);
    expect(repo.filas.at(-1)!.turnoId).toBe(4);
    const rh = await como(ADMIN).post('/', { nombre: 'Rocio Sanchez', email: 'rocio.sanchez@platinumagency.com.mx', telefono: '5559990001', rol: 'rh', turnoId: 4 });
    expect(rh.status).toBe(201);
    const guardia = await como(ADMIN).post('/', { nombre: 'Gabo Guardia', email: 'gabo.guardia@platinumagency.com.mx', telefono: '5559990002', rol: 'guardia', sitioId: 50, turnoId: 4 });
    expect(guardia.status).toBe(400);
    expect(guardia.body.error.details.some((d: { path: string }) => d.path === 'turnoId')).toBe(true);
  });

  it('turno de checadas (A-144): se cambia, se quita y se pierde al pasar a otro rol', async () => {
    const sup = await como(ADMIN).post('/', { nombre: 'Edgar Noche', email: 'edgar.noche@platinumagency.com.mx', telefono: '5559990000', rol: 'supervisor' });
    const id = sup.body.data.usuario.id;
    expect(repo.filas.at(-1)!.turnoId ?? null).toBeNull();
    expect((await como(ADMIN).patch(`/${id}`, { turnoId: 4 })).status).toBe(200);
    expect(repo.filas.at(-1)!.turnoId).toBe(4);
    expect((await como(ADMIN).patch(`/${id}`, { turnoId: null })).status).toBe(200);
    expect(repo.filas.at(-1)!.turnoId).toBeNull();
    // Un turno a un guardia no se acepta.
    const g = await como(ADMIN).post('/', { nombre: 'Gabo Guardia', email: 'gabo.guardia@platinumagency.com.mx', telefono: '5559990002', rol: 'guardia', sitioId: 50 });
    expect((await como(ADMIN).patch(`/${g.body.data.usuario.id}`, { turnoId: 4 })).status).toBe(400);
  });

  it('al cambiarle el rol a alguien con permisos personalizados, queda anotado en la auditoría (A-156)', async () => {
    const sup = await como(ADMIN).post('/', { nombre: 'Edgar Noche', email: 'edgar.noche@platinumagency.com.mx', telefono: '5559990000', rol: 'supervisor' });
    const id = sup.body.data.usuario.id;
    // Cambiar algo que no es el rol no anota nada.
    repo.filas.find((f) => f.id === id)!.permisosPersonalizados = 2;
    expect((await como(ADMIN).patch(`/${id}`, { nombre: 'Edgar de Noche' })).status).toBe(200);
    expect(audit.acciones()).not.toContain('usuarios.permisos_personalizados_borrados');
    // Cambiarle el rol sí: se anota cuántos se borraron.
    expect((await como(ADMIN).patch(`/${id}`, { rol: 'rh' })).status).toBe(200);
    expect(audit.acciones()).toContain('usuarios.permisos_personalizados_borrados');
  });

  it('rechaza correo duplicado (incluye usuarios de baja) con error en el campo y propone el siguiente libre', async () => {
    repo.filas.push(semilla(9, ROLES.GUARDIA, { email: 'dup@platinumagency.com.mx', deletedAt: new Date().toISOString(), activo: false }));
    const res = await como(ADMIN).post('/', {
      nombre: 'Otra Persona',
      email: 'dup@platinumagency.com.mx',
      telefono: '5550001111',
      rol: 'guardia',
      sitioId: 50,
    });
    expect(res.status).toBe(409);
    const mensaje = 'Ya existe un usuario con este correo. Prueba con dup2@platinumagency.com.mx';
    expect(res.body.error.details).toEqual([{ path: 'email', message: mensaje }]);
  });

  it('guardia y supervisor deben tener teléfono de contacto; el admin no; el personal es opcional (A-60)', async () => {
    for (const rol of ['guardia', 'supervisor']) {
      const res = await como(ADMIN).post('/', { nombre: 'Sin Teléfono', email: `${rol}@platinumagency.com.mx`, rol, ...(rol === 'guardia' && { sitioId: 50 }) });
      expect(res.status).toBe(400);
      expect(res.body.error.details[0]).toMatchObject({ path: 'telefono' });
    }
    expect((await como(ADMIN).post('/', { nombre: 'Otro Admin', email: 'adm@platinumagency.com.mx', rol: 'admin' })).status).toBe(201);
    const ok = await como(ADMIN).post('/', {
      nombre: 'Con Personal',
      email: 'cp@platinumagency.com.mx',
      rol: 'guardia',
      sitioId: 50,
      telefono: '5550001111',
      telefonoPersonal: '5552223333',
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data.usuario).toMatchObject({ telefono: '5550001111', telefonoPersonal: '5552223333' });
  });

  it('un guardia existente no puede quedarse sin teléfono al editarlo', async () => {
    expect((await como(ADMIN).patch('/3', { nombre: 'Gabriel G.' })).status).toBe(200);
    const res = await como(ADMIN).patch('/3', { telefono: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({ path: 'telefono' });
    expect((await como(ADMIN).patch('/3', { telefonoPersonal: '5557776666' })).body.data.telefonoPersonal).toBe(
      '5557776666',
    );
  });

  it('valida campos obligatorios', async () => {
    const res = await como(ADMIN).post('/', { nombre: 'A', email: 'x', rol: 'jefe' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'email',
      'nombre',
      'rol',
    ]);
  });
});

describe('PATCH /api/usuarios/:id', () => {
  it('edita y audita solo los cambios reales', async () => {
    const res = await como(ADMIN).patch('/3', {
      nombre: 'Gabriel G.',
      rol: 'guardia',
      telefono: '5551234567',
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ nombre: 'Gabriel G.', telefono: '5551234567' });
    expect(audit.eventos.at(-1)).toMatchObject({
      accion: 'usuarios.editar',
      datos: {
        antes: { nombre: 'Gabriel Guardia', telefono: null },
        despues: { nombre: 'Gabriel G.', telefono: '5551234567' },
      },
    });
  });

  it('sin cambios no audita', async () => {
    await como(ADMIN).patch('/3', { nombre: 'Gabriel Guardia' });
    expect(audit.eventos).toHaveLength(0);
  });

  it('no permite cambiar el propio rol ni quitar el último admin', async () => {
    expect((await como(ADMIN).patch('/1', { rol: 'supervisor' })).status).toBe(400);
    // Con otro super admin (la cuenta 1 aún sin marcar): no deja sin administradores.
    repo.filas[0].esSuperAdmin = false;
    const otroAdmin = tokenDe(2, ROLES.ADMIN, { esSuperAdmin: true });
    const res = await como(otroAdmin).patch('/1', { rol: 'supervisor' });
    expect(res.status).toBe(409);
  });

  it('rechaza correo de otro usuario', async () => {
    repo.filas[1].email = 'u2@platinumagency.com.mx';
    expect((await como(ADMIN).patch('/3', { email: 'u2@platinumagency.com.mx' })).status).toBe(409);
  });
});

describe('baja y reactivación (F1-09)', () => {
  it('da de baja, revoca sesiones y lo audita; reactivar lo devuelve', async () => {
    expect((await como(ADMIN).patch('/3/baja')).status).toBe(204);
    const fila = repo.filas[2];
    expect(fila.deletedAt).not.toBeNull();
    expect(fila.activo).toBe(false);
    expect(fila.sesionesActivas).toBe(0);
    expect(audit.acciones()).toContain('usuarios.baja');

    expect((await como(ADMIN).patch('/3/reactivar')).status).toBe(204);
    expect(fila.deletedAt).toBeNull();
    expect(audit.acciones()).toContain('usuarios.reactivar');
  });

  it('no permite darse de baja a sí mismo ni dejar sin administradores', async () => {
    expect((await como(ADMIN).patch('/1/baja')).status).toBe(400);
    repo.filas[0].esSuperAdmin = false;
    const res = await como(tokenDe(2, ROLES.ADMIN, { esSuperAdmin: true })).patch('/1/baja');
    expect(res.status).toBe(409);
  });

  it('es idempotente y 404 si no existe', async () => {
    expect((await como(ADMIN).patch('/4/baja')).status).toBe(204);
    expect((await como(ADMIN).patch('/99/baja')).status).toBe(404);
    expect(audit.eventos).toHaveLength(0);
  });
});

describe('POST /api/usuarios/:id/reset-password (F1-10)', () => {
  it('genera contraseña temporal, desbloquea, revoca sesiones y audita', async () => {
    repo.filas[2].bloqueadoHasta = new Date(Date.now() + 60_000).toISOString();
    const res = await como(ADMIN).post('/3/reset-password');
    expect(res.status).toBe(200);
    expect(res.body.data.usuario).toMatchObject({ id: 3, debeCambiarPassword: true, bloqueadoHasta: null });
    const fila = repo.filas[2];
    expect(await bcrypt.compare(res.body.data.passwordTemporal, fila.passwordHash)).toBe(true);
    expect(fila.sesionesActivas).toBe(0);
    expect(audit.eventos.at(-1)).toMatchObject({ accion: 'usuarios.reset_password', entidadId: 3 });
  });

  it('no aplica a sí mismo ni a usuarios de baja', async () => {
    expect((await como(ADMIN).post('/1/reset-password')).status).toBe(400);
    expect((await como(ADMIN).post('/4/reset-password')).status).toBe(409);
  });
});

describe('generateTemporaryPassword', () => {
  it('siempre cumple la regla de contraseña y no repite', () => {
    const vistas = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generateTemporaryPassword();
      expect(passwordSchema.safeParse(p).success).toBe(true);
      expect(p).not.toMatch(/[0O1lI]/);
      vistas.add(p);
    }
    expect(vistas.size).toBe(200);
  });
});

// ---------- Carteras de los admin y super admin (A-65) ----------
describe('administradores sin carteras (A-65, A-150)', () => {
  // Super admin = 1. Admin A = 10 y admin B = 11 (los creó el super admin). Cada uno tiene supervisor y guardia.
  const A = tokenDe(10, ROLES.ADMIN);
  const B = tokenDe(11, ROLES.ADMIN);
  const dueno = (id: number) => ({ id, nombre: `Usuario ${id}` });

  beforeEach(() => {
    repo.filas.push(
      semilla(10, ROLES.ADMIN, { nombre: 'Admin A', propietario: dueno(1) }),
      semilla(11, ROLES.ADMIN, { nombre: 'Admin B', propietario: dueno(1) }),
      semilla(20, ROLES.SUPERVISOR, { nombre: 'Sup de A', propietario: dueno(10) }),
      semilla(21, ROLES.GUARDIA, { nombre: 'Guardia de A', propietario: dueno(10) }),
      semilla(30, ROLES.SUPERVISOR, { nombre: 'Sup de B', propietario: dueno(11) }),
      semilla(31, ROLES.GUARDIA, { nombre: 'Guardia de B', propietario: dueno(11) }),
      semilla(40, ROLES.GUARDIA, { nombre: 'Guardia sin dueño' }),
    );
  });

  const nombres = (res: request.Response) => res.body.data.items.map((u: { nombre: string }) => u.nombre).sort();

  it('todos los administradores ven a todos, también lo de otro administrador y lo sin asignar (A-150)', async () => {
    const todos = nombres(await como(ADMIN).get('/'));
    expect(nombres(await como(A).get('/'))).toEqual(todos);
    expect(nombres(await como(B).get('/'))).toEqual(todos);
    expect(todos).toEqual(expect.arrayContaining(['Guardia de A', 'Guardia de B', 'Sup de B', 'Guardia sin dueño']));
  });

  it('el super admin ve todos y puede filtrar por dueño o por sin asignar', async () => {
    expect((await como(ADMIN).get('/')).body.data.total).toBe(10);
    expect(nombres(await como(ADMIN).get('/?propietarioId=10'))).toEqual(['Guardia de A', 'Sup de A']);
    expect(nombres(await como(ADMIN).get('/?sinAsignar=true'))).toEqual(['Gabriel Guardia', 'Guardia sin dueño', 'Sofía Supervisora']);
  });

  it('un administrador también puede filtrar por dueño o por sin asignar (A-150)', async () => {
    expect(nombres(await como(A).get('/?propietarioId=11'))).toEqual(['Guardia de B', 'Sup de B']);
    expect(nombres(await como(A).get('/?sinAsignar=true'))).toEqual(['Gabriel Guardia', 'Guardia sin dueño', 'Sofía Supervisora']);
  });

  it('lo de otro administrador o sin dueño se ve y se administra igual; la cuenta del super admin, no (A-150)', async () => {
    for (const id of [31, 30, 40]) {
      expect((await como(A).get(`/${id}`)).status).toBe(200);
      expect((await como(A).patch(`/${id}`, { nombre: 'Nombre nuevo' })).status).toBe(200);
      expect((await como(A).post(`/${id}/reset-password`)).status).toBe(200);
    }
    expect((await como(A).patch('/31/baja')).status).toBe(204);
    // La cuenta del super admin sigue protegida.
    expect((await como(A).patch('/1', { nombre: 'Hackeado' })).status).toBe(403);
    expect((await como(A).patch('/1/baja')).status).toBe(403);
  });

  it('lo que crea un admin queda a su nombre y el otro administrador también lo ve (A-150)', async () => {
    const res = await como(A).post('/', { nombre: 'Nuevo Guardia A', email: 'nga@platinumagency.com.mx', telefono: '5551112222', rol: 'guardia', sitioId: 51 });
    expect(res.status).toBe(201);
    expect(res.body.data.usuario.propietario).toEqual({ id: 10, nombre: 'Admin A' });
    expect(nombres(await como(A).get('/'))).toContain('Nuevo Guardia A');
    expect(nombres(await como(B).get('/'))).toContain('Nuevo Guardia A');
  });

  it('solo el super admin crea o cambia administradores', async () => {
    const nuevo = { nombre: 'Otro Admin', email: 'oa@platinumagency.com.mx', rol: 'admin' };
    expect((await como(A).post('/', nuevo)).status).toBe(403);
    expect((await como(ADMIN).post('/', nuevo)).status).toBe(201);
    // Subir a alguien de su cartera a admin tampoco.
    expect((await como(A).patch('/21', { rol: 'admin' })).status).toBe(403);
    expect((await como(ADMIN).patch('/21', { rol: 'admin' })).status).toBe(200);
  });

  it('nadie más puede tocar la cuenta del super admin; ella misma sí puede editar sus datos', async () => {
    repo.filas.push(semilla(12, ROLES.ADMIN, { nombre: 'Admin C', propietario: dueno(1) }));
    const C = tokenDe(12, ROLES.ADMIN);
    for (const t of [A, B, C]) expect([403, 404]).toContain((await como(t).patch('/1', { nombre: 'Hackeado' })).status);
    // El super admin no se da de baja a sí mismo ni se quita su rol.
    expect((await como(ADMIN).patch('/1/baja')).status).toBe(400);
    expect((await como(ADMIN).patch('/1', { rol: 'guardia' })).status).toBe(400);
    expect((await como(ADMIN).patch('/1', { nombre: 'Super Admin' })).status).toBe(200);
  });

  it('un supervisor solo recibe guardias (para elegirlos), sin importar de qué administrador sea, y no abre perfiles (A-165)', async () => {
    const supA = tokenDe(20, ROLES.SUPERVISOR, { propietarioId: 10 });
    const guardias = nombres(await como(supA).get('/'));
    expect(guardias).toContain('Guardia de A');
    expect(guardias).toContain('Guardia de B');
    expect(guardias).not.toContain('Admin A');
    expect(guardias).not.toContain('Sup de A');
    expect(nombres(await como(tokenDe(20, ROLES.SUPERVISOR)).get('/'))).toEqual(guardias);
    // El perfil de una persona es de administradores y RH.
    expect((await como(supA).get('/21')).status).toBe(403);
    expect((await como(supA).patch('/21', { nombre: 'Otro' })).status).toBe(403);
    expect((await como(tokenDe(5, ROLES.RH)).get('/21')).status).toBe(200);
    expect((await como(ADMIN).get('/21')).status).toBe(200);
  });

  it('al dar de baja a un admin, su cartera queda sin asignar y solo la ve el super admin', async () => {
    expect((await como(ADMIN).patch('/10/baja')).status).toBe(204);
    expect(nombres(await como(ADMIN).get('/?sinAsignar=true'))).toEqual([
      'Gabriel Guardia',
      'Guardia de A',
      'Guardia sin dueño',
      'Sofía Supervisora',
      'Sup de A',
    ]);
    const evento = audit.eventos.find((e) => e.accion === 'usuarios.baja')!;
    expect(evento.datos).toMatchObject({ sinAsignar: { usuarios: 2 } });
  });
});

describe('super administrador asignable (A-88)', () => {
  beforeEach(() => {
    repo.filas.push(semilla(20, ROLES.ADMIN, { nombre: 'Admin de la empresa' }));
  });

  it('un super admin da el rol a otro administrador y queda auditado', async () => {
    const r = await como(ADMIN).patch('/20/super-admin', { activo: true });
    expect(r.status).toBe(200);
    expect(r.body.data.esSuperAdmin).toBe(true);
    expect(repo.filas.find((f) => f.id === 20)!.esSuperAdmin).toBe(true);
    expect(audit.eventos.some((e) => e.accion === 'usuarios.super_admin_asignar')).toBe(true);
  });

  it('un admin normal, un supervisor y un guardia no pueden darlo', async () => {
    for (const t of [tokenDe(20, ROLES.ADMIN), SUPERVISOR, GUARDIA]) {
      expect([403]).toContain((await como(t).patch('/20/super-admin', { activo: true })).status);
    }
    expect(repo.filas.find((f) => f.id === 20)!.esSuperAdmin).toBe(false);
  });

  it('solo un administrador activo puede ser super administrador', async () => {
    expect((await como(ADMIN).patch('/3/super-admin', { activo: true })).status).toBe(400);
    repo.filas.push(semilla(21, ROLES.ADMIN, { deletedAt: new Date().toISOString(), activo: false }));
    expect((await como(ADMIN).patch('/21/super-admin', { activo: true })).status).toBe(400);
  });

  it('se puede quitar mientras quede otro; el último no', async () => {
    await como(ADMIN).patch('/20/super-admin', { activo: true });
    // Ahora hay dos: el nuevo le quita el rol al programador (soporte).
    const quitar = await como(tokenDe(20, ROLES.ADMIN, { esSuperAdmin: true })).patch('/1/super-admin', { activo: false });
    expect(quitar.status).toBe(200);
    expect(repo.filas.find((f) => f.id === 1)!.esSuperAdmin).toBe(false);
    // Queda solo el 20: no se le puede quitar.
    const ultimo = await como(tokenDe(20, ROLES.ADMIN, { esSuperAdmin: true })).patch('/20/super-admin', { activo: false });
    expect(ultimo.status).toBe(409);
    expect(repo.filas.find((f) => f.id === 20)!.esSuperAdmin).toBe(true);
  });
});

describe('usuarios de un cliente: se administran desde sus contactos (A-101)', () => {
  const cliente = { id: 1, nombre: 'Plaza Uno' };
  beforeEach(() => {
    repo.filas.push(
      semilla(30, ROLES.CLIENTE, { nombre: 'Ana Cliente', email: 'ana@plaza.mx', cliente }),
      semilla(31, ROLES.CLIENTE, { nombre: 'Luis Cliente', email: 'luis@plaza.mx', cliente, deletedAt: new Date().toISOString(), activo: false }),
    );
  });

  it('no se crea un usuario con rol Cliente desde Usuarios', async () => {
    const r = await como(ADMIN).post('/', { nombre: 'Marta', email: 'marta@x.mx', rol: 'cliente' });
    expect(r.status).toBe(400);
    expect(r.body.error.details[0].path).toBe('rol');
  });

  it('su nombre, correo y rol se cambian en el contacto; el teléfono sí se puede editar aquí', async () => {
    for (const cambio of [{ nombre: 'Otro Nombre' }, { email: 'nuevo@plaza.mx' }, { rol: 'guardia', telefono: '5512345678' }]) {
      const r = await como(ADMIN).patch('/30', cambio);
      expect(r.status).toBe(409);
      expect(r.body.error.message).toContain('Plaza Uno');
    }
    expect((await como(ADMIN).patch('/30', { telefono: '5512345678' })).status).toBe(200);
  });

  it('no se da de baja al único acceso del cliente; con otro activo, sí', async () => {
    const unico = await como(ADMIN).patch('/30/baja');
    expect(unico.status).toBe(409);
    expect(unico.body.error.message).toContain('único acceso');
    Object.assign(repo.filas.find((f) => f.id === 31)!, { deletedAt: null, activo: true });
    expect((await como(ADMIN).patch('/30/baja')).status).toBe(204);
  });

  it('no se reactiva un acceso si el cliente ya tiene el máximo', async () => {
    repo.filas.push(semilla(32, ROLES.CLIENTE, { email: 'tres@plaza.mx', cliente }), semilla(33, ROLES.CLIENTE, { email: 'cuatro@plaza.mx', cliente }));
    expect((await como(ADMIN).patch('/31/reactivar')).status).toBe(409);
  });
});

// ---------- Guardia con sitio y comodín (A-127) ----------
describe('guardia con sitio y comodín (A-127)', () => {
  const A = tokenDe(10, ROLES.ADMIN);
  const B = tokenDe(11, ROLES.ADMIN);
  const SUP_A = tokenDe(20, ROLES.SUPERVISOR, { propietarioId: 10 });
  const dueno = (id: number) => ({ id, nombre: `Usuario ${id}` });
  const guardia = (extra: object = {}) => ({ nombre: 'Juan Pérez', email: 'juan@platinumagency.com.mx', telefono: '5511111111', rol: 'guardia', ...extra });

  beforeEach(() => {
    repo.filas.push(
      semilla(10, ROLES.ADMIN, { nombre: 'Admin A', propietario: dueno(1) }),
      semilla(11, ROLES.ADMIN, { nombre: 'Admin B', propietario: dueno(1) }),
      semilla(20, ROLES.SUPERVISOR, { nombre: 'Sup de A', propietario: dueno(10) }),
      semilla(30, ROLES.SUPERVISOR, { nombre: 'Sup de B', propietario: dueno(11) }),
    );
  });

  it('un guardia fijo nuevo lleva sitio (obligatorio)', async () => {
    const sin = await como(A).post('/', guardia());
    expect(sin.status).toBe(400);
    expect(sin.body.error.details).toEqual([{ path: 'sitioId', message: 'Elige el sitio del guardia' }]);
    const ok = await como(A).post('/', guardia({ sitioId: 51 }));
    expect(ok.status).toBe(201);
    expect(ok.body.data.usuario).toMatchObject({ sitio: { id: 51, nombre: 'MG Satélite' }, esComodin: false });
    expect(audit.eventos.at(-1)).toMatchObject({ accion: 'usuarios.crear', datos: { sitio: 'MG Satélite' } });
  });

  it('el sitio debe existir y no estar dado de baja; ya no importa de qué administrador sea (A-150)', async () => {
    for (const sitioId of [999, 54]) {
      const r = await como(A).post('/', guardia({ sitioId }));
      expect(r.status).toBe(400);
      expect(r.body.error.details[0].path).toBe('sitioId');
    }
    expect((await como(B).post('/', guardia({ sitioId: 53 }))).status).toBe(201);
    expect((await como(A).post('/', guardia({ sitioId: 53, email: 'otro.guardia@platinumagency.com.mx' }))).status).toBe(201);
  });

  it('el super admin lo deja a nombre del dueño del sitio', async () => {
    const r = await como(ADMIN).post('/', guardia({ sitioId: 53 }));
    expect(r.status).toBe(201);
    expect(r.body.data.usuario.propietario).toEqual({ id: 11, nombre: 'Admin B' });
  });

  it('avisa al guardia y al supervisor del sitio (no a quien lo hizo)', async () => {
    await como(A).post('/', guardia({ sitioId: 51 }));
    const titulos = sitios.avisos.map((a) => a.titulo);
    expect(titulos).toEqual(['Te asignaron a un sitio', 'Guardia pendiente de turno']);
    expect(sitios.avisos[1].ids).toEqual([20]);
  });

  it('un comodín lleva su supervisor y no un sitio', async () => {
    const sin = await como(A).post('/', guardia({ esComodin: true }));
    expect(sin.status).toBe(400);
    expect(sin.body.error.details[0]).toMatchObject({ path: 'supervisorId' });
    const conSitio = await como(A).post('/', guardia({ esComodin: true, supervisorId: 20, sitioId: 51 }));
    expect(conSitio.status).toBe(400);
    expect(conSitio.body.error.details[0]).toMatchObject({ path: 'sitioId' });
    const inexistente = await como(A).post('/', guardia({ esComodin: true, supervisorId: 999 }));
    expect(inexistente.status).toBe(400);
    const ok = await como(A).post('/', guardia({ esComodin: true, supervisorId: 20 }));
    expect(ok.status).toBe(201);
    expect(ok.body.data.usuario).toMatchObject({ esComodin: true, supervisor: { id: 20 }, sitio: null });
    expect(sitios.avisos.map((a) => a.titulo)).toEqual(['Eres guardia comodín', 'Tienes un guardia comodín']);
  });

  it('solo los guardias llevan sitio o supervisor', async () => {
    const r = await como(A).post('/', { nombre: 'Otra Sup', email: 'os@platinumagency.com.mx', telefono: '5522222222', rol: 'supervisor', sitioId: 51 });
    expect(r.status).toBe(400);
    expect(r.body.error.details[0].path).toBe('rol');
  });

  describe('cambiar de sitio', () => {
    let id: number;
    beforeEach(async () => {
      const r = await como(A).post('/', guardia({ sitioId: 51 }));
      id = r.body.data.usuario.id;
      sitios.avisos = [];
    });

    it('sin turno cambia de sitio sin pedir motivo', async () => {
      const r = await como(A).patch(`/${id}`, { sitioId: 52 });
      expect(r.status).toBe(200);
      expect(r.body.data.sitio).toMatchObject({ id: 52 });
      expect(sitios.cerradas).toHaveLength(0);
      expect(audit.eventos.at(-1)).toMatchObject({ accion: 'usuarios.cambiar_sitio', datos: { antes: { sitio: 'MG Satélite' }, despues: { sitio: 'MG La Villa' }, turnosCerrados: 0 } });
      expect(sitios.avisos.map((a) => a.titulo)).toContain('Te cambiaron de sitio');
    });

    it('con turno vigente pide el motivo, cierra el turno y lo deja en el sitio nuevo', async () => {
      sitios.turnos.set(`${id}:51`, [{ id: 700, sitioId: 51, programada: false }]);
      const sin = await como(A).patch(`/${id}`, { sitioId: 52 });
      expect(sin.status).toBe(400);
      expect(sin.body.error.details).toEqual([{ path: 'motivoSitio', message: 'Indica el motivo del cambio de sitio' }]);
      expect(sitios.cerradas).toHaveLength(0);
      expect(repo.filas.find((f) => f.id === id)!.sitio?.id).toBe(51);

      const otro = await como(A).patch(`/${id}`, { sitioId: 52, motivoSitio: 'otro' });
      expect(otro.status).toBe(400);
      expect(otro.body.error.details[0].path).toBe('motivoSitioTexto');

      const ok = await como(A).patch(`/${id}`, { sitioId: 52, motivoSitio: 'solicitud_cliente' });
      expect(ok.status).toBe(200);
      expect(sitios.cerradas).toEqual([{ id: 700, sitioId: 51, programada: false }]);
      expect(ok.body.data.sitio).toMatchObject({ id: 52 });
      expect(audit.eventos.at(-1)).toMatchObject({ accion: 'usuarios.cambiar_sitio', datos: { turnosCerrados: 1, motivo: 'Solicitud del cliente' } });
    });

    it('el motivo "otro" lleva su texto', async () => {
      sitios.turnos.set(`${id}:51`, [{ id: 701, sitioId: 51, programada: true }]);
      const ok = await como(A).patch(`/${id}`, { sitioId: 52, motivoSitio: 'otro', motivoSitioTexto: 'Pidió cambio por traslado' });
      expect(ok.status).toBe(200);
      expect(audit.eventos.at(-1)).toMatchObject({ datos: { motivo: 'Pidió cambio por traslado' } });
    });

    it('no se puede cambiar a un sitio que no existe ni quitar el sitio a un fijo', async () => {
      expect((await como(A).patch(`/${id}`, { sitioId: 999 })).status).toBe(400);
      expect((await como(A).patch(`/${id}`, { sitioId: null })).status).toBe(400);
    });

    it('pasa a comodín con su supervisor y cierra su turno con motivo', async () => {
      sitios.turnos.set(`${id}:51`, [{ id: 702, sitioId: 51, programada: false }]);
      const r = await como(A).patch(`/${id}`, { esComodin: true, supervisorId: 20, sitioId: null, motivoSitio: 'reasignacion' });
      expect(r.status).toBe(200);
      expect(r.body.data).toMatchObject({ esComodin: true, supervisor: { id: 20 }, sitio: null });
      expect(sitios.cerradas).toHaveLength(1);
    });

    it('editar otros datos no toca su sitio ni pide motivo', async () => {
      sitios.turnos.set(`${id}:51`, [{ id: 703, sitioId: 51, programada: false }]);
      const r = await como(A).patch(`/${id}`, { nombre: 'Juan P. Pérez', sitioId: 51 });
      expect(r.status).toBe(200);
      expect(sitios.cerradas).toHaveLength(0);
      expect(r.body.data.sitio).toMatchObject({ id: 51 });
    });
  });

  it('un guardia que ya existía sin sitio se puede editar sin obligarlo a tenerlo', async () => {
    const r = await como(ADMIN).patch('/3', { nombre: 'Gabriel G.', sitioId: null });
    expect(r.status).toBe(200);
  });

  it('un supervisor sin permiso de crear usuarios no puede registrar guardias', async () => {
    expect((await como(SUP_A).post('/', guardia({ sitioId: 51 }))).status).toBe(403);
  });
});

// ---------- Correo de la empresa (A-128) ----------
describe('correo de la empresa (A-128)', () => {
  const A = tokenDe(10, ROLES.ADMIN);
  const nuevo = (rol: string, email: string, extra: object = {}) => ({ nombre: 'Persona Nueva', email, telefono: '5511111111', rol, ...extra });

  beforeEach(() => {
    repo.filas.push(semilla(10, ROLES.ADMIN, { nombre: 'Admin A', propietario: { id: 1, nombre: 'Usuario 1' } }));
  });

  it('el personal de la empresa lleva correo del dominio: guardia, supervisor, administrador y C2', async () => {
    const casos: [string, object][] = [['guardia', { sitioId: 50 }], ['supervisor', {}], ['admin', {}], ['c2', {}]];
    for (const [rol, extra] of casos) {
      const mal = await como(ADMIN).post('/', nuevo(rol, `${rol}@gmail.com`, extra));
      expect(mal.status).toBe(400);
      expect(mal.body.error.details[0]).toEqual({ path: 'email', message: 'El correo debe ser de la empresa (@platinumagency.com.mx)' });
      const bien = await como(ADMIN).post('/', nuevo(rol, `${rol}@PlatinumAgency.com.mx`, extra));
      expect(bien.status).toBe(201);
      expect(bien.body.data.usuario.email).toBe(`${rol}@platinumagency.com.mx`);
    }
  });

  it('un cliente conserva su correo normal (no se da de alta desde aquí, pero la regla no lo toca)', async () => {
    const r = await como(ADMIN).post('/', nuevo('cliente', 'ana@cliente.mx'));
    expect(r.status).toBe(400);
    expect(r.body.error.details[0].path).toBe('rol');
  });

  it('quien ya existía con otro correo se edita sin que se lo exijan', async () => {
    const r = await como(ADMIN).patch('/3', { nombre: 'Gabriel G.' });
    expect(r.status).toBe(200);
    expect(repo.filas[2].email).toBe('u3@platinum.local');
    // Mandar el mismo correo de siempre tampoco cambia nada.
    expect((await como(ADMIN).patch('/3', { email: 'u3@platinum.local', nombre: 'Gabriel H.' })).status).toBe(200);
  });

  it('al cambiarle el correo sí se exige el dominio de la empresa', async () => {
    const mal = await como(ADMIN).patch('/3', { email: 'gabriel@gmail.com' });
    expect(mal.status).toBe(400);
    expect(mal.body.error.details).toEqual([{ path: 'email', message: 'El correo debe ser de la empresa (@platinumagency.com.mx)' }]);
    const bien = await como(ADMIN).patch('/3', { email: 'gabriel.guardia@platinumagency.com.mx' });
    expect(bien.status).toBe(200);
    expect(bien.body.data.email).toBe('gabriel.guardia@platinumagency.com.mx');
  });

  it('un correo repetido propone el siguiente libre, saltándose los que ya están', async () => {
    repo.filas.push(semilla(11, ROLES.SUPERVISOR, { email: 'luis.mora@platinumagency.com.mx' }), semilla(12, ROLES.SUPERVISOR, { email: 'luis.mora2@platinumagency.com.mx' }));
    const r = await como(A).post('/', nuevo('supervisor', 'luis.mora@platinumagency.com.mx'));
    expect(r.status).toBe(409);
    expect(r.body.error.message).toContain('Prueba con luis.mora3@platinumagency.com.mx');
  });
});
