import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  PERMISOS_POR_ROL,
  ROLES,
  componerDireccion,
  elementosNecesarios,
  huecosDeVentana,
  parseCoordenadas,
  puestoRequiereDia,
  type DiasTurno,
  type PatronTurno,
  type PuestoData,
  type Rol,
} from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken, type AccionCtx } from '../src/core';
import type { TurnoProgramado } from '../src/modules/asistencia/vigilancia';
import { calcularCobertura, type PuestoCobertura } from '../src/modules/cobertura/cobertura.calculo';
import { calcularPuesto, estadoDeSitio } from '../src/modules/puestos/puestos.estado';
import { PuestosRepository, type PuestoRow } from '../src/modules/puestos/puestos.repository';
import { PuestosService } from '../src/modules/puestos/puestos.service';
import { createSitiosModule } from '../src/modules/sitios';
import { SitiosRepository } from '../src/modules/sitios/sitios.repository';
import { MemoryAuditLogger } from './helpers/memoryAudit';

const SITIO = { id: 1, nombre: 'POETAS' };
const diario: DiasTurno = { tipo: 'diario' };
const unoYUno: DiasTurno = { tipo: 'ciclo', trabaja: 1, descansa: 1 };

const patron = (horaInicio: string, horas: number, dias: DiasTurno, extra: Partial<PatronTurno> = {}): PatronTurno => ({
  tipo: 'fija',
  horas,
  dias,
  horaInicio,
  horaFin: null,
  desde: '2026-10-01',
  hasta: null,
  ...extra,
});

let n = 0;
const turno = (guardiaId: number, nombre: string, p: PatronTurno, extra: Partial<TurnoProgramado> = {}): TurnoProgramado => ({
  asignacionId: ++n,
  puestoId: 1,
  sitio: SITIO,
  guardia: { id: guardiaId, nombre },
  patron: p,
  ...extra,
});

/** Caseta de 24 h desde las 8:00, todos los días, 1 presente. */
const caseta = (extra: Partial<PuestoRow> = {}): PuestoRow => ({
  id: 1,
  sitioId: 1,
  nombre: 'Caseta',
  horas: 24,
  horaEntrada: '08:00',
  dias: { tipo: 'diario' },
  presentes: 1,
  ...extra,
});

// Lunes 2 de noviembre de 2026.
const HOY = '2026-11-02';
/** Juan trabaja los días pares (2, 4, 6…) y Pedro los nones (3, 5, 7…). */
const juan = (extra: Partial<TurnoProgramado> = {}) => turno(10, 'Juan', patron('08:00', 24, unoYUno, { desde: '2026-11-02' }), extra);
const pedro = (extra: Partial<TurnoProgramado> = {}, hora = '08:00') =>
  turno(11, 'Pedro', patron(hora, 24, unoYUno, { desde: '2026-11-03' }), extra);

