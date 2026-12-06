import { sinHorasExtraPersonal, type HorasExtraPersonalPuerto } from '../horas-extra-personal/puerto';
import {
  DESFASE_RELOJ_MAX_SEG,
  HORAS_MAX_SIN_CONEXION,
  JORNADA_MAX_HORAS,
  distanciaMetros,
  puntoEnZona,
  textoMotivoOficina,
  TIPO_MARCACION_LABEL,
  UMBRAL_ROSTRO,
  UMBRAL_ROSTRO_LENTES,
  clasificarPunto,
  permitidasEnZona,
  textoMotivoFuera,
  type AlertaMarcacion,
  type ChecadaZona,
  type ChecadaOficinaCreateData,
  type ChecadaZonaCreateData,
  type EstadoChecadaZona,
  type JornadaZona,
  type MiRostro,
  type MotivoIncidencia,
  type RostroRegistro,
  type RostroRegistroInput,
  type TipoMarcacion,
} from '@platinum/shared';
import { BaseService, HttpError, detectarImagen, firmarArchivo, type RequestContext, type StorageService } from '../../core';
import type { ArchivoSubido as FotoDeRostro } from '../asistencia/asistencia.service';
import type { ChecadaRow, ChecadasRepository } from './checadas.repository';

/** Foto subida con la checada. */
export interface ArchivoSubido {
  buffer: Buffer;
  originalname?: string;
  mimetype?: string;
}

/** Lo que las checadas en zonas toman del reconocimiento facial de los guardias (el mismo, sin copiarlo). */
export interface RostrosPuerto {
  miRostro(usuarioId: number): Promise<MiRostro>;
  identificar(
    usuarioId: number,
    descriptor: number[] | undefined,
    conLentes?: boolean,
  ): Promise<{
    propio: { id: number; estado: string } | null;
    distancia: number | null;
    otro: { usuario: { id: number; nombre: string }; distancia: number } | null;
  }>;
  registrar(usuarioId: number, input: RostroRegistroInput, archivos: FotoDeRostro[] | undefined, ctx: RequestContext): Promise<RostroRegistro>;
  /** Alertas de rostro que no bloquean («Verificación baja», «Posible pantalla»): un solo aviso a quien revisa por racha de 3 (A-188, A-193). */
  alertaDeRostro(usuarioId: number, alerta: 'rostro_no_coincide' | 'posible_pantalla', previas: string[][], ctx: RequestContext, vida?: number): Promise<void>;
  incidencia(
    usuarioId: number,
    datos: { motivo: MotivoIncidencia; rostroDe: { id: number; nombre: string } | null; tipo: TipoMarcacion | null; sitioId: number | null; distancia?: number | null },
    foto: { buffer: Buffer; mime: string },
    ctx: RequestContext,
  ): Promise<number | void>;
}

/** Lo que se le avisa a la gente cuando un guardia checa en las oficinas (campanita al guardia y a su supervisor, A-119b). */
export interface AvisosPuerto {
  checadaOficina(usuarioId: number, tipo: 'entrada' | 'salida', motivo: string): Promise<void>;
}

/** Entrada y salida llevan foto con reconocimiento facial; la comida no. */
const CON_FOTO: TipoMarcacion[] = ['entrada', 'salida'];
/** Con más imprecisión que esto se avisa (no bloquea): la zona puede no ser la correcta. */
const PRECISION_AVISO_M = 500;

const errorFoto = (message: string) => HttpError.badRequest('Datos inválidos', [{ path: 'foto', message }]);

export const toChecada = (r: ChecadaRow): ChecadaZona => ({
  id: r.id,
  tipo: r.tipo,
  registradaEn: r.registradaEn.toISOString(),
  zona: r.zonaNombre ? { id: r.zonaId, nombre: r.zonaNombre } : null,
  fueraDeZona: r.fueraDeZona,
  motivoFuera: r.motivoFuera,
  nota: r.nota,
  lat: r.lat,
  lng: r.lng,
  precisionM: r.precisionM,
  alertas: r.alertas,
  foto: r.fotoClave ? firmarArchivo(r.fotoClave) : null,
});

