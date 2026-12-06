import type {
  AlertaMarcacion,
  ConclusionIncidencia,
  DecisionRetardo,
  EstadoRostro,
  GuardiaResumen,
  MotivoIncidencia,
  Rol,
  TipoAviso,
  TipoMarcacion,
} from '@platinum/shared';
import { tituloDeAviso, trabajaEl, PERMISOS } from '@platinum/shared';
import type { EntidadAviso } from '../avisos/atencion';
import { getPrisma } from '../../core/data/prisma';
import type { Prisma } from '../../generated/prisma/client';
import { adminsDe, type ContextoDueno } from '../avisos/duenos';
import { dateAFecha, fechaADate, hoyISO } from '../../core';
import { asignadaA, vigenteEn } from '../clientes/clientes.repository';
import { turnoDeDb } from '../sitios/sitios.repository';
import { diasDeDb, diasSelect } from '../turnos/dias';
import { notificarPush } from '../push/enviar';

export interface MarcacionRow {
  id: number;
  idCliente: string;
  usuarioId: number;
  entradaId: number | null;
  tipo: TipoMarcacion;
  registradaEn: Date;
  sitio: { id: number; nombre: string } | null;
  lat: number;
  lng: number;
  precisionM: number;
  distanciaM: number | null;
  alertas: AlertaMarcacion[];
  fotoClave: string | null;
  rostroId: number | null;
  rostroDistancia: number | null;
  rostroIntentos: number | null;
  programadaEntrada: Date | null;
  programadaSalida: Date | null;
}

export interface NuevaMarcacion {
  idCliente: string;
  usuarioId: number;
  sitioId: number | null;
  entradaId: number | null;
  tipo: TipoMarcacion;
  lat: number;
  lng: number;
  precisionM: number;
  distanciaM: number | null;
  alertas: AlertaMarcacion[];
  fotoClave?: string | null;
  rostroId?: number | null;
  rostroDistancia?: number | null;
  rostroIntentos?: number | null;
  programadaEntrada?: Date | null;
  programadaSalida?: Date | null;
  /** Cierres por un supervisor o marcas hechas sin conexión: la hora indicada (si no, la del servidor). */
  registradaEn?: Date;
  recibidaEn?: Date;
  horaCelular?: Date | null;
  desfaseSeg?: number | null;
  ip?: string;
  userAgent?: string;
}

export interface MarcacionGuardiaRow extends MarcacionRow {
  usuario: GuardiaResumen;
}

/** Guardia con asignación vigente en un día (directa o por grupo) y su sitio. */
export interface GuardiaAsignado {
  guardia: GuardiaResumen;
  sitio: { id: number; nombre: string };
  /** Horario de la asignación (null en asignaciones sin horario). */
  horaInicio?: string | null;
  horas?: number | null;
  /** Cubre este sitio ese día (DA-39). */
  cobertura?: boolean;
}

/** Rostro de un guardia (el último no reemplazado; vigente si no está rechazado). */
/** Con quién se parecía algo un rostro recién registrado: cuántas de sus fotos coincidieron (A-169). */
export interface ParecidoRostro {
  conId: number;
  conNombre: string;
  coinciden: number;
  de: number;
  distancia: number;
  /** Cuáles fotos del registro coincidieron (posición desde 0, en el orden en que se tomaron; A-174). Faltan en los registros anteriores. */
  fotos?: number[];
}

export interface RostroRow {
  id: number;
  usuarioId: number;
  estado: EstadoRostro;
  autoregistro: boolean;
  descriptores: number[][];
  fotoClave: string;
  fotos: string[];
  createdAt: Date;
  registradoPor: string;
  revisadoPor: string | null;
  revisadoEn: Date | null;
  motivoRechazo: string | null;
  parecido: ParecidoRostro | null;
}

/** Una persona que checa con su rostro vigente (si lo tiene), para la pantalla Rostros (A-167). */
export interface PersonaConRostro {
  id: number;
  nombre: string;
  email: string;
  rol: string;
  sitio: { id: number; nombre: string } | null;
  rostro: RostroRow | null;
}

export interface NuevoRostro {
  usuarioId: number;
  estado: EstadoRostro;
  autoregistro: boolean;
  descriptores: number[][];
  fotoClave: string;
  fotos: string[];
  registradoPorId: number;
  revisadoPorId?: number | null;
  revisadoEn?: Date | null;
  parecido?: ParecidoRostro | null;
}

export interface AvisoAsistencia {
  tipo: Extract<
    TipoAviso,
    | 'rostro_pendiente'
    | 'rostro_suplantacion'
    | 'rostro_duplicado'
    | 'rostro_pantalla'
    | 'rostro_reto'
    | 'rostro_aprobado'
    | 'rostro_rechazado'
    | 'cuenta_intento'
    | 'retardo'
    | 'marca_alerta'
  >;
  /** Título propio del aviso (A-22); sin él se usa el genérico del tipo. */
  titulo?: string;
  mensaje: string;
  ruta: string;
  /** Qué cosa atiende (A-54): al atenderla, el aviso se actualiza. */
  entidad?: EntidadAviso;
  /** Foto que se muestra en miniatura en la campanita. */
  fotoClave?: string | null;
}

