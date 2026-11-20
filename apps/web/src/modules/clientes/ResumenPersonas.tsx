import { Users } from 'lucide-react';
import type { Puesto } from '@platinum/shared';

/**
 * Resumen arriba de Cobertura (A-115): lo que pide el cliente (guardias a la vez) frente a las personas que hacen falta
 * según cómo trabaja cada una. El cliente siempre ve lo mismo; cómo se organice queda del lado de la empresa.
 */
export function ResumenPersonas({ puestos }: { puestos: Puesto[] }) {
  const conHorario = puestos.filter((p) => p.horas && p.horaEntrada);
  if (conHorario.length === 0) return null;
  const pide = conHorario.reduce((n, p) => n + p.presentes, 0);
  const necesarias = conHorario.reduce((n, p) => n + (p.necesarios ?? p.presentes), 0);
  const asignadas = conHorario.reduce((n, p) => n + p.asignados, 0);
  const faltan = conHorario.reduce((n, p) => n + Math.max(0, (p.necesarios ?? p.presentes) - p.asignados), 0);
  const sinAsignar = conHorario.some((p) => p.necesarios === null);
  return (
    <section className="space-y-1 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
      <h3 className="flex items-center gap-2 font-semibold text-slate-900">
        <Users className="size-4 text-brand-700" aria-hidden /> Personas que necesita este sitio
      </h3>
      <p>
        El cliente pide <strong>{pide}</strong> {pide === 1 ? 'guardia' : 'guardias'} a la vez. Con cómo los tienes trabajando necesitas{' '}
        <strong>{necesarias}</strong> {necesarias === 1 ? 'persona' : 'personas'}.
      </p>
      <p>
        Tienes <strong>{asignadas}</strong> asignadas
        {faltan > 0 ? (
          <>
            {' '}
            · <strong className="text-red-700">{faltan === 1 ? 'falta 1' : `faltan ${faltan}`}</strong>
          </>
        ) : (
          ' · el sitio está completo'
        )}
        .
      </p>
      {sinAsignar && (
        <p className="text-xs text-slate-500">
          Los puestos que aún no tienen a nadie cuentan una persona por lugar; el número sube según cómo los hagas trabajar (por ejemplo, un día sí y uno no).
        </p>
      )}
    </section>
  );
}
