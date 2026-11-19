import {
  DIAS_REVISION_PUESTO,
  sumarDiasFecha,
  type EstadoSitio,
  type Puesto,
  type PuestoData,
} from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, hoyISO, type AccionCtx } from '../../core';
import type { TurnoProgramado } from '../asistencia/vigilancia';
import type { Alcance } from '../sitios/alcance';
import { calcularPuesto, estadoDeSitio } from './puestos.estado';
import type { PuestoRow, PuestosRepository } from './puestos.repository';

export type TurnosDelRango = (desde: string, hasta: string) => Promise<TurnoProgramado[]>;

const mismoNombre = (a: string, b: string) => a.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es');

/** Puestos de un sitio (A-102): lo que el sitio necesita cubrir y cómo va su cobertura. */
export class PuestosService extends BaseService {
  constructor(
    private readonly repo: PuestosRepository,
    private readonly turnos: TurnosDelRango,
    private readonly audit: AuditLogger,
    private readonly hoy: () => string = () => hoyISO(),
  ) {
    super();
  }

  private async turnosDe(sitioIds: number[]) {
    const hoy = this.hoy();
    const todos = await this.turnos(hoy, sumarDiasFecha(hoy, DIAS_REVISION_PUESTO - 1));
    const ids = new Set(sitioIds);
    return { hoy, turnos: todos.filter((t) => ids.has(t.sitio.id)) };
  }

  /** Los puestos de un sitio con su cobertura de los próximos días. */
  async listar(sitioId: number): Promise<Puesto[]> {
    const [rows, { hoy, turnos }] = await Promise.all([this.repo.delSitio(sitioId), this.turnosDe([sitioId])]);
    return rows.map((p) => calcularPuesto(p, turnos, hoy));
  }

  private async delSitio(sitioId: number, id: number): Promise<PuestoRow> {
    const p = await this.repo.find(id);
    if (!p || p.sitioId !== sitioId) throw HttpError.notFound('Puesto no encontrado');
    return p;
  }

  private async exigirNombreLibre(sitioId: number, nombre: string, excluirId?: number) {
    const otros = (await this.repo.delSitio(sitioId)).filter((p) => p.id !== excluirId);
    if (otros.some((p) => mismoNombre(p.nombre, nombre))) {
      throw HttpError.conflict('Ya hay un puesto con ese nombre en este sitio', [{ path: 'nombre', message: 'Ya hay un puesto con ese nombre' }]);
    }
  }

  async crear(sitioId: number, data: PuestoData, ctx: AccionCtx): Promise<Puesto> {
    if (!(await this.repo.existeSitio(sitioId))) throw HttpError.notFound('Sitio no encontrado');
    await this.exigirNombreLibre(sitioId, data.nombre);
    const p = await this.repo.crear(sitioId, data);
    await this.audit.registrarAccion(ctx, 'puestos.crear', 'puesto', p.id, { sitioId, nombre: p.nombre, horas: p.horas, horaEntrada: p.horaEntrada });
    const { hoy, turnos } = await this.turnosDe([sitioId]);
    return calcularPuesto(p, turnos, hoy);
  }

  async actualizar(sitioId: number, id: number, data: PuestoData, ctx: AccionCtx): Promise<Puesto> {
    const actual = await this.delSitio(sitioId, id);
    await this.exigirNombreLibre(sitioId, data.nombre, id);
    const p = await this.repo.actualizar(id, data);
    await this.audit.registrarAccion(ctx, 'puestos.actualizar', 'puesto', id, {
      sitioId,
      antes: { nombre: actual.nombre, horas: actual.horas, horaEntrada: actual.horaEntrada, presentes: actual.presentes, dias: actual.dias },
      despues: { nombre: p.nombre, horas: p.horas, horaEntrada: p.horaEntrada, presentes: p.presentes, dias: p.dias },
    });
    const { hoy, turnos } = await this.turnosDe([sitioId]);
    return calcularPuesto(p, turnos, hoy);
  }

  /** No se borra el último puesto del sitio ni uno con guardias asignados (primero se quitan sus asignaciones). */
  async eliminar(sitioId: number, id: number, ctx: AccionCtx): Promise<void> {
    const p = await this.delSitio(sitioId, id);
    if ((await this.repo.delSitio(sitioId)).length <= 1) throw HttpError.conflict('El sitio debe tener al menos un puesto');
    if ((await this.repo.asignacionesVigentes(id, this.hoy())) > 0) {
      throw HttpError.conflict('El puesto tiene guardias asignados: quita primero sus asignaciones');
    }
    await this.repo.eliminar(id);
    await this.audit.registrarAccion(ctx, 'puestos.eliminar', 'puesto', id, { sitioId, nombre: p.nombre });
  }

  /** Estado de cobertura de varios sitios (el peor de sus puestos con horario). */
  async estadoDeSitios(sitioIds: number[]): Promise<EstadoSitio[]> {
    if (sitioIds.length === 0) return [];
    const [rows, { hoy, turnos }] = await Promise.all([this.repo.deSitios(sitioIds), this.turnosDe(sitioIds)]);
    return sitioIds.map((id) =>
      estadoDeSitio(
        id,
        rows.filter((p) => p.sitioId === id).map((p) => calcularPuesto(p, turnos.filter((t) => t.sitio.id === id), hoy)),
      ),
    );
  }

  /** Estado de los sitios de un cliente que quien consulta puede ver. */
  async estadoDeCliente(clienteId: number, alcance: Alcance | null): Promise<EstadoSitio[]> {
    const ids = (await this.repo.sitiosDelCliente(clienteId)).filter((id) => !alcance || alcance.sitioIds.has(id));
    return this.estadoDeSitios(ids);
  }
}
