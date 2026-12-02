import { PERMISOS, permisosEfectivos, type AjusteRuta, type PlanRutaFila, type SitioRuta } from '@platinum/shared';
import { dateAFecha, fechaADate } from '../../core';
import { getPrisma } from '../../core/data/prisma';

export interface PersonaDeRuta {
  id: number;
  nombre: string;
  rol: string;
}

export interface NuevoSitioDePlan {
  supervisorId: number;
  diaSemana: number;
  sitioId: number;
  orden: number;
  nota: string | null;
  creadoPorId: number | null;
}

/** Acceso a la planeación de rutas (A-131). */
export abstract class RutasRepository {
  /** Quienes recorren sitios: tienen el permiso `rutas.hacer` (por su rol o por persona) o ya tienen ruta armada. Solo activos. */
  abstract personas(): Promise<PersonaDeRuta[]>;
  abstract persona(id: number): Promise<PersonaDeRuta | null>;
  abstract sitios(): Promise<SitioRuta[]>;
  abstract sitio(id: number): Promise<SitioRuta | null>;
  /** Semana tipo de una persona, o la de todas si no se indica. */
  abstract plan(supervisorId?: number): Promise<PlanRutaFila[]>;
  abstract planFila(id: number): Promise<PlanRutaFila | null>;
  abstract agregarAlPlan(data: NuevoSitioDePlan): Promise<PlanRutaFila>;
  abstract quitarDelPlan(id: number): Promise<void>;
  abstract notaDelPlan(id: number, nota: string | null): Promise<void>;
  /** Cambia la posición de varios renglones (id → orden). */
  abstract reordenarPlan(ordenes: { id: number; orden: number }[]): Promise<void>;
  /** Ajustes de una persona entre dos fechas, o de todas si no se indica. */
  abstract ajustes(desde: string, hasta: string, supervisorId?: number): Promise<AjusteRuta[]>;
  /** Pone el ajuste de ese día (reemplaza el que hubiera). */
  abstract ponerAjuste(a: AjusteRuta, porId: number | null): Promise<void>;
  /** Quita el ajuste de ese día y deja al sitio como lo dice la semana tipo. */
  abstract borrarAjuste(fecha: string, supervisorId: number, sitioId: number): Promise<void>;
}

type FilaPlan = { id: number; supervisorId: number; diaSemana: number; sitioId: number; orden: number; nota: string | null };

const aPlan = (r: FilaPlan): PlanRutaFila => ({
  id: r.id,
  supervisorId: r.supervisorId,
  diaSemana: r.diaSemana,
  sitioId: r.sitioId,
  orden: r.orden,
  nota: r.nota,
});

const aSitio = (s: { id: number; nombre: string; lat: unknown; lng: unknown; cliente: { nombreComercial: string } }): SitioRuta => ({
  id: s.id,
  nombre: s.nombre,
  cliente: s.cliente.nombreComercial,
  lat: s.lat === null || s.lat === undefined ? null : Number(s.lat),
  lng: s.lng === null || s.lng === undefined ? null : Number(s.lng),
});

const SELECCION_SITIO = { id: true, nombre: true, lat: true, lng: true, cliente: { select: { nombreComercial: true } } } as const;

/**
 * ¿Recorre sitios? Tiene `rutas.hacer` por su rol o porque se le agregó, y no se le quitó. Un super administrador lo tiene por
 * ser super (A-158) mientras no se le haya apagado. Quien ya tiene ruta armada sigue saliendo aunque pierda el permiso, para
 * que su ruta no se pierda de vista.
 */
export function recorreSitios(u: { esSuperAdmin: boolean; delRol: string[]; concedidos: string[]; quitados: string[]; sitiosEnPlan: number }): boolean {
  if (u.sitiosEnPlan > 0) return true;
  if (u.esSuperAdmin) return !u.quitados.includes(PERMISOS.RUTAS_HACER);
  return permisosEfectivos(u.delRol, u.concedidos, u.quitados).includes(PERMISOS.RUTAS_HACER);
}

