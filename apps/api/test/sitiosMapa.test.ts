import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS_POR_ROL, ROLES, type Rol, type SitioMapa } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createSitiosModule } from '../src/modules/sitios';
import { MapaSitiosRepository } from '../src/modules/sitios/mapa';

/** Los sitios en los mapas (A-217): todos para RH y administrador, solo los suyos para el supervisor, nada para el guardia. */
const sitio = (id: number, supervisorId: number): SitioMapa & { supervisorId: number } => ({ id, nombre: `Sitio ${id}`, cliente: 'Cliente', lat: 19.4, lng: -99.1, radioM: 100, supervisorId });

class Memoria extends MapaSitiosRepository {
  filas = [sitio(1, 5), sitio(2, 5), sitio(3, 6)];
  async sitios(supervisorId: number | null) {
    return this.filas.filter((s) => supervisorId === null || s.supervisorId === supervisorId).map(({ supervisorId: _s, ...resto }) => resto);
  }
}

const app = createApp([createSitiosModule({ mapaRepo: new Memoria() })]);
const token = (id: number, rol: Rol) => `Bearer ${signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol] })}`;
const mapa = (id: number, rol: Rol) => request(app).get('/api/sitios/mapa').set('Authorization', token(id, rol));

describe('sitios para los mapas (A-217)', () => {
  it('administrador y RH ven todos', async () => {
    for (const rol of [ROLES.ADMIN, ROLES.RH]) {
      const r = await mapa(1, rol);
      expect(r.status, rol).toBe(200);
      expect(r.body.data.map((s: SitioMapa) => s.id), rol).toEqual([1, 2, 3]);
    }
  });

  it('el supervisor ve solo los suyos', async () => {
    expect((await mapa(5, ROLES.SUPERVISOR)).body.data.map((s: SitioMapa) => s.id)).toEqual([1, 2]);
    expect((await mapa(6, ROLES.SUPERVISOR)).body.data.map((s: SitioMapa) => s.id)).toEqual([3]);
    expect((await mapa(7, ROLES.SUPERVISOR)).body.data).toEqual([]);
  });

  it('el guardia, el cliente y el C2 no entran; sin sesión, 401', async () => {
    for (const rol of [ROLES.GUARDIA, ROLES.CLIENTE, ROLES.C2]) expect((await mapa(9, rol)).status, rol).toBe(403);
    expect((await request(app).get('/api/sitios/mapa')).status).toBe(401);
  });

  it('trae lo que el mapa necesita', async () => {
    expect((await mapa(1, ROLES.ADMIN)).body.data[0]).toEqual({ id: 1, nombre: 'Sitio 1', cliente: 'Cliente', lat: 19.4, lng: -99.1, radioM: 100 });
  });
});