/** Intento rechazado con su foto (DA-31). */
export interface IncidenciaRow {
  id: number;
  usuario: GuardiaResumen;
  motivo: MotivoIncidencia;
  tipoMarca: TipoMarcacion | null;
  fotoClave: string;
  /** Foto de referencia para comparar: la de la persona con quien coincidió (rostro de otro / registro duplicado) o, si no, la del guardia. */
  rostroRegistrado: string | null;
  rostroDe: { id: number; nombre: string; rol?: string } | null;
  /** Distancia entre la cara del intento y la de `rostroDe` (A-164). */
  distancia: number | null;
  /** Cuando quien intentó dijo «no soy esa persona». */
  reclamoEn: Date | null;
  /** Intentos iguales (misma cuenta, motivo y persona) en la media hora alrededor de este, solo en el detalle. */
  intentos: { n: number; minutos: number } | null;
  sitio: { id: number; nombre: string } | null;
  createdAt: Date;
  revisadaPor: string | null;
  revisadaEn: Date | null;
  conclusion: ConclusionIncidencia | null;
  nota: string | null;
}

/** Un intento rechazado en el que aparece una persona, como cuenta usada o como dueña de la cara (A-165). */
export interface IntentoPersonaRow {
  id: number;
  motivo: MotivoIncidencia;
  createdAt: Date;
  fotoClave: string;
  distancia: number | null;
  usuario: { id: number; nombre: string; rol?: string };
  rostroDe: { id: number; nombre: string; rol?: string } | null;
}

export interface NuevaIncidencia {
  usuarioId: number;
  motivo: MotivoIncidencia;
  tipoMarca: TipoMarcacion | null;
  fotoClave: string;
  rostroDeId: number | null;
  /** Qué tan cerca quedó la cara de la de `rostroDeId` (A-164). */
  distancia?: number | null;
  sitioId: number | null;
}

/** De quién es el aviso: el sitio (si lo hay) y el guardia. */
export interface DestinoRevision {
  sitioId: number | null;
  guardiaId: number;
}

export interface FiltroIncidencias {
  revisadas: boolean;
  conclusion?: ConclusionIncidencia;
  q?: string;
  guardiaId?: number;
  /** Solo estos guardias (supervisor: los de sus sitios, DA-45). */
  guardiaIds?: number[];
  skip: number;
  take: number;
}

/** Datos del usuario para validar el registro de su rostro. */
export interface UsuarioRostro {
  id: number;
  nombre: string;
  rol: Rol;
  activo: boolean;
  deletedAt: Date | null;
  /** Administrador dueño de su cartera: el único que aprueba su rostro (A-119d). */
  propietarioId: number | null;
}

