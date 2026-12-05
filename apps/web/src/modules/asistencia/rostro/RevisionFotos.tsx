import { useState } from 'react';
import { RotateCcw, ScanFace, TriangleAlert } from 'lucide-react';
import { Button, VisorFotos, cn } from '../../../components/ui';
import type { Captura } from './EscanerRostro';
import { textoDistinta, type FotoDistinta } from './consistencia';
import { PantallaCamara } from './PantallaCamara';
import { ETIQUETA_FOTO } from './registro';

/**
 * Revisión de las fotos del registro antes de enviarlas (A-182): las fotos grandes con su nombre (frente, arriba, lado…),
 * ampliables con un toque, cada una con «Repetir esta foto» y con el aviso de las que salieron distintas a las demás. La cámara
 * ya está apagada: no queda video vivo ni la malla de la última lectura. La usa quien se registra y el supervisor que registra a
 * su guardia en persona (RH valida después).
 */
export function RevisionFotos({
  titulo,
  capturas,
  distintas,
  guardando,
  textoEnviar,
  onCerrar,
  onRepetir,
  onSeguir,
  onTodas,
  onEnviar,
  hayQueRepetir,
}: {
  titulo: string;
  capturas: Captura[];
  distintas: FotoDistinta[];
  guardando: boolean;
  textoEnviar: string;
  onCerrar: () => void;
  onRepetir: (indice: number) => void;
  /** Con menos de 5 fotos se puede volver a la cámara a tomar las que faltan. */
  onSeguir: (() => void) | null;
  onTodas: () => void;
  onEnviar: () => void;
  /** Alguna foto no se parece a las demás: el servidor rechazaría el registro, así que primero hay que repetirla (A-184). */
  hayQueRepetir: boolean;
}) {
  const [viendo, setViendo] = useState<number | null>(null);
  const distinta = (i: number) => distintas.find((d) => d.indice === i);

  return (
    <PantallaCamara
      titulo={titulo}
      etiqueta={`${capturas.length} fotos`}
      onCerrar={onCerrar}
      cerrarDeshabilitado={guardando}
      fondo={
        <div className="absolute inset-0 overflow-y-auto bg-slate-900 p-3 text-white">
          <h3 className="text-lg font-semibold">Revisa tus fotos</h3>
          <p className="mb-3 text-sm text-white/75">Toca una foto para verla grande. Si alguna salió mal, repítela.</p>
          {distintas.length > 0 && (
            <p role="alert" className="mb-3 flex gap-2 rounded-lg bg-amber-100 p-2.5 text-sm text-amber-900">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              Algunas fotos salieron distintas a las demás (marcadas en ámbar). Repítelas para poder enviar.
            </p>
          )}
          <ul className="grid grid-cols-2 gap-3 pb-2 sm:grid-cols-3" aria-label="Fotos del registro">
            {capturas.map((c, i) => {
              const d = distinta(i);
              return (
                <li key={c.url} className="space-y-1.5">
                  <button type="button" onClick={() => setViendo(i)} aria-label={`Ver la foto ${i + 1}, ${ETIQUETA_FOTO[i] ?? ''}`} className="block w-full">
                    <img
                      src={c.url}
                      alt={`Foto ${i + 1}`}
                      className={cn('aspect-[3/4] w-full -scale-x-100 rounded-xl object-cover', d ? 'ring-[3px] ring-amber-400' : 'ring-1 ring-white/20')}
                    />
                  </button>
                  <p className="text-sm font-medium">
                    Foto {i + 1}
                    {ETIQUETA_FOTO[i] ? ` · ${ETIQUETA_FOTO[i]}` : ''}
                  </p>
                  {d && <p className="text-xs text-amber-300">{textoDistinta(d)}</p>}
                  <Button size="sm" variant="secondary" fullWidth icon={<RotateCcw className="size-4" />} disabled={guardando} onClick={() => onRepetir(i)}>
                    Repetir esta foto
                  </Button>
                </li>
              );
            })}
          </ul>
          <VisorFotos
            fotos={capturas.map((c, i) => ({ url: c.url, titulo: `Foto ${i + 1}${ETIQUETA_FOTO[i] ? ` · ${ETIQUETA_FOTO[i]}` : ''}` }))}
            indice={viendo}
            onClose={() => setViendo(null)}
            espejo
          />
        </div>
      }
      panel={
        <>
          <Button icon={<ScanFace className="size-4" />} fullWidth loading={guardando} disabled={hayQueRepetir} onClick={onEnviar}>
            {hayQueRepetir ? 'Repite las fotos marcadas para enviar' : textoEnviar}
          </Button>
          <div className={cn('grid gap-2', onSeguir ? 'grid-cols-2' : 'grid-cols-1')}>
            {onSeguir && (
              <Button variant="secondary" disabled={guardando} onClick={onSeguir}>
                Seguir tomando
              </Button>
            )}
            <Button variant="ghost" icon={<RotateCcw className="size-4" />} disabled={guardando} onClick={onTodas}>
              Tomarlas todas de nuevo
            </Button>
          </div>
        </>
      }
    />
  );
}
