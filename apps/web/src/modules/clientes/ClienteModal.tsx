import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ESTATUS_CLIENTE,
  ESTATUS_CLIENTE_LABEL,
  PERMISOS,
  clienteCreateSchema,
  clienteUpdateSchema,
  contactoSchema,
  type Cliente,
  type ClienteCreado,
} from '@platinum/shared';
import { ApiError, mensajeDeError } from '../../core/api';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { erroresDeCampos } from '../../core/forms/fieldErrors';
import { useForm } from '../../core/forms/useForm';
import { FormField, FormModal, Input, Select, Textarea, toast } from '../../components/ui';
import { PasswordTemporalModal } from '../usuarios/PasswordTemporalModal';
import { clientesService } from './clientes.service';

const estatusOptions = ESTATUS_CLIENTE.map((e) => ({ value: e, label: ESTATUS_CLIENTE_LABEL[e] }));

/** Campos del contacto principal en el formulario de alta (llevan `p` para no chocar con los del cliente). */
const CAMPOS_PRINCIPAL = { nombre: 'pNombre', puesto: 'pPuesto', telefono: 'pTelefono', celular: 'pCelular', email: 'pEmail' } as const;

/**
 * Alta (`cliente = null`) o edición de los datos generales de un cliente. Todo cliente nace con su contacto principal
 * (A-101): se crea junto con su usuario de la intranet y se entrega su contraseña temporal una sola vez.
 */
