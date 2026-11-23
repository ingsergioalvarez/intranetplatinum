import { useQuery } from '@tanstack/react-query';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { textoRadio, type ZonaDeSupervisor } from '@platinum/shared';
import { Button, Spinner, cn } from '../../components/ui';
import { colorZona } from './colores';
import { zonasService } from './zonas.service';

/**
 * Zonas donde checa un supervisor (A-118): se marcan al crear o editar a la persona y debe quedar al menos una. Es solo
 * para saber dónde checó; no le da acceso a clientes. Si todavía no hay zonas, manda a crearlas y deja volver a cargar la lista.
 */
export function ZonasDelSupervisor({
  value,
  onChange,
  error,
  disabled,
  deBaja = [],
}: {
  value: number[];
  onChange: (ids: number[]) => void;
  error?: string;
  disabled?: boolean;
  /** Zonas que ya tiene pero están de baja: se conservan y solo se muestran. */
  deBaja?: ZonaDeSupervisor[];
}) {
  const zonas = useQuery({ queryKey: zonasService.keys.catalogo, queryFn: zonasService.catalogo });
  const alternar = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3" disabled={disabled}>
      <legend className="px-1 text-sm font-semibold text-slate-800">
        Zonas donde checa <span className="text-red-600">*</span>
      </legend>
      <p className="text-xs text-slate-500">Elige al menos una. Es para saber dónde checa; no le da acceso a clientes.</p>

      {zonas.isPending ? (
        <div className="flex justify-center py-3 text-brand-600">
          <Spinner className="size-5" />
        </div>
      ) : zonas.isError ? (
        <p className="text-sm text-red-600">No se pudieron cargar las zonas.</p>
      ) : zonas.data.length === 0 ? (
        <div className="space-y-2 rounded-lg bg-amber-50 px-3 py-3 text-sm text-amber-900 ring-1 ring-amber-200 ring-inset">
          <p>Todavía no hay zonas. Crea una y luego vuelve aquí a asignarla.</p>
          <div className="flex flex-wrap gap-2">
            <a
              href="/zonas?nueva=1"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-700 px-3 text-sm font-medium text-white hover:bg-amber-800"
            >
              <ExternalLink className="size-4" aria-hidden /> Crear una zona
            </a>
            <Button variant="secondary" size="sm" icon={<RefreshCw className="size-4" />} loading={zonas.isFetching} onClick={() => void zonas.refetch()}>
              Ya la creé, actualizar la lista
            </Button>
          </div>
        </div>
      ) : (
        <ul className="space-y-1">
          {zonas.data.map((z) => (
            <li key={z.id}>
              <label className={cn('flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50', disabled && 'cursor-default')}>
                <input
                  type="checkbox"
                  className="size-5 shrink-0 rounded border-slate-300 accent-brand-700"
                  checked={value.includes(z.id)}
                  onChange={() => alternar(z.id)}
                />
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: colorZona(z.orden) }} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                  {z.nombre}
                  {z.esBase && <span className="ml-1.5 text-xs font-normal text-slate-500">★ Base principal</span>}
                </span>
                {z.radioM && <span className="shrink-0 text-xs text-slate-500">{textoRadio(z.radioM)}</span>}
              </label>
            </li>
          ))}
        </ul>
      )}

      {deBaja.length > 0 && (
        <p className="text-xs text-slate-500">
          También tiene {deBaja.length === 1 ? 'una zona de baja' : 'zonas de baja'} ({deBaja.map((z) => z.nombre).join(', ')}): se conserva y vuelve a contar si la reactivas.
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </fieldset>
  );
}
