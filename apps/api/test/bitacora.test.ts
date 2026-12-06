import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS_POR_ROL, ROLES, type Rol } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createBitacoraModule } from '../src/modules/bitacora';
import { sinMedidas, type MedidaNueva } from '../src/modules/medidas/medidas';
import { BitacoraRepository, type EventoBitacoraRow } from '../src/modules/bitacora/bitacora.repository';
import { sinAlcance } from '../src/modules/sitios/alcance';
import { MemoryAuditLogger } from './helpers/memoryAudit';

const NOMBRES: Record<number, string> = { 2: 'Supervisora' };

class MemoryBitacoraRepository extends BitacoraRepository {
  eventosGuardados: EventoBitacoraRow[] = [];

  async existeGuardia(usuarioId: number) {
    return usuarioId === 10;
  }
  async eventos(usuarioId: number, desde: Date, hasta: Date) {
    return this.eventosGuardados
      .filter((e) => e.usuarioId === usuarioId && e.ocurrioEn >= desde && e.ocurrioEn < hasta)
      .sort((a, b) => b.ocurrioEn.getTime() - a.ocurrioEn.getTime());
  }
  async eventosDeTodos(tipos: readonly EventoBitacoraRow['tipo'][], desde: Date, hasta: Date) {
    return this.eventosGuardados
      .filter((e) => tipos.includes(e.tipo) && e.ocurrioEn >= desde && e.ocurrioEn < hasta)
      .sort((a, b) => b.ocurrioEn.getTime() - a.ocurrioEn.getTime());
  }
  async guardiasActivos() {
    return [
      { id: 10, nombre: 'Juan Pérez', email: 'juan@x.mx', fotoClave: null },
      { id: 11, nombre: 'Ana López', email: 'ana@x.mx', fotoClave: null },
    ];
  }
  async findById(id: number) {
    const e = this.eventosGuardados.find((x) => x.id === id);
    return e ? structuredClone(e) : null;
  }
  async comentar(eventoId: number, autorId: number, texto: string) {
    const e = this.eventosGuardados.find((x) => x.id === eventoId)!;
    e.comentarios.push({
      id: e.comentarios.length + 1,
      texto,
      autor: NOMBRES[autorId],
      createdAt: new Date(),
    });
  }
  async revertir(eventoId: number) {
    Object.assign(this.eventosGuardados.find((x) => x.id === eventoId)!, {
      justificacion: null,
      justificadoPor: null,
      justificadoEn: null,
      decision: null,
      decididoPor: null,
      decididoEn: null,
      decisionMotivo: null,
    });
  }
  async crearFaltaDesde(e: EventoBitacoraRow, en: Date) {
    const previa = this.eventosGuardados.find(
      (x) => x.tipo === 'falta' && x.usuarioId === e.usuarioId && x.sitio?.id === e.sitio?.id && x.datos !== null,
    );
    if (previa) {
      Object.assign(this.eventosGuardados.find((x) => x.id === e.id)!, { decision: 'superado', decididoEn: en });
      return previa.id;
    }
    const id = this.eventosGuardados.length + 100;
    this.eventosGuardados.push({ ...evento(id, 'falta', en.toISOString(), e.usuarioId), sitio: e.sitio });
    Object.assign(this.eventosGuardados.find((x) => x.id === e.id)!, { decision: 'superado', decididoEn: en });
    return id;
  }
  async decidir(eventoId: number, porId: number, decision: 'asistencia' | 'falta', en: Date, motivo?: string) {
    Object.assign(
      this.eventosGuardados.find((x) => x.id === eventoId)!,
      {
        decision,
        decididoPor: NOMBRES[porId],
        decididoEn: en,
        decisionMotivo: motivo ?? null,
      },
    );
  }
  async justificar(eventoId: number, porId: number, motivo: string, en: Date) {
    Object.assign(
      this.eventosGuardados.find((x) => x.id === eventoId)!,
      {
        justificacion: motivo,
        justificadoPor: NOMBRES[porId],
        justificadoEn: en,
      },
    );
  }
}

