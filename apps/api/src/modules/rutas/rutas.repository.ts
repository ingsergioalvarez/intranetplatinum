import type { AjusteRuta, FrecuenciaRuta, ReglaRuta, SitioRuta } from '@platinum/shared';
import { dateAFecha, fechaADate } from '../../core';
import { getPrisma } from '../../core/data/prisma';

export interface PersonaDeRuta {
  id: number;
  nombre: string;
  rol: string;
}

export interface NuevaRegla {
  supervisorId: number;
  sitioId: number;
  frecuencia: FrecuenciaRuta;
  diaSemana: number | null;
  diaMes: number | null;
  desde: string;
  creadaPorId: number | null;
}

/** Acceso a la planeación de rutas (A-131). */
export abstract class RutasRepository {
  /** Personas que pueden recorrer sitios: supervisores y administradores activos. */
  abstract personas(): Promise<PersonaDeRuta[]>;
  abstract persona(id: number): Promise<PersonaDeRuta | null>;
  abstract sitios(): Promise<SitioRuta[]>;
  abstract sitio(id: number): Promise<SitioRuta | null>;
  /** Reglas de una persona; con `vigentesEn` (AAAA-MM-DD), solo las que siguen vigentes ese día o después. */
  abstract reglas(supervisorId: number, vigentesEn?: string): Promise<ReglaRuta[]>;
  /** Cuántas reglas vigentes tiene cada persona. */
  abstract conteoVigentes(hoy: string): Promise<Map<number, number>>;
  abstract regla(id: number): Promise<ReglaRuta | null>;
  abstract crearRegla(data: NuevaRegla): Promise<ReglaRuta>;
  abstract terminarRegla(id: number, hasta: string): Promise<void>;
  abstract ajustes(supervisorId: number, desde: string, hasta: string): Promise<AjusteRuta[]>;
  /** Pone el ajuste de ese día (reemplaza el que hubiera). */
  abstract ponerAjuste(a: AjusteRuta, porId: number | null): Promise<void>;
  /** Quita el ajuste de ese día y deja al sitio como lo dice la regla. */
  abstract borrarAjuste(fecha: string, supervisorId: number, sitioId: number): Promise<void>;
}

type FilaRegla = {
  id: number;
  supervisorId: number;
  sitioId: number;
  frecuencia: string;
  diaSemana: number | null;
  diaMes: number | null;
  desde: Date;
  hasta: Date | null;
};

const aRegla = (r: FilaRegla): ReglaRuta => ({
  id: r.id,
  supervisorId: r.supervisorId,
  sitioId: r.sitioId,
  frecuencia: r.frecuencia as FrecuenciaRuta,
  diaSemana: r.diaSemana,
  diaMes: r.diaMes,
  desde: dateAFecha(r.desde),
  hasta: r.hasta ? dateAFecha(r.hasta) : null,
});

const aSitio = (s: { id: number; nombre: string; lat: unknown; lng: unknown; cliente: { nombreComercial: string } }): SitioRuta => ({
  id: s.id,
  nombre: s.nombre,
  cliente: s.cliente.nombreComercial,
  lat: s.lat === null || s.lat === undefined ? null : Number(s.lat),
  lng: s.lng === null || s.lng === undefined ? null : Number(s.lng),
});

const SELECCION_SITIO = { id: true, nombre: true, lat: true, lng: true, cliente: { select: { nombreComercial: true } } } as const;
const ROLES_DE_RUTA = ['supervisor', 'admin'];

export class PrismaRutasRepository extends RutasRepository {
  async personas() {
    const filas = await getPrisma().usuario.findMany({
      where: { deletedAt: null, activo: true, rol: { clave: { in: ROLES_DE_RUTA } } },
      select: { id: true, nombre: true, rol: { select: { clave: true } } },
      orderBy: { nombre: 'asc' },
    });
    return filas.map((f) => ({ id: f.id, nombre: f.nombre, rol: f.rol.clave }));
  }

  async persona(id: number) {
    const f = await getPrisma().usuario.findFirst({
      where: { id, deletedAt: null, activo: true, rol: { clave: { in: ROLES_DE_RUTA } } },
      select: { id: true, nombre: true, rol: { select: { clave: true } } },
    });
    return f ? { id: f.id, nombre: f.nombre, rol: f.rol.clave } : null;
  }

  async sitios() {
    const filas = await getPrisma().sitio.findMany({
      where: { deletedAt: null, cliente: { deletedAt: null } },
      select: SELECCION_SITIO,
      orderBy: [{ cliente: { nombreComercial: 'asc' } }, { nombre: 'asc' }],
    });
    return filas.map(aSitio);
  }

  async sitio(id: number) {
    const s = await getPrisma().sitio.findFirst({ where: { id, deletedAt: null }, select: SELECCION_SITIO });
    return s ? aSitio(s) : null;
  }

  async reglas(supervisorId: number, vigentesEn?: string) {
    const filas = await getPrisma().rutaRegla.findMany({
      where: {
        supervisorId,
        ...(vigentesEn ? { OR: [{ hasta: null }, { hasta: { gte: fechaADate(vigentesEn) } }] } : {}),
      },
      orderBy: { id: 'asc' },
    });
    return filas.map(aRegla);
  }

  async conteoVigentes(hoy: string) {
    const filas = await getPrisma().rutaRegla.groupBy({
      by: ['supervisorId'],
      where: { OR: [{ hasta: null }, { hasta: { gte: fechaADate(hoy) } }] },
      _count: { _all: true },
    });
    return new Map(filas.map((f) => [f.supervisorId, f._count._all]));
  }

  async regla(id: number) {
    const r = await getPrisma().rutaRegla.findUnique({ where: { id } });
    return r ? aRegla(r) : null;
  }

  async crearRegla(data: NuevaRegla) {
    const r = await getPrisma().rutaRegla.create({
      data: {
        supervisorId: data.supervisorId,
        sitioId: data.sitioId,
        frecuencia: data.frecuencia,
        diaSemana: data.diaSemana,
        diaMes: data.diaMes,
        desde: fechaADate(data.desde),
        creadaPorId: data.creadaPorId,
      },
    });
    return aRegla(r);
  }

  async terminarRegla(id: number, hasta: string) {
    await getPrisma().rutaRegla.update({ where: { id }, data: { hasta: fechaADate(hasta) } });
  }

  async ajustes(supervisorId: number, desde: string, hasta: string) {
    const filas = await getPrisma().rutaAjuste.findMany({
      where: { supervisorId, fecha: { gte: fechaADate(desde), lte: fechaADate(hasta) } },
    });
    return filas.map((a) => ({ fecha: dateAFecha(a.fecha), supervisorId: a.supervisorId, sitioId: a.sitioId, tipo: a.tipo as AjusteRuta['tipo'] }));
  }

  async ponerAjuste(a: AjusteRuta, porId: number | null) {
    const fecha = fechaADate(a.fecha);
    await getPrisma().rutaAjuste.upsert({
      where: { fecha_supervisorId_sitioId: { fecha, supervisorId: a.supervisorId, sitioId: a.sitioId } },
      create: { fecha, supervisorId: a.supervisorId, sitioId: a.sitioId, tipo: a.tipo, creadoPorId: porId },
      update: { tipo: a.tipo, creadoPorId: porId },
    });
  }

  async borrarAjuste(fecha: string, supervisorId: number, sitioId: number) {
    await getPrisma().rutaAjuste.deleteMany({ where: { fecha: fechaADate(fecha), supervisorId, sitioId } });
  }
}
