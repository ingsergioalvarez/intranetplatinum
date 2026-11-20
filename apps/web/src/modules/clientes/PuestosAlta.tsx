import { Pencil, Plus, X } from 'lucide-react';
import { PUESTOS_ALTA_MAX, textoDias, type PuestoData } from '@platinum/shared';
import { Button, cn } from '../../components/ui';
import { ATAJOS } from './atajosPuestos';
import { PuestoCampos } from './PuestoCampos';
import { colorPuesto, textoPuesto, textoRango } from './puestoTexto';
import { SumaGuardias } from './SumaGuardias';
import type { PuestosAltaEstado } from './usePuestosAlta';
import { usePuestoForm } from './usePuestoForm';

/** Edita un puesto de la lista: el mismo formulario del puesto, con "Listo" y "Cancelar". */
function EditorPuesto({
  inicial,
  otros,
  onListo,
  onCancelar,
}: {
  inicial: PuestoData | null;
  otros: string[];
  onListo: (p: PuestoData) => void;
  onCancelar: () => void;
}) {
  const form = usePuestoForm(inicial);
  const listo = () => {
    const data = form.validar();
    if (!data) return;
    if (otros.some((n) => n.toLowerCase() === data.nombre.toLowerCase())) return form.setErrores({ nombre: 'Ya hay un puesto con ese nombre' });
    onListo(data);
  };
  return (
    <div className="space-y-4 rounded-xl border-2 border-brand-600 bg-white p-3 sm:p-4">
      <PuestoCampos form={form} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button onClick={listo}>Listo</Button>
      </div>
    </div>
  );
}

/**
 * Paso 2 del alta de un sitio (A-106): lista de puestos (lo que el sitio necesita cubrir). Los atajos llenan la lista;
 * cada puesto tiene su horario, días y guardias a la vez; abajo se suma cuántos guardias hay presentes en cada hora.
 */
export function PuestosAlta({ estado }: { estado: PuestosAltaEstado }) {
  const { puestos, editando, setEditando, error, agregarAtajo, guardar, quitar } = estado;
  const lleno = puestos.length >= PUESTOS_ALTA_MAX;
  const nombres = (excepto: number | 'nuevo') => puestos.filter((_, i) => i !== excepto).map((p) => p.nombre);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700">Empieza con un atajo y ajústalo:</p>
        <div className="flex flex-wrap gap-2">
          {ATAJOS.map((a) => (
            <Button key={a.id} variant="secondary" size="sm" disabled={lleno} onClick={() => agregarAtajo(a.id)}>
              {a.titulo}
            </Button>
          ))}
          <Button variant="secondary" size="sm" disabled={lleno || editando === 'nuevo'} onClick={() => setEditando('nuevo')}>
            En blanco
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700">
          Puestos del sitio <span className="text-red-600">*</span>
        </p>
        {puestos.length === 0 && editando !== 'nuevo' && (
          <p className={cn('rounded-xl border border-dashed px-3 py-4 text-center text-sm', error ? 'border-red-300 text-red-700' : 'border-slate-300 text-slate-500')}>
            Todavía no hay puestos. Elige un atajo o agrega uno.
          </p>
        )}
        {puestos.map((p, i) =>
          editando === i ? (
            <EditorPuesto key={i} inicial={p} otros={nombres(i)} onListo={(d) => guardar(i, d)} onCancelar={() => setEditando(null)} />
          ) : (
            <div key={i} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 p-3">
              <div className="flex min-w-0 gap-3">
                <span className={cn('w-1.5 shrink-0 self-stretch rounded-full', colorPuesto(i))} aria-hidden />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{p.nombre}</p>
                  <p className="text-sm text-slate-600">{textoPuesto(p)}</p>
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button variant="ghost" size="sm" icon={<Pencil className="size-4" />} aria-label={`Editar ${p.nombre}`} onClick={() => setEditando(i)}>
                  <span className="hidden sm:inline">Editar</span>
                </Button>
                <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50" icon={<X className="size-4" />} aria-label={`Quitar ${p.nombre}`} onClick={() => quitar(i)} />
              </div>
            </div>
          ),
        )}
        {editando === 'nuevo' && <EditorPuesto inicial={null} otros={nombres('nuevo')} onListo={(d) => guardar('nuevo', d)} onCancelar={() => setEditando(null)} />}
        {editando !== 'nuevo' && (
          <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} disabled={lleno} onClick={() => setEditando('nuevo')}>
            Agregar puesto
          </Button>
        )}
        {lleno && <p className="text-xs text-slate-500">Máximo {PUESTOS_ALTA_MAX} puestos al crear el sitio.</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      <SumaGuardias puestos={puestos} />

      {puestos.length > 0 && editando === null && (
        <div className="space-y-1 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900 ring-1 ring-brand-200 ring-inset">
          <p className="font-semibold">Resumen</p>
          {puestos.map((p, i) => (
            <p key={i}>
              {p.nombre}: {p.presentes} {p.presentes === 1 ? 'guardia' : 'guardias'} · {textoRango(p).toLowerCase()} · {textoDias(p.dias).toLowerCase()}.
            </p>
          ))}
          <p>{puestos.length === 1 ? 'Se crea 1 puesto.' : `Se crean ${puestos.length} puestos.`}</p>
          <p className="text-brand-800">Qué hará el sistema: marca «Sin asignar» mientras falte un guardia y te avisa cada día si algún horario queda sin cubrir.</p>
        </div>
      )}
    </div>
  );
}
