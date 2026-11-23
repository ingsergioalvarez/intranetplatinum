import {
  puntoEnZona,
  type SupervisorConZonas,
  type SupervisoresDeZona,
  type Zona,
  type ZonaCatalogo,
  type ZonaData,
  type ZonasVista,
} from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, type AccionCtx } from '../../core';
import { paraGuardar, type SupervisorBase, type ZonaRow, type ZonasRepository } from './zonas.repository';

const nombreRepetido = () =>
  HttpError.conflict('Ya existe una zona con ese nombre', [{ path: 'nombre', message: 'Ya existe una zona con ese nombre' }]);

/**
 * Zonas de checada de supervisores y administradores (A-117): un círculo o una forma dibujada, con una sola base
 * principal. No se borran: se dan de baja y se reactivan. Los sitios que caen dentro se cuentan al consultar (dato
 * calculado, no una asignación).
 */
export class ZonasService extends BaseService {
  constructor(
    private readonly repo: ZonasRepository,
    private readonly audit: AuditLogger,
  ) {
    super();
  }

  /**
   * Zonas (las de baja solo si se piden), los sitios con coordenadas para el mapa y los que no tienen, con su cliente y
   * su supervisor (A-117b). `sitioIds`: lo que ve quien consulta. Sin permiso de ver clientes solo se mandan las zonas.
   */
  async vista(incluirBajas: boolean, sitioIds: Set<number> | null, verClientes = true, cartera?: number): Promise<ZonasVista> {
    const [todas, sitios, sitiosSinCoordenadas, supervisores, asignaciones] = await Promise.all([
      this.repo.listar(),
      verClientes ? this.repo.sitiosConCoordenadas(sitioIds) : [],
      verClientes ? this.repo.sitiosSinCoordenadas(sitioIds) : [],
      this.repo.supervisores(cartera),
      this.repo.asignaciones(),
    ]);
    const activas = new Set(todas.filter((z) => !z.deletedAt).map((z) => z.id));
    const deSupervisores = new Set(supervisores.map((s) => s.id));
    const propias = asignaciones.filter((a) => deSupervisores.has(a.usuarioId));
    const zonas = todas
      // El color sale de la posición entre todas, también las de baja, para que no cambie al darlas de baja.
      .map((z, orden) => {
        const base = aZona(z, orden, 0, 0);
        const dentro = sitios.filter((s) => puntoEnZona(base, s));
        return aZona(z, orden, dentro.length, new Set(dentro.map((s) => s.cliente.id)).size, propias.filter((a) => a.zonaId === z.id).length);
      })
      .filter((z) => incluirBajas || !z.deletedAt);
    const conZona = new Set(propias.filter((a) => activas.has(a.zonaId)).map((a) => a.usuarioId));
    const supervisoresSinZona = supervisores.filter((s) => !conZona.has(s.id)).map((s) => ({ id: s.id, nombre: s.nombre }));
    return { zonas, sitios, sitiosSinCoordenadas, sinCoordenadas: sitiosSinCoordenadas.length, clientes: verClientes, supervisoresSinZona };
  }

  /** Zonas activas, para elegirlas al crear o editar a un supervisor. */
  async catalogo(): Promise<ZonaCatalogo[]> {
    const todas = await this.repo.listar();
    return todas
      .map((z, orden) => ({ z, orden }))
      .filter(({ z }) => !z.deletedAt)
      .map(({ z, orden }) => ({ id: z.id, nombre: z.nombre, esBase: z.esBase, forma: z.forma, radioM: z.radioM, orden }));
  }

  /** Un supervisor activo dentro de lo que ve quien consulta (la cartera de su administrador); si no, como si no existiera. */
  private async supervisorVisible(usuarioId: number, cartera: number | undefined): Promise<SupervisorBase> {
    const s = await this.repo.supervisor(usuarioId);
    if (!s || (cartera !== undefined && s.propietarioId !== cartera)) throw HttpError.notFound('Supervisor no encontrado');
    return s;
  }

