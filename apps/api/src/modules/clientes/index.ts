import { Router } from 'express';
import { z } from 'zod';
import {
  PERMISOS,
  accesoClienteSchema,
  clienteCreateSchema,
  clienteFiltroSchema,
  clienteUpdateSchema,
  contactoNuevoSchema,
  contactoSchema,
  idParamSchema,
  reglasAvisoSchema,
  sitioCrearSchema,
  sitioSchema,
} from '@platinum/shared';
import {
  AuditLogger,
  PrismaAuditLogger,
  authenticate,
  requirePermission,
  validate,
  type AppModule,
} from '../../core';
import { avisarConPrisma, type AvisarUsuarios } from '../avisos/avisar';
import { ClientesController } from './clientes.controller';
import { ClientesRepository, PrismaClientesRepository } from './clientes.repository';
import { ClientesService } from './clientes.service';

const contactoParams = idParamSchema.extend({ contactoId: z.coerce.number().int().positive() });
const sitioParams = idParamSchema.extend({ sitioId: z.coerce.number().int().positive() });

interface ClientesModuleDeps {
  repo?: ClientesRepository;
  audit?: AuditLogger;
  hoy?: () => string;
  /** Avisa al administrador dueño cuando un supervisor crea un cliente o un acceso (A-101). */
  avisar?: AvisarUsuarios;
}

/** Clientes, contactos y sitios (F2-02..F2-04). Fábrica para inyectar dobles en pruebas. */
export function createClientesModule({
  repo = new PrismaClientesRepository(),
  audit = new PrismaAuditLogger(),
  hoy,
  avisar = avisarConPrisma,
}: ClientesModuleDeps = {}): AppModule {
  const c = new ClientesController(new ClientesService(repo, audit, hoy, avisar));
  const ver = requirePermission(PERMISOS.CLIENTES_VER);
  const editar = requirePermission(PERMISOS.CLIENTES_EDITAR);
  const id = validate({ params: idParamSchema });

  const router = Router();
  router.use(authenticate);

  router.get('/', ver, validate({ query: clienteFiltroSchema }), c.list);
  router.get('/:id', ver, id, c.get);
  router.post(
    '/',
    requirePermission(PERMISOS.CLIENTES_CREAR),
    validate({ body: clienteCreateSchema }),
    c.create,
  );
  router.patch('/:id', editar, validate({ params: idParamSchema, body: clienteUpdateSchema }), c.update);
  router.patch('/:id/baja', requirePermission(PERMISOS.CLIENTES_BAJA), id, c.baja);
  router.patch('/:id/reactivar', requirePermission(PERMISOS.CLIENTES_BAJA), id, c.reactivar);

  // El acceso y los avisos del cliente los define quien tenga el permiso de accesos (A-29, A-30, A-101).
  router.get('/:id/accesos/disponibles', requirePermission(PERMISOS.CLIENTES_ACCESOS), id, c.accesosDisponibles);
  router.post(
    '/:id/accesos',
    requirePermission(PERMISOS.CLIENTES_ACCESOS),
    validate({ params: idParamSchema, body: accesoClienteSchema }),
    c.createAcceso,
  );

  router.put(
    '/:id/avisos',
    requirePermission(PERMISOS.CLIENTES_ACCESOS),
    validate({ params: idParamSchema, body: reglasAvisoSchema }),
    c.reglasAviso,
  );

  router.post(
    '/:id/contactos',
    editar,
    validate({ params: idParamSchema, body: contactoNuevoSchema }),
    c.createContacto,
  );
  router.put(
    '/:id/contactos/:contactoId',
    editar,
    validate({ params: contactoParams, body: contactoSchema }),
    c.updateContacto,
  );
  router.delete('/:id/contactos/:contactoId', editar, validate({ params: contactoParams }), c.deleteContacto);
  // Dar o quitar el acceso a la intranet de un contacto: administrador y, por defecto, supervisor (A-101).
  const accesos = requirePermission(PERMISOS.CLIENTES_ACCESOS);
  router.post('/:id/contactos/:contactoId/acceso', accesos, validate({ params: contactoParams }), c.darAcceso);
  router.delete('/:id/contactos/:contactoId/acceso', accesos, validate({ params: contactoParams }), c.quitarAcceso);

  router.post('/:id/sitios', editar, validate({ params: idParamSchema, body: sitioCrearSchema }), c.createSitio);
  router.put(
    '/:id/sitios/:sitioId',
    editar,
    validate({ params: sitioParams, body: sitioSchema }),
    c.updateSitio,
  );
  router.patch('/:id/sitios/:sitioId/baja', editar, validate({ params: sitioParams }), c.bajaSitio);
  router.patch('/:id/sitios/:sitioId/reactivar', editar, validate({ params: sitioParams }), c.reactivarSitio);

  return { name: 'clientes', basePath: 'clientes', router };
}

export const clientesModule = createClientesModule();
