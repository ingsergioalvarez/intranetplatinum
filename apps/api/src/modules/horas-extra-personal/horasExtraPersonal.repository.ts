import type { DiasTurno, EstadoHoraExtra, Rol } from '@platinum/shared';
import { dateAFecha, fechaADate } from '../../core';
import { getPrisma } from '../../core/data/prisma';
import type { Prisma } from '../../generated/prisma/client';
import { diasDeDb, diasSelect } from '../turnos/dias';

/** Quien checa en zonas, con su turno del catálogo si lo tiene. */
export interface PersonaConTurno {
  id: number;
  nombre: string;
  rol: string;
  propietarioId: number | null;
  turno: { horaEntrada: string; horas: number; dias: DiasTurno | null } | null;
  /** Desde cuándo lo lleva (`AAAA-MM-DD`). */
  turnoDesde: string | null;
}

/** Una jornada abierta (entrada sin salida) de quien lleva turno. */
export interface EntradaAbierta {
  entradaId: number;
  registradaEn: Date;
  persona: PersonaConTurno;
}

export interface HoraExtraPersonalRow {
  id: number;
  usuarioId: number;
  usuarioNombre: string;
  usuarioRol: string;
  propietarioId: number | null;
  entradaId: number | null;
  /** Cuándo checó esa entrada (para saber cuánto lleva abierta la jornada). */
  entradaEn: Date | null;
  fecha: string;
  desde: Date;
  hasta: Date | null;
  minutos: number | null;
  estado: EstadoHoraExtra;
  resueltoPorId: number | null;
  resueltoPorNombre: string | null;
  resueltoEn: Date | null;
  notaResolucion: string | null;
  escaladaEn: Date | null;
  createdAt: Date;
}

export interface HoraExtraPersonalNueva {
  usuarioId: number;
  entradaId: number;
  fecha: string;
  desde: Date;
  hasta: Date | null;
  minutos: number | null;
  estado: EstadoHoraExtra;
}

export type HoraExtraPersonalCambios = Partial<
  Pick<HoraExtraPersonalRow, 'hasta' | 'minutos' | 'estado' | 'resueltoPorId' | 'resueltoEn' | 'notaResolucion' | 'escaladaEn'>
>;

/** Lo que leen y guardan las horas extra del personal (A-148). */
export abstract class HorasExtraPersonalRepository {
  abstract persona(id: number): Promise<PersonaConTurno | null>;
  /** Entradas de quien lleva turno desde `desde`, sin salida todavía. */
  abstract entradasSinSalida(desde: Date): Promise<EntradaAbierta[]>;
  abstract porEntrada(entradaId: number): Promise<HoraExtraPersonalRow | null>;
  abstract findById(id: number): Promise<HoraExtraPersonalRow | null>;
  abstract crear(data: HoraExtraPersonalNueva): Promise<HoraExtraPersonalRow>;
  abstract actualizar(id: number, cambios: HoraExtraPersonalCambios): Promise<HoraExtraPersonalRow>;
  /** `por_aprobar`: lo que sigue sin resolver; `todas`: también lo resuelto. `cartera` limita a la gente de ese administrador. */
  abstract listar(vista: 'por_aprobar' | 'todas', cartera: number | undefined): Promise<HoraExtraPersonalRow[]>;
  /** Jornadas abiertas que siguen sin salida (para pasarlas a "sin salida"). */
  abstract abiertas(): Promise<HoraExtraPersonalRow[]>;
  /** Por aprobar o sin salida, creadas antes de `antes` y sin haberse escalado. */
  abstract sinResponder(antes: Date): Promise<HoraExtraPersonalRow[]>;
  abstract administradorActivo(id: number): Promise<boolean>;
  /** Usuarios activos de ese rol (sin contar a `excluirId`). */
  abstract usuariosDeRol(rol: Rol, excluirId?: number): Promise<number[]>;
}

const personaSelect = {
  id: true,
  nombre: true,
  propietarioId: true,
  turnoDesde: true,
  turno: { select: { horaEntrada: true, horas: true, ...diasSelect } },
  rol: { select: { clave: true } },
} as const;

type PersonaRow = Prisma.UsuarioGetPayload<{ select: typeof personaSelect }>;

const aPersona = (u: PersonaRow): PersonaConTurno => ({
  id: u.id,
  nombre: u.nombre,
  rol: u.rol.clave,
  propietarioId: u.propietarioId,
  turno: u.turno && { horaEntrada: u.turno.horaEntrada, horas: u.turno.horas, dias: diasDeDb(u.turno) },
  turnoDesde: u.turnoDesde ? dateAFecha(u.turnoDesde) : null,
});

