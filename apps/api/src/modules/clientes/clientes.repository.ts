import type {
  AccesoCliente,
  UsuarioClienteDisponible,
  ClienteCreateData,
  ClienteFiltro,
  ClienteResumen,
  Contacto,
  ContactoData,
  Paginated,
  PrioridadReporte,
  ReglasAviso,
  PaginationQuery,
  PuestoData,
  Sitio,
  SitioData,
} from '@platinum/shared';
import { BaseRepository, fechaADate } from '../../core';
import { getPrisma } from '../../core/data/prisma';
import type { Prisma } from '../../generated/prisma/client';
import { puestoADb } from '../puestos/puestos.repository';

export type ClienteFiltroData = Omit<ClienteFiltro, 'page' | 'limit'> & {
  /** Admin cuya cartera se ve (A-65). Sin esto (super admin) se ven todos. */
  cartera?: number;
  /** Supervisor cuyos sitios limitan lo que ve (A-163): los clientes de sus sitios y los que aún no tienen sitios. */
  supervisor?: number;
};
export type ClienteUpdateData = Partial<Omit<ClienteCreateData, 'contactoPrincipal'>>;
/** Alta de cliente: el dueño es quien lo crea (A-65). */
export type ClienteNuevoData = Omit<ClienteCreateData, 'contactoPrincipal'> & { propietarioId?: number | null };
/** Alta de contacto: el servicio decide quién es el principal y si lleva acceso (A-101). */
export type NuevoContactoRow = ContactoData & { esResponsable: boolean; prioridad: number; usuarioId?: number | null };

/** Clientes y lo que cuelga de ellos (contactos y sitios). */
/** El sitio como se guarda: sus datos y la dirección ya armada con los campos (A-103). */
export type SitioGuardar = Omit<SitioData, 'lat' | 'lng'> & { lat: number | null; lng: number | null; direccion: string | null };

/** Los clientes de un supervisor: los que tienen un sitio suyo y los nuevos que todavía no tienen sitios (A-163). */
export const clienteDeSupervisor = (supervisorId: number): Prisma.ClienteWhereInput => ({
  OR: [{ sitios: { some: { supervisorId, deletedAt: null } } }, { sitios: { none: { deletedAt: null } } }],
});

export abstract class ClientesRepository extends BaseRepository<
  ClienteResumen,
  ClienteNuevoData,
  ClienteUpdateData,
  ClienteFiltroData
