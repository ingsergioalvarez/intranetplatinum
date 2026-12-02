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

/** Una llegada a un sitio de la ruta, o una visita extra (A-132). */
export interface LlegadaFila {
  id: number;
  idCliente: string;
  usuarioId: number;
  sitioId: number;
  fecha: string;
  tipo: 'ruta' | 'extra';
  registradaEn: Date;
  distanciaM: number | null;
  fotoClave: string | null;
  fotoHash: string | null;
  fotoOrigen: string | null;
  motivo: string | null;
  motivoTexto: string | null;
  nota: string | null;
  lat: number | null;
  lng: number | null;
  precisionM: number | null;
  verificacion: 'verificada' | 'sin_verificar';
  motivoSinVerificar: string | null;
  ubicacionOrigen: string | null;
  ubicacionEn: Date | null;
  sinConexionDesde: Date | null;
  revision: string | null;
  revisadaPorId: number | null;
  revisadaEn: Date | null;
  revisionMotivo: string | null;
  revisionTexto: string | null;
}

export interface NuevaLlegada {
  idCliente: string;
  usuarioId: number;
  sitioId: number;
  fecha: string;
  tipo: 'ruta' | 'extra';
  lat?: number;
  lng?: number;
  precisionM?: number;
  distanciaM: number | null;
  verificacion: 'verificada' | 'sin_verificar';
  motivoSinVerificar?: string;
  ubicacionOrigen?: string;
  ubicacionEn?: Date;
  sinConexionDesde?: Date;
  /** 'pendiente' si quedó sin verificar; null si estaba verificada. */
  revision: 'pendiente' | null;
  fotoClave: string | null;
  fotoHash?: string;
  fotoOrigen?: string;
  motivo?: string;
  motivoTexto?: string;
  nota?: string;
  registradaEn: Date;
  ip?: string;
  userAgent?: string;
}

/** Acceso a la planeación de rutas (A-131) y a las llegadas (A-132). */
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
  /** Llegadas y visitas extra de un día, de una persona o de todas. */
  abstract llegadas(fecha: string, usuarioId?: number): Promise<LlegadaFila[]>;
  abstract llegadaPorIdCliente(idCliente: string): Promise<LlegadaFila | null>;
  abstract crearLlegada(data: NuevaLlegada): Promise<LlegadaFila>;
  /** Nombres de personas (para decir a quién cubre alguien, o quién hizo una visita extra). */
  abstract nombres(ids: number[]): Promise<Map<number, string>>;
  abstract llegadaPorId(id: number): Promise<LlegadaFila | null>;
  /** Todas las llegadas desde un día (de todas las personas), para buscar advertencias (A-161). */
  abstract llegadasDesde(desde: string): Promise<LlegadaFila[]>;
  /** Las llegadas sin verificar que esperan la decisión del jefe, de cualquier día. */
  abstract llegadasPorRevisar(): Promise<LlegadaFila[]>;
  /** El jefe acepta o rechaza una llegada sin verificar. */
  abstract revisarLlegada(id: number, datos: { revision: 'aceptada' | 'rechazada'; porId: number | null; en: Date; motivo?: string; texto?: string }): Promise<void>;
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

const aSitio = (s: { id: number; nombre: string; lat: unknown; lng: unknown; radioM: number; cliente: { nombreComercial: string } }): SitioRuta => ({
  id: s.id,
  nombre: s.nombre,
  cliente: s.cliente.nombreComercial,
  lat: s.lat === null || s.lat === undefined ? null : Number(s.lat),
  lng: s.lng === null || s.lng === undefined ? null : Number(s.lng),
  radioM: s.radioM,
});

