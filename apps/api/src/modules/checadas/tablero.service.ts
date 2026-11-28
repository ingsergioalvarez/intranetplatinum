import {
  CONFIG_CHECADAS_BASE,
  ROLES,
  type AjustesChecadas,
  type ConfigChecadas,
  type DiaSinTrabajo,
  type DiaSinTrabajoInput,
  type FilaChecadasZona,
  type FilaOficina,
  type TableroChecadas,
  type TableroChecadasFiltro,
  horaSalida,
  trabajaEl,
} from '@platinum/shared';
import { BaseService, HttpError, dateAFecha, fechaADate, hoyISO, inicioDelDia, type AccionCtx, type AuditLogger } from '../../core';
import type { ChecadaDeDia, PersonaChecada, TableroRepository } from './tablero.repository';
import { toChecada } from './checadas.service';
import { diaSemanaISO, evaluarDia, type JornadaDeDia } from './tablero.calculo';

const diaSiguiente = (fecha: string) => dateAFecha(new Date(fechaADate(fecha).getTime() + 86_400_000));

/**
 * Quién checó dónde (A-119c): lo que hicieron en el día supervisores y administradores (con llegada, falta y horas según el
 * horario base) y los guardias que checaron en las oficinas. Se calcula al momento; no guarda retardos ni faltas ni avisa.
 * La jefa (super admin) ve a todos; un admin, a su gente y a sí mismo.
 */
export class TableroChecadasService extends BaseService {
  constructor(
    private readonly repo: TableroRepository,
    private readonly audit: AuditLogger,
    private readonly ahora: () => Date = () => new Date(),
  ) {
    super();
  }

  private async configActual(): Promise<ConfigChecadas> {
    return (await this.repo.config()) ?? CONFIG_CHECADAS_BASE;
  }

  async tablero(filtro: TableroChecadasFiltro, cartera: number | undefined): Promise<TableroChecadas> {
    const ahora = this.ahora();
    const hoy = hoyISO(undefined, ahora);
    const fecha = filtro.fecha ?? hoy;
    const config = await this.configActual();
    const diaSinTrabajo = await this.repo.diaSinTrabajoDe(fecha);
    const esDiaLaboral = config.dias.includes(diaSemanaISO(fecha)) && !diaSinTrabajo;

    const [personas, rows] = await Promise.all([
      this.repo.personas(cartera, filtro.q),
      this.repo.checadasDelDia(inicioDelDia(fecha), inicioDelDia(diaSiguiente(fecha)), cartera),
    ]);

    const porEntrada = (entrada: ChecadaDeDia): JornadaDeDia => {
      const sigue = (tipo: string) => rows.find((r) => r.entradaId === entrada.id && r.tipo === tipo) ?? null;
      return { entrada, inicioComida: sigue('inicio_comida'), finComida: sigue('fin_comida'), salida: sigue('salida') };
    };
    const delDia = (r: ChecadaDeDia) => r.tipo === 'entrada';

    // Supervisores y administradores: una fila por persona, con su primera entrada del día.
    const filas: FilaChecadasZona[] = personas.map((p) => {
      const entrada = rows.find((r) => r.usuarioId === p.id && delDia(r)) ?? null;
      const jornada: JornadaDeDia = entrada ? porEntrada(entrada) : { entrada: null, inicioComida: null, finComida: null, salida: null };
      // Quien lleva turno (A-144) se evalúa con su horario y sus días; antes de la fecha en que lo recibió, cuenta el horario base.
      const turno = p.turno && (!p.turnoDesde || fecha >= p.turnoDesde) ? p.turno : null;
      const horario = turno ? { horaEntrada: turno.horaEntrada, minutosJornada: turno.horas * 60 } : null;
      const diaLaboral = turno
        ? !diaSinTrabajo && trabajaEl(fecha, { tipo: 'fija', horas: turno.horas, dias: turno.dias, horaInicio: turno.horaEntrada, horaFin: null, desde: p.turnoDesde ?? '2000-01-01', hasta: null })
        : esDiaLaboral;
      const ev = evaluarDia({ config, fecha, hoy, ahora, esDiaLaboral: diaLaboral, excluida: p.noChecaZona, jornada, horario });
      return {
        persona: { id: p.id, nombre: p.nombre, rol: p.rol, noChecaZona: p.noChecaZona },
        turno: turno && { id: turno.id, nombre: turno.nombre, horaEntrada: turno.horaEntrada, horaSalida: horaSalida(turno.horas, turno.horaEntrada) },
        estado: ev.estado,
        minutosTarde: ev.minutosTarde,
        entrada: jornada.entrada && toChecada(jornada.entrada),
        inicioComida: jornada.inicioComida && toChecada(jornada.inicioComida),
        finComida: jornada.finComida && toChecada(jornada.finComida),
        salida: jornada.salida && toChecada(jornada.salida),
        minutosTrabajados: ev.minutosTrabajados,
        enCurso: ev.enCurso,
        sinSalida: ev.sinSalida,
        minutosComida: ev.minutosComida,
        comidaLarga: ev.comidaLarga,
      };
    });

    // Con zona elegida solo salen quienes entraron en ella.
    const enZona = (f: FilaChecadasZona) => filtro.zonaId === undefined || f.entrada?.zona?.id === filtro.zonaId;
    const personasFiltradas = filas.filter(enZona);

    // Guardias que checaron en las oficinas (entradas con la alerta `checada_oficina`).
    const q = filtro.q?.toLowerCase();
    const oficina: FilaOficina[] = rows
      .filter((r) => r.usuarioRol === ROLES.GUARDIA && delDia(r) && r.alertas.includes('checada_oficina'))
      .filter((r) => !q || r.usuarioNombre.toLowerCase().includes(q))
      .filter((r) => filtro.zonaId === undefined || r.zonaId === filtro.zonaId)
      .map((entrada) => {
        const salida = rows.find((r) => r.entradaId === entrada.id && r.tipo === 'salida') ?? null;
        return {
          guardia: { id: entrada.usuarioId, nombre: entrada.usuarioNombre },
          entrada: toChecada(entrada),
          salida: salida && toChecada(salida),
          motivo: entrada.motivoFuera,
          minutos: salida ? Math.max(0, Math.round((salida.registradaEn.getTime() - entrada.registradaEn.getTime()) / 60_000)) : null,
        };
      })
      .sort((a, b) => a.entrada.registradaEn.localeCompare(b.entrada.registradaEn));

    return {
      fecha,
      esDiaLaboral,
      diaSinTrabajo: diaSinTrabajo?.nombre ?? null,
      config,
      resumen: {
        aTiempo: personasFiltradas.filter((f) => f.estado === 'a_tiempo').length,
        tarde: personasFiltradas.filter((f) => f.estado === 'tarde').length,
        falta: personasFiltradas.filter((f) => f.estado === 'falta').length,
        alertas: personasFiltradas.filter((f) => [f.entrada, f.inicioComida, f.finComida, f.salida].some((c) => c && c.alertas.length > 0)).length,
      },
      personas: personasFiltradas,
      oficina,
    };
  }

