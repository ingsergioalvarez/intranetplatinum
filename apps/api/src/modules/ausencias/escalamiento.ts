import { TIPO_AUSENCIA_LABEL, type TipoAusencia } from '@platinum/shared';
import { dateAFecha } from '../../core';
import { getPrisma } from '../../core/data/prisma';
import type { AvisarUsuarios } from '../avisos/avisar';
import { PrismaAusenciasRepository } from './ausencias.repository';
import { rangoTexto } from './ausencias.service';

/** Una solicitud de ausencia que sigue pendiente. */
export interface AusenciaSinAtender {
  id: number;
  guardiaId: number;
  guardiaNombre: string;
  tipo: TipoAusencia;
  desde: string;
  hasta: string;
}

export abstract class EscalamientoAusenciasRepository {
  /** Solicitudes pendientes pedidas antes de ese momento, de guardias activos. */
  abstract sinAtender(antesDe: Date): Promise<AusenciaSinAtender[]>;
  /** Cuáles de estas solicitudes ya se le avisaron al administrador por llevar mucho sin atenderse. */
  abstract yaEscaladas(ids: number[]): Promise<Set<number>>;
  abstract admins(guardiaId: number): Promise<number[]>;
}

export const TITULO_ESCALAMIENTO_AUSENCIA = 'Solicitud de ausencia sin atender';
/** Cuánto espera el supervisor antes de que el administrador se entere (A-199). */
export const ESPERA_AUSENCIA_MS = 24 * 3_600_000;

export class PrismaEscalamientoAusenciasRepository extends EscalamientoAusenciasRepository {
  private readonly ausencias = new PrismaAusenciasRepository();

  async sinAtender(antesDe: Date) {
    const filas = await getPrisma().ausencia.findMany({
      where: { estado: 'pendiente', createdAt: { lt: antesDe }, usuario: { activo: true, deletedAt: null } },
      select: { id: true, tipo: true, desde: true, hasta: true, usuarioId: true, usuario: { select: { nombre: true } } },
    });
    return filas.map((f) => ({
      id: f.id,
      guardiaId: f.usuarioId,
      guardiaNombre: f.usuario.nombre,
      tipo: f.tipo as TipoAusencia,
      desde: dateAFecha(f.desde),
      hasta: dateAFecha(f.hasta),
    }));
  }

  async yaEscaladas(ids: number[]) {
    if (ids.length === 0) return new Set<number>();
    const filas = await getPrisma().aviso.findMany({
      where: { titulo: TITULO_ESCALAMIENTO_AUSENCIA, entidad: 'ausencia', entidadId: { in: ids } },
      select: { entidadId: true },
    });
    return new Set(filas.flatMap((f) => (f.entidadId === null ? [] : [f.entidadId])));
  }

  admins(guardiaId: number) {
    return this.ausencias.admins({ guardiaId });
  }
}

/**
 * Escalamiento de las solicitudes de ausencia (A-199): la resuelve el supervisor del guardia (A-198), y si pasan 24 horas sin que
 * la atienda, se le avisa **una sola vez** al administrador para que la resuelva él. El aviso queda ligado a la solicitud: se marca
 * atendido solo cuando alguien la resuelve o la cancela. Corre cada minuto junto con las demás revisiones.
 */
export class EscalamientoAusencias {
  constructor(
    private readonly repo: EscalamientoAusenciasRepository,
    private readonly avisar: AvisarUsuarios,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async revisar(): Promise<void> {
    const viejas = await this.repo.sinAtender(new Date(this.ahora().getTime() - ESPERA_AUSENCIA_MS));
    if (viejas.length === 0) return;
    const ya = await this.repo.yaEscaladas(viejas.map((a) => a.id));
    for (const a of viejas) {
      if (ya.has(a.id)) continue;
      await this.avisar(await this.repo.admins(a.guardiaId), {
        tipo: 'asignacion',
        titulo: TITULO_ESCALAMIENTO_AUSENCIA,
        mensaje: `${a.guardiaNombre} pidió ${TIPO_AUSENCIA_LABEL[a.tipo].toLowerCase()} ${rangoTexto(a.desde, a.hasta)} hace más de 24 h y su supervisor no la ha resuelto. Resuélvela tú`,
        ruta: '/asistencia/ausencias',
        entidad: { tipo: 'ausencia', id: a.id },
      });
    }
  }
}