/** Del usuario solo hace falta saber si tiene `rutas.hacer`: por su rol, agregado o quitado a la persona. */
const SELECCION_PERSONA = {
  id: true,
  nombre: true,
  esSuperAdmin: true,
  rol: { select: { clave: true, permisos: { where: { permiso: { clave: PERMISOS.RUTAS_HACER } }, select: { permiso: { select: { clave: true } } } } } },
  permisosPersonales: { where: { permiso: { clave: PERMISOS.RUTAS_HACER } }, select: { concedido: true, permiso: { select: { clave: true } } } },
  _count: { select: { rutaSitios: true } },
} as const;

export class PrismaRutasRepository extends RutasRepository {
  private static aPersona(u: {
    id: number;
    nombre: string;
    esSuperAdmin: boolean;
    rol: { clave: string; permisos: { permiso: { clave: string } }[] };
    permisosPersonales: { concedido: boolean; permiso: { clave: string } }[];
    _count: { rutaSitios: number };
  }): PersonaDeRuta | null {
    const sale = recorreSitios({
      esSuperAdmin: u.esSuperAdmin,
      delRol: u.rol.permisos.map((p) => p.permiso.clave),
      concedidos: u.permisosPersonales.filter((x) => x.concedido).map((x) => x.permiso.clave),
      quitados: u.permisosPersonales.filter((x) => !x.concedido).map((x) => x.permiso.clave),
      sitiosEnPlan: u._count.rutaSitios,
    });
    if (!sale) return null;
    return { id: u.id, nombre: u.nombre, rol: u.rol.clave };
  }

  async personas() {
    const filas = await getPrisma().usuario.findMany({
      where: {
        deletedAt: null,
        activo: true,
        OR: [
          { esSuperAdmin: true },
          { rol: { permisos: { some: { permiso: { clave: PERMISOS.RUTAS_HACER } } } } },
          { permisosPersonales: { some: { concedido: true, permiso: { clave: PERMISOS.RUTAS_HACER } } } },
          { rutaSitios: { some: {} } },
        ],
      },
      select: SELECCION_PERSONA,
      orderBy: { nombre: 'asc' },
    });
    return filas.flatMap((f) => PrismaRutasRepository.aPersona(f) ?? []);
  }

  async persona(id: number) {
    const f = await getPrisma().usuario.findFirst({ where: { id, deletedAt: null, activo: true }, select: SELECCION_PERSONA });
    return f ? PrismaRutasRepository.aPersona(f) : null;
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

  async plan(supervisorId?: number) {
    const filas = await getPrisma().rutaSitio.findMany({
      where: supervisorId ? { supervisorId } : {},
      orderBy: [{ diaSemana: 'asc' }, { orden: 'asc' }, { id: 'asc' }],
    });
    return filas.map(aPlan);
  }

  async planFila(id: number) {
    const r = await getPrisma().rutaSitio.findUnique({ where: { id } });
    return r ? aPlan(r) : null;
  }

  async agregarAlPlan(data: NuevoSitioDePlan) {
    const r = await getPrisma().rutaSitio.create({ data });
    return aPlan(r);
  }

  async quitarDelPlan(id: number) {
    await getPrisma().rutaSitio.delete({ where: { id } });
  }

  async notaDelPlan(id: number, nota: string | null) {
    await getPrisma().rutaSitio.update({ where: { id }, data: { nota } });
  }

  async reordenarPlan(ordenes: { id: number; orden: number }[]) {
    const db = getPrisma();
    await db.$transaction(ordenes.map((o) => db.rutaSitio.update({ where: { id: o.id }, data: { orden: o.orden } })));
  }

  async ajustes(desde: string, hasta: string, supervisorId?: number) {
    const filas = await getPrisma().rutaAjuste.findMany({
      where: { ...(supervisorId ? { supervisorId } : {}), fecha: { gte: fechaADate(desde), lte: fechaADate(hasta) } },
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
