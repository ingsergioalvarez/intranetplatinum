import { useState } from 'react';
import { MapPinOff } from 'lucide-react';
import { MOTIVOS_FUERA_ZONA, MOTIVO_FUERA_ZONA_LABEL, type MotivoFueraZona } from '@platinum/shared';
import { Button, FormField, Input, Modal, cn } from '../../components/ui';

export interface MotivoElegido {
  motivoFuera: MotivoFueraZona;
  motivoTexto?: string;
}

/**
 * Se abre al checar fuera de todas las zonas registradas (con señal): pide el motivo, pero no impide checar (A-119a). Dentro de
 * cualquier zona, aunque no sea la suya, no se pide.
 */
export function MotivoFueraZonaModal({
  accion,
  onCancelar,
  onContinuar,
}: {
  /** Lo que va a hacer: "checar tu entrada", "salir a comer"… */
  accion: string;
  onCancelar: () => void;
  onContinuar: (m: MotivoElegido) => void;
}) {
  const [motivo, setMotivo] = useState<MotivoFueraZona | null>(null);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');

  const continuar = () => {
    if (!motivo) return setError('Elige el motivo');
    if (motivo === 'otro' && texto.trim().length < 3) return setError('Escribe el motivo');
    onContinuar({ motivoFuera: motivo, ...(motivo === 'otro' ? { motivoTexto: texto.trim() } : {}) });
  };

  return (
    <Modal
      open
      onClose={onCancelar}
      size="sm"
      title="Estás fuera de las zonas"
      description={`Para ${accion}, dinos por qué estás fuera de todas las zonas.`}
      footer={
        <>
          <Button variant="secondary" onClick={onCancelar}>
            Cancelar
          </Button>
          <Button onClick={continuar}>Continuar</Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200 ring-inset">
          <MapPinOff className="size-4 shrink-0" aria-hidden /> Puedes checar: el motivo queda registrado.
        </p>
        <div className="space-y-2" role="radiogroup" aria-label="Motivo">
          {MOTIVOS_FUERA_ZONA.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={motivo === m}
              onClick={() => {
                setMotivo(m);
                setError('');
              }}
              className={cn(
                'w-full rounded-lg border-2 px-3 py-2.5 text-left text-sm font-medium',
                motivo === m ? 'border-brand-600 bg-brand-50 text-brand-900' : 'border-slate-200 text-slate-800',
              )}
            >
              {MOTIVO_FUERA_ZONA_LABEL[m]}
            </button>
          ))}
        </div>
        {motivo === 'otro' && (
          <FormField label="¿Cuál?" required>
            <Input
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setError('');
              }}
              maxLength={150}
              autoFocus
            />
          </FormField>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