/** Marcas de asistencia. Solo inserta y consulta: no hay edición ni borrado (DA-08). */
export abstract class AsistenciaRepository {
  abstract findByIdCliente(idCliente: string): Promise<MarcacionRow | null>;
  /** Última entrada del usuario y las marcas de esa jornada, en orden. Vacío si nunca ha marcado. */
  abstract ultimaJornada(usuarioId: number): Promise<MarcacionRow[]>;
  /** Las alertas de las últimas marcas con foto de la persona, de la más nueva a la más vieja (A-188: racha de verificación baja). */
  abstract ultimasAlertasConFoto(usuarioId: number, cuantas: number): Promise<string[][]>;
  /** Marcas de las jornadas cuya entrada cae en [desde, hasta). */
  abstract jornadasEntre(usuarioId: number, desde: Date, hasta: Date): Promise<MarcacionRow[]>;
  /** Coordenadas y radio de la geocerca; null si el sitio no tiene coordenadas. */
  abstract coordenadasSitio(sitioId: number): Promise<{ lat: number; lng: number; radioM: number } | null>;
  abstract nombreSitio(sitioId: number): Promise<string | null>;
  abstract crear(data: NuevaMarcacion): Promise<MarcacionRow>;
  abstract findMarca(id: number): Promise<MarcacionRow | null>;
  // ---- Vista de admin / supervisor (AS1-07) ----
  /** Jornadas de todos los guardias cuya entrada cae en [desde, hasta), con sus marcas. */
  abstract jornadasDeTodos(desde: Date, hasta: Date): Promise<MarcacionGuardiaRow[]>;
  /** Guardias activos con asignación vigente el día `AAAA-MM-DD` (sitio y cliente activos). */
  abstract guardiasAsignados(fecha: string): Promise<GuardiaAsignado[]>;
  abstract findGuardia(usuarioId: number): Promise<GuardiaResumen | null>;
  /** Foto de referencia vigente (la que no está rechazada) de cada guardia, para las listas (A-53). */
  abstract fotosVigentes(usuarioIds: number[]): Promise<Map<number, { fotoClave: string; aprobada: boolean }>>;
  // ---- Rostros (AS1-02) ----
  /** Último rostro no reemplazado del usuario (puede estar pendiente, aprobado o rechazado). */
  abstract rostroActual(usuarioId: number): Promise<RostroRow | null>;
  /**
   * Rostros vigentes (pendientes o aprobados) de los demás usuarios: para detectar una cara ya
   * registrada en otra cuenta y para saber si quien marca es otro guardia (1 a N).
   */
  abstract rostrosDeOtros(
    usuarioId: number,
  ): Promise<{ usuario: { id: number; nombre: string }; descriptores: number[][] }[]>;
  abstract findUsuarioRostro(usuarioId: number): Promise<UsuarioRostro | null>;
  /**
   * Borra definitivamente los rostros del usuario (vigente e historial). Devuelve las claves de
   * sus fotos para borrarlas del almacenamiento. Las fotos de marcas no se tocan.
   */
  abstract eliminarRostros(usuarioId: number): Promise<string[]>;
  /** Guarda el rostro nuevo y marca el anterior como reemplazado (una transacción). */
  abstract guardarRostro(data: NuevoRostro): Promise<RostroRow>;
  /** Aprueba o rechaza un rostro pendiente. */
  abstract revisarRostro(
    rostroId: number,
    data: { estado: 'aprobado' | 'rechazado'; revisadoPorId: number; motivoRechazo: string | null },
  ): Promise<RostroRow>;
  /** Rostros pendientes de revisión (los más antiguos primero), con su guardia. */
  abstract rostrosPendientes(): Promise<{ guardia: GuardiaResumen; rostro: RostroRow; propietarioId: number | null }[]>;
  /** A quién le toca revisar el rostro de esta persona: su administrador dueño; sin dueño, los super administradores (A-119d). */
  abstract revisoresDeRostro(usuarioId: number): Promise<number[]>;
  /** Super administradores activos (la jefa): reciben el aviso cuando un administrador registra su rostro (A-119d). */
  abstract superAdmins(): Promise<number[]>;
  // ---- Avisos en la campanita ----
  /** Usuarios activos que revisan rostros: admin y roles con el permiso `asistencia.rostros`. */
  /**
   * A quién avisar de algo de un guardia (DA-45): al supervisor del sitio; sin sitio, a los
   * supervisores de sus sitios de hoy; si no hay supervisor, a los admin.
   */
  abstract revisoresDe(destino: DestinoRevision): Promise<number[]>;
  abstract avisar(usuarioIds: number[], aviso: AvisoAsistencia): Promise<void>;
  // ---- Incidencias de rostro (DA-31) ----
  /** Devuelve el id de la incidencia creada. */
  abstract crearIncidencia(data: NuevaIncidencia): Promise<number>;
  /** Más recientes primero. */
  abstract incidencias(filtro: FiltroIncidencias): Promise<{ items: IncidenciaRow[]; total: number }>;
  abstract findIncidencia(id: number): Promise<IncidenciaRow | null>;
  /** Marca que quien intentó dijo «no soy esa persona» (A-164). */
  abstract reclamarIncidencia(id: number, en: Date): Promise<void>;
  /** Los intentos recientes en la cuenta de una persona o con su cara, más nuevos primero (A-165). */
  /** Todas las personas activas que checan (guardia, supervisor, administrador y RH), con su rostro vigente. */
  abstract personasConRostro(): Promise<PersonaConRostro[]>;
  abstract intentosDePersona(usuarioId: number, limite: number): Promise<IntentoPersonaRow[]>;
  abstract revisarIncidencia(
    id: number,
    data: { revisadaPorId: number; conclusion: ConclusionIncidencia; nota: string | null },
  ): Promise<IncidenciaRow>;
  /** Estado actual de los rostros con los que se marcó (para las alertas de "pendiente", AS1-14). */
  abstract estadosRostros(ids: number[]): Promise<Map<number, EstadoRostroActual>>;
  /** Retardos y salidas anticipadas ya justificados, por la marca que los originó (A-24). */
  abstract justificadasEn(
    marcacionIds: number[],
  ): Promise<{ marcacionId: number; tipo: 'retardo' | 'salida_anticipada' }[]>;
  // ---- Decisión ante un retardo (A-25) ----
  abstract findEventoRetardo(id: number): Promise<EventoRetardoRow | null>;
  /** Guarda lo que decidió el supervisor sobre un retardo. */
  abstract decidirRetardo(id: number, porId: number, decision: DecisionRetardo, en: Date): Promise<void>;
  /** Usuarios admin activos. */
  abstract admins(contexto?: ContextoDueno): Promise<number[]>;
}

