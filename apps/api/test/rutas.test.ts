import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS, ROLES, diaSemanaDe, reglaToca, sitiosDelDia, sumarDias, type AjusteRuta, type ReglaRuta, type SitioRuta } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createRutasModule } from '../src/modules/rutas';
import { RutasRepository, type NuevaRegla, type PersonaDeRuta } from '../src/modules/rutas/rutas.repository';
import { MemoryAuditLogger } from './helpers/memoryAudit';

class Memoria extends RutasRepository {
  personasLista: PersonaDeRuta[] = [
    { id: 20, nombre: 'Luis Reyes', rol: 'supervisor' },
    { id: 21, nombre: 'Ana Soto', rol: 'supervisor' },
    { id: 22, nombre: 'Zamora', rol: 'admin' },
  ];
  sitiosLista: SitioRuta[] = [
    { id: 1, nombre: 'VW Tepepan', cliente: 'Volkswagen', lat: 19.2, lng: -99.1 },
    { id: 2, nombre: 'Hyundai', cliente: 'Hyundai', lat: 19.3, lng: -99.2 },
    { id: 3, nombre: 'Zapata', cliente: 'Zapata', lat: null, lng: null },
  ];
  reglasLista: ReglaRuta[] = [];
  ajustesLista: AjusteRuta[] = [];
  private seq = 1;

  async personas() {
    return this.personasLista;
  }
  async persona(id: number) {
    return this.personasLista.find((p) => p.id === id) ?? null;
  }
  async sitios() {
    return this.sitiosLista;
  }
  async sitio(id: number) {
    return this.sitiosLista.find((s) => s.id === id) ?? null;
  }
  async reglas(supervisorId: number, vigentesEn?: string) {
    return this.reglasLista.filter((r) => r.supervisorId === supervisorId && (!vigentesEn || !r.hasta || r.hasta >= vigentesEn)).map((r) => ({ ...r }));
  }
  async conteoVigentes(hoy: string) {
    const m = new Map<number, number>();
    for (const r of this.reglasLista) if (!r.hasta || r.hasta >= hoy) m.set(r.supervisorId, (m.get(r.supervisorId) ?? 0) + 1);
    return m;
  }
  async regla(id: number) {
    return this.reglasLista.find((r) => r.id === id) ?? null;
  }
  async crearRegla(d: NuevaRegla) {
    const r: ReglaRuta = { id: this.seq++, supervisorId: d.supervisorId, sitioId: d.sitioId, frecuencia: d.frecuencia, diaSemana: d.diaSemana, diaMes: d.diaMes, desde: d.desde, hasta: null };
    this.reglasLista.push(r);
    return { ...r };
  }
  async terminarRegla(id: number, hasta: string) {
    this.reglasLista.find((r) => r.id === id)!.hasta = hasta;
  }
  async ajustes(supervisorId: number, desde: string, hasta: string) {
    return this.ajustesLista.filter((a) => a.supervisorId === supervisorId && a.fecha >= desde && a.fecha <= hasta).map((a) => ({ ...a }));
  }
  async ponerAjuste(a: AjusteRuta) {
    await this.borrarAjuste(a.fecha, a.supervisorId, a.sitioId);
    this.ajustesLista.push({ ...a });
  }
  async borrarAjuste(fecha: string, supervisorId: number, sitioId: number) {
    this.ajustesLista = this.ajustesLista.filter((x) => !(x.fecha === fecha && x.supervisorId === supervisorId && x.sitioId === sitioId));
  }
}

const token = (rol: string, permisos: string[]) => `Bearer ${signAccessToken({ id: 1, email: 'x@x.mx', rol: rol as never, permisos, esSuperAdmin: false })}`;
const GESTOR = token(ROLES.SUPERVISOR, [PERMISOS.RUTAS_GESTIONAR]);
const SIN_PERMISO = token(ROLES.ADMIN, [PERMISOS.USUARIOS_VER]);

// 2026-12-01 es martes.
const MARTES = '2026-12-01';