const evento = (
  id: number,
  tipo: EventoBitacoraRow['tipo'],
  ocurrioEn: string,
  usuarioId = 10,
): EventoBitacoraRow => ({
  id,
  usuarioId,
  guardia: { id: usuarioId, nombre: usuarioId === 10 ? 'Juan Pérez' : 'Ana López', email: 'x@x.mx' },
  tipo,
  ocurrioEn: new Date(ocurrioEn),
  detalle: `Evento ${id}`,
  datos: null,
  marcacionId: null,
  sitio: null,
  actor: null,
  fotoMarca: null,
  incidencia: null,
  justificacion: null,
  justificadoPor: null,
  justificadoEn: null,
  decision: null,
  decididoPor: null,
  decididoEn: null,
  decisionMotivo: null,
  comentarios: [],
});

let repo: MemoryBitacoraRepository;
let audit: MemoryAuditLogger;
let medidas: MedidaNueva[];
let atencion: string[];
let app: ReturnType<typeof createApp>;

const token = (rol: Rol) =>
  `Bearer ${signAccessToken({ id: 2, email: 'u2@x.mx', rol, permisos: PERMISOS_POR_ROL[rol] })}`;
const como = (rol: Rol) => ({
  get: (u: string) => request(app).get(`/api/bitacora${u}`).set('Authorization', token(rol)),
  post: (u: string, b: object) =>
    request(app).post(`/api/bitacora${u}`).set('Authorization', token(rol)).send(b),
});
const sup = () => como(ROLES.SUPERVISOR);

beforeEach(() => {
  repo = new MemoryBitacoraRepository();
  audit = new MemoryAuditLogger();
  medidas = [];
  atencion = [];
  repo.eventosGuardados = [
    evento(1, 'retardo', '2026-10-05T14:00:00.000Z'),
    evento(2, 'asignacion', '2026-10-20T15:00:00.000Z'),
    // 30 de septiembre a las 20:00 en CDMX: es del mes anterior.
    evento(3, 'retardo', '2026-10-01T02:00:00.000Z'),
  ];
  app = createApp([
    createBitacoraModule({
      repo,
      audit,
      ahora: () => new Date('2026-10-21T18:00:00.000Z'),
      alcance: sinAlcance,
      medidas: { ...sinMedidas, aplicar: async (m) => void medidas.push(m) },
      atencion: {
        atender: async (e, a) => void atencion.push(`atendido ${(e as { id: number }).id}: ${a.resultado}`),
        reabrir: async (e) => void atencion.push(`reabierto ${(e as { id: number }).id}`),
      },
    }),
  ]);
});

