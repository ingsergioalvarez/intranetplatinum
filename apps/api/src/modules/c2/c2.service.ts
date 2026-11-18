import {
  TIPOS_ACTIVIDAD_C2,
  TIPOS_DEL_GRUPO,
  type ActividadC2,
  type AvisoSupervisorC2Input,
  type BitacoraC2,
  type C2BitacoraQuery,
  type C2TableroQuery,
  type EmergenciasLista,
  type FilaAsistencia,
  type EventoC2,
  type NotaC2Input,
  type NotaSitioC2,
  type SitioC2,
  type TableroC2,
} from '@platinum/shared';
import { BaseService, HttpError, hoyISO, inicioDelDia, type AuthUser } from '../../core';
import { sinAvisos, type AvisarUsuarios } from '../avisos/avisar';
import type { Alcance } from '../sitios/alcance';
import type { C2Repository, EventoRow } from './c2.repository';
import { agruparPorCliente, calcularSitio, type SitioBase } from './estado';

const DIA_MS = 86_400_000;

/** Filas de asistencia de un día (todas, sin límite de cartera): las entrega la asistencia. */
export type DiaDeAsistencia = (fecha: string) => Promise<FilaAsistencia[]>;
/** Emergencias activas que le tocan a quien consulta. */
export type EmergenciasDelC2 = (activas: boolean, user: AuthUser) => Promise<EmergenciasLista>;

/** Una línea de la bitácora tal como la ve quien consulta. */
const aEvento = (f: EventoRow): EventoC2 => ({
  id: f.id,
  tipo: f.tipo,
  sitio: f.sitioNombre ? { id: f.sitioId, nombre: f.sitioNombre, cliente: f.clienteNombre ?? '' } : null,
  detalle: f.detalle,
  usuario: f.usuarioNombre,
  minutos: f.minutos,
  entidad: f.entidad === 'emergencia' || f.entidad === 'reporte' ? { tipo: f.entidad, id: f.entidadId ?? 0 } : null,
  createdAt: f.createdAt.toISOString(),
});

/**
 * Monitoreo del C2 (A-61, A-80). El C2 atiende emergencias (A-97): su pantalla muestra los SOS y los sitios con quién
 * está en cada uno, sin estados de asistencia. El C2 actúa con notas, avisos al supervisor y reportes; todo queda
 * registrado con quién lo hizo.
 */
export class C2Service extends BaseService {
  constructor(
    private readonly repo: C2Repository,
    private readonly dia: DiaDeAsistencia,
    private readonly emergencias: EmergenciasDelC2,
    private readonly avisar: AvisarUsuarios = sinAvisos,
    private readonly ahora: () => Date = () => new Date(),
  ) {
    super();
  }

  /** Estado de cada sitio ahora (sin el SOS), con su cliente. */
  async estados(alcance: Alcance | null = null): Promise<{ base: SitioBase; sitio: SitioC2 }[]> {
    const ahora = this.ahora();
    const hoy = hoyISO(undefined, ahora);
    // Ayer también: un turno de noche que empezó ayer sigue en curso después de medianoche.
    const ayer = hoyISO(undefined, new Date(ahora.getTime() - DIA_MS));
    const [sitios, deHoy, deAyer] = await Promise.all([this.repo.sitios(), this.dia(hoy), this.dia(ayer)]);
    const filas = [...deHoy, ...deAyer];
    return sitios
      .filter((s) => !alcance || alcance.sitioIds.has(s.id))
      .map((base) => ({ base, sitio: calcularSitio(base, filas, ahora) }));
  }

  async tablero({ q, page, limit, conSos, agrupar }: C2TableroQuery, user: AuthUser, alcance: Alcance | null = null): Promise<TableroC2> {
    const hoy = hoyISO(undefined, this.ahora());
    const [estados, emergencias, notas] = await Promise.all([
      this.estados(alcance),
      this.emergencias(true, user),
      this.repo.ultimasNotas(inicioDelDia(hoy)),
    ]);
    const sitiosConSos = new Set(emergencias.items.map((e) => e.sitio?.id).filter((id): id is number => !!id));
    const items = estados.map(({ base, sitio }) => {
      const nota = notas.get(sitio.id);
      return {
        cliente: base.cliente,
        sitio: {
          ...sitio,
          ...(sitiosConSos.has(sitio.id) && { estado: 'sos' as const }),
          ultimaNota: nota ? { texto: nota.texto, autor: nota.autor, en: nota.en.toISOString() } : null,
        },
      };
    });

    const resumen = { sitios: items.length, sos: emergencias.items.length };

    const texto = q?.toLowerCase();
    const visibles = items
      .filter((i) => !conSos || i.sitio.estado === 'sos')
      .filter(
        (i) =>
          !texto ||
          i.cliente.nombre.toLowerCase().includes(texto) ||
          i.sitio.nombre.toLowerCase().includes(texto) ||
          i.sitio.guardias.some((g) => g.nombre.toLowerCase().includes(texto)),
      );
    const desde = (page - 1) * limit;
    const clientes = agrupar ? agruparPorCliente(visibles) : [];
    // Vista normal: primero los SOS y, a igual caso, por cliente y sitio.
    const sitios = agrupar
      ? []
      : visibles.sort(
          (a, b) =>
            Number(b.sitio.estado === 'sos') - Number(a.sitio.estado === 'sos') ||
            a.cliente.nombre.localeCompare(b.cliente.nombre, 'es') ||
            a.sitio.nombre.localeCompare(b.sitio.nombre, 'es'),
        );
    return {
      generadoEn: this.ahora().toISOString(),
      resumen,
      emergencias: emergencias.items,
      sitios: sitios.slice(desde, desde + limit),
      clientes: clientes.slice(desde, desde + limit),
      total: agrupar ? clientes.length : sitios.length,
      page,
      limit,
    };
  }

