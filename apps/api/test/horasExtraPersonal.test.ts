import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS_POR_ROL, ROLES, type Rol } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createHorasExtraPersonalModule, crearServicioHorasExtraPersonal } from '../src/modules/horas-extra-personal';
import {
  HorasExtraPersonalRepository,
  type EntradaAbierta,
  type HoraExtraPersonalCambios,
  type HoraExtraPersonalNueva,
  type HoraExtraPersonalRow,
  type PersonaConTurno,
} from '../src/modules/horas-extra-personal/horasExtraPersonal.repository';
import type { AvisoUsuario } from '../src/modules/avisos/avisar';
import { MemoryAuditLogger } from './helpers/memoryAudit';

// 2026-11-23 es lunes; la hora local es UTC-6 (America/Mexico_City).
const hora = (hhmm: string, fecha = '2026-11-23') => new Date(`${fecha}T${hhmm}:00-06:00`);
const NOCHE = { horaEntrada: '21:00', horas: 12, dias: { tipo: 'diario' } as const };

const persona = (id: number, nombre: string, rol: Rol, propietarioId: number | null, turno: PersonaConTurno['turno'] = NOCHE, turnoDesde = '2026-01-01'): PersonaConTurno => ({
  id,
  nombre,
  rol,
  propietarioId,
  turno,
  turnoDesde: turno ? turnoDesde : null,
});

class Memoria extends HorasExtraPersonalRepository {
  gente: PersonaConTurno[] = [];
  filas: HoraExtraPersonalRow[] = [];
  entradas: (EntradaAbierta & { usuarioId: number })[] = [];
  private seq = 0;
  private de = (id: number) => this.gente.find((p) => p.id === id)!;
  async persona(id: number) {
    return this.gente.find((p) => p.id === id) ?? null;
  }
  async entradasSinSalida(desde: Date) {
    return this.entradas.filter((e) => e.registradaEn >= desde);
  }
  async porEntrada(entradaId: number) {
    return this.filas.find((f) => f.entradaId === entradaId) ?? null;
  }
  async findById(id: number) {
    return this.filas.find((f) => f.id === id) ?? null;
  }
  async crear(d: HoraExtraPersonalNueva) {
    const p = this.de(d.usuarioId);
    const entrada = this.entradas.find((e) => e.entradaId === d.entradaId);
    const f: HoraExtraPersonalRow = {
      id: ++this.seq,
      usuarioId: d.usuarioId,
      usuarioNombre: p.nombre,
      usuarioRol: p.rol,
      propietarioId: p.propietarioId,
      entradaId: d.entradaId,
      entradaEn: entrada?.registradaEn ?? null,
      fecha: d.fecha,
      desde: d.desde,
      hasta: d.hasta,
      minutos: d.minutos,
      estado: d.estado,
      resueltoPorId: null,
      resueltoPorNombre: null,
      resueltoEn: null,
      notaResolucion: null,
      escaladaEn: null,
      createdAt: ahora,
    };
    this.filas.push(f);
    return f;
  }
  async actualizar(id: number, c: HoraExtraPersonalCambios) {
    const f = this.filas.find((x) => x.id === id)!;
    Object.assign(f, c);
    if (c.resueltoPorId) f.resueltoPorNombre = this.de(c.resueltoPorId)?.nombre ?? null;
    return f;
  }
  async listar(vista: 'por_aprobar' | 'todas', cartera: number | undefined, soloEscaladas = false) {
    return this.filas
      .filter((f) => !soloEscaladas || !!f.escaladaEn)
      .filter((f) => vista === 'todas' || ['abierta', 'por_aprobar', 'sin_salida'].includes(f.estado))
      .filter((f) => cartera === undefined || f.propietarioId === cartera || f.usuarioId === cartera);
  }
  async abiertas() {
    return this.filas.filter((f) => f.estado === 'abierta');
  }
  async sinResponder(antes: Date) {
    return this.filas.filter((f) => ['por_aprobar', 'sin_salida'].includes(f.estado) && !f.escaladaEn && f.createdAt < antes);
  }
  /** Como la base: personal de oficina (no supervisores ni guardias) con el permiso de su rol (A-213). */
  async conPermiso(permiso: string, excluirId?: number) {
    return this.gente.filter((p) => p.rol !== ROLES.SUPERVISOR && p.rol !== ROLES.GUARDIA && ((PERMISOS_POR_ROL as Record<string, readonly string[]>)[p.rol]).includes(permiso) && p.id !== excluirId).map((p) => p.id);
  }
}

