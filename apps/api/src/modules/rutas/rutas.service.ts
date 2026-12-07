import { createHash } from 'node:crypto';
import {
  DIAS_SEMANA_RUTA,
  MOTIVO_RECHAZO_LLEGADA_LABEL,
  MOTIVO_VISITA_EXTRA_LABEL,
  PRECISION_GPS_MAX_M,
  distanciaMetros,
  sitiosDelDia,
  sumarDias,
  type AdvertenciaLlegada,
  type AjusteRuta,
  type CeldaCumplimiento,
  type CopiarPlanData,
  type CumplimientoRutas,
  type FilaCumplimiento,
  type DiaDeRuta,
  type FilaSemana,
  type LlegadaCreateData,
  type LlegadaDetalle,
  type LlegadaPorRevisar,
  type MiRuta,
  type MotivoRechazoLlegada,
  type MotivoSinVerificar,
  type MotivoVisitaExtra,
  type PanelRutas,
  type PasarDiaData,
  type PersonaRuta,
  type PlanSemana,
  type PlanSitioData,
  type RevisarLlegadaData,
  type RevisionLlegada,
  type SitioCercano,
  type SitioPlan,
  type SitioRuta,
  type SitioVisita,
  type VisitaExtraCreateData,
  type VisitaExtraDetalle,
} from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, detectarImagen, firmarArchivo, hoyISO, type AccionCtx, type RequestContext, type StorageService } from '../../core';
import type { AvisarUsuarios } from '../avisos/avisar';
import { advertenciasDe, sinVerificar30 } from './advertencias';
import type { LlegadaFila, RutasRepository } from './rutas.repository';

const nombreDia = (n: number) => DIAS_SEMANA_RUTA[n] ?? '';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** «2026-12-02» → «2 de diciembre». */
const fechaTexto = (f: string) => `${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1] ?? ''}`;

/** «A, B y 2 más». */
const lista = (nombres: string[], max = 3) => (nombres.length <= max ? nombres.join(', ') : `${nombres.slice(0, max).join(', ')} y ${nombres.length - max} más`);

/** Cambios de la ruta de una persona que se juntan en un solo aviso. */
interface CambiosDeRuta {
  /** Cuántos sitios tenía en su semana antes del primer cambio. */
  antes: number;
  agregados: string[];
  quitados: string[];
  timer?: ReturnType<typeof setTimeout>;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** El motivo del rechazo, ya en texto. */
function textoRechazo(l: LlegadaFila): string | null {
  if (l.revision !== 'rechazada' || !l.revisionMotivo) return null;
  if (l.revisionMotivo === 'otro') return l.revisionTexto ?? 'Otro';
  return MOTIVO_RECHAZO_LLEGADA_LABEL[l.revisionMotivo as MotivoRechazoLlegada] ?? l.revisionMotivo;
}

/** Una llegada con lo que necesita ver el jefe: dónde marcó, cómo y qué se decidió. */
function detalleDe(l: LlegadaFila, nombres: Map<number, string>, advertencias?: Map<number, AdvertenciaLlegada[]>): LlegadaDetalle {
  return {
    id: l.id,
    sitioId: l.sitioId,
    llegadaEn: l.registradaEn.toISOString(),
    foto: l.fotoClave ? firmarArchivo(l.fotoClave) : null,
    verificacion: l.verificacion,
    motivoSinVerificar: l.motivoSinVerificar as MotivoSinVerificar | null,
    distanciaM: l.distanciaM,
    lat: l.lat,
    lng: l.lng,
    precisionM: l.precisionM,
    ubicacionOrigen: l.ubicacionOrigen === 'gps' || l.ubicacionOrigen === 'ultima' ? l.ubicacionOrigen : null,
    ubicacionEn: iso(l.ubicacionEn),
    sinConexionDesde: iso(l.sinConexionDesde),
    revision: l.revision as RevisionLlegada | null,
    revisadaPor: l.revisadaPorId ? (nombres.get(l.revisadaPorId) ?? null) : null,
    revisadaEn: iso(l.revisadaEn),
    revisionMotivo: textoRechazo(l),
    ...(advertencias ? { advertencias: advertencias.get(l.id) ?? [] } : {}),
  };
}

/** La llegada vigente de cada sitio: la más reciente (una rechazada puede marcarse otra vez). */
function vigentePorSitio(llegadas: LlegadaFila[]): Map<number, LlegadaFila> {
  const m = new Map<number, LlegadaFila>();
  const ordenadas = llegadas.filter((l) => l.tipo === 'ruta').sort((a, b) => a.registradaEn.getTime() - b.registradaEn.getTime() || a.id - b.id);
  for (const l of ordenadas) m.set(l.sitioId, l);
  return m;
}

/** Qué se encontró al comparar la marca con el sitio. */
interface Veredicto {
  verificacion: 'verificada' | 'sin_verificar';
  motivo: MotivoSinVerificar | null;
  distanciaM: number | null;
}

/** Cómo se dice en un aviso lo que pasó con la ubicación. */
function textoDelVeredicto(v: Veredicto): string {
  const d = v.distanciaM;
  switch (v.motivo) {
    case 'fuera_de_radio':
      return `estaba a ${d} m del sitio`;
    case 'sin_ubicacion':
      return 'no había ubicación';
    case 'gps_impreciso':
      return `GPS impreciso, a ${d} m`;
    case 'ubicacion_antigua':
      return `con la última ubicación conocida, a ${d} m`;
    case 'sitio_sin_ubicacion':
      return 'el sitio no tiene ubicación registrada';
    default:
      return '';
  }
}

/** Los cambios seguidos a la ruta de alguien (por ejemplo, armarla sitio por sitio) llegan como un solo aviso. */
const VENTANA_AVISO_MS = 60_000;

/** Una foto subida (multer en memoria). */
interface ArchivoSubido {
  buffer: Buffer;
}

/** Una marca hecha sin conexión se acepta si su hora estimada no es futura ni de hace más de 72 horas. */
const HORAS_MAX_SIN_CONEXION = 72;

/**
 * Planeación de rutas (A-131): la semana tipo de cada persona que recorre sitios (qué sitios le tocan cada día de la
 * semana), el panel del día y «pasar un día a otro». Y las llegadas (A-132): «Mi ruta» de hoy, marcar la llegada a cada
 * sitio con foto y la visita extra. Quien planea tiene `rutas.gestionar`; quien recorre, `rutas.hacer`.
 */
export class RutasService extends BaseService {
  constructor(
    private readonly repo: RutasRepository,
    private readonly audit: AuditLogger,
    private readonly storage: StorageService,
    private readonly avisar: AvisarUsuarios,
    private readonly admins: () => Promise<number[]>,
    private readonly ahora: () => Date = () => new Date(),
    /** Cuánto se esperan los cambios de ruta para juntarlos en un aviso; 0 = avisar de inmediato (pruebas). */
    private readonly ventanaAvisoMs: number = VENTANA_AVISO_MS,
  ) {
    super();
  }

