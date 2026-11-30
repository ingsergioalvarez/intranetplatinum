import type {
  Asignacion,
  AsignacionDeGuardia,
  DiasTurno,
  GuardiaPendiente,
  MiSitio,
  OpcionSitio,
  Rol,
  SupervisorOpcion,
  TipoAsignacion,
  Turno,
} from '@platinum/shared';
import { ROLES, sumarDiasFecha } from '@platinum/shared';
import { dateAFecha, fechaADate } from '../../core';
import { getPrisma } from '../../core/data/prisma';
import type { Prisma, TurnoGuardia } from '../../generated/prisma/client';
import { asignadaA } from '../clientes/clientes.repository';
import { diasADb, diasDeDb, diasSelect } from '../turnos/dias';

export interface SitioEstado {
  id: number;
  nombre: string;
  clienteId: number;
  deletedAt: Date | null;
  clienteDeBaja: boolean;
  supervisorId: number | null;
}

export interface GuardiaEstado {
  id: number;
  nombre: string;
  rol: Rol;
  deletedAt: Date | null;
  /** Admin dueño (A-65). */
  propietarioId?: number | null;
}

export interface GrupoEstado {
  id: number;
  nombre: string;
  deletedAt: Date | null;
}

/** Turno del catálogo (DA-37). */
export interface TurnoEstado {
  id: number;
  nombre: string;
  horas: number;
  horaEntrada: string;
  dias: DiasTurno;
  activo: boolean;
}

export type { AsignacionDeGuardia };

/** Guardia de un sitio del cliente, con la clave de su foto aprobada (A-38). */
export interface GuardiaDelSitioRow {
  id: number;
  nombre: string;
  fotoClave: string | null;
  tipo: TipoAsignacion;
  turno: Turno | null;
  horaInicio: string | null;
  horaFin: string | null;
  horas: number | null;
  dias: DiasTurno | null;
  desde: string;
  hasta: string | null;
  grupo: string | null;
  cobertura: boolean;
}
export interface SitioDelClienteRow {
  id: number;
  nombre: string;
  guardias: GuardiaDelSitioRow[];
}

export interface GuardiaConFoto {
  id: number;
  nombre: string;
  email: string;
  fotoClave: string | null;
}

/** Asignación a guardar (fechas `AAAA-MM-DD`). Exactamente uno de usuarioId / grupoId. */
export interface AsignacionData {
  sitioId: number;
  usuarioId?: number | null;
  grupoId?: number | null;
  turnoId?: number | null;
  /** Puesto del sitio que cubre (A-102). */
  puestoId?: number | null;
  /** Copia del horario del turno del catálogo. */
  horas?: number | null;
  dias?: DiasTurno | null;
  tipo: TipoAsignacion;
  turno?: Turno | null;
  horaInicio?: string | null;
  horaFin?: string | null;
  desde: string;
  hasta?: string | null;
  vigenteHasta: string | null;
}

export interface CambioAsignacion {
  turnoId?: number;
  horas?: number;
  dias?: DiasTurno;
  turno?: Turno | null;
  horaInicio?: string;
  horaFin?: string;
  hasta?: string | null;
  vigenteHasta?: string | null;
}

/** Rango a revisar para solapes del mismo guardia o grupo en el mismo sitio. */
export interface RangoAsignacion {
  sitioId: number;
  usuarioId?: number | null;
  grupoId?: number | null;
  desde: string;
  vigenteHasta: string | null;
}

