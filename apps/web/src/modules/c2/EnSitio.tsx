import { NotebookPen } from 'lucide-react';
import type { SitioC2 } from '@platinum/shared';
import { formatHora } from '../asistencia/formato';
import { Avatar } from '../clientes/AsignarTurnoModal';

/**
 * Columna "En el sitio" (A-97): quién está ahora, con su foto, su nombre y la hora a la que entró, y la última nota del
 * C2. No dice quién falta ni a qué hora debía llegar: eso es asistencia y lo ve el supervisor.
 */
export function EnSitio({ sitio }: { sitio: SitioC2 }) {
  const presentes = sitio.guardias.filter((g) => g.presente);
  return (
    <div className="grid grid-cols-1 gap-2">
      {presentes.length === 0 ? (
        <span className="text-sm text-slate-400">Sin guardia registrado</span>
      ) : (
        presentes.map((g) => (
          <div key={`${g.id}:${g.entrada ?? ''}`} className="flex items-center gap-3">
            <Avatar foto={g.foto} nombre={g.nombre} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{g.nombre}</p>
              {g.entrada && <p className="text-xs text-slate-500">desde las {formatHora(g.entrada)}</p>}
            </div>
          </div>
        ))
      )}
      <UltimaNota sitio={sitio} />
    </div>
  );
}

/** La última nota que el C2 dejó hoy sobre el sitio: quien releva el turno sabe qué ya se hizo. */
function UltimaNota({ sitio }: { sitio: SitioC2 }) {
  const n = sitio.ultimaNota;
  if (!n) return null;
  return (
    <p className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900 ring-1 ring-amber-200 ring-inset">
      <NotebookPen className="mt-0.5 size-3 shrink-0" aria-hidden />
      <span>
        <strong>{n.autor}</strong> {formatHora(n.en)}: {n.texto}
      </span>
    </p>
  );
}