describe('horas sin cubrir de un puesto (A-102)', () => {
  const ventana = { horaEntrada: '08:00', horas: 24 };
  const cubren = (...t: TurnoProgramado[]) => t.map((x) => ({ patron: x.patron, pausas: x.pausas }));

  it('dos guardias 24x24 en días alternos cubren todos los días', () => {
    for (const f of ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06']) {
      expect(huecosDeVentana(f, ventana, cubren(juan(), pedro()))).toEqual([]);
    }
  });

  it('con un solo guardia 24x24, los días que descansa quedan sin nadie', () => {
    expect(huecosDeVentana('2026-11-02', ventana, cubren(juan()))).toEqual([]);
    expect(huecosDeVentana('2026-11-03', ventana, cubren(juan()))).toEqual([{ desde: '08:00', hasta: '08:00' }]);
  });

  it('si el segundo guardia entra a las 9:00, queda una hora sin cubrir', () => {
    expect(huecosDeVentana('2026-11-03', ventana, cubren(juan(), pedro({}, '09:00')))).toEqual([{ desde: '08:00', hasta: '09:00' }]);
  });

  it('un día de pausa (ausencia o cobertura en otro sitio) deja el día sin nadie', () => {
    const ausente = pedro({ pausas: [{ desde: '2026-11-03', hasta: '2026-11-03' }] });
    expect(huecosDeVentana('2026-11-03', ventana, cubren(juan(), ausente))).toEqual([{ desde: '08:00', hasta: '08:00' }]);
    expect(huecosDeVentana('2026-11-05', ventana, cubren(juan(), ausente))).toEqual([]);
  });

  it('pide a la vez tantos guardias como se indiquen', () => {
    const diurno = { horaEntrada: '08:00', horas: 12 };
    const uno = [{ patron: patron('08:00', 12, diario) }];
    expect(huecosDeVentana('2026-11-02', diurno, uno, 1)).toEqual([]);
    expect(huecosDeVentana('2026-11-02', diurno, uno, 2)).toEqual([{ desde: '08:00', hasta: '20:00' }]);
  });

  it('en ventanas que cruzan la medianoche cuenta el turno del día siguiente y el del anterior', () => {
    const noche = { horaEntrada: '19:00', horas: 12 };
    expect(huecosDeVentana('2026-11-02', noche, [{ patron: patron('19:00', 8, diario) }])).toEqual([{ desde: '03:00', hasta: '07:00' }]);
    // Quien entra a las 3:00 del día siguiente cubre el final de la ventana.
    expect(huecosDeVentana('2026-11-02', noche, [{ patron: patron('19:00', 8, diario) }, { patron: patron('03:00', 8, diario) }])).toEqual([]);
  });

  it('elementos necesarios según horas y días de cada guardia', () => {
    expect(elementosNecesarios({ horas: 24, presentes: 1 }, { horas: 24, dias: unoYUno })).toBe(2);
    expect(elementosNecesarios({ horas: 24, presentes: 1 }, { horas: 12, dias: diario })).toBe(2);
    expect(elementosNecesarios({ horas: 24, presentes: 1 }, { horas: 12, dias: unoYUno })).toBe(4);
    expect(elementosNecesarios({ horas: 12, presentes: 1 }, { horas: 12, dias: diario })).toBe(1);
    expect(elementosNecesarios({ horas: 24, presentes: 2 }, { horas: 24, dias: unoYUno })).toBe(4);
  });

  it('un puesto de lunes a viernes no exige sábado ni domingo', () => {
    const lv: DiasTurno = { tipo: 'semanal', semana: [1, 2, 3, 4, 5] };
    expect(puestoRequiereDia('2026-11-02', lv)).toBe(true);
    expect(puestoRequiereDia('2026-11-07', lv)).toBe(false);
    expect(puestoRequiereDia('2026-11-07', diario)).toBe(true);
  });
});