let repo: Memoria;
let ahora: Date;
let avisos: { ids: number[]; aviso: AvisoUsuario }[];
let audit: MemoryAuditLogger;
let app: ReturnType<typeof createApp>;
let servicio: ReturnType<typeof crearServicioHorasExtraPersonal>;

const token = (id: number, rol: Rol, esSuperAdmin = false) => signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol], esSuperAdmin, propietarioId: null });
const ADMIN10 = token(10, ROLES.ADMIN);
const ADMIN11 = token(11, ROLES.ADMIN);
const RH30 = token(30, ROLES.RH);
const SUP5 = token(5, ROLES.SUPERVISOR);
const GUARDIA = token(20, ROLES.GUARDIA);
const get = (t: string, url = '') => request(app).get(`/api/horas-extra-personal${url}`).set('Authorization', `Bearer ${t}`);
const resolver = (t: string, id: number, body: object) => request(app).post(`/api/horas-extra-personal/${id}/resolver`).set('Authorization', `Bearer ${t}`).send(body);

beforeEach(() => {
  repo = new Memoria();
  repo.gente = [
    persona(10, 'Admin Uno', ROLES.ADMIN, 1, null),
    persona(11, 'Admin Dos', ROLES.ADMIN, 1, null),
    persona(5, 'Edgar Noche', ROLES.SUPERVISOR, 10),
    persona(6, 'Sin Dueño', ROLES.SUPERVISOR, null),
    persona(7, 'Sin Turno', ROLES.SUPERVISOR, 10, null),
    persona(8, 'De Otro Admin', ROLES.SUPERVISOR, 11),
    persona(30, 'Rocío RH', ROLES.RH, 1, NOCHE),
    persona(31, 'Samir RH', ROLES.RH, 1, null),
  ];
  avisos = [];
  audit = new MemoryAuditLogger();
  ahora = hora('09:00', '2026-11-24');
  const avisar = async (ids: number[], aviso: AvisoUsuario) => void avisos.push({ ids, aviso });
  servicio = crearServicioHorasExtraPersonal({ repo, audit, avisar, ahora: () => ahora });
  app = createApp([createHorasExtraPersonalModule({ repo, audit, avisar, ahora: () => ahora })]);
});

/** Entrada del lunes a las 9:05 pm de esa persona (su turno acaba el martes a las 9:00 am). */
const entrada = (usuarioId: number, entradaId = 1, hhmm = '21:05') => {
  const e = { entradaId, usuarioId, registradaEn: hora(hhmm), persona: repo.gente.find((p) => p.id === usuarioId)! };
  repo.entradas.push(e);
  return e;
};
const salir = (usuarioId: number, hhmm: string, entradaId = 1, entradaHhmm = '21:05') =>
  servicio.alSalir({ entradaId, usuarioId, entradaEn: hora(entradaHhmm), salida: hora(hhmm, '2026-11-24') });

