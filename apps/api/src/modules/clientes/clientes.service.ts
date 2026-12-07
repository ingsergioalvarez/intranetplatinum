import {
  MAX_ACCESOS_CLIENTE,
  PERMISOS,
  ROLES,
  componerDireccion,
  type AccesoCliente,
  type AccesoClienteCreado,
  type AccesoClienteData,
  type UsuarioClienteDisponible,
  type ClienteCreado,
  type ClienteCreateData,
  type ContactoCreado,
  type ContactoNuevoData,
  type ClienteDetalle,
  ClienteFiltro,
  ClienteResumen,
  Contacto,
  ContactoData,
  Paginated,
  ReglasAviso,
  Sitio,
  SitioData,
  type SitioCrearData,
} from '@platinum/shared';
import {
  AuditLogger,
  BaseService,
  HttpError,
  calcularCambios,
  supervisorDe,
  supervisorDeCobertura,
  generateTemporaryPassword,
  hashPassword,
  hoyISO,
  propietarioParaCrear,
  tienePermiso,
  type AccionCtx,
  type AuthUser,
} from '../../core';
import { sinAvisos, type AvisarUsuarios } from '../avisos/avisar';
import type { ClienteUpdateData, ClientesRepository, SitioGuardar } from './clientes.repository';

/** El sitio con su dirección completa armada con los campos (A-103). */
const conDireccion = (d: SitioData): SitioGuardar => ({ ...d, direccion: componerDireccion(d) });

const rfcDuplicado = () =>
  HttpError.conflict('Ya existe un cliente con este RFC', [
    { path: 'rfc', message: 'Ya existe un cliente con este RFC' },
  ]);

const correoOcupado = (campo: string) =>
  HttpError.conflict('Ese correo ya pertenece a una cuenta de la plataforma', [
    { path: campo, message: 'Ese correo ya pertenece a una cuenta de la plataforma' },
  ]);

export class ClientesService extends BaseService {
  constructor(
    private readonly repo: ClientesRepository,
    private readonly audit: AuditLogger,
    /** Inyectable en pruebas. */
    private readonly hoy: () => string = () => hoyISO(),
    /** Avisa a todos los administradores cuando alguien crea un cliente o un acceso (A-101, A-150). */
    private readonly avisar: AvisarUsuarios = sinAvisos,
  ) {
    super();
  }

  // ---------- Clientes ----------

  /** Cada admin ve sus clientes (y un supervisor los de su admin); el super admin ve todos y puede filtrar por dueño. */
  list({ page, limit, ...filtro }: ClienteFiltro, actor: AuthUser): Promise<Paginated<ClienteResumen>> {
    const supervisor = supervisorDeCobertura(actor);
    return this.repo.findPaged(
      supervisor === undefined ? filtro : { ...filtro, propietarioId: undefined, sinAsignar: undefined, supervisor },
      { page, limit },
    );
  }

  /**
   * Con `actor`, un cliente fuera de su cartera se responde como si no existiera (A-65). Quien tiene el permiso de cobertura de
   * todos los sitios (A-222) **ve** todos los clientes, pero no los cambia: con `paraCambiar` solo cuentan los suyos.
   */
  async getById(id: number, actor?: AuthUser, paraCambiar = false): Promise<ClienteResumen> {
    const cliente = await this.repo.findById(id);
    if (!cliente) throw HttpError.notFound('Cliente no encontrado');
    const supervisor = actor ? (paraCambiar ? supervisorDe(actor) : supervisorDeCobertura(actor)) : undefined;
    if (supervisor !== undefined && !(await this.repo.visibleParaSupervisor(id, supervisor))) {
      if (paraCambiar && actor && supervisorDeCobertura(actor) === undefined) {
        throw HttpError.forbidden('Los datos de este cliente solo los cambia su supervisor o un administrador');
      }
      throw HttpError.notFound('Cliente no encontrado');
    }
    return cliente;
  }

  /** Ficha completa: datos, contactos y sitios (incluye sitios de baja para el historial). */
  async getDetalle(id: number, actor: AuthUser): Promise<ClienteDetalle> {
    const { totalSitios: _s, totalContactos: _c, responsable: _r, ...cliente } = await this.getById(id, actor);
    const [contactos, sitios, reglasAviso, accesos] = await Promise.all([
      this.repo.listContactos(id),
      this.repo.listSitios(id, this.hoy(), true),
      this.repo.getReglasAviso(id),
      this.repo.listAccesos(id),
    ]);
    return { ...cliente, contactos, sitios, reglasAviso, accesos };
  }

