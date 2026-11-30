import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS, PERMISOS_POR_ROL, ROLES, centroDePuntos, puntoEnZona, textoRadio, type Rol, type SitioDeZona, type SitioEnMapa } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createZonasModule } from '../src/modules/zonas';
import { ZonasRepository, paraGuardar, type SupervisorBase, type ZonaGuardar, type ZonaRow } from '../src/modules/zonas/zonas.repository';
import { MemoryAuditLogger } from './helpers/memoryAudit';

class Memoria extends ZonasRepository {
  zonas: ZonaRow[] = [];
  sitios: SitioEnMapa[] = [];
  sinCoord: SitioDeZona[] = [];
  /** Lo que recibió el último pedido de sitios (null = todos). */
  alcanceVisto: Set<number> | null | undefined;
  async listar() {
    return this.zonas;
  }
  async findById(id: number) {
    return this.zonas.find((z) => z.id === id) ?? null;
  }
  async nombreOcupado(nombre: string, excluirId?: number) {
    return this.zonas.some((z) => z.nombre === nombre && z.id !== excluirId);
  }
  async crear(data: ZonaGuardar) {
    const id = this.zonas.length + 1;
    this.zonas.push({ id, ...data, deletedAt: null });
    return id;
  }
  async actualizar(id: number, data: ZonaGuardar) {
    Object.assign(this.zonas.find((z) => z.id === id)!, data);
  }
  async quitarBase(excepto: number) {
    for (const z of this.zonas) if (z.id !== excepto) z.esBase = false;
  }
  async setActiva(id: number, activa: boolean) {
    this.zonas.find((z) => z.id === id)!.deletedAt = activa ? null : new Date('2026-11-23T12:00:00Z');
  }
  async sitiosConCoordenadas(ids: Set<number> | null) {
    this.alcanceVisto = ids;
    return this.sitios.filter((s) => !ids || ids.has(s.id));
  }
  async sitiosSinCoordenadas() {
    return this.sinCoord;
  }
  /** Supervisores activos: 5 y 6 son del administrador 10; 7 es del administrador 11. */
  sups: SupervisorBase[] = [
    { id: 5, nombre: 'Luis Ríos', email: 'luis@x.mx', propietarioId: 10 },
    { id: 6, nombre: 'Ana Pérez', email: 'ana@x.mx', propietarioId: 10 },
    { id: 7, nombre: 'Pedro Soto', email: 'pedro@x.mx', propietarioId: 11 },
  ];
  asigs: { usuarioId: number; zonaId: number }[] = [];
  async supervisores(cartera: number | undefined) {
    return this.sups.filter((s) => cartera === undefined || s.propietarioId === cartera);
  }
  async supervisor(id: number) {
    return this.sups.find((s) => s.id === id) ?? null;
  }
  async asignaciones() {
    return this.asigs;
  }
  async reemplazar(usuarioId: number, agregar: number[], quitar: number[]) {
    this.asigs = this.asigs.filter((a) => !(a.usuarioId === usuarioId && quitar.includes(a.zonaId)));
    for (const zonaId of agregar) if (!this.asigs.some((a) => a.usuarioId === usuarioId && a.zonaId === zonaId)) this.asigs.push({ usuarioId, zonaId });
  }
}

let repo: Memoria;
let audit: MemoryAuditLogger;
let app: ReturnType<typeof createApp>;

const tokenDe = (id: number, rol: Rol, extra: { esSuperAdmin?: boolean } = {}) =>
  signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol], ...extra });
const ADMIN = tokenDe(10, ROLES.ADMIN);
const SUPER = tokenDe(1, ROLES.ADMIN, { esSuperAdmin: true });

const como = (t: string) => ({
  get: (u = '') => request(app).get(`/api/zonas${u}`).set('Authorization', `Bearer ${t}`),
  post: (b?: object) => request(app).post('/api/zonas').set('Authorization', `Bearer ${t}`).send(b),
  put: (u: string, b?: object) => request(app).put(`/api/zonas${u}`).set('Authorization', `Bearer ${t}`).send(b),
  postEn: (u: string, b?: object) => request(app).post(`/api/zonas${u}`).set('Authorization', `Bearer ${t}`).send(b),
  patch: (u: string) => request(app).patch(`/api/zonas${u}`).set('Authorization', `Bearer ${t}`),
  delete: (u: string) => request(app).delete(`/api/zonas${u}`).set('Authorization', `Bearer ${t}`),
});

