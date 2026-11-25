import ExcelJS from 'exceljs';
import { puntoEnZona, type Zona, type ZonasExcelFiltro } from '@platinum/shared';
import { hoyISO } from '../../core';
import { getPrisma } from '../../core/data/prisma';
import { vigenteEn } from '../clientes/clientes.repository';
import type { SupervisorBase, ZonaRow, ZonasRepository } from './zonas.repository';

/** Un sitio con todo lo que lleva el Excel (A-121). */
export interface SitioParaExcel {
  id: number;
  nombre: string;
  cliente: { id: number; nombre: string; razonSocial: string };
  /** Dueño del cliente. */
  administrador: string | null;
  /** Supervisor del sitio (el que recibe sus avisos). */
  supervisor: string | null;
  lat: number | null;
  lng: number | null;
  /** Por qué va en la hoja de bajas; null = activo. */
  baja: 'sitio' | 'cliente_baja' | 'cliente_suspendido' | null;
  /** Guardias con asignación vigente (directa o por grupo), sin repetir. */
  guardias: string[];
}

/** Lo que el Excel lee de los sitios; el resto (zonas y supervisores de zona) sale del repositorio de zonas. */
export abstract class ExcelSitiosRepository {
  /** Todos los sitios de la cartera (`undefined` = todos), activos o dados de baja. */
  abstract sitios(cartera: number | undefined, hoy: string): Promise<SitioParaExcel[]>;
}

export class PrismaExcelSitiosRepository extends ExcelSitiosRepository {
  async sitios(cartera: number | undefined, hoy: string) {
    const rows = await getPrisma().sitio.findMany({
      where: cartera === undefined ? {} : { cliente: { propietarioId: cartera } },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        nombre: true,
        lat: true,
        lng: true,
        deletedAt: true,
        cliente: { select: { id: true, nombreComercial: true, razonSocial: true, estatus: true, deletedAt: true, propietario: { select: { nombre: true } } } },
        supervisor: { select: { nombre: true } },
        asignaciones: {
          where: vigenteEn(hoy),
          select: {
            usuario: { select: { nombre: true, activo: true, deletedAt: true } },
            grupo: { select: { deletedAt: true, integrantes: { select: { usuario: { select: { nombre: true, activo: true, deletedAt: true } } } } } },
          },
        },
      },
    });
    return rows.map((r) => {
      const nombres = new Set<string>();
      const suma = (u: { nombre: string; activo: boolean; deletedAt: Date | null } | null | undefined) => {
        if (u && u.activo && !u.deletedAt) nombres.add(u.nombre);
      };
      for (const a of r.asignaciones) {
        suma(a.usuario);
        if (a.grupo && !a.grupo.deletedAt) a.grupo.integrantes.forEach((i) => suma(i.usuario));
      }
      const baja = r.deletedAt ? 'sitio' : r.cliente.deletedAt ? 'cliente_baja' : r.cliente.estatus !== 'activo' ? 'cliente_suspendido' : null;
      return {
        id: r.id,
        nombre: r.nombre,
        cliente: { id: r.cliente.id, nombre: r.cliente.nombreComercial, razonSocial: r.cliente.razonSocial },
        administrador: r.cliente.propietario?.nombre ?? null,
        supervisor: r.supervisor?.nombre ?? null,
        lat: r.lat === null ? null : Number(r.lat),
        lng: r.lng === null ? null : Number(r.lng),
        baja: baja as SitioParaExcel['baja'],
        guardias: [...nombres].sort((a, b) => a.localeCompare(b, 'es')),
      };
    });
  }
}

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const porNombre = (a: string, b: string) => a.localeCompare(b, 'es');

const aZonaPlano = (z: ZonaRow, orden: number): Zona => ({
  id: z.id,
  nombre: z.nombre,
  esBase: z.esBase,
  forma: z.forma,
  lat: z.lat,
  lng: z.lng,
  radioM: z.radioM,
  puntos: z.puntos,
  notas: z.notas,
  deletedAt: z.deletedAt ? z.deletedAt.toISOString() : null,
  orden,
  sitios: 0,
  clientes: 0,
  supervisores: 0,
});

/** Un sitio ya cruzado con las zonas donde cae y los supervisores de esas zonas. */
export interface FilaSitioExcel extends SitioParaExcel {
  zonas: string[];
  zonaIds: number[];
  supervisoresZona: string[];
}