  private readonly cambiosPendientes = new Map<number, CambiosDeRuta>();

  /**
   * Anota un cambio en la ruta de una persona para avisarle (A-159). No se avisa a quien hizo el cambio sobre su propia ruta, y
   * los cambios seguidos se juntan en un solo aviso. Nunca rompe la operación que lo origina.
   */
  private async anotarCambio(usuarioId: number, actorId: number | null | undefined, antes: number, cambio: { agrega?: string[]; quita?: string[] }): Promise<void> {
    if (actorId === usuarioId) return;
    const c = this.cambiosPendientes.get(usuarioId) ?? { antes, agregados: [], quitados: [] };
    c.agregados.push(...(cambio.agrega ?? []));
    c.quitados.push(...(cambio.quita ?? []));
    this.cambiosPendientes.set(usuarioId, c);
    if (this.ventanaAvisoMs <= 0) return this.vaciarCambios(usuarioId);
    if (!c.timer) {
      c.timer = setTimeout(() => void this.vaciarCambios(usuarioId), this.ventanaAvisoMs);
      c.timer.unref?.();
    }
  }

  private async vaciarCambios(usuarioId: number) {
    const c = this.cambiosPendientes.get(usuarioId);
    if (!c) return;
    this.cambiosPendientes.delete(usuarioId);
    if (c.timer) clearTimeout(c.timer);
    try {
      const ahora = (await this.repo.plan(usuarioId)).length;
      let titulo: string;
      let mensaje: string;
      if (c.antes === 0 && ahora > 0) {
        titulo = 'Te asignaron una ruta';
        mensaje = `Tienes ${ahora} ${ahora === 1 ? 'sitio' : 'sitios'} en tu semana: ${lista(c.agregados)}.`;
      } else if (ahora === 0 && c.antes > 0) {
        titulo = 'Te quitaron tu ruta';
        mensaje = 'Ya no tienes sitios en tu ruta.';
      } else if (c.agregados.length > 0 && c.quitados.length > 0) {
        titulo = 'Cambió tu ruta';
        mensaje = `Agregaron ${lista(c.agregados)}; quitaron ${lista(c.quitados)}.`;
      } else if (c.quitados.length > 0) {
        titulo = c.quitados.length === 1 ? 'Te quitaron un sitio' : 'Te quitaron sitios';
        mensaje = `Quitaron de tu ruta: ${lista(c.quitados)}.`;
      } else if (c.agregados.length > 0) {
        titulo = c.agregados.length === 1 ? 'Te agregaron un sitio' : 'Te agregaron sitios';
        mensaje = `Agregaron a tu ruta: ${lista(c.agregados)}.`;
      } else {
        return;
      }
      await this.avisar([usuarioId], { tipo: 'ruta', titulo, mensaje, ruta: '/mi-ruta' });
    } catch (err) {
      console.error('[rutas] No se pudo avisar el cambio de ruta', err);
    }
  }

  private async personaOError(id: number) {
    const p = await this.repo.persona(id);
    if (!p) throw HttpError.notFound('Persona no encontrada');
    return p;
  }

  private async sitioOError(id: number) {
    const s = await this.repo.sitio(id);
    if (!s) throw HttpError.notFound('Sitio no encontrado');
    return s;
  }

  async personas(): Promise<PersonaRuta[]> {
    const [personas, plan] = await Promise.all([this.repo.personas(), this.repo.plan()]);
    const conteo = new Map<number, number>();
    for (const p of plan) conteo.set(p.supervisorId, (conteo.get(p.supervisorId) ?? 0) + 1);
    return personas.map((p) => ({ ...p, sitiosAsignados: conteo.get(p.id) ?? 0 }));
  }

  sitios(): Promise<SitioRuta[]> {
    return this.repo.sitios();
  }

  /** La tabla «Semana» del panel: cuántos sitios tiene cada persona cada día de la semana tipo. */
  async semana(): Promise<FilaSemana[]> {
    const [personas, plan] = await Promise.all([this.repo.personas(), this.repo.plan()]);
    return personas.map((p) => {
      const dias = Array.from({ length: 7 }, () => 0);
      for (const f of plan) if (f.supervisorId === p.id && f.diaSemana >= 1 && f.diaSemana <= 7) dias[f.diaSemana - 1]! += 1;
      return { supervisorId: p.id, nombre: p.nombre, rol: p.rol, dias, total: dias.reduce((a, b) => a + b, 0) };
    });
  }

  /** La semana tipo de alguien, de lunes (0) a domingo (6). */
  async plan(supervisorId: number): Promise<PlanSemana> {
    await this.personaOError(supervisorId);
    const [filas, sitios] = await Promise.all([this.repo.plan(supervisorId), this.repo.sitios()]);
    const porId = new Map(sitios.map((s) => [s.id, s]));
    const dias: SitioPlan[][] = Array.from({ length: 7 }, () => []);
    for (const f of filas) {
      const s = porId.get(f.sitioId);
      if (!s) continue; // sitio dado de baja: ya no se recorre
      dias[f.diaSemana - 1]?.push({ id: f.id, sitioId: f.sitioId, nombre: s.nombre, cliente: s.cliente, nota: f.nota, orden: f.orden, lat: s.lat, lng: s.lng });
    }
    for (const d of dias) d.sort((a, b) => a.orden - b.orden || a.id - b.id);
    return { supervisorId, dias };
  }

  async agregarAlPlan(data: PlanSitioData, ctx: AccionCtx): Promise<PlanSemana> {
    const persona = await this.personaOError(data.supervisorId);
    const sitio = await this.sitioOError(data.sitioId);
    const filas = await this.repo.plan(data.supervisorId);
    const delDia = filas.filter((f) => f.diaSemana === data.diaSemana);
    if (delDia.some((f) => f.sitioId === data.sitioId)) throw HttpError.conflict(`Ese sitio ya está en el ${nombreDia(data.diaSemana)}`);
    const antes = filas.length;
    const nueva = await this.repo.agregarAlPlan({
      supervisorId: data.supervisorId,
      diaSemana: data.diaSemana,
      sitioId: data.sitioId,
      orden: delDia.reduce((m, f) => Math.max(m, f.orden), 0) + 1,
      nota: data.nota,
      creadoPorId: ctx.actorId ?? null,
    });
    await this.audit.registrarAccion(ctx, 'rutas.plan_agregar', 'ruta_sitios', nueva.id, {
      persona: persona.nombre,
      sitio: sitio.nombre,
      dia: nombreDia(data.diaSemana),
      nota: data.nota,
    });
    await this.anotarCambio(data.supervisorId, ctx.actorId, antes, { agrega: [`${sitio.nombre} (${nombreDia(data.diaSemana)})`] });
    return this.plan(data.supervisorId);
  }

