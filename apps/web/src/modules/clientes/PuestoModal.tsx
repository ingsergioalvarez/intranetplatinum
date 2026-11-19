import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { type Puesto } from '@platinum/shared';
import { ApiError, mensajeDeError } from '../../core/api';
import { Button, ConfirmDialog, FormModal, toast } from '../../components/ui';
import { coberturaService } from '../cobertura/cobertura.service';
import { clientesService, sitiosService } from './clientes.service';
import { PuestoCampos } from './PuestoCampos';
import { usePuestoForm } from './usePuestoForm';

/**
 * Alta y edición de un puesto del sitio (A-102): lo que el sitio necesita cubrir. Horas que se cubren, hora de
 * entrada, qué días y cuántos guardias presentes a la vez. Quién lo cubre (y con qué horario propio) se define al
 * asignar guardias.
 */
export function PuestoModal({
  sitioId,
  puesto,
  onClose,
}: {
  sitioId: number;
  /** null = puesto nuevo. */
  puesto: Puesto | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const esNuevo = puesto === null;
  const form = usePuestoForm(puesto);
  const [confirmar, setConfirmar] = useState(false);

  const refrescar = () => {
    void qc.invalidateQueries({ queryKey: sitiosService.keys.all });
    void qc.invalidateQueries({ queryKey: clientesService.keys.all });
    void qc.invalidateQueries({ queryKey: coberturaService.keys.all });
  };

  const guardar = useMutation({
    mutationFn: (data: NonNullable<ReturnType<typeof form.validar>>) =>
      esNuevo ? sitiosService.crearPuesto(sitioId, data) : sitiosService.actualizarPuesto(sitioId, puesto.id, data),
    onSuccess: () => {
      refrescar();
      toast.success(esNuevo ? 'Puesto agregado' : 'Puesto actualizado');
      onClose();
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length > 0) form.setErrores(e.fieldErrors);
      else toast.error(mensajeDeError(e));
    },
  });

  const eliminar = useMutation({
    mutationFn: () => sitiosService.eliminarPuesto(sitioId, puesto!.id),
    onSuccess: () => {
      refrescar();
      toast.success('Puesto eliminado');
      onClose();
    },
    onError: (e) => {
      setConfirmar(false);
      toast.error(mensajeDeError(e));
    },
  });

  const onSubmit = () => {
    const data = form.validar();
    if (data) guardar.mutate(data);
  };

  return (
    <>
      <FormModal
        title={esNuevo ? 'Nuevo puesto' : 'Qué necesita este puesto'}
        description="Lo que el sitio necesita: horario, días y cuántos guardias a la vez. El horario de cada guardia se define al asignarlo."
        onClose={onClose}
        onSubmit={onSubmit}
        submitLabel="Guardar"
        loading={guardar.isPending}
        secondaryAction={
          puesto && (
            <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirmar(true)}>
              Eliminar
            </Button>
          )
        }
      >
        <PuestoCampos form={form} />
      </FormModal>

      <ConfirmDialog
        open={confirmar}
        title="Eliminar puesto"
        description={`Se elimina «${puesto?.nombre ?? ''}». No se puede si tiene guardias asignados ni si es el único puesto del sitio.`}
        confirmLabel="Eliminar"
        variant="danger"
        loading={eliminar.isPending}
        onConfirm={() => eliminar.mutate()}
        onCancel={() => setConfirmar(false)}
      />
    </>
  );
}
