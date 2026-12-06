import { TIPOS_ALERTA_ROSTRO, type TipoAlertaRostro, type TipoMarcacion } from '@platinum/shared';
import { getPrisma } from '../../core/data/prisma';

/** Una checada (de un sitio o de una zona) que pasó con alerta de rostro. */
export interface ChecadaConAlerta {
  id: string;
  origen: 'sitio' | 'zona';
  usuarioId: number;
  tipo: TipoMarcacion;
  registradaEn: Date;
  alertas: TipoAlertaRostro[];
  fotoClave: string | null;
  lugar: string | null;
}

export interface PersonaBasica {
  id: number;
  nombre: string;
  rol: string;
  activo: boolean;
  fotoClave: string | null;
}

/** El puntaje que dio el detector de pantalla en una checada dudosa (queda en la auditoría). */
export interface PuntajePantalla {
  usuarioId: number;
  fecha: Date;
  vida: number;
}

export interface RevisionDeAlertas {
  fecha: Date;
  porNombre: string | null;
}

/** Acceso a datos de las alertas de rostro (A-195). Sin ORM en la interfaz para poder probar con datos en memoria. */
export abstract class AlertasRostroRepository {
  /** Checadas con alguna alerta de rostro desde `desde`, en sitios y en zonas, de la más nueva a la más vieja. */
  abstract checadasConAlerta(desde: Date, usuarioId?: number): Promise<ChecadaConAlerta[]>;
  abstract personas(ids: number[]): Promise<Map<number, PersonaBasica>>;
  /** Última vez que RH marcó como revisadas las alertas de cada persona. */
  abstract ultimasRevisiones(ids: number[]): Promise<Map<number, RevisionDeAlertas>>;
  abstract puntajes(ids: number[], desde: Date): Promise<PuntajePantalla[]>;
}

const aTipos = (alertas: unknown): TipoAlertaRostro[] =>
  Array.isArray(alertas) ? TIPOS_ALERTA_ROSTRO.filter((t) => (alertas as unknown[]).includes(t)) : [];

/** Tope de filas por tabla: con cientos de personas y 30 días sobra, y evita traer de más si algo se descontrola. */
const TOPE = 20_000;

export class PrismaAlertasRostroRepository extends AlertasRostroRepository {
  async checadasConAlerta(desde: Date, usuarioId?: number) {
    const db = getPrisma();
    const donde = { registradaEn: { gte: desde }, fotoClave: { not: null }, ...(usuarioId ? { usuarioId } : {}) };
    const [sitios, zonas] = await Promise.all([
      db.marcacion.findMany({
        where: donde,
        orderBy: { registradaEn: 'desc' },
        take: TOPE,
        select: { id: true, usuarioId: true, tipo: true, registradaEn: true, alertas: true, fotoClave: true, sitio: { select: { nombre: true } } },
      }),
      db.checadaZona.findMany({
        where: donde,
        orderBy: { registradaEn: 'desc' },
        take: TOPE,
        select: { id: true, usuarioId: true, tipo: true, registradaEn: true, alertas: true, fotoClave: true, zonaNombre: true },
      }),
    ]);
    // El filtro de la alerta se hace aquí: el JSON de alertas es una lista corta y así no depende del dialecto del ORM.
    const filas: ChecadaConAlerta[] = [
      ...sitios.map((m) => ({ id: `s-${m.id}`, origen: 'sitio' as const, usuarioId: m.usuarioId, tipo: m.tipo as TipoMarcacion, registradaEn: m.registradaEn, alertas: aTipos(m.alertas), fotoClave: m.fotoClave, lugar: m.sitio?.nombre ?? null })),
      ...zonas.map((z) => ({ id: `z-${z.id}`, origen: 'zona' as const, usuarioId: z.usuarioId, tipo: z.tipo as TipoMarcacion, registradaEn: z.registradaEn, alertas: aTipos(z.alertas), fotoClave: z.fotoClave, lugar: z.zonaNombre })),
    ].filter((f) => f.alertas.length > 0);
    return filas.sort((a, b) => b.registradaEn.getTime() - a.registradaEn.getTime());
  }

  async personas(ids: number[]) {
    const mapa = new Map<number, PersonaBasica>();
    if (ids.length === 0) return mapa;
    const db = getPrisma();
    const [usuarios, rostros] = await Promise.all([
      db.usuario.findMany({
        where: { id: { in: ids } },
        select: { id: true, nombre: true, activo: true, deletedAt: true, rol: { select: { clave: true } } },
      }),
      db.rostroGuardia.findMany({
        where: { usuarioId: { in: ids }, reemplazadoEn: null, estado: { not: 'rechazado' } },
        orderBy: { id: 'desc' },
        select: { usuarioId: true, fotoClave: true },
      }),
    ]);
    const fotos = new Map<number, string>();
    for (const r of rostros) if (!fotos.has(r.usuarioId)) fotos.set(r.usuarioId, r.fotoClave);
    for (const u of usuarios) {
      mapa.set(u.id, { id: u.id, nombre: u.nombre, rol: u.rol.clave, activo: u.activo && !u.deletedAt, fotoClave: fotos.get(u.id) ?? null });
    }
    return mapa;
  }

  async ultimasRevisiones(ids: number[]) {
    const mapa = new Map<number, RevisionDeAlertas>();
    if (ids.length === 0) return mapa;
    const filas = await getPrisma().auditoria.findMany({
      where: { accion: 'asistencia.alertas_revisadas', entidad: 'usuarios', entidadId: { in: ids.map(String) } },
      orderBy: { fecha: 'desc' },
      select: { entidadId: true, fecha: true, usuario: { select: { nombre: true } } },
    });
    for (const f of filas) {
      const id = Number(f.entidadId);
      if (!mapa.has(id)) mapa.set(id, { fecha: f.fecha, porNombre: f.usuario?.nombre ?? null });
    }
    return mapa;
  }

  async puntajes(ids: number[], desde: Date) {
    if (ids.length === 0) return [];
    const filas = await getPrisma().auditoria.findMany({
      where: { accion: 'asistencia.posible_pantalla', usuarioId: { in: ids }, fecha: { gte: desde } },
      select: { usuarioId: true, fecha: true, datos: true },
    });
    return filas.flatMap((f) => {
      const vida = (f.datos as { vida?: unknown } | null)?.vida;
      return f.usuarioId !== null && typeof vida === 'number' ? [{ usuarioId: f.usuarioId, fecha: f.fecha, vida }] : [];
    });
  }
}
