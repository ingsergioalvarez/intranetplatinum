import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { PERMISOS_POR_ROL, ROLES, type Rol } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createZonasModule } from '../src/modules/zonas';
import { ExcelSitiosRepository, type SitioParaExcel } from '../src/modules/zonas/zonas.excel';
import { ZonasRepository, type SupervisorBase, type ZonaRow } from '../src/modules/zonas/zonas.repository';
import { MemoryAuditLogger } from './helpers/memoryAudit';

class ZonasMemoria extends ZonasRepository {
  zonas: ZonaRow[] = [
    { id: 1, nombre: 'Zona Norte', esBase: true, forma: 'circulo', lat: 19.4326, lng: -99.1332, radioM: 2000, puntos: null, notas: null, deletedAt: null },
    { id: 2, nombre: 'Zona Sur', esBase: false, forma: 'circulo', lat: 19.3, lng: -99.1, radioM: 2000, puntos: null, notas: null, deletedAt: null },
    { id: 3, nombre: 'Zona vieja', esBase: false, forma: 'circulo', lat: 25, lng: -100, radioM: 2000, puntos: null, notas: null, deletedAt: new Date('2026-01-01') },
  ];
  sups: SupervisorBase[] = [
    { id: 5, nombre: 'Ana Pérez', email: 'a@x.mx', propietarioId: 10 },
    { id: 6, nombre: 'Luis Ríos', email: 'l@x.mx', propietarioId: 11 },
  ];
  asigs = [
    { usuarioId: 5, zonaId: 1 },
    { usuarioId: 6, zonaId: 2 },
  ];
  async listar() {
    return this.zonas;
  }
  async supervisores(cartera: number | undefined) {
    return this.sups.filter((s) => cartera === undefined || s.propietarioId === cartera);
  }
  async asignaciones() {
    return this.asigs;
  }
  async findById() {
    return null;
  }
  async nombreOcupado() {
    return false;
  }
  async crear() {
    return 1;
  }
  async actualizar() {}
  async quitarBase() {}
  async setActiva() {}
  async sitiosConCoordenadas() {
    return [];
  }
  async sitiosSinCoordenadas() {
    return [];
  }
  async supervisor() {
    return null;
  }
  async reemplazar() {}
}

const sitio = (id: number, nombre: string, extra: Partial<SitioParaExcel> = {}): SitioParaExcel => ({
  id,
  nombre,
  cliente: { id: 1, nombre: 'Cliente A', razonSocial: 'Cliente A SA' },
  administrador: 'Admin Uno',
  supervisor: null,
  lat: 19.4326,
  lng: -99.1332,
  baja: null,
  guardias: [],
  ...extra,
});

class SitiosMemoria extends ExcelSitiosRepository {
  filas: (SitioParaExcel & { dueno: number })[] = [];
  async sitios(cartera: number | undefined) {
    return this.filas.filter((f) => cartera === undefined || f.dueno === cartera);
  }
}

const token = (id: number, rol: Rol, esSuperAdmin = false) =>
  signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol], esSuperAdmin, propietarioId: null });
const SUPER = token(1, ROLES.ADMIN, true);
const ADMIN = token(10, ROLES.ADMIN);
const SUP = token(5, ROLES.SUPERVISOR);

let sitios: SitiosMemoria;
let app: ReturnType<typeof createApp>;