describe('estado de un puesto (A-102)', () => {
  it('sin horario no exige nada', () => {
    const p = calcularPuesto(caseta({ horas: null, horaEntrada: null }), [], HOY);
    expect(p).toMatchObject({ estado: 'sin_horario', huecos: [], necesarios: null, horaSalida: null });
  });

  it('con horario y nadie asignado está sin asignar los 14 días', () => {
    const p = calcularPuesto(caseta(), [], HOY);
    expect(p.estado).toBe('sin_asignar');
    expect(p.huecos).toHaveLength(14);
    expect(p.huecos[0]).toMatchObject({ fecha: '2026-11-02', motivo: 'sin_asignar', tramos: [{ desde: '08:00', hasta: '08:00' }] });
    expect(p.horaSalida).toBe('08:00');
  });

  it('con un guardia 24x24 queda a medias: los días que descansa y los 2 elementos que hacen falta', () => {
    const p = calcularPuesto(caseta(), [juan()], HOY);
    expect(p).toMatchObject({ estado: 'a_medias', asignados: 1, necesarios: 2 });
    expect(p.huecos).toHaveLength(7);
    expect(p.huecos.every((h) => h.motivo === 'descanso')).toBe(true);
    expect(p.huecos[0].fecha).toBe('2026-11-03');
  });

  it('con los dos guardias en días alternos está cubierto', () => {
    const p = calcularPuesto(caseta(), [juan(), pedro()], HOY);
    expect(p).toMatchObject({ estado: 'cubierto', asignados: 2, necesarios: 2, huecos: [] });
  });

  it('distingue la ausencia de un guardia del descanso', () => {
    const p = calcularPuesto(caseta(), [juan(), pedro({ pausas: [{ desde: '2026-11-05', hasta: '2026-11-05' }] })], HOY);
    expect(p.estado).toBe('a_medias');
    expect(p.huecos).toEqual([{ fecha: '2026-11-05', motivo: 'ausencia', sinNadie: true, tramos: [{ desde: '08:00', hasta: '08:00' }] }]);
  });

  it('si el turno no cubre todas las horas, el motivo son las horas', () => {
    const p = calcularPuesto(caseta(), [juan(), pedro({}, '09:00')], HOY);
    expect(p.estado).toBe('a_medias');
    expect(p.huecos.every((h) => h.motivo === 'horas' && h.tramos[0].desde === '08:00' && h.tramos[0].hasta === '09:00')).toBe(true);
  });

  it('con 2 guardias a la vez y solo 1 presente el día queda a medias, no "sin nadie" (A-114)', () => {
    const p = calcularPuesto(caseta({ presentes: 2 }), [turno(10, 'Juan', patron('08:00', 24, diario, { desde: '2026-11-02' }))], HOY);
    expect(p.estado).toBe('a_medias');
    expect(p.huecos.length).toBeGreaterThan(0);
    expect(p.huecos.every((h) => h.sinNadie === false && h.motivo === 'guardias')).toBe(true);
  });

  it('si no hay nadie, el hueco dice sin nadie (A-114)', () => {
    const p = calcularPuesto(caseta({ presentes: 2 }), [], HOY);
    expect(p.huecos.every((h) => h.sinNadie === true)).toBe(true);
  });

  it('una cobertura de otro guardia cubre el hueco', () => {
    const cobertura = turno(12, 'Luis', patron('08:00', 24, diario, { desde: '2026-11-03', hasta: '2026-11-03' }), { coberturaId: 5, puestoId: null });
    const p = calcularPuesto(caseta(), [juan(), cobertura], HOY, 3);
    expect(p.huecos).toEqual([]);
    expect(p.estado).toBe('cubierto');
  });

  it('solo cuentan las asignaciones ligadas a ese puesto', () => {
    const deOtro = turno(10, 'Juan', patron('08:00', 24, diario), { puestoId: 2 });
    expect(calcularPuesto(caseta(), [deOtro], HOY, 3).estado).toBe('sin_asignar');
  });

  it('un puesto de lunes a viernes solo pide esos días', () => {
    const p = calcularPuesto(caseta({ dias: { tipo: 'semanal', semana: [1, 2, 3, 4, 5] } }), [], HOY, 7);
    expect(p.huecos.map((h) => h.fecha)).toEqual(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06']);
  });

  it('el sitio toma el estado del peor de sus puestos con horario', () => {
    const a = calcularPuesto(caseta({ id: 1 }), [juan(), pedro()], HOY);
    const b = calcularPuesto(caseta({ id: 2, nombre: 'Ronda' }), [], HOY);
    const sinHorario = calcularPuesto(caseta({ id: 3, horas: null, horaEntrada: null }), [], HOY);
    expect(estadoDeSitio(1, [a, sinHorario])).toEqual({ sitioId: 1, estado: 'cubierto', diasConHueco: 0 });
    expect(estadoDeSitio(1, [a, b, sinHorario])).toEqual({ sitioId: 1, estado: 'sin_asignar', diasConHueco: 14 });
    expect(estadoDeSitio(1, [sinHorario])).toEqual({ sitioId: 1, estado: 'sin_horario', diasConHueco: 0 });
  });
});

describe('calendario de cobertura con puestos (A-102)', () => {
  const VACIO = { turnosDia: [], entradas: [], extras: [] };
  const puesto = (extra: Partial<PuestoCobertura> = {}): PuestoCobertura => ({
    id: 1,
    sitio: SITIO,
    nombre: 'Caseta',
    horas: 24,
    horaEntrada: '08:00',
    dias: { tipo: 'diario' },
    ...extra,
  });
  const calcular = (puestos: PuestoCobertura[], turnos: TurnoProgramado[] = []) =>
    calcularCobertura({ sitio: SITIO, desde: '2026-11-02', hasta: '2026-11-08', turnos, puestos, reales: VACIO, ahora: new Date('2026-11-02T12:00:00Z') });

  it('un puesto sin nadie asignado sale sin cubrir (antes el sitio ni aparecía)', () => {
    const r = calcular([puesto()]);
    expect(r.turnos.map((t) => t.clave)).toEqual(['08:00|1440']);
    expect(r.dias.every((d) => d.turnos[0].estado === 'sin_cubrir' && d.turnos[0].motivo === 'sin_asignar')).toBe(true);
  });

  it('la franja del calendario lleva el nombre de los puestos que la piden (A-108)', () => {
    const r = calcular([
      puesto({ id: 1, nombre: 'Día', horas: 12, horaEntrada: '08:00' }),
      puesto({ id: 2, nombre: 'Refuerzo', horas: 12, horaEntrada: '08:00' }),
      puesto({ id: 3, nombre: 'Noche', horas: 12, horaEntrada: '20:00' }),
    ]);
    expect(r.turnos.map((t) => t.etiqueta)).toEqual(['Día / Refuerzo · 8:00 a.m. · 12 h', 'Noche · 8:00 p.m. · 12 h']);
  });

  it('cada franja dice qué puestos la piden y en qué posición va cada uno (A-113)', () => {
    const r = calcular([
      puesto({ id: 7, nombre: 'Día', horas: 12, horaEntrada: '08:00', orden: 0 }),
      puesto({ id: 9, nombre: 'Noche', horas: 12, horaEntrada: '20:00', orden: 2 }),
    ]);
    expect(r.turnos.map((t) => t.puestos)).toEqual([[{ id: 7, nombre: 'Día', orden: 0 }], [{ id: 9, nombre: 'Noche', orden: 2 }]]);
  });

  it('una franja que solo viene de asignaciones anteriores no trae puestos (A-113)', () => {
    const r = calcular([], [juan()]);
    expect(r.turnos.map((t) => t.puestos)).toEqual([[]]);
  });

  it('un puesto que pide 2 con 1 guardia sale a medias en el calendario (A-116)', () => {
    const uno = turno(10, 'Juan', patron('08:00', 24, diario, { desde: '2026-11-02' }));
    const r = calcular([puesto({ presentes: 2 })], [uno]);
    expect(r.dias.every((d) => d.turnos[0].estado === 'a_medias' && d.turnos[0].pide === 2)).toBe(true);
  });

  it('con los 2 guardias que pide el puesto el calendario lo da por cubierto (A-116)', () => {
    const a = turno(10, 'Juan', patron('08:00', 24, diario, { desde: '2026-11-02' }));
    const b = turno(11, 'Pedro', patron('08:00', 24, diario, { desde: '2026-11-02' }));
    const r = calcular([puesto({ presentes: 2 })], [a, b]);
    expect(r.dias.every((d) => d.turnos[0].estado === 'cubierto')).toBe(true);
  });

  it('un puesto de lunes a viernes no exige sábado ni domingo', () => {
    const r = calcular([puesto({ dias: { tipo: 'semanal', semana: [1, 2, 3, 4, 5] } })]);
    const estado = (f: string) => r.dias.find((d) => d.fecha === f)!.turnos[0].estado;
    expect(estado('2026-11-02')).toBe('sin_cubrir');
    expect(estado('2026-11-07')).toBe('sin_turno');
  });

  it('con un guardia 24x24 en el puesto, los días que descansa quedan sin cubrir', () => {
    const r = calcular([puesto()], [juan()]);
    const estado = (f: string) => r.dias.find((d) => d.fecha === f)!.turnos[0].estado;
    expect(estado('2026-11-02')).toBe('cubierto');
    expect(estado('2026-11-03')).toBe('sin_cubrir');
  });
});

// ---------- Servicio y rutas ----------
class MemoriaPuestos extends PuestosRepository {
  puestos: (PuestoRow & { deleted?: boolean })[] = [{ id: 1, sitioId: 1, nombre: 'General', horas: null, horaEntrada: null, dias: { tipo: 'diario' }, presentes: 1 }];
  asignadas = new Map<number, number>();
  async delSitio(sitioId: number) {
    return this.puestos.filter((p) => p.sitioId === sitioId && !p.deleted);
  }
  async deSitios(ids: number[]) {
    return this.puestos.filter((p) => ids.includes(p.sitioId) && !p.deleted);
  }
  async find(id: number) {
    return this.puestos.find((p) => p.id === id && !p.deleted) ?? null;
  }
  async crear(sitioId: number, data: PuestoData | { nombre: string }) {
    const p: PuestoRow = { id: this.puestos.length + 1, sitioId, horas: null, horaEntrada: null, dias: { tipo: 'diario' }, presentes: 1, ...data } as PuestoRow;
    this.puestos.push(p);
    return p;
  }
  async actualizar(id: number, data: PuestoData) {
    const p = this.puestos.find((x) => x.id === id)!;
    Object.assign(p, data);
    return p;
  }
  async eliminar(id: number) {
    this.puestos.find((x) => x.id === id)!.deleted = true;
  }
  async asignacionesVigentes(id: number) {
    return this.asignadas.get(id) ?? 0;
  }
  async sitiosDelCliente(clienteId: number) {
    return clienteId === 1 ? [1, 2] : [];
  }
  async existeSitio(id: number) {
    return id === 1 || id === 2;
  }
}

const ctx = { actorId: 2 } as unknown as AccionCtx;
const horario: PuestoData = { nombre: 'Caseta', horas: 24, horaEntrada: '08:00', dias: { tipo: 'diario' }, presentes: 1 };

describe('puestos del sitio: servicio (A-102)', () => {
  let repo: MemoriaPuestos;
  let audit: MemoryAuditLogger;
  let service: PuestosService;
  let turnos: TurnoProgramado[];

  beforeEach(() => {
    repo = new MemoriaPuestos();
    audit = new MemoryAuditLogger();
    turnos = [];
    service = new PuestosService(repo, async () => turnos, audit, () => HOY);
  });

  it('lista los puestos con su estado; el General sin horario no exige nada', async () => {
    const lista = await service.listar(1);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ nombre: 'General', estado: 'sin_horario' });
  });

  it('crea un puesto con horario, queda sin asignar y se audita', async () => {
    const p = await service.crear(1, horario, ctx);
    expect(p).toMatchObject({ nombre: 'Caseta', estado: 'sin_asignar', horaSalida: '08:00' });
    expect(audit.acciones()).toContain('puestos.crear');
  });

  it('no deja repetir el nombre de un puesto en el sitio (sin importar mayúsculas)', async () => {
    await expect(service.crear(1, { ...horario, nombre: ' general ' }, ctx)).rejects.toMatchObject({ status: 409 });
  });

  it('crear en un sitio que no existe es 404', async () => {
    await expect(service.crear(99, horario, ctx)).rejects.toMatchObject({ status: 404 });
  });

  it('edita el horario del General y deja constancia de lo anterior', async () => {
    const p = await service.actualizar(1, 1, { ...horario, nombre: 'General' }, ctx);
    expect(p.estado).toBe('sin_asignar');
    const e = audit.eventos.find((x) => x.accion === 'puestos.actualizar')!;
    expect(JSON.stringify(e.datos)).toContain('"antes"');
  });

  it('un puesto de otro sitio se responde como inexistente', async () => {
    const otro = await repo.crear(2, { nombre: 'Otro' });
    await expect(service.actualizar(1, otro.id, horario, ctx)).rejects.toMatchObject({ status: 404 });
    await expect(service.eliminar(1, otro.id, ctx)).rejects.toMatchObject({ status: 404 });
  });

  it('no se borra el último puesto ni uno con guardias asignados', async () => {
    await expect(service.eliminar(1, 1, ctx)).rejects.toMatchObject({ status: 409 });
    const p = await service.crear(1, horario, ctx);
    repo.asignadas.set(p.id, 1);
    await expect(service.eliminar(1, p.id, ctx)).rejects.toMatchObject({ status: 409 });
    repo.asignadas.set(p.id, 0);
    await service.eliminar(1, p.id, ctx);
    expect((await service.listar(1)).map((x) => x.nombre)).toEqual(['General']);
    expect(audit.acciones()).toContain('puestos.eliminar');
  });

  it('estado de los sitios de un cliente: respeta lo que el supervisor puede ver', async () => {
    await service.crear(1, horario, ctx);
    turnos = [];
    expect(await service.estadoDeCliente(1, null)).toEqual([
      { sitioId: 1, estado: 'sin_asignar', diasConHueco: 14 },
      { sitioId: 2, estado: 'sin_horario', diasConHueco: 0 },
    ]);
    expect(await service.estadoDeCliente(1, { sitioIds: new Set([1]), guardiaIds: new Set() })).toHaveLength(1);
  });
});

