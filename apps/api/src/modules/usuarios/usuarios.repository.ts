import type { Paginated, PaginationQuery, Rol, Usuario, UsuarioFiltro } from '@platinum/shared';
import { BaseRepository, fechaADate, hoyISO } from '../../core';
import { getPrisma } from '../../core/data/prisma';
import type { Prisma } from '../../generated/prisma/client';

export interface UsuarioCreateData {
  nombre: string;
  email: string;
  telefono?: string | null;
  telefonoPersonal?: string | null;
  rol: Rol;
  /** Admin dueño (A-65). */
  propietarioId?: number | null;
  /** Guardia fijo (A-127). */
  sitioId?: number | null;
  esComodin?: boolean;
  supervisorId?: number | null;
  /** Turno del catálogo de quien checa en zonas (A-144). */
  turnoId?: number | null;
  passwordHash: string;
  debeCambiarPassword: boolean;
}

export interface UsuarioUpdateData {
  nombre?: string;
  email?: string;
  telefono?: string | null;
  telefonoPersonal?: string | null;
  rol?: Rol;
  /** `null` = lo quita (A-127). */
  sitioId?: number | null;
  esComodin?: boolean;
  supervisorId?: number | null;
  /** `null` = vuelve al horario base (A-144). */
  turnoId?: number | null;
}

export type UsuarioFiltroData = Omit<UsuarioFiltro, 'page' | 'limit'> & {
  /** Admin que consulta: ve a los suyos y a sí mismo (A-65). Sin esto (super admin) ve todos. */
  cartera?: { adminId: number; /** Además de los de la cartera, estos ids (él mismo). */ tambien: number[] };
};

export abstract class UsuariosRepository extends BaseRepository<
  Usuario,
  UsuarioCreateData,
  UsuarioUpdateData,
  UsuarioFiltroData
> {
  /** Incluye usuarios dados de baja (el correo es único en toda la tabla). */
  abstract findByEmail(email: string): Promise<Usuario | null>;
  /** Administradores activos, para no dejar el sistema sin ninguno. */
  abstract countAdminsActivos(): Promise<number>;
  /** ¿Existe ese turno del catálogo y está activo? (A-144) */
  async turnoActivo(_id: number): Promise<boolean> {
    return true;
  }
  /** Super administradores activos (A-88): siempre debe quedar al menos uno. */
  abstract countSuperAdmins(): Promise<number>;
  /** Usuarios con acceso activo de un cliente (A-101): siempre debe quedar al menos uno. */
  abstract countAccesosActivos(clienteId: number): Promise<number>;
  abstract setSuperAdmin(id: number, valor: boolean): Promise<void>;
  /** Contraseña temporal (D-012): marca cambio obligatorio y desbloquea la cuenta. */
  abstract setPasswordTemporal(id: number, passwordHash: string): Promise<void>;
  /** Revoca todos los refresh tokens vigentes (baja, reset de contraseña). */
  abstract revocarSesiones(id: number): Promise<void>;
  /** Deja "sin asignar" lo que tenía este admin (A-65). Devuelve cuántos usuarios, clientes y grupos eran. */
  abstract soltarCartera(adminId: number): Promise<{ usuarios: number; clientes: number; grupos: number }>;
}

const select = {
  id: true,
  _count: { select: { permisosPersonales: true } },
  nombre: true,
  email: true,
  telefono: true,
  telefonoPersonal: true,
  activo: true,
  esSuperAdmin: true,
  propietario: { select: { id: true, nombre: true } },
  cliente: { select: { id: true, nombreComercial: true } },
  sitio: { select: { id: true, nombre: true, cliente: { select: { nombreComercial: true } } } },
  esComodin: true,
  supervisor: { select: { id: true, nombre: true } },
  turnoId: true,
  turno: { select: { id: true, nombre: true } },
  debeCambiarPassword: true,
  bloqueadoHasta: true,
  ultimoAcceso: true,
  createdAt: true,
  deletedAt: true,
  rol: { select: { clave: true } },
} as const;

type UsuarioRow = Prisma.UsuarioGetPayload<{ select: typeof select }>;

function toUsuario(u: UsuarioRow): Usuario {
  return {
    id: u.id,
    nombre: u.nombre,
    email: u.email,
    telefono: u.telefono,
    telefonoPersonal: u.telefonoPersonal,
    rol: u.rol.clave as Rol,
    permisosPersonalizados: u._count.permisosPersonales,
    esSuperAdmin: u.esSuperAdmin,
    propietario: u.propietario,
    cliente: u.cliente ? { id: u.cliente.id, nombre: u.cliente.nombreComercial } : null,
    sitio: u.sitio ? { id: u.sitio.id, nombre: u.sitio.nombre, cliente: u.sitio.cliente.nombreComercial } : null,
    esComodin: u.esComodin,
    supervisor: u.supervisor,
    turnoId: u.turnoId,
    turno: u.turno,
    activo: u.activo,
    debeCambiarPassword: u.debeCambiarPassword,
    bloqueadoHasta: u.bloqueadoHasta?.toISOString() ?? null,
    ultimoAcceso: u.ultimoAcceso?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
    deletedAt: u.deletedAt?.toISOString() ?? null,
  };
}