  /**
   * Cada minuto. Apagado en A-97: el C2 ya no lleva el control de "sitio solo", así que no abre episodios, no avisa ni
   * escribe cambios de estado en la bitácora. Solo cierra en silencio los episodios que hubieran quedado abiertos (el
   * historial guardado no se borra).
   */
  async vigilar(): Promise<void> {
    const abiertos = await this.repo.episodiosAbiertos();
    const ahora = this.ahora();
    for (const a of abiertos) await this.repo.cerrarEpisodio(a.id, ahora, false);
  }

  /** Bitácora de un día (por defecto hoy): lo que pasó con los sitios y lo que hizo el C2. Los más nuevos primero. */
  async bitacora({ fecha, grupo, q }: C2BitacoraQuery, alcance: Alcance | null = null): Promise<BitacoraC2> {
    const dia = fecha ?? hoyISO(undefined, this.ahora());
    const desde = inicioDelDia(dia);
    const filas = await this.repo.eventos(desde, new Date(desde.getTime() + DIA_MS), {
      tipos: grupo === 'todo' ? undefined : TIPOS_DEL_GRUPO[grupo],
      q: q || undefined,
    });
    // Un admin de cartera solo ve lo de sus sitios.
    const visibles = alcance ? filas.filter((f) => f.sitioId !== null && alcance.sitioIds.has(f.sitioId)) : filas;
    return { fecha: dia, items: visibles.map(aEvento) };
  }

  /**
   * Lo último que hizo el C2 hoy (notas, avisos, reportes y respuestas a SOS) sobre los sitios de quien consulta: así
   * supervisor y admin ven al C2 sin entrar a su pantalla (A-82). Los más nuevos primero.
   */
  async actividad(alcance: Alcance | null = null, limite = 12): Promise<ActividadC2> {
    const desde = inicioDelDia(hoyISO(undefined, this.ahora()));
    const filas = await this.repo.eventos(desde, new Date(desde.getTime() + DIA_MS), { tipos: TIPOS_ACTIVIDAD_C2 });
    const visibles = alcance ? filas.filter((f) => f.sitioId !== null && alcance.sitioIds.has(f.sitioId)) : filas;
    return { items: visibles.slice(0, limite).map(aEvento), total: visibles.length };
  }

  /** La última nota del C2 de hoy en cada sitio de quien consulta: se ve en la asistencia del día. */
  async notasDelDia(alcance: Alcance | null = null): Promise<NotaSitioC2[]> {
    const notas = await this.repo.ultimasNotas(inicioDelDia(hoyISO(undefined, this.ahora())));
    return [...notas]
      .filter(([sitioId]) => !alcance || alcance.sitioIds.has(sitioId))
      .map(([sitioId, n]) => ({ sitioId, texto: n.texto, autor: n.autor, en: n.en.toISOString() }));
  }

  // ---------- Acciones del C2 sobre un sitio ----------

  private async sitioDelAlcance(sitioId: number, alcance: Alcance | null) {
    const sitio = await this.repo.sitioInfo(sitioId);
    if (!sitio || (alcance && !alcance.sitioIds.has(sitioId))) throw HttpError.notFound('Sitio no encontrado');
    return sitio;
  }

  /** Nota libre sobre un sitio: queda en la bitácora con quién la escribió. */
  async nota(sitioId: number, { texto }: NotaC2Input, user: AuthUser, alcance: Alcance | null = null) {
    await this.sitioDelAlcance(sitioId, alcance);
    await this.repo.registrarEvento({ tipo: 'nota', sitioId, detalle: texto, usuarioId: user.id });
  }

  /**
   * "Avisar al supervisor": le manda un aviso al supervisor del sitio y a los admin dueños de parte del C2 (con la
   * situación actual del sitio y, si quiere, un texto más) y lo deja en la bitácora.
   */
  async avisarSupervisor(sitioId: number, { mensaje }: AvisoSupervisorC2Input, user: AuthUser, alcance: Alcance | null = null) {
    const sitio = await this.sitioDelAlcance(sitioId, alcance);
    const destinatarios = (await this.repo.destinatariosDeSitio(sitioId)).filter((id) => id !== user.id);
    if (destinatarios.length === 0) throw HttpError.conflict('Este sitio no tiene supervisor ni administrador a quien avisar');
    const texto = `El C2 reporta que ${sitio.nombre} (${sitio.cliente.nombre}) necesita atención${mensaje ? `. ${mensaje}` : ''}`;
    await this.avisar(destinatarios, { tipo: 'c2_sitio', titulo: 'Aviso del C2', mensaje: texto, ruta: '/', urgente: true });
    await this.repo.registrarEvento({ tipo: 'aviso_supervisor', sitioId, detalle: texto, usuarioId: user.id });
    return { avisados: destinatarios.length };
  }
}