describe('horas extra al checar la salida (A-148)', () => {
  it('una salida pasada la tolerancia deja horas extra por aprobar y avisa a los administradores (A-150)', async () => {
    await salir(5, '10:30');
    expect(repo.filas).toHaveLength(1);
    expect(repo.filas[0]).toMatchObject({ usuarioId: 5, estado: 'por_aprobar', minutos: 90, fecha: '2026-11-23', entradaId: 1 });
    expect(repo.filas[0].desde.toISOString()).toBe(hora('09:00', '2026-11-24').toISOString());
    expect(avisos).toHaveLength(1);
    expect(avisos[0].ids).toEqual([10, 11]);
    expect(avisos[0].aviso).toMatchObject({ tipo: 'horas_extra', titulo: 'Horas extra por aprobar', ruta: '/horas-extra-personal' });
    expect(avisos[0].aviso.mensaje).toContain('Edgar Noche');
  });

  it('dentro de la tolerancia (15 min) no hay horas extra', async () => {
    await salir(5, '09:15');
    expect(repo.filas).toHaveLength(0);
    await salir(5, '09:16', 2);
    expect(repo.filas).toHaveLength(1);
  });

  it('quien no lleva turno no genera horas extra', async () => {
    await servicio.alSalir({ entradaId: 9, usuarioId: 7, entradaEn: hora('21:05'), salida: hora('12:00', '2026-11-24') });
    expect(repo.filas).toHaveLength(0);
  });

  it('antes de la fecha en que recibió el turno, o en un día que no le toca, tampoco', async () => {
    repo.gente.push(persona(12, 'Reciente', ROLES.SUPERVISOR, 10, NOCHE, '2026-11-25'));
    await servicio.alSalir({ entradaId: 3, usuarioId: 12, entradaEn: hora('21:05'), salida: hora('12:00', '2026-11-24') });
    expect(repo.filas).toHaveLength(0);
    // Turno solo de lunes a viernes: el sábado no le toca.
    repo.gente.push(persona(13, 'Entre Semana', ROLES.SUPERVISOR, 10, { horaEntrada: '21:00', horas: 12, dias: { tipo: 'semanal', semana: [1, 2, 3, 4, 5] } }));
    await servicio.alSalir({ entradaId: 4, usuarioId: 13, entradaEn: hora('21:05', '2026-11-28'), salida: hora('12:00', '2026-11-29') });
    expect(repo.filas).toHaveLength(0);
  });

  it('a quién le toca decidir: los administradores (jefe de supervisores); RH nunca de primera línea ni las suyas (A-202)', async () => {
    // Un supervisor, tenga o no dueño, va a todos los administradores.
    await salir(6, '10:30', 1);
    expect(avisos.at(-1)!.ids).toEqual([10, 11]);
    await servicio.alSalir({ entradaId: 6, usuarioId: 8, entradaEn: hora('21:05'), salida: hora('11:00', '2026-11-24') });
    expect(avisos.at(-1)!.ids).toEqual([10, 11]);
    // Un administrador con turno va a los otros administradores, no a RH.
    repo.gente.find((p) => p.id === 10)!.turno = NOCHE;
    repo.gente.find((p) => p.id === 10)!.turnoDesde = '2026-01-01';
    await servicio.alSalir({ entradaId: 3, usuarioId: 10, entradaEn: hora('21:05'), salida: hora('11:00', '2026-11-24') });
    expect(avisos.at(-1)!.ids).toEqual([11]);
    // RH con turno: a los administradores (RH no aprueba las suyas).
    await servicio.alSalir({ entradaId: 4, usuarioId: 30, entradaEn: hora('21:05'), salida: hora('11:00', '2026-11-24') });
    expect(avisos.at(-1)!.ids).toEqual([10, 11]);
    // Sin otro administrador, las de un administrador pasan a RH.
    repo.gente = repo.gente.filter((p) => p.id !== 11);
    await servicio.alSalir({ entradaId: 5, usuarioId: 10, entradaEn: hora('21:05'), salida: hora('11:00', '2026-11-25') });
    expect(avisos.at(-1)!.ids).toEqual([30, 31]);
    // Y sin administradores, las de un supervisor van a RH.
    repo.gente = repo.gente.filter((p) => p.rol !== ROLES.ADMIN && p.id !== 31);
    await servicio.alSalir({ entradaId: 7, usuarioId: 6, entradaEn: hora('21:05'), salida: hora('12:00', '2026-11-24') });
    expect(avisos.at(-1)!.ids).toEqual([30]);
  });
});

