import type { DiasPuesto, PuestoData } from '@platinum/shared';
import { getPrisma } from '../../core/data/prisma';
import { fechaADate } from '../../core';
import { diasDeDb } from '../turnos/dias';

/** Un puesto tal como se guarda (sin su estado de cobertura). */
export interface PuestoRow {
  id: number;
  sitioId: number;
  nombre: string;
  /** null = aún sin horario: no exige nada. */
  horas: number | null;
  horaEntrada: string | null;
  dias: DiasPuesto;
  presentes: number;
}

/** Puestos de los sitios (A-102). Borrado lógico. */
export abstract class PuestosRepository {
  abstract delSitio(sitioId: number): Promise<PuestoRow[]>;
  abstract deSitios(sitioIds: number[]): Promise<PuestoRow[]>;
  abstract find(id: number): Promise<PuestoRow | null>;
  abstract crear(sitioId: number, data: PuestoData | { nombre: string }): Promise<PuestoRow>;
  abstract actualizar(id: number, data: PuestoData): Promise<PuestoRow>;
  abstract eliminar(id: number): Promise<void>;
  /** Asignaciones vigentes o próximas ligadas al puesto. */
  abstract asignacionesVigentes(puestoId: number, hoy: string): Promise<number>;
  /** Sitios activos (sin baja) de un cliente. */
  abstract sitiosDelCliente(clienteId: number): Promise<number[]>;
  abstract existeSitio(id: number): Promise<boolean>;
}

const select = { id: true, sitioId: true, nombre: true, horas: true, horaEntrada: true, diasTipo: true, diasSemana: true, presentes: true } as const;

/** Columnas de la BD para los días de un puesto. */
export const puestoADb = (d: DiasPuesto) => ({
  diasTipo: d.tipo,
  diasSemana: d.tipo === 'semanal' ? d.semana.reduce((bits, dia) => bits | (1 << dia), 0) : null,
});

function aRow({ diasTipo, diasSemana, ...r }: { diasTipo: 'diario' | 'ciclo' | 'semanal'; diasSemana: number | null } & Omit<PuestoRow, 'dias'>): PuestoRow {
  const dias = diasDeDb({ diasTipo, diasTrabajo: null, diasDescanso: null, diasSemana });
  return { ...r, dias: dias?.tipo === 'semanal' ? dias : { tipo: 'diario' } };
}

export class PrismaPuestosRepository extends PuestosRepository {
  async delSitio(sitioId: number) {
    const rows = await getPrisma().puesto.findMany({ where: { sitioId, deletedAt: null }, select, orderBy: { id: 'asc' } });
    return rows.map(aRow);
  }

  async deSitios(sitioIds: number[]) {
    if (sitioIds.length === 0) return [];
    const rows = await getPrisma().puesto.findMany({ where: { sitioId: { in: sitioIds }, deletedAt: null }, select, orderBy: { id: 'asc' } });
    return rows.map(aRow);
  }

  async find(id: number) {
    const r = await getPrisma().puesto.findFirst({ where: { id, deletedAt: null }, select });
    return r && aRow(r);
  }

  async crear(sitioId: number, data: PuestoData | { nombre: string }) {
    const horario = 'dias' in data ? { horas: data.horas, horaEntrada: data.horaEntrada, ...puestoADb(data.dias), presentes: data.presentes } : {};
    return aRow(await getPrisma().puesto.create({ data: { sitioId, nombre: data.nombre, ...horario }, select }));
  }

  async actualizar(id: number, data: PuestoData) {
    return aRow(
      await getPrisma().puesto.update({
        where: { id },
        data: { nombre: data.nombre, horas: data.horas, horaEntrada: data.horaEntrada, ...puestoADb(data.dias), presentes: data.presentes },
        select,
      }),
    );
  }

  async eliminar(id: number) {
    await getPrisma().puesto.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  asignacionesVigentes(puestoId: number, hoy: string) {
    return getPrisma().sitioGuardia.count({
      where: { puestoId, OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fechaADate(hoy) } }] },
    });
  }

  async existeSitio(id: number) {
    return (await getPrisma().sitio.count({ where: { id } })) > 0;
  }

  async sitiosDelCliente(clienteId: number) {
    const rows = await getPrisma().sitio.findMany({ where: { clienteId, deletedAt: null }, select: { id: true } });
    return rows.map((s) => s.id);
  }
}
