import {
  DIAS_ALERTAS_ROSTRO,
  TIPOS_ALERTA_ROSTRO,
  type AlertaRostroChecada,
  type AlertaRostroPersona,
  type AlertasRostroQuery,
  type DetalleAlertasRostro,
  type ListaAlertasRostro,
  type PersonaAlertaRostro,
} from '@platinum/shared';
import { AuditLogger, HttpError, firmarArchivo, type RequestContext } from '../../core';
import type { AlertasRostroRepository, ChecadaConAlerta, PersonaBasica, PuntajePantalla } from './alertas-rostro.repository';

const DIA_MS = 24 * 60 * 60 * 1000;
/** El puntaje del detector se guarda en la auditoría al mismo tiempo que la checada: se liga por cercanía en el tiempo. */
const VENTANA_PUNTAJE_MS = 2 * 60 * 1000;

/**
 * Alertas de rostro para Recursos Humanos (A-195): quién tiene checadas con «Verificación baja» o «Posible pantalla» sin revisar
 * (últimos 30 días), con sus fotos. «Marcar revisadas» no borra nada: guarda quién y cuándo en la auditoría y desde entonces solo
 * cuentan las alertas nuevas de esa persona.
 */
export class AlertasRostroService {
  constructor(
    private readonly repo: AlertasRostroRepository,
    private readonly audit: AuditLogger,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  private desde() {
    return new Date(this.ahora().getTime() - DIAS_ALERTAS_ROSTRO * DIA_MS);
  }

  private persona(p: PersonaBasica): PersonaAlertaRostro {
    return { id: p.id, nombre: p.nombre, rol: p.rol, foto: p.fotoClave ? firmarArchivo(p.fotoClave) : null };
  }

  /** Las checadas con alerta sin revisar de cada persona (lo anterior a su última revisión ya no cuenta). */
  private async sinRevisar(filas: ChecadaConAlerta[]) {
    const ids = [...new Set(filas.map((f) => f.usuarioId))];
    const [personas, revisiones] = await Promise.all([this.repo.personas(ids), this.repo.ultimasRevisiones(ids)]);
    const vigentes = filas.filter((f) => {
      const p = personas.get(f.usuarioId);
      if (!p?.activo) return false;
      const r = revisiones.get(f.usuarioId);
      return !r || f.registradaEn.getTime() > r.fecha.getTime();
    });
    return { vigentes, personas, revisiones };
  }

  async lista(query: AlertasRostroQuery): Promise<ListaAlertasRostro> {
    const { vigentes, personas } = await this.sinRevisar(await this.repo.checadasConAlerta(this.desde()));
    const porPersona = new Map<number, ChecadaConAlerta[]>();
    for (const f of vigentes) porPersona.set(f.usuarioId, [...(porPersona.get(f.usuarioId) ?? []), f]);

    const q = query.q?.toLocaleLowerCase('es');
    const todas: AlertaRostroPersona[] = [];
    for (const [id, filas] of porPersona) {
      const p = personas.get(id)!;
      const porTipo = Object.fromEntries(TIPOS_ALERTA_ROSTRO.map((t) => [t, filas.filter((f) => f.alertas.includes(t)).length])) as AlertaRostroPersona['porTipo'];
      todas.push({
        usuario: this.persona(p),
        total: filas.reduce((n, f) => n + f.alertas.length, 0),
        porTipo,
        ultima: filas[0].registradaEn.toISOString(),
      });
    }
    const items = todas
      .filter((i) => !query.tipo || i.porTipo[query.tipo] > 0)
      .filter((i) => !query.rol || i.usuario.rol === query.rol)
      .filter((i) => !q || i.usuario.nombre.toLocaleLowerCase('es').includes(q))
      .sort((a, b) => b.ultima.localeCompare(a.ultima));
    return { items, personas: todas.length, dias: DIAS_ALERTAS_ROSTRO };
  }

  async detalle(usuarioId: number): Promise<DetalleAlertasRostro> {
    const filas = await this.repo.checadasConAlerta(this.desde(), usuarioId);
    const { vigentes, personas, revisiones } = await this.sinRevisar(filas);
    const p = personas.get(usuarioId) ?? (await this.repo.personas([usuarioId])).get(usuarioId);
    if (!p) throw HttpError.notFound('Persona no encontrada');
    const puntajes = await this.repo.puntajes([usuarioId], this.desde());
    const r = revisiones.get(usuarioId) ?? (await this.repo.ultimasRevisiones([usuarioId])).get(usuarioId);
    return {
      usuario: this.persona(p),
      checadas: vigentes.map((f) => this.checada(f, puntajes)),
      revisadaEn: r ? r.fecha.toISOString() : null,
      revisadaPor: r?.porNombre ?? null,
    };
  }

  private checada(f: ChecadaConAlerta, puntajes: PuntajePantalla[]): AlertaRostroChecada {
    const cerca = f.alertas.includes('posible_pantalla')
      ? puntajes
          .filter((x) => x.usuarioId === f.usuarioId && Math.abs(x.fecha.getTime() - f.registradaEn.getTime()) <= VENTANA_PUNTAJE_MS)
          .sort((a, b) => Math.abs(a.fecha.getTime() - f.registradaEn.getTime()) - Math.abs(b.fecha.getTime() - f.registradaEn.getTime()))[0]
      : undefined;
    return {
      id: f.id,
      origen: f.origen,
      tipo: f.tipo,
      registradaEn: f.registradaEn.toISOString(),
      alertas: f.alertas,
      foto: f.fotoClave ? firmarArchivo(f.fotoClave) : null,
      lugar: f.lugar,
      puntaje: cerca ? Math.round(cerca.vida * 1000) / 1000 : null,
    };
  }

  /** RH marca como revisadas las alertas de una persona: desde ahora solo cuentan las nuevas. Queda quién y cuándo. */
  async marcarRevisadas(usuarioId: number, actorId: number, ctx: RequestContext): Promise<void> {
    const p = (await this.repo.personas([usuarioId])).get(usuarioId);
    if (!p) throw HttpError.notFound('Persona no encontrada');
    const hasta = this.ahora();
    await this.audit.registrar({
      usuarioId: actorId,
      accion: 'asistencia.alertas_revisadas',
      entidad: 'usuarios',
      entidadId: usuarioId,
      datos: { hasta: hasta.toISOString() },
      ...ctx,
    });
  }
}