/** Evento de bitácora de un retardo, con lo necesario para decidirlo. */
export interface EventoRetardoRow {
  id: number;
  tipo: string;
  usuarioId: number;
  marcacionId: number | null;
  justificadoEn: Date | null;
  decision: string | null;
}

export interface EstadoRostroActual {
  estado: EstadoRostro;
  revisadoEn: Date | null;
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
  distanciaM: true,
  alertas: true,
  fotoClave: true,
  rostroId: true,
  rostroDistancia: true,
  rostroIntentos: true,
  programadaEntrada: true,
  programadaSalida: true,
  sitio: { select: { id: true, nombre: true } },
} as const;

type Row = {
  id: number;
  idCliente: string;
  usuarioId: number;
  entradaId: number | null;
  tipo: TipoMarcacion;
  registradaEn: Date;
  lat: unknown;
  lng: unknown;
  precisionM: number;
  distanciaM: number | null;
  alertas: unknown;
  fotoClave: string | null;
  rostroId: number | null;
  rostroDistancia: number | null;
  rostroIntentos: number | null;
  programadaEntrada: Date | null;
  programadaSalida: Date | null;
  sitio: { id: number; nombre: string } | null;
};

const toRow = ({ lat, lng, alertas, ...r }: Row): MarcacionRow => ({
  ...r,
  lat: Number(lat),
  lng: Number(lng),
  alertas: (Array.isArray(alertas) ? alertas : []) as AlertaMarcacion[],
});

export class PrismaAsistenciaRepository extends AsistenciaRepository {
  async findByIdCliente(idCliente: string) {
    const r = await getPrisma().marcacion.findUnique({ where: { idCliente }, select });
    return r && toRow(r);
  }

  async ultimaJornada(usuarioId: number) {
    const entrada = await getPrisma().marcacion.findFirst({
      where: { usuarioId, tipo: 'entrada' },
      orderBy: { registradaEn: 'desc' },
      select: { id: true },
    });
    if (!entrada) return [];
    const rows = await getPrisma().marcacion.findMany({
      where: { OR: [{ id: entrada.id }, { entradaId: entrada.id }] },
      orderBy: [{ registradaEn: 'asc' }, { id: 'asc' }],
      select,
    });
    return rows.map(toRow);
  }

  async ultimasAlertasConFoto(usuarioId: number, cuantas: number) {
    const rows = await getPrisma().marcacion.findMany({
      where: { usuarioId, fotoClave: { not: null } },
      orderBy: [{ registradaEn: 'desc' }, { id: 'desc' }],
      take: cuantas,
      select: { alertas: true },
    });
    return rows.map((r) => (Array.isArray(r.alertas) ? (r.alertas as string[]) : []));
  }

  async jornadasEntre(usuarioId: number, desde: Date, hasta: Date) {
    const entradas = await getPrisma().marcacion.findMany({
      where: { usuarioId, tipo: 'entrada', registradaEn: { gte: desde, lt: hasta } },
      select: { id: true },
    });
    if (entradas.length === 0) return [];
    const ids = entradas.map((e) => e.id);
    const rows = await getPrisma().marcacion.findMany({
      where: { OR: [{ id: { in: ids } }, { entradaId: { in: ids } }] },
      orderBy: [{ registradaEn: 'asc' }, { id: 'asc' }],
      select,
    });
    return rows.map(toRow);
  }

  async coordenadasSitio(sitioId: number) {
    const s = await getPrisma().sitio.findUnique({
      where: { id: sitioId },
      select: { lat: true, lng: true, radioM: true },
    });
    return s?.lat != null && s.lng != null
      ? { lat: Number(s.lat), lng: Number(s.lng), radioM: s.radioM }
      : null;
  }

  async nombreSitio(sitioId: number) {
    return (
      (await getPrisma().sitio.findUnique({ where: { id: sitioId }, select: { nombre: true } }))?.nombre ??
      null
    );
  }

  async crear(data: NuevaMarcacion) {
    const r = await getPrisma().marcacion.create({ data, select });
    return toRow(r);
  }

  async findMarca(id: number) {
    const r = await getPrisma().marcacion.findUnique({ where: { id }, select });
    return r && toRow(r);
  }

  async jornadasDeTodos(desde: Date, hasta: Date) {
    const entradas = await getPrisma().marcacion.findMany({
      where: { tipo: 'entrada', registradaEn: { gte: desde, lt: hasta } },
      select: { id: true },
    });
    if (entradas.length === 0) return [];
    const ids = entradas.map((e) => e.id);
    const rows = await getPrisma().marcacion.findMany({
      where: { OR: [{ id: { in: ids } }, { entradaId: { in: ids } }] },
      orderBy: [{ registradaEn: 'asc' }, { id: 'asc' }],
      select: { ...select, usuario: { select: { id: true, nombre: true, email: true } } },
    });
    return rows.map(({ usuario, ...r }) => ({ ...toRow(r), usuario }));
  }