  /**
   * Alta de cliente (A-101): nace con su contacto principal, que tiene acceso a la intranet. El cliente, el contacto y su
   * usuario se crean juntos y la contraseña temporal se entrega una sola vez. Quien crea el cliente también puede dar el
   * acceso (administrador o supervisor); al administrador dueño le llega un aviso si lo hizo un supervisor.
   */
  async crear({ contactoPrincipal, ...data }: ClienteCreateData, ctx: AccionCtx): Promise<ClienteCreado> {
    this.exigirPermisoAcceso(ctx);
    if (data.rfc && (await this.repo.findByRfc(data.rfc))) throw rfcDuplicado();
    await this.exigirCorreoLibre(contactoPrincipal.email, 'contactoPrincipal.email');
    // Quien lo crea es su dueño (un supervisor, el de su admin): lo ve y lo administra (A-65).
    const propietarioId = ctx.actor ? propietarioParaCrear(ctx.actor) : null;
    const cliente = await this.repo.create({ ...data, propietarioId });
    let acceso: AccesoCliente;
    let passwordTemporal: string;
    try {
      const nuevo = await this.crearUsuarioAcceso(cliente.id, contactoPrincipal, propietarioId);
      acceso = nuevo.acceso;
      passwordTemporal = nuevo.passwordTemporal;
      await this.repo.createContacto(cliente.id, { ...contactoPrincipal, esResponsable: true, prioridad: 0, usuarioId: acceso.id });
    } catch (err) {
      // No se deja un cliente a medias: sin su contacto principal no sirve.
      await this.repo.softDelete(cliente.id).catch(() => undefined);
      throw err;
    }
    await this.auditar(ctx, 'clientes.crear', 'clientes', cliente.id, { nombreComercial: cliente.nombreComercial });
    await this.auditar(ctx, 'clientes.acceso_crear', 'usuarios', acceso.id, { clienteId: cliente.id, email: acceso.email, ligado: false });
    const quien = (await this.repo.nombreDe(ctx.actorId)) ?? 'Un supervisor';
    await this.avisarAlAdministrador(
      ctx,
      `Cliente nuevo: ${cliente.nombreComercial}`,
      `${quien} creó el cliente ${cliente.nombreComercial} con acceso para ${acceso.nombre} (${acceso.email})`,
      cliente.id,
    );
    const creado = (await this.repo.findById(cliente.id)) ?? cliente;
    return { ...creado, acceso, passwordTemporal };
  }

  async actualizar(id: number, data: ClienteUpdateData, ctx: AccionCtx): Promise<ClienteResumen> {
    const actual = await this.getById(id, ctx.actor, true);
    if (actual.deletedAt) throw HttpError.conflict('El cliente está dado de baja; reactívalo primero');
    if (data.rfc && data.rfc !== actual.rfc) {
      const otro = await this.repo.findByRfc(data.rfc);
      if (otro && otro.id !== id) throw rfcDuplicado();
    }

    const { antes, despues, hayCambios } = calcularCambios<ClienteUpdateData>(actual, data);
    if (!hayCambios) return actual;
    const cliente = await this.repo.update(id, despues);
    await this.auditar(ctx, 'clientes.editar', 'clientes', id, { antes, despues });
    return cliente;
  }

  /** Baja lógica (D-006): sus sitios dejan de aparecer a los guardias. */
  async darDeBaja(id: number, ctx: AccionCtx): Promise<void> {
    const cliente = await this.getById(id, ctx.actor, true);
    if (cliente.deletedAt) return;
    await this.repo.softDelete(id);
    await this.auditar(ctx, 'clientes.baja', 'clientes', id, { nombreComercial: cliente.nombreComercial });
  }

  async reactivar(id: number, ctx: AccionCtx): Promise<void> {
    const cliente = await this.getById(id, ctx.actor, true);
    if (!cliente.deletedAt) return;
    await this.repo.restore(id);
    await this.auditar(ctx, 'clientes.reactivar', 'clientes', id, {
      nombreComercial: cliente.nombreComercial,
    });
  }

  // ---------- Reglas de aviso (F3-09) ----------

