import { ApiError } from '../../core/api';

/**
 * La cámara reconoció a otra persona (A-164): al registrar un rostro que ya está en otra cuenta, o al checar con la cuenta de otro.
 * No acusa: la cámara no sabe quién estaba, solo que la cara se parece a la de esa cuenta. Le dice qué pasó y qué hacer.
 */
export interface RostroAjeno {
  /** Nombre de la persona con quien coincidió. */
  nombre: string;
  /** Para decir «no soy esa persona»; puede faltar si el servidor no guardó la incidencia. */
  incidenciaId: number | null;
  /** `registro`: intentaba registrar su rostro; `marca`: intentaba checar con la cuenta. */
  contexto: 'registro' | 'marca';
}

/** Lo que trae el error 409 del servidor (ROSTRO_DUPLICADO o ROSTRO_DE_OTRO), o null si no es de este tipo. */
export function rostroAjenoDe(err: unknown, contexto: RostroAjeno['contexto']): RostroAjeno | null {
  if (!(err instanceof ApiError) || (err.code !== 'ROSTRO_DUPLICADO' && err.code !== 'ROSTRO_DE_OTRO')) return null;
  const d = (err.details ?? {}) as { rostroDe?: string | { nombre?: string }; incidenciaId?: number | null };
  const nombre = typeof d.rostroDe === 'string' ? d.rostroDe : d.rostroDe?.nombre;
  return { nombre: nombre ?? 'otra persona', incidenciaId: d.incidenciaId ?? null, contexto };
}
