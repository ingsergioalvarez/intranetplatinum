import { Router } from 'express';
import { z } from 'zod';
import {
  PERMISOS,
  idParamSchema,
  usuarioCreateSchema,
  usuarioFiltroSchema,
  usuarioUpdateSchema,
} from '@platinum/shared';
import {
  AuditLogger,
  PrismaAuditLogger,
  authenticate,
  requirePermission,
  validate,
  type AppModule,
} from '../../core';
import { guardiaSitioConPrisma, type GuardiaSitioPuerto } from './guardia-sitio';
import { UsuariosController } from './usuarios.controller';
import { PrismaUsuariosRepository, UsuariosRepository } from './usuarios.repository';
import { UsuariosService } from './usuarios.service';

interface UsuariosModuleDeps {
  repo?: UsuariosRepository;
  audit?: AuditLogger;
  /** Sitios y avisos del guardia (A-127). */
  sitios?: GuardiaSitioPuerto;
}

/** Gestión de usuarios (F1-07..F1-10). Fábrica para inyectar dobles en pruebas. */
export function createUsuariosModule({
  repo = new PrismaUsuariosRepository(),
  audit = new PrismaAuditLogger(),
  sitios = guardiaSitioConPrisma(audit),
}: UsuariosModuleDeps = {}): AppModule {
  const c = new UsuariosController(new UsuariosService(repo, audit, sitios));
  const id = validate({ params: idParamSchema });

  const router = Router();
  router.use(authenticate);
  router.get('/', requirePermission(PERMISOS.USUARIOS_VER), validate({ query: usuarioFiltroSchema }), c.list);
  // El perfil y los cambios piden `usuarios.perfil` (administradores y RH, A-165); la lista de guardias también sirve a los
  // supervisores para elegirlos en un grupo o en un filtro.
  const oficina = requirePermission(PERMISOS.USUARIOS_PERFIL);
  router.get('/:id', oficina, requirePermission(PERMISOS.USUARIOS_VER), id, c.get);
  router.post(
    '/',
    oficina,
    requirePermission(PERMISOS.USUARIOS_CREAR),
    validate({ body: usuarioCreateSchema }),
    c.create,
  );
  router.patch(
    '/:id',
    oficina,
    requirePermission(PERMISOS.USUARIOS_EDITAR),
    validate({ params: idParamSchema, body: usuarioUpdateSchema }),
    c.update,
  );
  router.patch('/:id/baja', oficina, requirePermission(PERMISOS.USUARIOS_BAJA), id, c.baja);
  router.patch('/:id/reactivar', oficina, requirePermission(PERMISOS.USUARIOS_BAJA), id, c.reactivar);
  // Dar o quitar el super administrador: solo otro super administrador (lo exige el servicio).
  router.patch('/:id/super-admin', oficina, validate({ params: idParamSchema, body: z.object({ activo: z.boolean() }) }), c.superAdmin);
  router.post('/:id/reset-password', oficina, requirePermission(PERMISOS.USUARIOS_EDITAR), id, c.resetPassword);

  return { name: 'usuarios', basePath: 'usuarios', router };
}

export const usuariosModule = createUsuariosModule();