  async actualizarReglasAviso(id: number, reglas: ReglasAviso, ctx: AccionCtx): Promise<ReglasAviso> {
    await this.clienteEditable(id, ctx.actor);
    const antes = await this.repo.getReglasAviso(id);
    // Una excepción igual a la regla por defecto no aporta nada: se descarta.
    const limpias: ReglasAviso = {
      porDefecto: reglas.porDefecto,
      porPrioridad: Object.fromEntries(
        Object.entries(reglas.porPrioridad).filter(([, d]) => d && d !== reglas.porDefecto),
      ),
    };
    await this.repo.setReglasAviso(id, limpias);
    await this.auditar(ctx, 'clientes.reglas_aviso', 'clientes', id, { antes, despues: limpias });
    return limpias;
  }

  // ---------- Acceso del cliente (A-29) ----------

  /** Usuarios cliente que se pueden ligar (activos y sin cliente asignado). */
  listarClientesDisponibles(_actor: AuthUser): Promise<UsuarioClienteDisponible[]> {
    return this.repo.listClientesDisponibles();
  }

  /**
   * Da acceso a la intranet a una persona del cliente: liga a un usuario cliente que ya existía (por su id,
   * elegido de la lista) o crea uno nuevo con contraseña temporal. Un correo que ya existe no se liga
   * escribiéndolo: hay que elegirlo de la lista. Máximo MAX_ACCESOS_CLIENTE activos. Su correo queda
   * como contacto que recibe los avisos de reportes.
   */
  async crearAcceso(clienteId: number, data: AccesoClienteData, ctx: AccionCtx): Promise<AccesoClienteCreado> {
    const cliente = await this.clienteEditable(clienteId, ctx.actor);
    const accesos = await this.repo.listAccesos(clienteId);
    if (accesos.filter((a) => a.activo).length >= MAX_ACCESOS_CLIENTE) {
      throw HttpError.conflict(`Un cliente puede tener máximo ${MAX_ACCESOS_CLIENTE} usuarios con acceso`);
    }

    let acceso: AccesoCliente;
    let passwordTemporal: string | null = null;
    if ('usuarioId' in data) {
      const existente = await this.repo.findUsuarioPorId(data.usuarioId);
      if (!existente || existente.rol !== ROLES.CLIENTE) throw HttpError.notFound('Usuario cliente no encontrado');
      if (existente.deletedAt) throw HttpError.conflict('Ese usuario está dado de baja; reactívalo primero');
      if (existente.clienteId === clienteId) throw HttpError.conflict('Ese usuario ya tiene acceso a este cliente');
      if (existente.clienteId) throw HttpError.conflict('Ese usuario ya está ligado a otro cliente');
      acceso = await this.repo.ligarAcceso(existente.id, clienteId);
    } else {
      const otro = await this.repo.findUsuarioPorEmail(data.email);
      if (otro) {
        const message =
          otro.rol === ROLES.CLIENTE
            ? 'Ese correo ya existe: elígelo de la lista de usuarios cliente'
            : 'Ese correo ya pertenece a un usuario que no es cliente';
        throw HttpError.conflict(message, [{ path: 'email', message }]);
      }
      passwordTemporal = generateTemporaryPassword();
      acceso = await this.repo.crearAcceso(clienteId, {
        nombre: data.nombre,
        email: data.email,
        passwordHash: await hashPassword(passwordTemporal),
        // El acceso del cliente es del mismo dueño que el cliente.
        propietarioId: cliente.propietario?.id ?? null,
      });
    }

    // Que los avisos le lleguen también por correo: contacto con "Recibe notificaciones".
    const contactos = await this.repo.listContactos(clienteId);
    if (!contactos.some((c) => c.email === acceso.email)) {
      await this.repo.createContacto(clienteId, {
        nombre: acceso.nombre,
        puesto: 'Acceso a la intranet',
        telefono: 'Sin registrar',
        celular: null,
        email: acceso.email,
        esResponsable: contactos.length === 0,
        recibeNotificaciones: true,
        prioridad: 0,
        usuarioId: acceso.id,
      });
    }

    await this.auditar(ctx, 'clientes.acceso_crear', 'usuarios', acceso.id, {
      clienteId,
      email: acceso.email,
      ligado: passwordTemporal === null,
    });
    return { acceso, passwordTemporal };
  }

  // ---------- Contactos y acceso a la intranet (F2-03, A-101) ----------