> {
  /** Incluye clientes dados de baja (el RFC es único en toda la tabla). */
  abstract findByRfc(rfc: string): Promise<ClienteResumen | null>;

  abstract listContactos(clienteId: number): Promise<Contacto[]>;
  abstract findContacto(id: number): Promise<Contacto | null>;
  abstract createContacto(clienteId: number, data: NuevoContactoRow): Promise<Contacto>;
  abstract updateContacto(id: number, data: ContactoData): Promise<Contacto>;
  abstract softDeleteContacto(id: number): Promise<void>;
  /** Nombre de un usuario (para los avisos). */
  abstract nombreDe(usuarioId: number): Promise<string | null>;
  /** Los administradores activos: a ellos se les avisa cuando alguien crea un cliente o un acceso (A-150). */
  abstract administradores(): Promise<number[]>;
  /** Liga (o suelta con null) al usuario que entra a la intranet como este contacto (A-101). */
  abstract vincularContacto(contactoId: number, usuarioId: number | null): Promise<void>;
  /** Da de baja al usuario de un acceso y le cierra las sesiones. */
  abstract bajaAcceso(usuarioId: number): Promise<void>;
  /** Vuelve a activar un acceso quitado, con una contraseña temporal nueva. */
  abstract reactivarAcceso(usuarioId: number, passwordHash: string): Promise<void>;
  /** Mantiene el nombre y el correo del usuario igual que los de su contacto. */
  abstract actualizarAcceso(usuarioId: number, data: { nombre: string; email: string }): Promise<void>;

  /** Sitios del cliente; `asignacionesVigentes` se calcula a la fecha `hoy`. */
  abstract listSitios(clienteId: number, hoy: string, incluirBaja?: boolean): Promise<Sitio[]>;
  abstract findSitio(id: number, hoy: string): Promise<Sitio | null>;
  /** Crea el sitio junto con sus puestos (A-103, A-105). */
  /** Con `supervisorId`, el sitio nace supervisado por esa persona (A-163: el supervisor que lo crea). */
  abstract createSitio(clienteId: number, data: SitioGuardar, puestos: PuestoData[], supervisorId?: number): Promise<Sitio>;
  abstract updateSitio(id: number, data: Partial<SitioGuardar>): Promise<void>;
  /** Baja del sitio y término (al día `hoy`) de sus asignaciones vigentes. */
  abstract softDeleteSitio(id: number, hoy: string): Promise<void>;
  abstract restoreSitio(id: number): Promise<void>;

  /** Usuarios con rol cliente ligados al cliente (activos primero). */
  abstract listAccesos(clienteId: number): Promise<AccesoCliente[]>;
  /** Usuarios con rol cliente, activos y sin cliente asignado. */
  /** Usuarios cliente sin cliente asignado; con `cartera`, solo los de ese admin (A-65). */
  abstract listClientesDisponibles(cartera?: number): Promise<UsuarioClienteDisponible[]>;
  /** ¿El cliente está dentro de lo que ve este supervisor? (A-163) */
  abstract visibleParaSupervisor(clienteId: number, supervisorId: number): Promise<boolean>;
  /** Usuario por id, con su rol y cliente. */
  abstract findUsuarioPorId(
    id: number,
  ): Promise<{ id: number; rol: string; clienteId: number | null; deletedAt: string | null } | null>;
  /** Usuario por correo, esté o no de baja (el correo es único), con su rol y cliente. */
  abstract findUsuarioPorEmail(
    email: string,
  ): Promise<{ id: number; rol: string; clienteId: number | null; deletedAt: string | null } | null>;
  /** Crea un usuario con rol cliente ligado al cliente y contraseña temporal. */
  abstract crearAcceso(
    clienteId: number,
    data: { nombre: string; email: string; passwordHash: string; propietarioId?: number | null },
  ): Promise<AccesoCliente>;
  /** Liga un usuario cliente que ya existía. */
  abstract ligarAcceso(usuarioId: number, clienteId: number): Promise<AccesoCliente>;

  abstract getReglasAviso(clienteId: number): Promise<ReglasAviso>;
  /** Reemplaza la regla por defecto y todas las excepciones por prioridad. */
  abstract setReglasAviso(clienteId: number, reglas: ReglasAviso): Promise<void>;
}

// ---------- Mapeos ----------

const clienteSelect = {
  id: true,
  nombreComercial: true,
  razonSocial: true,
  rfc: true,
  giro: true,
  direccionFiscal: true,
  telefono: true,
  email: true,
  logoUrl: true,
  estatus: true,
  notas: true,
  createdAt: true,
  deletedAt: true,
  _count: {
    select: {
      sitios: { where: { deletedAt: null } },
      contactos: { where: { deletedAt: null } },
    },
  },
  propietario: { select: { id: true, nombre: true } },
  contactos: {
    where: { deletedAt: null, esResponsable: true },
    orderBy: [{ prioridad: 'asc' }, { id: 'asc' }],
    take: 1,
    select: { nombre: true },
  },
} satisfies Prisma.ClienteSelect;

type ClienteRow = Prisma.ClienteGetPayload<{ select: typeof clienteSelect }>;

function toCliente({ _count, contactos, createdAt, deletedAt, ...c }: ClienteRow): ClienteResumen {
  return {
    ...c,
    createdAt: createdAt.toISOString(),
    deletedAt: deletedAt?.toISOString() ?? null,
    totalSitios: _count.sitios,
    totalContactos: _count.contactos,
    responsable: contactos[0]?.nombre ?? null,
  };
}

const contactoSelect = {
  id: true,
  clienteId: true,
  nombre: true,
  puesto: true,
  telefono: true,
  celular: true,
  email: true,
  esResponsable: true,
  recibeNotificaciones: true,
  prioridad: true,
  usuario: { select: { id: true, activo: true, deletedAt: true, ultimoAcceso: true, debeCambiarPassword: true } },
} satisfies Prisma.ClienteContactoSelect;

type ContactoRow = Prisma.ClienteContactoGetPayload<{ select: typeof contactoSelect }>;

function toContacto({ usuario, ...c }: ContactoRow): Contacto {
  return {
    ...c,
    acceso: usuario
      ? {
          usuarioId: usuario.id,
          activo: usuario.activo && !usuario.deletedAt,
          ultimoAcceso: usuario.ultimoAcceso?.toISOString() ?? null,
          debeCambiarPassword: usuario.debeCambiarPassword,
        }
      : null,
  };
}

