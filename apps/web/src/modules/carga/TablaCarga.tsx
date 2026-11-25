import { useEffect, useRef, type KeyboardEvent } from 'react';
import { CircleCheck, CircleSlash, CircleX, Trash2, TriangleAlert } from 'lucide-react';
import { COLUMNAS_CARGA, type EstadoFilaCarga, type FilaCarga, type HojaCarga, type ResultadoFilaCarga } from '@platinum/shared';
import { Button, cn } from '../../components/ui';

/** Una celda de la tabla: la fila del Excel y la columna. */
export interface CeldaCarga {
  fila: number;
  campo: string;
}

const ESTADO = {
  crear: { Icono: CircleCheck, color: 'text-emerald-600', texto: 'Se crea' },
  existe: { Icono: CircleSlash, color: 'text-slate-400', texto: 'Ya existe: no se toca' },
  aviso: { Icono: TriangleAlert, color: 'text-amber-500', texto: 'Se omite' },
  error: { Icono: CircleX, color: 'text-red-600', texto: 'Tiene un error: no se carga hasta corregirla' },
} satisfies Record<EstadoFilaCarga, { Icono: typeof CircleX; color: string; texto: string }>;

const FONDO_FILA: Record<EstadoFilaCarga, string> = {
  crear: 'bg-white',
  existe: 'bg-slate-50',
  aviso: 'bg-amber-50',
  error: 'bg-white',
};

const ANCHO_FILA = 84;
const ANCHO_QUITAR = 40;
const ANCHO_NOTA = 460;

/** Lo que dice la última columna de una fila: todo lo que hay que corregir (completo, en varias líneas si hace falta), o por qué se omite. */
function resumenDe(r: ResultadoFilaCarga | undefined): { texto: string; color: string } {
  if (!r) return { texto: '', color: '' };
  if (r.errores.length > 0) return { texto: r.errores.map((e) => e.mensaje).join(' · '), color: 'text-red-700' };
  if (r.avisos.length > 0) return { texto: r.avisos.join(' · '), color: 'text-amber-800' };
  if (r.liga) return { texto: `→ ${r.liga}`, color: 'text-slate-500' };
  return { texto: '', color: '' };
}

/**
 * La hoja del Excel como tabla (A-126): cuadrícula visible, filas de una sola altura y el título fijo. Cada celda se
 * corrige ahí mismo (Tab, Enter y las flechas mueven de celda); las que tienen problema salen en rojo y el detalle de la
 * fila seleccionada se lee en la barra de abajo (`DetalleCarga`).
 */
