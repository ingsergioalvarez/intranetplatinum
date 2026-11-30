import { TIPOS_JUSTIFICABLES } from '@platinum/shared';
import { getPrisma } from '../../core/data/prisma';
import { hoyISO, inicioDelDia } from '../../core/time/fechas';
import { PrismaAsistenciaRepository } from '../asistencia/asistencia.repository';
import type { AvisarUsuarios } from '../avisos/avisar';
import { notificarPush } from '../push/enviar';
import type { AvisoPush } from '../push/push.service';

export interface PendienteRow {
  usuarioId: number;
  sitioId: number | null;
  ocurrioEn: Date;
}

/** Un recordatorio que la persona tiene en su campanita sin resolver. */
export interface AvisoRecordatorio {
  id: number;
  mensaje: string;
  createdAt: Date;
}

export abstract class RecordatoriosIncidenciasRepository {
  /** Incidencias de asistencia que nadie ha justificado ni decidido, desde esa fecha. */
  abstract pendientes(desde: Date): Promise<PendienteRow[]>;
  /** Supervisor del sitio; sin supervisor, los admin. */
  abstract revisoresDe(destino: { sitioId: number | null; guardiaId: number }): Promise<number[]>;
  abstract admins(contexto?: { guardiaId?: number | null; sitioId?: number | null }): Promise<number[]>;
  /** El recordatorio de esta persona que sigue sin resolver (el más reciente), si lo hay (A-153). */
  abstract avisoAbierto(usuarioId: number, titulo: string): Promise<AvisoRecordatorio | null>;
  /** Cambia el mensaje de un recordatorio; con `subir` lo sube arriba de la campanita y lo deja sin leer. */
  abstract actualizarAviso(id: number, cambios: { mensaje: string; subir: boolean }): Promise<void>;
  /** Resuelve (en verde) los recordatorios de quienes ya no tienen pendientes, y los de "más de 24 h" de antes (A-153). */
  abstract resolverSin(usuarioIds: number[], titulo: string, tituloAnterior: string): Promise<void>;
}

export class PrismaRecordatoriosIncidenciasRepository extends RecordatoriosIncidenciasRepository {
  private readonly asistencia = new PrismaAsistenciaRepository();

  async pendientes(desde: Date) {
    return getPrisma().eventoBitacora.findMany({
      where: {
        tipo: { in: [...TIPOS_JUSTIFICABLES] },
        justificadoEn: null,
        decision: null,
        ocurrioEn: { gte: desde },
        usuario: { activo: true, deletedAt: null },
      },
      select: { usuarioId: true, sitioId: true, ocurrioEn: true },
    });
  }

  revisoresDe(destino: { sitioId: number | null; guardiaId: number }) {
    return this.asistencia.revisoresDe({ sitioId: destino.sitioId, guardiaId: destino.guardiaId });
  }

  admins(contexto?: { guardiaId?: number | null; sitioId?: number | null }) {
    return this.asistencia.admins(contexto);
  }

  async avisoAbierto(usuarioId: number, titulo: string) {
    return getPrisma().aviso.findFirst({
      where: { usuarioId, titulo, atendidoEn: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, mensaje: true, createdAt: true },
    });
  }

  async actualizarAviso(id: number, { mensaje, subir }: { mensaje: string; subir: boolean }) {
    await getPrisma().aviso.update({
      where: { id },
      data: { mensaje: mensaje.slice(0, 255), ...(subir && { createdAt: new Date(), leidoEn: null }) },
    });
  }

  async resolverSin(usuarioIds: number[], titulo: string, tituloAnterior: string) {
    const db = getPrisma();
    const ahora = new Date();
    const resuelto = { atendidoEn: ahora, leidoEn: ahora, resultado: 'Ya no hay pendientes' };
    await db.aviso.updateMany({ where: { titulo, atendidoEn: null, usuarioId: { notIn: usuarioIds } }, data: resuelto });
    // El aviso aparte de "más de 24 h" ya no existe: lo reemplaza el recordatorio único.
    await db.aviso.updateMany({ where: { titulo: tituloAnterior, atendidoEn: null }, data: { ...resuelto, resultado: 'Ahora va en un solo recordatorio' } });
  }
}

const TITULO = 'Incidencias sin atender';
/** El aviso de "más de 24 h" que iba aparte (A-51); desde A-153 va dentro del mismo recordatorio. */
const TITULO_ANTERIOR = 'Incidencias sin atender más de 24 h';
const RUTA = '/asistencia/incidencias';
/** Horas del día (zona del negocio) en que se recuerda: inicio de la jornada y a media jornada. */
export const HORAS_RECORDATORIO = [8, 14] as const;
const ATRASO_ESCALA_MS = 24 * 3_600_000;
const VENTANA_MS = 60 * 24 * 3_600_000;

const plural = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