/** La jornada de una persona a partir de sus checadas en orden (la primera es la entrada). */
function armarJornada(rows: ChecadaRow[]): JornadaZona | null {
  const entrada = rows.find((r) => r.tipo === 'entrada');
  if (!entrada) return null;
  const dePosterior = (tipo: TipoMarcacion) => {
    const r = rows.find((x) => x.tipo === tipo && x.id !== entrada.id);
    return r ? toChecada(r) : null;
  };
  return { entrada: toChecada(entrada), inicioComida: dePosterior('inicio_comida'), finComida: dePosterior('fin_comida'), salida: dePosterior('salida') };
}

const textoPermitidas = (permitidas: TipoMarcacion[]) => permitidas.map((t) => TIPO_MARCACION_LABEL[t].toLowerCase()).join(' o ');

/**
 * Checadas de supervisores y administradores en zonas (A-119a). Sin sitio ni turno, y sin bloquear nunca por la ubicación: se
 * guarda dónde estaba (en qué zona, fuera de todas o sin ubicación). Solo se pide motivo si hay señal y está fuera de TODAS las
 * zonas registradas (en cualquier zona, aunque no sea la suya, no). Sin GPS o sin internet checa igual, con alerta. La entrada y
 * la salida llevan foto con el mismo reconocimiento facial de los guardias.
 */
export class ChecadasService extends BaseService {
  constructor(
    private readonly repo: ChecadasRepository,
    private readonly rostros: RostrosPuerto,
    private readonly storage: StorageService,
    private readonly ahora: () => Date = () => new Date(),
    private readonly avisos: AvisosPuerto = { checadaOficina: async () => undefined },
    /** Horas extra del personal con turno (A-148): se avisa al checar una salida. */
    private readonly horasExtra: HorasExtraPersonalPuerto = sinHorasExtraPersonal,
  ) {
    super();
  }

  /** ¿Sigue abierta la jornada? Una entrada sin salida deja de contar pasadas las horas máximas. */
  private reciente(r: ChecadaRow) {
    return this.ahora().getTime() - r.registradaEn.getTime() < JORNADA_MAX_HORAS * 3_600_000;
  }

  private permitidas(rows: ChecadaRow[]): TipoMarcacion[] {
    const entrada = rows.find((r) => r.tipo === 'entrada');
    if (!entrada) return ['entrada'];
    const ultima = rows.at(-1)!;
    if (ultima.tipo !== 'salida' && !this.reciente(entrada)) return ['entrada'];
    return permitidasEnZona(ultima.tipo);
  }

  async estado(usuarioId: number): Promise<EstadoChecadaZona> {
    const [rows, zonas, misZonas, rostro] = await Promise.all([
      this.repo.ultimaJornada(usuarioId),
      this.repo.zonasActivas(),
      this.repo.misZonas(usuarioId),
      this.rostros.miRostro(usuarioId),
    ]);
    const entrada = rows.find((r) => r.tipo === 'entrada');
    return {
      // La última jornada se muestra mientras siga dentro del límite de horas (resumen "Hoy").
      jornada: entrada && this.reciente(entrada) ? armarJornada(rows) : null,
      permitidas: this.permitidas(rows),
      rostro,
      zonas,
      misZonas: misZonas.filter((id) => zonas.some((z) => z.id === id)),
    };
  }

  /** Primer registro del propio rostro (pendiente de revisión): todos lo hacen antes de su primera checada. */
  registrarRostro(usuarioId: number, input: RostroRegistroInput, archivos: FotoDeRostro[] | undefined, ctx: RequestContext) {
    return this.rostros.registrar(usuarioId, input, archivos, ctx);
  }

  /** Sin rostro registrado (o rechazado) no se checa nada. */
  private async exigirRostro(usuarioId: number) {
    const { estado } = await this.rostros.miRostro(usuarioId);
    if (estado === 'sin_registro' || estado === 'rechazado') {
      throw new HttpError(409, 'ROSTRO_REQUERIDO', 'Antes de checar tienes que registrar tu rostro');
    }
  }