  /**
   * Alta de un contacto. Con `conAcceso` también le crea su usuario de la intranet (hasta MAX_ACCESOS_CLIENTE por
   * cliente) y devuelve su contraseña temporal una sola vez.
   */
  async crearContacto(clienteId: number, { conAcceso, ...data }: ContactoNuevoData, ctx: AccionCtx): Promise<ContactoCreado> {
    const cliente = await this.clienteEditable(clienteId, ctx.actor);
    let usuarioId: number | null = null;
    let passwordTemporal: string | null = null;
    if (conAcceso) {
      this.exigirPermisoAcceso(ctx);
      await this.exigirCupo(clienteId);
      await this.exigirCorreoLibre(data.email, 'email');
      const nuevo = await this.crearUsuarioAcceso(clienteId, data, cliente.propietario?.id ?? null);
      usuarioId = nuevo.acceso.id;
      passwordTemporal = nuevo.passwordTemporal;
    }
    const existentes = await this.repo.listContactos(clienteId);
    const contacto = await this.repo.createContacto(clienteId, {
      ...data,
      esResponsable: !existentes.some((c) => c.esResponsable),
      prioridad: 0,
      usuarioId,
    });
    await this.auditar(ctx, 'clientes.contacto_crear', 'cliente_contactos', contacto.id, {
      clienteId,
      nombre: contacto.nombre,
      conAcceso: usuarioId !== null,
    });
    if (usuarioId !== null) {
      await this.auditar(ctx, 'clientes.acceso_crear', 'usuarios', usuarioId, { clienteId, email: data.email, ligado: false });
      const quien = (await this.repo.nombreDe(ctx.actorId)) ?? 'Un supervisor';
      await this.avisarAlAdministrador(
        ctx,
        `Acceso nuevo: ${cliente.nombreComercial}`,
        `${quien} dio acceso a ${data.nombre} (${data.email}) en ${cliente.nombreComercial}`,
        clienteId,
      );
    }
    return { ...contacto, passwordTemporal };
  }

  /** Edita un contacto. Si tiene acceso, su nombre y su correo de entrada cambian con él (el correo no puede ser de otra cuenta). */
  async actualizarContacto(
    clienteId: number,
    contactoId: number,
    data: ContactoData,
    ctx: AccionCtx,
  ): Promise<Contacto> {
    await this.clienteEditable(clienteId, ctx.actor);
    const actual = await this.contactoDe(clienteId, contactoId);
    if (actual.acceso && data.email !== actual.email) {
      const otro = await this.repo.findUsuarioPorEmail(data.email);
      if (otro && otro.id !== actual.acceso.usuarioId) throw correoOcupado('email');
    }
    const previo: ContactoData = {
      nombre: actual.nombre,
      puesto: actual.puesto ?? '',
      telefono: actual.telefono ?? '',
      celular: actual.celular,
      email: actual.email ?? '',
      recibeNotificaciones: actual.recibeNotificaciones,
    };
    const { antes, despues, hayCambios } = calcularCambios<ContactoData>(previo, data);
    if (!hayCambios) return actual;
    const contacto = await this.repo.updateContacto(contactoId, data);
    if (actual.acceso && (data.email !== actual.email || data.nombre !== actual.nombre)) {
      await this.repo.actualizarAcceso(actual.acceso.usuarioId, { nombre: data.nombre, email: data.email });
    }
    await this.auditar(ctx, 'clientes.contacto_editar', 'cliente_contactos', contactoId, {
      clienteId,
      antes,
      despues,
    });
    return contacto;
  }

  /** Da acceso a la intranet a un contacto que no lo tiene (o lo recupera si se le había quitado). */
  async darAcceso(clienteId: number, contactoId: number, ctx: AccionCtx): Promise<ContactoCreado> {
    this.exigirPermisoAcceso(ctx);
    const cliente = await this.clienteEditable(clienteId, ctx.actor);
    const contacto = await this.contactoDe(clienteId, contactoId);
    if (contacto.acceso?.activo) throw HttpError.conflict('Este contacto ya tiene acceso a la intranet');
    await this.exigirCupo(clienteId);
    let passwordTemporal: string;
    let usuarioId: number;
    if (contacto.acceso) {
      // Se le había quitado: se reactiva su misma cuenta con una contraseña nueva.
      passwordTemporal = generateTemporaryPassword();
      usuarioId = contacto.acceso.usuarioId;
      await this.repo.reactivarAcceso(usuarioId, await hashPassword(passwordTemporal));
    } else {
      await this.exigirCorreoLibre(contacto.email ?? '', 'email');
      const nuevo = await this.crearUsuarioAcceso(clienteId, { nombre: contacto.nombre, email: contacto.email ?? '' }, cliente.propietario?.id ?? null);
      passwordTemporal = nuevo.passwordTemporal;
      usuarioId = nuevo.acceso.id;
      await this.repo.vincularContacto(contactoId, usuarioId);
    }
    await this.auditar(ctx, 'clientes.acceso_crear', 'usuarios', usuarioId, { clienteId, email: contacto.email, ligado: false });
    const quien = (await this.repo.nombreDe(ctx.actorId)) ?? 'Un supervisor';
    await this.avisarAlAdministrador(
      ctx,
      `Acceso nuevo: ${cliente.nombreComercial}`,
      `${quien} dio acceso a ${contacto.nombre} (${contacto.email}) en ${cliente.nombreComercial}`,
      clienteId,
    );
    return { ...(await this.contactoDe(clienteId, contactoId)), passwordTemporal };
  }