export function TablaCarga({
  hoja,
  filas,
  resultados,
  soloErrores,
  seleccion,
  enfocar,
  onSeleccionar,
  onEditar,
  onQuitar,
}: {
  hoja: HojaCarga;
  filas: FilaCarga[];
  resultados: ResultadoFilaCarga[];
  soloErrores: boolean;
  seleccion: CeldaCarga | null;
  /** Pide llevar el cursor a una celda (el botón "Siguiente error"); `n` cambia en cada pedido. */
  enfocar: (CeldaCarga & { n: number }) | null;
  onSeleccionar: (celda: CeldaCarga | null) => void;
  onEditar: (fila: number, campo: string, valor: string) => void;
  onQuitar: (fila: number) => void;
}) {
  const columnas = COLUMNAS_CARGA[hoja];
  const porFila = new Map(resultados.map((r) => [r.fila, r]));
  const visibles = filas.filter((f) => !soloErrores || porFila.get(f.fila)?.estado === 'error');
  const contenedor = useRef<HTMLDivElement>(null);
  const anchoTotal = ANCHO_FILA + ANCHO_QUITAR + columnas.reduce((s, c) => s + (c.ancho ?? 140), 0) + ANCHO_NOTA;

  const celdaEl = (fila: number, campo: string) => contenedor.current?.querySelector<HTMLInputElement>(`[data-celda="${fila}:${campo}"]`) ?? null;

  useEffect(() => {
    if (!enfocar) return;
    const el = celdaEl(enfocar.fila, enfocar.campo);
    el?.focus();
    el?.scrollIntoView({ block: 'center', inline: 'center' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enfocar?.n]);

  // Enter y las flechas verticales pasan a la misma columna de la fila de arriba o de abajo.
  const alTeclear = (e: KeyboardEvent<HTMLInputElement>, fila: number, campo: string) => {
    const dir = e.key === 'ArrowDown' || (e.key === 'Enter' && !e.shiftKey) ? 1 : e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey) ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const i = visibles.findIndex((f) => f.fila === fila);
    const destino = visibles[i + dir];
    if (destino) celdaEl(destino.fila, campo)?.focus();
  };

  if (visibles.length === 0) {
    return (
      <p className="rounded-lg border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
        {filas.length === 0 ? 'Esta hoja no trae filas.' : 'Ninguna fila con error en esta hoja.'}
      </p>
    );
  }

  const borde = 'border-b border-r border-slate-200';
  return (
    <div ref={contenedor} className="relative overflow-auto rounded-lg border border-slate-300 bg-white" style={{ maxHeight: 'calc(100vh - 21rem)', minHeight: 280 }}>
      <table className="border-separate border-spacing-0 text-sm" style={{ tableLayout: 'fixed', width: anchoTotal }}>
        <colgroup>
          <col style={{ width: ANCHO_FILA }} />
          <col style={{ width: ANCHO_QUITAR }} />
          {columnas.map((c) => (
            <col key={c.clave} style={{ width: c.ancho ?? 140 }} />
          ))}
          <col style={{ width: ANCHO_NOTA }} />
        </colgroup>
        <thead>
          <tr>
            <th className={cn('sticky top-0 left-0 z-40 h-9 bg-slate-100 px-2 text-left text-xs font-semibold text-slate-600', borde)}>Fila</th>
            <th className={cn('sticky top-0 z-40 h-9 bg-slate-100 px-1', borde)} style={{ left: ANCHO_FILA }}>
              <span className="sr-only">Quitar</span>
            </th>
            {columnas.map((c) => (
              <th key={c.clave} className={cn('sticky top-0 z-30 h-9 truncate bg-slate-100 px-2 text-left text-xs font-semibold text-slate-600', borde)} title={c.titulo}>
                {c.titulo}
                {c.obligatoria && <span className="ml-0.5 text-red-600">*</span>}
              </th>
            ))}
            <th className={cn('sticky top-0 right-0 z-40 h-9 bg-slate-100 px-2 text-left text-xs font-semibold text-slate-600', borde, 'border-l')}>Qué corregir</th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((f) => {
            const r = porFila.get(f.fila);
            const estado = r?.estado ?? 'crear';
            const errores = new Map((r?.errores ?? []).map((e) => [e.campo || columnas[0].clave, e]));
            const { Icono, color, texto } = ESTADO[estado];
            // `cn` no resuelve clases que se contradicen: el fondo se elige aquí, uno solo.
            const fondo = seleccion?.fila === f.fila ? 'bg-brand-50' : FONDO_FILA[estado];
            const resumen = resumenDe(r);
            return (
              <tr key={f.fila} className="h-8">
                <td className={cn('sticky left-0 z-20 px-2', borde, fondo)}>
                  <span className="flex items-center gap-1.5" title={texto}>
                    <Icono className={cn('size-4 shrink-0', color)} aria-label={texto} />
                    <span className="text-xs text-slate-500 tabular-nums">{f.fila}</span>
                  </span>
                </td>
                <td className={cn('sticky z-20 px-0 text-center', borde, fondo)} style={{ left: ANCHO_FILA }}>
                  <Button variant="ghost" size="sm" className="h-7 px-1.5" aria-label={`Quitar la fila ${f.fila}`} onClick={() => onQuitar(f.fila)}>
                    <Trash2 className="size-3.5 text-slate-400" />
                  </Button>
                </td>
                {columnas.map((c) => {
                  const error = errores.get(c.clave);
                  const activa = seleccion?.fila === f.fila && seleccion.campo === c.clave;
                  const generado = c.clave === 'correo' && !String(f[c.clave] ?? '') ? r?.correo : undefined;
                  return (
                    <td key={c.clave} className={cn('p-0', borde, error ? 'bg-red-50' : fondo, activa && 'ring-2 ring-brand-600 ring-inset')} title={error?.mensaje}>
                      <input
                        data-celda={`${f.fila}:${c.clave}`}
                        value={String(f[c.clave] ?? '')}
                        onChange={(e) => onEditar(f.fila, c.clave, e.target.value)}
                        onFocus={() => onSeleccionar({ fila: f.fila, campo: c.clave })}
                        onKeyDown={(e) => alTeclear(e, f.fila, c.clave)}
                        placeholder={generado}
                        aria-label={`${c.titulo}, fila ${f.fila}`}
                        aria-invalid={error ? true : undefined}
                        className={cn('block h-8 w-full bg-transparent px-2 text-sm outline-none placeholder:text-slate-400 placeholder:italic', error ? 'text-red-800' : 'text-slate-900')}
                      />
                    </td>
                  );
                })}
                <td className={cn('sticky right-0 z-20 px-2 py-1 align-middle text-xs leading-snug break-words whitespace-normal', borde, 'border-l', fondo, resumen.color)}>
                  {resumen.texto}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * La barra de abajo de la tabla (como la barra de fórmulas de Excel): todo lo que hay que saber de la fila seleccionada y, si
 * hay sugerencia, el botón para aplicarla.
 */
export function DetalleCarga({
  hoja,
  seleccion,
  resultado,
  onEditar,
}: {
  hoja: HojaCarga;
  seleccion: CeldaCarga | null;
  resultado: ResultadoFilaCarga | undefined;
  onEditar: (fila: number, campo: string, valor: string) => void;
}) {
  const columnas = COLUMNAS_CARGA[hoja];
  const titulo = (campo: string) => columnas.find((c) => c.clave === campo)?.titulo ?? 'Fila';

  if (!seleccion) {
    return (
      <div className="min-h-14 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">
        Toca una celda para ver aquí el detalle de su fila. Con Tab, Enter y las flechas te mueves de celda; «Siguiente error» salta al próximo problema.
      </div>
    );
  }
  const hay = !!resultado && (resultado.errores.length > 0 || resultado.avisos.length > 0 || !!resultado.liga);
  return (
    <div className="min-h-14 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm" aria-live="polite">
      <p className="text-xs font-semibold text-slate-600">Fila {seleccion.fila}</p>
      {!hay ? (
        <p className="text-slate-600">{resultado?.estado === 'existe' ? 'Ya existe en el sistema: no se toca.' : 'Sin problemas: esta fila se creará.'}</p>
      ) : (
        <ul className="mt-0.5 space-y-1">
          {resultado!.errores.map((e, i) => (
            <li key={`e${i}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-red-700">
              <span>
                <span className="font-medium">{titulo(e.campo)}:</span> {e.mensaje}
              </span>
              {e.sugerencia && (
                <button
                  type="button"
                  onClick={() => onEditar(seleccion.fila, e.campo || columnas[0].clave, e.sugerencia!)}
                  className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-brand-200 ring-inset hover:bg-brand-50"
                >
                  Usar «{e.sugerencia}»
                </button>
              )}
            </li>
          ))}
          {resultado!.avisos.map((a, i) => (
            <li key={`a${i}`} className="text-amber-800">
              {a}
            </li>
          ))}
          {resultado!.liga && <li className="text-slate-600">Queda ligado a: {resultado!.liga}</li>}
        </ul>
      )}
    </div>
  );
}
