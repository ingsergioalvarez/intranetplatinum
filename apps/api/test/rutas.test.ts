import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS, ROLES, diaSemanaDe, sitiosDelDia, sumarDias, type AjusteRuta, type PlanRutaFila, type SitioRuta } from '@platinum/shared';
import { createApp } from '../src/app';
import { StorageService, signAccessToken } from '../src/core';
import type { AvisoUsuario } from '../src/modules/avisos/avisar';
import { createRutasModule } from '../src/modules/rutas';
import { RutasRepository, recorreSitios, type LlegadaFila, type NuevaLlegada, type NuevoSitioDePlan, type PersonaDeRuta } from '../src/modules/rutas/rutas.repository';
import { MemoryAuditLogger } from './helpers/memoryAudit';

class Memoria extends RutasRepository {
  personasLista: PersonaDeRuta[] = [
    { id: 20, nombre: 'Luis Reyes', rol: 'supervisor' },
    { id: 21, nombre: 'Ana Soto', rol: 'supervisor' },
    { id: 22, nombre: 'Zamora', rol: 'admin' },
  ];
  sitiosLista: SitioRuta[] = [
    { id: 1, nombre: 'VW Tepepan', cliente: 'Volkswagen', lat: 19.2, lng: -99.1, radioM: 100 },
    { id: 2, nombre: 'Hyundai', cliente: 'Hyundai', lat: 19.3, lng: -99.2, radioM: 100 },
    { id: 3, nombre: 'Zapata', cliente: 'Zapata', lat: null, lng: null, radioM: 100 },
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
  llegadasLista: LlegadaFila[] = [];
  private seqLlegada = 1;
  async llegadas(fecha: string, usuarioId?: number) {
    return this.llegadasLista.filter((l) => l.fecha === fecha && (!usuarioId || l.usuarioId === usuarioId)).map((l) => ({ ...l }));
  }
  async llegadaPorIdCliente(idCliente: string) {
    const l = this.llegadasLista.find((x) => x.idCliente === idCliente);
    return l ? { ...l } : null;
  }
  async crearLlegada(d: NuevaLlegada) {
    const l: LlegadaFila = {
      id: this.seqLlegada++,
      idCliente: d.idCliente,
      usuarioId: d.usuarioId,
      sitioId: d.sitioId,
      fecha: d.fecha,
      tipo: d.tipo,
      registradaEn: d.registradaEn,
      distanciaM: d.distanciaM,
      fotoClave: d.fotoClave,
      fotoHash: d.fotoHash ?? null,
      fotoOrigen: d.fotoOrigen ?? null,
      motivo: d.motivo ?? null,
      motivoTexto: d.motivoTexto ?? null,
      nota: d.nota ?? null,
      lat: d.lat ?? null,
      lng: d.lng ?? null,
      precisionM: d.precisionM ?? null,
      verificacion: d.verificacion,
      motivoSinVerificar: d.motivoSinVerificar ?? null,
      ubicacionOrigen: d.ubicacionOrigen ?? null,
      ubicacionEn: d.ubicacionEn ?? null,
      sinConexionDesde: d.sinConexionDesde ?? null,
      revision: d.revision,
      revisadaPorId: null,
      revisadaEn: null,
      revisionMotivo: null,
      revisionTexto: null,
    };
    this.llegadasLista.push(l);
    return { ...l };
  }
  async llegadaPorId(id: number) {
    const l = this.llegadasLista.find((x) => x.id === id);
    return l ? { ...l } : null;
  }
  async llegadasDesde(desde: string) {
    return this.llegadasLista.filter((l) => l.fecha >= desde).map((l) => ({ ...l }));
  }
  async llegadasPorRevisar() {
    return this.llegadasLista.filter((l) => l.revision === 'pendiente').map((l) => ({ ...l }));
  }
  async revisarLlegada(id: number, d: { revision: 'aceptada' | 'rechazada'; porId: number | null; en: Date; motivo?: string; texto?: string }) {
    const l = this.llegadasLista.find((x) => x.id === id)!;
    Object.assign(l, { revision: d.revision, revisadaPorId: d.porId, revisadaEn: d.en, revisionMotivo: d.motivo ?? null, revisionTexto: d.texto ?? null });
  }
  async nombres(ids: number[]) {
    return new Map(this.personasLista.filter((p) => ids.includes(p.id)).map((p) => [p.id, p.nombre]));
  }
}

class MemoryStorage extends StorageService {
  archivos = new Map<string, Buffer>();
  async guardar(contenido: Buffer, mime: string, carpeta: string) {
    const clave = this.nuevaClave(carpeta, mime);
    this.archivos.set(clave, contenido);
    return clave;
  }
  async leer() {
    return null;
  }
  async eliminar(clave: string) {
    this.archivos.delete(clave);
  }
}

const token = (rol: string, permisos: string[]) => `Bearer ${signAccessToken({ id: 1, email: 'x@x.mx', rol: rol as never, permisos, esSuperAdmin: false })}`;
const GESTOR = token(ROLES.SUPERVISOR, [PERMISOS.RUTAS_GESTIONAR]);
const SIN_PERMISO = token(ROLES.ADMIN, [PERMISOS.USUARIOS_VER]);

// 2026-12-01 es martes.
const MARTES = '2026-12-01';

// Martes 1 de diciembre de 2026, 10:00 hora de México.
const AHORA = new Date('2026-12-01T16:00:00.000Z');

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
    app = createApp([createRutasModule({ repo, audit, storage: new MemoryStorage(), avisar: async () => undefined, admins: async () => [], ahora: () => AHORA })]);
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
    expect(r.body.data.tarjetas).toEqual([{ supervisorId: 20, nombre: 'Luis Reyes', rol: 'supervisor', total: 2, visitados: 0, porRevisar: 0, sinVerificar30: 0, ultimo: null }]);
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

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);
let fotoSeq = 0;
/** Una foto distinta cada vez (la misma foto repetida activa una advertencia, A-161). */
const fotoNueva = () => Buffer.concat([JPEG, Buffer.from(String(++fotoSeq))]);
const tokenDe = (id: number, permisos: string[]) => `Bearer ${signAccessToken({ id, email: 'x@x.mx', rol: 'supervisor' as never, permisos, esSuperAdmin: false })}`;
const LUIS = tokenDe(20, [PERMISOS.RUTAS_HACER]);
const ANA = tokenDe(21, [PERMISOS.RUTAS_HACER]);
const UUID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('Mi ruta y marcar llegada (A-132)', () => {
  let repo: Memoria;
  let storage: MemoryStorage;
  let avisos: { ids: number[]; aviso: AvisoUsuario }[];
  let admins: number[];
  let app: ReturnType<typeof createApp>;
  let reloj: Date;

  beforeEach(() => {
    repo = new Memoria();
    storage = new MemoryStorage();
    avisos = [];
    admins = [90, 91];
    reloj = AHORA;
    app = createApp([
      createRutasModule({
        repo,
        audit: new MemoryAuditLogger(),
        storage,
        avisar: async (ids, aviso) => void avisos.push({ ids, aviso }),
        admins: async () => admins,
        ahora: () => reloj,
      }),
    ]);
    // Luis: el martes va a VW Tepepan y a Hyundai.
    repo.planLista.push(fila({ id: 1, sitioId: 1, orden: 1 }), fila({ id: 2, sitioId: 2, orden: 2 }));
  });

  const miRuta = (auth = LUIS) => request(app).get('/api/rutas/mi-ruta').set('Authorization', auth);
  /** Desde donde está: por omisión, justo en VW Tepepan. */
  const llegada = (campos: Record<string, string | number> = {}, conFoto = true, auth = LUIS) => {
    const r = request(app)
      .post('/api/rutas/llegadas')
      .set('Authorization', auth)
      .field({ idCliente: UUID(1), sitioId: 1, lat: 19.2, lng: -99.1, precisionM: 12, ...campos });
    return conFoto ? r.attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' }) : r;
  };
  const extra = (campos: Record<string, string | number> = {}, conFoto = true) => {
    const r = request(app)
      .post('/api/rutas/visitas-extra')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(50), sitioId: 2, lat: 19.3, lng: -99.2, precisionM: 10, motivo: 'incidente', ...campos });
    return conFoto ? r.attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' }) : r;
  };

  it('Mi ruta es de quien tiene rutas.hacer: pide sesión y el permiso', async () => {
    expect((await request(app).get('/api/rutas/mi-ruta')).status).toBe(401);
    expect((await miRuta(GESTOR)).status).toBe(403);
    expect((await llegada({}, true, GESTOR)).status).toBe(403);
    // Y planear sigue siendo de quien tiene rutas.gestionar.
    expect((await request(app).get('/api/rutas/personas').set('Authorization', LUIS)).status).toBe(403);
  });

  it('Mi ruta trae los sitios de hoy con su radio y nada visitado', async () => {
    const r = await miRuta();
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ fecha: '2026-12-01', total: 2, visitados: 0, extras: [] });
    expect(r.body.data.sitios).toMatchObject([
      { sitioId: 1, nombre: 'VW Tepepan', radioM: 100, visitado: false, cubreA: null },
      { sitioId: 2, nombre: 'Hyundai', visitado: false },
    ]);
    // Ana no tiene ruta hoy.
    expect((await miRuta(ANA)).body.data.total).toBe(0);
  });

  it('marca la llegada dentro del sitio: queda en verde con su foto', async () => {
    const r = await llegada();
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ visitados: 1, total: 2 });
    expect(r.body.data.sitios[0]).toMatchObject({ sitioId: 1, visitado: true });
    expect(r.body.data.sitios[0].foto).toBeTruthy();
    expect(storage.archivos.size).toBe(1);
    expect(repo.llegadasLista[0]).toMatchObject({ usuarioId: 20, sitioId: 1, tipo: 'ruta', fecha: '2026-12-01', distanciaM: 0 });
  });

  it('reenviar la misma llegada no la duplica (se marca sin conexión y puede repetirse el envío)', async () => {
    await llegada();
    const otra = await llegada();
    expect(otra.status).toBe(201);
    expect(repo.llegadasLista).toHaveLength(1);
    expect(storage.archivos.size).toBe(1);
  });

  it('una sola llegada por sitio al día, aunque sea otra marca', async () => {
    await llegada();
    const r = await llegada({ idCliente: UUID(2) });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('YA_MARCADO');
    expect(repo.llegadasLista).toHaveLength(1);
  });

  it('fuera del radio no se puede marcar, y dice cuánto falta', async () => {
    const r = await llegada({ lat: 19.201, lng: -99.1 }); // ~111 m al norte
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('FUERA_DE_RADIO');
    expect(r.body.error.message).toMatch(/111 m/);
    expect(repo.llegadasLista).toHaveLength(0);
    expect(storage.archivos.size).toBe(0);
  });

  it('con GPS impreciso pide reintentar', async () => {
    const r = await llegada({ precisionM: 400 });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('GPS_IMPRECISO');
  });

  it('pide la foto del sitio y que sea una imagen', async () => {
    expect((await llegada({}, false)).status).toBe(400);
    const r = await request(app)
      .post('/api/rutas/llegadas')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(1), sitioId: 1, lat: 19.2, lng: -99.1, precisionM: 12 })
      .attach('foto', Buffer.from('no soy una imagen'), { filename: 'x.jpg', contentType: 'image/jpeg' });
    expect(r.status).toBe(400);
  });

  it('solo se marcan sitios de la ruta de hoy, y que tengan ubicación', async () => {
    // Hyundai no está en la ruta de Ana; Zapata sí está en la de Luis pero sin ubicación.
    expect((await llegada({ sitioId: 2, lat: 19.3, lng: -99.2 }, true, ANA)).body.error.code).toBe('NO_ES_DE_TU_RUTA');
    repo.planLista.push(fila({ id: 3, sitioId: 3, orden: 3 }));
    expect((await llegada({ sitioId: 3 })).body.error.code).toBe('SITIO_SIN_UBICACION');
    expect((await llegada({ sitioId: 99 })).status).toBe(404);
  });

  it('valida lo que llega: identificador, sitio y coordenadas', async () => {
    expect((await llegada({ idCliente: 'x' })).status).toBe(400);
    expect((await llegada({ lat: 200 })).status).toBe(400);
    expect((await llegada({ sitioId: 'abc' })).status).toBe(400);
  });

  it('una marca hecha sin conexión usa su hora, acotada: nunca futura ni de hace más de 72 horas', async () => {
    const r = await llegada({ capturadaEn: '2026-12-01T15:30:00.000Z' });
    expect(r.status).toBe(201);
    expect(repo.llegadasLista[0]!.registradaEn.toISOString()).toBe('2026-12-01T15:30:00.000Z');
    // Futura: se toma la hora del servidor.
    await llegada({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2, capturadaEn: '2026-12-05T15:30:00.000Z' });
    expect(repo.llegadasLista[1]!.registradaEn.toISOString()).toBe(AHORA.toISOString());
    // Muy vieja: igual.
    repo.llegadasLista = [];
    await llegada({ capturadaEn: '2026-11-01T15:30:00.000Z' });
    expect(repo.llegadasLista[0]!.registradaEn.toISOString()).toBe(AHORA.toISOString());
  });

  it('al completar la ruta avisa una sola vez al supervisor', async () => {
    await llegada();
    expect(avisos).toHaveLength(0);
    reloj = new Date(AHORA.getTime() + 3600_000); // una hora después: da tiempo de ir de un sitio al otro
    await llegada({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2 });
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ ids: [20], aviso: { tipo: 'ruta', titulo: 'Ruta completa', ruta: '/mi-ruta' } });
  });

  it('quien cubre a otro ve esos sitios con «cubre a»', async () => {
    // Ana tenía el martes a VW Tepepan y se lo pasan a Luis ese día.
    repo.planLista = [fila({ id: 1, supervisorId: 21, sitioId: 1 })];
    repo.ajustesLista.push(
      { fecha: '2026-12-01', supervisorId: 21, sitioId: 1, tipo: 'quitar' },
      { fecha: '2026-12-01', supervisorId: 20, sitioId: 1, tipo: 'agregar' },
    );
    const r = await miRuta();
    expect(r.body.data.sitios).toMatchObject([{ sitioId: 1, cubreA: 'Ana Soto' }]);
    // Y puede marcarlo como suyo.
    expect((await llegada()).status).toBe(201);
  });

  it('el panel y el día del jefe muestran lo visitado, con la foto y la hora', async () => {
    await llegada();
    const dia = await request(app).get('/api/rutas/dia?supervisorId=20&fecha=2026-12-01').set('Authorization', GESTOR);
    expect(dia.body.data.sitios[0]).toMatchObject({ sitioId: 1, visitado: true });
    expect(dia.body.data.sitios[0].llegadaEn).toBe(AHORA.toISOString());
    expect(dia.body.data.sitios[0].foto).toBeTruthy();
    expect(dia.body.data.sitios[1]).toMatchObject({ visitado: false, foto: null });
    const panel = await request(app).get('/api/rutas/panel?fecha=2026-12-01').set('Authorization', GESTOR);
    expect(panel.body.data.tarjetas).toEqual([{ supervisorId: 20, nombre: 'Luis Reyes', rol: 'supervisor', total: 2, visitados: 1, porRevisar: 0, sinVerificar30: 0, ultimo: 'VW Tepepan' }]);
  });

  it('lista los sitios donde estoy, para una visita extra', async () => {
    const r = await request(app).get('/api/rutas/cercanos?lat=19.3&lng=-99.2').set('Authorization', LUIS);
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual([{ id: 2, nombre: 'Hyundai', cliente: 'Hyundai', distanciaM: 0 }]);
    expect((await request(app).get('/api/rutas/cercanos?lat=0&lng=0').set('Authorization', LUIS)).body.data).toEqual([]);
    expect((await request(app).get('/api/rutas/cercanos?lat=abc&lng=0').set('Authorization', LUIS)).status).toBe(400);
  });

  it('visita extra: no cuenta para el avance y avisa a los administradores', async () => {
    const r = await extra({ nota: 'Revisión de cámaras' });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ visitados: 0, total: 2 });
    expect(r.body.data.extras).toMatchObject([{ sitio: 'Hyundai', motivo: 'incidente', nota: 'Revisión de cámaras' }]);
    expect(r.body.data.extras[0].foto).toBeTruthy();
    expect(repo.llegadasLista[0]).toMatchObject({ tipo: 'extra', motivo: 'incidente' });
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ ids: [90, 91], aviso: { tipo: 'ruta', titulo: 'Visita extra', ruta: '/rutas' } });
    expect(avisos[0]!.aviso.mensaje).toMatch(/Luis Reyes.*Hyundai.*Incidente/);
    // Y el jefe la ve en el día de esa persona.
    const dia = await request(app).get('/api/rutas/dia?supervisorId=20&fecha=2026-12-01').set('Authorization', GESTOR);
    expect(dia.body.data.extras).toHaveLength(1);
  });

  it('visita extra: «otro» pide el motivo escrito y lleva foto; estar fuera del sitio no la rechaza, queda por revisar', async () => {
    expect((await extra({ motivo: 'otro' })).status).toBe(400);
    expect((await extra({ motivo: 'otro', motivoTexto: 'Me pidió el cliente' })).status).toBe(201);
    expect(avisos.at(-1)!.aviso.mensaje).toMatch(/Me pidió el cliente/);
    // Lejos del sitio (o sin GPS) ya no se rechaza: queda sin verificar, por revisar, y se avisa a los administradores (A-217).
    const lejos = await extra({ idCliente: UUID(51), lat: 19.4 });
    expect(lejos.status).toBe(201);
    expect(repo.llegadasLista.at(-1)).toMatchObject({ tipo: 'extra', verificacion: 'sin_verificar', motivoSinVerificar: 'fuera_de_radio', revision: 'pendiente' });
    expect(avisos.at(-1)!.aviso.titulo).toBe('Visita extra sin verificar');
    const sinGps = await request(app)
      .post('/api/rutas/visitas-extra')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(54), sitioId: 2, motivo: 'incidente' })
      .attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' });
    expect(sinGps.status).toBe(201);
    expect(repo.llegadasLista.at(-1)).toMatchObject({ verificacion: 'sin_verificar', motivoSinVerificar: 'sin_ubicacion', revision: 'pendiente' });
    // Una sola coordenada sí es un error.
    const media = await request(app)
      .post('/api/rutas/visitas-extra')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(55), sitioId: 2, lat: 19.3, motivo: 'incidente' })
      .attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' });
    expect(media.status).toBe(400);
    expect((await extra({ idCliente: UUID(52) }, false)).status).toBe(400);
    expect((await extra({ idCliente: UUID(53), motivo: 'inventado' })).status).toBe(400);
  });

  it('reenviar una visita extra no la duplica ni vuelve a avisar', async () => {
    await extra();
    await extra();
    expect(repo.llegadasLista).toHaveLength(1);
    expect(avisos).toHaveLength(1);
  });
});