const select = {
  id: true,
  usuarioId: true,
  entradaId: true,
  fecha: true,
  desde: true,
  hasta: true,
  minutos: true,
  estado: true,
  resueltoPorId: true,
  resueltoEn: true,
  notaResolucion: true,
  escaladaEn: true,
  createdAt: true,
  usuario: { select: { nombre: true, propietarioId: true, rol: { select: { clave: true } } } },
  resueltoPor: { select: { nombre: true } },
  entrada: { select: { registradaEn: true } },
} as const;

type Row = Prisma.HoraExtraPersonalGetPayload<{ select: typeof select }>;

const aRow = (r: Row): HoraExtraPersonalRow => ({
  id: r.id,
  usuarioId: r.usuarioId,
  usuarioNombre: r.usuario.nombre,
  usuarioRol: r.usuario.rol.clave,
  propietarioId: r.usuario.propietarioId,
  entradaId: r.entradaId,
  entradaEn: r.entrada?.registradaEn ?? null,
  fecha: dateAFecha(r.fecha),
  desde: r.desde,
  hasta: r.hasta,
  minutos: r.minutos,
  estado: r.estado,
  resueltoPorId: r.resueltoPorId,
  resueltoPorNombre: r.resueltoPor?.nombre ?? null,
  resueltoEn: r.resueltoEn,
  notaResolucion: r.notaResolucion,
  escaladaEn: r.escaladaEn,
  createdAt: r.createdAt,
});

export class PrismaHorasExtraPersonalRepository extends HorasExtraPersonalRepository {
  async persona(id: number) {
    const u = await getPrisma().usuario.findFirst({ where: { id, deletedAt: null }, select: personaSelect });
    return u && aPersona(u);
  }

  async entradasSinSalida(desde: Date) {
    const db = getPrisma();
    const entradas = await db.checadaZona.findMany({
      where: { tipo: 'entrada', registradaEn: { gte: desde }, usuario: { turnoId: { not: null }, activo: true, deletedAt: null } },
      select: { id: true, registradaEn: true, usuario: { select: personaSelect } },
    });
    if (entradas.length === 0) return [];
    // Las que ya tienen salida (una checada de salida que cuelga de esa entrada) no están abiertas.
    const salidas = await db.checadaZona.findMany({ where: { tipo: 'salida', entradaId: { in: entradas.map((e) => e.id) } }, select: { entradaId: true } });
    const cerradas = new Set(salidas.map((s) => s.entradaId));
    return entradas.filter((e) => !cerradas.has(e.id)).map((e) => ({ entradaId: e.id, registradaEn: e.registradaEn, persona: aPersona(e.usuario) }));
  }

  async porEntrada(entradaId: number) {
    const r = await getPrisma().horaExtraPersonal.findUnique({ where: { entradaId }, select });
    return r && aRow(r);
  }

  async findById(id: number) {
    const r = await getPrisma().horaExtraPersonal.findUnique({ where: { id }, select });
    return r && aRow(r);
  }

  async crear(data: HoraExtraPersonalNueva) {
    const r = await getPrisma().horaExtraPersonal.create({ data: { ...data, fecha: fechaADate(data.fecha) }, select });
    return aRow(r);
  }

  async actualizar(id: number, cambios: HoraExtraPersonalCambios) {
    const r = await getPrisma().horaExtraPersonal.update({ where: { id }, data: cambios, select });
    return aRow(r);
  }

  async listar(vista: 'por_aprobar' | 'todas', cartera: number | undefined) {
    const where: Prisma.HoraExtraPersonalWhereInput = {
      ...(vista === 'por_aprobar' && { estado: { in: ['abierta', 'por_aprobar', 'sin_salida'] } }),
      ...(cartera !== undefined && { usuario: { OR: [{ propietarioId: cartera }, { id: cartera }] } }),
    };
    const rows = await getPrisma().horaExtraPersonal.findMany({ where, select, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], take: 300 });
    return rows.map(aRow);
  }

  async abiertas() {
    const rows = await getPrisma().horaExtraPersonal.findMany({ where: { estado: 'abierta' }, select });
    return rows.map(aRow);
  }

  async sinResponder(antes: Date) {
    const rows = await getPrisma().horaExtraPersonal.findMany({
      where: { estado: { in: ['por_aprobar', 'sin_salida'] }, escaladaEn: null, createdAt: { lt: antes } },
      select,
    });
    return rows.map(aRow);
  }

  async administradorActivo(id: number) {
    return (await getPrisma().usuario.count({ where: { id, activo: true, deletedAt: null, rol: { clave: 'admin' } } })) > 0;
  }

  async usuariosDeRol(rol: Rol, excluirId?: number) {
    const rows = await getPrisma().usuario.findMany({
      where: { activo: true, deletedAt: null, rol: { clave: rol }, ...(excluirId !== undefined && { id: { not: excluirId } }) },
      select: { id: true },
    });
    return rows.map((u) => u.id);
  }
}
