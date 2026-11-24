import { useState } from 'react';
import { Building2 } from 'lucide-react';
import { MOTIVOS_OFICINA, MOTIVO_OFICINA_LABEL, type MotivoOficina } from '@platinum/shared';
import { Button, FormField, Input, Modal, cn } from '../../components/ui';

export interface MotivoOficinaElegido {
  motivoFuera: MotivoOficina;
  motivoTexto?: string;
}

/** Un guardia que va a checar en las oficinas dice por qué: obligatorio, una sola lista para todos los guardias (A-119b). */
export function MotivoOficinaModal({
  accion,
  onCancelar,
  onContinuar,
}: {
  /** Lo que va a hacer: "checar tu entrada", "checar tu salida". */
  accion: string;
  onCancelar: () => void;
  onContinuar: (m: MotivoOficinaElegido) => void;
}) {
  const [motivo, setMotivo] = useState<MotivoOficina | null>(null);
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
      title="¿A qué vienes a las oficinas?"
      description={`Para ${accion} aquí, dinos el motivo.`}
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
        <p className="flex items-center gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900 ring-1 ring-brand-100 ring-inset">
          <Building2 className="size-4 shrink-0" aria-hidden /> Esto va aparte de tu turno: no cuenta como retardo ni falta.
        </p>
        <div className="space-y-2" role="radiogroup" aria-label="Motivo">
          {MOTIVOS_OFICINA.map((m) => (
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
              {MOTIVO_OFICINA_LABEL[m]}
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