describe('puestos del sitio: rutas (A-102)', () => {
  const tokenDe = (id: number, rol: Rol) =>
    signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol], propietarioId: 7 });
  const SUPERVISOR = tokenDe(2, ROLES.SUPERVISOR);
  const GUARDIA = tokenDe(3, ROLES.GUARDIA);
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    const sitios = Object.create(SitiosRepository.prototype) as SitiosRepository;
    sitios.duenoDeSitio = async (id: number) => (id === 1 ? { propietarioId: 7, supervisorId: 2 } : null);
    app = createApp([
      createSitiosModule({ repo: sitios, audit: new MemoryAuditLogger(), puestosRepo: new MemoriaPuestos(), turnos: async () => [], alcance: async () => null, hoy: () => HOY }),
    ]);
  });
  const como = (t: string) => ({
    get: (u: string) => request(app).get(`/api${u}`).set('Authorization', `Bearer ${t}`),
    post: (u: string, b?: object) => request(app).post(`/api${u}`).set('Authorization', `Bearer ${t}`).send(b),
    put: (u: string, b?: object) => request(app).put(`/api${u}`).set('Authorization', `Bearer ${t}`).send(b),
    delete: (u: string) => request(app).delete(`/api${u}`).set('Authorization', `Bearer ${t}`),
  });

  it('el guardia no ve ni toca los puestos', async () => {
    expect((await como(GUARDIA).get('/sitios/1/puestos')).status).toBe(403);
    expect((await como(GUARDIA).post('/sitios/1/puestos', horario)).status).toBe(403);
    expect((await como(GUARDIA).get('/sitios/estado-cobertura?clienteId=1')).status).toBe(403);
  });

  it('el supervisor crea, lista, edita y borra puestos de su sitio', async () => {
    const c = como(SUPERVISOR);
    const creado = await c.post('/sitios/1/puestos', horario);
    expect(creado.status).toBe(201);
    expect(creado.body.data).toMatchObject({ nombre: 'Caseta', estado: 'sin_asignar' });
    expect((await c.get('/sitios/1/puestos')).body.data).toHaveLength(2);
    const id = creado.body.data.id;
    expect((await c.put(`/sitios/1/puestos/${id}`, { ...horario, horas: 12, horaEntrada: '19:00' })).body.data).toMatchObject({ horas: 12, horaSalida: '07:00' });
    expect((await c.delete(`/sitios/1/puestos/${id}`)).status).toBe(204);
  });

  it('valida el horario del puesto', async () => {
    const c = como(SUPERVISOR);
    expect((await c.post('/sitios/1/puestos', { ...horario, horas: 0 })).status).toBe(400);
    expect((await c.post('/sitios/1/puestos', { ...horario, horas: 25 })).status).toBe(400);
    expect((await c.post('/sitios/1/puestos', { ...horario, horaEntrada: '8am' })).status).toBe(400);
    expect((await c.post('/sitios/1/puestos', { ...horario, presentes: 0 })).status).toBe(400);
    expect((await c.post('/sitios/1/puestos', { ...horario, dias: { tipo: 'semanal', semana: [] } })).status).toBe(400);
    expect((await c.post('/sitios/1/puestos', { ...horario, dias: { tipo: 'ciclo', trabaja: 1, descansa: 1 } })).status).toBe(400);
  });

  it('estado de cobertura de los sitios de un cliente', async () => {
    const c = como(SUPERVISOR);
    expect((await c.get('/sitios/estado-cobertura')).status).toBe(400);
    const r = await c.get('/sitios/estado-cobertura?clienteId=1');
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual([
      { sitioId: 1, estado: 'sin_horario', diasConHueco: 0 },
      { sitioId: 2, estado: 'sin_horario', diasConHueco: 0 },
    ]);
  });
});

