import {
  sitiosDelDia,
  sumarDias,
  textoRegla,
  type AjusteRuta,
  type AjusteRutaData,
  type CalendarioQuery,
  type ConteoDia,
  type DiaDeRuta,
  type PasarDiaData,
  type PersonaRuta,
  type ReglaRutaData,
  type ReglaRutaDetalle,
  type SitioRuta,
} from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, hoyISO, type AccionCtx } from '../../core';
import type { RutasRepository } from './rutas.repository';

/**
 * Planeación de rutas (A-131): qué sitios le tocan a cada supervisor cada día. Lo calcula la regla de cada sitio (cada
 * semana, cada 15 días o una vez al mes) más los ajustes de un solo día. Solo quien tiene `rutas.gestionar` llega aquí.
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
    if (!p) throw HttpError.notFound('Supervisor no encontrado');
    return p;
  }

  private async sitioOError(id: number) {
    const s = await this.repo.sitio(id);
    if (!s) throw HttpError.notFound('Sitio no encontrado');
    return s;
  }

  async personas(): Promise<PersonaRuta[]> {
    const [personas, conteo] = await Promise.all([this.repo.personas(), this.repo.conteoVigentes(hoyISO())]);
    return personas.map((p) => ({ ...p, sitiosAsignados: conteo.get(p.id) ?? 0 }));
  }

  sitios(): Promise<SitioRuta[]> {
    return this.repo.sitios();
  }

  /** Reglas vigentes de una persona (las que ya terminaron no se muestran). */
  async reglas(supervisorId: number): Promise<ReglaRutaDetalle[]> {
    await this.personaOError(supervisorId);
    const [reglas, sitios] = await Promise.all([this.repo.reglas(supervisorId, hoyISO()), this.repo.sitios()]);
    const porId = new Map(sitios.map((s) => [s.id, s]));
    return reglas.map((r) => ({
      ...r,
      sitio: porId.get(r.sitioId)?.nombre ?? 'Sitio dado de baja',
      cliente: porId.get(r.sitioId)?.cliente ?? '',
      texto: textoRegla(r),
    }));
  }

  /** Los sitios de un día, con de dónde viene cada uno. */
  async dia(supervisorId: number, fecha: string): Promise<DiaDeRuta> {
    await this.personaOError(supervisorId);
    const [reglas, ajustes, sitios] = await Promise.all([
      this.repo.reglas(supervisorId),
      this.repo.ajustes(supervisorId, fecha, fecha),
      this.repo.sitios(),
    ]);
    const porId = new Map(sitios.map((s) => [s.id, s]));
    const textos = new Map(reglas.map((r) => [r.id, textoRegla(r)]));
    const lista = sitiosDelDia(fecha, supervisorId, reglas, ajustes).flatMap((d) => {
      const s = porId.get(d.sitioId);
      if (!s) return []; // sitio dado de baja: ya no se recorre
      return [{ ...d, nombre: s.nombre, cliente: s.cliente, lat: s.lat, lng: s.lng, texto: d.reglaId ? (textos.get(d.reglaId) ?? '') : 'Solo este día' }];
    });
    lista.sort((a, b) => a.cliente.localeCompare(b.cliente, 'es') || a.nombre.localeCompare(b.nombre, 'es'));
    return { fecha, supervisorId, sitios: lista };
  }

  /** Cuántos sitios le tocan cada día del rango (para el calendario). */
  async calendario(q: CalendarioQuery): Promise<ConteoDia[]> {
    await this.personaOError(q.supervisorId);
    const [reglas, ajustes] = await Promise.all([this.repo.reglas(q.supervisorId), this.repo.ajustes(q.supervisorId, q.desde, q.hasta)]);
    const dias: ConteoDia[] = [];
    for (let f = q.desde; f <= q.hasta; f = sumarDias(f, 1)) {
      dias.push({ fecha: f, total: sitiosDelDia(f, q.supervisorId, reglas, ajustes).length });
    }
    return dias;
  }

  async crearRegla(data: ReglaRutaData, ctx: AccionCtx): Promise<ReglaRutaDetalle> {
    const persona = await this.personaOError(data.supervisorId);
    const sitio = await this.sitioOError(data.sitioId);
    const desde = data.desde ?? hoyISO();
    const diaSemana = data.frecuencia === 'semanal' ? (data.diaSemana ?? null) : null;
    const diaMes = data.frecuencia === 'mensual' ? (data.diaMes ?? null) : null;
    // Ya lo recorre con la misma regla: no se duplica.
    const vigentes = await this.repo.reglas(data.supervisorId, hoyISO());
    const repetida = vigentes.find(
      (r) =>
        r.sitioId === data.sitioId &&
        r.frecuencia === data.frecuencia &&
        r.diaSemana === diaSemana &&
        r.diaMes === diaMes &&
        (data.frecuencia !== 'quincenal' || r.desde === desde),
    );
    if (repetida) throw HttpError.conflict('Ese sitio ya está en la ruta con esa misma frecuencia');
    const regla = await this.repo.crearRegla({
      supervisorId: data.supervisorId,
      sitioId: data.sitioId,
      frecuencia: data.frecuencia,
      diaSemana,
      diaMes,
      desde,
      creadaPorId: ctx.actorId ?? null,
    });
    await this.audit.registrarAccion(ctx, 'rutas.regla_crear', 'ruta_reglas', regla.id, {
      supervisor: persona.nombre,
      sitio: sitio.nombre,
      texto: textoRegla(regla),
      desde,
    });
    return { ...regla, sitio: sitio.nombre, cliente: sitio.cliente, texto: textoRegla(regla) };
  }

  /** A partir de `fecha` el sitio deja de tocar por esa regla (lo anterior se conserva). */
  async terminarRegla(id: number, fecha: string, ctx: AccionCtx): Promise<void> {
    const regla = await this.repo.regla(id);
    if (!regla || (regla.hasta && regla.hasta < hoyISO())) throw HttpError.notFound('Regla no encontrada');
    const persona = await this.repo.persona(regla.supervisorId);
    const sitio = await this.repo.sitio(regla.sitioId);
    // «Desde esa fecha ya no»: el último día que cuenta es el anterior (nunca antes de empezar).
    const hasta = sumarDias(fecha, -1);
    await this.repo.terminarRegla(id, hasta < regla.desde ? sumarDias(regla.desde, -1) : hasta);
    await this.audit.registrarAccion(ctx, 'rutas.regla_terminar', 'ruta_reglas', id, {
      supervisor: persona?.nombre,
      sitio: sitio?.nombre,
      texto: textoRegla(regla),
      aPartirDe: fecha,
    });
  }

  /** Agrega o quita un sitio solo ese día. Si el día ya queda como lo dice la regla, se borra el ajuste. */
  async ajustar(data: AjusteRutaData, ctx: AccionCtx): Promise<DiaDeRuta> {
    const persona = await this.personaOError(data.supervisorId);
    const sitio = await this.sitioOError(data.sitioId);
    await this.aplicarAjuste(data, ctx.actorId ?? null);
    await this.audit.registrarAccion(ctx, 'rutas.ajuste', 'ruta_ajustes', data.sitioId, {
      supervisor: persona.nombre,
      sitio: sitio.nombre,
      fecha: data.fecha,
      tipo: data.tipo,
    });
    return this.dia(data.supervisorId, data.fecha);
  }

  private async aplicarAjuste(data: AjusteRuta, porId: number | null): Promise<void> {
    const reglas = await this.repo.reglas(data.supervisorId);
    const estaEn = (ajustes: AjusteRuta[]) => sitiosDelDia(data.fecha, data.supervisorId, reglas, ajustes).some((s) => s.sitioId === data.sitioId);
    const yaEsta = estaEn(await this.repo.ajustes(data.supervisorId, data.fecha, data.fecha));
    if (data.tipo === 'agregar' && yaEsta) return;
    if (data.tipo === 'quitar' && !yaEsta) return;
    // ¿Sin ajuste, la regla ya deja el sitio como se pide? Entonces basta con borrar el ajuste.
    const sinAjuste = estaEn([]);
    if ((data.tipo === 'agregar') === sinAjuste) await this.repo.borrarAjuste(data.fecha, data.supervisorId, data.sitioId);
    else await this.repo.ponerAjuste(data, porId);
  }

  /** Cubrir una ausencia: los sitios del día de un supervisor pasan a otro solo ese día. */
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
