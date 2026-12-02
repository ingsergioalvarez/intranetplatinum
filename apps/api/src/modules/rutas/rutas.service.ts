import {
  DIAS_SEMANA_RUTA,
  sitiosDelDia,
  type AjusteRuta,
  type CopiarPlanData,
  type DiaDeRuta,
  type FilaSemana,
  type PanelRutas,
  type PasarDiaData,
  type PersonaRuta,
  type PlanSemana,
  type PlanSitioData,
  type SitioPlan,
  type SitioRuta,
} from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, hoyISO, type AccionCtx } from '../../core';
import type { RutasRepository } from './rutas.repository';

const nombreDia = (n: number) => DIAS_SEMANA_RUTA[n] ?? '';

/**
 * Planeación de rutas (A-131): la semana tipo de cada persona que recorre sitios (qué sitios le tocan cada día de la
 * semana), el panel del día y «pasar un día a otro». Solo quien tiene `rutas.gestionar` llega aquí.
 */
export class RutasService extends BaseService {
  constructor(
    private readonly repo: RutasRepository,
    private readonly audit: AuditLogger,
  ) {
    super();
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
    await this.repo.quitarDelPlan(id);
    await this.audit.registrarAccion(ctx, 'rutas.plan_quitar', 'ruta_sitios', id, {
      persona: persona?.nombre,
      sitio: sitio?.nombre,
      dia: nombreDia(fila.diaSemana),
    });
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
    for (const f of [...origen].sort((x, y) => x.diaSemana - y.diaSemana || x.orden - y.orden || x.id - y.id)) {
      if (yaTiene.has(`${f.diaSemana}:${f.sitioId}`)) continue;
      const orden = (siguiente.get(f.diaSemana) ?? 0) + 1;
      siguiente.set(f.diaSemana, orden);
      await this.repo.agregarAlPlan({ supervisorId: data.haciaSupervisorId, diaSemana: f.diaSemana, sitioId: f.sitioId, orden, nota: f.nota, creadoPorId: ctx.actorId ?? null });
      agregados += 1;
    }
    await this.audit.registrarAccion(ctx, 'rutas.plan_copiar', 'usuarios', data.haciaSupervisorId, { de: de.nombre, a: a.nombre, agregados });
    return { agregados, plan: await this.plan(data.haciaSupervisorId) };
  }

  /** Los sitios que le tocan a alguien en una fecha. */
  async dia(supervisorId: number, fecha: string): Promise<DiaDeRuta> {
    const persona = await this.personaOError(supervisorId);
    const [plan, ajustes, sitios] = await Promise.all([this.repo.plan(supervisorId), this.repo.ajustes(fecha, fecha, supervisorId), this.repo.sitios()]);
    return this.armarDia(persona.nombre, supervisorId, fecha, plan, ajustes, new Map(sitios.map((s) => [s.id, s])));
  }

  private armarDia(
    nombre: string,
    supervisorId: number,
    fecha: string,
    plan: Parameters<typeof sitiosDelDia>[2],
    ajustes: AjusteRuta[],
    porId: Map<number, SitioRuta>,
  ): DiaDeRuta {
    const sitios = sitiosDelDia(fecha, supervisorId, plan, ajustes).flatMap((d) => {
      const s = porId.get(d.sitioId);
      if (!s) return []; // sitio dado de baja: ya no se recorre
      // Las llegadas se marcan desde A-132; mientras tanto todo está pendiente.
      return [{ ...d, nombre: s.nombre, cliente: s.cliente, lat: s.lat, lng: s.lng, visitado: false, llegadaEn: null }];
    });
    return { fecha, supervisorId, nombre, sitios };
  }

  /** El panel general: quién tiene ruta ese día (hoy, si no se dice otro) y cuánto lleva. */
  async panel(fecha?: string): Promise<PanelRutas> {
    const dia = fecha ?? hoyISO();
    const [personas, plan, ajustes, sitios] = await Promise.all([this.repo.personas(), this.repo.plan(), this.repo.ajustes(dia, dia), this.repo.sitios()]);
    const porId = new Map(sitios.map((s) => [s.id, s]));
    const tarjetas: PanelRutas['tarjetas'] = [];
    const sinRuta: PanelRutas['sinRuta'] = [];
    for (const p of personas) {
      const d = this.armarDia(p.nombre, p.id, dia, plan, ajustes, porId);
      if (d.sitios.length === 0) sinRuta.push({ id: p.id, nombre: p.nombre });
      else {
        const hechos = d.sitios.filter((s) => s.visitado);
        tarjetas.push({ supervisorId: p.id, nombre: p.nombre, rol: p.rol, total: d.sitios.length, visitados: hechos.length, ultimo: hechos.at(-1)?.nombre ?? null });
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
    return { de: await this.dia(data.deSupervisorId, data.fecha), a: await this.dia(data.aSupervisorId, data.fecha) };
  }
}