/**
 * Marca "pendiente de turno" a los guardias que tienen sitio pero ninguna asignación (directa o por un grupo) vigente o
 * programada en él (A-127).
 */
async function conPendientes(usuarios: Usuario[]): Promise<Usuario[]> {
  const guardias = usuarios.filter((u) => u.rol === 'guardia' && u.sitio);
  if (guardias.length === 0) return usuarios;
  const hoy = fechaADate(hoyISO());
  const ids = guardias.map((u) => u.id);
  const asignaciones = await getPrisma().sitioGuardia.findMany({
    where: {
      sitioId: { in: [...new Set(guardias.map((u) => u.sitio!.id))] },
      OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
      AND: [{ OR: [{ usuarioId: { in: ids } }, { grupo: { integrantes: { some: { usuarioId: { in: ids } } } } }] }],
    },
    select: { sitioId: true, usuarioId: true, grupo: { select: { integrantes: { select: { usuarioId: true } } } } },
  });
  const cubiertos = new Set<string>();
  for (const a of asignaciones) {
    if (a.usuarioId) cubiertos.add(`${a.usuarioId}:${a.sitioId}`);
    a.grupo?.integrantes.forEach((i) => cubiertos.add(`${i.usuarioId}:${a.sitioId}`));
  }
  return usuarios.map((u) => (u.rol === 'guardia' && u.sitio ? { ...u, pendienteDeTurno: !cubiertos.has(`${u.id}:${u.sitio.id}`) } : u));
}

/** Quienes checan con su rostro (los de C2 y los clientes no). */
const ROLES_CON_ROSTRO = ['guardia', 'supervisor', 'admin', 'rh'];

/** Pone en cada persona que checa la situación de su rostro: por revisar, aprobado, rechazado o sin rostro (A-167). */
async function conRostro(usuarios: Usuario[]): Promise<Usuario[]> {
  const ids = usuarios.filter((u) => ROLES_CON_ROSTRO.includes(u.rol)).map((u) => u.id);
  if (ids.length === 0) return usuarios;
  const filas = await getPrisma().rostroGuardia.findMany({
    where: { usuarioId: { in: ids }, reemplazadoEn: null },
    orderBy: { id: 'asc' },
    select: { usuarioId: true, estado: true },
  });
  const estado = new Map(filas.map((f) => [f.usuarioId, f.estado]));
  return usuarios.map((u) => (ROLES_CON_ROSTRO.includes(u.rol) ? { ...u, rostro: estado.get(u.id) ?? 'sin_rostro' } : u));
}

export class PrismaUsuariosRepository extends UsuariosRepository {
  async findById(id: number) {
    const u = await getPrisma().usuario.findUnique({ where: { id }, select });
    return u && (await conRostro(await conPendientes([toUsuario(u)])))[0];
  }

  async findByEmail(email: string) {
    const u = await getPrisma().usuario.findUnique({ where: { email }, select });
    return u && (await conPendientes([toUsuario(u)]))[0];
  }