  private async filaOError(id: number) {
    const f = await this.repo.planFila(id);
    if (!f) throw HttpError.notFound('Ese sitio ya no está en la ruta');
    return f;
  }

  async quitarDelPlan(id: number, ctx: AccionCtx): Promise<PlanSemana> {
    const fila = await this.filaOError(id);
    const persona = await this.repo.persona(fila.supervisorId);
    const sitio = await this.repo.sitio(fila.sitioId);
    const antes = (await this.repo.plan(fila.supervisorId)).length;
    await this.repo.quitarDelPlan(id);
    await this.audit.registrarAccion(ctx, 'rutas.plan_quitar', 'ruta_sitios', id, {
      persona: persona?.nombre,
      sitio: sitio?.nombre,
      dia: nombreDia(fila.diaSemana),
    });
    await this.anotarCambio(fila.supervisorId, ctx.actorId, antes, { quita: [`${sitio?.nombre ?? 'Un sitio'} (${nombreDia(fila.diaSemana)})`] });
    return this.plan(fila.supervisorId);
  }

  async notaDelPlan(id: number, nota: string | null, ctx: AccionCtx): Promise<PlanSemana> {
    const fila = await this.filaOError(id);
    if (fila.nota !== nota) {
      const sitio = await this.repo.sitio(fila.sitioId);
      await this.repo.notaDelPlan(id, nota);
      await this.audit.registrarAccion(ctx, 'rutas.plan_nota', 'ruta_sitios', id, { sitio: sitio?.nombre, dia: nombreDia(fila.diaSemana), antes: fila.nota, despues: nota });
    }
    return this.plan(fila.supervisorId);
  }

  /** Sube o baja un sitio en la lista de su día (el orden es solo orientativo). */
  async moverEnPlan(id: number, direccion: 'arriba' | 'abajo', ctx: AccionCtx): Promise<PlanSemana> {
    const fila = await this.filaOError(id);
    const delDia = (await this.repo.plan(fila.supervisorId))
      .filter((f) => f.diaSemana === fila.diaSemana)
      .sort((a, b) => a.orden - b.orden || a.id - b.id);
    const i = delDia.findIndex((f) => f.id === id);
    const j = direccion === 'arriba' ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < delDia.length) {
      // Se renumera todo el día para que el orden quede limpio aunque hubiera empates.
      const nuevo = [...delDia];
      [nuevo[i], nuevo[j]] = [nuevo[j]!, nuevo[i]!];
      await this.repo.reordenarPlan(nuevo.map((f, k) => ({ id: f.id, orden: k + 1 })));
      const sitio = await this.repo.sitio(fila.sitioId);
      await this.audit.registrarAccion(ctx, 'rutas.plan_mover', 'ruta_sitios', id, { sitio: sitio?.nombre, dia: nombreDia(fila.diaSemana), direccion });
    }
    return this.plan(fila.supervisorId);
  }

  /** Copia la semana tipo de una persona a otra: solo agrega lo que a la otra le falte, no borra nada. */
  async copiarPlan(data: CopiarPlanData, ctx: AccionCtx): Promise<{ agregados: number; plan: PlanSemana }> {
    const de = await this.personaOError(data.desdeSupervisorId);
    const a = await this.personaOError(data.haciaSupervisorId);
    const origen = await this.repo.plan(data.desdeSupervisorId);
    if (origen.length === 0) throw HttpError.badRequest(`${de.nombre} todavía no tiene ruta que copiar`);
    const destino = await this.repo.plan(data.haciaSupervisorId);
    const yaTiene = new Set(destino.map((f) => `${f.diaSemana}:${f.sitioId}`));
    const siguiente = new Map<number, number>();
    for (const f of destino) siguiente.set(f.diaSemana, Math.max(siguiente.get(f.diaSemana) ?? 0, f.orden));
    let agregados = 0;
    const sitiosPorId = new Map((await this.repo.sitios()).map((x) => [x.id, x.nombre]));
    const nuevos: string[] = [];
    for (const f of [...origen].sort((x, y) => x.diaSemana - y.diaSemana || x.orden - y.orden || x.id - y.id)) {
      if (yaTiene.has(`${f.diaSemana}:${f.sitioId}`)) continue;
      const orden = (siguiente.get(f.diaSemana) ?? 0) + 1;
      siguiente.set(f.diaSemana, orden);
      await this.repo.agregarAlPlan({ supervisorId: data.haciaSupervisorId, diaSemana: f.diaSemana, sitioId: f.sitioId, orden, nota: f.nota, creadoPorId: ctx.actorId ?? null });
      agregados += 1;
      nuevos.push(`${sitiosPorId.get(f.sitioId) ?? 'Un sitio'} (${nombreDia(f.diaSemana)})`);
    }
    if (nuevos.length > 0) await this.anotarCambio(data.haciaSupervisorId, ctx.actorId, destino.length, { agrega: nuevos });
    await this.audit.registrarAccion(ctx, 'rutas.plan_copiar', 'usuarios', data.haciaSupervisorId, { de: de.nombre, a: a.nombre, agregados });
    return { agregados, plan: await this.plan(data.haciaSupervisorId) };
  }