describe('avisos de la ruta (A-159)', () => {
  let repo: Memoria;
  let avisos: { ids: number[]; aviso: AvisoUsuario }[];

  const montar = (ventanaAvisoMs: number) => {
    repo = new Memoria();
    avisos = [];
    return createApp([
      createRutasModule({
        repo,
        audit: new MemoryAuditLogger(),
        storage: new MemoryStorage(),
        avisar: async (ids, aviso) => void avisos.push({ ids, aviso }),
        admins: async () => [],
        ahora: () => AHORA,
        ventanaAvisoMs,
      }),
    ]);
  };
  const agregar = (app: ReturnType<typeof createApp>, supervisorId: number, diaSemana: number, sitioId: number, auth = GESTOR) =>
    request(app).post('/api/rutas/plan').set('Authorization', auth).send({ supervisorId, diaSemana, sitioId });

  it('al darle su primer sitio le avisa que le asignaron una ruta', async () => {
    const app = montar(0);
    await agregar(app, 20, 2, 1);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ ids: [20], aviso: { tipo: 'ruta', titulo: 'Te asignaron una ruta', ruta: '/mi-ruta' } });
    expect(avisos[0]!.aviso.mensaje).toMatch(/1 sitio.*VW Tepepan \(martes\)/);
  });

  it('si ya tenía ruta, le avisa que le agregaron un sitio', async () => {
    const app = montar(0);
    await agregar(app, 20, 2, 1);
    await agregar(app, 20, 3, 2);
    expect(avisos).toHaveLength(2);
    expect(avisos[1]!.aviso.titulo).toBe('Te agregaron un sitio');
    expect(avisos[1]!.aviso.mensaje).toMatch(/Hyundai \(miércoles\)/);
  });

  it('al quitarle un sitio le avisa, y al quitarle el último le avisa que ya no tiene ruta', async () => {
    const app = montar(0);
    const r1 = await agregar(app, 20, 2, 1);
    const r2 = await agregar(app, 20, 3, 2);
    avisos.length = 0;
    const quitar = (id: number) => request(app).delete(`/api/rutas/plan/${id}`).set('Authorization', GESTOR);
    await quitar(r2.body.data.dias[2][0].id);
    expect(avisos.at(-1)!.aviso).toMatchObject({ titulo: 'Te quitaron un sitio' });
    expect(avisos.at(-1)!.aviso.mensaje).toMatch(/Hyundai \(miércoles\)/);
    await quitar(r1.body.data.dias[1][0].id);
    expect(avisos.at(-1)!.aviso).toMatchObject({ titulo: 'Te quitaron tu ruta', mensaje: 'Ya no tienes sitios en tu ruta.' });
  });

  it('al copiarle una ruta le avisa una sola vez', async () => {
    const app = montar(0);
    repo.planLista.push(fila({ id: 1, sitioId: 1, diaSemana: 1 }), fila({ id: 2, sitioId: 2, diaSemana: 2 }));
    await request(app).post('/api/rutas/plan/copiar').set('Authorization', GESTOR).send({ desdeSupervisorId: 20, haciaSupervisorId: 21 });
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ ids: [21], aviso: { titulo: 'Te asignaron una ruta' } });
    expect(avisos[0]!.aviso.mensaje).toMatch(/2 sitios/);
  });

  it('al pasar un día avisa a quien lo cubre y a quien lo deja', async () => {
    const app = montar(0);
    repo.planLista.push(fila({ id: 1, sitioId: 1, diaSemana: 2 }), fila({ id: 2, sitioId: 2, diaSemana: 2 }));
    await request(app).post('/api/rutas/pasar-dia').set('Authorization', GESTOR).send({ fecha: '2026-12-01', deSupervisorId: 20, aSupervisorId: 21 });
    expect(avisos).toHaveLength(2);
    expect(avisos[0]).toMatchObject({ ids: [21], aviso: { titulo: 'Cubres un día' } });
    expect(avisos[0]!.aviso.mensaje).toBe('El 1 de diciembre cubres a Luis Reyes: 2 sitios.');
    expect(avisos[1]).toMatchObject({ ids: [20], aviso: { titulo: 'Tu ruta la cubre otro' } });
    expect(avisos[1]!.aviso.mensaje).toBe('Tu ruta del 1 de diciembre la cubre Ana Soto.');
  });

  it('quien arma su propia ruta no se avisa a sí mismo', async () => {
    const app = montar(0);
    const propia = tokenDe(20, [PERMISOS.RUTAS_GESTIONAR]);
    await agregar(app, 20, 2, 1, propia);
    expect(avisos).toHaveLength(0);
  });

  it('los cambios seguidos se juntan en un solo aviso', async () => {
    const app = montar(40);
    await agregar(app, 20, 1, 1);
    await agregar(app, 20, 2, 1);
    await agregar(app, 20, 3, 2);
    expect(avisos).toHaveLength(0);
    await new Promise((r) => setTimeout(r, 120));
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ ids: [20], aviso: { titulo: 'Te asignaron una ruta' } });
    expect(avisos[0]!.aviso.mensaje).toMatch(/3 sitios/);
  });
});

