import { centroDePuntos, type FormaZona, type PuntoZona, type SitioDeZona, type SitioEnMapa, type ZonaData } from '@platinum/shared';
import { Prisma } from '../../generated/prisma/client';
import { getPrisma } from '../../core/data/prisma';

/** Una zona como se guarda. */
export interface ZonaRow {
  id: number;
  nombre: string;
  esBase: boolean;
  forma: FormaZona;
  lat: number;
  lng: number;
  radioM: number | null;
  puntos: PuntoZona[] | null;
  notas: string | null;
  deletedAt: Date | null;
}

/** Lo que se guarda de una zona: el centro siempre (del círculo o de las esquinas). */
export interface ZonaGuardar {
  nombre: string;
  esBase: boolean;
  forma: FormaZona;
  lat: number;
  lng: number;
  radioM: number | null;
  puntos: PuntoZona[] | null;
  notas: string | null;
}

/** De lo que llega del formulario a lo que se guarda: el centro de las esquinas si es dibujada. */
export function paraGuardar(data: ZonaData): ZonaGuardar {
  if (data.forma === 'circulo') {
    return { nombre: data.nombre, esBase: data.esBase, forma: 'circulo', lat: data.lat, lng: data.lng, radioM: data.radioM, puntos: null, notas: data.notas };
  }
  const centro = centroDePuntos(data.puntos);
  return { nombre: data.nombre, esBase: data.esBase, forma: 'poligono', lat: centro.lat, lng: centro.lng, radioM: null, puntos: data.puntos, notas: data.notas };
}

/** Zonas de checada de supervisores y administradores (A-117). */
export abstract class ZonasRepository {
  /** Todas, con las de baja, en el orden en que se crearon (de ahí sale su color). */
  abstract listar(): Promise<ZonaRow[]>;
  abstract findById(id: number): Promise<ZonaRow | null>;
  abstract nombreOcupado(nombre: string, excluirId?: number): Promise<boolean>;
  abstract crear(data: ZonaGuardar): Promise<number>;
  abstract actualizar(id: number, data: ZonaGuardar): Promise<void>;
  /** Quita la marca de base principal a todas menos a `excepto`. */
  abstract quitarBase(excepto: number): Promise<void>;
  abstract setActiva(id: number, activa: boolean): Promise<void>;
  /** Sitios activos con coordenadas (de clientes activos). `sitioIds` null = todos. */
  abstract sitiosConCoordenadas(sitioIds: Set<number> | null): Promise<SitioEnMapa[]>;
  /** Sitios activos sin coordenadas. */
  abstract sitiosSinCoordenadas(sitioIds: Set<number> | null): Promise<SitioDeZona[]>;
  /** Supervisores activos; `cartera` = solo los de ese administrador (undefined = todos). */
  abstract supervisores(cartera: number | undefined): Promise<SupervisorBase[]>;
  /** Un supervisor activo (null si no existe, está de baja o no es supervisor). */
  abstract supervisor(usuarioId: number): Promise<SupervisorBase | null>;
  /** Quién tiene qué zona (incluye las zonas de baja: la asignación se conserva). */
  abstract asignaciones(): Promise<{ usuarioId: number; zonaId: number }[]>;
  /** Agrega y quita zonas de un supervisor en un solo paso. */
  abstract reemplazar(usuarioId: number, agregar: number[], quitar: number[]): Promise<void>;
}

/** Un supervisor activo (A-118). */
export interface SupervisorBase {
  id: number;
  nombre: string;
  email: string;
  /** Administrador dueño: define a qué cartera pertenece. */
  propietarioId: number | null;
}

const num = (d: Prisma.Decimal | number) => Number(d);

const aRow = (r: {
  id: number;
  nombre: string;
  esBase: boolean;
  forma: string;
  lat: Prisma.Decimal;
  lng: Prisma.Decimal;
  radioM: number | null;
  puntos: Prisma.JsonValue;
  notas: string | null;
  deletedAt: Date | null;
}): ZonaRow => ({
  id: r.id,
  nombre: r.nombre,
  esBase: r.esBase,
  forma: r.forma === 'poligono' ? 'poligono' : 'circulo',
  lat: num(r.lat),
  lng: num(r.lng),
  radioM: r.radioM,
  puntos: Array.isArray(r.puntos) ? (r.puntos as unknown as PuntoZona[]) : null,
  notas: r.notas,
  deletedAt: r.deletedAt,
});

const datos = (d: ZonaGuardar) => ({
  nombre: d.nombre,
  esBase: d.esBase,
  forma: d.forma,
  lat: d.lat,
  lng: d.lng,
  radioM: d.radioM,
  notas: d.notas,
});