describe('vigilancia del servidor (A-148)', () => {
  it('sigue en turno pasada la hora de salida: abre el registro una sola vez y avisa', async () => {
    entrada(5);
    ahora = hora('09:10', '2026-11-24');
    await servicio.revisar();
    expect(repo.filas).toHaveLength(0);
    ahora = hora('09:16', '2026-11-24');
    await servicio.revisar();
    expect(repo.filas).toHaveLength(1);
    expect(repo.filas[0]).toMatchObject({ estado: 'abierta', hasta: null, minutos: null });
    expect(avisos).toHaveLength(1);
    expect(avisos[0].ids).toEqual([10, 11]);
    expect(avisos[0].aviso.titulo).toBe('Sigue en turno pasada su hora de salida');
    await servicio.revisar();
    expect(repo.filas).toHaveLength(1);
    expect(avisos).toHaveLength(1);
  });

  it('al checar la salida, el registro abierto pasa a por aprobar con sus horas', async () => {
    entrada(5);
    ahora = hora('09:30', '2026-11-24');
    await servicio.revisar();
    avisos.length = 0;
    await salir(5, '11:00');
    expect(repo.filas).toHaveLength(1);
    expect(repo.filas[0]).toMatchObject({ estado: 'por_aprobar', minutos: 120 });
    expect(avisos[0].aviso.titulo).toBe('Horas extra por aprobar');
  });

  it('pasadas 30 horas sin salida queda "sin salida"', async () => {
    entrada(5);
    ahora = hora('09:30', '2026-11-24');
    await servicio.revisar();
    avisos.length = 0;
    ahora = hora('04:00', '2026-11-25');
    await servicio.revisar();
    expect(repo.filas[0].estado).toBe('sin_salida');
    expect(avisos[0].aviso.titulo).toBe('Horas extra sin salida');
  });

  it('sin respuesta en 12 horas el aviso sube a RH y a los administradores, una sola vez', async () => {
    await salir(5, '10:30');
    avisos.length = 0;
    ahora = new Date(repo.filas[0].createdAt.getTime() + 11 * 3_600_000);
    await servicio.revisar();
    expect(avisos).toHaveLength(0);
    ahora = new Date(repo.filas[0].createdAt.getTime() + 13 * 3_600_000);
    await servicio.revisar();
    expect(avisos).toHaveLength(1);
    expect(avisos[0].ids.sort()).toEqual([10, 11, 30, 31]);
    expect(repo.filas[0].escaladaEn).not.toBeNull();
    await servicio.revisar();
    expect(avisos).toHaveLength(1);
  });
});

