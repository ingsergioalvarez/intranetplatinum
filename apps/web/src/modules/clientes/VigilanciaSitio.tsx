import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { type Puesto, type Sitio } from '@platinum/shared';
import { Button, Spinner, cn } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { sitiosService } from './clientes.service';
import { colorPuesto, textoPuesto } from './puestoTexto';
import { SumaGuardias } from './SumaGuardias';

/**
 * Pestaña "Vigilancia" de un sitio (A-106): los puestos que ya tiene (lo que necesita cubrir), con la suma de guardias
 * presentes por hora. Editar y agregar abren el modal del puesto; quién lo cubre se asigna desde Cobertura.
 */
export function VigilanciaSitio({
  sitio,
  readOnly,
  onEditar,
  onAgregar,
}: {
  sitio: Sitio;
  readOnly?: boolean;
  onEditar: (p: Puesto) => void;
  onAgregar: () => void;
}) {
  const puestos = useQuery({ queryKey: sitiosService.keys.puestos(sitio.id), queryFn: () => sitiosService.puestos(sitio.id) });

  if (puestos.isPending) return <Spinner />;
  if (puestos.isError) return <p className="text-sm text-red-600">{mensajeDeError(puestos.error)}</p>;

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        Esto es lo que el sitio necesita cubrir. Quién lo cubre se asigna desde <strong>Cobertura</strong>.
      </p>

      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700">Puestos del sitio</p>
        {puestos.data.map((p, i) => (
          <div key={p.id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 p-3">
            <div className="flex min-w-0 gap-3">
              <span className={cn('w-1.5 shrink-0 self-stretch rounded-full', colorPuesto(i))} aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{p.nombre}</p>
                <p className="text-sm text-slate-600">{textoPuesto(p)}</p>
              </div>
            </div>
            {!readOnly && (
              <Button variant="ghost" size="sm" icon={<Pencil className="size-4" />} aria-label={`Editar ${p.nombre}`} onClick={() => onEditar(p)}>
                <span className="hidden sm:inline">Editar</span>
              </Button>
            )}
          </div>
        ))}
        {!readOnly && (
          <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={onAgregar}>
            Agregar puesto
          </Button>
        )}
      </div>

      <SumaGuardias puestos={puestos.data} />
    </div>
  );
}