  /** Los supervisores activos con sus zonas (también las de baja, marcadas) y si se quedaron sin ninguna zona activa. */
  async supervisoresConZonas(cartera: number | undefined): Promise<SupervisorConZonas[]> {
    const [todas, supervisores, asignaciones] = await Promise.all([this.repo.listar(), this.repo.supervisores(cartera), this.repo.asignaciones()]);
    const orden = new Map(todas.map((z, i) => [z.id, { z, i }]));
    return supervisores.map((s) => {
      const zonas = asignaciones
        .filter((a) => a.usuarioId === s.id && orden.has(a.zonaId))
        .map((a) => ({ id: a.zonaId, nombre: orden.get(a.zonaId)!.z.nombre, orden: orden.get(a.zonaId)!.i, activa: !orden.get(a.zonaId)!.z.deletedAt }))
        .sort((x, y) => x.orden - y.orden);
      return { id: s.id, nombre: s.nombre, email: s.email, zonas, sinZona: !zonas.some((z) => z.activa) };
    });
  }

  /**
   * Fija las zonas activas de un supervisor (al menos una; es lo que pide el alta y la edición de la persona). Las
   * asignaciones a zonas que están de baja se conservan, para que vuelvan al reactivar la zona.
   */
  async asignarZonas(usuarioId: number, zonaIds: number[], ctx: AccionCtx, cartera: number | undefined): Promise<SupervisorConZonas> {
    const sup = await this.supervisorVisible(usuarioId, cartera);
    const todas = await this.repo.listar();
    const activas = new Set(todas.filter((z) => !z.deletedAt).map((z) => z.id));
    if (zonaIds.some((id) => !activas.has(id))) {
      throw HttpError.badRequest('Una de las zonas no existe o está de baja', [{ path: 'zonaIds', message: 'Una de las zonas no existe o está de baja' }]);
    }
    const actuales = (await this.repo.asignaciones()).filter((a) => a.usuarioId === usuarioId).map((a) => a.zonaId);
    const actualesActivas = actuales.filter((id) => activas.has(id));
    const agregar = zonaIds.filter((id) => !actuales.includes(id));
    const quitar = actualesActivas.filter((id) => !zonaIds.includes(id));
    await this.repo.reemplazar(usuarioId, agregar, quitar);
    if (agregar.length > 0 || quitar.length > 0) {
      await this.audit.registrarAccion(ctx, 'zonas.asignar', 'usuarios', usuarioId, { supervisor: sup.nombre, antes: actualesActivas, despues: zonaIds });
    }
    return (await this.supervisoresConZonas(cartera)).find((s) => s.id === usuarioId)!;
  }

  /** Los supervisores de una zona y los que todavía no la tienen. `otrasZonas` = cuántas otras zonas activas tiene cada uno. */
  async supervisoresDeZona(zonaId: number, cartera: number | undefined): Promise<SupervisoresDeZona> {
    await this.existente(zonaId);
    const todos = await this.supervisoresConZonas(cartera);
    const tienen = todos.filter((s) => s.zonas.some((z) => z.id === zonaId));
    return {
      asignados: tienen.map((s) => ({ id: s.id, nombre: s.nombre, email: s.email, otrasZonas: s.zonas.filter((z) => z.activa && z.id !== zonaId).length })),
      disponibles: todos.filter((s) => !s.zonas.some((z) => z.id === zonaId)).map((s) => ({ id: s.id, nombre: s.nombre, email: s.email })),
    };
  }

  async agregarSupervisor(zonaId: number, usuarioId: number, ctx: AccionCtx, cartera: number | undefined): Promise<void> {
    const zona = await this.existente(zonaId);
    if (zona.deletedAt) throw HttpError.conflict('La zona está de baja: reactívala para asignarle supervisores');
    const sup = await this.supervisorVisible(usuarioId, cartera);
    const ya = (await this.repo.asignaciones()).some((a) => a.usuarioId === usuarioId && a.zonaId === zonaId);
    if (ya) return;
    await this.repo.reemplazar(usuarioId, [zonaId], []);
    await this.audit.registrarAccion(ctx, 'zonas.agregar_supervisor', 'zonas', zonaId, { zona: zona.nombre, supervisor: sup.nombre, usuarioId });
  }