const SELECT_SITIO = {
  id: true,
  nombre: true,
  lat: true,
  lng: true,
  cliente: { select: { id: true, nombreComercial: true, razonSocial: true } },
  supervisor: { select: { id: true, nombre: true } },
} as const;

const aSitio = (r: {
  id: number;
  nombre: string;
  cliente: { id: number; nombreComercial: string; razonSocial: string };
  supervisor: { id: number; nombre: string } | null;
}) => ({
  id: r.id,
  nombre: r.nombre,
  cliente: { id: r.cliente.id, nombre: r.cliente.nombreComercial, razonSocial: r.cliente.razonSocial },
  supervisor: r.supervisor,
});

export class PrismaZonasRepository extends ZonasRepository {
  async listar() {
    const rows = await getPrisma().zona.findMany({ orderBy: { id: 'asc' } });
    return rows.map(aRow);
  }

  async findById(id: number) {
    const r = await getPrisma().zona.findUnique({ where: { id } });
    return r ? aRow(r) : null;
  }

  async nombreOcupado(nombre: string, excluirId?: number) {
    const r = await getPrisma().zona.findFirst({
      where: { nombre, ...(excluirId ? { id: { not: excluirId } } : {}) },
      select: { id: true },
    });
    return !!r;
  }

  async crear(data: ZonaGuardar) {
    const r = await getPrisma().zona.create({
      data: { ...datos(data), ...(data.puntos ? { puntos: data.puntos as unknown as Prisma.InputJsonValue } : {}) },
      select: { id: true },
    });
    return r.id;
  }

  async actualizar(id: number, data: ZonaGuardar) {
    await getPrisma().zona.update({
      where: { id },
      data: { ...datos(data), puntos: data.puntos ? (data.puntos as unknown as Prisma.InputJsonValue) : Prisma.DbNull },
    });
  }

  async quitarBase(excepto: number) {
    await getPrisma().zona.updateMany({ where: { esBase: true, id: { not: excepto } }, data: { esBase: false } });
  }

  async setActiva(id: number, activa: boolean) {
    await getPrisma().zona.update({ where: { id }, data: { deletedAt: activa ? null : new Date() } });
  }

  async sitiosConCoordenadas(sitioIds: Set<number> | null) {
    const rows = await getPrisma().sitio.findMany({
      where: {
        deletedAt: null,
        lat: { not: null },
        lng: { not: null },
        cliente: { deletedAt: null, estatus: 'activo' },
        ...(sitioIds ? { id: { in: [...sitioIds] } } : {}),
      },
      select: { ...SELECT_SITIO },
      orderBy: { id: 'asc' },
    });
    return rows.map((r) => ({ ...aSitio(r), lat: num(r.lat!), lng: num(r.lng!) }));
  }

  async supervisores(cartera: number | undefined) {
    return getPrisma().usuario.findMany({
      where: { deletedAt: null, activo: true, rol: { clave: 'supervisor' }, ...(cartera !== undefined ? { propietarioId: cartera } : {}) },
      select: { id: true, nombre: true, email: true, propietarioId: true },
      orderBy: { nombre: 'asc' },
    });
  }

  supervisor(usuarioId: number) {
    return getPrisma().usuario.findFirst({
      where: { id: usuarioId, deletedAt: null, activo: true, rol: { clave: 'supervisor' } },
      select: { id: true, nombre: true, email: true, propietarioId: true },
    });
  }

  asignaciones() {
    return getPrisma().usuarioZona.findMany({ select: { usuarioId: true, zonaId: true } });
  }

  async reemplazar(usuarioId: number, agregar: number[], quitar: number[]) {
    const db = getPrisma();
    await db.$transaction([
      db.usuarioZona.deleteMany({ where: { usuarioId, zonaId: { in: quitar } } }),
      db.usuarioZona.createMany({ data: agregar.map((zonaId) => ({ usuarioId, zonaId })), skipDuplicates: true }),
    ]);
  }

  async sitiosSinCoordenadas(sitioIds: Set<number> | null) {
    const rows = await getPrisma().sitio.findMany({
      where: {
        deletedAt: null,
        OR: [{ lat: null }, { lng: null }],
        cliente: { deletedAt: null, estatus: 'activo' },
        ...(sitioIds ? { id: { in: [...sitioIds] } } : {}),
      },
      select: { ...SELECT_SITIO },
      orderBy: { id: 'asc' },
    });
    return rows.map((r) => ({ ...aSitio(r), lat: null, lng: null }));
  }
}