  /**
   * El cumplimiento de las rutas (A-133): por persona y día, los sitios que le tocaban contra los que cuentan como visitados
   * (llegada verificada o aceptada por el jefe). Los días futuros no se cuentan.
   */
  async cumplimiento(desde: string, hasta: string, supervisorId?: number): Promise<CumplimientoRutas> {
    const hoy = hoyISO(undefined, this.ahora());
    const ultimo = hasta < hoy ? hasta : hoy;
    const vacio: CumplimientoRutas = { desde, hasta: ultimo, filas: [], planeados: 0, cumplidos: 0, porRevisar: 0 };
    if (desde > ultimo) return vacio;
    const [personas, plan, ajustes, sitios, todas] = await Promise.all([
      this.repo.personas(),
      this.repo.plan(),
      this.repo.ajustes(desde, ultimo),
      this.repo.sitios(),
      this.repo.llegadasDesde(desde),
    ]);
    const llegadas = todas.filter((l) => l.fecha <= ultimo);
    const vivos = new Set(sitios.map((s) => s.id));
    const fechas: string[] = [];
    for (let f = desde; f <= ultimo; f = sumarDias(f, 1)) fechas.push(f);

    const filas: FilaCumplimiento[] = [];
    for (const p of personas.filter((x) => !supervisorId || x.id === supervisorId)) {
      const mias = llegadas.filter((l) => l.usuarioId === p.id);
      const dias: CeldaCumplimiento[] = [];
      for (const fecha of fechas) {
        const delDia = mias.filter((l) => l.fecha === fecha);
        const toca = sitiosDelDia(fecha, p.id, plan, ajustes).filter((s) => vivos.has(s.sitioId));
        const hechas = vigentePorSitio(delDia);
        const cumplidos = toca.filter((s) => {
          const l = hechas.get(s.sitioId);
          return !!l && l.revision !== 'rechazada' && (l.verificacion === 'verificada' || l.revision === 'aceptada');
        }).length;
        const porRevisar = toca.filter((s) => hechas.get(s.sitioId)?.revision === 'pendiente').length;
        const extras = delDia.filter((l) => l.tipo === 'extra').length;
        if (toca.length > 0 || extras > 0) dias.push({ fecha, total: toca.length, cumplidos, porRevisar, extras });
      }
      if (dias.length === 0) continue;
      filas.push({
        supervisorId: p.id,
        nombre: p.nombre,
        dias,
        planeados: dias.reduce((n, d) => n + d.total, 0),
        cumplidos: dias.reduce((n, d) => n + d.cumplidos, 0),
        porRevisar: dias.reduce((n, d) => n + d.porRevisar, 0),
        rechazadas: mias.filter((l) => l.revision === 'rechazada').length,
        extras: dias.reduce((n, d) => n + d.extras, 0),
      });
    }
    filas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return {
      desde,
      hasta: ultimo,
      filas,
      planeados: filas.reduce((n, f) => n + f.planeados, 0),
      cumplidos: filas.reduce((n, f) => n + f.cumplidos, 0),
      porRevisar: filas.reduce((n, f) => n + f.porRevisar, 0),
    };
  }

  /** Los sitios que le tocan a alguien en una fecha, con lo que ya visitó. */
  async dia(supervisorId: number, fecha: string): Promise<DiaDeRuta> {
    const persona = await this.personaOError(supervisorId);
    const [plan, ajustes, sitios, llegadas] = await Promise.all([
      this.repo.plan(supervisorId),
      this.repo.ajustes(fecha, fecha, supervisorId),
      this.repo.sitios(),
      this.repo.llegadas(fecha, supervisorId),
    ]);
    const nombres = await this.nombresDe(llegadas);
    const adv = await this.advertenciasPara(llegadas);
    return this.armarDia(persona.nombre, supervisorId, fecha, plan, ajustes, new Map(sitios.map((s) => [s.id, s])), llegadas, nombres, adv);
  }

  /** Quién revisó cada llegada (para decirlo al jefe). */
  private nombresDe(llegadas: LlegadaFila[], extra: number[] = []) {
    return this.repo.nombres([...llegadas.flatMap((l) => (l.revisadaPorId ? [l.revisadaPorId] : [])), ...extra]);
  }

  /** Las advertencias automáticas de cada llegada, comparando con lo de los últimos 30 días de todos (A-161). */
  private async advertenciasPara(llegadas: LlegadaFila[]): Promise<Map<number, AdvertenciaLlegada[]>> {
    const m = new Map<number, AdvertenciaLlegada[]>();
    if (llegadas.length === 0) return m;
    const masAntigua = llegadas.reduce((a, l) => (l.fecha < a ? l.fecha : a), llegadas[0]!.fecha);
    const [universo, sitios] = await Promise.all([this.repo.llegadasDesde(sumarDias(masAntigua, -30)), this.repo.sitios()]);
    const nombres = await this.repo.nombres(universo.map((l) => l.usuarioId));
    const c = { universo, sitios: new Map(sitios.map((s) => [s.id, s])), nombres, desde30: sumarDias(hoyISO(undefined, this.ahora()), -30) };
    for (const l of llegadas) m.set(l.id, advertenciasDe(l, c));
    return m;
  }

  private armarDia(
    nombre: string,
    supervisorId: number,
    fecha: string,
    plan: Parameters<typeof sitiosDelDia>[2],
    ajustes: AjusteRuta[],
    porId: Map<number, SitioRuta>,
    llegadas: LlegadaFila[],
    nombres: Map<number, string>,
    adv?: Map<number, AdvertenciaLlegada[]>,
  ): DiaDeRuta {
    const mias = llegadas.filter((l) => l.usuarioId === supervisorId);
    const hechas = vigentePorSitio(mias);
    const sitios = sitiosDelDia(fecha, supervisorId, plan, ajustes).flatMap((d) => {
      const s = porId.get(d.sitioId);
      if (!s) return []; // sitio dado de baja: ya no se recorre
      const l = hechas.get(d.sitioId);
      return [
        {
          ...d,
          nombre: s.nombre,
          cliente: s.cliente,
          lat: s.lat,
          lng: s.lng,
          visitado: !!l && l.revision !== 'rechazada',
          llegadaEn: l ? l.registradaEn.toISOString() : null,
          foto: l?.fotoClave ? firmarArchivo(l.fotoClave) : null,
          llegada: l ? detalleDe(l, nombres, adv) : null,
        },
      ];
    });
    return { fecha, supervisorId, nombre, sitios, extras: this.extrasDe(mias, porId, nombres, adv) };
  }

  private extrasDe(llegadas: LlegadaFila[], porId: Map<number, SitioRuta>, nombres: Map<number, string>, adv?: Map<number, AdvertenciaLlegada[]>): VisitaExtraDetalle[] {
    return llegadas
      .filter((l) => l.tipo === 'extra')
      .map((l) => ({
        id: l.id,
        sitioId: l.sitioId,
        sitio: porId.get(l.sitioId)?.nombre ?? 'Sitio dado de baja',
        cliente: porId.get(l.sitioId)?.cliente ?? '',
        motivo: (l.motivo ?? 'otro') as MotivoVisitaExtra,
        motivoTexto: l.motivoTexto,
        nota: l.nota,
        registradaEn: l.registradaEn.toISOString(),
        foto: l.fotoClave ? firmarArchivo(l.fotoClave) : null,
        llegada: detalleDe(l, nombres, adv),
      }));
  }

