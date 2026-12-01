import {
  DOMINIO_CORREO_EMPRESA,
  MAX_ACCESOS_CLIENTE,
  MENSAJE_CORREO_DE_EMPRESA,
  MENSAJE_TELEFONO_OBLIGATORIO,
  ROLES,
  ROLES_CON_TELEFONO,
  ROLES_CON_TURNO_DE_ZONA,
  esCorreoDeEmpresa,
  llevaCorreoDeEmpresa,
  textoMotivoCambioSitio,
  type Paginated,
  type Rol,
  type Usuario,
  type UsuarioConPassword,
  type UsuarioCreate,
  type UsuarioFiltro,
  type UsuarioUpdate,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseService,
  HttpError,
  calcularCambios,
  carteraDe,
  esSuperAdmin,
  propietarioParaCrear,
  generateTemporaryPassword,
  hashPassword,
  type AccionCtx,
  type AuthUser,
} from '../../core';
import type { AsignacionDelGuardia, GuardiaSitioPuerto, SitioParaGuardia, SupervisorParaComodin } from './guardia-sitio';
import { sinSitios } from './guardia-sitio';
import type { UsuariosRepository } from './usuarios.repository';


const invalido = (path: string, message: string) => HttpError.badRequest('Datos inválidos', [{ path, message }]);

/** Dónde queda un guardia: en un sitio (fijo) o con un supervisor (comodín). */
interface Ubicacion {
  sitioId: number | null;
  esComodin: boolean;
  supervisorId: number | null;
}

const ultimoAdmin = () => HttpError.conflict('Debe quedar al menos un administrador activo en el sistema');

export class UsuariosService extends BaseService {
  constructor(
    private readonly repo: UsuariosRepository,
    private readonly audit: AuditLogger,
    private readonly sitios: GuardiaSitioPuerto = sinSitios,
  ) {
    super();
  }

  /**
   * Error de correo repetido. En el correo de la empresa (A-128) propone el siguiente libre con número
   * (`juan.perez2@…`), para no quedarse sin saber qué poner.
   */
  private async correoDuplicado(email: string, rol: Rol) {
    let mensaje = 'Ya existe un usuario con este correo';
    if (llevaCorreoDeEmpresa(rol) && esCorreoDeEmpresa(email)) {
      const base = email.split('@')[0].replace(/\d+$/, '');
      for (let i = 2; i <= 30; i++) {
        const candidato = `${base}${i}@${DOMINIO_CORREO_EMPRESA}`;
        if (!(await this.repo.findByEmail(candidato))) {
          mensaje = `${mensaje}. Prueba con ${candidato}`;
          break;
        }
      }
    }
    return HttpError.conflict(mensaje, [{ path: 'email', message: mensaje }]);
  }

  // ---------- Guardia con sitio y comodín (A-127) ----------

  /** El sitio existe, no está dado de baja y está dentro de lo que ve quien lo pone. */
  private async sitioValido(sitioId: number, actor: AuthUser): Promise<SitioParaGuardia> {
    const s = await this.sitios.sitio(sitioId);
    const cartera = carteraDe(actor);
    const visible = !!s && (cartera === undefined || s.propietarioId === cartera || (actor.rol === ROLES.SUPERVISOR && s.supervisorId === actor.id));
    if (!s || !visible) throw invalido('sitioId', 'Elige un sitio válido');
    if (s.deletedAt || s.clienteDeBaja) throw invalido('sitioId', 'El sitio o su cliente está dado de baja');
    return s;
  }

  /** Supervisor activo dentro de la cartera de quien lo pone. */
  private async supervisorValido(supervisorId: number, actor: AuthUser): Promise<SupervisorParaComodin> {
    const s = await this.sitios.supervisor(supervisorId);
    const cartera = carteraDe(actor);
    if (!s || (cartera !== undefined && s.propietarioId !== cartera)) throw invalido('supervisorId', 'Elige un supervisor activo');
    return s;
  }

  /** Avisa sin romper nunca la operación y sin avisarle a quien hizo el cambio. */
  private async avisarA(ids: (number | null | undefined)[], ctx: AccionCtx, aviso: Parameters<GuardiaSitioPuerto['avisar']>[1]) {
    const destinatarios = ids.filter((i): i is number => typeof i === 'number' && i !== ctx.actorId);
    if (destinatarios.length) await this.sitios.avisar(destinatarios, aviso);
  }