export interface DatosExcel {
  activos: FilaSitioExcel[];
  bajas: FilaSitioExcel[];
  /** Nombres de la zona y el cliente elegidos en los filtros, para decirlo en el archivo. */
  nombres: { zona?: string; cliente?: string };
}

/** Cruza los sitios con las zonas, aplica los filtros y separa activos y bajas (misma lógica que la pestaña Clientes). */
export async function datosExcel(
  zonasRepo: ZonasRepository,
  sitiosRepo: ExcelSitiosRepository,
  filtro: ZonasExcelFiltro,
  cartera: number | undefined,
  ahora = new Date(),
): Promise<DatosExcel> {
  const hoy = hoyISO(undefined, ahora);
  const [todasLasZonas, sitios, supervisores, asignaciones] = await Promise.all([
    zonasRepo.listar(),
    sitiosRepo.sitios(cartera, hoy),
    zonasRepo.supervisores(cartera),
    zonasRepo.asignaciones(),
  ]);
  const zonas = todasLasZonas.map((z, orden) => aZonaPlano(z, orden)).filter((z) => !z.deletedAt);
  const porId = new Map<number, SupervisorBase>(supervisores.map((s) => [s.id, s]));
  const q = filtro.q ? sinAcentos(filtro.q) : '';

  const filas = sitios.map<FilaSitioExcel>((s) => {
    const dentro = s.lat !== null && s.lng !== null ? zonas.filter((z) => puntoEnZona(z, { lat: s.lat!, lng: s.lng! })) : [];
    const supers = new Set<string>();
    for (const z of dentro) {
      for (const a of asignaciones) {
        if (a.zonaId !== z.id) continue;
        const sup = porId.get(a.usuarioId);
        if (sup) supers.add(sup.nombre);
      }
    }
    return { ...s, zonas: dentro.map((z) => z.nombre), zonaIds: dentro.map((z) => z.id), supervisoresZona: [...supers].sort(porNombre) };
  });

  const pasa = (s: FilaSitioExcel) =>
    (filtro.clienteId === undefined || s.cliente.id === filtro.clienteId) &&
    (filtro.zonaId === undefined || s.zonaIds.includes(filtro.zonaId)) &&
    (!filtro.fuera || (s.lat !== null && s.zonaIds.length === 0)) &&
    (!filtro.sinCoordenadas || s.lat === null) &&
    (!q || sinAcentos(`${s.cliente.nombre} ${s.cliente.razonSocial} ${s.nombre} ${s.supervisor ?? ''}`).includes(q));

  // Primero por zona (los que no caen en ninguna, al final), luego por cliente y sitio.
  const orden = (a: FilaSitioExcel, b: FilaSitioExcel) => {
    const za = a.zonas[0];
    const zb = b.zonas[0];
    if (za && !zb) return -1;
    if (!za && zb) return 1;
    return porNombre(za ?? '', zb ?? '') || porNombre(a.cliente.nombre, b.cliente.nombre) || porNombre(a.nombre, b.nombre);
  };
  const filtradas = filas.filter(pasa).sort(orden);
  return {
    activos: filtradas.filter((s) => !s.baja),
    bajas: filtradas.filter((s) => s.baja),
    nombres: {
      zona: filtro.zonaId === undefined ? undefined : zonas.find((z) => z.id === filtro.zonaId)?.nombre,
      cliente: filtro.clienteId === undefined ? undefined : sitios.find((s) => s.cliente.id === filtro.clienteId)?.cliente.nombre,
    },
  };
}

const NAVY = 'FF121D38';
const CABECERA = 'FF253B70';
const ZEBRA = 'FFF5F7FB';

const coordenadas = (s: SitioParaExcel) => (s.lat !== null && s.lng !== null ? `${s.lat.toFixed(6)}, ${s.lng.toFixed(6)}` : null);

const SITUACION = {
  sitio: 'Sitio dado de baja',
  cliente_baja: 'Cliente dado de baja',
  cliente_suspendido: 'Cliente suspendido',
} as const;

type Hoja = ExcelJS.Worksheet;