  async guardiasAsignados(fecha: string) {
    const usuarioActivo = { activo: true, deletedAt: null };
    const guardia = { select: { id: true, nombre: true, email: true } } as const;
    const rows = await getPrisma().sitioGuardia.findMany({
      where: {
        AND: [
          vigenteEn(fecha),
          { sitio: { deletedAt: null, cliente: { deletedAt: null, estatus: 'activo' } } },
        ],
        OR: [{ usuario: usuarioActivo }, { grupo: { deletedAt: null } }],
      },
      orderBy: [{ sitio: { nombre: 'asc' } }, { grupoId: 'asc' }],
      select: {
        tipo: true,
        turno: true,
        horas: true,
        horaInicio: true,
        horaFin: true,
        desde: true,
        hasta: true,
        ...diasSelect,
        sitio: { select: { id: true, nombre: true } },
        usuario: { select: { ...guardia.select, activo: true, deletedAt: true } },
        grupo: {
          select: { integrantes: { where: { usuario: usuarioActivo }, select: { usuario: guardia } } },
        },
      },
    });
    // Quien cubre otro sitio ese día aparece ahí; su sitio propio queda en pausa (DA-39).
    const coberturas = await getPrisma().cobertura.findMany({
      where: {
        canceladaEn: null,
        desde: { lte: fechaADate(fecha) },
        hasta: { gte: fechaADate(fecha) },
        usuario: usuarioActivo,
      },
      select: {
        horaInicio: true,
        horas: true,
        sitio: { select: { id: true, nombre: true } },
        usuario: guardia,
      },
    });
    const cubren = new Set(coberturas.map((c) => c.usuario.id));
    // Cambio de turno aprobado (TC-22): ese día no le toca su turno.
    const pausados = new Set(
      (
        await getPrisma().pausaTurno.findMany({
          where: { fecha: fechaADate(fecha) },
          select: { usuarioId: true },
        })
      ).map((p) => p.usuarioId),
    );
    // Un guardia aparece una vez (con su primer sitio), llegue directo o por grupo, y solo si ese día
    // le toca trabajar según su horario (DA-45).
    const vistos = new Map<number, GuardiaAsignado>();
    for (const c of coberturas) {
      vistos.set(c.usuario.id, {
        guardia: c.usuario,
        sitio: c.sitio,
        horaInicio: c.horaInicio,
        horas: c.horas,
        cobertura: true,
      });
    }
    for (const r of rows) {
      const { sitio, usuario, grupo, horaInicio } = r;
      const patron = {
        tipo: r.tipo,
        turno: turnoDeDb(r.turno),
        horas: r.horas,
        dias: diasDeDb(r),
        horaInicio,
        horaFin: r.horaFin,
        desde: dateAFecha(r.desde),
        hasta: r.hasta && dateAFecha(r.hasta),
      };
      if (!trabajaEl(fecha, patron)) continue;
      const directos = usuario && usuario.activo && !usuario.deletedAt ? [usuario] : [];
      const delGrupo = grupo?.integrantes.map((i) => i.usuario) ?? [];
      for (const { id, nombre, email } of [...directos, ...delGrupo]) {
        if (!vistos.has(id) && !cubren.has(id) && !pausados.has(id)) {
          vistos.set(id, { guardia: { id, nombre, email }, sitio, horaInicio, horas: r.horas });
        }
      }
    }
    return [...vistos.values()];
  }

  async fotosVigentes(usuarioIds: number[]) {
    if (usuarioIds.length === 0) return new Map<number, { fotoClave: string; aprobada: boolean }>();
    const rows = await getPrisma().rostroGuardia.findMany({
      where: { usuarioId: { in: usuarioIds }, reemplazadoEn: null, estado: { not: 'rechazado' } },
      orderBy: { id: 'desc' },
      select: { usuarioId: true, fotoClave: true, estado: true },
    });
    const mapa = new Map<number, { fotoClave: string; aprobada: boolean }>();
    for (const r of rows) if (!mapa.has(r.usuarioId)) mapa.set(r.usuarioId, { fotoClave: r.fotoClave, aprobada: r.estado === 'aprobado' });
    return mapa;
  }

  async findGuardia(usuarioId: number) {
    return getPrisma().usuario.findUnique({
      where: { id: usuarioId },
      select: { id: true, nombre: true, email: true },
    });
  }

  async rostroActual(usuarioId: number) {
    const r = await getPrisma().rostroGuardia.findFirst({
      where: { usuarioId, reemplazadoEn: null },
      orderBy: { id: 'desc' },
      select: rostroSelect,
    });
    return r && toRostro(r);
  }