  /** Un admin ve a sus usuarios y a sí mismo; el super admin ve todos (y puede filtrar por dueño o sin asignar). */
  list({ page, limit, ...filtro }: UsuarioFiltro, actor: AuthUser): Promise<Paginated<Usuario>> {
    const cartera = carteraDe(actor);
    return this.repo.findPaged(
      cartera === undefined
        ? filtro
        : {
            ...filtro,
            propietarioId: undefined,
            sinAsignar: undefined,
            cartera: { adminId: cartera, tambien: [actor.id] },
          },
      { page, limit },
    );
  }

  /** Con `actor`, lo que está fuera de su cartera se responde como si no existiera. */
  async getById(id: number, actor?: AuthUser): Promise<Usuario> {
    const usuario = await this.repo.findById(id);
    if (!usuario) throw HttpError.notFound('Usuario no encontrado');
    if (actor) {
      const cartera = carteraDe(actor);
      if (
        cartera !== undefined &&
        usuario.id !== cartera &&
        usuario.id !== actor.id &&
        usuario.propietario?.id !== cartera
      ) {
        throw HttpError.notFound('Usuario no encontrado');
      }
    }
    return usuario;
  }

  /** El super admin solo puede tocarse a sí mismo (y nadie más puede dar de baja ni reiniciar su cuenta). */
  private protegerSuperAdmin(objetivo: Usuario, actor: AuthUser) {
    if (objetivo.esSuperAdmin && objetivo.id !== actor.id) {
      throw HttpError.forbidden('Nadie más puede modificar la cuenta del super admin');
    }
  }

  /** Solo el super admin maneja cuentas de administrador. */
  private exigirSuperAdminParaAdmin(rol: Usuario['rol'] | undefined, actor: AuthUser) {
    if (rol === ROLES.ADMIN && !esSuperAdmin(actor)) {
      throw HttpError.forbidden('Solo el super admin puede crear o cambiar administradores');
    }
  }

  /** Los usuarios de un cliente nacen y se cambian desde sus contactos (A-101): aquí solo se ven y se restablece su contraseña. */
  private seAdministraDesdeElCliente(u: Usuario) {
    return HttpError.conflict(
      `Este usuario se administra desde el contacto del cliente ${u.cliente?.nombre ?? ''}: cambia sus datos o su acceso allá.`.replace('  ', ' '),
    );
  }