/** Lo que dice el recordatorio según lo que le toca a esa persona: lo que debe atender y lo que lleva más de 24 h. */
function mensajeDe(total: number, viejas: number): string {
  if (total > 0 && viejas > 0) {
    return `Tienes ${plural(total, 'incidencia', 'incidencias')} de asistencia sin atender, ${viejas} con más de 24 h. No cuentan hasta que las confirmes o las justifiques.`;
  }
  if (total > 0) {
    return total === 1
      ? 'Tienes 1 incidencia de asistencia sin atender. No cuenta hasta que la confirmes o la justifiques.'
      : `Tienes ${total} incidencias de asistencia sin atender. No cuentan hasta que las confirmes o las justifiques.`;
  }
  return viejas === 1
    ? 'Hay 1 incidencia de asistencia con más de 24 h sin que el supervisor la atienda.'
    : `Hay ${viejas} incidencias de asistencia con más de 24 h sin que el supervisor las atienda.`;
}

/**
 * Recordatorios de incidencias sin atender (A-51, A-153): una falta, retardo o salida sin justificar ni decidir no cuenta
 * hasta que el supervisor la revise, así que se le recuerda a las 8:00 y a las 14:00 hasta que la atienda. Es **un solo
 * aviso por persona que se actualiza** (con el total de ahora, y se sube arriba la primera vez de cada hora de recordatorio),
 * no uno nuevo cada vez; el celular suena solo a las 8:00, y se resuelve solo cuando ya no hay pendientes. Si algo lleva más
 * de 24 h, los administradores lo ven en el mismo aviso. Corre cada minuto.
 */
export class RecordatorioIncidencias {
  constructor(
    private readonly repo: RecordatoriosIncidenciasRepository,
    private readonly avisar: AvisarUsuarios,
    private readonly ahora: () => Date = () => new Date(),
    /** Notificación al celular sin crear aviso nuevo (para cuando el aviso ya existe y solo se sube). */
    private readonly notificar: (usuarioIds: number[], aviso: AvisoPush) => void = notificarPush,
  ) {}

  async revisar() {
    const ahora = this.ahora();
    const pendientes = await this.repo.pendientes(new Date(ahora.getTime() - VENTANA_MS));

    // Cuánto tiene que atender cada persona (como revisor) y cuánto lleva más de 24 h (los administradores, de todo).
    const total = new Map<number, number>();
    const viejas = new Map<number, number>();
    const cache = new Map<string, number[]>();
    for (const p of pendientes) {
      const clave = `${p.sitioId ?? 0}-${p.usuarioId}`;
      let revisores = cache.get(clave);
      if (!revisores) {
        revisores = await this.repo.revisoresDe({ sitioId: p.sitioId, guardiaId: p.usuarioId });
        cache.set(clave, revisores);
      }
      for (const r of revisores) total.set(r, (total.get(r) ?? 0) + 1);
      if (ahora.getTime() - p.ocurrioEn.getTime() >= ATRASO_ESCALA_MS) {
        for (const admin of await this.repo.admins({ guardiaId: p.usuarioId, sitioId: p.sitioId })) viejas.set(admin, (viejas.get(admin) ?? 0) + 1);
      }
    }
    const destino = [...new Set([...total.keys(), ...viejas.keys()])];

    // Quien ya no tiene nada pendiente: su recordatorio se resuelve solo.
    await this.repo.resolverSin(destino, TITULO, TITULO_ANTERIOR);
    if (destino.length === 0) return;

    const inicioDia = inicioDelDia(hoyISO(undefined, ahora));
    const minutos = Math.floor((ahora.getTime() - inicioDia.getTime()) / 60_000);
    const hora = [...HORAS_RECORDATORIO].reverse().find((h) => minutos >= h * 60);
    if (hora === undefined) return;
    const desdeHora = new Date(inicioDia.getTime() + hora * 3_600_000);

    for (const usuarioId of destino) {
      const mensaje = mensajeDe(total.get(usuarioId) ?? 0, viejas.get(usuarioId) ?? 0);
      const abierto = await this.repo.avisoAbierto(usuarioId, TITULO);
      if (!abierto) {
        await this.avisar([usuarioId], { tipo: 'retardo', titulo: TITULO, mensaje, ruta: RUTA });
      } else if (abierto.createdAt < desdeHora) {
        // Primera revisión de esta hora de recordatorio: el mismo aviso sube arriba; el celular suena solo a las 8:00.
        await this.repo.actualizarAviso(abierto.id, { mensaje, subir: true });
        if (hora === HORAS_RECORDATORIO[0]) this.notificar([usuarioId], { tipo: 'retardo', titulo: TITULO, mensaje, ruta: RUTA });
      } else if (mensaje !== abierto.mensaje) {
        // Ya se recordó en esta hora: solo se actualiza el total, sin subirlo ni sonar.
        await this.repo.actualizarAviso(abierto.id, { mensaje, subir: false });
      }
    }
  }
}