  /**
   * Quita a un supervisor de una zona. No bloquea aunque sea su única zona: se queda "sin zona" (la pantalla avisa antes) y
   * hasta que le asignen otra sus checadas saldrán como "fuera de zona".
   */
  async quitarSupervisor(zonaId: number, usuarioId: number, ctx: AccionCtx, cartera: number | undefined): Promise<void> {
    const zona = await this.existente(zonaId);
    const sup = await this.supervisorVisible(usuarioId, cartera);
    const tiene = (await this.repo.asignaciones()).some((a) => a.usuarioId === usuarioId && a.zonaId === zonaId);
    if (!tiene) return;
    await this.repo.reemplazar(usuarioId, [], [zonaId]);
    await this.audit.registrarAccion(ctx, 'zonas.quitar_supervisor', 'zonas', zonaId, { zona: zona.nombre, supervisor: sup.nombre, usuarioId });
  }

  private async existente(id: number): Promise<ZonaRow> {
    const z = await this.repo.findById(id);
    if (!z) throw HttpError.notFound('Zona no encontrada');
    return z;
  }

  private async vistaDe(id: number): Promise<Zona> {
    const todas = await this.repo.listar();
    const i = todas.findIndex((z) => z.id === id);
    return aZona(todas[i], i, 0, 0, 0);
  }

  async crear(data: ZonaData, ctx: AccionCtx): Promise<Zona> {
    if (await this.repo.nombreOcupado(data.nombre)) throw nombreRepetido();
    const id = await this.repo.crear(paraGuardar(data));
    if (data.esBase) await this.repo.quitarBase(id);
    await this.audit.registrarAccion(ctx, 'zonas.crear', 'zonas', id, { ...data });
    return this.vistaDe(id);
  }

  async actualizar(id: number, data: ZonaData, ctx: AccionCtx): Promise<Zona> {
    const actual = await this.existente(id);
    if (actual.deletedAt) throw HttpError.conflict('La zona está de baja: reactívala para editarla');
    if (data.nombre !== actual.nombre && (await this.repo.nombreOcupado(data.nombre, id))) throw nombreRepetido();
    await this.repo.actualizar(id, paraGuardar(data));
    if (data.esBase) await this.repo.quitarBase(id);
    await this.audit.registrarAccion(ctx, 'zonas.editar', 'zonas', id, {
      antes: { nombre: actual.nombre, esBase: actual.esBase, forma: actual.forma, radioM: actual.radioM },
      despues: { ...data },
    });
    return this.vistaDe(id);
  }

  async darDeBaja(id: number, ctx: AccionCtx): Promise<void> {
    const z = await this.existente(id);
    if (z.deletedAt) throw HttpError.conflict('La zona ya está de baja');
    await this.repo.setActiva(id, false);
    await this.audit.registrarAccion(ctx, 'zonas.baja', 'zonas', id, { nombre: z.nombre, esBase: z.esBase });
  }

  async reactivar(id: number, ctx: AccionCtx): Promise<void> {
    const z = await this.existente(id);
    if (!z.deletedAt) throw HttpError.conflict('La zona ya está activa');
    await this.repo.setActiva(id, true);
    await this.audit.registrarAccion(ctx, 'zonas.reactivar', 'zonas', id, { nombre: z.nombre });
  }
}

const aZona = (z: ZonaRow, orden: number, sitios: number, clientes: number, supervisores = 0): Zona => ({
  id: z.id,
  nombre: z.nombre,
  esBase: z.esBase,
  forma: z.forma,
  lat: z.lat,
  lng: z.lng,
  radioM: z.radioM,
  puntos: z.puntos,
  notas: z.notas,
  orden,
  sitios,
  clientes,
  supervisores,
  deletedAt: z.deletedAt ? z.deletedAt.toISOString() : null,
});