/** Asignaciones de sitios a guardias o grupos (F2-05, F2-07). */
export abstract class SitiosRepository {
  abstract findSitio(id: number): Promise<SitioEstado | null>;
  /** Supervisores activos con cuántos sitios tienen (DA-45). */
  /** Supervisores activos; con `incluirAdmins`, también los administradores (responsables de sitio, A-141). */
  abstract supervisores(cartera?: number, incluirAdmins?: boolean): Promise<SupervisorOpcion[]>;
  abstract setSupervisor(sitioId: number, supervisorId: number | null): Promise<void>;
  abstract findGuardia(usuarioId: number): Promise<GuardiaEstado | null>;
  abstract findGrupo(grupoId: number): Promise<GrupoEstado | null>;
  /** Guardias activos del grupo (para avisarles). */
  abstract integrantesGrupo(grupoId: number): Promise<number[]>;
  /** Vigentes y programadas; con `incluirTerminadas` también el historial. */
  abstract listAsignaciones(sitioId: number, hoy: string, incluirTerminadas: boolean): Promise<Asignacion[]>;
  abstract findAsignacion(
    id: number,
    hoy: string,
  ): Promise<(Asignacion & { vigenteHasta: string | null }) | null>;
  abstract haySolape(rango: RangoAsignacion, excluirId?: number): Promise<boolean>;
  abstract createAsignacion(data: AsignacionData, hoy: string): Promise<Asignacion>;
  abstract updateAsignacion(id: number, data: CambioAsignacion): Promise<void>;
  /** Sitios con asignación vigente hoy, directa o por grupo (sitio y cliente activos). */
  abstract misSitios(usuarioId: number, hoy: string): Promise<MiSitio[]>;
  /** Sitios del cliente con sus guardias: asignados vigentes o próximos (directos o por grupo) y los que cubren (A-38). */
  abstract guardiasDelCliente(clienteId: number, hoy: string): Promise<SitioDelClienteRow[]>;
  /** Usuarios activos del portal de ese cliente (para avisarles de los cambios de sus guardias). */
  abstract usuariosDelCliente(clienteId: number): Promise<number[]>;
  abstract findTurno(id: number): Promise<TurnoEstado | null>;
  /**
   * Puesto al que se liga una asignación nueva (A-102): el pedido (debe ser del sitio) o, sin pedir, el primero del
   * sitio. null si no existe o el sitio no tiene puestos.
   */
  async resolverPuesto(_sitioId: number, _puestoId: number | null): Promise<number | null> {
    return null;
  }
  /** Asignaciones vigentes o programadas de cada guardia, directas o por sus grupos. */
  abstract asignacionesDeGuardias(
    usuarioIds: number[],
    hoy: string,
  ): Promise<Map<number, AsignacionDeGuardia[]>>;
  /** Guardias activos con la foto de su rostro (para elegir a quién asignar); con `cartera`, solo los de ese admin (A-65). */
  abstract guardiasActivos(cartera?: number): Promise<GuardiaConFoto[]>;
  /** Dueño del cliente del sitio y su supervisor, para acotar por cartera (A-65). `null` = el sitio no existe. */
  abstract duenoDeSitio(sitioId: number): Promise<{ propietarioId: number | null; supervisorId: number | null } | null>;
  /** Solo para asignaciones que aún no empiezan. */
  abstract eliminarAsignacion(id: number): Promise<void>;
  /** De estos guardias, quiénes tienen su jornada abierta en el sitio (entrada sin salida desde `desde`) (A-151). */
  async jornadasAbiertas(_usuarioIds: number[], _sitioId: number, _desde: Date): Promise<{ id: number; nombre: string }[]> {
    return [];
  }
  /** Si el guardia fijo aún no tiene sitio, queda en este (A-127). */
  async fijarSitioSiNoTiene(_usuarioId: number, _sitioId: number): Promise<void> {}
  /** Guardias fijos del sitio sin ninguna asignación vigente ni programada en él (A-127). */
  async guardiasPendientes(_sitioId: number, _hoy: string): Promise<GuardiaPendiente[]> {
    return [];
  }
  /** Sitios activos que puede elegir quien da de alta a un guardia: los de su cartera (y, si es supervisor, los suyos). */
  async sitiosParaGuardias(_cartera: number | undefined, _supervisorId?: number): Promise<OpcionSitio[]> {
    return [];
  }
}

// La BD guarda `24x24` y `12x12` como `t24x24` y `t12x12` en el enum de Prisma.
const turnoADb = (t: Turno) => (t === '24x24' || t === '12x12' ? `t${t}` : t) as TurnoGuardia;
export const turnoDeDb = (t: TurnoGuardia | null) => (t?.startsWith('t') ? t.slice(1) : t) as Turno | null;
const fecha = (d: Date | null) => (d ? dateAFecha(d) : null);

const asignacionSelect = {
  id: true,
  sitioId: true,
  puestoId: true,
  tipo: true,
  turno: true,
  horaInicio: true,
  horaFin: true,
  desde: true,
  hasta: true,
  vigenteHasta: true,
  usuario: { select: { id: true, nombre: true, email: true, telefono: true } },
  grupo: { select: { id: true, nombre: true, _count: { select: { integrantes: true } } } },
  turnoCatalogo: { select: { id: true, nombre: true } },
  horas: true,
  ...diasSelect,
} satisfies Prisma.SitioGuardiaSelect;