describe('Llegadas sin verificar y revisión del jefe (A-160)', () => {
  let repo: Memoria;
  let avisos: { ids: number[]; aviso: AvisoUsuario }[];
  let app: ReturnType<typeof createApp>;
  const REVISOR = tokenDe(90, [PERMISOS.RUTAS_GESTIONAR]);

  beforeEach(() => {
    repo = new Memoria();
    avisos = [];
    app = createApp([
      createRutasModule({
        repo,
        audit: new MemoryAuditLogger(),
        storage: new MemoryStorage(),
        avisar: async (ids, aviso) => void avisos.push({ ids, aviso }),
        admins: async () => [90, 91],
        ahora: () => AHORA,
        ventanaAvisoMs: 0,
      }),
    ]);
    repo.planLista.push(fila({ id: 1, sitioId: 1, orden: 1 }), fila({ id: 2, sitioId: 2, orden: 2 }));
  });

  const CAPTURADA = '2026-12-01T15:50:00.000Z';
  /** Una marca hecha sin conexión: el celular confirma que llegó aunque el GPS no lo verificó. */
  const sinConexion = (campos: Record<string, string | number> = {}, conFoto = true, auth = LUIS) => {
    const r = request(app)
      .post('/api/rutas/llegadas')
      .set('Authorization', auth)
      .field({ idCliente: UUID(1), sitioId: 1, sinVerificar: 'true', capturadaEn: CAPTURADA, sinConexionDesde: '2026-12-01T15:20:00.000Z', ...campos });
    return conFoto ? r.attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' }) : r;
  };
  const revisar = (id: number, cuerpo: object, auth = REVISOR) => request(app).post(`/api/rutas/llegadas/${id}/revision`).set('Authorization', auth).send(cuerpo);

  it('sin conexión y sin ubicación se acepta, queda sin verificar y por revisar, y avisa a los administradores', async () => {
    const r = await sinConexion();
    expect(r.status).toBe(201);
    expect(r.body.data.sitios[0]).toMatchObject({ sitioId: 1, visitado: true, sinVerificar: true, revision: 'pendiente', rechazo: null });
    expect(repo.llegadasLista[0]).toMatchObject({ verificacion: 'sin_verificar', motivoSinVerificar: 'sin_ubicacion', revision: 'pendiente', lat: null, lng: null, distanciaM: null });
    expect(repo.llegadasLista[0]!.sinConexionDesde?.toISOString()).toBe('2026-12-01T15:20:00.000Z');
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ ids: [90, 91], aviso: { tipo: 'ruta', titulo: 'Llegada sin verificar', ruta: '/rutas' } });
    expect(avisos[0]!.aviso.mensaje).toMatch(/Luis Reyes.*VW Tepepan.*no había ubicación/);
  });

  it('sin conexión y lejos del sitio: queda sin verificar con la distancia', async () => {
    await sinConexion({ lat: 19.201, lng: -99.1, precisionM: 10, ubicacionOrigen: 'gps' });
    expect(repo.llegadasLista[0]).toMatchObject({ verificacion: 'sin_verificar', motivoSinVerificar: 'fuera_de_radio', distanciaM: 111, ubicacionOrigen: 'gps' });
    expect(avisos[0]!.aviso.mensaje).toMatch(/estaba a 111 m/);
  });

  it('sin conexión con GPS impreciso o con la última ubicación conocida: sin verificar', async () => {
    await sinConexion({ lat: 19.2, lng: -99.1, precisionM: 400, ubicacionOrigen: 'gps' });
    expect(repo.llegadasLista[0]).toMatchObject({ verificacion: 'sin_verificar', motivoSinVerificar: 'gps_impreciso', distanciaM: 0 });
    await sinConexion({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2, precisionM: 10, ubicacionOrigen: 'ultima', ubicacionEn: '2026-12-01T15:40:00.000Z' });
    expect(repo.llegadasLista[1]).toMatchObject({ verificacion: 'sin_verificar', motivoSinVerificar: 'ubicacion_antigua', ubicacionOrigen: 'ultima' });
    expect(repo.llegadasLista[1]!.ubicacionEn?.toISOString()).toBe('2026-12-01T15:40:00.000Z');
  });

  it('sin conexión pero con una buena lectura dentro del radio: queda verificada, sin revisión ni aviso', async () => {
    const r = await sinConexion({ lat: 19.2, lng: -99.1, precisionM: 12, ubicacionOrigen: 'gps' });
    expect(r.status).toBe(201);
    expect(repo.llegadasLista[0]).toMatchObject({ verificacion: 'verificada', motivoSinVerificar: null, revision: null });
    expect(avisos).toHaveLength(0);
    expect(r.body.data.sitios[0]).toMatchObject({ sinVerificar: false, revision: null });
  });

  it('un sitio sin ubicación registrada también se acepta sin verificar (sin conexión)', async () => {
    repo.planLista.push(fila({ id: 3, sitioId: 3, orden: 3 }));
    await sinConexion({ sitioId: 3 });
    expect(repo.llegadasLista[0]).toMatchObject({ verificacion: 'sin_verificar', motivoSinVerificar: 'sitio_sin_ubicacion' });
  });

  it('con conexión sigue estricto: sin ubicación o lejos se rechaza; sinVerificar pide la hora de la marca', async () => {
    const sinHora = await request(app)
      .post('/api/rutas/llegadas')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(1), sitioId: 1, sinVerificar: 'true' })
      .attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' });
    expect(sinHora.status).toBe(400);
    const sinGps = await request(app)
      .post('/api/rutas/llegadas')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(1), sitioId: 1 })
      .attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' });
    expect(sinGps.status).toBe(400);
    expect(repo.llegadasLista).toHaveLength(0);
  });

  it('la foto sigue siendo obligatoria sin conexión', async () => {
    expect((await sinConexion({}, false)).status).toBe(400);
    expect(repo.llegadasLista).toHaveLength(0);
  });

  it('el jefe ve dónde marcó, y el panel cuenta las que esperan su decisión', async () => {
    await sinConexion({ lat: 19.201, lng: -99.1, precisionM: 10, ubicacionOrigen: 'gps' });
    const dia = await request(app).get('/api/rutas/dia?supervisorId=20&fecha=2026-12-01').set('Authorization', REVISOR);
    expect(dia.body.data.sitios[0].llegada).toMatchObject({
      verificacion: 'sin_verificar',
      motivoSinVerificar: 'fuera_de_radio',
      distanciaM: 111,
      lat: 19.201,
      lng: -99.1,
      precisionM: 10,
      ubicacionOrigen: 'gps',
      sinConexionDesde: '2026-12-01T15:20:00.000Z',
      revision: 'pendiente',
    });
    const panel = await request(app).get('/api/rutas/panel?fecha=2026-12-01').set('Authorization', REVISOR);
    // Una llegada sin verificar todavía no cuenta: espera la decisión del jefe.
    expect(panel.body.data.tarjetas[0]).toMatchObject({ visitados: 0, porRevisar: 1, total: 2, ultimo: null });
  });

  it('lista lo que espera revisión, de cualquier día, con persona y sitio', async () => {
    await sinConexion();
    await request(app)
      .post('/api/rutas/visitas-extra')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(7), sitioId: 2, sinVerificar: 'true', capturadaEn: CAPTURADA, motivo: 'incidente' })
      .attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' });
    const r = await request(app).get('/api/rutas/por-revisar').set('Authorization', REVISOR);
    expect(r.status).toBe(200);
    expect(r.body.data).toHaveLength(2);
    expect(r.body.data[0]).toMatchObject({ persona: 'Luis Reyes', sitio: 'VW Tepepan', cliente: 'Volkswagen', fecha: '2026-12-01', extra: false, sitioLat: 19.2, radioM: 100 });
    expect(r.body.data[1]).toMatchObject({ sitio: 'Hyundai', extra: true });
    expect((await request(app).get('/api/rutas/por-revisar').set('Authorization', LUIS)).status).toBe(403);
  });

  it('el jefe acepta: cuenta para el avance y el supervisor recibe el aviso', async () => {
    await sinConexion();
    avisos.length = 0;
    const r = await revisar(1, { decision: 'aceptar' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ revision: 'aceptada' });
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ ids: [20], aviso: { titulo: 'Llegada aceptada', ruta: '/mi-ruta' } });
    const panel = await request(app).get('/api/rutas/panel?fecha=2026-12-01').set('Authorization', REVISOR);
    expect(panel.body.data.tarjetas[0]).toMatchObject({ visitados: 1, porRevisar: 0, sinVerificar30: 1, ultimo: 'VW Tepepan' });
    // Ya no espera revisión.
    expect((await revisar(1, { decision: 'aceptar' })).status).toBe(409);
    expect((await request(app).get('/api/rutas/por-revisar').set('Authorization', REVISOR)).body.data).toHaveLength(0);
  });

  it('el jefe rechaza: pide el motivo, el supervisor lo sabe y puede volver a marcar el sitio', async () => {
    await sinConexion();
    avisos.length = 0;
    expect((await revisar(1, { decision: 'rechazar' })).status).toBe(400);
    expect((await revisar(1, { decision: 'rechazar', motivo: 'otro' })).status).toBe(400);
    const r = await revisar(1, { decision: 'rechazar', motivo: 'no_estaba_en_el_sitio' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ revision: 'rechazada', revisionMotivo: 'No estaba en el sitio', revisadaPor: null });
    expect(avisos[0]).toMatchObject({ ids: [20], aviso: { titulo: 'Llegada rechazada' } });
    expect(avisos[0]!.aviso.mensaje).toMatch(/rechazada: No estaba en el sitio\. Puedes volver a marcarla\./);
    // Para ella, el sitio vuelve a estar pendiente y con el motivo.
    const mi = await request(app).get('/api/rutas/mi-ruta').set('Authorization', LUIS);
    expect(mi.body.data.sitios[0]).toMatchObject({ visitado: false, revision: 'rechazada', rechazo: 'No estaba en el sitio', sinVerificar: false });
    expect(mi.body.data.visitados).toBe(0);
    // Y lo puede marcar otra vez, ya con el GPS en el sitio.
    const otra = await request(app)
      .post('/api/rutas/llegadas')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(9), sitioId: 1, lat: 19.2, lng: -99.1, precisionM: 10 })
      .attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' });
    expect(otra.status).toBe(201);
    expect(otra.body.data.sitios[0]).toMatchObject({ visitado: true, sinVerificar: false });
    const panel = await request(app).get('/api/rutas/panel?fecha=2026-12-01').set('Authorization', REVISOR);
    expect(panel.body.data.tarjetas[0]).toMatchObject({ visitados: 1, porRevisar: 0 });
  });

  it('rechazar con «otro» lleva su texto; una verificada no se revisa; solo quien planea revisa', async () => {
    await sinConexion();
    const r = await revisar(1, { decision: 'rechazar', motivo: 'otro', motivoTexto: 'La foto es de otro día' });
    expect(r.body.data.revisionMotivo).toBe('La foto es de otro día');
    await request(app)
      .post('/api/rutas/llegadas')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2, precisionM: 10 })
      .attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' });
    expect((await revisar(2, { decision: 'aceptar' })).status).toBe(409);
    expect((await revisar(99, { decision: 'aceptar' })).status).toBe(404);
    expect((await revisar(1, { decision: 'aceptar' }, LUIS)).status).toBe(403);
  });

  it('la lista de sitios para la visita extra sin internet', async () => {
    const r = await request(app).get('/api/rutas/sitios-visita').set('Authorization', LUIS);
    expect(r.status).toBe(200);
    expect(r.body.data).toHaveLength(3);
    expect(r.body.data[0]).toEqual({ id: 1, nombre: 'VW Tepepan', cliente: 'Volkswagen', lat: 19.2, lng: -99.1, radioM: 100 });
    expect((await request(app).get('/api/rutas/sitios-visita')).status).toBe(401);
  });

  it('visita extra sin conexión: se elige el sitio, queda sin verificar y avisa; la visita extra verificada se queda como antes', async () => {
    const r = await request(app)
      .post('/api/rutas/visitas-extra')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(7), sitioId: 2, sinVerificar: 'true', capturadaEn: CAPTURADA, motivo: 'otro', motivoTexto: 'Me pidió el cliente', lat: 19.31, lng: -99.2, precisionM: 10, ubicacionOrigen: 'gps' })
      .attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' });
    expect(r.status).toBe(201);
    expect(r.body.data.extras[0]).toMatchObject({ sitio: 'Hyundai', llegada: { verificacion: 'sin_verificar', motivoSinVerificar: 'fuera_de_radio', revision: 'pendiente' } });
    expect(avisos[0]).toMatchObject({ ids: [90, 91], aviso: { titulo: 'Visita extra sin verificar' } });
    // «Otro» sigue pidiendo el texto.
    const sinTexto = await request(app)
      .post('/api/rutas/visitas-extra')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(8), sitioId: 2, sinVerificar: 'true', capturadaEn: CAPTURADA, motivo: 'otro' })
      .attach('foto', fotoNueva(), { filename: 'sitio.jpg', contentType: 'image/jpeg' });
    expect(sinTexto.status).toBe(400);
  });
});