async function descargar(t: string, query = '') {
  const res = await request(app)
    .get(`/api/zonas/excel${query}`)
    .set('Authorization', `Bearer ${t}`)
    .buffer(true)
    .parse((r, cb) => {
      const partes: Buffer[] = [];
      r.on('data', (d: Buffer) => partes.push(d));
      r.on('end', () => cb(null, Buffer.concat(partes)));
    });
  if (res.status !== 200) return { res, wb: null };
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(res.body as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return { res, wb };
}

/** Filas de datos de una hoja (a partir de la fila 5), como texto. */
const filas = (wb: ExcelJS.Workbook, hoja: string) => {
  const ws = wb.getWorksheet(hoja)!;
  const out: string[][] = [];
  for (let r = 5; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    if (!row.hasValues) continue;
    out.push(Array.from({ length: ws.columnCount }, (_, c) => {
      const v = row.getCell(c + 1).value;
      return v === null || v === undefined ? '' : typeof v === 'object' && 'text' in v ? String(v.text) : String(v);
    }));
  }
  return out;
};

beforeEach(() => {
  sitios = new SitiosMemoria();
  sitios.filas = [
    { ...sitio(1, 'Planta Norte', { supervisor: 'Luis Ríos', guardias: ['Ana Gómez', 'Beto Ruiz'] }), dueno: 10 },
    { ...sitio(2, 'Bodega Sur', { cliente: { id: 2, nombre: 'Cliente B', razonSocial: 'B SA' }, lat: 19.3, lng: -99.1, administrador: 'Admin Dos' }), dueno: 11 },
    { ...sitio(3, 'Lejos', { lat: 25.9, lng: -100.3 }), dueno: 10 },
    { ...sitio(4, 'Sin mapa', { lat: null, lng: null }), dueno: 10 },
    { ...sitio(5, 'Cerrado', { baja: 'sitio' }), dueno: 10 },
    { ...sitio(6, 'Cliente suspendido', { cliente: { id: 3, nombre: 'Cliente C', razonSocial: 'C SA' }, baja: 'cliente_suspendido' }), dueno: 10 },
  ];
  app = createApp([createZonasModule({ repo: new ZonasMemoria(), excelSitios: sitios, audit: new MemoryAuditLogger(), alcance: async () => null })]);
});

describe('Excel de clientes y sitios por zona (A-121)', () => {
  it('solo lo baja quien administra zonas', async () => {
    expect((await descargar(SUP)).res.status).toBe(403);
    const { res } = await descargar(ADMIN);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="sitios-por-zona-\d{4}-\d{2}-\d{2}\.xlsx"/);
  });

  it('una hoja de sitios activos (una fila por sitio) y otra con los dados de baja', async () => {
    const { wb } = await descargar(SUPER);
    expect(wb!.worksheets.map((w) => w.name)).toEqual(['Sitios por zona', 'Sitios dados de baja']);
    const activos = filas(wb!, 'Sitios por zona');
    // Zona, Cliente, Sitio, Coordenadas, Supervisor del sitio, Supervisores de la zona, Administrador, N.º guardias, Guardias
    expect(activos[0]).toEqual(['Zona Norte', 'Cliente A', 'Planta Norte', '19.432600, -99.133200', 'Luis Ríos', 'Ana Pérez', 'Admin Uno', '2', 'Ana Gómez\nBeto Ruiz']);
    expect(activos[1].slice(0, 3)).toEqual(['Zona Sur', 'Cliente B', 'Bodega Sur']);
    expect(activos[1][5]).toBe('Luis Ríos');
    // Los que no caen en ninguna zona van al final.
    expect(activos[2][0]).toBe('Fuera de las zonas');
    expect(activos[3]).toEqual(expect.arrayContaining(['Sin coordenadas', 'Sin mapa']));
    expect(activos).toHaveLength(4);
    const bajas = filas(wb!, 'Sitios dados de baja');
    expect(bajas.map((f) => [f[1], f[2]])).toEqual([
      ['Cerrado', 'Sitio dado de baja'],
      ['Cliente suspendido', 'Cliente suspendido'],
    ]);
  });

  it('no incluye teléfonos ni correos de los guardias', async () => {
    const { wb } = await descargar(SUPER);
    const texto = JSON.stringify(filas(wb!, 'Sitios por zona'));
    expect(texto).not.toMatch(/@|\d{10}/);
  });

  it('el administrador baja solo su cartera; la jefa, todo', async () => {
    const admin = filas((await descargar(ADMIN)).wb!, 'Sitios por zona');
    expect(admin.map((f) => f[2])).toEqual(['Planta Norte', 'Lejos', 'Sin mapa']);
    // Los supervisores de la zona también salen solo de su cartera.
    expect(admin[0][5]).toBe('Ana Pérez');
    const jefa = filas((await descargar(SUPER)).wb!, 'Sitios por zona');
    expect(jefa).toHaveLength(4);
  });

  it('respeta los filtros de la pestaña Clientes', async () => {
    const nombres = async (q: string) => filas((await descargar(SUPER, q)).wb!, 'Sitios por zona').map((f) => f[2]);
    expect(await nombres('?zonaId=2')).toEqual(['Bodega Sur']);
    expect(await nombres('?clienteId=2')).toEqual(['Bodega Sur']);
    expect(await nombres('?fuera=1')).toEqual(['Lejos']);
    expect(await nombres('?sinCoordenadas=1')).toEqual(['Sin mapa']);
    expect(await nombres('?q=PLANTA')).toEqual(['Planta Norte']);
    expect(await nombres('?q=luis')).toEqual(['Planta Norte']);
    expect(await nombres('?q=nadie')).toEqual([]);
  });

  it('el archivo dice qué filtros se aplicaron', async () => {
    const { wb } = await descargar(SUPER, '?zonaId=2&fuera=0');
    expect(String(wb!.getWorksheet('Sitios por zona')!.getCell(2, 1).value)).toContain('Zona: Zona Sur');
    const sin = await descargar(SUPER);
    expect(String(sin.wb!.getWorksheet('Sitios por zona')!.getCell(2, 1).value)).toContain('Sin filtros');
  });
});
