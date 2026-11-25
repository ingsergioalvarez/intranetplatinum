import { Fragment } from 'react';
import { Trash2 } from 'lucide-react';
import { COLUMNAS_CARGA, type EstadoFilaCarga, type FilaCarga, type HojaCarga, type ResultadoFilaCarga } from '@platinum/shared';
import { Badge, Button, cn, type BadgeTone } from '../../components/ui';

const ESTADO: Record<EstadoFilaCarga, { texto: string; tono: BadgeTone }> = {
  crear: { texto: 'Se crea', tono: 'success' },
  existe: { texto: 'Ya existe', tono: 'neutral' },
  aviso: { texto: 'Se omite', tono: 'warning' },
  error: { texto: 'Error', tono: 'danger' },
};

/**
 * La hoja del Excel como tabla (A-126): cada celda se puede corregir ahí mismo y la revisión se repite al momento. Las celdas
 * con problema salen en rojo, con el motivo debajo de la fila y, si hay, la sugerencia para aplicarla con un toque.
 */
export function TablaCarga({
  hoja,
  filas,
  resultados,
  soloErrores,
  onEditar,
  onQuitar,
}: {
  hoja: HojaCarga;
  filas: FilaCarga[];
  resultados: ResultadoFilaCarga[];
  soloErrores: boolean;
  onEditar: (fila: number, campo: string, valor: string) => void;
  onQuitar: (fila: number) => void;
}) {
  const columnas = COLUMNAS_CARGA[hoja];
  const porFila = new Map(resultados.map((r) => [r.fila, r]));
  const visibles = filas.filter((f) => !soloErrores || porFila.get(f.fila)?.estado === 'error');

  if (visibles.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-sm text-slate-500">
        {filas.length === 0 ? 'Esta hoja no trae filas.' : 'Ninguna fila con error en esta hoja.'}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 w-12 border-b border-slate-200 bg-slate-50 px-2 py-2 text-left text-xs font-semibold text-slate-500">Fila</th>
            <th className="sticky left-12 z-10 w-28 border-b border-slate-200 bg-slate-50 px-2 py-2 text-left text-xs font-semibold text-slate-500">Estado</th>
            {columnas.map((c) => (
              <th key={c.clave} style={{ minWidth: c.ancho ?? 140 }} className="border-b border-slate-200 bg-slate-50 px-2 py-2 text-left text-xs font-semibold text-slate-500">
                {c.titulo}
                {c.obligatoria && <span className="ml-0.5 text-red-600">*</span>}
              </th>
            ))}
            <th className="w-10 border-b border-slate-200 bg-slate-50 px-2 py-2" />
          </tr>
        </thead>
        <tbody>
          {visibles.map((f) => {
            const r = porFila.get(f.fila);
            const estado = r?.estado ?? 'crear';
            const errores = new Map((r?.errores ?? []).map((e) => [e.campo, e]));
            const notas = [...(r?.avisos ?? [])];
            return (
              <Fragment key={f.fila}>
                <tr className={cn(estado === 'existe' && 'bg-slate-50/70', estado === 'aviso' && 'bg-amber-50/50')}>
                  <td className="sticky left-0 z-[1] border-b border-slate-100 bg-inherit px-2 py-1.5 text-xs text-slate-500 tabular-nums">{f.fila}</td>
                  <td className="sticky left-12 z-[1] border-b border-slate-100 bg-inherit px-2 py-1.5">
                    <Badge tone={ESTADO[estado].tono}>{ESTADO[estado].texto}</Badge>
                  </td>
                  {columnas.map((c) => {
                    const error = errores.get(c.clave);
                    const generado = c.clave === 'correo' && !String(f[c.clave] ?? '') ? r?.correo : undefined;
                    return (
                      <td key={c.clave} className="border-b border-slate-100 px-1 py-1">
                        <input
                          value={String(f[c.clave] ?? '')}
                          onChange={(e) => onEditar(f.fila, c.clave, e.target.value)}
                          placeholder={generado}
                          aria-label={`${c.titulo}, fila ${f.fila}`}
                          aria-invalid={error ? true : undefined}
                          title={error?.mensaje}
                          className={cn(
                            'h-8 w-full rounded-md border px-2 text-sm text-slate-900 placeholder:text-slate-400 placeholder:italic focus:ring-2 focus:ring-brand-500/40 focus:outline-none',
                            error ? 'border-red-400 bg-red-50' : 'border-transparent bg-transparent hover:border-slate-200 focus:border-brand-500 focus:bg-white',
                          )}
                        />
                      </td>
                    );
                  })}
                  <td className="border-b border-slate-100 px-1 py-1">
                    <Button variant="ghost" size="sm" aria-label={`Quitar la fila ${f.fila}`} onClick={() => onQuitar(f.fila)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                </tr>
                {(r?.errores.length || notas.length || r?.liga) ? (
                  <tr className={cn(estado === 'existe' && 'bg-slate-50/70', estado === 'aviso' && 'bg-amber-50/50')}>
                    <td colSpan={columnas.length + 3} className="border-b border-slate-100 px-3 pt-0 pb-2">
                      <ul className="space-y-0.5 text-xs">
                        {r?.errores.map((e, i) => (
                          <li key={`e${i}`} className="text-red-700">
                            <span className="font-medium">{columnas.find((c) => c.clave === e.campo)?.titulo ?? 'Fila'}:</span> {e.mensaje}
                            {e.sugerencia && (
                              <button
                                type="button"
                                onClick={() => e.campo && onEditar(f.fila, e.campo, e.sugerencia!)}
                                className="ml-2 rounded-full bg-white px-2 py-0.5 font-medium text-brand-700 ring-1 ring-brand-200 ring-inset hover:bg-brand-50"
                              >
                                Usar «{e.sugerencia}»
                              </button>
                            )}
                          </li>
                        ))}
                        {notas.map((n, i) => (
                          <li key={`a${i}`} className="text-amber-800">
                            {n}
                          </li>
                        ))}
                        {r?.liga && <li className="text-slate-600">Queda ligado a: {r.liga}</li>}
                      </ul>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
