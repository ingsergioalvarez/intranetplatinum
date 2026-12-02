import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { rutasService } from '../../modules/rutas/rutas.service';
import { toast } from '../../components/ui';
import { ApiError } from '../api';
import { crearCola, type Pendiente } from './colaGenerica';

/** Una llegada a un sitio de la ruta (o una visita extra) hecha sin conexión, guardada en el celular hasta poder enviarla (A-132). */
export interface LlegadaPendiente extends Pendiente {
  tipo: 'ruta' | 'extra';
  sitioId: number;
  /** Solo para mostrarla mientras espera. */
  sitioNombre: string;
  /** Sin ubicación no hay coordenadas: solo en lo marcado «sin verificar» sin conexión. */
  lat?: number;
  lng?: number;
  precisionM?: number;
  /** Foto del sitio. */
  foto: Blob;
  /** La persona confirmó que llegó aunque el GPS no lo pudo confirmar (A-160): el jefe lo revisa. */
  sinVerificar?: boolean;
  ubicacionOrigen?: 'gps' | 'ultima';
  /** De dónde salió la foto: cámara en vivo de la app o la del celular (respaldo, A-162). */
  fotoOrigen?: 'app' | 'sistema';
  ubicacionEn?: string;
  /** Desde cuándo el celular no hablaba con el servidor. */
  sinConexionDesde?: string;
  motivo?: string;
  motivoTexto?: string;
  nota?: string;
}

const cola = crearCola<LlegadaPendiente>('platinum-offline-ruta', 'llegadas');

export const encolarLlegada = cola.encolar;
export const quitarLlegada = cola.quitar;
export const llegadaConError = cola.marcarConError;
export const llegadasPendientesDe = cola.pendientesDe;
export const useColaRuta = cola.useCola;

/** Cuerpo de la llegada tal como lo recibe el servidor. */
export function formularioDeLlegada(
  m: Pick<LlegadaPendiente, 'idCliente' | 'sitioId' | 'lat' | 'lng' | 'precisionM' | 'foto' | 'motivo' | 'motivoTexto' | 'nota' | 'sinVerificar' | 'fotoOrigen' | 'ubicacionOrigen' | 'ubicacionEn' | 'sinConexionDesde'> & { capturadaEn?: string },
) {
  const form = new FormData();
  const campos: Record<string, string | number | undefined> = {
    idCliente: m.idCliente,
    sitioId: m.sitioId,
    lat: m.lat,
    lng: m.lng,
    precisionM: m.precisionM,
    capturadaEn: m.capturadaEn,
    motivo: m.motivo,
    motivoTexto: m.motivoTexto,
    nota: m.nota,
    sinVerificar: m.sinVerificar ? 'true' : undefined,
    fotoOrigen: m.fotoOrigen,
    ubicacionOrigen: m.ubicacionOrigen,
    ubicacionEn: m.ubicacionEn,
    sinConexionDesde: m.sinConexionDesde,
  };
  for (const [k, v] of Object.entries(campos)) if (v !== undefined && v !== '') form.append(k, String(v));
  form.append('foto', m.foto, 'sitio.jpg');
  return form;
}

function enviar(m: LlegadaPendiente) {
  const form = formularioDeLlegada({ ...m, capturadaEn: m.capturadaEn });
  return m.tipo === 'extra' ? rutasService.visitaExtra(form) : rutasService.llegada(form);
}

let enCurso = false;

/**
 * Envía en orden las llegadas guardadas sin conexión. Se detiene si no hay red o sesión, y si el servidor rechaza una (queda
 * marcada con el motivo hasta que se descarte).
 */
export async function enviarLlegadasPendientes(usuarioId: number): Promise<number> {
  if (enCurso) return 0;
  enCurso = true;
  let enviadas = 0;
  try {
    for (const m of llegadasPendientesDe(usuarioId)) {
      if (m.error) break;
      try {
        await enviar(m);
        await quitarLlegada(m.idCliente);
        enviadas++;
      } catch (err) {
        if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.status === 401 || err.status >= 500)) break;
        await llegadaConError(m.idCliente, err instanceof Error ? err.message : 'El servidor la rechazó');
        break;
      }
    }
  } finally {
    enCurso = false;
  }
  return enviadas;
}

const CADA_MS = 30_000;

/** Envía las llegadas guardadas al abrir la app, al volver la conexión y cada 30 s mientras haya. */
export function useSincronizacionRuta(usuarioId: number | undefined) {
  const qc = useQueryClient();
  const pendientes = useColaRuta(usuarioId);
  const hayQueEnviar = pendientes.some((m) => !m.error);

  useEffect(() => {
    if (usuarioId === undefined) return;
    const intentar = async () => {
      if (!llegadasPendientesDe(usuarioId).some((m) => !m.error)) return;
      const n = await enviarLlegadasPendientes(usuarioId);
      if (n > 0) {
        toast.success(n === 1 ? 'Se envió tu llegada guardada' : `Se enviaron ${n} llegadas guardadas`);
        void qc.invalidateQueries({ queryKey: rutasService.keys.todos });
      }
    };
    void intentar();
    window.addEventListener('online', intentar);
    const t = hayQueEnviar ? setInterval(intentar, CADA_MS) : undefined;
    return () => {
      window.removeEventListener('online', intentar);
      if (t) clearInterval(t);
    };
  }, [usuarioId, hayQueEnviar, qc]);
}
