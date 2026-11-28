import { CONFIG_CHECADAS_BASE, ROLES, type AlertaMarcacion, type ConfigChecadas, type DiaSinTrabajo, type DiasTurno } from '@platinum/shared';
import { dateAFecha, fechaADate } from '../../core';
import { getPrisma } from '../../core/data/prisma';
import type { Prisma } from '../../generated/prisma/client';
import { diasDeDb, diasSelect } from '../turnos/dias';
import type { ChecadaRow } from './checadas.repository';

export interface PersonaChecada {
  id: number;
  nombre: string;
  rol: string;
  propietarioId: number | null;
  noChecaZona: boolean;
  /** Su turno del catálogo (A-144); null = horario base. */
  turno?: TurnoDePersona | null;
  /** Desde cuándo lo lleva (`AAAA-MM-DD`): antes de esa fecha cuenta el horario base. */
  turnoDesde?: string | null;
}

export interface TurnoDePersona {
  id: number;
  nombre: string;
  horaEntrada: string;
  horas: number;
  dias: DiasTurno | null;
}

/** Una checada con quién la hizo (para el tablero). */
export type ChecadaDeDia = ChecadaRow & { usuarioNombre: string; usuarioRol: string };

/** Lo que el tablero de "quién checó dónde" lee y guarda (A-119c). */
const personaSelect = {
  id: true,
  nombre: true,
  propietarioId: true,
  noChecaZona: true,
  turnoDesde: true,
  turno: { select: { id: true, nombre: true, horaEntrada: true, horas: true, ...diasSelect } },
  rol: { select: { clave: true } },
} as const;

type PersonaRow = Prisma.UsuarioGetPayload<{ select: typeof personaSelect }>;

const aPersona = (u: PersonaRow): PersonaChecada => ({
  id: u.id,
  nombre: u.nombre,
  rol: u.rol.clave,
  propietarioId: u.propietarioId,
  noChecaZona: u.noChecaZona,
  turno: u.turno && { id: u.turno.id, nombre: u.turno.nombre, horaEntrada: u.turno.horaEntrada, horas: u.turno.horas, dias: diasDeDb(u.turno) },
  turnoDesde: u.turnoDesde ? dateAFecha(u.turnoDesde) : null,
});

export abstract class TableroRepository {
  /** El horario base; null mientras nadie lo haya editado. */
  abstract config(): Promise<ConfigChecadas | null>;
  abstract guardarConfig(config: ConfigChecadas, actorId: number): Promise<void>;
  abstract diasSinTrabajo(): Promise<DiaSinTrabajo[]>;
  abstract diaSinTrabajoDe(fecha: string): Promise<DiaSinTrabajo | null>;
  abstract agregarDia(fecha: string, nombre: string, actorId: number): Promise<DiaSinTrabajo>;
  abstract quitarDia(id: number): Promise<boolean>;
  /**
   * Supervisores y administradores activos dentro de la cartera (`undefined` = todos). Un admin se ve a sí mismo y a su gente;
   * el super admin, a todos.
   */
  abstract personas(cartera: number | undefined, q?: string): Promise<PersonaChecada[]>;
  abstract persona(id: number): Promise<PersonaChecada | null>;
  abstract fijarNoChecaZona(id: number, valor: boolean): Promise<void>;
  /**
   * Las checadas del día `[inicio, fin)` de la gente de la cartera (supervisores, administradores y guardias), con lo que sigue
   * a cada entrada del día (comida y salida, aunque caigan después).
   */
  abstract checadasDelDia(inicio: Date, fin: Date, cartera: number | undefined): Promise<ChecadaDeDia[]>;
}

const select = {
  id: true,
  idCliente: true,
  usuarioId: true,
  entradaId: true,
  tipo: true,
  registradaEn: true,
  lat: true,
  lng: true,
  precisionM: true,
  zonaId: true,
  zonaNombre: true,
  fueraDeZona: true,
  motivoFuera: true,
  nota: true,
  alertas: true,
  fotoClave: true,
  usuario: { select: { nombre: true, rol: { select: { clave: true } } } },
} as const;