describe('Advertencias automáticas (A-161)', () => {
  let repo: Memoria;
  let avisos: { ids: number[]; aviso: AvisoUsuario }[];
  let app: ReturnType<typeof createApp>;
  let reloj: Date;
  const REVISOR = tokenDe(90, [PERMISOS.RUTAS_GESTIONAR]);
  const ANA = tokenDe(21, [PERMISOS.RUTAS_HACER]);

  beforeEach(() => {
    repo = new Memoria();
    avisos = [];
    reloj = AHORA;
    app = createApp([
      createRutasModule({
        repo,
        audit: new MemoryAuditLogger(),
        storage: new MemoryStorage(),
        avisar: async (ids, aviso) => void avisos.push({ ids, aviso }),
        admins: async () => [90, 91],
        ahora: () => reloj,
        ventanaAvisoMs: 0,
      }),
    ]);
    repo.planLista.push(fila({ id: 1, sitioId: 1, orden: 1 }), fila({ id: 2, sitioId: 2, orden: 2 }), fila({ id: 3, supervisorId: 21, sitioId: 2, orden: 1 }));
  });

  const despues = (min: number) => {
    reloj = new Date(AHORA.getTime() + min * 60_000);
  };
  const marca = (campos: Record<string, string | number>, foto: Buffer = fotoNueva(), auth = LUIS) =>
    request(app).post('/api/rutas/llegadas').set('Authorization', auth).field({ idCliente: UUID(1), sitioId: 1, lat: 19.2, lng: -99.1, precisionM: 12, ...campos }).attach('foto', foto, { filename: 's.jpg', contentType: 'image/jpeg' });
  const extraEn = (campos: Record<string, string | number>) =>
    request(app)
      .post('/api/rutas/visitas-extra')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(60), sitioId: 1, lat: 19.2, lng: -99.1, precisionM: 12, motivo: 'incidente', ...campos })
      .attach('foto', fotoNueva(), { filename: 's.jpg', contentType: 'image/jpeg' });
  const dia = async () => (await request(app).get('/api/rutas/dia?supervisorId=20&fecha=2026-12-01').set('Authorization', REVISOR)).body.data;

  it('sin nada raro no hay advertencias ni avisos de más', async () => {
    await marca({});
    despues(60);
    await marca({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2 });
    expect(avisos.filter((a) => a.aviso.titulo === 'Llegada con advertencia')).toHaveLength(0);
    expect((await dia()).sitios.map((s: { llegada: { advertencias: unknown[] } }) => s.llegada.advertencias)).toEqual([[], []]);
  });

  it('imposible físicamente: dos sitios lejanos con pocos minutos de diferencia', async () => {
    await marca({});
    despues(5); // ~15 km en 5 minutos
    const r = await marca({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2 });
    expect(r.status).toBe(201); // no frena a nadie
    const aviso = avisos.find((a) => a.aviso.titulo === 'Llegada con advertencia');
    expect(aviso).toMatchObject({ ids: [90, 91] });
    expect(aviso!.aviso.mensaje).toMatch(/Luis Reyes.*Hyundai.*VW Tepepan.*no alcanzaba a llegar/);
    const d = await dia();
    expect(d.sitios[1].llegada.advertencias).toMatchObject([{ tipo: 'imposible' }]);
    expect(d.sitios[0].llegada.advertencias).toMatchObject([{ tipo: 'imposible' }]); // también se ve en la otra
  });

  it('misma foto en otra llegada (aunque sea de otra persona)', async () => {
    const igual = fotoNueva();
    await marca({}, igual);
    const r = await marca({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2 }, igual, ANA);
    expect(r.status).toBe(201);
    const aviso = avisos.find((a) => a.aviso.titulo === 'Llegada con advertencia');
    expect(aviso!.aviso.mensaje).toMatch(/La misma foto se usó en la llegada del 1 de diciembre a VW Tepepan \(Luis Reyes\)/);
  });

  it('coordenadas repetidas al metro en otra llegada de la misma persona', async () => {
    await marca({});
    despues(5);
    await extraEn({});
    const aviso = avisos.find((a) => a.aviso.titulo === 'Llegada con advertencia');
    expect(aviso!.aviso.mensaje).toMatch(/Mismas coordenadas, al metro.*VW Tepepan/);
    const otra = await extraEn({ idCliente: UUID(61), lat: 19.2003, lng: -99.1002 });
    expect(otra.status).toBe(201);
  });

  it('muchas sin verificar en 30 días: avisa y la tarjeta del panel las cuenta', async () => {
    for (let i = 1; i <= 5; i += 1) {
      despues(i * 5);
      const r = await request(app)
        .post('/api/rutas/visitas-extra')
        .set('Authorization', LUIS)
        .field({ idCliente: UUID(70 + i), sitioId: 1, sinVerificar: 'true', capturadaEn: reloj.toISOString(), motivo: 'incidente' })
        .attach('foto', fotoNueva(), { filename: 's.jpg', contentType: 'image/jpeg' });
      expect(r.status).toBe(201);
    }
    const ultimo = avisos.at(-1)!;
    expect(ultimo.aviso.titulo).toBe('Visita extra sin verificar');
    expect(ultimo.aviso.mensaje).toMatch(/Lleva 5 llegadas sin verificar en los últimos 30 días/);
    const lista = await request(app).get('/api/rutas/por-revisar').set('Authorization', REVISOR);
    expect(lista.body.data).toHaveLength(5);
    expect(lista.body.data.at(-1).llegada.advertencias).toMatchObject([{ tipo: 'muchas_sin_verificar' }]);
    expect(lista.body.data[0].llegada.advertencias).toMatchObject([{ tipo: 'muchas_sin_verificar' }]); // el aviso es de la persona, no de una sola llegada
    const panel = await request(app).get('/api/rutas/panel?fecha=2026-12-01').set('Authorization', REVISOR);
    expect(panel.body.data.tarjetas.find((t: { supervisorId: number }) => t.supervisorId === 20)).toMatchObject({ sinVerificar30: 5 });
  });

  it('foto de la cámara de la app: sin advertencia; foto del sistema: advierte y se guarda el origen', async () => {
    const app1 = await marca({ fotoOrigen: 'app' });
    expect(app1.status).toBe(201);
    expect(repo.llegadasLista[0]!.fotoOrigen).toBe('app');
    expect(avisos.filter((x) => x.aviso.titulo === 'Llegada con advertencia')).toHaveLength(0);
    despues(60);
    await marca({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2, fotoOrigen: 'sistema' });
    expect(repo.llegadasLista[1]!.fotoOrigen).toBe('sistema');
    const aviso = avisos.find((x) => x.aviso.titulo === 'Llegada con advertencia');
    expect(aviso!.aviso.mensaje).toMatch(/no se tomó con la cámara de la app/);
    expect((await dia()).sitios[1].llegada.advertencias).toMatchObject([{ tipo: 'foto_sin_camara' }]);
    expect((await marca({ idCliente: UUID(3), fotoOrigen: 'otra' })).status).toBe(400);
  });

  it('el supervisor no ve las advertencias en Mi ruta', async () => {
    const igual = fotoNueva();
    await marca({}, igual);
    await marca({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2 }, igual, ANA);
    const mi = await request(app).get('/api/rutas/mi-ruta').set('Authorization', LUIS);
    expect(JSON.stringify(mi.body.data)).not.toMatch(/advertencias/);
  });
});