const circulo = (extra: object = {}) => ({ nombre: 'Zona A', forma: 'circulo', lat: 19.4326, lng: -99.1332, radioM: 5000, ...extra });
const cuadro = [
  { lat: 19.0, lng: -99.0 },
  { lat: 19.0, lng: -98.0 },
  { lat: 20.0, lng: -98.0 },
  { lat: 20.0, lng: -99.0 },
];
const dibujada = (extra: object = {}) => ({ nombre: 'Zona B', forma: 'poligono', puntos: cuadro, ...extra });

beforeEach(() => {
  repo = new Memoria();
  audit = new MemoryAuditLogger();
  app = createApp([createZonasModule({ repo, audit, alcance: async () => null })]);
});

describe('zonas: crear y editar (A-117)', () => {
  it('crea una zona en círculo y la devuelve con su centro y su radio', async () => {
    const r = await como(ADMIN).post(circulo({ notas: '  Centro de la ciudad  ' }));
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ id: 1, nombre: 'Zona A', forma: 'circulo', lat: 19.4326, lng: -99.1332, radioM: 5000, puntos: null, notas: 'Centro de la ciudad', esBase: false });
    expect(audit.acciones()).toContain('zonas.crear');
  });

  it('crea una zona dibujada y guarda el centro de sus esquinas', async () => {
    const r = await como(ADMIN).post(dibujada());
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ forma: 'poligono', radioM: null, lat: 19.5, lng: -98.5 });
    expect(r.body.data.puntos).toHaveLength(4);
  });

  it('pide el radio entre 100 m y 50 km y al menos 3 puntos', async () => {
    expect((await como(ADMIN).post(circulo({ radioM: 99 }))).status).toBe(400);
    expect((await como(ADMIN).post(circulo({ radioM: 50_001 }))).status).toBe(400);
    expect((await como(ADMIN).post(circulo({ radioM: 100 }))).status).toBe(201);
    const pocos = await como(ADMIN).post(dibujada({ nombre: 'Corta', puntos: cuadro.slice(0, 2) }));
    expect(pocos.status).toBe(400);
    expect(pocos.body.error.details[0].path).toBe('puntos');
  });

  it('no deja repetir el nombre', async () => {
    await como(ADMIN).post(circulo());
    const r = await como(ADMIN).post(circulo());
    expect(r.status).toBe(409);
    expect(r.body.error.details[0]).toMatchObject({ path: 'nombre' });
  });

  it('solo una zona es la base principal: la nueva se la quita a la anterior', async () => {
    await como(ADMIN).post(circulo({ nombre: 'Oficinas', esBase: true }));
    await como(ADMIN).post(circulo({ nombre: 'Otra base', esBase: true }));
    expect(repo.zonas.map((z) => [z.nombre, z.esBase])).toEqual([
      ['Oficinas', false],
      ['Otra base', true],
    ]);
  });

  it('editar cambia de círculo a dibujada y viceversa, y audita', async () => {
    await como(ADMIN).post(circulo());
    const aDibujada = await como(ADMIN).put('/1', dibujada({ nombre: 'Zona A' }));
    expect(aDibujada.status).toBe(200);
    expect(repo.zonas[0]).toMatchObject({ forma: 'poligono', radioM: null });
    const aCirculo = await como(ADMIN).put('/1', circulo({ radioM: 800 }));
    expect(aCirculo.body.data).toMatchObject({ forma: 'circulo', radioM: 800, puntos: null });
    expect(audit.acciones().filter((a) => a === 'zonas.editar')).toHaveLength(2);
  });

  it('una zona que no existe da 404', async () => {
    expect((await como(ADMIN).put('/9', circulo())).status).toBe(404);
    expect((await como(ADMIN).patch('/9/baja')).status).toBe(404);
  });
});

