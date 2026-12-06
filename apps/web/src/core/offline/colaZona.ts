import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { MotivoFueraZona, TipoMarcacion } from '@platinum/shared';
import { checadasService } from '../../modules/checadas/checadas.service';
import { toast } from '../../components/ui';
import { ApiError } from '../api';
import { crearCola, type Pendiente } from './colaGenerica';

/** Una checada en zonas hecha sin conexión, guardada en el celular hasta poder enviarla (A-119a). */
export interface ChecadaPendiente extends Pendiente {
  tipo: TipoMarcacion;
  /** Sin GPS no hay ubicación: se checa igual, con alerta. */
  lat?: number;
  lng?: number;
  precisionM?: number;
  intento: number;
  descriptor?: number[];
  conLentes?: boolean;
  posiblePantalla?: boolean;
  vida?: number;
  /** Foto de entrada o salida. */
  foto?: Blob;
  horaCelular: string;
  motivoFuera?: MotivoFueraZona;
  motivoTexto?: string;
  nota?: string;
  /** Solo para mostrarla mientras espera: en qué zona estaba según las zonas guardadas en el celular. */
  zonaNombre?: string | null;
}

const cola = crearCola<ChecadaPendiente>('platinum-offline-zona', 'checadas');

export const encolarChecada = cola.encolar;
export const quitarChecada = cola.quitar;
export const checadaConError = cola.marcarConError;
export const checadasPendientesDe = cola.pendientesDe;
export const useColaZona = cola.useCola;

/** Cuerpo de la checada tal como lo recibe el servidor. */
function enviar(m: ChecadaPendiente) {
  const base: Record<string, string | number> = {
    idCliente: m.idCliente,
    tipo: m.tipo,
    horaCelular: m.horaCelular,
    capturadaEn: m.capturadaEn,
  };
  if (m.lat !== undefined && m.lng !== undefined) {
    base.lat = m.lat;
    base.lng = m.lng;
    if (m.precisionM !== undefined) base.precisionM = m.precisionM;
  }
  if (m.motivoFuera) base.motivoFuera = m.motivoFuera;
  if (m.motivoTexto) base.motivoTexto = m.motivoTexto;
  if (m.nota) base.nota = m.nota;
  if (!m.foto) return checadasService.checar(base as never);
  const form = new FormData();
  for (const [k, v] of Object.entries({ ...base, intento: m.intento })) form.append(k, String(v));
  if (m.descriptor) form.append('descriptor', JSON.stringify(m.descriptor));
  if (m.conLentes) form.append('conLentes', 'true');
  if (m.posiblePantalla) form.append('posiblePantalla', 'true');
  if (m.vida != null) form.append('vidaPantalla', String(m.vida));
  form.append('foto', m.foto, 'checada.jpg');
  return checadasService.checarConFoto(form);
}

let enCurso = false;

/**
 * Envía en orden las checadas en zonas guardadas sin conexión. Se detiene si no hay red o sesión, y si el servidor rechaza una
 * (queda marcada con el motivo hasta que se descarte, porque las que siguen dependen de ella).
 */
export async function enviarChecadasPendientes(usuarioId: number): Promise<number> {
  if (enCurso) return 0;
  enCurso = true;
  let enviadas = 0;
  try {
    for (const m of checadasPendientesDe(usuarioId)) {
      if (m.error) break;
      try {
        await enviar(m);
        await quitarChecada(m.idCliente);
        enviadas++;
      } catch (err) {
        if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.status === 401 || err.status >= 500)) break;
        await checadaConError(m.idCliente, err instanceof Error ? err.message : 'El servidor la rechazó');
        break;
      }
    }
  } finally {
    enCurso = false;
  }
  return enviadas;
}

const CADA_MS = 30_000;

/** Envía las checadas guardadas al abrir la app, al volver la conexión y cada 30 s mientras haya. */
export function useSincronizacionZona(usuarioId: number | undefined) {
  const qc = useQueryClient();
  const pendientes = useColaZona(usuarioId);
  const hayQueEnviar = pendientes.some((m) => !m.error);

  useEffect(() => {
    if (usuarioId === undefined) return;
    const intentar = async () => {
      if (!checadasPendientesDe(usuarioId).some((m) => !m.error)) return;
      const n = await enviarChecadasPendientes(usuarioId);
      if (n > 0) {
        toast.success(n === 1 ? 'Se envió tu checada guardada' : `Se enviaron ${n} checadas guardadas`);
        void qc.invalidateQueries({ queryKey: checadasService.keys.all });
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