describe('Cumplimiento de las rutas (A-133)', () => {
  let repo: Memoria;
  let app: ReturnType<typeof createApp>;
  let reloj: Date;
  const REVISOR = tokenDe(90, [PERMISOS.RUTAS_GESTIONAR]);

  beforeEach(() => {
    repo = new Memoria();
    reloj = AHORA;
    app = createApp([
      createRutasModule({
        repo,
        audit: new MemoryAuditLogger(),
        storage: new MemoryStorage(),
        avisar: async () => undefined,
        admins: async () => [90],
        ahora: () => reloj,
        ventanaAvisoMs: 0,
      }),
    ]);
    // Luis: los martes a VW Tepepan y Hyundai. Ana: los martes a Hyundai.
    repo.planLista.push(fila({ id: 1, sitioId: 1, orden: 1 }), fila({ id: 2, sitioId: 2, orden: 2 }), fila({ id: 3, supervisorId: 21, sitioId: 2, orden: 1 }));
  });

  const marca = (campos: Record<string, string | number>, auth = LUIS) =>
    request(app).post('/api/rutas/llegadas').set('Authorization', auth).field({ idCliente: UUID(1), sitioId: 1, lat: 19.2, lng: -99.1, precisionM: 12, ...campos }).attach('foto', fotoNueva(), { filename: 's.jpg', contentType: 'image/jpeg' });
  const sin = (campos: Record<string, string | number>) =>
    request(app)
      .post('/api/rutas/llegadas')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(2), sitioId: 2, sinVerificar: 'true', capturadaEn: '2026-12-01T16:10:00.000Z', ...campos })
      .attach('foto', fotoNueva(), { filename: 's.jpg', contentType: 'image/jpeg' });
  const pedir = (q: string, auth = REVISOR) => request(app).get(`/api/rutas/cumplimiento?${q}`).set('Authorization', auth);

  it('cuenta lo planeado contra lo visitado, por persona y por día, y no cuenta los días futuros', async () => {
    await marca({});
    reloj = new Date(AHORA.getTime() + 3600_000);
    await marca({ idCliente: UUID(2), sitioId: 2, lat: 19.3, lng: -99.2 });
    const r = await pedir('desde=2026-11-24&hasta=2026-12-10');
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ desde: '2026-11-24', hasta: '2026-12-01', planeados: 6, cumplidos: 2, porRevisar: 0 });
    const luis = r.body.data.filas.find((f: { nombre: string }) => f.nombre === 'Luis Reyes');
    expect(luis).toMatchObject({ planeados: 4, cumplidos: 2 });
    expect(luis.dias).toEqual([
      { fecha: '2026-11-24', total: 2, cumplidos: 0, porRevisar: 0, extras: 0 },
      { fecha: '2026-12-01', total: 2, cumplidos: 2, porRevisar: 0, extras: 0 },
    ]);
    expect(r.body.data.filas.find((f: { nombre: string }) => f.nombre === 'Ana Soto')).toMatchObject({ planeados: 2, cumplidos: 0 });
  });

  it('una llegada sin verificar no cuenta hasta que el jefe la acepta; rechazada no cuenta', async () => {
    await sin({});
    let r = await pedir('desde=2026-12-01&hasta=2026-12-01&supervisorId=20');
    expect(r.body.data.filas[0]).toMatchObject({ planeados: 2, cumplidos: 0, porRevisar: 1 });
    await request(app).post('/api/rutas/llegadas/1/revision').set('Authorization', REVISOR).send({ decision: 'aceptar' });
    r = await pedir('desde=2026-12-01&hasta=2026-12-01&supervisorId=20');
    expect(r.body.data.filas[0]).toMatchObject({ cumplidos: 1, porRevisar: 0, rechazadas: 0 });
    // Otra, rechazada.
    await sin({ idCliente: UUID(3), sitioId: 1 });
    await request(app).post('/api/rutas/llegadas/2/revision').set('Authorization', REVISOR).send({ decision: 'rechazar', motivo: 'sin_evidencia' });
    r = await pedir('desde=2026-12-01&hasta=2026-12-01&supervisorId=20');
    expect(r.body.data.filas[0]).toMatchObject({ cumplidos: 1, rechazadas: 1 });
  });

  it('las visitas extra se cuentan aparte y no suben el porcentaje; quien no tiene ruta no sale', async () => {
    await request(app)
      .post('/api/rutas/visitas-extra')
      .set('Authorization', LUIS)
      .field({ idCliente: UUID(9), sitioId: 1, lat: 19.2, lng: -99.1, precisionM: 10, motivo: 'incidente' })
      .attach('foto', fotoNueva(), { filename: 's.jpg', contentType: 'image/jpeg' });
    const r = await pedir('desde=2026-12-01&hasta=2026-12-01');
    const luis = r.body.data.filas.find((f: { nombre: string }) => f.nombre === 'Luis Reyes');
    expect(luis).toMatchObject({ planeados: 2, cumplidos: 0, extras: 1 });
    expect(r.body.data.filas.map((f: { nombre: string }) => f.nombre)).toEqual(['Ana Soto', 'Luis Reyes']);
    // Un día en que nadie tiene ruta (miércoles): sin filas.
    expect((await pedir('desde=2026-11-25&hasta=2026-11-25')).body.data.filas).toEqual([]);
  });

  it('pide permiso y valida el periodo', async () => {
    expect((await request(app).get('/api/rutas/cumplimiento?desde=2026-12-01&hasta=2026-12-01')).status).toBe(401);
    expect((await pedir('desde=2026-12-01&hasta=2026-12-01', LUIS)).status).toBe(403);
    expect((await pedir('desde=2026-12-05&hasta=2026-12-01')).status).toBe(400);
    expect((await pedir('desde=2026-01-01&hasta=2026-12-01')).status).toBe(400);
    expect((await pedir('desde=2026-12-20&hasta=2026-12-25')).body.data).toMatchObject({ filas: [], planeados: 0 });
  });
});
