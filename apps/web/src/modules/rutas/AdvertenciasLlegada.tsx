import { TriangleAlert } from 'lucide-react';
import { TITULO_ADVERTENCIA, type AdvertenciaLlegada } from '@platinum/shared';

/**
 * Advertencias automáticas de una llegada (A-161). Solo informan al jefe para que decida; no bloquean a nadie.
 */
export function AdvertenciasLlegada({
  lista,
  compacto = false,
}: {
  lista?: AdvertenciaLlegada[];
  compacto?: boolean;
}) {
  if (!lista || lista.length === 0) return null;
  if (compacto) {
    return (
      <p className="flex items-center gap-1 text-xs font-semibold text-red-700">
        <TriangleAlert className="size-3.5 shrink-0" aria-hidden />{' '}
        {lista.map((a) => TITULO_ADVERTENCIA[a.tipo]).join(' · ')}
      </p>
    );
  }
  return (
    <ul
      className="grid grid-cols-1 gap-1.5 rounded-lg border border-red-200 bg-red-50 p-2.5"
      aria-label="Advertencias"
    >
      {lista.map((a) => (
        <li key={a.tipo} className="flex items-start gap-2 text-sm text-red-900">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden />
          <span>
            <span className="font-semibold">{TITULO_ADVERTENCIA[a.tipo]}.</span> {a.texto}
          </span>
        </li>
      ))}
    </ul>
  );
}
