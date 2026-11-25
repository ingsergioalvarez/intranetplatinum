import { ROLES } from '@platinum/shared';
import { dateAFecha, fechaADate, hoyISO, type AccionCtx, type AuditLogger } from '../../core';
import { getPrisma } from '../../core/data/prisma';
import { avisarConPrisma, sinAvisos, type AvisarUsuarios } from '../avisos/avisar';
import { bitacoraConPrisma } from '../bitacora/registrar';
import { PrismaSitiosRepository } from '../sitios/sitios.repository';
import { SitiosService } from '../sitios/sitios.service';

/** El sitio de un guardia, con lo necesario para saber si quien lo pone puede (A-127). */
export interface SitioParaGuardia {
  id: number;
  nombre: string;
  /** Nombre comercial del cliente. */
  cliente: string;
  deletedAt: Date | null;
  clienteDeBaja: boolean;
  /** Admin dueño del cliente. */
  propietarioId: number | null;
  supervisorId: number | null;
}

/** Una asignación (turno) directa del guardia en un sitio, vigente o programada. */
export interface AsignacionDelGuardia {
  id: number;
  sitioId: number;
  /** Aún no empieza. */
  programada: boolean;
}

export interface SupervisorParaComodin {
  id: number;
  nombre: string;
  propietarioId: number | null;
}

/**
 * Lo que el alta y la edición de un guardia necesitan de los sitios (A-127): comprobar el sitio y el supervisor, cerrar los
 * turnos del sitio que deja y avisar. Se inyecta para poder probar el servicio de usuarios sin base de datos.
 */
export interface GuardiaSitioPuerto {
  sitio(id: number): Promise<SitioParaGuardia | null>;
  /** Supervisor activo, o null si no existe o no es supervisor. */
  supervisor(id: number): Promise<SupervisorParaComodin | null>;
  asignacionesEnSitio(usuarioId: number, sitioId: number, hoy: string): Promise<AsignacionDelGuardia[]>;
  /** Termina hoy la asignación vigente (o cancela la programada). */
  terminar(a: AsignacionDelGuardia, hoy: string, ctx: AccionCtx): Promise<void>;
  /** Supervisor del sitio, para avisarle. */
  supervisorDelSitio(sitioId: number): Promise<number | null>;
  avisar: AvisarUsuarios;
  hoy: () => string;
}

/** Para pruebas que no usan sitios. */
export const sinSitios: GuardiaSitioPuerto = {
  sitio: async () => null,
  supervisor: async () => null,
  asignacionesEnSitio: async () => [],
  terminar: async () => undefined,
  supervisorDelSitio: async () => null,
  avisar: sinAvisos,
  hoy: () => hoyISO(),
};

export function guardiaSitioConPrisma(audit: AuditLogger): GuardiaSitioPuerto {
  const sitios = new SitiosService(new PrismaSitiosRepository(), audit, () => hoyISO(), avisarConPrisma, bitacoraConPrisma);
  return {
    async sitio(id) {
      const s = await getPrisma().sitio.findUnique({
        where: { id },
        select: {
          id: true,
          nombre: true,
          deletedAt: true,
          supervisorId: true,
          cliente: { select: { nombreComercial: true, propietarioId: true, deletedAt: true, estatus: true } },
        },
      });
      if (!s) return null;
      return {
        id: s.id,
        nombre: s.nombre,
        cliente: s.cliente.nombreComercial,
        deletedAt: s.deletedAt,
        clienteDeBaja: !!s.cliente.deletedAt || s.cliente.estatus !== 'activo',
        propietarioId: s.cliente.propietarioId,
        supervisorId: s.supervisorId,
      };
    },
    async supervisor(id) {
      const u = await getPrisma().usuario.findFirst({
        where: { id, activo: true, deletedAt: null, rol: { clave: ROLES.SUPERVISOR } },
        select: { id: true, nombre: true, propietarioId: true },
      });
      return u;
    },
    async asignacionesEnSitio(usuarioId, sitioId, hoy) {
      const d = fechaADate(hoy);
      const rows = await getPrisma().sitioGuardia.findMany({
        where: { usuarioId, sitioId, OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: d } }] },
        select: { id: true, sitioId: true, desde: true },
      });
      return rows.map((r) => ({ id: r.id, sitioId: r.sitioId, programada: dateAFecha(r.desde) > hoy }));
    },
    async terminar(a, hoy, ctx) {
      if (a.programada) await sitios.cancelarAsignacion(a.sitioId, a.id, ctx, true);
      else await sitios.actualizarAsignacion(a.sitioId, a.id, { hasta: hoy }, ctx);
    },
    async supervisorDelSitio(sitioId) {
      const s = await getPrisma().sitio.findUnique({ where: { id: sitioId }, select: { supervisorId: true } });
      return s?.supervisorId ?? null;
    },
    avisar: avisarConPrisma,
    hoy: () => hoyISO(),
  };
}
