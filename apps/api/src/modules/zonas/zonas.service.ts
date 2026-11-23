import { puntoEnZona, type Zona, type ZonaData, type ZonasVista } from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, type AccionCtx } from '../../core';
import { paraGuardar, type ZonaRow, type ZonasRepository } from './zonas.repository';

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
  async vista(incluirBajas: boolean, sitioIds: Set<number> | null, verClientes = true): Promise<ZonasVista> {
    const [todas, sitios, sitiosSinCoordenadas] = verClientes
      ? await Promise.all([this.repo.listar(), this.repo.sitiosConCoordenadas(sitioIds), this.repo.sitiosSinCoordenadas(sitioIds)])
      : [await this.repo.listar(), [], []];
    const zonas = todas
      // El color sale de la posición entre todas, también las de baja, para que no cambie al darlas de baja.
      .map((z, orden) => {
        const base = aZona(z, orden, 0, 0);
        const dentro = sitios.filter((s) => puntoEnZona(base, s));
        return aZona(z, orden, dentro.length, new Set(dentro.map((s) => s.cliente.id)).size);
      })
      .filter((z) => incluirBajas || !z.deletedAt);
    return { zonas, sitios, sitiosSinCoordenadas, sinCoordenadas: sitiosSinCoordenadas.length, clientes: verClientes };
  }

  private async existente(id: number): Promise<ZonaRow> {
    const z = await this.repo.findById(id);
    if (!z) throw HttpError.notFound('Zona no encontrada');
    return z;
  }

  private async vistaDe(id: number): Promise<Zona> {
    const todas = await this.repo.listar();
    const i = todas.findIndex((z) => z.id === id);
    return aZona(todas[i], i, 0, 0);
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

const aZona = (z: ZonaRow, orden: number, sitios: number, clientes: number): Zona => ({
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
  deletedAt: z.deletedAt ? z.deletedAt.toISOString() : null,
});
