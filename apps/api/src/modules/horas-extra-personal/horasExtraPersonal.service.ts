import {
  HORAS_ESCALAR_EXTRA,
  JORNADA_MAX_HORAS,
  PERMISOS,
  ROLES,
  TOLERANCIA_EXTRA_MIN,
  duracionExtra,
  trabajaEl,
  type EstadoHoraExtra,
  type HoraExtraPersonal,
  type HorasExtraPersonalQuery,
  type ResolverHoraExtraInput,
} from '@platinum/shared';
import { BaseService, HttpError, carteraDe, hoyISO, inicioDelDia, type AccionCtx, type AuditLogger, type AuthUser } from '../../core';
import { sinAvisos, type AvisarUsuarios } from '../avisos/avisar';
import { horaAMinutos } from '../checadas/tablero.calculo';
import type { HorasExtraPersonalPuerto } from './puerto';
import type { HoraExtraPersonalRow, HorasExtraPersonalRepository, PersonaConTurno } from './horasExtraPersonal.repository';

const MIN = 60_000;
const HORA = 3_600_000;
const RUTA = '/horas-extra-personal';
const PENDIENTES: EstadoHoraExtra[] = ['abierta', 'por_aprobar', 'sin_salida'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fechaCorta = (f: string) => `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1]}`;

/**
 * Horas extra del personal que checa en zonas (A-148). Quien lleva turno y sigue trabajando pasada la hora de salida de su
 * turno (más la tolerancia de los guardias) genera horas extra: se avisa a quien decide primero (de un supervisor, los
 * administradores; de un administrador o RH, RH; si no hay, el otro grupo) y, si no responde en 12 horas, sube a RH y a los
 * administradores. RH ve y resuelve todas. Quien no lleva turno no genera horas extra.
 */
export class HorasExtraPersonalService extends BaseService implements HorasExtraPersonalPuerto {
  constructor(
    private readonly repo: HorasExtraPersonalRepository,
    private readonly audit: AuditLogger,
    private readonly avisar: AvisarUsuarios = sinAvisos,
    private readonly ahora: () => Date = () => new Date(),
  ) {
    super();
  }

  /** Cuándo terminaba su turno ese día; null si no lleva turno, aún no lo tenía o ese día no le tocaba trabajar. */
  private finDeTurno(p: PersonaConTurno, entradaEn: Date): { fecha: string; fin: Date } | null {
    const turno = p.turno;
    if (!turno) return null;
    const fecha = hoyISO(undefined, entradaEn);
    if (p.turnoDesde && fecha < p.turnoDesde) return null;
    const patron = { tipo: 'fija' as const, horas: turno.horas, dias: turno.dias, horaInicio: turno.horaEntrada, horaFin: null, desde: p.turnoDesde ?? '2000-01-01', hasta: null };
    if (!trabajaEl(fecha, patron)) return null;
    return { fecha, fin: new Date(inicioDelDia(fecha).getTime() + (horaAMinutos(turno.horaEntrada) + turno.horas * 60) * MIN) };
  }

  /**
   * A quién le toca decidir primero (A-202, A-213): quien tenga `horas_extra.decidir` (el jefe de los supervisores) para las de un
   * supervisor, de otro administrador o de RH; RH nunca decide de primera línea ni las suyas. Solo si no hay nadie con ese permiso,
   * pasan a quien tenga `horas_extra.desatorar`. Si nadie responde en 12 horas, RH también puede decidirlas. Se mira el permiso, no el
   * rol: quien no lo tiene no recibe el aviso.
   */
  private async decisores(p: { id: number; rol: string }): Promise<number[]> {
    const a = await this.repo.conPermiso(PERMISOS.HORAS_EXTRA_DECIDIR, p.id);
    return a.length > 0 ? a : this.repo.conPermiso(PERMISOS.HORAS_EXTRA_DESATORAR, p.id);
  }

  private aHora(r: HoraExtraPersonalRow): HoraExtraPersonal {
    return {
      id: r.id,
      persona: { id: r.usuarioId, nombre: r.usuarioNombre, rol: r.usuarioRol },
      fecha: r.fecha,
      desde: r.desde.toISOString(),
      hasta: r.hasta?.toISOString() ?? null,
      minutos: r.minutos,
      estado: r.estado,
      resolucion: r.resueltoEn ? { por: r.resueltoPorNombre, en: r.resueltoEn.toISOString(), nota: r.notaResolucion } : null,
      creadaEn: r.createdAt.toISOString(),
    };
  }

  // ---------- Desde las checadas ----------

  /** Checó su salida: si fue después de la hora de salida de su turno (más la tolerancia), quedan horas extra por aprobar. */
  async alSalir({ entradaId, usuarioId, entradaEn, salida }: { entradaId: number; usuarioId: number; entradaEn: Date; salida: Date }) {
    const persona = await this.repo.persona(usuarioId);
    if (!persona) return;
    const turno = this.finDeTurno(persona, entradaEn);
    if (!turno) return;
    const minutos = Math.round((salida.getTime() - turno.fin.getTime()) / MIN);
    if (minutos <= TOLERANCIA_EXTRA_MIN) return;

    const previa = await this.repo.porEntrada(entradaId);
    let fila: HoraExtraPersonalRow;
    if (previa) {
      // Ya se había abierto (o marcado sin salida) mientras seguía en turno: ahora tiene su hora de fin.
      if (!PENDIENTES.includes(previa.estado) || previa.estado === 'por_aprobar') return;
      fila = await this.repo.actualizar(previa.id, { hasta: salida, minutos, estado: 'por_aprobar' });
    } else {
      fila = await this.repo.crear({ usuarioId, entradaId, fecha: turno.fecha, desde: turno.fin, hasta: salida, minutos, estado: 'por_aprobar' });
    }
    await this.avisar(await this.decisores(persona), {
      tipo: 'horas_extra',
      titulo: 'Horas extra por aprobar',
      mensaje: `${persona.nombre}: ${duracionExtra(minutos)} de horas extra por aprobar (${fechaCorta(fila.fecha)})`,
      ruta: RUTA,
    });
  }

  // ---------- Quien decide ----------

  private cartera(actor: AuthUser) {
    // Los administradores, RH y el super administrador ven todo (A-150); sin límite de cartera.
    return carteraDe(actor);
  }

  private puedeVer(r: HoraExtraPersonalRow, actor: AuthUser) {
    const c = this.cartera(actor);
    return c === undefined || r.propietarioId === c || r.usuarioId === c;
  }

  /** Solo decide quien tiene `horas_extra.decidir` y no es supervisor; RH solo las que ya subieron por 12 h sin respuesta (A-202). */
  async listar(_q: HorasExtraPersonalQuery, actor: AuthUser, soloEscaladas = false): Promise<HoraExtraPersonal[]> {
    if (actor.rol === ROLES.SUPERVISOR) return [];
    // Quien decide solo ve lo pendiente: el historial es del anexo del reporte.
    return (await this.repo.listar('por_aprobar', this.cartera(actor), soloEscaladas)).filter((r) => r.usuarioId !== actor.id).map((r) => this.aHora(r));
  }

  async resolver(id: number, input: ResolverHoraExtraInput, ctx: AccionCtx, actor: AuthUser, soloEscaladas = false): Promise<HoraExtraPersonal> {
    if (actor.rol === ROLES.SUPERVISOR) throw HttpError.forbidden('Las horas extra de supervisores y de oficina las decide un administrador');
    const r = await this.repo.findById(id);
    if (!r || !this.puedeVer(r, actor)) throw HttpError.notFound('Horas extra no encontradas');
    if (soloEscaladas && !r.escaladaEn) throw HttpError.forbidden('Todavía le toca decidir a un administrador');
    if (r.usuarioId === actor.id) throw HttpError.forbidden('No puedes resolver tus propias horas extra');
    const aprueba = input.decision === 'aprobar';
    if (aprueba && r.estado !== 'por_aprobar') throw HttpError.conflict('Solo se aprueban las horas extra que ya terminaron');
    if (!aprueba && !PENDIENTES.includes(r.estado)) throw HttpError.conflict('Estas horas extra ya se resolvieron');

    const nota = input.nota?.trim() || null;
    const nueva = await this.repo.actualizar(id, {
      estado: aprueba ? 'aprobada' : 'rechazada',
      resueltoPorId: ctx.actorId,
      resueltoEn: this.ahora(),
      notaResolucion: nota,
    });
    const t = r.minutos ? duracionExtra(r.minutos) : 'sin salida';
    await this.audit.registrarAccion(ctx, aprueba ? 'horas_extra_personal.aprobar' : 'horas_extra_personal.rechazar', 'horas_extra_personal', id, {
      persona: r.usuarioNombre,
      fecha: r.fecha,
      minutos: r.minutos,
      nota,
    });
    await this.avisar([r.usuarioId], {
      tipo: 'horas_extra',
      titulo: aprueba ? 'Horas extra aprobadas' : 'Horas extra rechazadas',
      mensaje: aprueba
        ? `Tus horas extra del ${fechaCorta(r.fecha)} (${t}) fueron aprobadas`
        : `Tus horas extra del ${fechaCorta(r.fecha)} fueron rechazadas${nota ? `: ${nota}` : ''}`,
      ruta: '/checar',
    });
    // RH se entera de cada decisión (quién decidió y el motivo), sin botón: lo revisa en el anexo del reporte (A-205).
    const rh = (await this.repo.conPermiso(PERMISOS.INFORMES_TIEMPO_EXTRA, r.usuarioId)).filter((u) => u !== ctx.actorId);
    await this.avisar(rh, {
      tipo: 'horas_extra',
      titulo: `Para tu información: horas extra ${aprueba ? 'aprobadas' : 'rechazadas'}`,
      mensaje: `${nueva.resueltoPorNombre ?? 'Un administrador'} ${aprueba ? 'aprobó' : 'rechazó'} ${t} de horas extra de ${r.usuarioNombre} (${fechaCorta(r.fecha)})${nota ? `. Motivo: ${nota}` : ''}`,
      ruta: null,
    });
    return this.aHora(nueva);
  }

  // ---------- Vigilancia del servidor (cada minuto) ----------

  async revisar() {
    const ahora = this.ahora();

    // 1. Sigue en turno pasada su hora de salida (más la tolerancia): se abre el registro y se avisa a quien decide.
    const abiertas = await this.repo.entradasSinSalida(new Date(ahora.getTime() - JORNADA_MAX_HORAS * HORA));
    for (const e of abiertas) {
      try {
        const turno = this.finDeTurno(e.persona, e.registradaEn);
        if (!turno || ahora.getTime() < turno.fin.getTime() + TOLERANCIA_EXTRA_MIN * MIN) continue;
        if (await this.repo.porEntrada(e.entradaId)) continue;
        await this.repo.crear({ usuarioId: e.persona.id, entradaId: e.entradaId, fecha: turno.fecha, desde: turno.fin, hasta: null, minutos: null, estado: 'abierta' });
        await this.avisar(await this.decisores(e.persona), {
          tipo: 'horas_extra',
          titulo: 'Sigue en turno pasada su hora de salida',
          mensaje: `${e.persona.nombre} sigue en turno pasada su hora de salida del ${fechaCorta(turno.fecha)}: serán horas extra por aprobar`,
          ruta: RUTA,
        });
      } catch (err) {
        console.error('[horas extra del personal] No se pudo abrir el registro', e.entradaId, err);
      }
    }

    // 2. Se pasó del límite sin checar su salida: queda "sin salida".
    for (const r of await this.repo.abiertas()) {
      if (!r.entradaEn || ahora.getTime() - r.entradaEn.getTime() < JORNADA_MAX_HORAS * HORA) continue;
      await this.repo.actualizar(r.id, { estado: 'sin_salida' });
      const persona = await this.repo.persona(r.usuarioId);
      await this.avisar(await this.decisores({ id: r.usuarioId, rol: r.usuarioRol }), {
        tipo: 'horas_extra',
        titulo: 'Horas extra sin salida',
        mensaje: `${persona?.nombre ?? r.usuarioNombre} no checó su salida del ${fechaCorta(r.fecha)}: revisa con la persona`,
        ruta: RUTA,
      });
    }

    // 3. Nadie responde: el aviso sube a RH y a los administradores.
    for (const r of await this.repo.sinResponder(new Date(ahora.getTime() - HORAS_ESCALAR_EXTRA * HORA))) {
      const destino = [...new Set([...(await this.repo.conPermiso(PERMISOS.HORAS_EXTRA_DESATORAR, r.usuarioId)), ...(await this.repo.conPermiso(PERMISOS.HORAS_EXTRA_DECIDIR, r.usuarioId))])];
      await this.avisar(destino, {
        tipo: 'horas_extra',
        titulo: 'Horas extra sin respuesta',
        mensaje: `${r.usuarioNombre}: horas extra del ${fechaCorta(r.fecha)} llevan más de ${HORAS_ESCALAR_EXTRA} h sin respuesta`,
        ruta: RUTA,
      });
      await this.repo.actualizar(r.id, { escaladaEn: ahora });
    }
  }
}