  /** El panel general: quién tiene ruta ese día (hoy, si no se dice otro) y cuánto lleva. */
  async panel(fecha?: string): Promise<PanelRutas> {
    const dia = fecha ?? hoyISO(undefined, this.ahora());
    const [personas, plan, ajustes, sitios, llegadas] = await Promise.all([
      this.repo.personas(),
      this.repo.plan(),
      this.repo.ajustes(dia, dia),
      this.repo.sitios(),
      this.repo.llegadas(dia),
    ]);
    const recientes = await this.repo.llegadasDesde(sumarDias(hoyISO(undefined, this.ahora()), -30));
    const desde30 = sumarDias(hoyISO(undefined, this.ahora()), -30);
    const nombres = await this.nombresDe(llegadas);
    const porId = new Map(sitios.map((s) => [s.id, s]));
    const tarjetas: PanelRutas['tarjetas'] = [];
    const sinRuta: PanelRutas['sinRuta'] = [];
    for (const p of personas) {
      const d = this.armarDia(p.nombre, p.id, dia, plan, ajustes, porId, llegadas, nombres);
      if (d.sitios.length === 0) sinRuta.push({ id: p.id, nombre: p.nombre });
      else {
        // Cuentan las verificadas y las aceptadas por el jefe; las sin verificar esperan su decisión.
        const hechos = d.sitios
          .filter((s) => s.llegada && s.llegada.revision !== 'rechazada' && (s.llegada.verificacion === 'verificada' || s.llegada.revision === 'aceptada'))
          .sort((a, b) => (a.llegadaEn ?? '').localeCompare(b.llegadaEn ?? ''));
        const porRevisar = d.sitios.filter((s) => s.llegada?.revision === 'pendiente').length + d.extras.filter((x) => x.llegada.revision === 'pendiente').length;
        tarjetas.push({ supervisorId: p.id, nombre: p.nombre, rol: p.rol, total: d.sitios.length, visitados: hechos.length, porRevisar, sinVerificar30: sinVerificar30(recientes, p.id, desde30), ultimo: hechos.at(-1)?.nombre ?? null });
      }
    }
    return { fecha: dia, tarjetas, sinRuta };
  }

  /** Agrega o quita un sitio solo ese día. Si el día ya queda como lo dice la semana tipo, se borra el ajuste. */
  private async aplicarAjuste(data: AjusteRuta, porId: number | null): Promise<void> {
    const plan = await this.repo.plan(data.supervisorId);
    const estaEn = (ajustes: AjusteRuta[]) => sitiosDelDia(data.fecha, data.supervisorId, plan, ajustes).some((s) => s.sitioId === data.sitioId);
    const yaEsta = estaEn(await this.repo.ajustes(data.fecha, data.fecha, data.supervisorId));
    if (data.tipo === 'agregar' && yaEsta) return;
    if (data.tipo === 'quitar' && !yaEsta) return;
    // ¿Sin ajuste, la semana tipo ya deja el sitio como se pide? Entonces basta con borrar el ajuste.
    const sinAjuste = estaEn([]);
    if ((data.tipo === 'agregar') === sinAjuste) await this.repo.borrarAjuste(data.fecha, data.supervisorId, data.sitioId);
    else await this.repo.ponerAjuste(data, porId);
  }

  /** Cubrir una ausencia: los sitios del día de una persona pasan a otra solo ese día. */
  async pasarDia(data: PasarDiaData, ctx: AccionCtx): Promise<{ de: DiaDeRuta; a: DiaDeRuta }> {
    const de = await this.personaOError(data.deSupervisorId);
    const a = await this.personaOError(data.aSupervisorId);
    const origen = await this.dia(data.deSupervisorId, data.fecha);
    if (origen.sitios.length === 0) throw HttpError.badRequest(`${de.nombre} no tiene sitios ese día`);
    for (const s of origen.sitios) {
      await this.aplicarAjuste({ fecha: data.fecha, supervisorId: data.deSupervisorId, sitioId: s.sitioId, tipo: 'quitar' }, ctx.actorId ?? null);
      await this.aplicarAjuste({ fecha: data.fecha, supervisorId: data.aSupervisorId, sitioId: s.sitioId, tipo: 'agregar' }, ctx.actorId ?? null);
    }
    await this.audit.registrarAccion(ctx, 'rutas.pasar_dia', 'usuarios', data.deSupervisorId, {
      de: de.nombre,
      a: a.nombre,
      fecha: data.fecha,
      sitios: origen.sitios.map((s) => s.nombre),
    });
    // Avisa a quien deja de tener ese día y a quien lo cubre (sin avisarle a quien lo hizo).
    const cuando = fechaTexto(data.fecha);
    const n = origen.sitios.length;
    const cuantos = `${n} ${n === 1 ? 'sitio' : 'sitios'}`;
    const destinatarios = (id: number) => (ctx.actorId === id ? [] : [id]);
    await this.avisar(destinatarios(data.aSupervisorId), { tipo: 'ruta', titulo: 'Cubres un día', mensaje: `El ${cuando} cubres a ${de.nombre}: ${cuantos}.`, ruta: '/mi-ruta' });
    await this.avisar(destinatarios(data.deSupervisorId), { tipo: 'ruta', titulo: 'Tu ruta la cubre otro', mensaje: `Tu ruta del ${cuando} la cubre ${a.nombre}.`, ruta: '/mi-ruta' });
    return { de: await this.dia(data.deSupervisorId, data.fecha), a: await this.dia(data.aSupervisorId, data.fecha) };
  }

  // ---------- Mi ruta y marcar llegada (A-132) ----------

  /** La hora de una marca: la del servidor, o la estimada por el celular si fue sin conexión (nunca futura ni de hace más de 72 h). */
  private horaDeMarca(capturadaEn: string | undefined, recibida: Date): Date {
    if (!capturadaEn) return recibida;
    const c = new Date(capturadaEn);
    if (Number.isNaN(c.getTime()) || c > recibida || recibida.getTime() - c.getTime() > HORAS_MAX_SIN_CONEXION * 3_600_000) return recibida;
    return c;
  }

  /** «Mi ruta» de hoy: los sitios que me tocan (incluidos los que cubro), con lo que ya marqué y mis visitas extra. */
  async miRuta(usuarioId: number): Promise<MiRuta> {
    const fecha = hoyISO(undefined, this.ahora());
    return this.miRutaDe(usuarioId, fecha);
  }