function armarHoja(ws: Hoja, titulo: string, resumen: string, columnas: { h: string; w: number }[], filas: (string | number | { text: string; hyperlink: string } | null)[][]) {
  ws.columns = columnas.map((c) => ({ width: c.w }));
  const ancho = columnas.length;
  ws.mergeCells(1, 1, 1, ancho);
  const t = ws.getCell(1, 1);
  t.value = titulo;
  t.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  t.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
  t.alignment = { vertical: 'middle' };
  ws.getRow(1).height = 24;
  ws.mergeCells(2, 1, 2, ancho);
  ws.getCell(2, 1).value = resumen;
  ws.getCell(2, 1).font = { size: 10, color: { argb: 'FF475569' } };
  const cab = ws.getRow(4);
  columnas.forEach((c, n) => {
    const cell = cab.getCell(n + 1);
    cell.value = c.h;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CABECERA } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
  cab.height = 22;
  filas.forEach((f, n) => {
    const row = ws.getRow(5 + n);
    f.forEach((v, c) => {
      const cell = row.getCell(c + 1);
      cell.value = v;
      cell.alignment = { vertical: 'top', wrapText: true };
      cell.font = { size: 10, ...(typeof v === 'object' && v ? { color: { argb: 'FF1D4ED8' }, underline: true } : {}) };
      if (n % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA } };
    });
  });
  ws.views = [{ state: 'frozen', ySplit: 4 }];
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: ancho } };
}

const enlace = (s: SitioParaExcel) => {
  const c = coordenadas(s);
  return c ? { text: c, hyperlink: `https://www.google.com/maps?q=${s.lat},${s.lng}` } : 'Sin coordenadas';
};

/** Resumen de los filtros que se aplicaron, para que el archivo diga de dónde salió. */
export function textoFiltros(filtro: ZonasExcelFiltro, nombres: { zona?: string; cliente?: string }): string {
  const partes: string[] = [];
  if (nombres.zona) partes.push(`Zona: ${nombres.zona}`);
  if (nombres.cliente) partes.push(`Cliente: ${nombres.cliente}`);
  if (filtro.q) partes.push(`Búsqueda: "${filtro.q}"`);
  if (filtro.fuera) partes.push('Solo fuera de las zonas');
  if (filtro.sinCoordenadas) partes.push('Solo sin coordenadas');
  return partes.length ? `Filtros: ${partes.join(' · ')}` : 'Sin filtros: todos los sitios.';
}

/** El libro de Excel: una hoja con los sitios activos y otra con los dados de baja. */
export async function libroExcel(datos: DatosExcel, filtros: string, generado: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Platinum';
  const resumen = (n: number, de: string) => `${generado} · ${n} ${n === 1 ? 'sitio' : 'sitios'} ${de} · ${filtros}`;

  armarHoja(
    wb.addWorksheet('Sitios por zona'),
    'GRUPO Platinum · Clientes y sitios por zona',
    resumen(datos.activos.length, 'activos'),
    [
      { h: 'Zona', w: 20 },
      { h: 'Cliente', w: 28 },
      { h: 'Sitio', w: 28 },
      { h: 'Coordenadas', w: 24 },
      { h: 'Supervisor del sitio', w: 24 },
      { h: 'Supervisores de la zona', w: 26 },
      { h: 'Administrador', w: 24 },
      { h: 'N.º guardias', w: 10 },
      { h: 'Guardias', w: 30 },
    ],
    datos.activos.map((s) => [
      s.zonas.length ? s.zonas.join(', ') : s.lat === null ? 'Sin coordenadas' : 'Fuera de las zonas',
      s.cliente.nombre,
      s.nombre,
      enlace(s),
      s.supervisor,
      s.supervisoresZona.join(', ') || null,
      s.administrador,
      s.guardias.length,
      s.guardias.join('\n') || null,
    ]),
  );

  armarHoja(
    wb.addWorksheet('Sitios dados de baja'),
    'GRUPO Platinum · Sitios dados de baja',
    resumen(datos.bajas.length, 'dados de baja'),
    [
      { h: 'Cliente', w: 28 },
      { h: 'Sitio', w: 28 },
      { h: 'Situación', w: 22 },
      { h: 'Coordenadas', w: 24 },
      { h: 'Supervisor del sitio', w: 24 },
      { h: 'Administrador', w: 24 },
    ],
    datos.bajas.map((s) => [s.cliente.nombre, s.nombre, SITUACION[s.baja!], enlace(s), s.supervisor, s.administrador]),
  );
  return Buffer.from(await wb.xlsx.writeBuffer());
}