describe('alta de sitio: coordenadas y dirección (A-103)', () => {
  it('lee las coordenadas pegadas de Google Maps', () => {
    expect(parseCoordenadas('19.4326, -99.1332')).toEqual({ lat: 19.4326, lng: -99.1332 });
    expect(parseCoordenadas('  19.4326,-99.1332 ')).toEqual({ lat: 19.4326, lng: -99.1332 });
    expect(parseCoordenadas('(19.4326 -99.1332)')).toEqual({ lat: 19.4326, lng: -99.1332 });
    expect(parseCoordenadas('19.4326; -99.1332')).toEqual({ lat: 19.4326, lng: -99.1332 });
    expect(parseCoordenadas('20, -100')).toEqual({ lat: 20, lng: -100 });
  });

  it('rechaza lo que no son exactamente dos coordenadas en rango', () => {
    expect(parseCoordenadas('')).toBeNull();
    expect(parseCoordenadas('19.4326')).toBeNull();
    expect(parseCoordenadas('19.4326, -99.1332, 2240')).toBeNull();
    expect(parseCoordenadas('95, -99')).toBeNull();
    expect(parseCoordenadas('19, -190')).toBeNull();
    expect(parseCoordenadas('Torre A')).toBeNull();
  });

  it('arma la dirección completa con los campos que haya', () => {
    expect(componerDireccion({})).toBeNull();
    expect(componerDireccion({ calle: ' ', colonia: '' })).toBeNull();
    expect(componerDireccion({ calle: 'Reforma', numExterior: '100' })).toBe('Reforma 100');
    expect(componerDireccion({ calle: 'Reforma', numExterior: '100', numInterior: '4', colonia: 'Juárez', codigoPostal: '06600', municipio: 'Cuauhtémoc', estado: 'Ciudad de México' })).toBe(
      'Reforma 100 Int. 4, Col. Juárez, C.P. 06600, Cuauhtémoc, Ciudad de México',
    );
    expect(componerDireccion({ colonia: 'Centro', estado: 'Jalisco' })).toBe('Col. Centro, Jalisco');
  });
});