  private async miRutaDe(usuarioId: number, fecha: string): Promise<MiRuta> {
    const [plan, ajustes, ajustesTodos, sitios, llegadas] = await Promise.all([
      this.repo.plan(usuarioId),
      this.repo.ajustes(fecha, fecha, usuarioId),
      this.repo.ajustes(fecha, fecha),
      this.repo.sitios(),
      this.repo.llegadas(fecha, usuarioId),
    ]);
    const porId = new Map(sitios.map((s) => [s.id, s]));
    const hechas = vigentePorSitio(llegadas);
    const delDia = sitiosDelDia(fecha, usuarioId, plan, ajustes).filter((d) => porId.has(d.sitioId));
    // A quién cubre: quien tenía ese sitio hoy y se lo pasó (su «quitar» de ese día).
    const cubiertos = delDia.filter((d) => d.origen === 'ajuste');
    const origenes = new Map<number, number>();
    for (const d of cubiertos) {
      const de = ajustesTodos.find((a) => a.tipo === 'quitar' && a.sitioId === d.sitioId && a.supervisorId !== usuarioId);
      if (de) origenes.set(d.sitioId, de.supervisorId);
    }
    const nombres = await this.nombresDe(llegadas, [...origenes.values()]);
    const lista = delDia.map((d) => {
      const s = porId.get(d.sitioId)!;
      const l = hechas.get(d.sitioId);
      const de = origenes.get(d.sitioId);
      const rechazada = l?.revision === 'rechazada';
      return {
        sitioId: d.sitioId,
        nombre: s.nombre,
        cliente: s.cliente,
        lat: s.lat,
        lng: s.lng,
        radioM: s.radioM,
        nota: d.nota,
        cubreA: de !== undefined ? (nombres.get(de) ?? null) : null,
        visitado: !!l && !rechazada,
        llegadaEn: l && !rechazada ? l.registradaEn.toISOString() : null,
        foto: l && !rechazada && l.fotoClave ? firmarArchivo(l.fotoClave) : null,
        sinVerificar: !!l && !rechazada && l.verificacion === 'sin_verificar',
        revision: (l?.revision ?? null) as RevisionLlegada | null,
        rechazo: l ? textoRechazo(l) : null,
      };
    });
    return { fecha, sitios: lista, extras: this.extrasDe(llegadas, porId, nombres), visitados: lista.filter((x) => x.visitado).length, total: lista.length };
  }

  /** Revisa que esté dentro del sitio y que el GPS sirva. Devuelve la distancia en metros. */
  private distanciaAlSitio(sitio: SitioRuta, punto: { lat: number; lng: number; precisionM: number }): number {
    if (sitio.lat === null || sitio.lng === null) {
      throw new HttpError(409, 'SITIO_SIN_UBICACION', 'Este sitio no tiene ubicación registrada: avisa a tu administrador');
    }
    if (punto.precisionM > PRECISION_GPS_MAX_M) {
      throw new HttpError(422, 'GPS_IMPRECISO', `Tu ubicación no es precisa (±${Math.round(punto.precisionM)} m). Reintenta en un lugar más despejado`);
    }
    const distancia = distanciaMetros({ lat: sitio.lat, lng: sitio.lng }, punto);
    if (distancia > sitio.radioM) {
      throw new HttpError(422, 'FUERA_DE_RADIO', `Estás a ${distancia} m del sitio: acércate a menos de ${sitio.radioM} m para marcar`);
    }
    return distancia;
  }

  private async guardarFoto(foto: ArchivoSubido | undefined) {
    const mime = foto && detectarImagen(foto.buffer);
    if (!foto || !mime) throw HttpError.badRequest('Toma la foto del sitio para continuar');
    const clave = await this.storage.guardar(foto.buffer, mime, 'rutas');
    return { clave, hash: createHash('sha256').update(foto.buffer).digest('hex') };
  }

  /** Compara lo marcado sin conexión con el sitio: ¿estaba dentro del radio, con una lectura buena y al momento? */
  private evaluarSinConexion(sitio: SitioRuta, punto: { lat?: number; lng?: number; precisionM?: number }, origen?: 'gps' | 'ultima'): Veredicto {
    if (sitio.lat === null || sitio.lng === null) return { verificacion: 'sin_verificar', motivo: 'sitio_sin_ubicacion', distanciaM: null };
    if (punto.lat === undefined || punto.lng === undefined) return { verificacion: 'sin_verificar', motivo: 'sin_ubicacion', distanciaM: null };
    const distanciaM = distanciaMetros({ lat: sitio.lat, lng: sitio.lng }, { lat: punto.lat, lng: punto.lng });
    if (origen === 'ultima') return { verificacion: 'sin_verificar', motivo: 'ubicacion_antigua', distanciaM };
    if (punto.precisionM !== undefined && punto.precisionM > PRECISION_GPS_MAX_M) return { verificacion: 'sin_verificar', motivo: 'gps_impreciso', distanciaM };
    if (distanciaM > sitio.radioM) return { verificacion: 'sin_verificar', motivo: 'fuera_de_radio', distanciaM };
    return { verificacion: 'verificada', motivo: null, distanciaM };
  }

  /**
   * Qué hacer con la ubicación de una marca. Con conexión, el GPS tiene que confirmar que está en el sitio (si no, se rechaza).
   * Sin conexión (la persona confirmó que llegó aunque el GPS no lo confirmó, A-160) se acepta y queda verificada o «sin
   * verificar», con lo que se encontró, para que el jefe la revise.
   */
  private veredicto(sitio: SitioRuta, data: LlegadaCreateData | VisitaExtraCreateData): Veredicto {
    if (data.sinVerificar) return this.evaluarSinConexion(sitio, data, data.ubicacionOrigen);
    const distanciaM = this.distanciaAlSitio(sitio, { lat: data.lat!, lng: data.lng!, precisionM: data.precisionM! });
    return { verificacion: 'verificada', motivo: null, distanciaM };
  }

  /**
   * Visita extra: nunca se rechaza por la ubicación (el supervisor elige entre todos los sitios). Si el GPS confirma que está dentro
   * del radio, queda verificada; si no (fuera del radio, sin GPS, GPS impreciso o un sitio sin ubicación), queda «sin verificar»,
   * por revisar, y se avisa a los administradores.
   */
  private veredictoExtra(sitio: SitioRuta, data: VisitaExtraCreateData): Veredicto {
    return this.evaluarSinConexion(sitio, data, data.sinVerificar ? data.ubicacionOrigen : undefined);
  }