  async findPaged(
    { q, rol, estado, propietarioId, sinAsignar, cartera, rostro }: UsuarioFiltroData,
    { page, limit }: PaginationQuery,
  ): Promise<Paginated<Usuario>> {
    const where: Prisma.UsuarioWhereInput = {
      ...(estado === 'activos' && { deletedAt: null }),
      ...(estado === 'baja' && { deletedAt: { not: null } }),
      ...(rol && { rol: { clave: rol } }),
      ...(rostro === 'sin_rostro' && { rol: { clave: rol ?? { in: ROLES_CON_ROSTRO } }, rostros: { none: { reemplazadoEn: null } } }),
      ...(rostro && rostro !== 'sin_rostro' && { rostros: { some: { reemplazadoEn: null, estado: rostro } } }),
      ...(cartera && {
        OR: [{ propietarioId: cartera.adminId }, { id: { in: [cartera.adminId, ...cartera.tambien] } }],
      }),
      ...(!cartera && sinAsignar && { propietarioId: null, esSuperAdmin: false }),
      ...(!cartera && !sinAsignar && propietarioId && { propietarioId }),
      ...(q && {
        AND: [
          {
            OR: [
              { nombre: { contains: q } },
              { email: { contains: q } },
              { telefono: { contains: q } },
              { telefonoPersonal: { contains: q } },
            ],
          },
        ],
      }),
    };
    const prisma = getPrisma();
    const [rows, total] = await prisma.$transaction([
      prisma.usuario.findMany({
        where,
        select,
        orderBy: [{ deletedAt: 'asc' }, { nombre: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.usuario.count({ where }),
    ]);
    return { items: await conRostro(await conPendientes(rows.map(toUsuario))), total, page, limit };
  }

  countAccesosActivos(clienteId: number) {
    return getPrisma().usuario.count({ where: { clienteId, activo: true, deletedAt: null, rol: { clave: 'cliente' } } });
  }

  countSuperAdmins() {
    return getPrisma().usuario.count({ where: { esSuperAdmin: true, deletedAt: null } });
  }

  async setSuperAdmin(id: number, valor: boolean) {
    await getPrisma().usuario.update({ where: { id }, data: { esSuperAdmin: valor } });
  }

  async turnoActivo(id: number) {
    return (await getPrisma().turno.count({ where: { id, activo: true } })) > 0;
  }

  async create({ rol, propietarioId, sitioId, supervisorId, turnoId, ...data }: UsuarioCreateData) {
    const u = await getPrisma().usuario.create({
      data: {
        ...data,
        rol: { connect: { clave: rol } },
        ...(propietarioId && { propietario: { connect: { id: propietarioId } } }),
        ...(sitioId && { sitio: { connect: { id: sitioId } } }),
        ...(supervisorId && { supervisor: { connect: { id: supervisorId } } }),
        ...(turnoId && { turno: { connect: { id: turnoId } }, turnoDesde: fechaADate(hoyISO()) }),
      },
      select,
    });
    return (await conPendientes([toUsuario(u)]))[0];
  }

  async update(id: number, { rol, sitioId, supervisorId, turnoId, ...data }: UsuarioUpdateData) {
    // Al cambiarle el rol, sus permisos personalizados dejan de tener sentido (eran respecto al rol anterior): se borran (A-156).
    if (rol) {
      const actual = await getPrisma().usuario.findUnique({ where: { id }, select: { rol: { select: { clave: true } } } });
      if (actual && actual.rol.clave !== rol) await getPrisma().usuarioPermiso.deleteMany({ where: { usuarioId: id } });
    }
    const u = await getPrisma().usuario.update({
      where: { id },
      data: {
        ...data,
        ...(rol && { rol: { connect: { clave: rol } } }),
        ...(sitioId !== undefined && { sitio: sitioId === null ? { disconnect: true } : { connect: { id: sitioId } } }),
        ...(supervisorId !== undefined && { supervisor: supervisorId === null ? { disconnect: true } : { connect: { id: supervisorId } } }),
        // Al elegir un turno, "desde hoy" es el punto de partida si sus días son un ciclo.
        ...(turnoId !== undefined && {
          turno: turnoId === null ? { disconnect: true } : { connect: { id: turnoId } },
          turnoDesde: turnoId === null ? null : fechaADate(hoyISO()),
        }),
      },
      select,
    });
    return (await conPendientes([toUsuario(u)]))[0];
  }

  async softDelete(id: number) {
    await getPrisma().usuario.update({ where: { id }, data: { activo: false, deletedAt: new Date() } });
  }

  async restore(id: number) {
    await getPrisma().usuario.update({ where: { id }, data: { activo: true, deletedAt: null } });
  }

  async countAdminsActivos() {
    return getPrisma().usuario.count({ where: { deletedAt: null, activo: true, rol: { clave: 'admin' } } });
  }

  async soltarCartera(adminId: number) {
    const db = getPrisma();
    const donde = { propietarioId: adminId };
    const data = { propietarioId: null };
    const [usuarios, clientes, grupos] = await db.$transaction([
      db.usuario.updateMany({ where: donde, data }),
      db.cliente.updateMany({ where: donde, data }),
      db.grupoGuardias.updateMany({ where: donde, data }),
    ]);
    return { usuarios: usuarios.count, clientes: clientes.count, grupos: grupos.count };
  }

  async setPasswordTemporal(id: number, passwordHash: string) {
    await getPrisma().usuario.update({
      where: { id },
      data: { passwordHash, debeCambiarPassword: true, intentosFallidos: 0, bloqueadoHasta: null },
    });
  }

  async revocarSesiones(id: number) {
    await getPrisma().refreshToken.updateMany({
      where: { usuarioId: id, revocadoEn: null },
      data: { revocadoEn: new Date() },
    });
    // Baja o contraseña temporal: también se quitan sus perfiles rápidos (A-40).
    await getPrisma().dispositivoUsuario.updateMany({
      where: { usuarioId: id, revocadoEn: null },
      data: { revocadoEn: new Date() },
    });
  }
}