  async rostrosDeOtros(usuarioId: number) {
    const rows = await getPrisma().rostroGuardia.findMany({
      where: {
        reemplazadoEn: null,
        estado: { in: ['pendiente', 'aprobado'] },
        usuarioId: { not: usuarioId },
        usuario: { deletedAt: null },
      },
      select: { descriptores: true, usuario: { select: { id: true, nombre: true, rol: { select: { clave: true } } } } },
    });
    return rows.map((r) => ({ usuario: { id: r.usuario.id, nombre: r.usuario.nombre, rol: r.usuario.rol.clave }, descriptores: r.descriptores as number[][] }));
  }

  async findUsuarioRostro(usuarioId: number) {
    const u = await getPrisma().usuario.findUnique({
      where: { id: usuarioId },
      select: { id: true, nombre: true, activo: true, deletedAt: true, propietarioId: true, rol: { select: { clave: true } } },
    });
    return u && { ...u, rol: u.rol.clave as Rol };
  }

  async eliminarRostros(usuarioId: number) {
    const rostros = await getPrisma().rostroGuardia.findMany({
      where: { usuarioId },
      select: { fotoClave: true, fotos: true },
    });
    await getPrisma().rostroGuardia.deleteMany({ where: { usuarioId } });
    return [...new Set(rostros.flatMap((r) => [r.fotoClave, ...fotosDe(r.fotos)]))];
  }

  async guardarRostro(data: NuevoRostro) {
    const [, r] = await getPrisma().$transaction([
      getPrisma().rostroGuardia.updateMany({
        where: { usuarioId: data.usuarioId, reemplazadoEn: null },
        data: { reemplazadoEn: new Date() },
      }),
      getPrisma().rostroGuardia.create({ data: { ...data, parecido: (data.parecido ?? undefined) as Prisma.InputJsonValue | undefined }, select: rostroSelect }),
    ]);
    return toRostro(r);
  }

  async revisarRostro(
    rostroId: number,
    data: { estado: 'aprobado' | 'rechazado'; revisadoPorId: number; motivoRechazo: string | null },
  ) {
    const r = await getPrisma().rostroGuardia.update({
      where: { id: rostroId },
      data: { ...data, revisadoEn: new Date() },
      select: rostroSelect,
    });
    return toRostro(r);
  }

  async rostrosPendientes() {
    const rows = await getPrisma().rostroGuardia.findMany({
      where: { estado: 'pendiente', reemplazadoEn: null, usuario: { deletedAt: null } },
      orderBy: { createdAt: 'asc' },
      select: { ...rostroSelect, usuario: { select: { id: true, nombre: true, email: true, propietarioId: true } } },
    });
    return rows.map(({ usuario: { propietarioId, ...guardia }, ...r }) => ({ guardia, rostro: toRostro(r), propietarioId }));
  }

  async superAdmins() {
    const rows = await getPrisma().usuario.findMany({ where: { esSuperAdmin: true, activo: true, deletedAt: null }, select: { id: true } });
    return rows.map((u) => u.id);
  }

  /** Quién revisa un rostro: todos los administradores (A-150). El rostro no importa: ya no hay carteras. */
  async revisoresDeRostro(_usuarioId: number) {
    const admins = await adminsDe({ permiso: [PERMISOS.ASISTENCIA_REVISAR_ROSTROS, PERMISOS.USUARIOS_PERFIL] });
    return admins.length > 0 ? admins : this.superAdmins();
  }

  async revisoresDe({ sitioId, guardiaId }: DestinoRevision) {
    const db = getPrisma();
    const activo = { activo: true, deletedAt: null };
    const supervisores = sitioId
      ? await db.sitio.findMany({
          where: { id: sitioId, supervisor: activo },
          select: { supervisorId: true },
        })
      : (
          await db.sitioGuardia.findMany({
            where: { ...asignadaA(guardiaId, hoyISO()), sitio: { supervisor: activo } },
            select: { sitio: { select: { supervisorId: true } } },
          })
        ).map((a) => a.sitio);
    const ids = [...new Set(supervisores.map((s) => s.supervisorId!))];
    if (ids.length) return ids;
    // Sin supervisor: los admin dueños del guardia y del cliente del sitio (A-65).
    return adminsDe({ guardiaId: guardiaId || null, sitioId, permiso: PERMISOS.ASISTENCIA_GESTIONAR });
  }

  async avisar(usuarioIds: number[], { tipo, titulo, mensaje, ruta, fotoClave = null, entidad }: AvisoAsistencia) {
    if (usuarioIds.length === 0) return;
    const t = tituloDeAviso(tipo, titulo);
    await getPrisma().aviso.createMany({
      data: usuarioIds.map((usuarioId) => ({
        usuarioId,
        tipo,
        titulo: t,
        mensaje: mensaje.slice(0, 255),
        ruta,
        fotoClave,
        entidad: entidad?.tipo ?? null,
        entidadId: entidad?.id ?? null,
      })),
    });
    notificarPush(usuarioIds, { tipo, titulo: t, mensaje, ruta });
  }

