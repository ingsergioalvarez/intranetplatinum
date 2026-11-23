import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { KeyRound, ShieldCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import {
  PERMISOS,
  ROL_DESCRIPCIONES,
  ROLES,
  usuarioCreateSchema,
  type Rol,
  type Usuario,
  type UsuarioConPassword,
  type UsuarioCreate,
} from '@platinum/shared';
import { ApiError } from '../../core/api';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { erroresDeCampos } from '../../core/forms/fieldErrors';
import { formatFechaHora } from '../../core/format/fechas';
import { Badge, Button, ConfirmDialog, FormField, Input, Modal, Select, toast } from '../../components/ui';
import { EliminarUsuarioDialog } from './EliminarUsuarioDialog';
import { estadoUsuario } from './estadoUsuario';
import { TransferirCarteraModal } from '../carteras/TransferirCarteraModal';
import { ZonasDelSupervisor } from '../zonas/ZonasDelSupervisor';
import { zonasService } from '../zonas/zonas.service';
import { usuariosService } from './usuarios.service';

interface Campos {
  nombre: string;
  email: string;
  telefono: string;
  telefonoPersonal: string;
  rol: Rol | '';
}
type FieldErrors = Partial<Record<keyof Campos, string>>;
type Accion = 'baja' | 'reactivar' | 'reset';

const todosLosRoles = (Object.values(ROLES) as Rol[]).map((r) => ({ value: r, label: ROL_DESCRIPCIONES[r] }));

const mensajeError = (e: unknown) => (e instanceof ApiError ? e.message : 'Ocurrió un error inesperado');

/**
 * Alta / edición de usuario y acciones de su cuenta (baja, reactivar, restablecer contraseña).
 * `usuario = null` es alta. Se monta con `key` por usuario para reiniciar el formulario.
 */
export function UsuarioModal({
  usuario,
  onClose,
  onPasswordTemporal,
}: {
  usuario: Usuario | null;
  onClose: () => void;
  onPasswordTemporal: (resultado: UsuarioConPassword, titulo: string) => void;
}) {
  const qc = useQueryClient();
  const yo = useAuthStore((s) => s.user);
  const esNuevo = usuario === null;
  const esYo = usuario?.id === yo?.id;
  const deBaja = !!usuario?.deletedAt;
  const puedeEditar =
    hasPermission(yo, esNuevo ? PERMISOS.USUARIOS_CREAR : PERMISOS.USUARIOS_EDITAR) && !deBaja;
  const puedeBaja = hasPermission(yo, PERMISOS.USUARIOS_BAJA) && !esYo && !esNuevo;
  const puedeReset = hasPermission(yo, PERMISOS.USUARIOS_EDITAR) && !esYo && !esNuevo && !deBaja;
  // Eliminar definitivamente: con el permiso de eliminar (A-86, A-88); quien no lo tiene da de baja.
  const puedeEliminar = hasPermission(yo, PERMISOS.DATOS_ELIMINAR_DEFINITIVO) && !esYo && !esNuevo;
  const [eliminando, setEliminando] = useState(false);
  // Dar o quitar el super administrador (A-88): solo otro super admin, a un administrador activo.
  const [confirmarSuper, setConfirmarSuper] = useState(false);

  const inicial: Campos = {
    nombre: usuario?.nombre ?? '',
    email: usuario?.email ?? '',
    telefono: usuario?.telefono ?? '',
    telefonoPersonal: usuario?.telefonoPersonal ?? '',
    rol: usuario?.rol ?? '',
  };
  const [form, setForm] = useState<Campos>(inicial);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [confirmar, setConfirmar] = useState<Accion | null>(null);
  /** Antes de dar de baja a un admin, el super admin pasa su cartera a otro (A-65). */
  const [pasandoCartera, setPasandoCartera] = useState(false);
  const esSuper = !!yo?.esSuperAdmin;
  const puedeSuper = esSuper && !esNuevo && usuario?.rol === ROLES.ADMIN && !deBaja;
  // Solo el super admin crea o cambia administradores (A-65).
  // Los usuarios de un cliente nacen desde sus contactos (A-101): no se ofrece el rol Cliente al crear.
  const rolOptions = todosLosRoles
    .filter((r) => r.value !== ROLES.ADMIN || esSuper || usuario?.rol === ROLES.ADMIN)
    .filter((r) => !(esNuevo && r.value === ROLES.CLIENTE));
  // Nombre, correo y rol del usuario de un cliente se cambian en su contacto.
  const deCliente = !!usuario?.cliente && usuario.rol === ROLES.CLIENTE;
  const cambiado = (Object.keys(inicial) as (keyof Campos)[]).some((k) => form[k] !== inicial[k]);

  // Zonas donde checa un supervisor (A-118): al menos una al darlo de alta o al cambiar sus zonas.
  const esSupervisor = form.rol === ROLES.SUPERVISOR;
  const [zonasElegidas, setZonasElegidas] = useState<number[] | null>(null);
  const [errorZonas, setErrorZonas] = useState('');
  const sups = useQuery({
    queryKey: zonasService.keys.supervisores,
    queryFn: zonasService.supervisores,
    enabled: !esNuevo && usuario?.rol === ROLES.SUPERVISOR,
  });
  const deEste = sups.data?.find((s) => s.id === usuario?.id);
  const zonasActuales = (deEste?.zonas ?? []).filter((z) => z.activa).map((z) => z.id);
  const zonaIds = zonasElegidas ?? zonasActuales;
  const zonasCambiadas = esSupervisor && zonasElegidas !== null && (zonasElegidas.length !== zonasActuales.length || zonasElegidas.some((id) => !zonasActuales.includes(id)));
  const pasaASupervisor = esSupervisor && !esNuevo && usuario?.rol !== ROLES.SUPERVISOR;

  const refrescar = () => qc.invalidateQueries({ queryKey: usuariosService.keys.all });

  const guardar = useMutation({
    mutationFn: async (data: UsuarioCreate) => {
      const res: UsuarioConPassword | Usuario = esNuevo ? await usuariosService.crear(data) : cambiado ? await usuariosService.update(usuario.id, data) : usuario;
      const id = esNuevo ? (res as UsuarioConPassword).usuario.id : usuario.id;
      // Las zonas del supervisor se fijan justo después de guardar a la persona.
      let zonasFallo = false;
      if (data.rol === ROLES.SUPERVISOR && (esNuevo || zonasElegidas !== null)) {
        try {
          await zonasService.asignar(id, zonaIds);
        } catch {
          zonasFallo = true;
        }
      }
      return { res, zonasFallo };
    },
    onSuccess: ({ res, zonasFallo }) => {
      void refrescar();
      void qc.invalidateQueries({ queryKey: zonasService.keys.all });
      onClose();
      if (esNuevo) onPasswordTemporal(res as UsuarioConPassword, 'Usuario creado');
      else toast.success('Cambios guardados');
      if (zonasFallo) toast.error('Se guardó a la persona, pero no se pudieron asignar sus zonas. Asígnalas desde Usuarios (editar) o desde Zonas.');
    },
    onError: (e) => {
      const campos = e instanceof ApiError ? e.fieldErrors : {};
      if (Object.keys(campos).length) setFieldErrors(campos);
      else toast.error(mensajeError(e));
    },
  });

  const cambiarSuper = useMutation({
    mutationFn: (activo: boolean) => usuariosService.superAdmin(usuario!.id, activo),
    onSuccess: (u) => {
      void refrescar();
      setConfirmarSuper(false);
      onClose();
      toast.success(u.esSuperAdmin ? `${u.nombre} ahora es super administrador` : `${u.nombre} ya no es super administrador`);
    },
    onError: (e) => {
      setConfirmarSuper(false);
      toast.error(mensajeError(e));
    },
  });

  const accion = useMutation({
    mutationFn: async (a: Accion) => {
      if (a === 'reset') return usuariosService.resetPassword(usuario!.id);
      await (a === 'baja' ? usuariosService.deactivate(usuario!.id) : usuariosService.restore(usuario!.id));
      return null;
    },
    onSuccess: (res, a) => {
      void refrescar();
      setConfirmar(null);
      onClose();
      if (res) onPasswordTemporal(res, 'Contraseña restablecida');
      else toast.success(a === 'baja' ? 'Usuario dado de baja' : 'Usuario reactivado');
    },
    onError: (e) => {
      setConfirmar(null);
      toast.error(mensajeError(e));
    },
  });

  const onChange = (campo: keyof Campos) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [campo]: e.target.value }));
    setFieldErrors((errs) => ({ ...errs, [campo]: undefined }));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = usuarioCreateSchema.safeParse(form);
    if (!parsed.success) return setFieldErrors(erroresDeCampos(parsed.error));
    // Un supervisor nuevo, o al que se le cambian las zonas, debe quedar con al menos una.
    if (esSupervisor && (esNuevo || pasaASupervisor || zonasElegidas !== null) && zonaIds.length === 0) {
      return setErrorZonas('Elige al menos una zona');
    }
    guardar.mutate(parsed.data);
  };

  const estado = usuario && estadoUsuario(usuario);
  const formId = 'usuario-form';

  return (
    <>
      <Modal
        open
        onClose={onClose}
        dismissible={!cambiado && !zonasCambiadas}
        title={esNuevo ? 'Nuevo usuario' : usuario.nombre}
        description={
          esNuevo
            ? 'Se generará una contraseña temporal para su primer acceso.'
            : esYo
              ? 'Tu cuenta'
              : usuario.email
        }
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              {puedeEditar ? 'Cancelar' : 'Cerrar'}
            </Button>
            {puedeEditar && (
              <Button
                type="submit"
                form={formId}
                loading={guardar.isPending}
                disabled={!esNuevo && !cambiado && !zonasCambiadas}
              >
                {esNuevo ? 'Crear usuario' : 'Guardar cambios'}
              </Button>
            )}
          </>
        }
      >
        <form id={formId} onSubmit={onSubmit} noValidate className="space-y-4">
          {deCliente && usuario?.cliente && (
            <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900 ring-1 ring-brand-200 ring-inset">
              Este usuario se administra desde el cliente{' '}
              <Link to={`/clientes/${usuario.cliente.id}`} className="font-semibold underline" onClick={onClose}>
                {usuario.cliente.nombre}
              </Link>
              : su nombre, su correo y su acceso se cambian en su contacto. Aquí puedes restablecer su contraseña.
            </p>
          )}
          <FormField label="Nombre completo" required error={fieldErrors.nombre}>
            <Input
              value={form.nombre}
              onChange={onChange('nombre')}
              autoComplete="off"
              disabled={!puedeEditar || deCliente}
              autoFocus={esNuevo}
            />
          </FormField>
          <FormField label="Correo" required error={fieldErrors.email}>
            <Input
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoComplete="off"
              value={form.email}
              onChange={onChange('email')}
              disabled={!puedeEditar || deCliente}
            />
          </FormField>
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              label="Teléfono de contacto"
              required={form.rol === ROLES.GUARDIA || form.rol === ROLES.SUPERVISOR}
              error={fieldErrors.telefono}
              hint="Puede ser el de la empresa."
            >
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="off"
                value={form.telefono}
                onChange={onChange('telefono')}
                disabled={!puedeEditar}
              />
            </FormField>
            <FormField
              label="Rol"
              required
              error={fieldErrors.rol}
              hint={esYo && puedeEditar ? 'No puedes cambiar tu propio rol.' : undefined}
            >
              <Select
                options={rolOptions}
                placeholder="Selecciona…"
                value={form.rol}
                onChange={onChange('rol')}
                disabled={!puedeEditar || esYo || deCliente}
              />
            </FormField>
          </div>
          <FormField
            label="Teléfono personal (opcional)"
            error={fieldErrors.telefonoPersonal}
            hint="Si lo tiene, es el que se marca primero en una emergencia."
          >
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={form.telefonoPersonal}
              onChange={onChange('telefonoPersonal')}
              disabled={!puedeEditar}
            />
          </FormField>
          {esSupervisor && !deCliente && (
            <ZonasDelSupervisor
              value={zonaIds}
              onChange={(ids) => {
                setZonasElegidas(ids);
                setErrorZonas('');
              }}
              error={errorZonas}
              disabled={!puedeEditar}
              deBaja={(deEste?.zonas ?? []).filter((z) => !z.activa)}
            />
          )}
        </form>

        {usuario && (
          <section className="mt-6 border-t border-slate-100 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">Cuenta</h3>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Estado</dt>
                <dd className="mt-0.5">{estado && <Badge tone={estado.tone}>{estado.label}</Badge>}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Último acceso</dt>
                <dd className="text-slate-800">{formatFechaHora(usuario.ultimoAcceso)}</dd>
              </div>
              {esSuper && !usuario.esSuperAdmin && (
                <div>
                  <dt className="text-xs text-slate-500">Administrador</dt>
                  <dd className="text-slate-800">{usuario.propietario?.nombre ?? 'Sin asignar'}</dd>
                </div>
              )}
              {deBaja && (
                <div>
                  <dt className="text-xs text-slate-500">Dado de baja</dt>
                  <dd className="text-slate-800">{formatFechaHora(usuario.deletedAt)}</dd>
                </div>
              )}
            </dl>

            {puedeReset && estado?.label === 'Bloqueado' && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200 ring-inset">
                Esta cuenta está bloqueada por intentos fallidos. {usuario.rol === ROLES.GUARDIA ? 'No se desbloquea sola: ' : ''}al
                restablecer su contraseña se desbloquea y le das una temporal.
              </p>
            )}
            {(puedeReset || puedeSuper || puedeBaja || puedeEliminar) && (
              <div className="mt-4 space-y-3">
                {(puedeReset || puedeSuper || (puedeBaja && deBaja)) && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {puedeReset && (
                      <Button
                        variant="secondary"
                        className="w-full justify-start"
                        icon={<KeyRound className="size-4" />}
                        onClick={() => setConfirmar('reset')}
                      >
                        Restablecer contraseña
                      </Button>
                    )}
                    {puedeSuper && (
                      <Button
                        variant="secondary"
                        className="w-full justify-start"
                        icon={<ShieldCheck className="size-4" />}
                        onClick={() => setConfirmarSuper(true)}
                      >
                        {usuario?.esSuperAdmin ? 'Quitar super administrador' : 'Hacer super administrador'}
                      </Button>
                    )}
                    {puedeBaja && deBaja && (
                      <Button
                        variant="secondary"
                        className="w-full justify-start"
                        icon={<UserCheck className="size-4" />}
                        onClick={() => setConfirmar('reactivar')}
                      >
                        Reactivar
                      </Button>
                    )}
                  </div>
                )}
                {((puedeBaja && !deBaja) || puedeEliminar) && (
                  <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
                    {puedeBaja && !deBaja && (
                      <Button
                        variant="ghost"
                        className="w-full justify-start text-red-700 hover:bg-red-50"
                        icon={<UserX className="size-4" />}
                        onClick={() => (usuario?.rol === ROLES.ADMIN && esSuper ? setPasandoCartera(true) : setConfirmar('baja'))}
                      >
                        Dar de baja
                      </Button>
                    )}
                    {puedeEliminar && (
                      <Button
                        variant="ghost"
                        className="w-full justify-start text-red-700 hover:bg-red-50"
                        icon={<Trash2 className="size-4" />}
                        onClick={() => setEliminando(true)}
                      >
                        Eliminar definitivamente
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </Modal>

      {usuario && eliminando && (
        <EliminarUsuarioDialog
          usuario={usuario}
          onCancel={() => setEliminando(false)}
          onEliminado={() => {
            void refrescar();
            onClose();
          }}
        />
      )}

      {usuario && (
        <ConfirmDialog
          open={confirmarSuper}
          loading={cambiarSuper.isPending}
          onCancel={() => setConfirmarSuper(false)}
          onConfirm={() => cambiarSuper.mutate(!usuario.esSuperAdmin)}
          title={usuario.esSuperAdmin ? '¿Quitar el super administrador?' : '¿Hacer super administrador?'}
          description={
            usuario.esSuperAdmin
              ? `${usuario.nombre} deja de poder administrar roles y permisos, administradores y correo. Siempre debe quedar al menos un super administrador.`
              : `${usuario.nombre} podrá administrar toda la plataforma: roles y permisos, administradores, correo y todos los datos. Úsalo solo con quien deba tener el control.`
          }
          confirmLabel={usuario.esSuperAdmin ? 'Quitar' : 'Hacer super administrador'}
        />
      )}

      {usuario && pasandoCartera && (
        <TransferirCarteraModal
          origenId={usuario.id}
          origenNombre={usuario.nombre}
          modoBaja
          onClose={() => setPasandoCartera(false)}
          onListo={() => {
            setPasandoCartera(false);
            setConfirmar('baja');
          }}
        />
      )}

      {usuario && (
        <ConfirmDialog
          open={confirmar !== null}
          loading={accion.isPending}
          onCancel={() => setConfirmar(null)}
          onConfirm={() => confirmar && accion.mutate(confirmar)}
          {...textosConfirmacion(confirmar, usuario.nombre)}
        />
      )}
    </>
  );
}

function textosConfirmacion(accion: Accion | null, nombre: string) {
  switch (accion) {
    case 'baja':
      return {
        title: 'Dar de baja',
        confirmLabel: 'Dar de baja',
        variant: 'danger' as const,
        description: `${nombre} ya no podrá entrar y se cerrarán sus sesiones abiertas. Podrás reactivarlo después.`,
      };
    case 'reactivar':
      return {
        title: 'Reactivar usuario',
        confirmLabel: 'Reactivar',
        description: `${nombre} podrá volver a entrar con su contraseña actual.`,
      };
    default:
      return {
        title: 'Restablecer contraseña',
        confirmLabel: 'Generar contraseña',
        description: `Se generará una contraseña temporal para ${nombre}, se cerrarán sus sesiones y deberá cambiarla al entrar. También desbloquea la cuenta si estaba bloqueada.`,
      };
  }
}
