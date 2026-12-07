import { Router } from 'express';
import { z } from 'zod';
import {
  PERMISOS,
  asignacionCreateSchema,
  asignacionUpdateSchema,
  asignarTurnoSchema,
  idParamSchema,
  puestoSchema,
  supervisorSitioSchema,
} from '@platinum/shared';
import {
  AuditLogger,
  PrismaAuditLogger,
  authenticate,
  requireAnyPermission,
  requirePermission,
  validate,
  type AppModule,
} from '../../core';
import { bitacoraConPrisma, type RegistrarBitacora } from '../bitacora/registrar';
import { avisarConPrisma, type AvisarUsuarios } from '../avisos/avisar';
import { PuestosController } from '../puestos/puestos.controller';
import { PrismaPuestosRepository, PuestosRepository } from '../puestos/puestos.repository';
import { PuestosService, type TurnosDelRango } from '../puestos/puestos.service';
import { PrismaVigilanciaRepository } from '../asistencia/vigilancia.repository';
import { alcanceConPrisma, type AlcanceFn } from './alcance';
import { MapaSitiosController, MapaSitiosRepository, PrismaMapaSitiosRepository } from './mapa';
import { BitacoraSitioController, BitacoraSitioRepository, PrismaBitacoraSitioRepository } from './bitacoraSitio';
import { SitiosController } from './sitios.controller';
import { PrismaSitiosRepository, SitiosRepository } from './sitios.repository';
import { SitiosService } from './sitios.service';

const asignacionParams = idParamSchema.extend({ asignacionId: z.coerce.number().int().positive() });
const puestoParams = idParamSchema.extend({ puestoId: z.coerce.number().int().positive() });
const historialQuery = z.object({ historial: z.stringbool().optional() });
const estadoQuery = z.object({ clienteId: z.coerce.number().int().positive() });

interface SitiosModuleDeps {
  repo?: SitiosRepository;
  audit?: AuditLogger;
  hoy?: () => string;
  avisar?: AvisarUsuarios;
  bitacora?: RegistrarBitacora;
  /** Puestos del sitio (A-102). */
  puestosRepo?: PuestosRepository;
  turnos?: TurnosDelRango;
  alcance?: AlcanceFn;
  /** Bitácora del sitio, leída de la auditoría (A-112). */
  bitacoraSitio?: BitacoraSitioRepository;
  /** Sitios para marcarlos en los mapas (A-217). */
  mapaRepo?: MapaSitiosRepository;
}

/** Asignación de guardias a sitios y "mis sitios" del guardia (F2-05). */
export function createSitiosModule({
  repo = new PrismaSitiosRepository(),
  audit = new PrismaAuditLogger(),
  hoy,
  avisar = avisarConPrisma,
  bitacora = bitacoraConPrisma,
  puestosRepo = new PrismaPuestosRepository(),
  turnos = (desde, hasta) => new PrismaVigilanciaRepository().turnosVigentes(desde, hasta),
  alcance = alcanceConPrisma,
  bitacoraSitio = new PrismaBitacoraSitioRepository(),
  mapaRepo = new PrismaMapaSitiosRepository(),
}: SitiosModuleDeps = {}): AppModule {
  const c = new SitiosController(new SitiosService(repo, audit, hoy, avisar, bitacora));
  const p = new PuestosController(new PuestosService(puestosRepo, turnos, audit, hoy), alcance);
  const b = new BitacoraSitioController(bitacoraSitio);
  const m = new MapaSitiosController(mapaRepo);
  const editar = requirePermission(PERMISOS.CLIENTES_EDITAR);

  const router = Router();
  router.use(authenticate);

  // Un admin solo toca los sitios de sus clientes (A-65).
  router.param('id', (req, _res, next, valor) => {
    const id = Number(valor);
    if (!Number.isInteger(id)) return next();
    c.exigirSitio(req, id).then(() => next(), next);
  });

  router.get('/mios', c.mios);
  // Los sitios con coordenadas para marcarlos en los mapas: todos para RH y administradores, solo los suyos para el supervisor (A-217).
  router.get('/mapa', requireAnyPermission(PERMISOS.CLIENTES_VER, PERMISOS.RUTAS_GESTIONAR), m.listar);
  // Cómo va la cobertura de los sitios de un cliente (tarjeta de sitios de su ficha, A-102).
  router.get('/estado-cobertura', requirePermission(PERMISOS.CLIENTES_VER), validate({ query: estadoQuery }), p.estadoDeCliente);
  // Portal del cliente (A-38): sus guardias asignados y quién cubre; solo el rol cliente.
  router.get('/del-cliente', requirePermission(PERMISOS.PORTAL_CLIENTE), c.delCliente);
  // Para elegir a quién asignar: guardias con su foto y lo que ya tienen (DA-37).
  router.get('/guardias-disponibles', editar, c.guardiasDisponibles);
  // Supervisor del sitio (DA-45).
  router.get('/supervisores', editar, c.supervisores);
  router.get('/responsables', editar, c.responsables);
  // Sitios que se pueden elegir al dar de alta o cambiar a un guardia, y los guardias que esperan su turno (A-127).
  router.get('/opciones', requireAnyPermission(PERMISOS.USUARIOS_CREAR, PERMISOS.USUARIOS_EDITAR, PERMISOS.CLIENTES_EDITAR), c.opciones);
  router.get('/:id/pendientes', requirePermission(PERMISOS.CLIENTES_VER), validate({ params: idParamSchema }), c.pendientes);
  router.put(
    '/:id/supervisor',
    editar,
    validate({ params: idParamSchema, body: supervisorSitioSchema }),
    c.asignarSupervisor,
  );
  // Bitácora del sitio: qué ha pasado con él, sus puestos, sus guardias y sus suplencias (A-112).
  router.get('/:id/bitacora', requirePermission(PERMISOS.CLIENTES_VER), validate({ params: idParamSchema }), b.listar);
  // Puestos del sitio: lo que necesita cubrir (A-102).
  router.get('/:id/puestos', requirePermission(PERMISOS.CLIENTES_VER), validate({ params: idParamSchema }), p.listar);
  router.post('/:id/puestos', editar, validate({ params: idParamSchema, body: puestoSchema }), p.crear);
  router.put('/:id/puestos/:puestoId', editar, validate({ params: puestoParams, body: puestoSchema }), p.actualizar);
  router.delete('/:id/puestos/:puestoId', editar, validate({ params: puestoParams }), p.eliminar);
  router.post(
    '/:id/turnos',
    editar,
    validate({ params: idParamSchema, body: asignarTurnoSchema }),
    c.asignarTurno,
  );
  router.delete(
    '/:id/guardias/:asignacionId',
    editar,
    validate({ params: asignacionParams }),
    c.cancelarAsignacion,
  );
  router.get(
    '/:id/guardias',
    requirePermission(PERMISOS.CLIENTES_VER),
    validate({ params: idParamSchema, query: historialQuery }),
    c.listAsignaciones,
  );
  router.post(
    '/:id/guardias',
    editar,
    validate({ params: idParamSchema, body: asignacionCreateSchema }),
    c.asignar,
  );
  router.patch(
    '/:id/guardias/:asignacionId',
    editar,
    validate({ params: asignacionParams, body: asignacionUpdateSchema }),
    c.actualizarAsignacion,
  );

  return { name: 'sitios', basePath: 'sitios', router };
}

export const sitiosModule = createSitiosModule();