  /** Avisa a los administradores que una marca quedó sin verificar y espera su decisión. */
  private async avisarSinVerificar(usuarioId: number, sitio: SitioRuta, v: Veredicto, fotoClave: string, extra: boolean, adv: AdvertenciaLlegada[] = []) {
    const quien = (await this.repo.nombres([usuarioId])).get(usuarioId) ?? 'Un supervisor';
    const destinatarios = (await this.admins()).filter((id) => id !== usuarioId);
    await this.avisar(destinatarios, {
      tipo: 'ruta',
      titulo: extra ? 'Visita extra sin verificar' : 'Llegada sin verificar',
      mensaje: `${quien} ${extra ? 'hizo una visita extra a' : 'marcó llegada a'} ${sitio.nombre} sin poder confirmar su ubicación (${textoDelVeredicto(v)}).${adv.map((a) => ` ⚠ ${a.texto}`).join('')} Revísala.`,
      ruta: '/rutas',
      fotoClave,
    });
  }

  /** Avisa a los administradores de una llegada verificada que trae advertencias (A-161). Solo avisa; no frena a nadie. */
  private async avisarAdvertencias(usuarioId: number, sitio: SitioRuta, fotoClave: string, adv: AdvertenciaLlegada[], extra: boolean) {
    if (adv.length === 0) return;
    const quien = (await this.repo.nombres([usuarioId])).get(usuarioId) ?? 'Un supervisor';
    const destinatarios = (await this.admins()).filter((id) => id !== usuarioId);
    await this.avisar(destinatarios, {
      tipo: 'ruta',
      titulo: 'Llegada con advertencia',
      mensaje: `${quien} ${extra ? 'hizo una visita extra a' : 'marcó llegada a'} ${sitio.nombre}. ${adv.map((a) => `⚠ ${a.texto}`).join(' ')}`,
      ruta: '/rutas',
      fotoClave,
    });
  }

