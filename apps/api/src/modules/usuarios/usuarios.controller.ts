import type { Request, Response } from 'express';
import { PERMISOS, type BitacoraPerfilQuery, type IdParam, type UsuarioCreate, type UsuarioFiltro, type UsuarioUpdate } from '@platinum/shared';
import { BaseController, tienePermiso } from '../../core';
import type { BitacoraPerfilService } from './bitacoraPerfil';
import type { UsuariosService } from './usuarios.service';

export class UsuariosController extends BaseController {
  constructor(
    private readonly service: UsuariosService,
    private readonly bitacoraPerfil: BitacoraPerfilService,
  ) {
    super();
  }

  list = async (req: Request, res: Response) =>
    this.paginated(res, await this.service.list(this.query<UsuarioFiltro>(req), this.currentUser(req)));

  get = async (req: Request, res: Response) =>
    this.ok(res, await this.service.getById(this.params<IdParam>(req).id, this.currentUser(req)));

  /** Bitácora completa del perfil (A-166). */
  bitacora = async (req: Request, res: Response) =>
    this.paginated(res, await this.bitacoraPerfil.delUsuario(this.params<IdParam>(req).id, this.query<BitacoraPerfilQuery>(req), tienePermiso(this.currentUser(req), PERMISOS.INFORMES_TIEMPO_EXTRA)));

  create = async (req: Request, res: Response) =>
    this.created(
      res,
      await this.service.crear(this.body<UsuarioCreate>(req), this.accionCtx(req), this.currentUser(req)),
    );

  update = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.actualizar(
        this.params<IdParam>(req).id,
        this.body<UsuarioUpdate>(req),
        this.accionCtx(req),
        this.currentUser(req),
      ),
    );

  superAdmin = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.cambiarSuperAdmin(
        this.params<IdParam>(req).id,
        this.body<{ activo: boolean }>(req).activo,
        this.accionCtx(req),
        this.currentUser(req),
      ),
    );

  baja = async (req: Request, res: Response) => {
    await this.service.darDeBaja(this.params<IdParam>(req).id, this.accionCtx(req), this.currentUser(req));
    return this.noContent(res);
  };

  reactivar = async (req: Request, res: Response) => {
    await this.service.reactivar(this.params<IdParam>(req).id, this.accionCtx(req), this.currentUser(req));
    return this.noContent(res);
  };

  resetPassword = async (req: Request, res: Response) =>
    this.ok(
      res,
      await this.service.resetPassword(this.params<IdParam>(req).id, this.accionCtx(req), this.currentUser(req)),
    );
}
