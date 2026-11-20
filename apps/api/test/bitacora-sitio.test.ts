import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS_POR_ROL, ROLES, type Rol } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createSitiosModule } from '../src/modules/sitios';
import { BitacoraSitioRepository, bitacoraDelSitio, describirEvento, type FilaAuditoria } from '../src/modules/sitios/bitacoraSitio';
import { SitiosRepository } from '../src/modules/sitios/sitios.repository';
import { MemoryAuditLogger } from './helpers/memoryAudit';

class MemoriaBitacora extends BitacoraSitioRepository {
  consultas: number[] = [];
  filas: FilaAuditoria[] = [];
  async existeSitio(sitioId: number) {
    return sitioId === 1;
  }
  async eventos(sitioId: number) {
    this.consultas.push(sitioId);
    return this.filas;
  }
}

const fila = (id: string, accion: string, datos: Record<string, unknown> | null, autor: string | null = 'Ana'): FilaAuditoria => ({
  id,
  fecha: new Date('2026-11-20T15:00:00Z'),
  autor,
  accion,
  datos,
});

describe('bitácora del sitio: redacción de eventos (A-112)', () => {
  it('sitio: alta con sus puestos, edición, baja, reactivación y supervisor', () => {
    expect(describirEvento('clientes.sitio_crear', { puestos: ['Día', 'Noche'] })).toEqual({ tipo: 'sitio', texto: 'Se creó el sitio con los puestos «Día», «Noche»' });
    expect(describirEvento('clientes.sitio_crear', { puestos: ['General'] })?.texto).toBe('Se creó el sitio con el puesto «General»');
    expect(describirEvento('clientes.sitio_crear', {})?.texto).toBe('Se creó el sitio');
    expect(describirEvento('clientes.sitio_editar', { despues: { lat: 19.4, lng: -99.1, radioM: 150 } })?.texto).toBe('Se editó la ubicación, el radio de asistencia');
    expect(describirEvento('clientes.sitio_baja', {})?.texto).toBe('El sitio se dio de baja');
    expect(describirEvento('clientes.sitio_reactivar', {})?.texto).toBe('El sitio se reactivó');
    expect(describirEvento('sitios.supervisor', { supervisor: 'Pedro' })?.texto).toBe('Supervisor del sitio: Pedro');
    expect(describirEvento('sitios.supervisor', { supervisor: null })?.texto).toBe('Se quitó al supervisor del sitio');
  });

  it('puestos: alta con horario, cambios con antes y después, baja', () => {
    expect(describirEvento('puestos.crear', { nombre: 'Día', horas: 12, horaEntrada: '08:00' })).toEqual({ tipo: 'puesto', texto: 'Puesto «Día» creado: de 8:00 a.m. a 8:00 p.m.' });
    expect(describirEvento('puestos.crear', { nombre: 'General', horas: 24, horaEntrada: '00:00' })?.texto).toBe('Puesto «General» creado: las 24 horas');
    expect(describirEvento('puestos.crear', { nombre: 'General', horas: null, horaEntrada: null })?.texto).toBe('Puesto «General» creado');
    const antes = { nombre: 'Noche', horas: 12, horaEntrada: '20:00', presentes: 3, dias: { tipo: 'diario' } };
    expect(describirEvento('puestos.actualizar', { antes, despues: { ...antes, presentes: 2 } })?.texto).toBe('Puesto «Noche»: de 3 guardias a 2 guardias a la vez');
    expect(describirEvento('puestos.actualizar', { antes, despues: { ...antes, horaEntrada: '19:00', dias: { tipo: 'semanal', semana: [1, 2, 3, 4, 5] } } })?.texto).toBe(
      'Puesto «Noche»: horario de 7:00 p.m. a 7:00 a.m. (antes de 8:00 p.m. a 8:00 a.m.); días: lun a vie (antes todos los días)',
    );
    expect(describirEvento('puestos.actualizar', { antes, despues: antes })?.texto).toBe('Puesto «Noche»: sin cambios en lo que necesita');
    expect(describirEvento('puestos.eliminar', { nombre: 'Noche' })?.texto).toBe('Puesto «Noche» eliminado');
  });

  it('guardias: asignar, terminar, cancelar y eliminar', () => {
    expect(describirEvento('sitios.asignar', { destinatario: 'Luis Pérez', turno: '12 h · 8:00 a.m.', desde: '2026-11-21', hasta: null })).toEqual({
      tipo: 'guardia',
      texto: 'Luis Pérez asignado (turno 12 h · 8:00 a.m.) desde el 21 nov',
    });
    expect(describirEvento('sitios.asignar', { destinatario: 'Ana', desde: '2026-11-21', hasta: '2026-11-30' })?.texto).toBe('Ana asignado desde el 21 nov hasta el 30 nov');
    expect(describirEvento('sitios.editar_asignacion', { destinatario: 'Ana', antes: { hasta: null }, despues: { hasta: '2026-11-30' } })?.texto).toBe('Ana dejó el sitio el 30 nov');
    expect(describirEvento('sitios.editar_asignacion', { antes: { hasta: null }, despues: { hasta: '2026-11-30' } })?.texto).toBe('Una asignación terminó el 30 nov');
    expect(describirEvento('sitios.editar_asignacion', { destinatario: 'Ana', antes: { turno: 'a' }, despues: { turno: 'b' } })?.texto).toBe('Se editó la asignación de Ana (horario o fecha final)');
    expect(describirEvento('sitios.cancelar_asignacion', { destinatario: 'Marco', desde: '2026-12-02' })?.texto).toBe('Se canceló la asignación de Marco (empezaba el 2 dic)');
    expect(describirEvento('sitios.eliminar_asignacion', { destinatario: 'Grupo A' })?.texto).toBe('Se eliminó la asignación de Grupo A');
  });

  it('suplencias: crear y cancelar', () => {
    expect(describirEvento('coberturas.crear', { guardia: 'Ana', cubreA: 'Luis', desde: '2026-11-24', hasta: '2026-11-26', horario: '8:00 a.m. · 12 h', motivo: 'Incapacidad' })).toEqual({
      tipo: 'suplencia',
      texto: 'Ana cubre a Luis · 24 nov al 26 nov · 8:00 a.m. · 12 h · «Incapacidad»',
    });
    expect(describirEvento('coberturas.crear', { guardia: 'Ana', desde: '2026-11-24', hasta: '2026-11-24' })?.texto).toBe('Ana cubre · 24 nov');
    expect(describirEvento('coberturas.cancelar', { guardia: 'Ana', desde: '2026-11-24', hasta: '2026-11-24' })?.texto).toBe('Se canceló la suplencia de Ana (24 nov)');
  });

  it('las acciones que no son del sitio no salen', async () => {
    expect(describirEvento('auth.login', {})).toBeNull();
    const repo = new MemoriaBitacora();
    repo.filas = [fila('3', 'sitios.eliminar_asignacion', { destinatario: 'Ana' }), fila('2', 'auth.login', {}, null), fila('1', 'clientes.sitio_baja', null, null)];
    const r = await bitacoraDelSitio(repo, 1);
    expect(r.map((e) => [e.id, e.tipo, e.autor])).toEqual([
      ['3', 'guardia', 'Ana'],
      ['1', 'sitio', null],
    ]);
    expect(r[0].fecha).toBe('2026-11-20T15:00:00.000Z');
  });
});