  /** Marca la llegada a un sitio de mi ruta de hoy. Una sola llegada por sitio al día; reenviar la misma no la duplica. */
  async marcarLlegada(usuarioId: number, data: LlegadaCreateData, foto: ArchivoSubido | undefined, ctx: RequestContext): Promise<MiRuta> {
    const previa = await this.repo.llegadaPorIdCliente(data.idCliente);
    if (previa) {
      if (previa.usuarioId !== usuarioId) throw HttpError.conflict('Identificador de llegada repetido');
      return this.miRutaDe(usuarioId, previa.fecha);
    }
    const recibida = this.ahora();
    const registrada = this.horaDeMarca(data.capturadaEn, recibida);
    const fecha = hoyISO(undefined, registrada);
    const sitio = await this.sitioOError(data.sitioId);

    const [plan, ajustes, delDia] = await Promise.all([this.repo.plan(usuarioId), this.repo.ajustes(fecha, fecha, usuarioId), this.repo.llegadas(fecha, usuarioId)]);
    if (!sitiosDelDia(fecha, usuarioId, plan, ajustes).some((s) => s.sitioId === sitio.id)) {
      throw new HttpError(409, 'NO_ES_DE_TU_RUTA', 'Ese sitio no está en tu ruta de ese día');
    }
    // Una llegada rechazada por el jefe no cuenta: se puede volver a marcar.
    if (delDia.some((l) => l.tipo === 'ruta' && l.sitioId === sitio.id && l.revision !== 'rechazada')) {
      throw new HttpError(409, 'YA_MARCADO', 'Ya marcaste tu llegada a este sitio hoy');
    }

    const v = this.veredicto(sitio, data);
    const { clave: fotoClave, hash: fotoHash } = await this.guardarFoto(foto);
    let creada: LlegadaFila;
    try {
      creada = await this.repo.crearLlegada({
        idCliente: data.idCliente,
        usuarioId,
        sitioId: sitio.id,
        fecha,
        tipo: 'ruta',
        lat: data.lat,
        lng: data.lng,
        precisionM: data.precisionM,
        distanciaM: v.distanciaM,
        verificacion: v.verificacion,
        motivoSinVerificar: v.motivo ?? undefined,
        ubicacionOrigen: data.ubicacionOrigen,
        ubicacionEn: data.ubicacionEn ? new Date(data.ubicacionEn) : undefined,
        sinConexionDesde: data.sinConexionDesde ? new Date(data.sinConexionDesde) : undefined,
        revision: v.verificacion === 'sin_verificar' ? 'pendiente' : null,
        fotoClave,
        fotoHash,
        fotoOrigen: data.fotoOrigen,
        registradaEn: registrada,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (err) {
      await this.storage.eliminar(fotoClave).catch(() => undefined);
      throw err;
    }
    const adv = (await this.advertenciasPara([creada])).get(creada.id) ?? [];
    if (v.verificacion === 'sin_verificar') await this.avisarSinVerificar(usuarioId, sitio, v, fotoClave, false, adv);
    else await this.avisarAdvertencias(usuarioId, sitio, fotoClave, adv, false);

    const ruta = await this.miRutaDe(usuarioId, fecha);
    // La que completa la ruta avisa una sola vez (cada sitio solo se marca una vez).
    if (ruta.total > 0 && ruta.visitados === ruta.total) {
      await this.avisar([usuarioId], {
        tipo: 'ruta',
        titulo: 'Ruta completa',
        mensaje: `Terminaste tu ruta de hoy: ${ruta.total} de ${ruta.total} ${ruta.total === 1 ? 'sitio' : 'sitios'}.`,
        ruta: '/mi-ruta',
      });
    }
    return ruta;
  }

  /** Sitios donde estoy (dentro de su radio), para una visita extra. */
  async cercanos(lat: number, lng: number): Promise<SitioCercano[]> {
    const sitios = await this.repo.sitios();
    return sitios
      .flatMap((s) => {
        if (s.lat === null || s.lng === null) return [];
        const d = distanciaMetros({ lat: s.lat, lng: s.lng }, { lat, lng });
        return d <= s.radioM ? [{ id: s.id, nombre: s.nombre, cliente: s.cliente, distanciaM: d }] : [];
      })
      .sort((a, b) => a.distanciaM - b.distanciaM)
      .slice(0, 10);
  }

  /** La lista de sitios que el celular guarda para poder hacer una visita extra sin internet (A-160). */
  async sitiosVisita(): Promise<SitioVisita[]> {
    return (await this.repo.sitios()).map((s) => ({ id: s.id, nombre: s.nombre, cliente: s.cliente, lat: s.lat, lng: s.lng, radioM: s.radioM }));
  }

  /** Visita extra: un sitio donde estoy y no me tocaba hoy. No cuenta para el avance y avisa a los administradores. */
  async visitaExtra(usuarioId: number, data: VisitaExtraCreateData, foto: ArchivoSubido | undefined, ctx: RequestContext): Promise<MiRuta> {
    const previa = await this.repo.llegadaPorIdCliente(data.idCliente);
    if (previa) {
      if (previa.usuarioId !== usuarioId) throw HttpError.conflict('Identificador de visita repetido');
      return this.miRutaDe(usuarioId, previa.fecha);
    }
    const recibida = this.ahora();
    const registrada = this.horaDeMarca(data.capturadaEn, recibida);
    const fecha = hoyISO(undefined, registrada);
    const sitio = await this.sitioOError(data.sitioId);
    const v = this.veredictoExtra(sitio, data);
    const { clave: fotoClave, hash: fotoHash } = await this.guardarFoto(foto);
    let creada: LlegadaFila;
    try {
      creada = await this.repo.crearLlegada({
        idCliente: data.idCliente,
        usuarioId,
        sitioId: sitio.id,
        fecha,
        tipo: 'extra',
        lat: data.lat,
        lng: data.lng,
        precisionM: data.precisionM,
        distanciaM: v.distanciaM,
        verificacion: v.verificacion,
        motivoSinVerificar: v.motivo ?? undefined,
        ubicacionOrigen: data.ubicacionOrigen,
        ubicacionEn: data.ubicacionEn ? new Date(data.ubicacionEn) : undefined,
        sinConexionDesde: data.sinConexionDesde ? new Date(data.sinConexionDesde) : undefined,
        revision: v.verificacion === 'sin_verificar' ? 'pendiente' : null,
        fotoClave,
        fotoHash,
        fotoOrigen: data.fotoOrigen,
        motivo: data.motivo,
        motivoTexto: data.motivoTexto,
        nota: data.nota,
        registradaEn: registrada,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (err) {
      await this.storage.eliminar(fotoClave).catch(() => undefined);
      throw err;
    }

    const adv = (await this.advertenciasPara([creada])).get(creada.id) ?? [];
    if (v.verificacion === 'sin_verificar') {
      await this.avisarSinVerificar(usuarioId, sitio, v, fotoClave, true, adv);
    } else {
      const quien = (await this.repo.nombres([usuarioId])).get(usuarioId) ?? 'Un supervisor';
      const motivo = data.motivo === 'otro' ? (data.motivoTexto ?? 'Otro') : MOTIVO_VISITA_EXTRA_LABEL[data.motivo];
      const destinatarios = (await this.admins()).filter((id) => id !== usuarioId);
      await this.avisar(destinatarios, {
        tipo: 'ruta',
        titulo: 'Visita extra',
        mensaje: `${quien} hizo una visita extra a ${sitio.nombre} (${motivo}).`,
        ruta: '/rutas',
        fotoClave,
      });
      await this.avisarAdvertencias(usuarioId, sitio, fotoClave, adv, true);
    }
    return this.miRutaDe(usuarioId, fecha);
  }

  // ---------- Revisión del jefe (A-160) ----------

  /** Las llegadas sin verificar que esperan la decisión del jefe, de cualquier día. */
  async porRevisar(): Promise<LlegadaPorRevisar[]> {
    const filas = await this.repo.llegadasPorRevisar();
    const [sitios, nombres, adv] = await Promise.all([this.repo.sitios(), this.nombresDe(filas, filas.map((l) => l.usuarioId)), this.advertenciasPara(filas)]);
    const porId = new Map(sitios.map((s) => [s.id, s]));
    return filas.map((l) => {
      const s = porId.get(l.sitioId);
      return {
        llegada: detalleDe(l, nombres, adv),
        fecha: l.fecha,
        supervisorId: l.usuarioId,
        persona: nombres.get(l.usuarioId) ?? 'Persona dada de baja',
        sitio: s?.nombre ?? 'Sitio dado de baja',
        cliente: s?.cliente ?? '',
        sitioLat: s?.lat ?? null,
        sitioLng: s?.lng ?? null,
        radioM: s?.radioM ?? 100,
        extra: l.tipo === 'extra',
      };
    });
  }

  /** El jefe acepta o rechaza una llegada sin verificar. Rechazar pide el motivo; al supervisor le llega el aviso con la decisión. */
  async revisarLlegada(id: number, data: RevisarLlegadaData, ctx: AccionCtx): Promise<LlegadaDetalle> {
    const l = await this.repo.llegadaPorId(id);
    if (!l) throw HttpError.notFound('Llegada no encontrada');
    if (l.verificacion !== 'sin_verificar' || l.revision !== 'pendiente') throw HttpError.conflict('Esa llegada ya no espera revisión');
    const acepta = data.decision === 'aceptar';
    const en = this.ahora();
    await this.repo.revisarLlegada(id, {
      revision: acepta ? 'aceptada' : 'rechazada',
      porId: ctx.actorId ?? null,
      en,
      motivo: acepta ? undefined : data.motivo,
      texto: acepta ? undefined : data.motivoTexto,
    });
    const sitio = await this.repo.sitio(l.sitioId);
    const nombres = await this.repo.nombres([l.usuarioId, ...(ctx.actorId ? [ctx.actorId] : [])]);
    const motivoTexto = acepta ? null : data.motivo === 'otro' ? (data.motivoTexto ?? 'Otro') : MOTIVO_RECHAZO_LLEGADA_LABEL[data.motivo!];
    await this.audit.registrarAccion(ctx, acepta ? 'rutas.llegada_aceptar' : 'rutas.llegada_rechazar', 'ruta_llegadas', id, {
      persona: nombres.get(l.usuarioId),
      sitio: sitio?.nombre,
      fecha: l.fecha,
      distanciaM: l.distanciaM,
      motivoSinVerificar: l.motivoSinVerificar,
      motivo: motivoTexto,
    });
    const nombreSitio = sitio?.nombre ?? 'el sitio';
    const esHoy = l.tipo === 'ruta' && l.fecha === hoyISO(undefined, en);
    await this.avisar([l.usuarioId], {
      tipo: 'ruta',
      titulo: acepta ? 'Llegada aceptada' : 'Llegada rechazada',
      mensaje: acepta
        ? `Tu ${l.tipo === 'extra' ? 'visita extra' : 'llegada'} a ${nombreSitio} fue aceptada.`
        : `Tu ${l.tipo === 'extra' ? 'visita extra' : 'llegada'} a ${nombreSitio} fue rechazada: ${motivoTexto}.${esHoy ? ' Puedes volver a marcarla.' : ''}`,
      ruta: '/mi-ruta',
    });
    const actualizada = await this.repo.llegadaPorId(id);
    return detalleDe(actualizada!, await this.nombresDe([actualizada!]), await this.advertenciasPara([actualizada!]));
  }
}
