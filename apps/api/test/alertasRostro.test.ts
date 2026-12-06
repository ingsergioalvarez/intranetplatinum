import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS_POR_ROL, ROLES, type Rol } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createAlertasRostroModule } from '../src/modules/alertas-rostro';
import {
  AlertasRostroRepository,
  type ChecadaConAlerta,
  type PersonaBasica,
  type PuntajePantalla,
  type RevisionDeAlertas,
} from '../src/modules/alertas-rostro/alertas-rostro.repository';
import { MemoryAuditLogger } from './helpers/memoryAudit';

const AHORA = new Date('2026-12-05T18:00:00.000Z');
const hace = (horas: number) => new Date(AHORA.getTime() - horas * 3_600_000);

const PERSONAS: Record<number, PersonaBasica> = {
  10: { id: 10, nombre: 'Luis Adrián', rol: 'admin', activo: true, fotoClave: 'rostros/10.jpg' },
  11: { id: 11, nombre: 'Carlos Ruiz', rol: 'guardia', activo: true, fotoClave: null },
  12: { id: 12, nombre: 'Rosa Gil', rol: 'supervisor', activo: true, fotoClave: null },
  13: { id: 13, nombre: 'Baja Antigua', rol: 'guardia', activo: false, fotoClave: null },
};

class Memoria extends AlertasRostroRepository {
  filas: ChecadaConAlerta[] = [];
  puntajeFilas: PuntajePantalla[] = [];
  constructor(private readonly audit: MemoryAuditLogger) {
    super();
  }
  async checadasConAlerta(desde: Date, usuarioId?: number) {
    return this.filas
      .filter((f) => f.registradaEn >= desde && (!usuarioId || f.usuarioId === usuarioId))
      .sort((a, b) => b.registradaEn.getTime() - a.registradaEn.getTime());
  }
  async personas(ids: number[]) {
    return new Map(ids.flatMap((id) => (PERSONAS[id] ? [[id, PERSONAS[id]] as const] : [])));
  }
  async ultimasRevisiones(ids: number[]) {
    const mapa = new Map<number, RevisionDeAlertas>();
    for (const e of this.audit.eventos) {
      if (e.accion !== 'asistencia.alertas_revisadas' || !ids.includes(Number(e.entidadId))) continue;
      mapa.set(Number(e.entidadId), { fecha: new Date(String(e.datos?.hasta)), porNombre: 'Ana (RH)' });
    }
    return mapa;
  }
  async puntajes() {
    return this.puntajeFilas;
  }
}

let app: ReturnType<typeof createApp>;
let repo: Memoria;
let audit: MemoryAuditLogger;
let reloj: Date;

const fila = (id: string, usuarioId: number, horas: number, alertas: ChecadaConAlerta['alertas'], extra: Partial<ChecadaConAlerta> = {}): ChecadaConAlerta => ({
  id,
  origen: 'sitio',
  usuarioId,
  tipo: 'entrada',
  registradaEn: hace(horas),
  alertas,
  fotoClave: `asistencia/${id}.jpg`,
  lugar: 'Plaza Norte',
  ...extra,
});

const token = (id: number, rol: Rol) => signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: [...PERMISOS_POR_ROL[rol]] });
const RH = () => token(1, ROLES.RH);
const get = (ruta: string, t = RH()) => request(app).get(`/api/alertas-rostro${ruta}`).set('Authorization', `Bearer ${t}`);
const revisar = (id: number, t = RH()) => request(app).post(`/api/alertas-rostro/${id}/revisar`).set('Authorization', `Bearer ${t}`);

beforeEach(() => {
  audit = new MemoryAuditLogger();
  repo = new Memoria(audit);
  reloj = new Date(AHORA);
  repo.filas = [
    fila('s-1', 10, 1, ['posible_pantalla']),
    fila('s-2', 10, 5, ['rostro_no_coincide']),
    fila('z-3', 10, 30, ['rostro_no_coincide', 'posible_pantalla'], { origen: 'zona', lugar: 'Zona Centro', tipo: 'salida' }),
    fila('s-4', 11, 26, ['rostro_no_coincide']),
    fila('s-5', 12, 100, ['rostro_no_coincide']),
    fila('s-6', 13, 2, ['posible_pantalla']),
    fila('s-7', 11, 24 * 40, ['rostro_no_coincide']), // más de 30 días: no cuenta
  ];
  app = createApp([createAlertasRostroModule({ repo, audit, ahora: () => reloj })]);
});