  /** Alta con contraseña temporal que el usuario cambia al entrar (D-012). */
  async crear(data: UsuarioCreate, ctx: AccionCtx, actor: AuthUser): Promise<UsuarioConPassword> {
    if (data.rol === ROLES.CLIENTE) {
      throw HttpError.badRequest('Los usuarios de un cliente se crean desde sus contactos: abre el cliente y agrega un contacto con acceso a la intranet.', [
        { path: 'rol', message: 'Se crea desde los contactos del cliente' },
      ]);
    }
    this.exigirSuperAdminParaAdmin(data.rol, actor);
    if (await this.repo.findByEmail(data.email)) throw await this.correoDuplicado(data.email, data.rol);

    // Guardia: fijo con su sitio (obligatorio) o comodín con su supervisor (A-127).
    const { sitioId, esComodin, supervisorId, turnoId, ...resto } = data;
    if (turnoId) {
      if (!(await this.repo.turnoActivo(turnoId))) throw invalido('turnoId', 'Elige un turno activo del catálogo');
    }
    // Quien lo crea es su dueño (A-65): lo ve y lo administra. Si lo crea el super admin, lo es el dueño del sitio.
    let propietarioId = propietarioParaCrear(actor);
    let ubicacion: Ubicacion = { sitioId: null, esComodin: false, supervisorId: null };
    let sitio: SitioParaGuardia | null = null;
    if (data.rol === ROLES.GUARDIA) {
      if (esComodin) {
        const sup = await this.supervisorValido(supervisorId!, actor);
        ubicacion = { sitioId: null, esComodin: true, supervisorId: sup.id };
        if (esSuperAdmin(actor) && sup.propietarioId) propietarioId = sup.propietarioId;
      } else {
        sitio = await this.sitioValido(sitioId!, actor);
        ubicacion = { sitioId: sitio.id, esComodin: false, supervisorId: null };
        if (esSuperAdmin(actor) && sitio.propietarioId) propietarioId = sitio.propietarioId;
      }
    }

    const passwordTemporal = generateTemporaryPassword();
    const usuario = await this.repo.create({
      ...resto,
      ...ubicacion,
      ...(turnoId ? { turnoId } : {}),
      propietarioId,
      passwordHash: await hashPassword(passwordTemporal),
      debeCambiarPassword: true,
    });
    await this.auditar(ctx, 'usuarios.crear', usuario.id, {
      email: usuario.email,
      rol: usuario.rol,
      ...(sitio && { sitio: sitio.nombre }),
      ...(ubicacion.esComodin && { comodin: true, supervisorId: ubicacion.supervisorId }),
    });
    if (sitio) {
      await this.avisarA([usuario.id], ctx, { tipo: 'asignacion', titulo: 'Te asignaron a un sitio', mensaje: `Perteneces a ${sitio.nombre}. Tu supervisor te pondrá tu turno.`, ruta: '/marcar' });
      await this.avisarA([sitio.supervisorId], ctx, { tipo: 'asignacion', titulo: 'Guardia pendiente de turno', mensaje: `${usuario.nombre} quedó en ${sitio.nombre} y espera su turno.`, ruta: '/clientes' });
    } else if (ubicacion.esComodin) {
      await this.avisarA([usuario.id], ctx, { tipo: 'asignacion', titulo: 'Eres guardia comodín', mensaje: 'Tu supervisor te asignará a los sitios donde se necesite.', ruta: '/marcar' });
      await this.avisarA([ubicacion.supervisorId], ctx, { tipo: 'asignacion', titulo: 'Tienes un guardia comodín', mensaje: `${usuario.nombre} quedó como guardia comodín a tu cargo.`, ruta: '/usuarios' });
    }
    return { usuario, passwordTemporal };
  }