  /** Quita el acceso a la intranet a un contacto. El cliente siempre debe conservar al menos uno. */
  async quitarAcceso(clienteId: number, contactoId: number, ctx: AccionCtx): Promise<Contacto> {
    this.exigirPermisoAcceso(ctx);
    await this.clienteEditable(clienteId, ctx.actor);
    const contacto = await this.contactoDe(clienteId, contactoId);
    if (!contacto.acceso?.activo) throw HttpError.conflict('Este contacto no tiene acceso a la intranet');
    await this.exigirOtroAcceso(clienteId);
    await this.repo.bajaAcceso(contacto.acceso.usuarioId);
    await this.auditar(ctx, 'clientes.acceso_quitar', 'usuarios', contacto.acceso.usuarioId, { clienteId, email: contacto.email });
    return this.contactoDe(clienteId, contactoId);
  }

  async eliminarContacto(clienteId: number, contactoId: number, ctx: AccionCtx): Promise<void> {
    await this.clienteEditable(clienteId, ctx.actor);
    const contacto = await this.contactoDe(clienteId, contactoId);
    if (contacto.acceso?.activo) {
      this.exigirPermisoAcceso(ctx);
      await this.exigirOtroAcceso(clienteId);
      await this.repo.bajaAcceso(contacto.acceso.usuarioId);
      await this.auditar(ctx, 'clientes.acceso_quitar', 'usuarios', contacto.acceso.usuarioId, { clienteId, email: contacto.email });
    }
    await this.repo.softDeleteContacto(contactoId);
    await this.auditar(ctx, 'clientes.contacto_eliminar', 'cliente_contactos', contactoId, {
      clienteId,
      nombre: contacto.nombre,
    });
  }

  // ---------- Sitios (F2-04) ----------

  /** Crea el sitio con sus puestos (A-103, A-105): ningún sitio nace sin decir qué necesita cubrir. */
  async crearSitio(clienteId: number, data: SitioCrearData, ctx: AccionCtx): Promise<Sitio> {
    await this.clienteEditable(clienteId, ctx.actor);
    const { puestos, ...datos } = data;
    // Un supervisor que da de alta un sitio queda como su supervisor: así sigue viendo al cliente (A-163).
    const sitio = await this.repo.createSitio(clienteId, conDireccion(datos), puestos, ctx.actor ? supervisorDe(ctx.actor) : undefined);
    await this.auditar(ctx, 'clientes.sitio_crear', 'sitios', sitio.id, { clienteId, nombre: sitio.nombre, puestos: puestos.map((p) => p.nombre) });
    return sitio;
  }

  async actualizarSitio(clienteId: number, sitioId: number, data: SitioData, ctx: AccionCtx): Promise<Sitio> {
    await this.clienteEditable(clienteId, ctx.actor);
    const actual = await this.sitioDe(clienteId, sitioId);
    if (actual.deletedAt) throw HttpError.conflict('El sitio está dado de baja; reactívalo primero');
    const { antes, despues, hayCambios } = calcularCambios<SitioGuardar>(actual, conDireccion(data));
    if (!hayCambios) return actual;
    await this.repo.updateSitio(sitioId, despues);
    await this.auditar(ctx, 'clientes.sitio_editar', 'sitios', sitioId, { clienteId, antes, despues });
    return this.sitioDe(clienteId, sitioId);
  }

  /** Baja del sitio: termina hoy las asignaciones vigentes de guardias. */
  async darDeBajaSitio(clienteId: number, sitioId: number, ctx: AccionCtx): Promise<void> {
    await this.clienteEditable(clienteId, ctx.actor);
    const sitio = await this.sitioDe(clienteId, sitioId);
    if (sitio.deletedAt) return;
    await this.repo.softDeleteSitio(sitioId, this.hoy());
    await this.auditar(ctx, 'clientes.sitio_baja', 'sitios', sitioId, {
      clienteId,
      nombre: sitio.nombre,
      asignacionesTerminadas: sitio.asignacionesVigentes,
    });
  }