  async estadosRostros(ids: number[]) {
    if (ids.length === 0) return new Map<number, EstadoRostroActual>();
    const rows = await getPrisma().rostroGuardia.findMany({
      where: { id: { in: ids } },
      select: { id: true, estado: true, revisadoEn: true },
    });
    return new Map(rows.map((r) => [r.id, { estado: r.estado, revisadoEn: r.revisadoEn }]));
  }

  async justificadasEn(marcacionIds: number[]) {
    if (marcacionIds.length === 0) return [];
    const rows = await getPrisma().eventoBitacora.findMany({
      where: {
        marcacionId: { in: marcacionIds },
        tipo: { in: ['retardo', 'salida_anticipada'] },
        justificadoEn: { not: null },
      },
      select: { marcacionId: true, tipo: true },
    });
    return rows.flatMap((r) =>
      r.marcacionId !== null && (r.tipo === 'retardo' || r.tipo === 'salida_anticipada')
        ? [{ marcacionId: r.marcacionId, tipo: r.tipo }]
        : [],
    );
  }

  async findEventoRetardo(id: number) {
    return getPrisma().eventoBitacora.findUnique({
      where: { id },
      select: { id: true, tipo: true, usuarioId: true, marcacionId: true, justificadoEn: true, decision: true },
    });
  }

  async decidirRetardo(id: number, porId: number, decision: DecisionRetardo, en: Date) {
    await getPrisma().eventoBitacora.update({
      where: { id },
      data: { decision, decididoPorId: porId, decididoEn: en },
    });
  }

  admins(contexto?: ContextoDueno) {
    return adminsDe({ ...contexto, permiso: PERMISOS.ASISTENCIA_GESTIONAR });
  }

  async crearIncidencia(data: NuevaIncidencia) {
    const { id } = await getPrisma().incidenciaRostro.create({ data, select: { id: true } });
    return id;
  }