  async actualizar(id: number, data: UsuarioUpdate, ctx: AccionCtx, actor: AuthUser): Promise<Usuario> {
    const actual = await this.getById(id, actor);
    this.protegerSuperAdmin(actual, actor);
    this.exigirSuperAdminParaAdmin(actual.rol, actor);
    if (data.rol && data.rol !== actual.rol) this.exigirSuperAdminParaAdmin(data.rol, actor);
    // Nombre, correo y rol del usuario de un cliente se cambian en su contacto (ahí se sincronizan).
    if (
      actual.rol === ROLES.CLIENTE &&
      actual.cliente &&
      ((data.nombre !== undefined && data.nombre !== actual.nombre) ||
        (data.email !== undefined && data.email !== actual.email) ||
        (data.rol !== undefined && data.rol !== actual.rol))
    ) {
      throw this.seAdministraDesdeElCliente(actual);
    }

    if (data.email && data.email !== actual.email) {
      // El personal de la empresa lleva correo de su dominio (A-128); a quien ya existía con otro correo solo se le exige
      // si se lo cambian.
      const rolDelCorreo = data.rol ?? actual.rol;
      if (llevaCorreoDeEmpresa(rolDelCorreo) && !esCorreoDeEmpresa(data.email)) throw invalido('email', MENSAJE_CORREO_DE_EMPRESA);
      const otro = await this.repo.findByEmail(data.email);
      if (otro && otro.id !== id) throw await this.correoDuplicado(data.email, rolDelCorreo);
    }
    if (data.rol && data.rol !== actual.rol) {
      if (id === ctx.actorId) throw HttpError.badRequest('No puedes cambiar tu propio rol');
      if (actual.rol === ROLES.ADMIN && !actual.deletedAt && (await this.repo.countAdminsActivos()) <= 1) {
        throw ultimoAdmin();
      }
    }

    // Guardias y supervisores no pueden quedarse sin teléfono de contacto (se marca en una emergencia, A-60).
    const rolFinal = data.rol ?? actual.rol;
    const telefonoFinal = data.telefono !== undefined ? data.telefono : actual.telefono;
    if (
      (data.telefono !== undefined || data.rol) &&
      ROLES_CON_TELEFONO.includes(rolFinal) &&
      !telefonoFinal
    ) {
      throw HttpError.badRequest(MENSAJE_TELEFONO_OBLIGATORIO, [
        { path: 'telefono', message: MENSAJE_TELEFONO_OBLIGATORIO },
      ]);
    }

    // Sitio o supervisor del guardia (A-127): se valida y se prepara aparte, porque cambiarlo puede cerrar su turno.
    const { sitioId: _s, esComodin: _c, supervisorId: _v, motivoSitio, motivoSitioTexto, ...resto } = data;
    // Turno de quien checa en zonas (A-144): solo supervisores, administradores y RH; al pasar a otro rol se le quita.
    if (resto.turnoId) {
      if (!ROLES_CON_TURNO_DE_ZONA.includes(rolFinal)) throw invalido('turnoId', 'Solo supervisores, administradores y RH llevan turno de checadas');
      if (resto.turnoId !== actual.turnoId && !(await this.repo.turnoActivo(resto.turnoId))) throw invalido('turnoId', 'Elige un turno activo del catálogo');
    } else if (resto.turnoId === undefined && actual.turnoId && !ROLES_CON_TURNO_DE_ZONA.includes(rolFinal)) {
      resto.turnoId = null;
    }
    const plan = await this.planUbicacion(actual, data, actor);

    const { antes, despues, hayCambios } = calcularCambios<Usuario>(actual, resto);
    if (!hayCambios && !plan) return actual;

    // Si deja un sitio donde tenía turno: se pide el motivo y se cierra ese turno.
    let cerradas: AsignacionDelGuardia[] = [];
    if (plan?.sale && actual.sitio) {
      const hoy = this.sitios.hoy();
      cerradas = await this.sitios.asignacionesEnSitio(id, actual.sitio.id, hoy);
      if (cerradas.length > 0 && !motivoSitio) throw invalido('motivoSitio', 'Indica el motivo del cambio de sitio');
      for (const a of cerradas) await this.sitios.terminar(a, hoy, ctx);
    }

    const usuario = await this.repo.update(id, { ...despues, ...(plan && plan.ubicacion) });
    if (hayCambios) await this.auditar(ctx, 'usuarios.editar', id, { antes, despues });
    // Al cambiarle el rol se borran sus permisos personalizados (A-156); queda anotado.
    if (data.rol && data.rol !== actual.rol && (actual.permisosPersonalizados ?? 0) > 0) {
      await this.auditar(ctx, 'usuarios.permisos_personalizados_borrados', id, { persona: actual.nombre, rolAnterior: actual.rol, rolNuevo: data.rol, borrados: actual.permisosPersonalizados });
    }
    if (plan) {
      await this.auditar(ctx, 'usuarios.cambiar_sitio', id, {
        persona: actual.nombre,
        antes: { sitio: actual.sitio?.nombre ?? null, comodin: !!actual.esComodin, supervisor: actual.supervisor?.nombre ?? null },
        despues: { sitio: plan.sitio?.nombre ?? null, comodin: plan.ubicacion.esComodin, supervisor: plan.supervisor?.nombre ?? null },
        turnosCerrados: cerradas.length,
        ...(motivoSitio && cerradas.length > 0 && { motivo: textoMotivoCambioSitio(motivoSitio, motivoSitioTexto) }),
      });
      await this.avisarCambioUbicacion(actual, plan, ctx);
    }
    return usuario;
  }

