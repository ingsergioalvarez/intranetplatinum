import { sumarDiasFecha } from '@platinum/shared';
import { coordinadoresDeCobertura, sinRepetir } from '../avisos/duenos';
import { dateAFecha, fechaADate, inicioDelDia } from '../../core';
import { getPrisma } from '../../core/data/prisma';
import { PrismaAsistenciaRepository } from '../asistencia/asistencia.repository';
import type { PuestoCobertura, RealesCobertura } from './cobertura.calculo';

/** Datos que el cálculo de cobertura necesita además de los turnos programados. */
export abstract class CoberturaRepository {
  abstract sitio(id: number): Promise<{ id: number; nombre: string } | null>;
  /** Entradas, faltas y horas extra del sitio entre dos días (inclusive). */
  abstract reales(sitioId: number, desde: string, hasta: string): Promise<RealesCobertura>;
  /** Marca un aviso como enviado; false si ya lo estaba (para no repetirlo). */
  abstract marcarEnviado(clave: string): Promise<boolean>;
  /** A quién avisar de un sitio: su supervisor; sin supervisor, los admin. */
  abstract revisoresDe(sitioId: number): Promise<number[]>;
  /** Puestos con horario de los sitios activos (A-102): lo que cada sitio necesita cubrir. */
  async puestosDe(_sitioIds: number[] | null): Promise<PuestoCobertura[]> {
    return [];
  }
}

/** Margen antes de la primera hora del rango para las entradas de quien llega temprano. */
const MARGEN_MS = 3 * 3_600_000;
/** Una jornada abierta cuenta hasta 30 h después de su entrada (turnos de 24 h y un margen). */
const JORNADA_MS = 30 * 3_600_000;

export class PrismaCoberturaRepository extends CoberturaRepository {
  async sitio(id: number) {
    return getPrisma().sitio.findFirst({ where: { id, deletedAt: null }, select: { id: true, nombre: true } });
  }

  async reales(sitioId: number, desde: string, hasta: string): Promise<RealesCobertura> {
    const db = getPrisma();
    const inicio = inicioDelDia(desde);
    const fin = inicioDelDia(sumarDiasFecha(hasta, 1));
    const [turnosDia, entradas, extras] = await Promise.all([
      db.turnoDia.findMany({
        where: { sitioId, programadaEntrada: { gte: inicio, lt: fin } },
        select: { usuarioId: true, programadaEntrada: true, entradaId: true, noSePresentoEn: true, faltaEn: true },
      }),
      // También las de las últimas horas antes del rango: una jornada abierta puede cubrir el primer turno.
      db.marcacion.findMany({
        where: { sitioId, tipo: 'entrada', registradaEn: { gte: new Date(inicio.getTime() - JORNADA_MS), lt: fin } },
        select: { id: true, usuarioId: true, registradaEn: true },
      }),
      db.horaExtra.findMany({
        where: { sitioId, estado: { not: 'rechazada' }, fecha: { gte: fechaADate(desde), lte: fechaADate(hasta) } },
        select: { usuarioId: true, fecha: true },
      }),
    ]);
    const salidas = await db.marcacion.findMany({
      where: { entradaId: { in: entradas.map((e) => e.id) }, tipo: { in: ['salida', 'salida_extra'] } },
      select: { entradaId: true, registradaEn: true },
    });
    const ultimaSalida = new Map<number, Date>();
    for (const x of salidas) {
      const previa = ultimaSalida.get(x.entradaId!);
      if (!previa || x.registradaEn > previa) ultimaSalida.set(x.entradaId!, x.registradaEn);
    }
    return {
      turnosDia,
      entradas: entradas.filter((e) => e.registradaEn.getTime() >= inicio.getTime() - MARGEN_MS),
      jornadas: entradas.map((e) => ({ usuarioId: e.usuarioId, desde: e.registradaEn, hasta: ultimaSalida.get(e.id) ?? null })),
      extras: extras.map((x) => ({ usuarioId: x.usuarioId, fecha: dateAFecha(x.fecha) })),
    };
  }

  async marcarEnviado(clave: string) {
    try {
      await getPrisma().avisoEnviado.create({ data: { clave } });
      return true;
    } catch {
      // Ya existía: el aviso se envió antes.
      return false;
    }
  }

  async puestosDe(sitioIds: number[] | null): Promise<PuestoCobertura[]> {
    const rows = await getPrisma().puesto.findMany({
      where: {
        deletedAt: null,
        horas: { not: null },
        horaEntrada: { not: null },
        ...(sitioIds ? { sitioId: { in: sitioIds } } : {}),
        sitio: { deletedAt: null, cliente: { deletedAt: null, estatus: 'activo' } },
      },
      select: { id: true, nombre: true, horas: true, horaEntrada: true, presentes: true, diasTipo: true, diasSemana: true, sitio: { select: { id: true, nombre: true } } },
    });
    // El color de un puesto sale de su posición entre todos los del sitio (con o sin horario), igual que en Cobertura.
    const todos = await getPrisma().puesto.findMany({
      where: { deletedAt: null, sitioId: { in: [...new Set(rows.map((r) => r.sitio.id))] } },
      select: { id: true, sitioId: true },
      orderBy: { id: 'asc' },
    });
    const orden = new Map<number, number>();
    const porSitio = new Map<number, number>();
    for (const t of todos) {
      const n = porSitio.get(t.sitioId) ?? 0;
      orden.set(t.id, n);
      porSitio.set(t.sitioId, n + 1);
    }
    return rows.map((r) => ({
      orden: orden.get(r.id) ?? 0,
      id: r.id,
      sitio: r.sitio,
      nombre: r.nombre,
      horas: r.horas!,
      horaEntrada: r.horaEntrada!,
      presentes: r.presentes,
      dias: r.diasTipo === 'semanal' ? { tipo: 'semanal', semana: [0, 1, 2, 3, 4, 5, 6].filter((d) => ((r.diasSemana ?? 0) >> d) & 1) } : { tipo: 'diario' },
    }));
  }

  async revisoresDe(sitioId: number) {
    // Más quienes coordinan la cobertura de todos los sitios (A-222).
    return sinRepetir(await new PrismaAsistenciaRepository().revisoresDe({ sitioId, guardiaId: 0 }), await coordinadoresDeCobertura());
  }
}