const aDia = (r: { id: number; fecha: Date; nombre: string }): DiaSinTrabajo => ({ id: r.id, fecha: dateAFecha(r.fecha), nombre: r.nombre });

export class PrismaTableroRepository extends TableroRepository {
  async config() {
    const r = await getPrisma().configuracionChecadas.findUnique({ where: { id: 1 } });
    if (!r) return null;
    return {
      horaEntrada: r.horaEntrada,
      horaSalida: r.horaSalida,
      dias: Array.isArray(r.dias) ? (r.dias as number[]) : CONFIG_CHECADAS_BASE.dias,
      toleranciaMin: r.toleranciaMin,
      comidaMin: r.comidaMin,
    };
  }

  async guardarConfig(c: ConfigChecadas, actorId: number) {
    const data = { ...c, dias: c.dias as unknown as Prisma.InputJsonValue, actualizadoPor: actorId };
    await getPrisma().configuracionChecadas.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  }

  async diasSinTrabajo() {
    return (await getPrisma().diaSinTrabajo.findMany({ orderBy: { fecha: 'asc' } })).map(aDia);
  }

  async diaSinTrabajoDe(fecha: string) {
    const r = await getPrisma().diaSinTrabajo.findUnique({ where: { fecha: fechaADate(fecha) } });
    return r && aDia(r);
  }

  async agregarDia(fecha: string, nombre: string, actorId: number) {
    return aDia(await getPrisma().diaSinTrabajo.create({ data: { fecha: fechaADate(fecha), nombre, creadoPor: actorId } }));
  }

  async quitarDia(id: number) {
    const r = await getPrisma().diaSinTrabajo.deleteMany({ where: { id } });
    return r.count > 0;
  }

  async personas(cartera: number | undefined, q?: string) {
    const rows = await getPrisma().usuario.findMany({
      where: {
        activo: true,
        deletedAt: null,
        rol: { clave: { in: [ROLES.SUPERVISOR, ROLES.ADMIN, ROLES.RH] } },
        ...(cartera === undefined ? {} : { OR: [{ propietarioId: cartera }, { id: cartera }] }),
        ...(q ? { nombre: { contains: q } } : {}),
      },
      orderBy: { nombre: 'asc' },
      select: personaSelect,
    });
    return rows.map(aPersona);
  }

  async persona(id: number) {
    const u = await getPrisma().usuario.findFirst({
      where: { id, deletedAt: null },
      select: personaSelect,
    });
    return u && aPersona(u);
  }

  async fijarNoChecaZona(id: number, valor: boolean) {
    await getPrisma().usuario.update({ where: { id }, data: { noChecaZona: valor } });
  }

  async checadasDelDia(inicio: Date, fin: Date, cartera: number | undefined) {
    const db = getPrisma();
    const usuario: Prisma.UsuarioWhereInput = {
      rol: { clave: { in: [ROLES.SUPERVISOR, ROLES.ADMIN, ROLES.RH, ROLES.GUARDIA] } },
      ...(cartera === undefined ? {} : { OR: [{ propietarioId: cartera }, { id: cartera }] }),
    };
    const entradas = await db.checadaZona.findMany({
      where: { tipo: 'entrada', registradaEn: { gte: inicio, lt: fin }, usuario },
      select: { id: true },
    });
    const ids = entradas.map((e) => e.id);
    if (ids.length === 0) return [];
    const rows = await db.checadaZona.findMany({
      where: { OR: [{ id: { in: ids } }, { entradaId: { in: ids } }] },
      orderBy: [{ registradaEn: 'asc' }, { id: 'asc' }],
      select,
    });
    return rows.map(({ usuario: u, ...r }) => ({
      ...r,
      lat: r.lat === null ? null : Number(r.lat),
      lng: r.lng === null ? null : Number(r.lng),
      alertas: (r.alertas ?? []) as unknown as AlertaMarcacion[],
      usuarioNombre: u.nombre,
      usuarioRol: u.rol.clave,
    }));
  }
}