  /**
   * Dónde quedará un guardia según lo que se pide (A-127); null si no cambia nada. Valida el sitio o el supervisor. Al pasar
   * a otro rol se le quitan el sitio y el supervisor. Un guardia que ya existía sin sitio no está obligado a tenerlo hasta
   * que se le toque.
   */
  private async planUbicacion(
    actual: Usuario,
    data: UsuarioUpdate,
    actor: AuthUser,
  ): Promise<{ ubicacion: Ubicacion; sale: boolean; sitio: SitioParaGuardia | null; supervisor: SupervisorParaComodin | null } | null> {
    const pide = data.sitioId !== undefined || data.esComodin !== undefined || data.supervisorId !== undefined || (data.rol !== undefined && data.rol !== actual.rol);
    if (!pide) return null;
    const rolFinal = data.rol ?? actual.rol;
    const antesSitio = actual.sitio?.id ?? null;
    const antesSup = actual.supervisor?.id ?? null;
    const antesComodin = !!actual.esComodin;

    let ubicacion: Ubicacion = { sitioId: null, esComodin: false, supervisorId: null };
    let sitio: SitioParaGuardia | null = null;
    let supervisor: SupervisorParaComodin | null = null;
    if (rolFinal === ROLES.GUARDIA) {
      const comodin = data.esComodin ?? antesComodin;
      if (comodin) {
        const supId = data.supervisorId !== undefined ? data.supervisorId : antesSup;
        if (!supId) throw invalido('supervisorId', 'Elige el supervisor del comodín');
        if (supId !== antesSup || !antesComodin) supervisor = await this.supervisorValido(supId, actor);
        ubicacion = { sitioId: null, esComodin: true, supervisorId: supId };
      } else {
        const sId = data.sitioId !== undefined ? data.sitioId : antesSitio;
        if (!sId && antesSitio) throw invalido('sitioId', 'Elige el sitio del guardia');
        if (sId && (sId !== antesSitio || antesComodin)) sitio = await this.sitioValido(sId, actor);
        ubicacion = { sitioId: sId ?? null, esComodin: false, supervisorId: null };
      }
    }
    const cambia = ubicacion.sitioId !== antesSitio || ubicacion.esComodin !== antesComodin || ubicacion.supervisorId !== antesSup;
    if (!cambia) return null;
    // Cambia de sitio (o deja de ser fijo) solo si era guardia: al pasar a otro rol no se le tocan sus turnos.
    const sale = actual.rol === ROLES.GUARDIA && rolFinal === ROLES.GUARDIA && antesSitio !== null && ubicacion.sitioId !== antesSitio;
    return { ubicacion, sale, sitio, supervisor };
  }

  /** Avisos de la campanita al guardia y a los supervisores cuando cambia su sitio o su supervisor (A-127). */
  private async avisarCambioUbicacion(
    actual: Usuario,
    plan: { ubicacion: Ubicacion; sitio: SitioParaGuardia | null; supervisor: SupervisorParaComodin | null },
    ctx: AccionCtx,
  ) {
    const guardiaId = actual.id;
    if (plan.ubicacion.esComodin) {
      await this.avisarA([guardiaId], ctx, { tipo: 'asignacion', titulo: 'Eres guardia comodín', mensaje: 'Tu supervisor te asignará a los sitios donde se necesite.', ruta: '/marcar' });
      await this.avisarA([plan.ubicacion.supervisorId], ctx, { tipo: 'asignacion', titulo: 'Tienes un guardia comodín', mensaje: `${actual.nombre} quedó como guardia comodín a tu cargo.`, ruta: '/usuarios' });
      return;
    }
    if (plan.sitio) {
      await this.avisarA([guardiaId], ctx, { tipo: 'asignacion', titulo: 'Te cambiaron de sitio', mensaje: `Ahora perteneces a ${plan.sitio.nombre}. Tu supervisor te pondrá tu turno.`, ruta: '/marcar' });
      const anterior = actual.sitio ? await this.sitios.supervisorDelSitio(actual.sitio.id) : null;
      await this.avisarA([plan.sitio.supervisorId], ctx, { tipo: 'asignacion', titulo: 'Guardia pendiente de turno', mensaje: `${actual.nombre} quedó en ${plan.sitio.nombre} y espera su turno.`, ruta: '/clientes' });
      if (actual.sitio && anterior !== plan.sitio.supervisorId) {
        await this.avisarA([anterior], ctx, { tipo: 'asignacion', titulo: 'Un guardia ya no está en tu sitio', mensaje: `${actual.nombre} ya no pertenece a ${actual.sitio.nombre}.`, ruta: '/clientes' });
      }
    }
  }

