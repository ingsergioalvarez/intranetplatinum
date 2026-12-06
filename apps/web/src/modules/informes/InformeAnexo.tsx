import {
  ESTADOS_ANEXO_EXTRA,
  ESTADO_ANEXO_EXTRA_LABEL,
  type EstadoAnexoExtra,
  type InformeAnexoExtra,
} from '@platinum/shared';
import { Badge, Card, CardHeader, type BadgeTone } from '../../components/ui';
import { formatFecha, formatFechaHora } from '../../core/format/fechas';
import { formatHora } from '../asistencia/formato';

const TONO: Record<EstadoAnexoExtra, BadgeTone> = {
  aprobada: 'success',
  rechazada: 'danger',
  por_decidir: 'warning',
  sin_respuesta: 'warning',
};

const hhmm = (min: number | null) =>
  min === null ? '—' : `${Math.floor(min / 60)}:${String(Math.abs(min) % 60).padStart(2, '0')}`;
const hora = (iso: string | null) => (iso ? formatHora(iso) : '—');

/**
 * Anexo de jornada extraordinaria (A-204): todo el tiempo extra del periodo con lo que decidió cada jefe, de uso interno. Solo llega
 * a la pantalla de quien tiene el permiso «Reporte de jornada extraordinaria»: el servidor no lo manda a nadie más.
 */
export function InformeAnexo({ anexo }: { anexo: InformeAnexoExtra }) {
  return (
    <section aria-label="Anexo de jornada extraordinaria" className="space-y-3">
      <Card>
        <CardHeader
          title="Anexo de jornada extraordinaria"
          subtitle="Uso interno, no es parte del reporte oficial. Solo cuenta como pagable lo aprobado."
        />
        <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {ESTADOS_ANEXO_EXTRA.map((e) => (
            <div key={e} className="rounded-xl bg-white p-3 ring-1 ring-slate-200 ring-inset">
              <p className="text-xl font-bold tabular-nums text-slate-900">{hhmm(anexo.resumen[e].minutos)} h</p>
              <p className="text-xs text-slate-500">
                {ESTADO_ANEXO_EXTRA_LABEL[e]} · {anexo.resumen[e].registros}
              </p>
            </div>
          ))}
        </div>
        {anexo.registros.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-500">No hubo tiempo extraordinario en este periodo.</p>
        ) : (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {anexo.registros.map((r, n) => (
              <li key={n} className="space-y-1 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 font-medium text-slate-900">
                    {r.persona} <span className="font-normal text-slate-500">· {r.rol}</span>
                  </span>
                  <Badge tone={TONO[r.estado]}>{ESTADO_ANEXO_EXTRA_LABEL[r.estado]}</Badge>
                </div>
                <p className="text-slate-700">
                  {formatFecha(r.fecha)} · {hora(r.desde)} – {hora(r.hasta)} ·{' '}
                  <span className="font-semibold tabular-nums">{hhmm(r.minutos)} h</span>
                </p>
                <p className="text-xs text-slate-500">
                  {r.origen}
                  {r.sitio ? ` · ${r.sitio}` : ''}
                </p>
                <p className="text-xs text-slate-500">
                  {r.decidio
                    ? `Decidió ${r.decidio}${r.decididoEn ? ` · ${formatFechaHora(r.decididoEn)}` : ''}`
                    : 'Nadie ha decidido'}
                  {r.nota ? ` · Motivo: ${r.nota}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