  /**
   * Foto de la checada con el reconocimiento facial de los guardias: el rostro debe ser el del titular (con conexión) y la foto
   * queda como evidencia. Agrega a `alertas` lo que corresponda.
   */
  private async verificarFoto(
    usuarioId: number,
    data: { tipo: TipoMarcacion; descriptor?: number[]; conLentes?: boolean; posiblePantalla?: boolean; vidaPantalla?: number; intento: number },
    foto: ArchivoSubido | undefined,
    ctx: RequestContext,
    alertas: AlertaMarcacion[],
    sinConexion: boolean,
  ) {
    const mime = foto && detectarImagen(foto.buffer);
    if (!foto || !mime) throw errorFoto('Toma tu foto para registrar la checada');

    const { propio, distancia, otro } = await this.rostros.identificar(usuarioId, data.descriptor, data.conLentes);
    if (otro) {
      const incidenciaId = await this.rostros.incidencia(
        usuarioId,
        { motivo: 'rostro_de_otro', rostroDe: otro.usuario, tipo: data.tipo, sitioId: null, distancia: otro.distancia },
        { buffer: foto.buffer, mime },
        ctx,
      );
      if (!sinConexion) {
        throw new HttpError(409, 'ROSTRO_DE_OTRO', 'El rostro frente a la cámara no corresponde al titular de esta cuenta', {
          rostroDe: otro.usuario.nombre,
          incidenciaId: incidenciaId ?? null,
        });
      }
      alertas.push('rostro_no_coincide');
    }
    if (!propio) {
      alertas.push('sin_rostro_registrado');
    } else {
      // Un parecido bajo ya no bloquea ni acusa (A-188): se registra con la alerta «Verificación baja» y su foto.
      if (distancia === null || distancia > (data.conLentes ? UMBRAL_ROSTRO_LENTES : UMBRAL_ROSTRO)) {
        if (!alertas.includes('rostro_no_coincide')) alertas.push('rostro_no_coincide');
        await this.rostros.alertaDeRostro(usuarioId, 'rostro_no_coincide', await this.repo.ultimasAlertasConFoto(usuarioId, 5), ctx);
      }
      if (propio.estado === 'pendiente') alertas.push('rostro_pendiente');
    }
    // El detector de pantalla dudó (A-193): pasa con la etiqueta y su foto.
    if (data.posiblePantalla) {
      alertas.push('posible_pantalla');
      await this.rostros.alertaDeRostro(usuarioId, 'posible_pantalla', await this.repo.ultimasAlertasConFoto(usuarioId, 5), ctx, data.vidaPantalla);
    }
    return {
      fotoClave: await this.storage.guardar(foto.buffer, mime, 'asistencia'),
      rostroId: propio?.id ?? null,
      rostroDistancia: distancia === null ? null : Math.round(distancia * 10_000) / 10_000,
      rostroIntentos: data.intento,
    };
  }

  /** En las oficinas solo se checa entrada y salida (sin comida). */
  private permitidasOficina(rows: ChecadaRow[]) {
    return this.permitidas(rows).filter((t) => CON_FOTO.includes(t));
  }

  /** Estado del guardia en las oficinas: su jornada de oficina y la zona base (única "zona" que se muestra). */
  async estadoOficina(usuarioId: number): Promise<EstadoChecadaZona> {
    const [rows, base, rostro] = await Promise.all([this.repo.ultimaJornada(usuarioId), this.repo.zonaBase(), this.rostros.miRostro(usuarioId)]);
    const entrada = rows.find((r) => r.tipo === 'entrada');
    return {
      jornada: entrada && this.reciente(entrada) ? armarJornada(rows) : null,
      permitidas: this.permitidasOficina(rows),
      rostro,
      zonas: base ? [base] : [],
      misZonas: [],
    };
  }