/** Asignación vigente a la fecha `hoy` (usa `vigenteHasta`, que ya considera eventos que cruzan medianoche). */
export function vigenteEn(hoy: string): Prisma.SitioGuardiaWhereInput {
  const d = fechaADate(hoy);
  return { desde: { lte: d }, OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: d } }] };
}

/** Asignación vigente hoy de este guardia: directa o por un grupo activo al que pertenece (D-017). */
export function asignadaA(usuarioId: number, hoy: string): Prisma.SitioGuardiaWhereInput {
  return {
    AND: [
      vigenteEn(hoy),
      {
        OR: [
          { usuarioId, usuario: { activo: true, deletedAt: null } },
          { grupo: { deletedAt: null, integrantes: { some: { usuarioId } } } },
        ],
      },
    ],
  };
}

const sitioSelect = (hoy: string) =>
  ({
    id: true,
    clienteId: true,
    nombre: true,
    direccion: true,
    calle: true,
    numExterior: true,
    numInterior: true,
    colonia: true,
    codigoPostal: true,
    municipio: true,
    estado: true,
    referencias: true,
    lat: true,
    lng: true,
    radioM: true,
    deletedAt: true,
    supervisor: { select: { id: true, nombre: true } },
    _count: { select: { asignaciones: { where: vigenteEn(hoy) } } },
  }) satisfies Prisma.SitioSelect;

type SitioRow = Prisma.SitioGetPayload<{ select: ReturnType<typeof sitioSelect> }>;

function toSitio({ _count, lat, lng, deletedAt, ...s }: SitioRow): Sitio {
  return {
    ...s,
    lat: lat === null ? null : Number(lat),
    lng: lng === null ? null : Number(lng),
    deletedAt: deletedAt?.toISOString() ?? null,
    asignacionesVigentes: _count.asignaciones,
  };
}

// ---------- Implementación Prisma ----------

const accesoSelect = {
  id: true,
  nombre: true,
  email: true,
  activo: true,
  ultimoAcceso: true,
  debeCambiarPassword: true,
  deletedAt: true,
} satisfies Prisma.UsuarioSelect;

function toAcceso(u: Prisma.UsuarioGetPayload<{ select: typeof accesoSelect }>): AccesoCliente {
  return {
    id: u.id,
    nombre: u.nombre,
    email: u.email,
    activo: u.activo && !u.deletedAt,
    ultimoAcceso: u.ultimoAcceso?.toISOString() ?? null,
    debeCambiarPassword: u.debeCambiarPassword,
  };
}

export class PrismaClientesRepository extends ClientesRepository {
  async findById(id: number) {
    const c = await getPrisma().cliente.findUnique({ where: { id }, select: clienteSelect });
    return c && toCliente(c);
  }

  async findByRfc(rfc: string) {
    const c = await getPrisma().cliente.findUnique({ where: { rfc }, select: clienteSelect });
    return c && toCliente(c);
  }

