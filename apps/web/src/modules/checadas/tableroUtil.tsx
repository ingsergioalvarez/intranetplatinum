import { MapPin, TriangleAlert } from 'lucide-react';
import { ALERTA_MARCACION_LABEL, type ChecadaZona, type EstadoDiaChecada } from '@platinum/shared';
import type { BadgeTone } from '../../components/ui';

const hora = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true });

/** `9:02 a. m.` en hora local. */
export const horaDe = (iso: string) => hora.format(new Date(iso));

/** 543 → `9 h 3 min`. */
export function duracion(minutos: number | null) {
  if (minutos === null) return '—';
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const TONO_ESTADO: Record<EstadoDiaChecada, BadgeTone> = {
  a_tiempo: 'success',
  tarde: 'warning',
  falta: 'danger',
  pendiente: 'neutral',
  excluida: 'neutral',
  dia_sin_trabajo: 'info',
};

/** Suma `dias` a una fecha `AAAA-MM-DD` sin corrimiento por zona horaria. */
export function sumarDias(fecha: string, dias: number) {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Intl.DateTimeFormat('en-CA').format(new Date(a, m - 1, d + dias));
}

/** Dónde estaba al checar: la zona, "Fuera de zona" con su motivo, o "Sin ubicación". */
export function DondeChecó({ c }: { c: ChecadaZona }) {
  if (c.zona) {
    return (
      <span className="inline-flex items-center gap-1 text-slate-600">
        <MapPin className="size-3.5 shrink-0" aria-hidden /> {c.zona.nombre}
      </span>
    );
  }
  if (c.fueraDeZona) {
    return (
      <span className="inline-flex items-start gap-1 text-amber-700">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>Fuera de zona{c.motivoFuera ? ` · ${c.motivoFuera}` : ''}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-start gap-1 text-amber-700">
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>Sin ubicación{c.nota ? ` · ${c.nota}` : ''}</span>
    </span>
  );
}

export const textoAlertas = (c: ChecadaZona) => c.alertas.map((a) => ALERTA_MARCACION_LABEL[a]);