  /**
   * Un guardia checa en las oficinas de Platinum (A-119b): solo dentro del círculo de la zona base, con motivo obligatorio y foto
   * con rostro. Va aparte de su turno: no cuenta como retardo, falta ni asistencia al sitio. Necesita conexión y ubicación.
   */
  async checarOficina(usuarioId: number, data: ChecadaOficinaCreateData, foto: ArchivoSubido | undefined, ctx: RequestContext): Promise<ChecadaZona> {
    const previa = await this.repo.findByIdCliente(data.idCliente);
    if (previa) {
      if (previa.usuarioId !== usuarioId) throw HttpError.conflict('Identificador de checada repetido');
      return toChecada(previa);
    }
    await this.exigirRostro(usuarioId);

    const base = await this.repo.zonaBase();
    if (!base) throw new HttpError(409, 'SIN_OFICINA', 'Todavía no hay una zona base para las oficinas: avisa a tu administrador');
    const punto = { lat: data.lat, lng: data.lng };
    if (!puntoEnZona(base, punto)) {
      const fuera = base.forma === 'circulo' && base.lat !== null && base.lng !== null && base.radioM
        ? Math.max(0, Math.round(distanciaMetros(punto, { lat: base.lat, lng: base.lng }) - base.radioM))
        : null;
      throw new HttpError(
        403,
        'FUERA_DE_OFICINA',
        fuera !== null ? `Estás a ${fuera} m de las oficinas: acércate para checar` : 'Estás fuera de las oficinas: acércate para checar',
      );
    }

    const jornada = await this.repo.ultimaJornada(usuarioId);
    const permitidas = this.permitidasOficina(jornada);
    if (!permitidas.includes(data.tipo)) {
      throw new HttpError(409, 'MARCA_FUERA_DE_ORDEN', `Ahora toca registrar: ${textoPermitidas(permitidas)}.`);
    }

    const recibida = this.ahora();
    const alertas: AlertaMarcacion[] = ['checada_oficina'];
    let desfaseSeg: number | null = null;
    if (data.horaCelular) {
      desfaseSeg = Math.round((Date.parse(data.horaCelular) - recibida.getTime()) / 1000);
      if (Math.abs(desfaseSeg) > DESFASE_RELOJ_MAX_SEG) alertas.push('hora_desfasada');
    }
    if (data.precisionM !== undefined && data.precisionM > PRECISION_AVISO_M) alertas.push('gps_impreciso');
    if (data.sinLentes) alertas.push('sin_lentes_declarado');

    const evidencia = await this.verificarFoto(usuarioId, data, foto, ctx, alertas, false);
    const motivo = textoMotivoOficina(data.motivoFuera, data.motivoTexto);

    let checada: ChecadaRow;
    try {
      checada = await this.repo.crear({
        idCliente: data.idCliente,
        usuarioId,
        entradaId: data.tipo === 'entrada' ? null : (jornada.find((r) => r.tipo === 'entrada')?.id ?? null),
        tipo: data.tipo,
        lat: data.lat,
        lng: data.lng,
        precisionM: data.precisionM === undefined ? null : Math.round(data.precisionM),
        zonaId: base.id,
        zonaNombre: base.nombre,
        fueraDeZona: false,
        motivoFuera: motivo,
        nota: data.nota ?? null,
        alertas,
        ...evidencia,
        recibidaEn: recibida,
        horaCelular: data.horaCelular ? new Date(data.horaCelular) : null,
        desfaseSeg,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (err) {
      await this.storage.eliminar(evidencia.fotoClave).catch(() => undefined);
      throw err;
    }
    // La campanita nunca rompe la checada.
    await this.avisos.checadaOficina(usuarioId, data.tipo as 'entrada' | 'salida', motivo).catch(() => undefined);
    return toChecada(checada);
  }

  async checar(usuarioId: number, data: ChecadaZonaCreateData, foto: ArchivoSubido | undefined, ctx: RequestContext): Promise<ChecadaZona> {
    // Reenvío de la misma checada (doble toque o reintento): se devuelve la ya registrada.
    const previa = await this.repo.findByIdCliente(data.idCliente);
    if (previa) {
      if (previa.usuarioId !== usuarioId) throw HttpError.conflict('Identificador de checada repetido');
      return toChecada(previa);
    }

    // Todos registran su rostro antes de cualquier checada (sin excepción). Una checada hecha sin conexión ya pasó por esta
    // pantalla en el celular, así que al llegar no se rechaza.
    if (!data.capturadaEn) await this.exigirRostro(usuarioId);

    const jornada = await this.repo.ultimaJornada(usuarioId);
    const permitidas = this.permitidas(jornada);
    if (!permitidas.includes(data.tipo)) {
      throw new HttpError(409, 'MARCA_FUERA_DE_ORDEN', `Ahora toca registrar: ${textoPermitidas(permitidas)}.`);
    }

    // Checada hecha sin conexión: la hora es la estimada por el celular (nunca en el futuro); lo demás se valida igual.
    const recibida = this.ahora();
    const sinConexion = !!data.capturadaEn;
    const capturada = data.capturadaEn ? new Date(data.capturadaEn) : null;
    const cuando = capturada && capturada.getTime() < recibida.getTime() ? capturada : recibida;
    const alertas: AlertaMarcacion[] = [];
    if (sinConexion) alertas.push('enviada_sin_conexion');
    let desfaseSeg: number | null = null;
    if (data.horaCelular) {
      desfaseSeg = Math.round((Date.parse(data.horaCelular) - cuando.getTime()) / 1000);
      if (Math.abs(desfaseSeg) > DESFASE_RELOJ_MAX_SEG) alertas.push('hora_desfasada');
    }
    if (sinConexion && recibida.getTime() - cuando.getTime() > HORAS_MAX_SIN_CONEXION * 3_600_000 && !alertas.includes('hora_desfasada')) {
      alertas.push('hora_desfasada');
    }

    // Dónde estaba. Nunca se bloquea por la ubicación.
    let zona: { id: number; nombre: string } | null = null;
    let fueraDeZona = false;
    let motivoFuera: string | null = null;
    const conUbicacion = data.lat !== undefined && data.lng !== undefined;
    if (!conUbicacion) {
      alertas.push('sin_ubicacion');
    } else {
      const [zonas, mias] = await Promise.all([this.repo.zonasActivas(), this.repo.misZonas(usuarioId)]);
      // Sin zonas registradas no hay de qué estar fuera.
      if (zonas.length > 0) {
        const r = clasificarPunto(zonas, mias, { lat: data.lat!, lng: data.lng! });
        if (r.zona) {
          zona = { id: r.zona.id, nombre: r.zona.nombre };
          if (r.otra) alertas.push('otra_zona');
        } else {
          fueraDeZona = true;
          alertas.push('fuera_de_zona');
          if (data.motivoFuera) motivoFuera = textoMotivoFuera(data.motivoFuera, data.motivoTexto);
          // Con señal el motivo es obligatorio; sin conexión no se pide (es una falla externa).
          else if (!sinConexion) {
            throw new HttpError(422, 'MOTIVO_FUERA_DE_ZONA', 'Estás fuera de todas las zonas: elige el motivo para poder checar', [
              { path: 'motivoFuera', message: 'Elige el motivo' },
            ]);
          }
        }
      }
      if (data.precisionM !== undefined && data.precisionM > PRECISION_AVISO_M) alertas.push('gps_impreciso');
    }
    if (data.sinLentes) alertas.push('sin_lentes_declarado');

    const evidencia = CON_FOTO.includes(data.tipo) ? await this.verificarFoto(usuarioId, data, foto, ctx, alertas, sinConexion) : null;

    let checada: ChecadaRow;
    try {
      checada = await this.repo.crear({
        idCliente: data.idCliente,
        usuarioId,
        entradaId: data.tipo === 'entrada' ? null : (jornada.find((r) => r.tipo === 'entrada')?.id ?? null),
        tipo: data.tipo,
        lat: data.lat ?? null,
        lng: data.lng ?? null,
        precisionM: data.precisionM === undefined ? null : Math.round(data.precisionM),
        zonaId: zona?.id ?? null,
        zonaNombre: zona?.nombre ?? null,
        fueraDeZona,
        motivoFuera,
        nota: data.nota ?? null,
        alertas,
        ...evidencia,
        ...(sinConexion ? { registradaEn: cuando } : {}),
        recibidaEn: recibida,
        horaCelular: data.horaCelular ? new Date(data.horaCelular) : null,
        desfaseSeg,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (err) {
      if (evidencia) await this.storage.eliminar(evidencia.fotoClave).catch(() => undefined);
      throw err;
    }
    // Una salida después de la hora de salida de su turno deja horas extra por aprobar (A-148); nunca rompe la checada.
    const entrada = jornada.find((r) => r.tipo === 'entrada');
    if (data.tipo === 'salida' && entrada) {
      await this.horasExtra.alSalir({ entradaId: entrada.id, usuarioId, entradaEn: entrada.registradaEn, salida: checada.registradaEn }).catch((err) => console.error('[horas extra del personal]', err));
    }
    return toChecada(checada);
  }
}
