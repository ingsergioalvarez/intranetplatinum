import {
  ESTATUS_REPORTE_LABEL,
  ROLES,
  PRIORIDAD_REPORTE_LABEL,
  avisaACliente,
  avisaASupervisor,
  resolverDestino,
  type EstatusReporte,
  type ReporteDetalle,
} from '@platinum/shared';
import type { AvisosRepository } from './avisos.repository';

/** Datos del reporte que usan los avisos. */
type ReporteAviso = Pick<ReporteDetalle, 'id' | 'folio' | 'titulo' | 'prioridad' | 'sitio' | 'cliente' | 'creadoPor'> &
  Partial<Pick<ReporteDetalle, 'creadoPorRol' | 'categoria'>>;

/**
 * Lo que levanta el C2, o lo que se reporta en una categoría solo del C2 (A-98), es interno: solo lo ven supervisor y
 * admin. No se avisa a los guardias del sitio ni al cliente.
 */
const esInterno = (r: ReporteAviso) => r.creadoPorRol === ROLES.C2 || r.categoria?.ambito === 'c2';

/**
 * Decide a quién avisar de lo que pasa con un reporte (D-016) y lo registra.
 * Nunca debe romper la operación del reporte: los errores se registran en consola.
 */
export interface NotificadorReportes {
  reporteCreado(reporte: ReporteAviso, actorId: number): Promise<void>;
  estatusCambiado(reporte: ReporteAviso, nuevo: EstatusReporte, actorId: number): Promise<void>;
  comentarioAgregado(reporte: ReporteAviso, actorId: number, actorNombre: string): Promise<void>;
}

/** Sin avisos (pruebas o cuando no se inyecta). */
export const notificadorNulo: NotificadorReportes = {
  reporteCreado: async () => undefined,
  estatusCambiado: async () => undefined,
  comentarioAgregado: async () => undefined,
};

export class NotificadorAvisos implements NotificadorReportes {
  constructor(private readonly repo: AvisosRepository) {}

  async reporteCreado(r: ReporteAviso, actorId: number) {
    await this.seguro('reporteCreado', async () => {
      if (esInterno(r)) {
        const internos = new Set([...(await this.repo.supervisores(r.sitio.id)), ...(await this.repo.administradoresDelSitio(r.sitio.id))]);
        internos.delete(actorId);
        if (internos.size > 0) {
          await this.repo.crear([...internos], {
            tipo: 'reporte_nuevo',
            titulo: `Reporte del C2 · ${PRIORIDAD_REPORTE_LABEL[r.prioridad]}`,
            reporteId: r.id,
            mensaje: `${r.folio} · ${PRIORIDAD_REPORTE_LABEL[r.prioridad]}: ${r.titulo} (${r.sitio.nombre}, ${r.cliente.nombreComercial})`,
          });
        }
        return;
      }
      const destino = resolverDestino(await this.repo.reglasDelCliente(r.cliente.id), r.prioridad);
      const hoy = new Date().toISOString().slice(0, 10);
      const guardiasSitio = await this.repo.guardiasDelSitio(r.sitio.id, hoy);
      const destinatarios = new Set<number>();

      if (avisaASupervisor(destino)) {
        for (const sup of await this.repo.supervisores(r.sitio.id)) destinatarios.add(sup);
      }
      // Notifica también a los compañeros asignados a este sitio
      for (const g of guardiasSitio) destinatarios.add(g);
      // Notifica a los usuarios del portal del cliente
      if (avisaACliente(destino)) {
        for (const c of await this.repo.usuariosDelCliente(r.cliente.id)) destinatarios.add(c);
      }

      destinatarios.delete(actorId);

      if (destinatarios.size > 0) {
        await this.repo.crear(Array.from(destinatarios), {
          tipo: 'reporte_nuevo',
          titulo: `Reporte nuevo · ${PRIORIDAD_REPORTE_LABEL[r.prioridad]}`,
          reporteId: r.id,
          mensaje: `${r.folio} · ${PRIORIDAD_REPORTE_LABEL[r.prioridad]}: ${r.titulo} (${r.sitio.nombre}, ${r.cliente.nombreComercial})`,
        });
      }

      // El correo sale cuando haya SMTP (F3-07); mientras, queda en cola.
      if (avisaACliente(destino)) await this.repo.encolarCorreosCliente(r.id, r.cliente.id);
    });
  }

  async estatusCambiado(r: ReporteAviso, nuevo: EstatusReporte, actorId: number) {
    await this.seguro('estatusCambiado', async () => {
      const clientes = esInterno(r) ? [] : await this.repo.usuariosDelCliente(r.cliente.id);
      const destinatarios = [...new Set([r.creadoPor.id, ...clientes])];
      await this.repo.crear(this.sin(destinatarios, actorId), {
        tipo: 'reporte_estatus',
        titulo: `Reporte actualizado: ${ESTATUS_REPORTE_LABEL[nuevo]}`,
        reporteId: r.id,
        mensaje: `${r.folio} ahora está "${ESTATUS_REPORTE_LABEL[nuevo]}": ${r.titulo}`,
      });
    });
  }

  /** Comentario sin cambio de estatus: avisa a supervisores, a quien reportó y a usuarios del cliente (salvo al autor). */
  async comentarioAgregado(r: ReporteAviso, actorId: number, actorNombre: string) {
    await this.seguro('comentarioAgregado', async () => {
      const interno = esInterno(r);
      const destino = resolverDestino(await this.repo.reglasDelCliente(r.cliente.id), r.prioridad);
      const supervisores = interno || avisaASupervisor(destino) ? await this.repo.supervisores(r.sitio.id) : [];
      const clientes = interno ? [] : await this.repo.usuariosDelCliente(r.cliente.id);
      const destinatarios = [...new Set([...supervisores, r.creadoPor.id, ...clientes])];
      await this.repo.crear(this.sin(destinatarios, actorId), {
        tipo: 'reporte_comentario',
        titulo: 'Nuevo comentario en un reporte',
        reporteId: r.id,
        mensaje: `${actorNombre} comentó en ${r.folio}: ${r.titulo}`,
      });
    });
  }

  private sin(ids: number[], actorId: number) {
    return ids.filter((id) => id !== actorId);
  }

  private async seguro(evento: string, fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (err) {
      console.error(`[avisos] No se pudo registrar ${evento}`, err);
    }
  }
}