  async findPaged(
    { q, estatus, estado, cartera, supervisor, propietarioId, sinAsignar }: ClienteFiltroData,
    { page, limit }: PaginationQuery,
  ): Promise<Paginated<ClienteResumen>> {
    const where: Prisma.ClienteWhereInput = {
      ...(estado === 'activos' && { deletedAt: null }),
      ...(estado === 'baja' && { deletedAt: { not: null } }),
      ...(estatus && { estatus }),
      ...(cartera !== undefined && { propietarioId: cartera }),
      ...(supervisor !== undefined && { AND: [clienteDeSupervisor(supervisor)] }),
      ...(cartera === undefined && sinAsignar && { propietarioId: null }),
      ...(cartera === undefined && !sinAsignar && propietarioId && { propietarioId }),
      ...(q && {
        OR: [
          { nombreComercial: { contains: q } },
          { razonSocial: { contains: q } },
          { rfc: { contains: q } },
        ],
      }),
    };
    const prisma = getPrisma();
    const [rows, total] = await prisma.$transaction([
      prisma.cliente.findMany({
        where,
        select: clienteSelect,
        orderBy: [{ deletedAt: 'asc' }, { nombreComercial: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.cliente.count({ where }),
    ]);
    return { items: rows.map(toCliente), total, page, limit };
  }

  async create({ propietarioId, ...data }: ClienteNuevoData) {
    return toCliente(
      await getPrisma().cliente.create({
        data: { ...data, ...(propietarioId && { propietario: { connect: { id: propietarioId } } }) },
        select: clienteSelect,
      }),
    );
  }

  async update(id: number, data: ClienteUpdateData) {
    return toCliente(await getPrisma().cliente.update({ where: { id }, data, select: clienteSelect }));
  }

  async softDelete(id: number) {
    await getPrisma().cliente.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async restore(id: number) {
    await getPrisma().cliente.update({ where: { id }, data: { deletedAt: null } });
  }

  // ----- Contactos -----

  async listContactos(clienteId: number) {
    const rows = await getPrisma().clienteContacto.findMany({
      where: { clienteId, deletedAt: null },
      select: contactoSelect,
      orderBy: [{ esResponsable: 'desc' }, { prioridad: 'asc' }, { nombre: 'asc' }],
    });
    return rows.map(toContacto);
  }

  async findContacto(id: number) {
    const c = await getPrisma().clienteContacto.findFirst({ where: { id, deletedAt: null }, select: contactoSelect });
    return c && toContacto(c);
  }

  async createContacto(clienteId: number, data: NuevoContactoRow) {
    const c = await getPrisma().clienteContacto.create({ data: { ...data, clienteId }, select: contactoSelect });
    return toContacto(c);
  }

  async updateContacto(id: number, data: ContactoData) {
    const c = await getPrisma().clienteContacto.update({ where: { id }, data, select: contactoSelect });
    return toContacto(c);
  }

  async softDeleteContacto(id: number) {
    await getPrisma().clienteContacto.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async administradores() {
    return (await getPrisma().usuario.findMany({ where: { activo: true, deletedAt: null, rol: { clave: 'admin' } }, select: { id: true } })).map((u) => u.id);
  }

  async nombreDe(usuarioId: number) {
    const u = await getPrisma().usuario.findUnique({ where: { id: usuarioId }, select: { nombre: true } });
    return u?.nombre ?? null;
  }

  async vincularContacto(contactoId: number, usuarioId: number | null) {
    await getPrisma().clienteContacto.update({ where: { id: contactoId }, data: { usuarioId } });
  }

  async bajaAcceso(usuarioId: number) {
    const db = getPrisma();
    await db.usuario.update({ where: { id: usuarioId }, data: { activo: false, deletedAt: new Date() } });
    await db.refreshToken.updateMany({ where: { usuarioId, revocadoEn: null }, data: { revocadoEn: new Date() } });
  }

  async reactivarAcceso(usuarioId: number, passwordHash: string) {
    await getPrisma().usuario.update({
      where: { id: usuarioId },
      data: { activo: true, deletedAt: null, passwordHash, debeCambiarPassword: true, bloqueadoHasta: null },
    });
  }

  async actualizarAcceso(usuarioId: number, { nombre, email }: { nombre: string; email: string }) {
    await getPrisma().usuario.update({ where: { id: usuarioId }, data: { nombre, email } });
  }

  // ----- Sitios -----

  async listSitios(clienteId: number, hoy: string, incluirBaja = false) {
    const rows = await getPrisma().sitio.findMany({
      where: { clienteId, ...(!incluirBaja && { deletedAt: null }) },
      select: sitioSelect(hoy),
      orderBy: [{ deletedAt: 'asc' }, { nombre: 'asc' }],
    });
    return rows.map(toSitio);
  }

  async findSitio(id: number, hoy: string) {
    const s = await getPrisma().sitio.findUnique({ where: { id }, select: sitioSelect(hoy) });
    return s && toSitio(s);
  }

  async createSitio(clienteId: number, data: SitioGuardar, puestos: PuestoData[], supervisorId?: number) {
    // Recién creado no tiene asignaciones: la fecha del conteo es irrelevante.
    return toSitio(
      await getPrisma().sitio.create({
        // Todo sitio nace con sus puestos: lo que necesita cubrir (A-102, A-103, A-105).
        data: {
          ...data,
          clienteId,
          ...(supervisorId !== undefined && { supervisorId }),
          puestos: {
            create: puestos.map((p) => ({ nombre: p.nombre, horas: p.horas, horaEntrada: p.horaEntrada, presentes: p.presentes, ...puestoADb(p.dias) })),
          },
        },
        select: sitioSelect('1970-01-01'),
      }),
    );
  }

  async updateSitio(id: number, data: Partial<SitioGuardar>) {
    await getPrisma().sitio.update({ where: { id }, data });
  }

  async softDeleteSitio(id: number, hoy: string) {
    const prisma = getPrisma();
    await prisma.$transaction([
      prisma.sitio.update({ where: { id }, data: { deletedAt: new Date() } }),
      prisma.sitioGuardia.updateMany({
        // Solo las que ya iniciaron; las programadas a futuro quedan sin efecto con el sitio de baja.
        where: {
          sitioId: id,
          desde: { lte: fechaADate(hoy) },
          OR: [{ vigenteHasta: null }, { vigenteHasta: { gt: fechaADate(hoy) } }],
        },
        data: { hasta: fechaADate(hoy), vigenteHasta: fechaADate(hoy) },
      }),
    ]);
  }

  async restoreSitio(id: number) {
    await getPrisma().sitio.update({ where: { id }, data: { deletedAt: null } });
  }

  // ----- Acceso del cliente (A-29) -----

  async listAccesos(clienteId: number) {
    const rows = await getPrisma().usuario.findMany({
      where: { clienteId, rol: { clave: 'cliente' } },
      select: accesoSelect,
      orderBy: [{ deletedAt: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toAcceso);
  }

  async visibleParaSupervisor(clienteId: number, supervisorId: number) {
    return (await getPrisma().cliente.count({ where: { id: clienteId, ...clienteDeSupervisor(supervisorId) } })) > 0;
  }

  async listClientesDisponibles(cartera?: number) {
    return getPrisma().usuario.findMany({
      where: {
        clienteId: null,
        deletedAt: null,
        activo: true,
        rol: { clave: 'cliente' },
        ...(cartera !== undefined && { propietarioId: cartera }),
      },
      select: { id: true, nombre: true, email: true },
      orderBy: { nombre: 'asc' },
    });
  }

  async findUsuarioPorId(id: number) {
    const u = await getPrisma().usuario.findUnique({
      where: { id },
      select: { id: true, clienteId: true, deletedAt: true, rol: { select: { clave: true } } },
    });
    return u && { id: u.id, rol: u.rol.clave, clienteId: u.clienteId, deletedAt: u.deletedAt?.toISOString() ?? null };
  }

  async findUsuarioPorEmail(email: string) {
    const u = await getPrisma().usuario.findUnique({
      where: { email },
      select: { id: true, clienteId: true, deletedAt: true, rol: { select: { clave: true } } },
    });
    return u && { id: u.id, rol: u.rol.clave, clienteId: u.clienteId, deletedAt: u.deletedAt?.toISOString() ?? null };
  }

  async crearAcceso(
    clienteId: number,
    { nombre, email, passwordHash, propietarioId }: { nombre: string; email: string; passwordHash: string; propietarioId?: number | null },
  ) {
    const u = await getPrisma().usuario.create({
      data: {
        nombre,
        email,
        passwordHash,
        debeCambiarPassword: true,
        cliente: { connect: { id: clienteId } },
        rol: { connect: { clave: 'cliente' } },
        ...(propietarioId && { propietario: { connect: { id: propietarioId } } }),
      },
      select: accesoSelect,
    });
    return toAcceso(u);
  }

  async ligarAcceso(usuarioId: number, clienteId: number) {
    const u = await getPrisma().usuario.update({
      where: { id: usuarioId },
      data: { cliente: { connect: { id: clienteId } } },
      select: accesoSelect,
    });
    return toAcceso(u);
  }

  // ----- Reglas de aviso (F3-09) -----

  async getReglasAviso(clienteId: number): Promise<ReglasAviso> {
    const c = await getPrisma().cliente.findUniqueOrThrow({
      where: { id: clienteId },
      select: { avisoPorDefecto: true, reglasAviso: { select: { prioridad: true, destino: true } } },
    });
    return {
      porDefecto: c.avisoPorDefecto,
      porPrioridad: Object.fromEntries(c.reglasAviso.map((r) => [r.prioridad, r.destino])),
    };
  }

  async setReglasAviso(clienteId: number, { porDefecto, porPrioridad }: ReglasAviso) {
    const prisma = getPrisma();
    const excepciones = Object.entries(porPrioridad).filter(([, d]) => d) as [
      PrioridadReporte,
      ReglasAviso['porDefecto'],
    ][];
    await prisma.$transaction([
      prisma.cliente.update({ where: { id: clienteId }, data: { avisoPorDefecto: porDefecto } }),
      prisma.clienteReglaAviso.deleteMany({ where: { clienteId } }),
      prisma.clienteReglaAviso.createMany({
        data: excepciones.map(([prioridad, destino]) => ({ clienteId, prioridad, destino })),
      }),
    ]);
  }
}