describe('alertas de rostro para RH (A-195)', () => {
  it('lista a las personas con alertas sin revisar: cuántas, de qué tipo y la más reciente primero', async () => {
    const r = await get('');
    expect(r.status).toBe(200);
    const { items, personas, dias } = r.body.data;
    expect(dias).toBe(30);
    // La persona dada de baja y la alerta de hace 40 días no cuentan.
    expect(personas).toBe(3);
    expect(items.map((i: { usuario: { nombre: string } }) => i.usuario.nombre)).toEqual(['Luis Adrián', 'Carlos Ruiz', 'Rosa Gil']);
    expect(items[0]).toMatchObject({
      usuario: { id: 10, rol: 'admin' },
      total: 4,
      porTipo: { rostro_no_coincide: 2, posible_pantalla: 2 },
      ultima: hace(1).toISOString(),
    });
    expect(items[0].usuario.foto).toMatch(/^\/api\/archivos\//);
    expect(items[1]).toMatchObject({ total: 1, porTipo: { rostro_no_coincide: 1, posible_pantalla: 0 } });
  });

  it('filtra por tipo de alerta, por rol y por nombre', async () => {
    const pantalla = await get('?tipo=posible_pantalla');
    expect(pantalla.body.data.items.map((i: { usuario: { id: number } }) => i.usuario.id)).toEqual([10]);
    expect(pantalla.body.data.personas).toBe(3); // el total no cambia con el filtro
    const rol = await get('?rol=guardia');
    expect(rol.body.data.items.map((i: { usuario: { id: number } }) => i.usuario.id)).toEqual([11]);
    const nombre = await get('?q=rosa');
    expect(nombre.body.data.items.map((i: { usuario: { id: number } }) => i.usuario.id)).toEqual([12]);
    expect((await get('?tipo=otra')).status).toBe(400);
  });

  it('el detalle trae sus checadas con foto, lugar y alertas, y el puntaje del detector si se guardó', async () => {
    repo.puntajeFilas = [{ usuarioId: 10, fecha: new Date(hace(1).getTime() + 5_000), vida: 0.123456 }];
    const r = await get('/10');
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(d.usuario).toMatchObject({ id: 10, nombre: 'Luis Adrián' });
    expect(d.revisadaEn).toBeNull();
    expect(d.checadas.map((c: { id: string }) => c.id)).toEqual(['s-1', 's-2', 'z-3']);
    expect(d.checadas[0]).toMatchObject({ origen: 'sitio', tipo: 'entrada', lugar: 'Plaza Norte', alertas: ['posible_pantalla'], puntaje: 0.123 });
    expect(d.checadas[0].foto).toMatch(/^\/api\/archivos\//);
    expect(d.checadas[1].puntaje).toBeNull();
    expect(d.checadas[2]).toMatchObject({ origen: 'zona', tipo: 'salida', lugar: 'Zona Centro', alertas: ['rostro_no_coincide', 'posible_pantalla'] });
    expect((await get('/999')).status).toBe(404);
  });

  it('«Marcar revisadas» deja quién y cuándo y la persona sale de la lista; una alerta nueva la vuelve a traer', async () => {
    const r = await revisar(10);
    expect(r.status).toBe(204);
    expect(audit.eventos.find((e) => e.accion === 'asistencia.alertas_revisadas')).toMatchObject({ usuarioId: 1, entidad: 'usuarios', entidadId: 10 });

    const lista = await get('');
    expect(lista.body.data.items.map((i: { usuario: { id: number } }) => i.usuario.id)).toEqual([11, 12]);
    expect(lista.body.data.personas).toBe(2);
    const detalle = await get('/10');
    expect(detalle.body.data.checadas).toEqual([]);
    expect(detalle.body.data).toMatchObject({ revisadaEn: AHORA.toISOString(), revisadaPor: 'Ana (RH)' });

    // Una checada nueva con alerta (después de la revisión) la trae de vuelta, solo con lo nuevo.
    reloj = new Date(AHORA.getTime() + 3_600_000);
    repo.filas.push(fila('s-8', 10, -0.5, ['rostro_no_coincide']));
    const otra = await get('');
    expect(otra.body.data.items[0]).toMatchObject({ usuario: { id: 10 }, total: 1 });
    expect((await get('/10')).body.data.checadas.map((c: { id: string }) => c.id)).toEqual(['s-8']);
  });

  it('marcar revisadas a una persona que no existe da 404', async () => {
    expect((await revisar(999)).status).toBe(404);
  });

  it('solo RH y administradores; el supervisor, el guardia y quien no entró, no', async () => {
    expect((await get('', token(2, ROLES.ADMIN))).status).toBe(200);
    expect((await get('', token(1, ROLES.RH))).status).toBe(200);
    for (const rol of [ROLES.SUPERVISOR, ROLES.GUARDIA, ROLES.C2, ROLES.CLIENTE] as const) {
      expect((await get('', token(3, rol))).status, rol).toBe(403);
      expect((await get('/10', token(3, rol))).status, rol).toBe(403);
      expect((await revisar(10, token(3, rol))).status, rol).toBe(403);
    }
    expect((await request(app).get('/api/alertas-rostro')).status).toBe(401);
  });
});
