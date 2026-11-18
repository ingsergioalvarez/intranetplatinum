import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Trash2 } from 'lucide-react';
import {
  MAX_ACCESOS_CLIENTE,
  contactoNuevoSchema,
  contactoSchema,
  type Contacto,
  type ContactoCreado,
  type ContactoData,
} from '@platinum/shared';
import { mensajeDeError } from '../../core/api';
import { useForm } from '../../core/forms/useForm';
import { formatFechaHora } from '../../core/format/fechas';
import { Badge, Button, Checkbox, ConfirmDialog, FormField, FormModal, Input, toast } from '../../components/ui';
import { clientesService } from './clientes.service';

/** Contraseña temporal que se entrega una sola vez, para mostrarla al cerrar este formulario. */
export type PasswordNuevoAcceso = { usuario: { nombre: string; email: string }; passwordTemporal: string };

/**
 * Alta / edición de un contacto del cliente y de su acceso a la intranet (F2-03, A-101). Puesto, teléfono de la empresa
 * y correo son obligatorios. El cliente puede tener hasta 2 contactos con acceso (el primero es el principal) y siempre
 * debe conservar al menos uno; los demás son de respaldo.
 */
export function ContactoModal({
  clienteId,
  contacto,
  readOnly,
  puedeAcceso,
  accesosActivos,
  onPassword,
  onClose,
}: {
  clienteId: number;
  contacto: Contacto | null;
  readOnly?: boolean;
  /** Puede dar y quitar el acceso a la intranet (administrador y, por defecto, supervisor). */
  puedeAcceso: boolean;
  /** Contactos del cliente con acceso activo ahora. */
  accesosActivos: number;
  onPassword: (p: PasswordNuevoAcceso) => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const esNuevo = contacto === null;
  const [confirmar, setConfirmar] = useState<'eliminar' | 'quitar' | null>(null);
  const hayCupo = accesosActivos < MAX_ACCESOS_CLIENTE;
  const form = useForm({
    nombre: contacto?.nombre ?? '',
    puesto: contacto?.puesto ?? '',
    telefono: contacto?.telefono ?? '',
    celular: contacto?.celular ?? '',
    email: contacto?.email ?? '',
    recibeNotificaciones: contacto?.recibeNotificaciones ?? true,
    // El primer contacto de un cliente debe tener acceso: viene marcado.
    conAcceso: esNuevo && puedeAcceso && hayCupo && accesosActivos === 0,
  });

  const refrescar = () => qc.invalidateQueries({ queryKey: clientesService.keys.all });
  const avisarPassword = (c: ContactoCreado) => {
    if (c.passwordTemporal) onPassword({ usuario: { nombre: c.nombre, email: c.email ?? '' }, passwordTemporal: c.passwordTemporal });
  };

  const guardar = useMutation({
    mutationFn: async (data: ContactoData & { conAcceso?: boolean }) =>
      esNuevo ? clientesService.crearContacto(clienteId, data) : clientesService.actualizarContacto(clienteId, contacto.id, data),
    onSuccess: (res) => {
      void refrescar();
      onClose();
      toast.success(esNuevo ? 'Contacto agregado' : 'Contacto actualizado');
      avisarPassword(res as ContactoCreado);
    },
    onError: (e) => {
      if (!form.aplicarErrorApi(e)) toast.error(mensajeDeError(e));
    },
  });

  const eliminar = useMutation({
    mutationFn: () => clientesService.eliminarContacto(clienteId, contacto!.id),
    onSuccess: () => {
      void refrescar();
      onClose();
      toast.success('Contacto eliminado');
    },
    onError: (e) => {
      setConfirmar(null);
      toast.error(mensajeDeError(e));
    },
  });

  const darAcceso = useMutation({
    mutationFn: () => clientesService.darAcceso(clienteId, contacto!.id),
    onSuccess: (res) => {
      void refrescar();
      onClose();
      avisarPassword(res);
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  const quitarAcceso = useMutation({
    mutationFn: () => clientesService.quitarAcceso(clienteId, contacto!.id),
    onSuccess: () => {
      void refrescar();
      onClose();
      toast.success('Se quitó el acceso a la intranet');
    },
    onError: (e) => {
      setConfirmar(null);
      toast.error(mensajeDeError(e));
    },
  });

  const onSubmit = () => {
    if (esNuevo) {
      const data = form.validar(contactoNuevoSchema);
      if (data) guardar.mutate(data);
    } else {
      const { conAcceso: _c, ...resto } = form.values;
      const data = form.validar(contactoSchema, resto);
      if (data) guardar.mutate(data);
    }
  };

  const { errors, bind, bindCheck } = form;
  const acceso = contacto?.acceso ?? null;
  const ocupado = darAcceso.isPending || quitarAcceso.isPending;

  return (
    <>
      <FormModal
        title={esNuevo ? 'Nuevo contacto' : contacto.nombre}
        description={esNuevo ? undefined : (contacto.puesto ?? 'Contacto')}
        onClose={onClose}
        onSubmit={onSubmit}
        submitLabel={esNuevo ? 'Agregar contacto' : 'Guardar cambios'}
        loading={guardar.isPending}
        dirty={form.cambiado}
        submitDisabled={(!esNuevo && !form.cambiado) || ocupado}
        readOnly={readOnly}
        secondaryAction={
          !esNuevo &&
          !readOnly && (
            <Button
              variant="ghost"
              className="text-red-700 hover:bg-red-50"
              icon={<Trash2 className="size-4" />}
              onClick={() => setConfirmar('eliminar')}
            >
              Eliminar
            </Button>
          )
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label="Nombre" required error={errors.nombre}>
            <Input {...bind('nombre')} autoFocus={esNuevo} />
          </FormField>
          <FormField label="Puesto" required error={errors.puesto}>
            <Input {...bind('puesto')} placeholder="Ej. Gerente de operaciones" />
          </FormField>
          <FormField label="Teléfono de la empresa" required error={errors.telefono}>
            <Input {...bind('telefono')} type="tel" inputMode="tel" />
          </FormField>
          <FormField label="Teléfono personal" error={errors.celular} hint="Opcional.">
            <Input {...bind('celular')} type="tel" inputMode="tel" />
          </FormField>
          <FormField
            label="Correo"
            required
            error={errors.email}
            hint={acceso ? 'Con este correo entra a la intranet; si lo cambias, también cambia el de entrada.' : undefined}
            className="md:col-span-2"
          >
            <Input {...bind('email')} type="email" inputMode="email" autoCapitalize="none" />
          </FormField>
        </div>

        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">
          <Checkbox
            {...bindCheck('recibeNotificaciones')}
            label="Recibe los avisos de reportes por correo"
            description="Se le enviará un correo con cada reporte de sus sitios."
          />
          {esNuevo && puedeAcceso && (
            <Checkbox
              {...bindCheck('conAcceso')}
              disabled={!hayCupo}
              label="Darle acceso a la intranet"
              description={
                !hayCupo
                  ? `El cliente ya tiene ${MAX_ACCESOS_CLIENTE} contactos con acceso (el máximo).`
                  : accesosActivos === 0
                    ? 'El cliente debe tener al menos un contacto con acceso: el primero lo tiene. Entra con este correo y una contraseña temporal.'
                    : 'Verá los sitios, guardias y reportes de este cliente. Entra con este correo y una contraseña temporal.'
              }
            />
          )}
        </div>

        {!esNuevo && (
          <section className="space-y-2 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200 ring-inset">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <KeyRound className="size-4 text-slate-400" /> Acceso a la intranet
            </h3>
            {acceso?.activo ? (
              <>
                <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                  <Badge tone="success">Con acceso</Badge>
                  {acceso.debeCambiarPassword && <Badge tone="warning">Contraseña temporal</Badge>}
                  <span>{acceso.ultimoAcceso ? `Último acceso ${formatFechaHora(acceso.ultimoAcceso)}` : 'Aún no ha entrado'}</span>
                </p>
                {puedeAcceso && !readOnly && (
                  <Button variant="secondary" size="sm" loading={quitarAcceso.isPending} disabled={ocupado} onClick={() => setConfirmar('quitar')}>
                    Quitar acceso
                  </Button>
                )}
              </>
            ) : (
              <>
                <p className="text-sm text-slate-600">
                  {acceso ? 'Se le quitó el acceso.' : 'Es un contacto de respaldo: no entra a la intranet.'}
                  {!hayCupo && ` El cliente ya tiene ${MAX_ACCESOS_CLIENTE} contactos con acceso.`}
                </p>
                {puedeAcceso && !readOnly && (
                  <Button size="sm" loading={darAcceso.isPending} disabled={!hayCupo || ocupado} onClick={() => darAcceso.mutate()}>
                    {acceso ? 'Volver a dar acceso' : 'Dar acceso a la intranet'}
                  </Button>
                )}
              </>
            )}
          </section>
        )}
      </FormModal>

      {contacto && (
        <>
          <ConfirmDialog
            open={confirmar === 'eliminar'}
            title="Eliminar contacto"
            description={
              acceso?.activo
                ? `${contacto.nombre} dejará de aparecer, de recibir avisos y de entrar a la intranet.`
                : `${contacto.nombre} dejará de aparecer y de recibir avisos.`
            }
            confirmLabel="Eliminar"
            variant="danger"
            loading={eliminar.isPending}
            onConfirm={() => eliminar.mutate()}
            onCancel={() => setConfirmar(null)}
          />
          <ConfirmDialog
            open={confirmar === 'quitar'}
            title="¿Quitar el acceso a la intranet?"
            description={`${contacto.nombre} deja de entrar a la intranet, pero sigue como contacto. El cliente debe conservar al menos un contacto con acceso.`}
            confirmLabel="Quitar acceso"
            variant="danger"
            loading={quitarAcceso.isPending}
            onConfirm={() => quitarAcceso.mutate()}
            onCancel={() => setConfirmar(null)}
          />
        </>
      )}
    </>
  );
}