const SELECCION_SITIO = { id: true, nombre: true, lat: true, lng: true, radioM: true, cliente: { select: { nombreComercial: true } } } as const;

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

  private static aLlegada(r: {
    id: number;
    idCliente: string;
    usuarioId: number;
    sitioId: number;
    fecha: Date;
    tipo: string;
    registradaEn: Date;
    distanciaM: number | null;
    fotoClave: string | null;
    fotoHash: string | null;
    fotoOrigen: string | null;
    motivo: string | null;
    motivoTexto: string | null;
    nota: string | null;
    lat: unknown;
    lng: unknown;
    precisionM: number | null;
    verificacion: string;
    motivoSinVerificar: string | null;
    ubicacionOrigen: string | null;
    ubicacionEn: Date | null;
    sinConexionDesde: Date | null;
    revision: string | null;
    revisadaPorId: number | null;
    revisadaEn: Date | null;
    revisionMotivo: string | null;
    revisionTexto: string | null;
  }): LlegadaFila {
    return {
      id: r.id,
      idCliente: r.idCliente,
      usuarioId: r.usuarioId,
      sitioId: r.sitioId,
      fecha: dateAFecha(r.fecha),
      tipo: r.tipo === 'extra' ? 'extra' : 'ruta',
      registradaEn: r.registradaEn,
      distanciaM: r.distanciaM,
      fotoClave: r.fotoClave,
      fotoHash: r.fotoHash,
      fotoOrigen: r.fotoOrigen,
      motivo: r.motivo,
      motivoTexto: r.motivoTexto,
      nota: r.nota,
      lat: r.lat === null || r.lat === undefined ? null : Number(r.lat),
      lng: r.lng === null || r.lng === undefined ? null : Number(r.lng),
      precisionM: r.precisionM,
      verificacion: r.verificacion === 'sin_verificar' ? 'sin_verificar' : 'verificada',
      motivoSinVerificar: r.motivoSinVerificar,
      ubicacionOrigen: r.ubicacionOrigen,
      ubicacionEn: r.ubicacionEn,
      sinConexionDesde: r.sinConexionDesde,
      revision: r.revision,
      revisadaPorId: r.revisadaPorId,
      revisadaEn: r.revisadaEn,
      revisionMotivo: r.revisionMotivo,
      revisionTexto: r.revisionTexto,
    };
  }

  async llegadas(fecha: string, usuarioId?: number) {
    const filas = await getPrisma().rutaLlegada.findMany({
      where: { fecha: fechaADate(fecha), ...(usuarioId ? { usuarioId } : {}) },
      orderBy: [{ registradaEn: 'asc' }, { id: 'asc' }],
    });
    return filas.map(PrismaRutasRepository.aLlegada);
  }

  async llegadaPorIdCliente(idCliente: string) {
    const r = await getPrisma().rutaLlegada.findUnique({ where: { idCliente } });
    return r ? PrismaRutasRepository.aLlegada(r) : null;
  }

  async crearLlegada(d: NuevaLlegada) {
    const r = await getPrisma().rutaLlegada.create({
      data: {
        idCliente: d.idCliente,
        usuarioId: d.usuarioId,
        sitioId: d.sitioId,
        fecha: fechaADate(d.fecha),
        tipo: d.tipo,
        lat: d.lat ?? null,
        lng: d.lng ?? null,
        precisionM: d.precisionM === undefined ? null : Math.round(d.precisionM),
        distanciaM: d.distanciaM,
        verificacion: d.verificacion,
        motivoSinVerificar: d.motivoSinVerificar ?? null,
        ubicacionOrigen: d.ubicacionOrigen ?? null,
        ubicacionEn: d.ubicacionEn ?? null,
        sinConexionDesde: d.sinConexionDesde ?? null,
        revision: d.revision,
        fotoClave: d.fotoClave,
        fotoHash: d.fotoHash ?? null,
        fotoOrigen: d.fotoOrigen ?? null,
        motivo: d.motivo ?? null,
        motivoTexto: d.motivoTexto ?? null,
        nota: d.nota ?? null,
        registradaEn: d.registradaEn,
        ip: d.ip ?? null,
        userAgent: d.userAgent?.slice(0, 255) ?? null,
      },
    });
    return PrismaRutasRepository.aLlegada(r);
  }

  async llegadaPorId(id: number) {
    const r = await getPrisma().rutaLlegada.findUnique({ where: { id } });
    return r ? PrismaRutasRepository.aLlegada(r) : null;
  }

  async llegadasDesde(desde: string) {
    const filas = await getPrisma().rutaLlegada.findMany({ where: { fecha: { gte: fechaADate(desde) } }, orderBy: [{ registradaEn: 'asc' }, { id: 'asc' }] });
    return filas.map(PrismaRutasRepository.aLlegada);
  }

  async llegadasPorRevisar() {
    const filas = await getPrisma().rutaLlegada.findMany({ where: { revision: 'pendiente' }, orderBy: [{ registradaEn: 'asc' }, { id: 'asc' }] });
    return filas.map(PrismaRutasRepository.aLlegada);
  }

  async revisarLlegada(id: number, datos: { revision: 'aceptada' | 'rechazada'; porId: number | null; en: Date; motivo?: string; texto?: string }) {
    await getPrisma().rutaLlegada.update({
      where: { id },
      data: { revision: datos.revision, revisadaPorId: datos.porId, revisadaEn: datos.en, revisionMotivo: datos.motivo ?? null, revisionTexto: datos.texto ?? null },
    });
  }

  async nombres(ids: number[]) {
    if (ids.length === 0) return new Map<number, string>();
    const filas = await getPrisma().usuario.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, nombre: true } });
    return new Map(filas.map((u) => [u.id, u.nombre]));
  }
}
