import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import type { SupervisorDeZona, Zona } from '@platinum/shared';
import { mensajeDeError } from '../../core/api';
import { Button, ConfirmDialog, EmptyState, Modal, Select, Spinner, toast } from '../../components/ui';
import { zonasService } from './zonas.service';

/**
 * Supervisores de una zona (A-118): quién checa en ella. Se agregan y se quitan desde aquí o desde la ficha de la persona
 * (es lo mismo). Quitar a quien tiene esta zona como única no se bloquea: avisa y lo deja "sin zona".
 */
export function SupervisoresZonaModal({ zona, onClose }: { zona: Zona; onClose: () => void }) {
  const qc = useQueryClient();
  const [elegido, setElegido] = useState('');
  const [quitando, setQuitando] = useState<SupervisorDeZona | null>(null);
  const lista = useQuery({ queryKey: zonasService.keys.deZona(zona.id), queryFn: () => zonasService.deZona(zona.id) });

  const refrescar = () => void qc.invalidateQueries({ queryKey: zonasService.keys.all });

  const agregar = useMutation({
    mutationFn: (usuarioId: number) => zonasService.agregar(zona.id, usuarioId),
    onSuccess: () => {
      refrescar();
      setElegido('');
      toast.success('Supervisor agregado');
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  const quitar = useMutation({
    mutationFn: (usuarioId: number) => zonasService.quitar(zona.id, usuarioId),
    onSuccess: () => {
      refrescar();
      setQuitando(null);
      toast.success('Supervisor quitado de la zona');
    },
    onError: (e) => {
      setQuitando(null);
      toast.error(mensajeDeError(e));
    },
  });

  const quitarONo = (s: SupervisorDeZona) => (s.otrasZonas === 0 ? setQuitando(s) : quitar.mutate(s.id));

  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="md"
        title={`Supervisores · ${zona.nombre}`}
        description="Quién checa en esta zona. Esto no les da acceso a clientes."
        footer={<Button onClick={onClose}>Cerrar</Button>}
      >
        {lista.isPending ? (
          <div className="flex justify-center py-8 text-brand-600">
            <Spinner className="size-6" />
          </div>
        ) : lista.isError ? (
          <EmptyState title="No se pudo cargar" description="Revisa tu conexión." />
        ) : (
          <div className="space-y-5">
            {lista.data.asignados.length === 0 ? (
              <p className="text-sm text-slate-500">Todavía no tiene supervisores.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {lista.data.asignados.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-900">{s.nombre}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {s.email}
                        {s.otrasZonas === 0 && <span className="ml-1.5 font-medium text-amber-700">· es su única zona</span>}
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Quitar a ${s.nombre} de la zona`}
                      icon={<Trash2 className="size-4" />}
                      loading={quitar.isPending && quitar.variables === s.id}
                      onClick={() => quitarONo(s)}
                    >
                      Quitar
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {!zona.deletedAt && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-700">Agregar un supervisor</p>
                {lista.data.disponibles.length === 0 ? (
                  <p className="text-sm text-slate-500">No hay más supervisores para agregar.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
                    <Select
                      aria-label="Supervisor"
                      value={elegido}
                      onChange={(e) => setElegido(e.target.value)}
                      placeholder="Elige un supervisor"
                      options={lista.data.disponibles.map((s) => ({ value: String(s.id), label: s.nombre }))}
                    />
                    <Button icon={<Plus className="size-4" />} disabled={!elegido} loading={agregar.isPending} onClick={() => agregar.mutate(Number(elegido))}>
                      Agregar
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={quitando !== null}
        title={`Quitar a ${quitando?.nombre ?? ''}`}
        description={`«${zona.nombre}» es la única zona de ${quitando?.nombre ?? 'esta persona'}. Se quedaría sin zona: cuando chequen, el sistema registrará "fuera de zona" hasta que le asignes otra.`}
        confirmLabel="Quitar"
        variant="danger"
        loading={quitar.isPending}
        onConfirm={() => quitando && quitar.mutate(quitando.id)}
        onCancel={() => setQuitando(null)}
      />
    </>
  );
}