  /**
   * Dar o quitar el "Super administrador" (A-88): solo lo hace otro super administrador (así el programador entrega el
   * manejo de la plataforma a la empresa) y siempre debe quedar al menos uno. Solo un administrador activo puede serlo.
   */
  async cambiarSuperAdmin(id: number, activo: boolean, ctx: AccionCtx, actor: AuthUser): Promise<Usuario> {
    if (!esSuperAdmin(actor)) throw HttpError.forbidden('Solo un super administrador puede dar o quitar este rol');
    const u = await this.repo.findById(id);
    if (!u) throw HttpError.notFound('Usuario no encontrado');
    if (u.rol !== ROLES.ADMIN || u.deletedAt) {
      throw HttpError.badRequest('Solo un administrador activo puede ser super administrador');
    }
    if (u.esSuperAdmin === activo) return u;
    if (!activo && (await this.repo.countSuperAdmins()) <= 1) {
      throw HttpError.conflict('Debe quedar al menos un super administrador');
    }
    await this.repo.setSuperAdmin(id, activo);
    await this.auditar(ctx, activo ? 'usuarios.super_admin_asignar' : 'usuarios.super_admin_quitar', id, { email: u.email });
    return { ...u, esSuperAdmin: activo };
  }

  /** Baja lógica (D-006): no puede entrar ni renovar sesión; se revocan sus sesiones al instante. */
  async darDeBaja(id: number, ctx: AccionCtx, actor: AuthUser): Promise<void> {
    if (id === ctx.actorId) throw HttpError.badRequest('No puedes darte de baja a ti mismo');
    const usuario = await this.getById(id, actor);
    this.protegerSuperAdmin(usuario, actor);
    this.exigirSuperAdminParaAdmin(usuario.rol, actor);
    if (usuario.deletedAt) return;
    if (usuario.rol === ROLES.ADMIN && (await this.repo.countAdminsActivos()) <= 1) throw ultimoAdmin();
    // El cliente siempre conserva al menos un acceso a la intranet (A-101).
    if (usuario.rol === ROLES.CLIENTE && usuario.cliente && usuario.activo && (await this.repo.countAccesosActivos(usuario.cliente.id)) <= 1) {
      throw HttpError.conflict(`Es el único acceso de ${usuario.cliente.nombre}. Da acceso a otro contacto del cliente primero.`);
    }

    await this.repo.softDelete(id);
    await this.repo.revocarSesiones(id);
    // Lo que no se transfirió antes queda sin asignar (solo lo ve el super admin) hasta que se reparta (A-65).
    const soltado = usuario.rol === ROLES.ADMIN ? await this.repo.soltarCartera(id) : null;
    await this.auditar(ctx, 'usuarios.baja', id, { email: usuario.email, ...(soltado && { sinAsignar: soltado }) });
  }

  async reactivar(id: number, ctx: AccionCtx, actor: AuthUser): Promise<void> {
    const usuario = await this.getById(id, actor);
    this.exigirSuperAdminParaAdmin(usuario.rol, actor);
    if (!usuario.deletedAt) return;
    if (usuario.rol === ROLES.CLIENTE && usuario.cliente && (await this.repo.countAccesosActivos(usuario.cliente.id)) >= MAX_ACCESOS_CLIENTE) {
      throw HttpError.conflict(`${usuario.cliente.nombre} ya tiene ${MAX_ACCESOS_CLIENTE} contactos con acceso (el máximo).`);
    }
    await this.repo.restore(id);
    await this.auditar(ctx, 'usuarios.reactivar', id, { email: usuario.email });
  }

  /** Genera una contraseña temporal, desbloquea la cuenta y cierra sus sesiones (D-012). */
  async resetPassword(id: number, ctx: AccionCtx, actor: AuthUser): Promise<UsuarioConPassword> {
    if (id === ctx.actorId) {
      throw HttpError.badRequest('Para cambiar tu propia contraseña usa "Cambiar contraseña"');
    }
    const actual = await this.getById(id, actor);
    this.protegerSuperAdmin(actual, actor);
    this.exigirSuperAdminParaAdmin(actual.rol, actor);
    if (actual.deletedAt) throw HttpError.conflict('El usuario está dado de baja; reactívalo primero');

    const passwordTemporal = generateTemporaryPassword();
    await this.repo.setPasswordTemporal(id, await hashPassword(passwordTemporal));
    await this.repo.revocarSesiones(id);
    await this.auditar(ctx, 'usuarios.reset_password', id, { email: actual.email });
    return { usuario: await this.getById(id, actor), passwordTemporal };
  }

  private auditar(ctx: AccionCtx, accion: string, id: number, datos: Record<string, unknown>) {
    this.log(accion, { actorId: ctx.actorId, usuarioId: id });
    return this.audit.registrarAccion(ctx, accion, 'usuarios', id, datos);
  }
}