describe('reglas de frecuencia (A-131)', () => {
  const base = { supervisorId: 20, sitioId: 1, hasta: null, id: 1 };

  it('calcula bien los días de la semana', () => {
    expect(diaSemanaDe('2026-12-01')).toBe(2);
    expect(diaSemanaDe('2026-12-06')).toBe(7);
    expect(diaSemanaDe('2026-12-07')).toBe(1);
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('cada semana: solo el día elegido y desde que empieza', () => {
    const r: ReglaRuta = { ...base, frecuencia: 'semanal', diaSemana: 2, diaMes: null, desde: MARTES };
    expect(reglaToca(r, MARTES)).toBe(true);
    expect(reglaToca(r, '2026-12-08')).toBe(true);
    expect(reglaToca(r, '2026-12-02')).toBe(false);
    expect(reglaToca(r, '2026-11-24')).toBe(false); // antes de empezar
  });

  it('cada 15 días: cuenta desde la primera visita', () => {
    const r: ReglaRuta = { ...base, frecuencia: 'quincenal', diaSemana: null, diaMes: null, desde: MARTES };
    expect(reglaToca(r, MARTES)).toBe(true);
    expect(reglaToca(r, '2026-12-08')).toBe(false);
    expect(reglaToca(r, '2026-12-16')).toBe(true);
    expect(reglaToca(r, '2026-12-31')).toBe(true);
  });

  it('una vez al mes: el día elegido, y en un mes corto el último día', () => {
    const r: ReglaRuta = { ...base, frecuencia: 'mensual', diaSemana: null, diaMes: 31, desde: '2026-11-01' };
    expect(reglaToca(r, '2026-11-30')).toBe(true); // noviembre tiene 30
    expect(reglaToca(r, '2026-12-31')).toBe(true);
    expect(reglaToca(r, '2027-02-28')).toBe(true);
    expect(reglaToca(r, '2026-12-30')).toBe(false);
  });

  it('una regla terminada deja de tocar desde el día siguiente a su último día', () => {
    const r: ReglaRuta = { ...base, frecuencia: 'semanal', diaSemana: 2, diaMes: null, desde: MARTES, hasta: '2026-12-07' };
    expect(reglaToca(r, '2026-12-08')).toBe(false);
    expect(reglaToca(r, MARTES)).toBe(true);
  });

  it('los ajustes agregan o quitan solo ese día', () => {
    const r: ReglaRuta = { ...base, frecuencia: 'semanal', diaSemana: 2, diaMes: null, desde: MARTES };
    const quitar: AjusteRuta = { fecha: MARTES, supervisorId: 20, sitioId: 1, tipo: 'quitar' };
    const agregar: AjusteRuta = { fecha: MARTES, supervisorId: 20, sitioId: 2, tipo: 'agregar' };
    expect(sitiosDelDia(MARTES, 20, [r], [])).toEqual([{ sitioId: 1, origen: 'regla', reglaId: 1 }]);
    expect(sitiosDelDia(MARTES, 20, [r], [quitar])).toEqual([]);
    expect(sitiosDelDia(MARTES, 20, [r], [agregar]).map((s) => s.sitioId)).toEqual([1, 2]);
    expect(sitiosDelDia('2026-12-08', 20, [r], [quitar])).toHaveLength(1); // el ajuste era solo del martes 1
    expect(sitiosDelDia(MARTES, 21, [r], [agregar])).toEqual([]); // otro supervisor
  });
});

describe('planeación de rutas (A-131)', () => {
  let repo: Memoria;
  let audit: MemoryAuditLogger;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repo = new Memoria();
    audit = new MemoryAuditLogger();
    app = createApp([createRutasModule({ repo, audit })]);
  });

  const crear = (body: object, auth = GESTOR) => request(app).post('/api/rutas/reglas').set('Authorization', auth).send(body);
  const dia = (supervisorId: number, fecha: string, auth = GESTOR) => request(app).get('/api/rutas/dia').query({ supervisorId, fecha }).set('Authorization', auth);
  const ajustar = (body: object) => request(app).post('/api/rutas/ajustes').set('Authorization', GESTOR).send(body);
  const sitiosDe = async (supervisorId: number, fecha: string) => ((await dia(supervisorId, fecha)).body.data.sitios as { sitioId: number }[]).map((s) => s.sitioId).sort();

  it('solo entra quien tiene rutas.gestionar', async () => {
    expect((await request(app).get('/api/rutas/personas')).status).toBe(401);
    expect((await request(app).get('/api/rutas/personas').set('Authorization', SIN_PERMISO)).status).toBe(403);
    const r = await request(app).get('/api/rutas/personas').set('Authorization', GESTOR);
    expect(r.status).toBe(200);
    expect(r.body.data.map((p: { nombre: string }) => p.nombre)).toEqual(['Luis Reyes', 'Ana Soto', 'Zamora']);
  });

  it('crea una regla semanal y el día queda con su sitio', async () => {
    const r = await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'semanal', diaSemana: 2, desde: '2026-11-01' });
    expect(r.status).toBe(201);
    expect(r.body.data.texto).toBe('Cada semana, martes');
    expect(await sitiosDe(20, MARTES)).toEqual([1]);
    expect(await sitiosDe(20, '2026-12-02')).toEqual([]);
    expect(await sitiosDe(21, MARTES)).toEqual([]);
    expect(audit.acciones()).toContain('rutas.regla_crear');
  });

  it('pide lo que necesita cada frecuencia y no duplica', async () => {
    expect((await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'semanal' })).status).toBe(400);
    expect((await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'mensual' })).status).toBe(400);
    expect((await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'quincenal' })).status).toBe(400);
    expect((await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'diaria' })).status).toBe(400);
    expect((await crear({ supervisorId: 99, sitioId: 1, frecuencia: 'mensual', diaMes: 10 })).status).toBe(404);
    expect((await crear({ supervisorId: 20, sitioId: 99, frecuencia: 'mensual', diaMes: 10 })).status).toBe(404);
    const cuerpo = { supervisorId: 20, sitioId: 1, frecuencia: 'mensual', diaMes: 10, desde: '2026-11-01' };
    expect((await crear(cuerpo)).status).toBe(201);
    expect((await crear(cuerpo)).status).toBe(409);
    // Otra frecuencia del mismo sitio sí se puede.
    expect((await crear({ ...cuerpo, frecuencia: 'semanal', diaSemana: 3 })).status).toBe(201);
  });

  it('quincenal y mensual aparecen solo el día que tocan', async () => {
    await crear({ supervisorId: 20, sitioId: 2, frecuencia: 'quincenal', desde: MARTES });
    await crear({ supervisorId: 20, sitioId: 3, frecuencia: 'mensual', diaMes: 10, desde: '2026-11-01' });
    expect(await sitiosDe(20, MARTES)).toEqual([2]);
    expect(await sitiosDe(20, '2026-12-08')).toEqual([]);
    expect(await sitiosDe(20, '2026-12-10')).toEqual([3]);
    expect(await sitiosDe(20, '2026-12-16')).toEqual([2]);
  });

  it('el calendario cuenta los sitios de cada día', async () => {
    await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'semanal', diaSemana: 2, desde: '2026-11-01' });
    await crear({ supervisorId: 20, sitioId: 2, frecuencia: 'semanal', diaSemana: 2, desde: '2026-11-01' });
    const r = await request(app).get('/api/rutas/calendario').query({ supervisorId: 20, desde: '2026-11-30', hasta: '2026-12-03' }).set('Authorization', GESTOR);
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual([
      { fecha: '2026-11-30', total: 0 },
      { fecha: '2026-12-01', total: 2 },
      { fecha: '2026-12-02', total: 0 },
      { fecha: '2026-12-03', total: 0 },
    ]);
    expect((await request(app).get('/api/rutas/calendario').query({ supervisorId: 20, desde: '2026-01-01', hasta: '2026-12-31' }).set('Authorization', GESTOR)).status).toBe(400);
  });

  it('agrega o quita un sitio solo ese día, sin tocar la regla', async () => {
    await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'semanal', diaSemana: 2, desde: '2026-11-01' });
    expect((await ajustar({ fecha: MARTES, supervisorId: 20, sitioId: 2, tipo: 'agregar' })).status).toBe(200);
    expect(await sitiosDe(20, MARTES)).toEqual([1, 2]);
    expect(await sitiosDe(20, '2026-12-08')).toEqual([1]);

    await ajustar({ fecha: MARTES, supervisorId: 20, sitioId: 1, tipo: 'quitar' });
    expect(await sitiosDe(20, MARTES)).toEqual([2]);
    expect(await sitiosDe(20, '2026-12-08')).toEqual([1]);

    // Deshacer: volver a agregar el quitado y quitar el agregado deja todo como la regla, sin ajustes guardados.
    await ajustar({ fecha: MARTES, supervisorId: 20, sitioId: 1, tipo: 'agregar' });
    await ajustar({ fecha: MARTES, supervisorId: 20, sitioId: 2, tipo: 'quitar' });
    expect(await sitiosDe(20, MARTES)).toEqual([1]);
    expect(repo.ajustesLista).toHaveLength(0);
    expect(audit.acciones()).toContain('rutas.ajuste');
  });

  it('terminar una regla conserva lo anterior y quita lo que sigue', async () => {
    const r = await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'semanal', diaSemana: 2, desde: '2026-11-01' });
    const id = r.body.data.id as number;
    const t = await request(app).patch(`/api/rutas/reglas/${id}/terminar`).set('Authorization', GESTOR).send({ fecha: '2026-12-08' });
    expect(t.status).toBe(204);
    expect(await sitiosDe(20, MARTES)).toEqual([1]);
    expect(await sitiosDe(20, '2026-12-08')).toEqual([]);
    expect(await sitiosDe(20, '2026-12-15')).toEqual([]);
    expect(audit.acciones()).toContain('rutas.regla_terminar');
    expect((await request(app).patch('/api/rutas/reglas/999/terminar').set('Authorization', GESTOR).send({ fecha: MARTES })).status).toBe(404);
  });

  it('pasa los sitios de un día a otro supervisor, solo ese día', async () => {
    await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'semanal', diaSemana: 2, desde: '2026-11-01' });
    await crear({ supervisorId: 20, sitioId: 2, frecuencia: 'semanal', diaSemana: 2, desde: '2026-11-01' });
    const r = await request(app).post('/api/rutas/pasar-dia').set('Authorization', GESTOR).send({ fecha: MARTES, deSupervisorId: 20, aSupervisorId: 21 });
    expect(r.status).toBe(200);
    expect(await sitiosDe(20, MARTES)).toEqual([]);
    expect(await sitiosDe(21, MARTES)).toEqual([1, 2]);
    // La semana siguiente sigue con quien lo tenía.
    expect(await sitiosDe(20, '2026-12-08')).toEqual([1, 2]);
    expect(await sitiosDe(21, '2026-12-08')).toEqual([]);
    expect(audit.acciones()).toContain('rutas.pasar_dia');
    // Sin sitios ese día, o al mismo supervisor, no procede.
    expect((await request(app).post('/api/rutas/pasar-dia').set('Authorization', GESTOR).send({ fecha: MARTES, deSupervisorId: 20, aSupervisorId: 21 })).status).toBe(400);
    expect((await request(app).post('/api/rutas/pasar-dia').set('Authorization', GESTOR).send({ fecha: MARTES, deSupervisorId: 21, aSupervisorId: 21 })).status).toBe(400);
  });

  it('lista las reglas vigentes con su texto', async () => {
    await crear({ supervisorId: 20, sitioId: 1, frecuencia: 'mensual', diaMes: 10, desde: '2026-11-01' });
    const r = await request(app).get('/api/rutas/reglas').query({ supervisorId: 20 }).set('Authorization', GESTOR);
    expect(r.status).toBe(200);
    expect(r.body.data[0]).toMatchObject({ sitio: 'VW Tepepan', cliente: 'Volkswagen', texto: 'Una vez al mes, día 10' });
    const p = await request(app).get('/api/rutas/personas').set('Authorization', GESTOR);
    expect(p.body.data.find((x: { id: number }) => x.id === 20).sitiosAsignados).toBe(1);
  });
});