  async incidencias({ revisadas, conclusion, q, guardiaId, guardiaIds, skip, take }: FiltroIncidencias) {
    const where = {
      revisadaEn: revisadas ? { not: null } : null,
      ...(revisadas && conclusion && { conclusion }),
      ...(guardiaIds && { usuarioId: { in: guardiaIds } }),
      ...(guardiaId && { usuarioId: guardiaId }),
      ...(q && {
        OR: [
          { usuario: { nombre: { contains: q } } },
          { usuario: { email: { contains: q } } },
          { sitio: { nombre: { contains: q } } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      getPrisma().incidenciaRostro.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: incidenciaSelect,
      }),
      getPrisma().incidenciaRostro.count({ where }),
    ]);
    return { items: rows.map(toIncidencia), total };
  }

  async findIncidencia(id: number) {
    const prisma = getPrisma();
    const r = await prisma.incidenciaRostro.findUnique({ where: { id }, select: incidenciaSelect });
    if (!r) return null;
    const fila = toIncidencia(r);
    if (r.rostroDe) {
      const ventana = 30 * 60_000;
      const iguales = await prisma.incidenciaRostro.findMany({
        where: {
          usuarioId: r.usuario.id,
          motivo: r.motivo,
          rostroDeId: r.rostroDe.id,
          createdAt: { gte: new Date(r.createdAt.getTime() - ventana), lte: new Date(r.createdAt.getTime() + ventana) },
        },
        select: { createdAt: true },
      });
      const horas = iguales.map((i) => i.createdAt.getTime());
      fila.intentos = { n: iguales.length, minutos: Math.round((Math.max(...horas) - Math.min(...horas)) / 60_000) };
    }
    return fila;
  }

  async personasConRostro() {
    const rows = await getPrisma().usuario.findMany({
      where: { activo: true, deletedAt: null, rol: { clave: { in: ['guardia', 'supervisor', 'admin', 'rh'] } } },
      orderBy: { nombre: 'asc' },
      select: {
        id: true,
        nombre: true,
        email: true,
        rol: { select: { clave: true } },
        sitio: { select: { id: true, nombre: true } },
        rostros: { where: { reemplazadoEn: null }, orderBy: { id: 'desc' }, take: 1, select: rostroSelect },
      },
    });
    return rows.map(({ rostros, rol, ...p }) => ({ ...p, rol: rol.clave, rostro: rostros[0] ? toRostro(rostros[0]) : null }));
  }

  async intentosDePersona(usuarioId: number, limite: number) {
    const rows = await getPrisma().incidenciaRostro.findMany({
      where: { OR: [{ usuarioId }, { rostroDeId: usuarioId }] },
      orderBy: { createdAt: 'desc' },
      take: limite,
      select: {
        id: true,
        motivo: true,
        createdAt: true,
        fotoClave: true,
        distancia: true,
        usuario: { select: { id: true, nombre: true, rol: { select: { clave: true } } } },
        rostroDe: { select: { id: true, nombre: true, rol: { select: { clave: true } } } },
      },
    });
    return rows.map((r) => ({
      ...r,
      usuario: { id: r.usuario.id, nombre: r.usuario.nombre, rol: r.usuario.rol.clave },
      rostroDe: r.rostroDe && { id: r.rostroDe.id, nombre: r.rostroDe.nombre, rol: r.rostroDe.rol.clave },
    }));
  }

  async reclamarIncidencia(id: number, en: Date) {
    await getPrisma().incidenciaRostro.update({ where: { id }, data: { reclamoEn: en } });
  }

  async revisarIncidencia(
    id: number,
    data: { revisadaPorId: number; conclusion: ConclusionIncidencia; nota: string | null },
  ) {
    const r = await getPrisma().incidenciaRostro.update({
      where: { id },
      data: { ...data, revisadaEn: new Date() },
      select: incidenciaSelect,
    });
    return toIncidencia(r);
  }
}

const incidenciaSelect = {
  id: true,
  motivo: true,
  tipoMarca: true,
  fotoClave: true,
  createdAt: true,
  revisadaEn: true,
  conclusion: true,
  nota: true,
  distancia: true,
  reclamoEn: true,
  usuario: {
    select: {
      id: true,
      nombre: true,
      email: true,
      rol: { select: { clave: true } },
      rostros: {
        where: { reemplazadoEn: null },
        orderBy: { id: 'desc' },
        take: 1,
        select: { fotoClave: true },
      },
    },
  },
  rostroDe: {
    select: {
      id: true,
      nombre: true,
      rol: { select: { clave: true } },
      rostros: { where: { reemplazadoEn: null }, orderBy: { id: 'desc' }, take: 1, select: { fotoClave: true } },
    },
  },
  sitio: { select: { id: true, nombre: true } },
  revisadaPor: { select: { nombre: true } },
} as const;

function toIncidencia({
  usuario: { rostros, ...usuario },
  revisadaPor,
  rostroDe,
  ...r
}: {
  id: number;
  motivo: MotivoIncidencia;
  tipoMarca: TipoMarcacion | null;
  fotoClave: string;
  createdAt: Date;
  revisadaEn: Date | null;
  conclusion: ConclusionIncidencia | null;
  nota: string | null;
  distancia: number | null;
  reclamoEn: Date | null;
  usuario: Omit<GuardiaResumen, 'rol'> & { rol: { clave: string }; rostros: { fotoClave: string }[] };
  rostroDe: { id: number; nombre: string; rol: { clave: string }; rostros: { fotoClave: string }[] } | null;
  sitio: { id: number; nombre: string } | null;
  revisadaPor: { nombre: string } | null;
}): IncidenciaRow {
  // Si la cara coincidió con otra persona, la foto para comparar es la de esa persona (A-164).
  const referencia = rostroDe && (r.motivo === 'rostro_de_otro' || r.motivo === 'registro_duplicado') ? rostroDe.rostros[0]?.fotoClave : rostros[0]?.fotoClave;
  return {
    ...r,
    usuario: { ...usuario, rol: usuario.rol.clave },
    rostroDe: rostroDe && { id: rostroDe.id, nombre: rostroDe.nombre, rol: rostroDe.rol.clave },
    rostroRegistrado: referencia ?? null,
    intentos: null,
    revisadaPor: revisadaPor?.nombre ?? null,
  };
}

const fotosDe = (fotos: unknown) => (Array.isArray(fotos) ? (fotos as string[]) : []);

const rostroSelect = {
  id: true,
  usuarioId: true,
  estado: true,
  autoregistro: true,
  descriptores: true,
  fotoClave: true,
  fotos: true,
  parecido: true,
  createdAt: true,
  revisadoEn: true,
  motivoRechazo: true,
  registradoPor: { select: { nombre: true } },
  revisadoPor: { select: { nombre: true } },
} as const;

const toRostro = (r: {
  id: number;
  usuarioId: number;
  estado: EstadoRostro;
  autoregistro: boolean;
  descriptores: unknown;
  fotoClave: string;
  fotos: unknown;
  parecido: unknown;
  createdAt: Date;
  revisadoEn: Date | null;
  motivoRechazo: string | null;
  registradoPor: { nombre: string } | null;
  revisadoPor: { nombre: string } | null;
}): RostroRow => ({
  ...r,
  descriptores: r.descriptores as number[][],
  parecido: (r.parecido as ParecidoRostro | null) ?? null,
  // Registros anteriores al autoregistro solo guardaban la foto de referencia.
  fotos: fotosDe(r.fotos).length ? fotosDe(r.fotos) : [r.fotoClave],
  registradoPor: r.registradoPor?.nombre ?? 'Usuario eliminado',
  revisadoPor: r.revisadoPor?.nombre ?? null,
});