describe('ver y resolver (A-148)', () => {
  beforeEach(async () => {
    await salir(5, '10:30'); // de la cartera del admin 10
    await servicio.alSalir({ entradaId: 2, usuarioId: 8, entradaEn: hora('21:05'), salida: hora('11:00', '2026-11-24') }); // del admin 11
    avisos.length = 0;
  });

  it('los administradores ven lo pendiente; RH solo lo que lleva 12 h sin respuesta; el supervisor no ve nada (A-202)', async () => {
    expect((await get(ADMIN10)).body.data.map((h: { persona: { id: number } }) => h.persona.id).sort()).toEqual([5, 8]);
    expect((await get(ADMIN11)).body.data).toHaveLength(2);
    expect((await get(RH30)).body.data).toHaveLength(0);
    repo.filas[0].escaladaEn = ahora;
    expect((await get(RH30)).body.data.map((h: { persona: { id: number } }) => h.persona.id)).toEqual([5]);
    // Supervisor: tiene el permiso de decidir las de sus guardias, pero las del personal no son suyas.
    expect((await get(SUP5)).body.data).toEqual([]);
    expect((await resolver(SUP5, repo.filas[0].id, { decision: 'aprobar' })).status).toBe(403);
    expect((await get(GUARDIA)).status).toBe(403);
    expect((await request(app).get('/api/horas-extra-personal')).status).toBe(401);
  });

  it('quien decide nunca ve el historial: lo resuelto sale de su lista aunque pida «todas» (A-202)', async () => {
    const id = repo.filas[0].id;
    expect((await resolver(ADMIN10, id, { decision: 'aprobar' })).status).toBe(200);
    expect((await get(ADMIN10)).body.data).toHaveLength(1);
    expect((await get(ADMIN10, '?vista=todas')).body.data).toHaveLength(1);
  });

  it('aprobar guarda quién y cuándo, avisa a la persona y deja rastro; el motivo es opcional', async () => {
    const id = repo.filas[0].id;
    const r = await resolver(ADMIN10, id, { decision: 'aprobar', nota: 'Cubrió una emergencia' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ estado: 'aprobada', resolucion: { por: 'Admin Uno', nota: 'Cubrió una emergencia' } });
    expect(avisos[0]).toMatchObject({ ids: [5] });
    expect(avisos[0].aviso.titulo).toBe('Horas extra aprobadas');
    // RH se entera, como información y sin enlace: quién decidió y el motivo (A-205).
    expect(avisos[1].ids).toEqual([30, 31]);
    expect(avisos[1].aviso.titulo).toBe('Para tu información: horas extra aprobadas');
    expect(avisos[1].aviso.mensaje).toContain('Admin Uno aprobó');
    expect(avisos[1].aviso.mensaje).toContain('Cubrió una emergencia');
    expect(avisos[1].aviso.ruta).toBeNull();
    expect(audit.acciones()).toContain('horas_extra_personal.aprobar');
  });

  it('rechazar pide el motivo', async () => {
    const id = repo.filas[0].id;
    expect((await resolver(ADMIN10, id, { decision: 'rechazar' })).status).toBe(400);
    const r = await resolver(ADMIN10, id, { decision: 'rechazar', nota: 'No estaba autorizado' });
    expect(r.status).toBe(200);
    expect(r.body.data.estado).toBe('rechazada');
    expect(avisos.at(-1)!.aviso.mensaje).toContain('No estaba autorizado');
    // Ya resuelta: no se puede volver a resolver.
    expect((await resolver(ADMIN10, id, { decision: 'aprobar' })).status).toBe(409);
  });

  it('cualquier administrador resuelve las de cualquier persona; RH solo las que llevan 12 h sin respuesta (A-202)', async () => {
    const ajena = repo.filas.find((f) => f.usuarioId === 8)!.id;
    expect((await resolver(ADMIN10, ajena, { decision: 'aprobar' })).status).toBe(200);
    const otra = repo.filas.find((f) => f.usuarioId === 5)!;
    expect((await resolver(RH30, otra.id, { decision: 'aprobar' })).status).toBe(403);
    otra.escaladaEn = ahora;
    expect((await resolver(RH30, otra.id, { decision: 'aprobar' })).status).toBe(200);
  });

  it('nadie resuelve sus propias horas extra', async () => {
    await servicio.alSalir({ entradaId: 7, usuarioId: 30, entradaEn: hora('21:05'), salida: hora('11:00', '2026-11-24') });
    const propia = repo.filas.find((f) => f.usuarioId === 30)!;
    // Ni siquiera cuando ya subió por falta de respuesta.
    propia.escaladaEn = ahora;
    expect((await resolver(RH30, propia.id, { decision: 'aprobar' })).status).toBe(403);
  });

  it('solo se aprueban las que ya terminaron; las abiertas solo se rechazan', async () => {
    entrada(6, 20);
    ahora = hora('09:30', '2026-11-24');
    await servicio.revisar();
    const abierta = repo.filas.find((f) => f.estado === 'abierta')!.id;
    expect((await resolver(ADMIN10, abierta, { decision: 'aprobar' })).status).toBe(409);
    expect((await resolver(ADMIN10, abierta, { decision: 'rechazar', nota: 'Se le olvidó checar' })).status).toBe(200);
  });
});