  // ---------- Ajustes ----------

  async ajustes(cartera: number | undefined): Promise<AjustesChecadas> {
    const [config, dias, personas] = await Promise.all([this.configActual(), this.repo.diasSinTrabajo(), this.repo.personas(cartera)]);
    return {
      config,
      dias,
      personas: personas.map((p) => ({ id: p.id, nombre: p.nombre, rol: p.rol, noChecaZona: p.noChecaZona })),
    };
  }

  async guardarConfig(data: ConfigChecadas, ctx: AccionCtx): Promise<ConfigChecadas> {
    const antes = await this.configActual();
    await this.repo.guardarConfig(data, ctx.actorId);
    await this.audit.registrarAccion(ctx, 'checadas_zona.config', 'configuracion_checadas', 1, { antes, despues: data });
    return data;
  }

  async agregarDia(data: DiaSinTrabajoInput, ctx: AccionCtx): Promise<DiaSinTrabajo> {
    if (await this.repo.diaSinTrabajoDe(data.fecha)) {
      throw HttpError.conflict('Ese día ya está en la lista', [{ path: 'fecha', message: 'Ese día ya está en la lista' }]);
    }
    const dia = await this.repo.agregarDia(data.fecha, data.nombre, ctx.actorId);
    await this.audit.registrarAccion(ctx, 'checadas_zona.dia_sin_trabajo_agregar', 'dias_sin_trabajo', dia.id, { fecha: dia.fecha, nombre: dia.nombre });
    return dia;
  }

  async quitarDia(id: number, ctx: AccionCtx): Promise<void> {
    const dia = (await this.repo.diasSinTrabajo()).find((d) => d.id === id);
    if (!dia || !(await this.repo.quitarDia(id))) throw HttpError.notFound('Día no encontrado');
    await this.audit.registrarAccion(ctx, 'checadas_zona.dia_sin_trabajo_quitar', 'dias_sin_trabajo', id, { fecha: dia.fecha, nombre: dia.nombre });
  }

  /** Apaga o enciende "esta persona no checa" (solo gente de la cartera de quien lo pide). */
  async fijarNoChecaZona(usuarioId: number, valor: boolean, ctx: AccionCtx, cartera: number | undefined): Promise<PersonaChecada> {
    const p = await this.repo.persona(usuarioId);
    const visible = p && (p.rol === ROLES.SUPERVISOR || p.rol === ROLES.ADMIN || p.rol === ROLES.RH) && (cartera === undefined || p.propietarioId === cartera || p.id === cartera);
    if (!p || !visible) throw HttpError.notFound('Persona no encontrada');
    if (p.noChecaZona !== valor) {
      await this.repo.fijarNoChecaZona(usuarioId, valor);
      await this.audit.registrarAccion(ctx, 'checadas_zona.no_checa', 'usuarios', usuarioId, { persona: p.nombre, noChecaZona: valor });
    }
    return { ...p, noChecaZona: valor };
  }
}
