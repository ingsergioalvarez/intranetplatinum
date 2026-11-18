import { useEffect, useState } from 'react';
import type { EstadoSitioC2, TipoEventoC2 } from '@platinum/shared';

/** Colores de cada estado: punto, fondo de la fila, texto y barra del borde izquierdo. Desde A-97 el C2 solo muestra el SOS. */
export const ESTILO: Record<EstadoSitioC2, { punto: string; fila: string; texto: string; barra: string }> = {
  sos: { punto: 'bg-red-600 animate-pulse', fila: 'bg-red-100', texto: 'text-red-700', barra: 'border-l-red-600' },
  solo: { punto: 'bg-red-500', fila: 'bg-red-50', texto: 'text-red-700', barra: 'border-l-red-500' },
  parcial: { punto: 'bg-amber-500', fila: 'bg-amber-50', texto: 'text-amber-800', barra: 'border-l-amber-500' },
  por_llegar: { punto: 'bg-sky-400', fila: 'bg-sky-50/60', texto: 'text-sky-700', barra: 'border-l-sky-400' },
  cubierto: { punto: 'bg-emerald-500', fila: '', texto: 'text-emerald-700', barra: 'border-l-transparent' },
  sin_turno: { punto: 'bg-slate-300', fila: '', texto: 'text-slate-500', barra: 'border-l-transparent' },
};

/** Cada cuánto se vuelve a calcular "hace…" aunque no haya datos nuevos. */
export function useAhora(ms = 15_000) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return ahora;
}

const CLAVE_AYUDA = 'c2.ayuda.vista';

/** La ayuda se abre sola la primera vez que se entra a la pantalla. */
export const ayudaYaVista = () => {
  try {
    return localStorage.getItem(CLAVE_AYUDA) === '1';
  } catch {
    return false;
  }
};

export const marcarAyudaVista = () => {
  try {
    localStorage.setItem(CLAVE_AYUDA, '1');
  } catch {
    // Sin almacenamiento: la ayuda se abrirá otra vez, sin más.
  }
};

/** Color de cada evento: rojo lo grave, ámbar lo parcial y los avisos, verde lo resuelto, azul lo que hace el C2. */
export const COLOR_EVENTO: Record<TipoEventoC2, { punto: string; texto: string }> = {
  sitio_solo: { punto: 'bg-red-500', texto: 'text-red-700' },
  sitio_parcial: { punto: 'bg-amber-500', texto: 'text-amber-800' },
  sitio_cubierto: { punto: 'bg-emerald-500', texto: 'text-emerald-700' },
  sitio_cierre: { punto: 'bg-slate-400', texto: 'text-slate-600' },
  sos_lanzado: { punto: 'bg-red-600', texto: 'text-red-700' },
  sos_atendiendo: { punto: 'bg-amber-500', texto: 'text-amber-800' },
  sos_respuesta: { punto: 'bg-amber-500', texto: 'text-amber-800' },
  sos_cerrado: { punto: 'bg-emerald-500', texto: 'text-emerald-700' },
  sos_sin_respuesta: { punto: 'bg-red-600', texto: 'text-red-700' },
  nota: { punto: 'bg-sky-500', texto: 'text-sky-700' },
  aviso_supervisor: { punto: 'bg-amber-500', texto: 'text-amber-800' },
  reporte: { punto: 'bg-brand-500', texto: 'text-brand-700' },
};