describe('bitácora del sitio: ruta (A-112)', () => {
  const tokenDe = (id: number, rol: Rol) => signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol], propietarioId: 7 });
  const SUPERVISOR = tokenDe(2, ROLES.SUPERVISOR);
  const GUARDIA = tokenDe(3, ROLES.GUARDIA);
  let app: ReturnType<typeof createApp>;
  let repo: MemoriaBitacora;

  beforeEach(() => {
    repo = new MemoriaBitacora();
    repo.filas = [fila('1', 'clientes.sitio_baja', null)];
    const sitios = Object.create(SitiosRepository.prototype) as SitiosRepository;
    sitios.duenoDeSitio = async (id: number) => (id === 1 ? { propietarioId: 7, supervisorId: 2 } : null);
    app = createApp([createSitiosModule({ repo: sitios, audit: new MemoryAuditLogger(), alcance: async () => null, bitacoraSitio: repo })]);
  });
  const get = (t: string, url: string) => request(app).get(`/api${url}`).set('Authorization', `Bearer ${t}`);

  it('el supervisor del sitio ve su bitácora; el guardia no', async () => {
    const r = await get(SUPERVISOR, '/sitios/1/bitacora');
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual([{ id: '1', fecha: '2026-11-20T15:00:00.000Z', autor: 'Ana', tipo: 'sitio', texto: 'El sitio se dio de baja' }]);
    expect(repo.consultas).toEqual([1]);
    expect((await get(GUARDIA, '/sitios/1/bitacora')).status).toBe(403);
  });

  it('un sitio que no existe da 404 y no consulta nada', async () => {
    expect((await get(SUPERVISOR, '/sitios/99/bitacora')).status).toBe(404);
    expect(repo.consultas).toEqual([]);
  });
});