type AsignacionRow = Prisma.SitioGuardiaGetPayload<{ select: typeof asignacionSelect }>;

function toAsignacion(
  {
    usuario,
    grupo,
    turno,
    desde,
    hasta,
    vigenteHasta,
    turnoCatalogo,
    diasTipo,
    diasTrabajo,
    diasDescanso,
    diasSemana,
    ...a
  }: AsignacionRow,
  hoy: string,
): Asignacion & { vigenteHasta: string | null } {
  const d = dateAFecha(desde);
  const vh = fecha(vigenteHasta);
  return {
    ...a,
    guardia: usuario,
    grupo: grupo && { id: grupo.id, nombre: grupo.nombre, integrantes: grupo._count.integrantes },
    turno: turnoDeDb(turno),
    turnoCatalogo,
    dias: diasDeDb({ diasTipo, diasTrabajo, diasDescanso, diasSemana }),
    desde: d,
    hasta: fecha(hasta),
    vigenteHasta: vh,
    vigente: d <= hoy && (vh === null || vh >= hoy),
  };
}

export class PrismaSitiosRepository extends SitiosRepository {
  async findSitio(id: number) {
    const s = await getPrisma().sitio.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        clienteId: true,
        deletedAt: true,
        supervisorId: true,
        cliente: { select: { deletedAt: true } },
      },
    });
    return (
      s && {
        id: s.id,
        nombre: s.nombre,
        clienteId: s.clienteId,
        deletedAt: s.deletedAt,
        clienteDeBaja: !!s.cliente.deletedAt,
        supervisorId: s.supervisorId,
      }
    );
  }

  async supervisores(cartera?: number, incluirAdmins = false) {
    const rows = await getPrisma().usuario.findMany({
      where: {
        activo: true,
        deletedAt: null,
        rol: { clave: incluirAdmins ? { in: [ROLES.SUPERVISOR, ROLES.ADMIN] } : ROLES.SUPERVISOR },
        ...(cartera !== undefined && { propietarioId: cartera }),
      },
      orderBy: { nombre: 'asc' },
      select: {
        id: true,
        nombre: true,
        email: true,
        _count: { select: { sitiosSupervisados: { where: { deletedAt: null } } } },
      },
    });
    return rows.map(({ _count, ...u }) => ({ ...u, sitios: _count.sitiosSupervisados }));
  }

  async setSupervisor(sitioId: number, supervisorId: number | null) {
    await getPrisma().sitio.update({ where: { id: sitioId }, data: { supervisorId } });
  }

  async integrantesGrupo(grupoId: number) {
    const rows = await getPrisma().grupoIntegrante.findMany({
      where: { grupoId, usuario: { activo: true, deletedAt: null } },
      select: { usuarioId: true },
    });
    return rows.map((r) => r.usuarioId);
  }

  async findGuardia(usuarioId: number) {
    const u = await getPrisma().usuario.findUnique({
      where: { id: usuarioId },
      select: { id: true, nombre: true, deletedAt: true, propietarioId: true, rol: { select: { clave: true } } },
    });
    return (
      u && { id: u.id, nombre: u.nombre, deletedAt: u.deletedAt, propietarioId: u.propietarioId, rol: u.rol.clave as Rol }
    );
  }

  findGrupo(grupoId: number) {
    return getPrisma().grupoGuardias.findUnique({
      where: { id: grupoId },
      select: { id: true, nombre: true, deletedAt: true },
    });
  }

  async listAsignaciones(sitioId: number, hoy: string, incluirTerminadas: boolean) {
    const rows = await getPrisma().sitioGuardia.findMany({
      where: {
        sitioId,
        ...(!incluirTerminadas && {
          OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fechaADate(hoy) } }],
        }),
      },
      select: asignacionSelect,
      orderBy: [{ desde: 'desc' }, { id: 'desc' }],
    });
    return rows.map((r) => {
      const { vigenteHasta: _vh, ...a } = toAsignacion(r, hoy);
      return a;
    });
  }

  async findAsignacion(id: number, hoy: string) {
    const a = await getPrisma().sitioGuardia.findUnique({ where: { id }, select: asignacionSelect });
    return a && toAsignacion(a, hoy);
  }

  async haySolape({ sitioId, usuarioId, grupoId, desde, vigenteHasta }: RangoAsignacion, excluirId?: number) {
    const n = await getPrisma().sitioGuardia.count({
      where: {
        sitioId,
        ...(usuarioId ? { usuarioId } : { grupoId }),
        ...(excluirId && { id: { not: excluirId } }),
        // Se cruzan si: existente.desde <= nueva.fin  y  existente.fin >= nueva.desde
        ...(vigenteHasta && { desde: { lte: fechaADate(vigenteHasta) } }),
        OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fechaADate(desde) } }],
      },
    });
    return n > 0;
  }

  async createAsignacion({ turno, desde, hasta, vigenteHasta, dias, ...data }: AsignacionData, hoy: string) {
    const a = await getPrisma().sitioGuardia.create({
      data: {
        ...data,
        ...(dias && diasADb(dias)),
        usuarioId: data.usuarioId ?? null,
        grupoId: data.grupoId ?? null,
        turno: turno ? turnoADb(turno) : null,
        horaInicio: data.horaInicio ?? null,
        horaFin: data.horaFin ?? null,
        desde: fechaADate(desde),
        hasta: hasta ? fechaADate(hasta) : null,
        vigenteHasta: vigenteHasta ? fechaADate(vigenteHasta) : null,
      },
      select: asignacionSelect,
    });
    const { vigenteHasta: _vh, ...asignacion } = toAsignacion(a, hoy);
    return asignacion;
  }

  async updateAsignacion(
    id: number,
    { turnoId, horas, dias, turno, horaInicio, horaFin, hasta, vigenteHasta }: CambioAsignacion,
  ) {
    await getPrisma().sitioGuardia.update({
      where: { id },
      data: {
        ...(turnoId && { turnoId }),
        ...(horas && { horas }),
        ...(dias && diasADb(dias)),
        ...(turno !== undefined && { turno: turno ? turnoADb(turno) : null }),
        ...(horaInicio && { horaInicio }),
        ...(horaFin && { horaFin }),
        ...(hasta !== undefined && { hasta: hasta ? fechaADate(hasta) : null }),
        ...(vigenteHasta !== undefined && { vigenteHasta: vigenteHasta ? fechaADate(vigenteHasta) : null }),
      },
    });
  }

  async usuariosDelCliente(clienteId: number) {
    const rows = await getPrisma().usuario.findMany({
      where: { clienteId, activo: true, deletedAt: null, rol: { clave: ROLES.CLIENTE } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async guardiasDelCliente(clienteId: number, hoy: string): Promise<SitioDelClienteRow[]> {
    const fechaHoy = fechaADate(hoy);
    const guardia = {
      select: {
        id: true,
        nombre: true,
        activo: true,
        deletedAt: true,
        rostros: {
          where: { reemplazadoEn: null, estado: 'aprobado' as const },
          orderBy: { id: 'desc' as const },
          take: 1,
          select: { fotoClave: true },
        },
      },
    };
    const sitios = await getPrisma().sitio.findMany({
      where: { clienteId, deletedAt: null },
      orderBy: { nombre: 'asc' },
      select: {
        id: true,
        nombre: true,
        asignaciones: {
          where: { OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fechaHoy } }] },
          orderBy: [{ desde: 'asc' }, { id: 'asc' }],
          select: {
            tipo: true,
            turno: true,
            horaInicio: true,
            horaFin: true,
            horas: true,
            ...diasSelect,
            desde: true,
            hasta: true,
            usuario: guardia,
            grupo: { select: { nombre: true, integrantes: { select: { usuario: guardia } } } },
          },
        },
        coberturas: {
          where: { canceladaEn: null, hasta: { gte: fechaHoy } },
          orderBy: { desde: 'asc' },
          select: { desde: true, hasta: true, horaInicio: true, horas: true, usuario: guardia },
        },
      },
    });
    type U = { id: number; nombre: string; activo: boolean; deletedAt: Date | null; rostros: { fotoClave: string }[] };
    return sitios.map((s) => {
      const filas: GuardiaDelSitioRow[] = [];
      const agregar = (u: U | null, f: Omit<GuardiaDelSitioRow, 'id' | 'nombre' | 'fotoClave'>) => {
        if (!u || !u.activo || u.deletedAt) return;
        filas.push({ id: u.id, nombre: u.nombre, fotoClave: u.rostros[0]?.fotoClave ?? null, ...f });
      };
      for (const a of s.asignaciones) {
        const base = {
          tipo: a.tipo,
          turno: turnoDeDb(a.turno),
          horaInicio: a.horaInicio,
          horaFin: a.horaFin,
          horas: a.horas,
          dias: diasDeDb(a),
          desde: dateAFecha(a.desde),
          hasta: fecha(a.hasta),
          cobertura: false,
        };
        agregar(a.usuario, { ...base, grupo: null });
        for (const i of a.grupo?.integrantes ?? []) agregar(i.usuario, { ...base, grupo: a.grupo!.nombre });
      }
      for (const c of s.coberturas) {
        agregar(c.usuario, {
          tipo: 'temporal',
          turno: null,
          horaInicio: c.horaInicio,
          horaFin: null,
          horas: c.horas,
          dias: null,
          desde: dateAFecha(c.desde),
          hasta: dateAFecha(c.hasta),
          grupo: null,
          cobertura: true,
        });
      }
      return { id: s.id, nombre: s.nombre, guardias: filas };
    });
  }

  async misSitios(usuarioId: number, hoy: string): Promise<MiSitio[]> {
    const rows = await getPrisma().sitioGuardia.findMany({
      where: {
        AND: [
          asignadaA(usuarioId, hoy),
          { sitio: { deletedAt: null, cliente: { deletedAt: null, estatus: 'activo' } } },
        ],
      },
      select: {
        id: true,
        tipo: true,
        turno: true,
        horaInicio: true,
        horaFin: true,
        horas: true,
        ...diasSelect,
        desde: true,
        hasta: true,
        grupo: { select: { nombre: true } },
        sitio: {
          select: {
            id: true,
            nombre: true,
            direccion: true,
            referencias: true,
            lat: true,
            lng: true,
            radioM: true,
            cliente: { select: { id: true, nombreComercial: true } },
          },
        },
      },
      // Directas primero: si el sitio llega por guardia y por grupo, se muestra la directa.
      orderBy: [{ sitio: { nombre: 'asc' } }, { grupoId: 'asc' }],
    });

    // Si hoy cubre otro sitio (DA-39), solo ve ese: sus sitios propios quedan en pausa.
    const sitioSelect = {
      id: true,
      nombre: true,
      direccion: true,
      referencias: true,
      lat: true,
      lng: true,
      radioM: true,
      cliente: { select: { id: true, nombreComercial: true } },
    } as const;
    const coberturas = await getPrisma().cobertura.findMany({
      where: {
        usuarioId,
        canceladaEn: null,
        desde: { lte: fechaADate(hoy) },
        hasta: { gte: fechaADate(hoy) },
      },
      select: {
        id: true,
        desde: true,
        hasta: true,
        horaInicio: true,
        horas: true,
        motivo: true,
        cubreA: { select: { nombre: true } },
        sitio: { select: sitioSelect },
      },
    });
    if (coberturas.length) {
      return coberturas.map(
        ({
          id,
          desde,
          hasta,
          horaInicio,
          horas,
          motivo,
          cubreA,
          sitio: { cliente, lat, lng, ...sitio },
        }) => ({
          asignacionId: id,
          tipo: 'temporal' as const,
          grupo: null,
          turno: null,
          horaInicio,
          horaFin: null,
          horas,
          dias: { tipo: 'diario' as const },
          desde: dateAFecha(desde),
          hasta: dateAFecha(hasta),
          sitio: { ...sitio, lat: lat === null ? null : Number(lat), lng: lng === null ? null : Number(lng) },
          cliente,
          cobertura: { id, motivo, cubreA: cubreA?.nombre ?? null },
        }),
      );
    }

    const ayer = new Date(fechaADate(hoy).getTime() - 86_400_000);
    const enDosSemanas = new Date(fechaADate(hoy).getTime() + 15 * 86_400_000);
    const pausas = (
      await getPrisma().pausaTurno.findMany({
        where: { usuarioId, fecha: { gte: ayer, lte: enDosSemanas } },
        select: { fecha: true },
      })
    ).map((p) => dateAFecha(p.fecha));
    // Ausencias justificadas aprobadas (A-43): esos días tampoco trabaja.
    const ausencias = await getPrisma().ausencia.findMany({
      where: { usuarioId, estado: 'aprobada', desde: { lte: enDosSemanas }, hasta: { gte: ayer } },
      select: { desde: true, hasta: true },
    });
    for (const a of ausencias) {
      for (let f = dateAFecha(a.desde); f <= dateAFecha(a.hasta); f = sumarDiasFecha(f, 1)) pausas.push(f);
    }
    const vistos = new Set<number>();
    return rows
      .filter((r) => (vistos.has(r.sitio.id) ? false : (vistos.add(r.sitio.id), true)))
      .map(
        ({
          id,
          tipo,
          turno,
          horaInicio,
          horaFin,
          horas,
          diasTipo,
          diasTrabajo,
          diasDescanso,
          diasSemana,
          desde,
          hasta,
          grupo,
          sitio: { cliente, lat, lng, ...sitio },
        }) => ({
          asignacionId: id,
          tipo,
          grupo: grupo?.nombre ?? null,
          turno: turnoDeDb(turno),
          horaInicio,
          horaFin,
          horas,
          dias: diasDeDb({ diasTipo, diasTrabajo, diasDescanso, diasSemana }),
          desde: dateAFecha(desde),
          hasta: fecha(hasta),
          sitio: { ...sitio, lat: lat === null ? null : Number(lat), lng: lng === null ? null : Number(lng) },
          cliente,
          pausas,
        }),
      );
  }

  async resolverPuesto(sitioId: number, puestoId: number | null) {
    const p = await getPrisma().puesto.findFirst({
      where: { sitioId, deletedAt: null, ...(puestoId ? { id: puestoId } : {}) },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return p?.id ?? null;
  }

  async findTurno(id: number) {
    const t = await getPrisma().turno.findUnique({
      where: { id },
      select: { id: true, nombre: true, horas: true, horaEntrada: true, activo: true, ...diasSelect },
    });
    if (!t) return null;
    const { diasTipo, diasTrabajo, diasDescanso, diasSemana, ...turno } = t;
    return {
      ...turno,
      dias: diasDeDb({ diasTipo, diasTrabajo, diasDescanso, diasSemana }) ?? { tipo: 'diario' },
    };
  }

  async asignacionesDeGuardias(usuarioIds: number[], hoy: string) {
    const mapa = new Map<number, AsignacionDeGuardia[]>(usuarioIds.map((id) => [id, []]));
    if (usuarioIds.length === 0) return mapa;
    const rows = await getPrisma().sitioGuardia.findMany({
      where: {
        AND: [
          { OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fechaADate(hoy) } }] },
          {
            OR: [
              { usuarioId: { in: usuarioIds } },
              { grupo: { deletedAt: null, integrantes: { some: { usuarioId: { in: usuarioIds } } } } },
            ],
          },
          { sitio: { deletedAt: null } },
        ],
      },
      select: {
        id: true,
        tipo: true,
        turno: true,
        horaInicio: true,
        horaFin: true,
        horas: true,
        ...diasSelect,
        desde: true,
        hasta: true,
        usuarioId: true,
        turnoId: true,
        sitio: { select: { id: true, nombre: true } },
        grupo: { select: { nombre: true, integrantes: { select: { usuarioId: true } } } },
        turnoCatalogo: { select: { nombre: true } },
      },
      orderBy: { desde: 'asc' },
    });
    for (const r of rows) {
      const a: AsignacionDeGuardia = {
        asignacionId: r.id,
        tipo: r.tipo,
        turno: turnoDeDb(r.turno),
        horaInicio: r.horaInicio,
        horaFin: r.horaFin,
        horas: r.horas,
        dias: diasDeDb(r),
        desde: dateAFecha(r.desde),
        hasta: fecha(r.hasta),
        sitio: r.sitio,
        grupo: r.grupo?.nombre ?? null,
        turnoId: r.turnoId,
        turnoNombre: r.turnoCatalogo?.nombre ?? null,
      };
      const de = r.usuarioId ? [r.usuarioId] : (r.grupo?.integrantes.map((i) => i.usuarioId) ?? []);
      for (const id of de) mapa.get(id)?.push(a);
    }
    return mapa;
  }

  async fijarSitioSiNoTiene(usuarioId: number, sitioId: number) {
    await getPrisma().usuario.updateMany({
      where: { id: usuarioId, sitioId: null, esComodin: false, rol: { clave: 'guardia' } },
      data: { sitioId },
    });
  }

  async guardiasPendientes(sitioId: number, hoy: string) {
    const d = fechaADate(hoy);
    const db = getPrisma();
    const guardias = await db.usuario.findMany({
      where: { sitioId, esComodin: false, activo: true, deletedAt: null, rol: { clave: 'guardia' } },
      orderBy: { nombre: 'asc' },
      select: { id: true, nombre: true, telefono: true, telefonoPersonal: true },
    });
    if (guardias.length === 0) return [];
    const ids = guardias.map((g) => g.id);
    const asignaciones = await db.sitioGuardia.findMany({
      where: {
        sitioId,
        OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: d } }],
        AND: [{ OR: [{ usuarioId: { in: ids } }, { grupo: { integrantes: { some: { usuarioId: { in: ids } } } } }] }],
      },
      select: { usuarioId: true, grupo: { select: { integrantes: { select: { usuarioId: true } } } } },
    });
    const cubiertos = new Set<number>();
    for (const a of asignaciones) {
      if (a.usuarioId) cubiertos.add(a.usuarioId);
      a.grupo?.integrantes.forEach((i) => cubiertos.add(i.usuarioId));
    }
    return guardias.filter((g) => !cubiertos.has(g.id)).map((g) => ({ id: g.id, nombre: g.nombre, telefono: g.telefonoPersonal ?? g.telefono }));
  }

  async sitiosParaGuardias(cartera: number | undefined, supervisorId?: number) {
    const rows = await getPrisma().sitio.findMany({
      where: {
        deletedAt: null,
        cliente: { deletedAt: null, estatus: 'activo' },
        ...(cartera === undefined ? {} : { OR: [{ cliente: { propietarioId: cartera } }, ...(supervisorId ? [{ supervisorId }] : [])] }),
      },
      select: { id: true, nombre: true, cliente: { select: { nombreComercial: true } }, supervisor: { select: { id: true, nombre: true } } },
    });
    return rows
      .map((s) => ({ id: s.id, nombre: s.nombre, cliente: s.cliente.nombreComercial, supervisor: s.supervisor }))
      .sort((a, b) => a.cliente.localeCompare(b.cliente, 'es') || a.nombre.localeCompare(b.nombre, 'es'));
  }

  async duenoDeSitio(sitioId: number) {
    const s = await getPrisma().sitio.findUnique({
      where: { id: sitioId },
      select: { supervisorId: true, cliente: { select: { propietarioId: true } } },
    });
    return s && { propietarioId: s.cliente.propietarioId, supervisorId: s.supervisorId };
  }

  async guardiasActivos(cartera?: number) {
    const rows = await getPrisma().usuario.findMany({
      where: {
        activo: true,
        deletedAt: null,
        rol: { clave: 'guardia' },
        ...(cartera !== undefined && { propietarioId: cartera }),
      },
      orderBy: { nombre: 'asc' },
      select: {
        id: true,
        nombre: true,
        email: true,
        rostros: {
          where: { reemplazadoEn: null, estado: { not: 'rechazado' } },
          orderBy: { id: 'desc' },
          take: 1,
          select: { fotoClave: true },
        },
      },
    });
    return rows.map(({ rostros, ...g }) => ({ ...g, fotoClave: rostros[0]?.fotoClave ?? null }));
  }

  async eliminarAsignacion(id: number) {
    await getPrisma().sitioGuardia.delete({ where: { id } });
  }

  async jornadasAbiertas(usuarioIds: number[], sitioId: number, desde: Date) {
    if (usuarioIds.length === 0) return [];
    const db = getPrisma();
    const entradas = await db.marcacion.findMany({
      where: { usuarioId: { in: usuarioIds }, sitioId, tipo: 'entrada', registradaEn: { gte: desde } },
      select: { id: true, usuarioId: true, usuario: { select: { nombre: true } } },
    });
    if (entradas.length === 0) return [];
    const salidas = await db.marcacion.findMany({
      where: { entradaId: { in: entradas.map((e) => e.id) }, tipo: { in: ['salida', 'salida_extra'] } },
      select: { entradaId: true },
    });
    const cerradas = new Set(salidas.map((s) => s.entradaId));
    const abiertas = new Map<number, string>();
    for (const e of entradas) if (!cerradas.has(e.id)) abiertas.set(e.usuarioId, e.usuario.nombre);
    return [...abiertas].map(([id, nombre]) => ({ id, nombre }));
  }
}
