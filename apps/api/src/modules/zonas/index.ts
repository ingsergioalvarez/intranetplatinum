import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  PERMISOS,
  agregarSupervisorSchema,
  asignarZonasSchema,
  idParamSchema,
  supervisorDeZonaParamSchema,
  zonaSchema,
  zonasExcelFiltroSchema,
  type AgregarSupervisorInput,
  type AsignarZonasData,
  type IdParam,
  type ZonaData,
  type ZonasExcelFiltro,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseController,
  PrismaAuditLogger,
  authenticate,
  carteraDe,
  hoyISO,
  requireAnyPermission,
  requirePermission,
  tienePermiso,
  validate,
  type AppModule,
} from '../../core';
import { env } from '../../config/env';
import { alcanceConPrisma, type AlcanceFn } from '../sitios/alcance';
import { PrismaZonasRepository, ZonasRepository } from './zonas.repository';
import { ExcelSitiosRepository, PrismaExcelSitiosRepository, datosExcel, libroExcel, textoFiltros } from './zonas.excel';
import { ZonasService } from './zonas.service';

const filtroSchema = z.object({ bajas: z.enum(['1', 'true']).optional() });

class ZonasController extends BaseController {
  constructor(
    private readonly service: ZonasService,
    /** Un admin de cartera solo ve en el mapa los sitios de sus clientes. */
    private readonly alcanceDe: AlcanceFn,
    private readonly repo: ZonasRepository,
    private readonly excelRepo: ExcelSitiosRepository,
  ) {
    super();
  }

  list = async (req: Request, res: Response) => {
    const alcance = await this.alcanceDe(this.currentUser(req));
    const usuario = this.currentUser(req);
    return this.ok(
      res,
      await this.service.vista(!!this.query<{ bajas?: string }>(req).bajas, alcance?.sitioIds ?? null, tienePermiso(usuario, PERMISOS.CLIENTES_VER), carteraDe(usuario)),
    );
  };

  /** Excel de clientes y sitios por zona (A-121): lo mismo que la pestaña Clientes, con los filtros puestos. */
  excel = async (req: Request, res: Response) => {
    const filtro = this.query<ZonasExcelFiltro>(req);
    const ahora = new Date();
    const datos = await datosExcel(this.repo, this.excelRepo, filtro, carteraDe(this.currentUser(req)), ahora);
    const generado = `Generado el ${new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short', timeZone: env.APP_TIMEZONE }).format(ahora)}`;
    const buffer = await libroExcel(datos, textoFiltros(filtro, datos.nombres), generado);
    res
      .status(200)
      .set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="sitios-por-zona-${hoyISO(undefined, ahora)}.xlsx"`,
        'Cache-Control': 'private, no-store',
      })
      .send(buffer);
  };

  catalogo = async (_req: Request, res: Response) => this.ok(res, await this.service.catalogo());

  supervisores = async (req: Request, res: Response) => this.ok(res, await this.service.supervisoresConZonas(carteraDe(this.currentUser(req))));

  asignar = async (req: Request, res: Response) =>
    this.ok(res, await this.service.asignarZonas(this.params<{ id: number }>(req).id, this.body<AsignarZonasData>(req).zonaIds, this.accionCtx(req), carteraDe(this.currentUser(req))));

  deZona = async (req: Request, res: Response) =>
    this.ok(res, await this.service.supervisoresDeZona(this.params<IdParam>(req).id, carteraDe(this.currentUser(req))));

  agregar = async (req: Request, res: Response) => {
    await this.service.agregarSupervisor(this.params<IdParam>(req).id, this.body<AgregarSupervisorInput & { usuarioId: number }>(req).usuarioId, this.accionCtx(req), carteraDe(this.currentUser(req)));
    return this.noContent(res);
  };

  quitar = async (req: Request, res: Response) => {
    const p = this.params<{ id: number; usuarioId: number }>(req);
    await this.service.quitarSupervisor(p.id, p.usuarioId, this.accionCtx(req), carteraDe(this.currentUser(req)));
    return this.noContent(res);
  };

  create = async (req: Request, res: Response) => this.created(res, await this.service.crear(this.body<ZonaData>(req), this.accionCtx(req)));

  update = async (req: Request, res: Response) =>
    this.ok(res, await this.service.actualizar(this.params<IdParam>(req).id, this.body<ZonaData>(req), this.accionCtx(req)));

  baja = async (req: Request, res: Response) => {
    await this.service.darDeBaja(this.params<IdParam>(req).id, this.accionCtx(req));
    return this.noContent(res);
  };

  reactivar = async (req: Request, res: Response) => {
    await this.service.reactivar(this.params<IdParam>(req).id, this.accionCtx(req));
    return this.noContent(res);
  };
}

interface ZonasModuleDeps {
  repo?: ZonasRepository;
  audit?: AuditLogger;
  alcance?: AlcanceFn;
  excelSitios?: ExcelSitiosRepository;
}

/**
 * Zonas donde checan supervisores y administradores (A-117): solo quien tiene `zonas.gestionar`. Las zonas de cada
 * supervisor (A-118) también se piden y se fijan desde Usuarios, al crear o editar a la persona.
 */
export function createZonasModule({
  repo = new PrismaZonasRepository(),
  audit = new PrismaAuditLogger(),
  alcance = alcanceConPrisma,
  excelSitios = new PrismaExcelSitiosRepository(),
}: ZonasModuleDeps = {}): AppModule {
  const c = new ZonasController(new ZonasService(repo, audit), alcance, repo, excelSitios);
  const gestionar = requirePermission(PERMISOS.ZONAS_GESTIONAR);
  const id = validate({ params: idParamSchema });

  // Lo que usa Usuarios al crear o editar a un supervisor: basta con poder crear o editar usuarios.
  const desdeUsuarios = requireAnyPermission(PERMISOS.ZONAS_GESTIONAR, PERMISOS.USUARIOS_CREAR, PERMISOS.USUARIOS_EDITAR);
  const verDesdeUsuarios = requireAnyPermission(PERMISOS.ZONAS_GESTIONAR, PERMISOS.USUARIOS_VER);

  const router = Router();
  router.use(authenticate);
  router.get('/', gestionar, validate({ query: filtroSchema }), c.list);
  router.post('/', gestionar, validate({ body: zonaSchema }), c.create);
  router.get('/excel', gestionar, validate({ query: zonasExcelFiltroSchema }), c.excel);
  router.get('/catalogo', desdeUsuarios, c.catalogo);
  router.get('/supervisores', verDesdeUsuarios, c.supervisores);
  router.put('/supervisores/:id', desdeUsuarios, validate({ params: idParamSchema, body: asignarZonasSchema }), c.asignar);
  router.put('/:id', gestionar, validate({ params: idParamSchema, body: zonaSchema }), c.update);
  router.patch('/:id/baja', gestionar, id, c.baja);
  router.patch('/:id/reactivar', gestionar, id, c.reactivar);
  router.get('/:id/supervisores', gestionar, id, c.deZona);
  router.post('/:id/supervisores', gestionar, validate({ params: idParamSchema, body: agregarSupervisorSchema }), c.agregar);
  router.delete('/:id/supervisores/:usuarioId', gestionar, validate({ params: supervisorDeZonaParamSchema }), c.quitar);

  return { name: 'zonas', basePath: 'zonas', router };
}

export const zonasModule = createZonasModule();
