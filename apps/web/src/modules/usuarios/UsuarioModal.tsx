import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { KeyRound, ShieldCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import {
  MOTIVOS_CAMBIO_SITIO,
  MOTIVO_CAMBIO_SITIO_LABEL,
  PERMISOS,
  ROL_DESCRIPCIONES,
  ROLES,
  ROLES_CON_TURNO_DE_ZONA,
  correoDeEmpresaDeNombre,
  esCorreoDeEmpresa,
  llevaCorreoDeEmpresa,
  usuarioCreateSchema,
  usuarioCreateSinDominioSchema,
  type Rol,
  type Usuario,
  type UsuarioConPassword,
  type UsuarioCreate,
  type UsuarioUpdate,
} from '@platinum/shared';
import { ApiError } from '../../core/api';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { erroresDeCampos } from '../../core/forms/fieldErrors';
import { formatFechaHora } from '../../core/format/fechas';
import { Badge, Button, ConfirmDialog, FormField, Input, Modal, Select, TelefonoInput, cn, toast } from '../../components/ui';
import { CorreoEmpresaInput } from './CorreoEmpresaInput';
import { EliminarUsuarioDialog } from './EliminarUsuarioDialog';
import { estadoUsuario } from './estadoUsuario';
import { PerfilEncabezado } from './PerfilEncabezado';
import { PestanaBitacora } from './PestanaBitacora';
import { PestanaCelulares } from './PestanaCelulares';
import { PestanaRostro } from './PestanaRostro';
import { ROLES_CON_ROSTRO } from './rolesConRostro';
import { sitiosService } from '../clientes/clientes.service';
import { ZonasDelSupervisor } from '../zonas/ZonasDelSupervisor';
import { zonasService } from '../zonas/zonas.service';
import { turnosService } from '../catalogos/turnos.service';
import { usuariosService } from './usuarios.service';

interface Campos {
  nombre: string;
  email: string;
  telefono: string;
  telefonoPersonal: string;
  rol: Rol | '';
  /** Guardia fijo o comodín (A-127). */
  tipoGuardia: 'fijo' | 'comodin';
  /** Sitio del guardia fijo (id) y supervisor del comodín (id), como texto de los selectores. */
  sitioId: string;
  supervisorId: string;
  /** Turno del catálogo de quien checa en zonas (A-144): id como texto; vacío = horario base. */
  turnoId: string;
  /** Por qué se le cambia de sitio si ya tenía turno. */
  motivoSitio: string;
  motivoSitioTexto: string;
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
  pestanaInicial = 'datos',
}: {
  usuario: Usuario | null;
  /** Pestaña con la que abre (la pantalla Rostros abre en «Rostro»). */
  pestanaInicial?: 'datos' | 'rostro' | 'celulares' | 'bitacora';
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
    tipoGuardia: usuario?.esComodin ? 'comodin' : 'fijo',
    sitioId: usuario?.sitio ? String(usuario.sitio.id) : '',
    supervisorId: usuario?.supervisor ? String(usuario.supervisor.id) : '',
    turnoId: usuario?.turnoId ? String(usuario.turnoId) : '',
    motivoSitio: '',
    motivoSitioTexto: '',
  };
  const [form, setForm] = useState<Campos>(inicial);
  /** Correo de la empresa (A-128): se llena solo con el nombre hasta que alguien edita su parte. */
  const [correoManual, setCorreoManual] = useState(false);
  /** Quien ya existía con otro correo y lo pasa al de la empresa con el botón. */
  const [pasaACorreoEmpresa, setPasaACorreoEmpresa] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [confirmar, setConfirmar] = useState<Accion | null>(null);
  /** Pestaña del perfil (A-165). */
  const [pestana, setPestana] = useState<'datos' | 'rostro' | 'celulares' | 'bitacora'>(pestanaInicial);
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
  // Al cambiarle el rol se borran sus permisos personalizados (A-156): se avisa antes de guardar.
  const personalizados = usuario?.permisosPersonalizados ?? 0;
  const perderaAjustes = !esNuevo && !!usuario && !!form.rol && form.rol !== usuario.rol && personalizados > 0;

  // Turno de quien checa en zonas (A-144): se elige del mismo catálogo que usan los guardias.
  const llevaTurno = !deCliente && ROLES_CON_TURNO_DE_ZONA.includes(form.rol as Rol);
  const turnos = useQuery({ queryKey: turnosService.keys.all, queryFn: turnosService.list, enabled: llevaTurno });
  const opcionesTurno = (turnos.data ?? [])
    .filter((x) => x.activo || String(x.id) === form.turnoId)
    .map((x) => ({ value: x.id, label: `${x.nombre} · ${x.horaEntrada} a ${x.horaSalida}${x.activo ? '' : ' (apagado)'}` }));

  // Guardia (A-127): fijo con su sitio o comodín con su supervisor.
  const esGuardia = form.rol === ROLES.GUARDIA && !deCliente;
  const esComodin = esGuardia && form.tipoGuardia === 'comodin';
  const opcionesSitio = useQuery({
    queryKey: ['sitios', 'opciones'],
    queryFn: () => usuariosService.sitiosOpciones(),
    enabled: esGuardia && !esComodin && puedeEditar,
  });
  const opcionesSupervisor = useQuery({
    queryKey: sitiosService.keys.supervisores,
    queryFn: sitiosService.supervisores,
    enabled: esComodin && puedeEditar,
  });
  /** Un guardia que ya tiene turno en su sitio: cambiarlo cierra ese turno y pide el motivo. */
  const teniaTurno = !esNuevo && usuario?.rol === ROLES.GUARDIA && !!usuario.sitio && usuario.pendienteDeTurno === false;
  const cambiaDeSitio = esGuardia && !!usuario?.sitio && (esComodin || form.sitioId !== String(usuario.sitio.id));
  const pideMotivo = teniaTurno && cambiaDeSitio;

  // Correo de la empresa (A-128): el personal lo lleva con el dominio fijo; quien ya existía con otro correo lo conserva en un
  // campo normal y, si lo cambia, debe pasar al dominio de la empresa.
  const correoDeEmpresa = !deCliente && (esNuevo || pasaACorreoEmpresa || (llevaCorreoDeEmpresa(form.rol) && (!usuario?.email || esCorreoDeEmpresa(usuario.email))));
  /** Persona del personal con un correo anterior: puede pasarlo al de la empresa. */
  const puedePasarACorreoEmpresa = !correoDeEmpresa && !deCliente && !!usuario && llevaCorreoDeEmpresa(form.rol) && puedeEditar;
  const cambiaCorreo = !esNuevo && form.email !== usuario?.email;
  const alEscribirNombre = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nombre = e.target.value;
    const sigueAlNombre = (esNuevo || pasaACorreoEmpresa) && !correoManual;
    setForm((f) => ({ ...f, nombre, ...(sigueAlNombre && { email: correoDeEmpresaDeNombre(nombre) }) }));
    setFieldErrors((errs) => ({ ...errs, nombre: undefined, ...(sigueAlNombre && { email: undefined }) }));
  };

  const refrescar = () => qc.invalidateQueries({ queryKey: usuariosService.keys.all });

  const guardar = useMutation({
    mutationFn: async (data: UsuarioCreate & Partial<UsuarioUpdate>) => {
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
    const guardia = form.rol === ROLES.GUARDIA && !deCliente;
    const comodin = guardia && form.tipoGuardia === 'comodin';
    const ubicacion = guardia
      ? { esComodin: comodin, sitioId: comodin || !form.sitioId ? null : Number(form.sitioId), supervisorId: comodin && form.supervisorId ? Number(form.supervisorId) : null }
      : {};
    const { tipoGuardia: _t, sitioId: _s, supervisorId: _v, turnoId: turnoTexto, motivoSitio, motivoSitioTexto, ...basicos } = form;
    // Un guardia que ya existía sin sitio se puede editar sin obligarlo a tenerlo todavía.
    const legadoSinSitio = !esNuevo && guardia && !comodin && !usuario?.sitio && !form.sitioId;
    if (!form.email.trim()) return setFieldErrors((errs) => ({ ...errs, email: 'Escribe el correo (o usa el de la empresa)' }));
    // A quien ya existía con otro correo y no se le toca, no se le exige el dominio de la empresa.
    const esquema = esNuevo || cambiaCorreo ? usuarioCreateSchema : usuarioCreateSinDominioSchema;
    const parsed = esquema.safeParse({ ...basicos, ...ubicacion, turnoId: llevaTurno && turnoTexto ? Number(turnoTexto) : null, ...(legadoSinSitio && { sitioId: 1 }) });
    if (!parsed.success) return setFieldErrors(erroresDeCampos(parsed.error));
    if (pideMotivo) {
      if (!motivoSitio) return setFieldErrors((errs) => ({ ...errs, motivoSitio: 'Indica el motivo del cambio de sitio' }));
      if (motivoSitio === 'otro' && motivoSitioTexto.trim().length < 3) return setFieldErrors((errs) => ({ ...errs, motivoSitioTexto: 'Escribe el motivo' }));
    }
    // Un supervisor nuevo, o al que se le cambian las zonas, debe quedar con al menos una.
    if (esSupervisor && (esNuevo || pasaASupervisor || zonasElegidas !== null) && zonaIds.length === 0) {
      return setErrorZonas('Elige al menos una zona');
    }
    // Al editar solo se manda el sitio o el supervisor si cambiaron.
    const cambios = { ...parsed.data } as UsuarioCreate & Partial<UsuarioUpdate>;
    if (!esNuevo && guardia) {
      const igualSitio = (usuario?.sitio?.id ?? null) === (cambios.sitioId ?? null) || legadoSinSitio;
      const igualSup = (usuario?.supervisor?.id ?? null) === (cambios.supervisorId ?? null);
      const igualTipo = !!usuario?.esComodin === !!cambios.esComodin;
      if (igualSitio && igualSup && igualTipo) {
        delete cambios.sitioId;
        delete cambios.supervisorId;
        delete cambios.esComodin;
      }
      if (pideMotivo) Object.assign(cambios, { motivoSitio, ...(motivoSitio === 'otro' && { motivoSitioTexto: motivoSitioTexto.trim() }) });
    }
    if (legadoSinSitio) delete cambios.sitioId;
    guardar.mutate(cambios);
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
              {puedeEditar && pestana === 'datos' ? 'Cancelar' : 'Cerrar'}
            </Button>
            {puedeEditar && pestana === 'datos' && (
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
        {!esNuevo && usuario && (
          <>
            <PerfilEncabezado usuario={usuario} />
            <div className="-mx-1 mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 px-1" role="tablist" aria-label="Perfil">
              {(
                [
                  ['datos', 'Datos', true],
                  ['rostro', 'Rostro', ROLES_CON_ROSTRO.includes(usuario.rol) && hasPermission(yo, PERMISOS.ASISTENCIA_ROSTROS)],
                  ['celulares', 'Celulares', hasPermission(yo, PERMISOS.USUARIOS_DISPOSITIVOS)],
                  ['bitacora', 'Bitácora', true],
                ] as const
              )
                .filter(([, , ver]) => ver)
                .map(([clave, texto]) => (
                  <button
                    key={clave}
                    type="button"
                    role="tab"
                    aria-selected={pestana === clave}
                    onClick={() => setPestana(clave)}
                    className={cn(
                      '-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                      pestana === clave ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900',
                    )}
                  >
                    {texto}
                  </button>
                ))}
            </div>
          </>
        )}
        {pestana === 'rostro' && usuario && <PestanaRostro usuario={usuario} />}
        {pestana === 'celulares' && usuario && <PestanaCelulares usuario={usuario} />}
        {pestana === 'bitacora' && usuario && <PestanaBitacora usuario={usuario} />}
        <div className={pestana === 'datos' ? undefined : 'hidden'}>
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
              onChange={alEscribirNombre}
              autoComplete="off"
              disabled={!puedeEditar || deCliente}
              autoFocus={esNuevo}
            />
          </FormField>
          <FormField
            label="Correo"
            required
            error={fieldErrors.email}
            hint={
              correoDeEmpresa
                ? cambiaCorreo
                  ? 'Al guardar, esta persona entrará con el correo nuevo.'
                  : 'Se llena solo con el nombre; puedes editar la parte de antes de la arroba.'
                : cambiaCorreo
                  ? 'Si lo cambias, debe ser de la empresa y la persona entrará con el correo nuevo.'
                  : usuario && !deCliente
                    ? 'Es su correo anterior. Si lo cambias, debe ser de la empresa.'
                    : undefined
            }
          >
            {correoDeEmpresa ? (
              <CorreoEmpresaInput
                value={form.email}
                onChange={(email) => {
                  setCorreoManual(true);
                  setForm((f) => ({ ...f, email }));
                  setFieldErrors((errs) => ({ ...errs, email: undefined }));
                }}
                disabled={!puedeEditar}
              />
            ) : (
              <Input
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoComplete="off"
                value={form.email}
                onChange={onChange('email')}
                disabled={!puedeEditar || deCliente}
              />
            )}
          </FormField>
          {puedePasarACorreoEmpresa && (
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => {
                setPasaACorreoEmpresa(true);
                setCorreoManual(false);
                setForm((f) => ({ ...f, email: correoDeEmpresaDeNombre(f.nombre) }));
                setFieldErrors((errs) => ({ ...errs, email: undefined }));
              }}
            >
              Usar el correo de la empresa
            </Button>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              label="Teléfono de contacto"
              required={form.rol === ROLES.GUARDIA || form.rol === ROLES.SUPERVISOR}
              error={fieldErrors.telefono}
              hint="Puede ser el de la empresa."
            >
              <TelefonoInput
                value={form.telefono}
                onChange={onChange('telefono')}
                disabled={!puedeEditar}
              />
            </FormField>
            <FormField
              label="Rol"
              required
              error={fieldErrors.rol}
              hint={
                esYo && puedeEditar
                  ? 'No puedes cambiar tu propio rol.'
                  : perderaAjustes
                    ? `Al cambiarle el rol se borrarán sus ${personalizados} permiso${personalizados === 1 ? '' : 's'} personalizado${personalizados === 1 ? '' : 's'} (los de Roles y permisos, Por persona). Quedará con los del nuevo rol.`
                    : undefined
              }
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
            <TelefonoInput
              value={form.telefonoPersonal}
              onChange={onChange('telefonoPersonal')}
              disabled={!puedeEditar}
            />
          </FormField>
          {esGuardia && (
            <section className="space-y-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200 ring-inset" aria-label="Sitio del guardia">
              <div role="radiogroup" aria-label="Tipo de guardia" className="flex flex-wrap gap-x-6 gap-y-1">
                {(['fijo', 'comodin'] as const).map((tipo) => (
                  <label key={tipo} className="flex cursor-pointer items-center gap-2 py-1 text-sm text-slate-800">
                    <input
                      type="radio"
                      name="tipoGuardia"
                      className="size-4 accent-brand-700"
                      checked={form.tipoGuardia === tipo}
                      disabled={!puedeEditar}
                      onChange={() => {
                        setForm((f) => ({ ...f, tipoGuardia: tipo }));
                        setFieldErrors((errs) => ({ ...errs, sitioId: undefined, supervisorId: undefined }));
                      }}
                    />
                    {tipo === 'fijo' ? 'Guardia fijo' : 'Guardia comodín'}
                  </label>
                ))}
              </div>
              {esComodin ? (
                <FormField label="Supervisor" required error={fieldErrors.supervisorId} hint="El comodín no tiene sitio fijo: se mueve entre los sitios de su supervisor.">
                  <Select
                    options={(opcionesSupervisor.data ?? []).map((s) => ({ value: s.id, label: s.nombre }))}
                    placeholder={opcionesSupervisor.isLoading ? 'Cargando…' : 'Elige al supervisor…'}
                    value={form.supervisorId}
                    onChange={onChange('supervisorId')}
                    disabled={!puedeEditar}
                  />
                </FormField>
              ) : (
                <FormField
                  label="Sitio"
                  required={esNuevo || !!usuario?.sitio}
                  error={fieldErrors.sitioId}
                  hint="El sitio al que pertenece. Su supervisor le pone el turno después, desde el sitio."
                >
                  <Select
                    options={(opcionesSitio.data ?? []).map((s) => ({ value: s.id, label: `${s.cliente} · ${s.nombre}` }))}
                    placeholder={opcionesSitio.isLoading ? 'Cargando…' : 'Elige el sitio…'}
                    value={form.sitioId}
                    onChange={onChange('sitioId')}
                    disabled={!puedeEditar}
                  />
                </FormField>
              )}
              {pideMotivo && usuario?.sitio && (
                <div className="space-y-3 rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200 ring-inset">
                  <p className="text-sm text-amber-900">
                    Tiene turno vigente en <strong>{usuario.sitio.nombre}</strong>: se cerrará hoy y quedará pendiente de turno en el sitio nuevo.
                  </p>
                  <FormField label="Motivo del cambio" required error={fieldErrors.motivoSitio}>
                    <Select
                      options={MOTIVOS_CAMBIO_SITIO.map((m) => ({ value: m, label: MOTIVO_CAMBIO_SITIO_LABEL[m] }))}
                      placeholder="Elige el motivo…"
                      value={form.motivoSitio}
                      onChange={onChange('motivoSitio')}
                    />
                  </FormField>
                  {form.motivoSitio === 'otro' && (
                    <FormField label="¿Cuál?" required error={fieldErrors.motivoSitioTexto}>
                      <Input value={form.motivoSitioTexto} maxLength={150} onChange={onChange('motivoSitioTexto')} />
                    </FormField>
                  )}
                </div>
              )}
            </section>
          )}
          {llevaTurno && (
            <FormField
              label="Turno de checadas (opcional)"
              error={fieldErrors.turnoId}
              hint="Sin turno se usa el horario base de Checadas de zonas. Los turnos se arman en el catálogo de Turnos."
            >
              <Select
                options={opcionesTurno}
                placeholder={turnos.isLoading ? 'Cargando…' : 'Horario base (sin turno)'}
                value={form.turnoId}
                onChange={onChange('turnoId')}
                disabled={!puedeEditar}
              />
            </FormField>
          )}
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
                        onClick={() => setConfirmar('baja')}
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
        </div>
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
