import type { AlertaMarcacion, TipoMarcacion, ZonaParaChecar } from '@platinum/shared';
import { getPrisma } from '../../core/data/prisma';
import type { Prisma } from '../../generated/prisma/client';

/** Una checada en zonas tal como se guarda (A-119a). */
export interface ChecadaRow {
  id: number;
  idCliente: string;
  usuarioId: number;
  entradaId: number | null;
  tipo: TipoMarcacion;
  registradaEn: Date;
  lat: number | null;
  lng: number | null;
  precisionM: number | null;
  zonaId: number | null;
  zonaNombre: string | null;
  fueraDeZona: boolean;
  motivoFuera: string | null;
  nota: string | null;
  alertas: AlertaMarcacion[];
  fotoClave: string | null;
}

export interface NuevaChecada {
  idCliente: string;
  usuarioId: number;
  entradaId: number | null;
  tipo: TipoMarcacion;
  lat: number | null;
  lng: number | null;
  precisionM: number | null;
  zonaId: number | null;
  zonaNombre: string | null;
  fueraDeZona: boolean;
  motivoFuera: string | null;
  nota: string | null;
  alertas: AlertaMarcacion[];
  fotoClave?: string | null;
  rostroId?: number | null;
  rostroDistancia?: number | null;
  rostroIntentos?: number | null;
  /** Hora de la checada si se hizo sin conexión (si no, la del servidor). */
  registradaEn?: Date;
  recibidaEn?: Date;
  horaCelular?: Date | null;
  desfaseSeg?: number | null;
  ip?: string;
  userAgent?: string;
}

/** Checadas de supervisores y administradores en zonas (A-119a). */
export abstract class ChecadasRepository {
  abstract findByIdCliente(idCliente: string): Promise<ChecadaRow | null>;
  /** La jornada más reciente: su entrada y lo que sigue, en orden (vacío si nunca ha checado). */
  abstract ultimaJornada(usuarioId: number): Promise<ChecadaRow[]>;
  /** Las alertas de las últimas checadas con foto de la persona, de la más nueva a la más vieja (A-188). */
  abstract ultimasAlertasConFoto(usuarioId: number, cuantas: number): Promise<string[][]>;
  abstract crear(data: NuevaChecada): Promise<ChecadaRow>;
  /** Zonas activas con su forma; `orden` es la posición entre todas (da el color). */
  abstract zonasActivas(): Promise<ZonaParaChecar[]>;
  /** Ids de las zonas que tiene asignadas (también las de baja: solo se usa de referencia). */
  abstract misZonas(usuarioId: number): Promise<number[]>;
  /** La zona base (las oficinas de Platinum), si hay una activa. */
  async zonaBase(): Promise<ZonaParaChecar | null> {
    return (await this.zonasActivas()).find((z) => z.esBase) ?? null;
  }
}

const select = {
  id: true,
  idCliente: true,
  usuarioId: true,
  entradaId: true,
  tipo: true,
  registradaEn: true,
  lat: true,
  lng: true,
  precisionM: true,
  zonaId: true,
  zonaNombre: true,
  fueraDeZona: true,
  motivoFuera: true,
  nota: true,
  alertas: true,
  fotoClave: true,
} as const;

type Fila = Prisma.ChecadaZonaGetPayload<{ select: typeof select }>;

const aRow = (r: Fila): ChecadaRow => ({
  ...r,
  lat: r.lat === null ? null : Number(r.lat),
  lng: r.lng === null ? null : Number(r.lng),
  alertas: (r.alertas ?? []) as unknown as AlertaMarcacion[],
});

export class PrismaChecadasRepository extends ChecadasRepository {
  async findByIdCliente(idCliente: string) {
    const r = await getPrisma().checadaZona.findUnique({ where: { idCliente }, select });
    return r && aRow(r);
  }

  async ultimaJornada(usuarioId: number) {
    const db = getPrisma();
    const entrada = await db.checadaZona.findFirst({
      where: { usuarioId, tipo: 'entrada' },
      orderBy: [{ registradaEn: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    if (!entrada) return [];
    const rows = await db.checadaZona.findMany({
      where: { OR: [{ id: entrada.id }, { entradaId: entrada.id }] },
      orderBy: [{ registradaEn: 'asc' }, { id: 'asc' }],
      select,
    });
    return rows.map(aRow);
  }

  async ultimasAlertasConFoto(usuarioId: number, cuantas: number) {
    const rows = await getPrisma().checadaZona.findMany({
      where: { usuarioId, fotoClave: { not: null } },
      orderBy: [{ registradaEn: 'desc' }, { id: 'desc' }],
      take: cuantas,
      select: { alertas: true },
    });
    return rows.map((r) => (Array.isArray(r.alertas) ? (r.alertas as string[]) : []));
  }

  async crear(data: NuevaChecada) {
    const { alertas, ...resto } = data;
    const r = await getPrisma().checadaZona.create({ data: { ...resto, alertas: alertas as unknown as Prisma.InputJsonValue }, select });
    return aRow(r);
  }

  async zonasActivas() {
    const todas = await getPrisma().zona.findMany({ orderBy: { id: 'asc' } });
    return todas
      .map((z, orden) => ({ z, orden }))
      .filter(({ z }) => !z.deletedAt)
      .map(({ z, orden }) => ({
        id: z.id,
        nombre: z.nombre,
        esBase: z.esBase,
        forma: (z.forma === 'poligono' ? 'poligono' : 'circulo') as 'circulo' | 'poligono',
        lat: Number(z.lat),
        lng: Number(z.lng),
        radioM: z.radioM,
        puntos: Array.isArray(z.puntos) ? (z.puntos as unknown as { lat: number; lng: number }[]) : null,
        orden,
      }));
  }

  async misZonas(usuarioId: number) {
    const rows = await getPrisma().usuarioZona.findMany({ where: { usuarioId }, select: { zonaId: true } });
    return rows.map((r) => r.zonaId);
  }
}
