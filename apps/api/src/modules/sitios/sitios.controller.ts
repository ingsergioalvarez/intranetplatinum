import type { Request, Response } from 'express';
import { ROLES } from '@platinum/shared';
import type {
  AsignacionCreateData,
  AsignacionUpdate,
  AsignarTurnoData,
  IdParam,
  SupervisorSitioInput,
} from '@platinum/shared';
import { BaseController } from '../../core';
import type { SitiosService } from './sitios.service';

export class SitiosController extends BaseController {
  constructor(private readonly service: SitiosService) {
    super();
  }

  mios = async (req: Request, res: Response) =>
    this.ok(res, await this.service.misSitios(this.currentUser(req).id));

  /** Portal del cliente (A-38): los guardias de los sitios de su empresa. */
  delCliente = async (req: Request, res: Response) => {
    const { clienteId } = this.currentUser(req);
    return this.ok(res, clienteId ? await this.service.misGuardiasDelCliente(clienteId) : []);
  };

  listAsignaciones = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.listAsignaciones(
        this.params<IdParam>(req).id,
        this.query<{ historial?: boolean }>(req).historial ?? false,
      ),
    );

  asignar = async (req: Request, res: Response) =>
    this.created(
      res,
      await this.service.asignar(
        this.params<IdParam>(req).id,
        this.body<AsignacionCreateData>(req),
        this.accionCtx(req),
      ),
    );

  actualizarAsignacion = async (req: Request, res: Response) => {
    const { id, asignacionId } = this.params<{ id: number; asignacionId: number }>(req);
    return this.ok(
      res,
      await this.service.actualizarAsignacion(
        id,
        asignacionId,
        this.body<AsignacionUpdate>(req),
        this.accionCtx(req),
      ),
    );
  };

  guardiasDisponibles = async (req: Request, res: Response) =>
    this.ok(res, await this.service.guardiasDisponibles(this.currentUser(req)));

  asignarTurno = async (req: Request, res: Response) =>
    this.created(
      res,
      await this.service.asignarTurno(
        this.params<IdParam>(req).id,
        this.body<AsignarTurnoData>(req),
        this.accionCtx(req),
      ),
    );

  /** Guardias del sitio pendientes de turno (A-127). */
  pendientes = async (req: Request, res: Response) => this.ok(res, await this.service.pendientes(this.params<IdParam>(req).id));

  opciones = async (req: Request, res: Response) => this.ok(res, await this.service.opcionesParaGuardias(this.currentUser(req)));

  supervisores = async (req: Request, res: Response) =>
    this.ok(res, await this.service.supervisores(this.currentUser(req)));

  responsables = async (req: Request, res: Response) =>
    this.ok(res, await this.service.responsables(this.currentUser(req)));

  /** Para las rutas con `:id` de sitio (A-65). */
  exigirSitio = async (req: Request, sitioId: number) => this.service.exigirSitioEnCartera(sitioId, this.currentUser(req));

  asignarSupervisor = async (req: Request, res: Response) => {
    // Cambiar el supervisor de un sitio no entra en la cobertura de todos los sitios (A-222).
    await this.service.exigirSitioEnCartera(this.params<IdParam>(req).id, this.currentUser(req), true);
    await this.service.asignarSupervisor(
      this.params<IdParam>(req).id,
      this.body<SupervisorSitioInput>(req).supervisorId,
      this.accionCtx(req),
    );
    return this.noContent(res);
  };

  cancelarAsignacion = async (req: Request, res: Response) => {
    const { id, asignacionId } = this.params<{ id: number; asignacionId: number }>(req);
    const esAdmin = this.currentUser(req).rol === ROLES.ADMIN;
    await this.service.cancelarAsignacion(id, asignacionId, this.accionCtx(req), esAdmin);
    return this.noContent(res);
  };
}
