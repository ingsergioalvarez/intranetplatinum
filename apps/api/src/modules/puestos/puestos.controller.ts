import type { Request, Response } from 'express';
import type { IdParam, PuestoData } from '@platinum/shared';
import { BaseController } from '../../core';
import type { AlcanceFn } from '../sitios/alcance';
import type { PuestosService } from './puestos.service';

export class PuestosController extends BaseController {
  constructor(
    private readonly service: PuestosService,
    private readonly alcanceDe: AlcanceFn,
  ) {
    super();
  }

  listar = async (req: Request, res: Response) => this.ok(res, await this.service.listar(this.params<IdParam>(req).id));

  crear = async (req: Request, res: Response) =>
    this.created(res, await this.service.crear(this.params<IdParam>(req).id, this.body<PuestoData>(req), this.accionCtx(req)));

  actualizar = async (req: Request, res: Response) => {
    const { id, puestoId } = this.params<{ id: number; puestoId: number }>(req);
    return this.ok(res, await this.service.actualizar(id, puestoId, this.body<PuestoData>(req), this.accionCtx(req)));
  };

  eliminar = async (req: Request, res: Response) => {
    const { id, puestoId } = this.params<{ id: number; puestoId: number }>(req);
    await this.service.eliminar(id, puestoId, this.accionCtx(req));
    return this.noContent(res);
  };

  /** Estado de cobertura de los sitios de un cliente (la tarjeta de sitios de su ficha). */
  estadoDeCliente = async (req: Request, res: Response) =>
    this.ok(res, await this.service.estadoDeCliente(this.query<{ clienteId: number }>(req).clienteId, await this.alcanceDe(this.currentUser(req))));
}