describe('zonas: baja y reactivar (A-117)', () => {
  it('se da de baja y se reactiva, no se borra; de baja no se edita', async () => {
    await como(ADMIN).post(circulo());
    expect((await como(ADMIN).patch('/1/baja')).status).toBe(204);
    expect((await como(ADMIN).patch('/1/baja')).status).toBe(409);
    expect((await como(ADMIN).put('/1', circulo())).status).toBe(409);
    expect((await como(ADMIN).get()).body.data.zonas).toHaveLength(0);
    expect((await como(ADMIN).get('?bajas=1')).body.data.zonas).toHaveLength(1);
    expect((await como(ADMIN).patch('/1/reactivar')).status).toBe(204);
    expect((await como(ADMIN).patch('/1/reactivar')).status).toBe(409);
    expect((await como(ADMIN).get()).body.data.zonas).toHaveLength(1);
    expect(audit.acciones()).toEqual(expect.arrayContaining(['zonas.baja', 'zonas.reactivar']));
  });

  it('el color (orden) de una zona no cambia al dar de baja otra', async () => {
    await como(ADMIN).post(circulo({ nombre: 'Uno' }));
    await como(ADMIN).post(circulo({ nombre: 'Dos' }));
    await como(ADMIN).patch('/1/baja');
    expect((await como(ADMIN).get()).body.data.zonas.map((z: { nombre: string; orden: number }) => [z.nombre, z.orden])).toEqual([['Dos', 1]]);
  });
});

describe('zonas: el mapa y los sitios que caen dentro (A-117)', () => {
  it('cuenta los sitios con coordenadas que caen dentro de cada zona y avisa cuántos no tienen', async () => {
    repo.sitios = [
      { id: 1, nombre: 'Centro', cliente: { id: 1, nombre: 'Cliente 1', razonSocial: 'Cliente 1 SA' }, supervisor: { id: 5, nombre: 'Luis' }, lat: 19.4326, lng: -99.1332 },
      { id: 2, nombre: 'Lejos', cliente: { id: 2, nombre: 'Cliente 2', razonSocial: 'Cliente 2 SA' }, supervisor: null, lat: 25.0, lng: -100.0 },
      { id: 3, nombre: 'Centro 2', cliente: { id: 1, nombre: 'Cliente 1', razonSocial: 'Cliente 1 SA' }, supervisor: null, lat: 19.44, lng: -99.13 },
    ];
    repo.sinCoord = [1, 2, 3].map((n) => ({ id: 10 + n, nombre: `Sin ${n}`, cliente: { id: 9, nombre: 'Cliente 9', razonSocial: 'Cliente 9 SA' }, supervisor: null, lat: null, lng: null }));
    await como(ADMIN).post(circulo());
    await como(ADMIN).post(
      dibujada({
        puntos: [
          { lat: 19, lng: -100 },
          { lat: 19, lng: -98 },
          { lat: 20, lng: -98 },
          { lat: 20, lng: -100 },
        ],
      }),
    );
    const r = (await como(ADMIN).get()).body.data;
    expect(r.zonas.map((z: { nombre: string; sitios: number; clientes: number }) => [z.nombre, z.sitios, z.clientes])).toEqual([
      ['Zona A', 2, 1],
      ['Zona B', 2, 1],
    ]);
    expect(r.sitios).toHaveLength(3);
    expect(r.sinCoordenadas).toBe(3);
  });

  it('la lista trae el nombre comercial y la razón social del cliente, el supervisor y los sitios sin coordenadas (A-117b)', async () => {
    repo.sitios = [{ id: 1, nombre: 'Centro', cliente: { id: 1, nombre: 'Cliente 1', razonSocial: 'Cliente 1 SA' }, supervisor: { id: 5, nombre: 'Luis' }, lat: 19.4, lng: -99.1 }];
    repo.sinCoord = [{ id: 11, nombre: 'Sin coordenadas', cliente: { id: 9, nombre: 'Cliente 9', razonSocial: 'Cliente 9 SA' }, supervisor: null, lat: null, lng: null }];
    const r = (await como(ADMIN).get()).body.data;
    expect(r.clientes).toBe(true);
    expect(r.sitios[0]).toMatchObject({ cliente: { nombre: 'Cliente 1', razonSocial: 'Cliente 1 SA' }, supervisor: { nombre: 'Luis' } });
    expect(r.sitiosSinCoordenadas).toEqual([expect.objectContaining({ nombre: 'Sin coordenadas', lat: null, lng: null })]);
    expect(r.sinCoordenadas).toBe(1);
  });

  it('sin permiso de ver clientes solo se mandan las zonas, sin sitios ni clientes (A-117b)', async () => {
    repo.sitios = [{ id: 1, nombre: 'Centro', cliente: { id: 1, nombre: 'Cliente 1', razonSocial: 'Cliente 1 SA' }, supervisor: null, lat: 19.4, lng: -99.1 }];
    repo.sinCoord = [{ id: 11, nombre: 'Sin', cliente: { id: 9, nombre: 'Cliente 9', razonSocial: 'Cliente 9 SA' }, supervisor: null, lat: null, lng: null }];
    await como(ADMIN).post(circulo());
    const soloZonas = signAccessToken({ id: 30, email: 'z@x.mx', rol: ROLES.ADMIN, permisos: [PERMISOS.ZONAS_GESTIONAR] });
    const r = (await como(soloZonas).get()).body.data;
    expect(r).toMatchObject({ clientes: false, sitios: [], sitiosSinCoordenadas: [], sinCoordenadas: 0 });
    expect(r.zonas).toHaveLength(1);
  });

  it('un admin de cartera solo ve en el mapa los sitios de lo suyo', async () => {
    repo.sitios = [
      { id: 1, nombre: 'Mío', cliente: { id: 1, nombre: 'C1', razonSocial: 'C1 SA' }, supervisor: null, lat: 19.4, lng: -99.1 },
      { id: 2, nombre: 'Ajeno', cliente: { id: 2, nombre: 'C2', razonSocial: 'C2 SA' }, supervisor: null, lat: 19.5, lng: -99.2 },
    ];
    app = createApp([createZonasModule({ repo, audit, alcance: async () => ({ sitioIds: new Set([1]), guardiaIds: new Set() }) })]);
    const r = (await como(ADMIN).get()).body.data;
    expect(r.sitios.map((s: { nombre: string }) => s.nombre)).toEqual(['Mío']);
  });
});