describe('bitácora del guardia (DA-41)', () => {
  it('solo admin y supervisor; el guardia y el cliente no la ven', async () => {
    expect((await como(ROLES.GUARDIA).get('/guardias/10?mes=2026-10')).status).toBe(403);
    // El cliente tiene el permiso de ver asistencia (portal), pero no la bitácora interna.
    expect((await como(ROLES.CLIENTE).get('/guardias/10?mes=2026-10')).status).toBe(403);
    expect((await como(ROLES.CLIENTE).get('/incidencias/guardias?mes=2026-10')).status).toBe(403);
    expect((await como(ROLES.CLIENTE).post('/eventos/1/justificar', { categoria: 'permiso' })).status).toBe(403);
    expect((await como(ROLES.ADMIN).get('/guardias/10?mes=2026-10')).status).toBe(200);
  });

  it('RH la lee pero no decide, confirma, comenta ni justifica (A-196)', async () => {
    expect((await como(ROLES.RH).get('/guardias/10?mes=2026-10')).status).toBe(200);
    expect((await como(ROLES.RH).get('/incidencias/guardias?mes=2026-10')).status).toBe(200);
    expect((await como(ROLES.RH).get('/incidencias?mes=2026-10')).status).toBe(200);
    expect((await como(ROLES.RH).post('/eventos/1/justificar', { categoria: 'permiso' })).status).toBe(403);
    expect((await como(ROLES.RH).post('/eventos/1/decidir', { decision: 'aceptar' })).status).toBe(403);
    expect((await como(ROLES.RH).post('/eventos/1/comentarios', { texto: 'hola' })).status).toBe(403);
    expect((await como(ROLES.RH).post('/eventos/1/confirmar-falta', {})).status).toBe(403);
  });

  it('eventos del mes en la zona del negocio, del más nuevo al más viejo', async () => {
    const res = await sup().get('/guardias/10?mes=2026-10');
    expect(res.body.data.map((e: { id: number }) => e.id)).toEqual([2, 1]);
    expect((await sup().get('/guardias/99?mes=2026-10')).status).toBe(404);
  });

  it('las líneas de jornada extraordinaria solo las ve RH (informes.tiempo_extra); el supervisor y el administrador no (A-214)', async () => {
    repo.eventosGuardados.push(evento(8, 'horas_extra', '2026-10-06T15:00:00.000Z'));
    const ids = (res: { body: { data: { id: number }[] } }) => res.body.data.map((e) => e.id);
    expect(ids(await sup().get('/guardias/10?mes=2026-10'))).toEqual([2, 1]);
    expect(ids(await como(ROLES.ADMIN).get('/guardias/10?mes=2026-10'))).toEqual([2, 1]);
    expect(ids(await como(ROLES.RH).get('/guardias/10?mes=2026-10'))).toEqual([2, 8, 1]);
  });

  it('comenta cualquier evento y queda en auditoría', async () => {
    const res = await sup().post('/eventos/2/comentarios', { texto: '  Se le explicó el horario  ' });
    expect(res.status).toBe(201);
    expect(res.body.data.comentarios).toEqual([
      expect.objectContaining({ texto: 'Se le explicó el horario', autor: 'Supervisora' }),
    ]);
    expect(audit.acciones()).toEqual(['bitacora.comentar']);
    expect((await sup().post('/eventos/2/comentarios', { texto: ' ' })).status).toBe(400);
  });

  it('justifica solo retardos, salidas, comida fuera y faltas; una vez', async () => {
    const res = await sup().post('/eventos/1/justificar', { categoria: 'enfermedad', nota: 'Cita en el IMSS' });
    expect(res.status).toBe(200);
    expect(res.body.data.justificacion).toEqual({
      motivo: 'Enfermedad o cita médica: Cita en el IMSS',
      por: 'Supervisora',
      en: '2026-10-21T18:00:00.000Z',
    });
    expect(audit.acciones()).toEqual(['bitacora.justificar']);
    expect((await sup().post('/eventos/1/justificar', { categoria: 'permiso' })).status).toBe(409);
    expect((await sup().post('/eventos/2/justificar', { categoria: 'permiso' })).status).toBe(400);
    expect((await sup().post('/eventos/99/justificar', { categoria: 'permiso' })).status).toBe(404);
  });

  it('incidencias por guardia: asistencia y rostro del mes, sin justificadas; pendientes primero', async () => {
    repo.eventosGuardados.push(
      evento(4, 'salida_anticipada', '2026-10-06T14:00:00.000Z', 11),
      { ...evento(5, 'incidencia_rostro', '2026-10-07T14:00:00.000Z', 11), incidencia: null },
      evento(6, 'retardo', '2026-10-08T14:00:00.000Z', 11),
    );
    // La de rostro ya revisada; el retardo de Ana justificado; el de Juan solo tiene una nota (una nota no lo atiende).
    repo.eventosGuardados[4].incidencia = {
      id: 1,
      motivo: 'pantalla',
      fotoClave: 'intentos/a.jpg',
      revisadaPor: 'Supervisora',
      revisadaEn: new Date('2026-10-07T15:00:00.000Z'),
      conclusion: 'falsa_alarma',
      nota: null,
    };
    Object.assign(repo.eventosGuardados[5], { justificacion: 'IMSS', justificadoEn: new Date() });
    repo.eventosGuardados[0].comentarios.push({ id: 1, texto: 'ok', autor: null, createdAt: new Date() });

    const res = await sup().get('/incidencias/guardias?mes=2026-10');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      // La de rostro del guardia 11 ya se revisó: cuenta como incidencia del mes, pero ya no está pendiente (A-200).
      { guardia: expect.objectContaining({ id: 11 }), asistencia: 1, rostro: 1, pendientes: 1, pendientesAsistencia: 1, pendientesRostro: 0 },
      { guardia: expect.objectContaining({ id: 10 }), asistencia: 1, rostro: 0, pendientes: 1, pendientesAsistencia: 1, pendientesRostro: 0 },
    ]);
    expect((await como(ROLES.GUARDIA).get('/incidencias/guardias?mes=2026-10')).status).toBe(403);
  });

  it('una nota no atiende lo justificable, pero sí lo que no se puede justificar (racha)', async () => {
    repo.eventosGuardados.push(evento(4, 'racha', '2026-10-06T14:00:00.000Z', 11));
    const ids = async (q: string) =>
      (await sup().get(`/incidencias?mes=2026-10&guardia=11${q}`)).body.data.items.map((e: { id: number }) => e.id);
    expect(await ids('&estado=pendientes')).toContain(4);
    repo.eventosGuardados[repo.eventosGuardados.length - 1].comentarios.push({
      id: 9,
      texto: 'se habló',
      autor: null,
      createdAt: new Date(),
    });
    expect(await ids('&estado=pendientes')).not.toContain(4);
    expect(await ids('&estado=atendidas')).toContain(4);
  });

  it('lista general de incidencias con filtro por clase, estado y guardia', async () => {
    repo.eventosGuardados.push(
      evento(4, 'incidencia_rostro', '2026-10-06T14:00:00.000Z', 11),
      evento(5, 'grupo_alta', '2026-10-06T15:00:00.000Z', 11),
    );
    const ids = async (q: string) =>
      (await sup().get(`/incidencias?mes=2026-10${q}`)).body.data.items.map((e: { id: number }) => e.id);
    expect(await ids('')).toEqual([4, 1]);
    expect(await ids('&clase=rostro')).toEqual([4]);
    expect(await ids('&estado=pendientes&q=juan')).toEqual([1]);
    expect(await ids('&estado=atendidas')).toEqual([]);
  });

  it('el supervisor solo ve a los guardias de sus sitios (DA-45)', async () => {
    repo.eventosGuardados.push(evento(4, 'retardo', '2026-10-06T14:00:00.000Z', 11));
    app = createApp([
      createBitacoraModule({
        repo,
        audit,
        alcance: async () => ({ sitioIds: new Set([2]), guardiaIds: new Set([11]) }),
      }),
    ]);
    expect((await sup().get('/guardias/10?mes=2026-10')).status).toBe(404);
    const porGuardia = await sup().get('/incidencias/guardias?mes=2026-10');
    expect(porGuardia.body.data.map((f: { guardia: { id: number } }) => f.guardia.id)).toEqual([11]);
    const todas = await sup().get('/incidencias?mes=2026-10');
    expect(todas.body.data.items.map((e: { id: number }) => e.id)).toEqual([4]);
    expect((await sup().post('/eventos/1/comentarios', { texto: 'hola' })).status).toBe(404);
  });

  it('justificar pide el motivo de la lista y "otro" exige explicarlo (A-48)', async () => {
    expect((await sup().post('/eventos/1/justificar', {})).status).toBe(400);
    const sinNota = await sup().post('/eventos/1/justificar', { categoria: 'otro' });
    expect(sinNota.status).toBe(400);
    expect(sinNota.body.error.details[0].path).toBe('nota');
    const ok = await sup().post('/eventos/1/justificar', { categoria: 'otro', nota: 'Bloqueo en la autopista' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.justificacion.motivo).toBe('Otro: Bloqueo en la autopista');
  });

  it('confirmar una falta: motivo obligatorio, cuenta como falta y puede llevar medida (A-48)', async () => {
    repo.eventosGuardados.push(evento(6, 'falta', '2026-10-09T16:00:00.000Z'), evento(7, 'retardo', '2026-10-09T14:00:00.000Z'));
    expect((await sup().post('/eventos/6/confirmar-falta', {})).status).toBe(400);
    expect((await sup().post('/eventos/6/confirmar-falta', { categoria: 'otro' })).status).toBe(400);
    // Solo se confirma una falta.
    expect((await sup().post('/eventos/7/confirmar-falta', { categoria: 'sin_aviso' })).status).toBe(400);
    const res = await sup().post('/eventos/6/confirmar-falta', { categoria: 'sin_aviso', medida: 'llamada_atencion' });
    expect(res.status).toBe(200);
    expect(res.body.data.decision).toEqual({
      tipo: 'falta',
      por: 'Supervisora',
      en: '2026-10-21T18:00:00.000Z',
      motivo: 'No se presentó y no avisó',
    });
    expect(medidas).toEqual([
      expect.objectContaining({ usuarioId: 10, tipo: 'llamada_atencion', origen: 'falta', eventoId: 6, actorId: 2 }),
    ]);
    expect(audit.acciones()).toEqual(['bitacora.confirmar_falta', 'bitacora.aplicar_medida']);
    // Ya decidida: ni se justifica ni se confirma otra vez; deja de estar pendiente.
    expect((await sup().post('/eventos/6/confirmar-falta', { categoria: 'sin_aviso' })).status).toBe(409);
    const lista = await sup().get('/incidencias?mes=2026-10&estado=pendientes');
    expect(lista.body.data.items.map((e: { id: number }) => e.id)).not.toContain(6);
  });

  it('confirmar un "No se presentó" crea la falta sin esperar las 2 h y cierra el aviso (A-48)', async () => {
    repo.eventosGuardados.push(evento(11, 'no_se_presento', '2026-10-13T14:15:00.000Z'));
    const res = await sup().post('/eventos/11/confirmar-falta', { categoria: 'sin_aviso', medida: 'amonestacion' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      tipo: 'falta',
      decision: { tipo: 'falta', motivo: 'No se presentó y no avisó' },
    });
    expect(medidas).toEqual([expect.objectContaining({ tipo: 'amonestacion', eventoId: res.body.data.id })]);
    expect((await sup().post('/eventos/11/confirmar-falta', { categoria: 'sin_aviso' })).status).toBe(409);
  });

  it('una falta sin revisar no cuenta; confirmada sí; justificada no (A-51)', async () => {
    repo.eventosGuardados.push(
      evento(20, 'falta', '2026-10-14T16:00:00.000Z'),
      evento(21, 'falta', '2026-10-15T16:00:00.000Z'),
      evento(22, 'falta', '2026-10-16T16:00:00.000Z'),
    );
    const faltas = async () =>
      (await sup().get('/incidencias/guardias?mes=2026-10')).body.data.find(
        (f: { guardia: { id: number } }) => f.guardia.id === 10,
      );
    // Las tres sin revisar: solo el retardo del 5 cuenta, y las tres quedan pendientes.
    expect(await faltas()).toMatchObject({ asistencia: 1, pendientes: 4 });
    await sup().post('/eventos/21/confirmar-falta', { categoria: 'sin_aviso' });
    await sup().post('/eventos/22/justificar', { categoria: 'permiso' });
    expect(await faltas()).toMatchObject({ asistencia: 2, pendientes: 2 });
  });

  it('confirmar un "No se presentó" cuyo turno ya tiene falta no crea otra: confirma la existente (A-48)', async () => {
    const sitio = { id: 1, nombre: 'POETAS' };
    repo.eventosGuardados.push(
      { ...evento(30, 'no_se_presento', '2026-10-17T14:15:00.000Z'), sitio },
      { ...evento(31, 'falta', '2026-10-17T16:00:00.000Z'), sitio, datos: { programada: '2026-10-17T14:00:00.000Z' } },
    );
    const total = repo.eventosGuardados.length;
    const res = await sup().post('/eventos/30/confirmar-falta', { categoria: 'sin_aviso' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: 31, tipo: 'falta', decision: { tipo: 'falta' } });
    expect(repo.eventosGuardados).toHaveLength(total);
    expect(repo.eventosGuardados.find((x) => x.id === 30)!.decision).toBe('superado');
  });

  it('una decisión ya tomada es definitiva: no se justifica ni se confirma otra vez (A-52)', async () => {
    repo.eventosGuardados.push(evento(40, 'falta', '2026-10-18T16:00:00.000Z'));
    expect((await sup().post('/eventos/40/confirmar-falta', { categoria: 'sin_aviso' })).status).toBe(200);
    expect((await sup().post('/eventos/40/justificar', { categoria: 'permiso' })).status).toBe(409);
    // Justificada: tampoco se confirma.
    expect((await sup().post('/eventos/1/justificar', { categoria: 'permiso' })).status).toBe(200);
    expect((await sup().post('/eventos/1/confirmar-falta', { categoria: 'sin_aviso' })).status).toBe(400);
  });

  it('solo el admin revierte una decisión, con motivo; el evento vuelve a quedar sin atender (A-52)', async () => {
    repo.eventosGuardados.push(evento(41, 'falta', '2026-10-19T16:00:00.000Z'));
    await sup().post('/eventos/41/confirmar-falta', { categoria: 'sin_aviso' });
    const revertir = (cuerpo: object, rol: Rol = ROLES.ADMIN) => como(rol).post('/eventos/41/revertir', cuerpo);
    expect((await revertir({ categoria: 'error_supervisor' }, ROLES.SUPERVISOR)).status).toBe(403);
    expect((await revertir({})).status).toBe(400);
    expect((await revertir({ categoria: 'otro' })).status).toBe(400);
    const res = await revertir({ categoria: 'nueva_informacion', nota: 'Sí avisó por WhatsApp' });
    expect(res.status).toBe(200);
    expect(res.body.data.decision).toBeNull();
    expect(res.body.data.comentarios.at(-1).texto).toContain('Hay información nueva: Sí avisó por WhatsApp');
    expect(audit.acciones()).toContain('bitacora.revertir_decision');
    // Ya sin decisión: se puede decidir de nuevo (por ejemplo, justificarla) y no hay nada más que revertir.
    expect((await revertir({ categoria: 'error_supervisor' })).status).toBe(409);
    expect((await sup().post('/eventos/41/justificar', { categoria: 'permiso' })).status).toBe(200);
    // Justificada: también se revierte.
    expect((await revertir({ categoria: 'error_supervisor' })).status).toBe(200);
  });

  it('no se revierte lo que cerró el sistema ni mandar a casa (A-52)', async () => {
    repo.eventosGuardados.push(
      { ...evento(42, 'no_se_presento', '2026-10-20T14:15:00.000Z'), decision: 'superado', decididoEn: new Date('2026-10-20T16:00:00.000Z') },
      { ...evento(43, 'retardo', '2026-10-20T14:20:00.000Z'), decision: 'enviado_a_casa', decididoEn: new Date('2026-10-20T14:30:00.000Z') },
    );
    expect((await como(ROLES.ADMIN).post('/eventos/42/revertir', { categoria: 'error_supervisor' })).status).toBe(400);
    expect((await como(ROLES.ADMIN).post('/eventos/43/revertir', { categoria: 'error_supervisor' })).status).toBe(400);
  });

  it('los avisos del evento se actualizan al justificar, confirmar o revertir (A-54)', async () => {
    repo.eventosGuardados.push(evento(50, 'falta', '2026-10-22T16:00:00.000Z'), evento(51, 'falta', '2026-10-23T16:00:00.000Z'));
    await sup().post('/eventos/50/justificar', { categoria: 'permiso' });
    await sup().post('/eventos/51/confirmar-falta', { categoria: 'sin_aviso' });
    await como(ROLES.ADMIN).post('/eventos/51/revertir', { categoria: 'error_supervisor' });
    expect(atencion).toEqual(['atendido 50: Justificada', 'atendido 51: Falta confirmada', 'reabierto 51']);
  });

  it('justificar un retardo deja atendidos también los avisos de su checada (A-54)', async () => {
    repo.eventosGuardados.push({ ...evento(60, 'retardo', '2026-10-25T14:20:00.000Z'), marcacionId: 77 });
    await sup().post('/eventos/60/justificar', { categoria: 'transporte' });
    await como(ROLES.ADMIN).post('/eventos/60/revertir', { categoria: 'error_supervisor' });
    expect(atencion).toEqual(['atendido 60: Justificada', 'atendido 77: Justificado', 'reabierto 60', 'reabierto 77']);
  });

  it('confirmar un "No se presentó" deja atendido su aviso y el de la falta que crea (A-54)', async () => {
    repo.eventosGuardados.push(evento(52, 'no_se_presento', '2026-10-24T14:15:00.000Z'));
    const res = await sup().post('/eventos/52/confirmar-falta', { categoria: 'sin_aviso' });
    expect(atencion).toEqual(['atendido 52: Falta confirmada', `atendido ${res.body.data.id}: Falta confirmada`]);
  });

  it('sin medida (o "ninguna") no se guarda nada en el historial', async () => {
    repo.eventosGuardados.push(evento(6, 'falta', '2026-10-09T16:00:00.000Z'), evento(8, 'falta', '2026-10-10T16:00:00.000Z'));
    expect((await sup().post('/eventos/6/confirmar-falta', { categoria: 'abandono' })).status).toBe(200);
    expect((await sup().post('/eventos/8/confirmar-falta', { categoria: 'abandono', medida: 'ninguna' })).status).toBe(200);
    expect(medidas).toEqual([]);
  });

  it('un "No se presentó" superado por la falta ya no cuenta ni queda pendiente (A-48)', async () => {
    repo.eventosGuardados.push(
      { ...evento(9, 'no_se_presento', '2026-10-11T14:15:00.000Z'), decision: 'superado', decididoEn: new Date('2026-10-11T16:00:00.000Z') },
      evento(10, 'no_se_presento', '2026-10-12T14:15:00.000Z'),
    );
    const res = await sup().get('/incidencias?mes=2026-10&estado=pendientes');
    const ids = res.body.data.items.map((e: { id: number }) => e.id);
    expect(ids).toContain(10);
    expect(ids).not.toContain(9);
    const juan = (await sup().get('/incidencias/guardias?mes=2026-10')).body.data.find(
      (f: { guardia: { id: number } }) => f.guardia.id === 10,
    );
    // "No se presentó" es un aviso y no cuenta aparte; solo cuenta el retardo del 5.
    expect(juan.asistencia).toBe(1);
  });

  it('falta con llegada tarde: el supervisor acepta la asistencia una vez (DA-45)', async () => {
    repo.eventosGuardados.push(
      { ...evento(4, 'falta', '2026-10-07T16:00:00.000Z'), datos: { llegoEn: '2026-10-07T17:05:00.000Z' } },
      evento(5, 'falta', '2026-10-08T16:00:00.000Z'),
    );
    expect((await sup().post('/eventos/5/decidir', { decision: 'asistencia' })).status).toBe(400);
    const res = await sup().post('/eventos/4/decidir', { decision: 'asistencia' });
    expect(res.status).toBe(200);
    expect(res.body.data.decision).toEqual({
      tipo: 'asistencia',
      por: 'Supervisora',
      en: '2026-10-21T18:00:00.000Z',
      motivo: null,
    });
    expect((await sup().post('/eventos/4/decidir', { decision: 'falta' })).status).toBe(409);
    expect(audit.acciones()).toEqual(['bitacora.decidir_falta']);
    // Aceptada: ya no cuenta como falta ni queda pendiente.
    const porGuardia = await sup().get('/incidencias/guardias?mes=2026-10');
    const juan = porGuardia.body.data.find((f: { guardia: { id: number } }) => f.guardia.id === 10);
    // Las faltas sin revisar no cuentan (A-51): quedan pendientes, no sumadas.
    expect(juan).toMatchObject({ asistencia: 1, pendientes: 2 });
  });
});