  async reactivarSitio(clienteId: number, sitioId: number, ctx: AccionCtx): Promise<void> {
    await this.clienteEditable(clienteId, ctx.actor);
    const sitio = await this.sitioDe(clienteId, sitioId);
    if (!sitio.deletedAt) return;
    await this.repo.restoreSitio(sitioId);
    await this.auditar(ctx, 'clientes.sitio_reactivar', 'sitios', sitioId, {
      clienteId,
      nombre: sitio.nombre,
    });
  }

  // ---------- Apoyo ----------

  /** Dar acceso a la intranet requiere el permiso de accesos (administrador y, por defecto, supervisor). */
  private exigirPermisoAcceso(ctx: AccionCtx) {
    if (!ctx.actor || !tienePermiso(ctx.actor, PERMISOS.CLIENTES_ACCESOS)) {
      throw HttpError.forbidden('No tienes permiso para dar acceso a la intranet');
    }
  }

  /** Máximo MAX_ACCESOS_CLIENTE usuarios con acceso activo por cliente. */
  private async exigirCupo(clienteId: number) {
    const accesos = await this.repo.listAccesos(clienteId);
    if (accesos.filter((a) => a.activo).length >= MAX_ACCESOS_CLIENTE) {
      throw HttpError.conflict(`Un cliente puede tener máximo ${MAX_ACCESOS_CLIENTE} usuarios con acceso`);
    }
  }

  /** El cliente siempre conserva al menos un acceso activo. */
  private async exigirOtroAcceso(clienteId: number) {
    const accesos = await this.repo.listAccesos(clienteId);
    if (accesos.filter((a) => a.activo).length <= 1) {
      throw HttpError.conflict('El cliente debe tener al menos un contacto con acceso a la intranet. Da acceso a otro primero.');
    }
  }

  /** El correo con el que se entra es único en toda la plataforma. */
  private async exigirCorreoLibre(email: string, campo: string) {
    if (await this.repo.findUsuarioPorEmail(email)) throw correoOcupado(campo);
  }

  private async crearUsuarioAcceso(
    clienteId: number,
    { nombre, email }: { nombre: string; email: string },
    propietarioId: number | null,
  ): Promise<{ acceso: AccesoCliente; passwordTemporal: string }> {
    const passwordTemporal = generateTemporaryPassword();
    const acceso = await this.repo.crearAcceso(clienteId, {
      nombre,
      email,
      passwordHash: await hashPassword(passwordTemporal),
      // El acceso del cliente es del mismo dueño que el cliente.
      propietarioId,
    });
    return { acceso, passwordTemporal };
  }

  /** Cuando se crea un cliente o un acceso, se enteran todos los administradores (A-150), menos quien lo hizo. */
  private async avisarAlAdministrador(ctx: AccionCtx, titulo: string, mensaje: string, clienteId: number) {
    const ids = (await this.repo.administradores()).filter((id) => id !== ctx.actorId);
    if (ids.length === 0) return;
    await this.avisar(ids, { tipo: 'asignacion', titulo, mensaje, ruta: `/clientes/${clienteId}` });
  }

  private async clienteEditable(id: number, actor?: AuthUser) {
    const cliente = await this.getById(id, actor, true);
    if (cliente.deletedAt) throw HttpError.conflict('El cliente está dado de baja; reactívalo primero');
    return cliente;
  }

  /** El contacto debe pertenecer al cliente de la ruta (evita editar contactos ajenos por id). */
  private async contactoDe(clienteId: number, contactoId: number) {
    const contacto = await this.repo.findContacto(contactoId);
    if (!contacto || contacto.clienteId !== clienteId) throw HttpError.notFound('Contacto no encontrado');
    return contacto;
  }

  private async sitioDe(clienteId: number, sitioId: number) {
    const sitio = await this.repo.findSitio(sitioId, this.hoy());
    if (!sitio || sitio.clienteId !== clienteId) throw HttpError.notFound('Sitio no encontrado');
    return sitio;
  }

  private auditar(
    ctx: AccionCtx,
    accion: string,
    entidad: string,
    id: number,
    datos: Record<string, unknown>,
  ) {
    this.log(accion, { actorId: ctx.actorId, [entidad]: id });
    return this.audit.registrarAccion(ctx, accion, entidad, id, datos);
  }
}