export function ClienteModal({
  cliente,
  onClose,
  onCreated,
}: {
  cliente: Cliente | null;
  onClose: () => void;
  onCreated?: (cliente: ClienteCreado) => void;
}) {
  const qc = useQueryClient();
  const yo = useAuthStore((s) => s.user);
  const esNuevo = cliente === null;
  // Quien no puede dar acceso a la intranet no puede crear el cliente con su contacto principal.
  const puedeAcceso = hasPermission(yo, PERMISOS.CLIENTES_ACCESOS);
  const [creado, setCreado] = useState<ClienteCreado | null>(null);
  const form = useForm({
    nombreComercial: cliente?.nombreComercial ?? '',
    razonSocial: cliente?.razonSocial ?? '',
    rfc: cliente?.rfc ?? '',
    giro: cliente?.giro ?? '',
    telefono: cliente?.telefono ?? '',
    email: cliente?.email ?? '',
    direccionFiscal: cliente?.direccionFiscal ?? '',
    estatus: cliente?.estatus ?? 'activo',
    notas: cliente?.notas ?? '',
    pNombre: '',
    pPuesto: '',
    pTelefono: '',
    pCelular: '',
    pEmail: '',
  });

  const guardar = useMutation({
    mutationFn: (data: ReturnType<typeof clienteCreateSchema.parse> | ReturnType<typeof clienteUpdateSchema.parse>) =>
      esNuevo
        ? clientesService.crearConPrincipal(data as ReturnType<typeof clienteCreateSchema.parse>)
        : clientesService.update(cliente.id, data),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: clientesService.keys.all });
      if (esNuevo) {
        toast.success('Cliente creado');
        // Se muestra la contraseña temporal antes de seguir.
        setCreado(res as ClienteCreado);
      } else {
        onClose();
        toast.success('Cambios guardados');
      }
    },
    onError: (e) => {
      // El correo del principal ya existe en otra cuenta: se marca en su campo.
      if (e instanceof ApiError && e.fieldErrors['contactoPrincipal.email']) {
        form.setErrors({ pEmail: e.fieldErrors['contactoPrincipal.email'] });
        return;
      }
      if (!form.aplicarErrorApi(e)) toast.error(mensajeDeError(e));
    },
  });

  const onSubmit = () => {
    const { pNombre, pPuesto, pTelefono, pCelular, pEmail, ...datos } = form.values;
    if (!esNuevo) {
      const data = form.validar(clienteUpdateSchema, datos);
      if (data) guardar.mutate(data);
      return;
    }
    const base = clienteCreateSchema.omit({ contactoPrincipal: true }).safeParse(datos);
    const principal = contactoSchema.safeParse({ nombre: pNombre, puesto: pPuesto, telefono: pTelefono, celular: pCelular, email: pEmail });
    const errores: Record<string, string | undefined> = {};
    if (!base.success) Object.assign(errores, erroresDeCampos(base.error));
    if (!principal.success) {
      const e = erroresDeCampos<keyof typeof CAMPOS_PRINCIPAL>(principal.error);
      for (const [campo, mensaje] of Object.entries(e)) errores[CAMPOS_PRINCIPAL[campo as keyof typeof CAMPOS_PRINCIPAL]] = mensaje;
    }
    if (!base.success || !principal.success) return form.setErrors(errores);
    guardar.mutate({ ...base.data, contactoPrincipal: principal.data });
  };

  const { errors, bind } = form;

  return (
    <>
      {!creado && (
        <FormModal
          title={esNuevo ? 'Nuevo cliente' : 'Editar cliente'}
          description={esNuevo ? 'Se crea con su contacto principal, que tendrá acceso a la intranet.' : cliente.nombreComercial}
          onClose={onClose}
          onSubmit={onSubmit}
          submitLabel={esNuevo ? 'Crear cliente' : 'Guardar cambios'}
          loading={guardar.isPending}
          dirty={form.cambiado}
          submitDisabled={(!esNuevo && !form.cambiado) || (esNuevo && !puedeAcceso)}
          size="lg"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <FormField label="Nombre comercial" required error={errors.nombreComercial}>
              <Input {...bind('nombreComercial')} autoFocus={esNuevo} />
            </FormField>
            <FormField label="Razón social" required error={errors.razonSocial}>
              <Input {...bind('razonSocial')} />
            </FormField>
            <FormField label="RFC" error={errors.rfc}>
              <Input {...bind('rfc')} autoCapitalize="characters" maxLength={13} className="uppercase" />
            </FormField>
            <FormField label="Giro" error={errors.giro} hint="Ej. centro comercial, corporativo, residencial">
              <Input {...bind('giro')} />
            </FormField>
            <FormField label="Teléfono" error={errors.telefono}>
              <Input {...bind('telefono')} type="tel" inputMode="tel" />
            </FormField>
            <FormField label="Correo" error={errors.email}>
              <Input {...bind('email')} type="email" inputMode="email" autoCapitalize="none" />
            </FormField>
          </div>
          <FormField label="Dirección fiscal" error={errors.direccionFiscal}>
            <Textarea {...bind('direccionFiscal')} rows={2} />
          </FormField>
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              label="Estatus del servicio"
              error={errors.estatus}
              hint="Suspendido: los guardias dejan de ver sus sitios."
            >
              <Select {...bind('estatus')} options={estatusOptions} />
            </FormField>
          </div>
          <FormField label="Notas internas" error={errors.notas}>
            <Textarea {...bind('notas')} rows={3} />
          </FormField>

          {esNuevo && (
            <section className="space-y-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200 ring-inset">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Contacto principal</h3>
                <p className="text-sm text-slate-500">
                  Tendrá acceso a la intranet con este correo y una contraseña temporal. Después podrás agregar más contactos de
                  respaldo.
                </p>
                {!puedeAcceso && (
                  <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200 ring-inset">
                    No tienes permiso para dar acceso a la intranet, así que no puedes crear clientes. Pídeselo al administrador.
                  </p>
                )}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField label="Nombre" required error={errors.pNombre}>
                  <Input {...bind('pNombre')} />
                </FormField>
                <FormField label="Puesto" required error={errors.pPuesto}>
                  <Input {...bind('pPuesto')} placeholder="Ej. Gerente de operaciones" />
                </FormField>
                <FormField label="Teléfono de la empresa" required error={errors.pTelefono}>
                  <Input {...bind('pTelefono')} type="tel" inputMode="tel" />
                </FormField>
                <FormField label="Teléfono personal" error={errors.pCelular} hint="Opcional.">
                  <Input {...bind('pCelular')} type="tel" inputMode="tel" />
                </FormField>
                <FormField label="Correo" required error={errors.pEmail} className="md:col-span-2">
                  <Input {...bind('pEmail')} type="email" inputMode="email" autoCapitalize="none" />
                </FormField>
              </div>
            </section>
          )}
        </FormModal>
      )}
      <PasswordTemporalModal
        titulo="Cliente creado"
        resultado={creado ? { usuario: creado.acceso, passwordTemporal: creado.passwordTemporal } : null}
        onClose={() => {
          const c = creado;
          setCreado(null);
          onClose();
          if (c) onCreated?.(c);
        }}
      />
    </>
  );
}
