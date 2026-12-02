import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS, ROLES, diaSemanaDe, sitiosDelDia, sumarDias, type AjusteRuta, type PlanRutaFila, type SitioRuta } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createRutasModule } from '../src/modules/rutas';
import { RutasRepository, recorreSitios, type NuevoSitioDePlan, type PersonaDeRuta } from '../src/modules/rutas/rutas.repository';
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
  planLista: PlanRutaFila[] = [];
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
  async plan(supervisorId?: number) {
    return this.planLista.filter((p) => !supervisorId || p.supervisorId === supervisorId).map((p) => ({ ...p }));
  }
  async planFila(id: number) {
    const f = this.planLista.find((p) => p.id === id);
    return f ? { ...f } : null;
  }
  async agregarAlPlan(d: NuevoSitioDePlan) {
    const f: PlanRutaFila = { id: this.seq++, supervisorId: d.supervisorId, diaSemana: d.diaSemana, sitioId: d.sitioId, orden: d.orden, nota: d.nota };
    this.planLista.push(f);
    return { ...f };
  }
  async quitarDelPlan(id: number) {
    this.planLista = this.planLista.filter((p) => p.id !== id);
  }
  async notaDelPlan(id: number, nota: string | null) {
    this.planLista.find((p) => p.id === id)!.nota = nota;
  }
  async reordenarPlan(ordenes: { id: number; orden: number }[]) {
    for (const o of ordenes) this.planLista.find((p) => p.id === o.id)!.orden = o.orden;
  }
  async ajustes(desde: string, hasta: string, supervisorId?: number) {
    return this.ajustesLista.filter((a) => (!supervisorId || a.supervisorId === supervisorId) && a.fecha >= desde && a.fecha <= hasta).map((a) => ({ ...a }));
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

const fila = (p: Partial<PlanRutaFila> & { id: number; sitioId: number }): PlanRutaFila => ({ supervisorId: 20, diaSemana: 2, orden: 1, nota: null, ...p });

describe('semana tipo (A-131)', () => {
  it('calcula bien los días de la semana', () => {
    expect(diaSemanaDe('2026-12-01')).toBe(2);
    expect(diaSemanaDe('2026-12-06')).toBe(7);
    expect(diaSemanaDe('2026-12-07')).toBe(1);
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('un día trae los sitios de ese día de la semana, en su orden, y se repite cada semana', () => {
    const plan = [fila({ id: 1, sitioId: 1, orden: 2 }), fila({ id: 2, sitioId: 2, orden: 1 }), fila({ id: 3, sitioId: 3, diaSemana: 3 })];
    expect(sitiosDelDia(MARTES, 20, plan, []).map((s) => s.sitioId)).toEqual([2, 1]);
    expect(sitiosDelDia('2026-12-08', 20, plan, []).map((s) => s.sitioId)).toEqual([2, 1]);
    expect(sitiosDelDia('2026-12-02', 20, plan, []).map((s) => s.sitioId)).toEqual([3]);
    expect(sitiosDelDia(MARTES, 21, plan, [])).toEqual([]);
  });

  it('los ajustes de una fecha quitan o agregan solo ese día', () => {
    const plan = [fila({ id: 1, sitioId: 1 })];
    const quitar: AjusteRuta = { fecha: MARTES, supervisorId: 20, sitioId: 1, tipo: 'quitar' };
    const agregar: AjusteRuta = { fecha: MARTES, supervisorId: 20, sitioId: 3, tipo: 'agregar' };
    expect(sitiosDelDia(MARTES, 20, plan, [quitar]).map((s) => s.sitioId)).toEqual([]);
    expect(sitiosDelDia(MARTES, 20, plan, [agregar]).map((s) => [s.sitioId, s.origen])).toEqual([
      [1, 'plan'],
      [3, 'ajuste'],
    ]);
    expect(sitiosDelDia('2026-12-08', 20, plan, [quitar, agregar]).map((s) => s.sitioId)).toEqual([1]);
  });
});

describe('quién recorre sitios (A-131)', () => {
  const base = { esSuperAdmin: false, delRol: [] as string[], concedidos: [] as string[], quitados: [] as string[], sitiosEnPlan: 0 };

  it('un supervisor sí (su rol trae el permiso) y un administrador común no, hasta que se le agrega', () => {
    expect(recorreSitios({ ...base, delRol: [PERMISOS.RUTAS_HACER] })).toBe(true);
    expect(recorreSitios({ ...base, delRol: [PERMISOS.USUARIOS_VER] })).toBe(false);
    expect(recorreSitios({ ...base, delRol: [PERMISOS.USUARIOS_VER], concedidos: [PERMISOS.RUTAS_HACER] })).toBe(true);
  });

  it('a un supervisor se le puede quitar', () => {
    expect(recorreSitios({ ...base, delRol: [PERMISOS.RUTAS_HACER], quitados: [PERMISOS.RUTAS_HACER] })).toBe(false);
  });

  it('un super administrador sale solo, salvo que se le haya apagado', () => {
    expect(recorreSitios({ ...base, esSuperAdmin: true })).toBe(true);
    expect(recorreSitios({ ...base, esSuperAdmin: true, quitados: [PERMISOS.RUTAS_HACER] })).toBe(false);
    expect(recorreSitios({ ...base, esSuperAdmin: true, quitados: [PERMISOS.USUARIOS_VER] })).toBe(true);
  });

  it('quien ya tiene ruta armada sigue saliendo aunque pierda el permiso', () => {
    expect(recorreSitios({ ...base, delRol: [PERMISOS.RUTAS_HACER], quitados: [PERMISOS.RUTAS_HACER], sitiosEnPlan: 3 })).toBe(true);
  });
});

describe('API de rutas (A-131)', () => {
  let repo: Memoria;
  let audit: MemoryAuditLogger;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repo = new Memoria();
    audit = new MemoryAuditLogger();
    app = createApp([createRutasModule({ repo, audit })]);
  });

  const get = (ruta: string, auth = GESTOR) => request(app).get(`/api/rutas${ruta}`).set('Authorization', auth);
  const post = (ruta: string, cuerpo: object, auth = GESTOR) => request(app).post(`/api/rutas${ruta}`).set('Authorization', auth).send(cuerpo);
  const agregar = (supervisorId: number, diaSemana: number, sitioId: number, nota?: string) => post('/plan', { supervisorId, diaSemana, sitioId, ...(nota !== undefined ? { nota } : {}) });

  it('pide sesión y el permiso de gestionar rutas', async () => {
    expect((await request(app).get('/api/rutas/personas')).status).toBe(401);
    expect((await get('/personas', SIN_PERMISO)).status).toBe(403);
    expect((await get('/panel', SIN_PERMISO)).status).toBe(403);
    expect((await post('/plan', { supervisorId: 20, diaSemana: 1, sitioId: 1 }, SIN_PERMISO)).status).toBe(403);
    expect((await get('/personas')).status).toBe(200);
  });

  it('lista a quienes recorren sitios con cuántos sitios tienen en su semana', async () => {
    await agregar(20, 1, 1);
    await agregar(20, 2, 1);
    const r = await get('/personas');
    expect(r.status).toBe(200);
    expect(r.body.data.find((p: { id: number }) => p.id === 20).sitiosAsignados).toBe(2);
    expect(r.body.data.find((p: { id: number }) => p.id === 21).sitiosAsignados).toBe(0);
  });

  it('arma la semana: agrega en un día, con nota, y lo muestra de lunes a domingo', async () => {
    const r = await agregar(20, 2, 1, '  cada 15 días ');
    expect(r.status).toBe(201);
    expect(r.body.data.dias).toHaveLength(7);
    expect(r.body.data.dias[1]).toMatchObject([{ sitioId: 1, nombre: 'VW Tepepan', cliente: 'Volkswagen', nota: 'cada 15 días' }]);
    expect(r.body.data.dias[0]).toEqual([]);
    expect(audit.acciones()).toContain('rutas.plan_agregar');
    const ver = await get('/plan?supervisorId=20');
    expect(ver.body.data.dias[1]).toHaveLength(1);
  });

  it('valida: día, sitio y persona existentes; no repite el sitio el mismo día; nota corta', async () => {
    expect((await agregar(20, 0, 1)).status).toBe(400);
    expect((await agregar(20, 8, 1)).status).toBe(400);
    expect((await agregar(99, 1, 1)).status).toBe(404);
    expect((await agregar(20, 1, 99)).status).toBe(404);
    expect((await agregar(20, 1, 1, 'x'.repeat(61))).status).toBe(400);
    expect((await agregar(20, 1, 1)).status).toBe(201);
    expect((await agregar(20, 1, 1)).status).toBe(409);
    // El mismo sitio otro día, o con otra persona, sí se puede.
    expect((await agregar(20, 3, 1)).status).toBe(201);
    expect((await agregar(21, 1, 1)).status).toBe(201);
  });

  it('el orden: cada sitio se agrega al final y se puede subir o bajar', async () => {
    await agregar(20, 1, 1);
    await agregar(20, 1, 2);
    const r = await agregar(20, 1, 3);
    const ids = r.body.data.dias[0].map((s: { sitioId: number }) => s.sitioId);
    expect(ids).toEqual([1, 2, 3]);
    const idDe3 = r.body.data.dias[0][2].id;
    const sube = await request(app).patch(`/api/rutas/plan/${idDe3}/mover`).set('Authorization', GESTOR).send({ direccion: 'arriba' });
    expect(sube.status).toBe(200);
    expect(sube.body.data.dias[0].map((s: { sitioId: number }) => s.sitioId)).toEqual([1, 3, 2]);
    // En el extremo no pasa nada.
    const tope = await request(app).patch(`/api/rutas/plan/${sube.body.data.dias[0][0].id}/mover`).set('Authorization', GESTOR).send({ direccion: 'arriba' });
    expect(tope.body.data.dias[0].map((s: { sitioId: number }) => s.sitioId)).toEqual([1, 3, 2]);
    const baja = await request(app).patch(`/api/rutas/plan/${idDe3}/mover`).set('Authorization', GESTOR).send({ direccion: 'abajo' });
    expect(baja.body.data.dias[0].map((s: { sitioId: number }) => s.sitioId)).toEqual([1, 2, 3]);
    expect((await request(app).patch('/api/rutas/plan/999/mover').set('Authorization', GESTOR).send({ direccion: 'abajo' })).status).toBe(404);
  });

  it('cambia la nota y quita sitios', async () => {
    const r = await agregar(20, 1, 1);
    const id = r.body.data.dias[0][0].id;
    const nota = await request(app).patch(`/api/rutas/plan/${id}/nota`).set('Authorization', GESTOR).send({ nota: '1 vez al mes' });
    expect(nota.body.data.dias[0][0].nota).toBe('1 vez al mes');
    const sin = await request(app).patch(`/api/rutas/plan/${id}/nota`).set('Authorization', GESTOR).send({ nota: '' });
    expect(sin.body.data.dias[0][0].nota).toBeNull();
    const quita = await request(app).delete(`/api/rutas/plan/${id}`).set('Authorization', GESTOR);
    expect(quita.status).toBe(200);
    expect(quita.body.data.dias[0]).toEqual([]);
    expect((await request(app).delete(`/api/rutas/plan/${id}`).set('Authorization', GESTOR)).status).toBe(404);
    expect(audit.acciones()).toEqual(expect.arrayContaining(['rutas.plan_nota', 'rutas.plan_quitar']));
  });

  it('copia la semana de otra persona sin borrar lo que ya tenía', async () => {
    await agregar(20, 1, 1, 'cada 15 días');
    await agregar(20, 1, 2);
    await agregar(20, 2, 3);
    await agregar(21, 1, 2); // Ana ya tenía este
    await agregar(21, 5, 3); // y este otro, que se queda
    const r = await post('/plan/copiar', { desdeSupervisorId: 20, haciaSupervisorId: 21 });
    expect(r.status).toBe(200);
    expect(r.body.data.agregados).toBe(2);
    const ana = r.body.data.plan.dias;
    expect(ana[0].map((s: { sitioId: number }) => s.sitioId)).toEqual([2, 1]);
    expect(ana[0].find((s: { sitioId: number }) => s.sitioId === 1).nota).toBe('cada 15 días');
    expect(ana[1].map((s: { sitioId: number }) => s.sitioId)).toEqual([3]);
    expect(ana[4].map((s: { sitioId: number }) => s.sitioId)).toEqual([3]);
    // Copiar otra vez no repite nada.
    expect((await post('/plan/copiar', { desdeSupervisorId: 20, haciaSupervisorId: 21 })).body.data.agregados).toBe(0);
    expect(audit.acciones()).toContain('rutas.plan_copiar');
    // Validaciones.
    expect((await post('/plan/copiar', { desdeSupervisorId: 20, haciaSupervisorId: 20 })).status).toBe(400);
    expect((await post('/plan/copiar', { desdeSupervisorId: 22, haciaSupervisorId: 21 })).status).toBe(400); // Zamora no tiene ruta
  });

  it('el día muestra los sitios de su semana tipo, todos pendientes por ahora', async () => {
    await agregar(20, 2, 1);
    await agregar(20, 2, 2);
    const r = await get(`/dia?supervisorId=20&fecha=${MARTES}`);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ fecha: MARTES, supervisorId: 20, nombre: 'Luis Reyes' });
    expect(r.body.data.sitios).toMatchObject([
      { sitioId: 1, nombre: 'VW Tepepan', origen: 'plan', visitado: false, lat: 19.2 },
      { sitioId: 2, nombre: 'Hyundai', origen: 'plan', visitado: false },
    ]);
    expect((await get(`/dia?supervisorId=20&fecha=mañana`)).status).toBe(400);
    expect((await get(`/dia?supervisorId=99&fecha=${MARTES}`)).status).toBe(404);
  });

  it('el panel: una tarjeta por quien tiene ruta ese día y la lista de quienes no', async () => {
    await agregar(20, 2, 1);
    await agregar(20, 2, 2);
    await agregar(21, 3, 1);
    const r = await get(`/panel?fecha=${MARTES}`);
    expect(r.status).toBe(200);
    expect(r.body.data.fecha).toBe(MARTES);
    expect(r.body.data.tarjetas).toEqual([{ supervisorId: 20, nombre: 'Luis Reyes', rol: 'supervisor', total: 2, visitados: 0, ultimo: null }]);
    expect(r.body.data.sinRuta.map((p: { nombre: string }) => p.nombre)).toEqual(['Ana Soto', 'Zamora']);
    // Sin fecha, es hoy.
    expect((await get('/panel')).body.data.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('la tabla Semana: cuántos sitios tiene cada persona cada día', async () => {
    await agregar(20, 1, 1);
    await agregar(20, 1, 2);
    await agregar(20, 3, 1);
    const r = await get('/semana');
    expect(r.status).toBe(200);
    expect(r.body.data.find((f: { supervisorId: number }) => f.supervisorId === 20)).toMatchObject({ dias: [2, 0, 1, 0, 0, 0, 0], total: 3 });
    expect(r.body.data.find((f: { supervisorId: number }) => f.supervisorId === 21)).toMatchObject({ dias: [0, 0, 0, 0, 0, 0, 0], total: 0 });
    expect((await get('/semana', SIN_PERMISO)).status).toBe(403);
  });

  it('el plan trae las coordenadas de cada sitio para el mapa', async () => {
    const r = await agregar(20, 1, 1);
    expect(r.body.data.dias[0][0]).toMatchObject({ lat: 19.2, lng: -99.1 });
  });

  it('pasar un día: los sitios van a otra persona solo ese día', async () => {
    await agregar(20, 2, 1);
    await agregar(20, 2, 2);
    const r = await post('/pasar-dia', { fecha: MARTES, deSupervisorId: 20, aSupervisorId: 21 });
    expect(r.status).toBe(200);
    expect(r.body.data.de.sitios).toEqual([]);
    expect(r.body.data.a.sitios.map((s: { sitioId: number; origen: string }) => [s.sitioId, s.origen])).toEqual([
      [1, 'ajuste'],
      [2, 'ajuste'],
    ]);
    expect(audit.acciones()).toContain('rutas.pasar_dia');
    // La semana siguiente sigue igual.
    const siguiente = await get('/dia?supervisorId=20&fecha=2026-12-08');
    expect(siguiente.body.data.sitios).toHaveLength(2);
    expect((await get('/dia?supervisorId=21&fecha=2026-12-08')).body.data.sitios).toHaveLength(0);
    // El panel de ese día los muestra con quien cubre.
    const panel = await get(`/panel?fecha=${MARTES}`);
    expect(panel.body.data.tarjetas.map((t: { supervisorId: number }) => t.supervisorId)).toEqual([21]);
    // Sin sitios ese día o a la misma persona: error.
    expect((await post('/pasar-dia', { fecha: MARTES, deSupervisorId: 20, aSupervisorId: 21 })).status).toBe(400);
    expect((await post('/pasar-dia', { fecha: MARTES, deSupervisorId: 21, aSupervisorId: 21 })).status).toBe(400);
  });

  it('pasar el día de vuelta deja todo como estaba, sin ajustes sobrantes', async () => {
    await agregar(20, 2, 1);
    await post('/pasar-dia', { fecha: MARTES, deSupervisorId: 20, aSupervisorId: 21 });
    await post('/pasar-dia', { fecha: MARTES, deSupervisorId: 21, aSupervisorId: 20 });
    expect(repo.ajustesLista).toEqual([]);
    expect((await get(`/dia?supervisorId=20&fecha=${MARTES}`)).body.data.sitios).toHaveLength(1);
  });

  it('lista los sitios con su cliente', async () => {
    const r = await get('/sitios');
    expect(r.status).toBe(200);
    expect(r.body.data).toHaveLength(3);
    expect(r.body.data[0]).toMatchObject({ id: 1, cliente: 'Volkswagen' });
  });
});