describe('zonas de los supervisores (A-118)', () => {
  const sup = (id: number) => tokenDe(id, ROLES.SUPERVISOR);
  const admin11 = tokenDe(11, ROLES.ADMIN);
  const zonas = async () => {
    await como(ADMIN).post(circulo({ nombre: 'Norte' }));
    await como(ADMIN).post(circulo({ nombre: 'Sur' }));
  };
  const zonasDe = async (id: number) => ((await como(ADMIN).get('/supervisores')).body.data as { id: number; zonas: { id: number; activa: boolean }[]; sinZona: boolean }[]).find((s) => s.id === id)!;

  it('asigna una o varias zonas a un supervisor y las devuelve', async () => {
    await zonas();
    const r = await como(ADMIN).put('/supervisores/5', { zonaIds: [1, 2] });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: 5, sinZona: false });
    expect(r.body.data.zonas.map((z: { nombre: string }) => z.nombre)).toEqual(['Norte', 'Sur']);
    expect(audit.acciones()).toContain('zonas.asignar');
  });

  it('pide al menos una zona y solo zonas activas que existan', async () => {
    await zonas();
    expect((await como(ADMIN).put('/supervisores/5', { zonaIds: [] })).status).toBe(400);
    expect((await como(ADMIN).put('/supervisores/5', { zonaIds: [99] })).status).toBe(400);
    await como(ADMIN).patch('/2/baja');
    const deBaja = await como(ADMIN).put('/supervisores/5', { zonaIds: [2] });
    expect(deBaja.status).toBe(400);
    expect(deBaja.body.error.details[0].path).toBe('zonaIds');
  });

  it('cambiar las zonas quita las que ya no se marcan y deja las demás', async () => {
    await zonas();
    await como(ADMIN).put('/supervisores/5', { zonaIds: [1, 2] });
    await como(ADMIN).put('/supervisores/5', { zonaIds: [2] });
    expect((await zonasDe(5)).zonas.map((z) => z.id)).toEqual([2]);
  });

  it('se asigna a cualquier supervisor activo, de cualquier administrador (A-150)', async () => {
    await zonas();
    expect((await como(ADMIN).put('/supervisores/7', { zonaIds: [1] })).status).toBe(200);
    expect((await como(admin11).put('/supervisores/7', { zonaIds: [1] })).status).toBe(200);
    expect((await como(ADMIN).put('/supervisores/99', { zonaIds: [1] })).status).toBe(404);
    for (const token of [ADMIN, admin11, SUPER]) {
      expect(((await como(token).get('/supervisores')).body.data as { id: number }[]).map((s) => s.id)).toEqual([5, 6, 7]);
    }
  });

  it('dar de baja una zona no borra la asignación: el supervisor queda sin zona activa y al reactivar la recupera', async () => {
    await zonas();
    await como(ADMIN).put('/supervisores/5', { zonaIds: [1] });
    await como(ADMIN).patch('/1/baja');
    expect(await zonasDe(5)).toMatchObject({ sinZona: true, zonas: [{ id: 1, activa: false }] });
    const v = (await como(ADMIN).get()).body.data;
    expect(v.supervisoresSinZona.map((s: { id: number }) => s.id)).toEqual([5, 6, 7]);
    await como(ADMIN).patch('/1/reactivar');
    expect(await zonasDe(5)).toMatchObject({ sinZona: false, zonas: [{ id: 1, activa: true }] });
  });

  it('cambiar las zonas conserva las asignaciones a zonas que están de baja', async () => {
    await zonas();
    await como(ADMIN).put('/supervisores/5', { zonaIds: [1, 2] });
    await como(ADMIN).patch('/1/baja');
    await como(ADMIN).put('/supervisores/5', { zonaIds: [2] });
    expect((await zonasDe(5)).zonas).toEqual([expect.objectContaining({ id: 1, activa: false }), expect.objectContaining({ id: 2, activa: true })]);
  });

  it('la vista de zonas cuenta supervisores por zona y avisa quiénes están sin zona', async () => {
    await zonas();
    await como(ADMIN).put('/supervisores/5', { zonaIds: [1, 2] });
    await como(ADMIN).put('/supervisores/6', { zonaIds: [2] });
    const v = (await como(ADMIN).get()).body.data;
    expect(v.zonas.map((z: { nombre: string; supervisores: number }) => [z.nombre, z.supervisores])).toEqual([['Norte', 1], ['Sur', 2]]);
    // El supervisor 7 es de otro administrador, pero ahora también cuenta (A-150).
    expect(v.supervisoresSinZona.map((s: { id: number }) => s.id)).toEqual([7]);
  });

  it('desde la zona: lista asignados y disponibles, agrega y quita, y quita sin bloquear aunque sea su única zona', async () => {
    await zonas();
    await como(ADMIN).put('/supervisores/5', { zonaIds: [1, 2] });
    await como(ADMIN).put('/supervisores/6', { zonaIds: [1] });
    let r = (await como(ADMIN).get('/1/supervisores')).body.data;
    expect(r.asignados.map((s: { id: number; otrasZonas: number }) => [s.id, s.otrasZonas])).toEqual([[5, 1], [6, 0]]);
    expect(r.disponibles.map((s: { id: number }) => s.id)).toEqual([7]);
    expect((await como(ADMIN).delete('/1/supervisores/6')).status).toBe(204);
    expect((await zonasDe(6)).sinZona).toBe(true);
    r = (await como(ADMIN).get('/1/supervisores')).body.data;
    expect(r.disponibles.map((s: { id: number }) => s.id).sort()).toEqual([6, 7]);
    expect((await como(ADMIN).postEn('/1/supervisores', { usuarioId: 6 })).status).toBe(204);
    expect((await zonasDe(6)).sinZona).toBe(false);
    expect(audit.acciones()).toEqual(expect.arrayContaining(['zonas.quitar_supervisor', 'zonas.agregar_supervisor']));
  });

  it('no se agregan supervisores a una zona de baja; los de otro administrador sí (A-150)', async () => {
    await zonas();
    expect((await como(ADMIN).postEn('/1/supervisores', { usuarioId: 7 })).status).toBe(204);
    await como(ADMIN).patch('/1/baja');
    expect((await como(ADMIN).postEn('/1/supervisores', { usuarioId: 5 })).status).toBe(409);
  });

  it('el catálogo trae solo las zonas activas y se puede pedir desde Usuarios; la lista de zonas, no', async () => {
    await zonas();
    await como(ADMIN).patch('/1/baja');
    const cat = await como(ADMIN).get('/catalogo');
    expect(cat.body.data.map((z: { nombre: string }) => z.nombre)).toEqual(['Sur']);
    // Con permisos de usuarios pero sin el de zonas: puede ver el catálogo y fijar zonas, no gestionar zonas.
    const soloUsuarios = signAccessToken({ id: 40, email: 'u@x.mx', rol: ROLES.ADMIN, permisos: [PERMISOS.USUARIOS_CREAR, PERMISOS.USUARIOS_EDITAR, PERMISOS.USUARIOS_VER] });
    expect((await como(soloUsuarios).get('/catalogo')).status).toBe(200);
    expect((await como(soloUsuarios).get('/supervisores')).status).toBe(200);
    expect((await como(soloUsuarios).get()).status).toBe(403);
    expect((await como(soloUsuarios).post(circulo({ nombre: 'X' }))).status).toBe(403);
  });

  it('un supervisor no puede asignarse zonas ni gestionarlas; solo consulta, como en Usuarios, a los de su administrador', async () => {
    await zonas();
    expect((await como(sup(5)).put('/supervisores/5', { zonaIds: [1] })).status).toBe(403);
    expect((await como(sup(5)).get('/catalogo')).status).toBe(403);
    expect((await como(sup(5)).get('/1/supervisores')).status).toBe(403);
    expect((await como(sup(5)).delete('/1/supervisores/5')).status).toBe(403);
    expect((await como(sup(5)).get()).status).toBe(403);
  });
});

