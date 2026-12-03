import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';
import { CATEGORIAS_PERFIL, CATEGORIA_PERFIL_LABEL, type CategoriaPerfil, type Usuario } from '@platinum/shared';
import { Badge, Button, EmptyState, Spinner, VisorFotos, cn, type BadgeTone } from '../../components/ui';
import { formatFechaHora } from '../../core/format/fechas';
import { bitacoraKey, usuariosService } from './usuarios.service';

const POR_PAGINA = 30;

const TONO: Record<CategoriaPerfil, BadgeTone> = {
  cuenta: 'neutral',
  rostro: 'warning',
  accesos: 'info',
  asistencia: 'success',
  sitio: 'neutral',
};

/**
 * Pestaña Bitácora del perfil (A-166): todo lo que le pasó a la persona, junto y del más nuevo al más viejo, con filtro por
 * categoría. Cada línea dice qué pasó, cuándo y quién lo hizo; los intentos de rostro traen su foto.
 */
export function PestanaBitacora({ usuario }: { usuario: Usuario }) {
  const [categoria, setCategoria] = useState<CategoriaPerfil | undefined>(undefined);
  const [foto, setFoto] = useState<string | null>(null);
  const lista = useInfiniteQuery({
    queryKey: bitacoraKey(usuario.id, categoria),
    queryFn: ({ pageParam }) => usuariosService.bitacora(usuario.id, { categoria, page: pageParam, limit: POR_PAGINA }),
    initialPageParam: 1,
    getNextPageParam: (ultima) => (ultima.page * ultima.limit < ultima.total ? ultima.page + 1 : undefined),
  });
  const entradas = lista.data?.pages.flatMap((p) => p.items) ?? [];
  const total = lista.data?.pages[0]?.total ?? 0;

  return (
    <div className="space-y-3">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto overflow-y-hidden px-1 pb-1" role="group" aria-label="Filtrar por categoría">
        {([undefined, ...CATEGORIAS_PERFIL] as const).map((c) => (
          <button
            key={c ?? 'todo'}
            type="button"
            aria-pressed={categoria === c}
            onClick={() => setCategoria(c)}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1 text-sm transition-colors',
              categoria === c ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50',
            )}
          >
            {c ? CATEGORIA_PERFIL_LABEL[c] : 'Todo'}
          </button>
        ))}
      </div>

      {lista.isPending ? (
        <div className="flex justify-center py-8 text-brand-600">
          <Spinner className="size-6" />
        </div>
      ) : lista.isError ? (
        <EmptyState title="No se pudo cargar" description="Revisa tu conexión." />
      ) : entradas.length === 0 ? (
        <EmptyState icon={<ScrollText className="size-10" />} title="Sin movimientos" description="Todavía no hay nada que mostrar en esta categoría." />
      ) : (
        <>
          <p className="text-xs text-slate-500">
            {total} {total === 1 ? 'movimiento' : 'movimientos'}, del más reciente al más antiguo.
          </p>
          <ul className="divide-y divide-slate-100">
            {entradas.map((e) => (
              <li key={e.id} className="flex items-start gap-3 py-2.5">
                {e.foto && (
                  <button type="button" className="shrink-0 overflow-hidden rounded-md border border-slate-200" aria-label="Ver la foto" onClick={() => setFoto(e.foto)}>
                    <img src={e.foto} alt="" className="size-12 -scale-x-100 object-cover" />
                  </button>
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Badge tone={TONO[e.categoria]}>{CATEGORIA_PERFIL_LABEL[e.categoria]}</Badge>
                    <span className="text-xs text-slate-500">{formatFechaHora(e.cuando)}</span>
                  </div>
                  <p className="text-sm text-slate-800">{e.texto}</p>
                  {e.quien && <p className="text-xs text-slate-500">Lo hizo {e.quien}</p>}
                </div>
              </li>
            ))}
          </ul>
          {lista.hasNextPage && (
            <Button variant="secondary" fullWidth loading={lista.isFetchingNextPage} onClick={() => void lista.fetchNextPage()}>
              Ver más
            </Button>
          )}
        </>
      )}
      <VisorFotos fotos={foto ? [{ url: foto }] : []} indice={foto ? 0 : null} onClose={() => setFoto(null)} espejo />
    </div>
  );
}
