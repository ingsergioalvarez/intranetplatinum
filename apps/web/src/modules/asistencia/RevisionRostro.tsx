import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { ESTADO_ROSTRO_LABEL, NIVEL_PARECIDO_LABEL, type EstadoRostro, type RostroRegistro } from '@platinum/shared';
import {
  Badge,
  Button,
  FormField,
  Modal,
  Textarea,
  VisorFotos,
  cn,
  toast,
  type BadgeTone,
} from '../../components/ui';
import { formatFechaHora } from '../../core/format/fechas';
import { ETIQUETA_FOTO } from './rostro/registro';
import { asistenciaService } from './asistencia.service';

const TONO: Record<EstadoRostro, BadgeTone> = {
  pendiente: 'warning',
  aprobado: 'success',
  rechazado: 'danger',
};

/** Estado del rostro como etiqueta de color. */
export function EstadoRostroBadge({ estado }: { estado: EstadoRostro }) {
  return <Badge tone={TONO[estado]}>{ESTADO_ROSTRO_LABEL[estado]}</Badge>;
}

/**
 * Fotos de un registro de rostro, quién y cuándo, y (si está pendiente) Aprobar / Rechazar.
 * Se usa en "Rostros por revisar" y en la ventana "Rostro" de cada guardia.
 */
export function RevisionRostro({
  guardia,
  rostro,
  puedeRevisar,
}: {
  guardia: { id: number; nombre: string };
  rostro: RostroRegistro;
  puedeRevisar: boolean;
}) {
  const qc = useQueryClient();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [viendo, setViendo] = useState<number | null>(null);
  // Las fotos de este registro que coincidieron con la otra persona (A-174); los registros anteriores no lo traen.
  const marcadas = new Set(rostro.parecido?.fotos ?? []);

  const refrescar = () => qc.invalidateQueries({ queryKey: asistenciaService.keys.all });
  const aprobar = useMutation({
    mutationFn: () => asistenciaService.aprobarRostro(guardia.id),
    onSuccess: () => {
      toast.success(`Rostro de ${guardia.nombre} aprobado`);
      void refrescar();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'No se pudo aprobar'),
  });
  const rechazar = useMutation({
    mutationFn: () => asistenciaService.rechazarRostro(guardia.id, motivo),
    onSuccess: () => {
      toast.success(`Rostro de ${guardia.nombre} rechazado`);
      setRechazando(false);
      void refrescar();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'No se pudo rechazar'),
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <EstadoRostroBadge estado={rostro.estado} />
        <span className="text-slate-600">
          {rostro.autoregistro ? 'Lo registró la propia persona' : `Registrado por ${rostro.registradoPor}`} ·{' '}
          {formatFechaHora(rostro.registradoEn)}
        </span>
      </div>
      {rostro.parecido && (
        <div role="note" className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {rostro.parecido.foto && (
            <img
              src={rostro.parecido.foto}
              alt={`Rostro registrado de ${rostro.parecido.con.nombre}`}
              className="h-24 w-[4.5rem] shrink-0 -scale-x-100 rounded-lg object-cover ring-1 ring-amber-200"
            />
          )}
          <div className="min-w-0 space-y-1">
            <p>
              <strong>Se parece algo a {rostro.parecido.con.nombre}</strong>: {rostro.parecido.coinciden} de {rostro.parecido.de} fotos se le parecieron
              (parecido {NIVEL_PARECIDO_LABEL[rostro.parecido.nivel]}).
              {marcadas.size > 0 && ' Las fotos marcadas en ámbar son las que coincidieron.'}
            </p>
            <p className="text-xs">
              {rostro.estado === 'pendiente'
                ? 'Compara su foto con las de abajo. Si son personas distintas, apruébalo; si es la misma persona, recházalo.'
                : 'Así lo vio la cámara al registrarlo.'}
            </p>
          </div>
        </div>
      )}
      <ul className="grid grid-cols-5 gap-1.5" aria-label="Fotos del registro">
        {rostro.fotos.map((url, i) => (
          <li key={url} className="relative">
            <button
              type="button"
              onClick={() => setViendo(i)}
              aria-label={`Ver foto ${i + 1}${ETIQUETA_FOTO[i] ? `, ${ETIQUETA_FOTO[i]}` : ''}${marcadas.has(i) ? ' (coincidió con la otra persona)' : ''}`}
              className="w-full"
            >
              <img
                src={url}
                alt={`Foto ${i + 1}`}
                className={cn('aspect-[3/4] w-full -scale-x-100 rounded-lg object-cover', marcadas.has(i) ? 'ring-[3px] ring-amber-400' : 'ring-1 ring-slate-200')}
              />
            </button>
            {marcadas.has(i) && (
              <span className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-lg bg-amber-400 px-1 py-0.5 text-center text-[10px] leading-tight font-semibold text-amber-950">
                Foto {i + 1}{ETIQUETA_FOTO[i] ? `, ${ETIQUETA_FOTO[i]}` : ''}
              </span>
            )}
          </li>
        ))}
      </ul>
      <VisorFotos
        fotos={rostro.fotos.map((url, i) => ({
          url,
          titulo: `Registro de ${guardia.nombre} · foto ${i + 1}`,
        }))}
        indice={viendo}
        onClose={() => setViendo(null)}
        espejo
      />
      {rostro.estado === 'rechazado' && rostro.motivoRechazo && (
        <p className="rounded-lg bg-red-50 p-2.5 text-sm text-red-700">Motivo: {rostro.motivoRechazo}</p>
      )}
      {rostro.revisadoPor && rostro.estado !== 'pendiente' && (
        <p className="text-xs text-slate-500">
          Revisado por {rostro.revisadoPor} · {formatFechaHora(rostro.revisadoEn)}
        </p>
      )}
      {puedeRevisar && rostro.estado === 'pendiente' && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            icon={<X className="size-4" />}
            disabled={aprobar.isPending}
            onClick={() => setRechazando(true)}
          >
            Rechazar
          </Button>
          <Button
            icon={<Check className="size-4" />}
            loading={aprobar.isPending}
            onClick={() => aprobar.mutate()}
          >
            Aprobar
          </Button>
        </div>
      )}

      <Modal
        open={rechazando}
        onClose={() => setRechazando(false)}
        size="sm"
        title={`Rechazar rostro de ${guardia.nombre}`}
        description="La persona verá el motivo y deberá registrarse de nuevo al marcar."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRechazando(false)} disabled={rechazar.isPending}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={motivo.trim().length < 3}
              loading={rechazar.isPending}
              onClick={() => rechazar.mutate()}
            >
              Rechazar
            </Button>
          </>
        }
      >
        <FormField label="Motivo">
          <Textarea
            rows={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. No es la persona, foto borrosa, con lentes oscuros…"
          />
        </FormField>
      </Modal>
    </div>
  );
}