describe('zonas: permisos (A-117)', () => {
  it('solo quien tiene zonas.gestionar entra: el administrador sí, supervisor, guardia, C2 y cliente no', async () => {
    expect((await como(ADMIN).get()).status).toBe(200);
    for (const rol of [ROLES.SUPERVISOR, ROLES.GUARDIA, ROLES.C2, ROLES.CLIENTE] as Rol[]) {
      expect((await como(tokenDe(20, rol)).get()).status, rol).toBe(403);
      expect((await como(tokenDe(20, rol)).post(circulo())).status, rol).toBe(403);
    }
    expect((await request(app).get('/api/zonas')).status).toBe(401);
  });
});

describe('zonas: dentro o fuera (A-117)', () => {
  const zonaCirculo = { forma: 'circulo' as const, lat: 19.4326, lng: -99.1332, radioM: 1000, puntos: null };
  const zonaDibujada = { forma: 'poligono' as const, lat: 19.5, lng: -98.5, radioM: null, puntos: cuadro };

  it('en un círculo cuenta la distancia al centro', () => {
    expect(puntoEnZona(zonaCirculo, { lat: 19.4326, lng: -99.1332 })).toBe(true);
    expect(puntoEnZona(zonaCirculo, { lat: 19.4376, lng: -99.1332 })).toBe(true);
    expect(puntoEnZona(zonaCirculo, { lat: 19.5, lng: -99.1332 })).toBe(false);
  });

  it('en una zona dibujada cuenta estar dentro de las esquinas', () => {
    expect(puntoEnZona(zonaDibujada, { lat: 19.5, lng: -98.5 })).toBe(true);
    expect(puntoEnZona(zonaDibujada, { lat: 21, lng: -98.5 })).toBe(false);
    expect(puntoEnZona(zonaDibujada, { lat: 19.5, lng: -97 })).toBe(false);
  });

  it('una zona dibujada con menos de 3 puntos no contiene nada', () => {
    expect(puntoEnZona({ ...zonaDibujada, puntos: cuadro.slice(0, 2) }, { lat: 19.5, lng: -98.5 })).toBe(false);
  });

  it('el centro de unas esquinas y el texto del radio', () => {
    expect(centroDePuntos(cuadro)).toEqual({ lat: 19.5, lng: -98.5 });
    expect(textoRadio(150)).toBe('150 m');
    expect(textoRadio(5000)).toBe('5 km');
    expect(textoRadio(2500)).toBe('2.5 km');
  });

  it('paraGuardar deja el centro del círculo tal cual', () => {
    expect(paraGuardar({ nombre: 'A', esBase: false, forma: 'circulo', lat: 1, lng: 2, radioM: 300, notas: null })).toMatchObject({ lat: 1, lng: 2, radioM: 300, puntos: null });
  });
});
