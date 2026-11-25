import { componerDireccion, type Rol } from '@platinum/shared';
import { getPrisma } from '../../core/data/prisma';
import type { ContextoCarga, PlanCliente, PlanSitio } from './carga.validador';

export interface UsuarioNuevoCarga {
  nombre: string;
  email: string;
  telefono: string | null;
  telefonoPersonal: string | null;
  rol: Rol;
  propietarioId: number | null;
  sitioId: number | null;
  esComodin: boolean;
  supervisorId: number | null;
  passwordHash: string;
}

export interface SitioNuevoCarga extends Omit<PlanSitio, 'cliente' | 'supervisor' | 'fila'> {
  clienteId: number;
  supervisorId: number | null;
}

/** Lo que la carga masiva lee y crea (A-126). */
export abstract class CargaRepository {
  /** Lo que ya existe, para no duplicarlo. */
  abstract contexto(): Promise<ContextoCarga & { supervisorDeSitio: Map<number, number | null> }>;
  /** El administrador dueño de lo que se carga: activo y con rol de administrador. */
  abstract administrador(id: number): Promise<{ id: number; nombre: string } | null>;
  /** Cliente con su contacto principal, **sin acceso a la intranet** (el acceso se da después, cliente por cliente). */
  abstract crearCliente(c: PlanCliente, propietarioId: number): Promise<number>;
  abstract crearUsuario(u: UsuarioNuevoCarga): Promise<number>;
  /** Sitio con su puesto "General" aún sin horario: los requerimientos los capturan después. */
  abstract crearSitio(s: SitioNuevoCarga): Promise<number>;
}

export class PrismaCargaRepository extends CargaRepository {
  async contexto() {
    const db = getPrisma();
    const [clientes, sitios, usuarios, zonas] = await Promise.all([
      db.cliente.findMany({ where: { deletedAt: null }, select: { id: true, nombreComercial: true, rfc: true } }),
      db.sitio.findMany({ where: { deletedAt: null }, select: { id: true, nombre: true, supervisorId: true, cliente: { select: { id: true, nombreComercial: true } } } }),
      db.usuario.findMany({ select: { id: true, nombre: true, email: true, activo: true, deletedAt: true, rol: { select: { clave: true } } } }),
      db.zona.findMany({ where: { deletedAt: null }, orderBy: { id: 'asc' } }),
    ]);
    return {
      clientes: clientes.map((c) => ({ id: c.id, nombre: c.nombreComercial, rfc: c.rfc })),
      sitios: sitios.map((s) => ({ id: s.id, nombre: s.nombre, clienteId: s.cliente.id, clienteNombre: s.cliente.nombreComercial, supervisorId: s.supervisorId })),
      usuarios: usuarios.map((u) => ({ id: u.id, nombre: u.nombre, email: u.email, rol: u.rol.clave as Rol, activo: u.activo && !u.deletedAt })),
      zonas: zonas.map((z) => ({
        nombre: z.nombre,
        forma: (z.forma === 'poligono' ? 'poligono' : 'circulo') as 'circulo' | 'poligono',
        lat: Number(z.lat),
        lng: Number(z.lng),
        radioM: z.radioM,
        puntos: Array.isArray(z.puntos) ? (z.puntos as unknown as { lat: number; lng: number }[]) : null,
      })),
      supervisorDeSitio: new Map(sitios.map((s) => [s.id, s.supervisorId])),
    } as ContextoCarga & { supervisorDeSitio: Map<number, number | null> };
  }

  async administrador(id: number) {
    return getPrisma().usuario.findFirst({ where: { id, activo: true, deletedAt: null, rol: { clave: 'admin' } }, select: { id: true, nombre: true } });
  }

  async crearCliente(c: PlanCliente, propietarioId: number) {
    const r = await getPrisma().cliente.create({
      data: {
        nombreComercial: c.nombreComercial,
        razonSocial: c.razonSocial,
        rfc: c.rfc,
        giro: c.giro,
        direccionFiscal: c.direccionFiscal,
        telefono: c.telefono,
        email: c.email,
        propietarioId,
        contactos: {
          create: { nombre: c.contacto.nombre, puesto: c.contacto.puesto, telefono: c.contacto.telefono, email: c.contacto.email, esResponsable: true, recibeNotificaciones: true, prioridad: 0 },
        },
      },
      select: { id: true },
    });
    return r.id;
  }

  async crearUsuario(u: UsuarioNuevoCarga) {
    const r = await getPrisma().usuario.create({
      data: {
        nombre: u.nombre,
        email: u.email,
        telefono: u.telefono,
        telefonoPersonal: u.telefonoPersonal,
        passwordHash: u.passwordHash,
        debeCambiarPassword: true,
        esComodin: u.esComodin,
        rol: { connect: { clave: u.rol } },
        ...(u.propietarioId && { propietario: { connect: { id: u.propietarioId } } }),
        ...(u.sitioId && { sitio: { connect: { id: u.sitioId } } }),
        ...(u.supervisorId && { supervisor: { connect: { id: u.supervisorId } } }),
      },
      select: { id: true },
    });
    return r.id;
  }

  async crearSitio(s: SitioNuevoCarga) {
    const direccion = componerDireccion({ calle: s.calle, numExterior: s.numExterior, numInterior: s.numInterior, colonia: s.colonia, codigoPostal: s.codigoPostal, municipio: s.municipio, estado: s.estado });
    const r = await getPrisma().sitio.create({
      data: {
        clienteId: s.clienteId,
        nombre: s.nombre,
        direccion,
        calle: s.calle,
        numExterior: s.numExterior,
        numInterior: s.numInterior,
        colonia: s.colonia,
        codigoPostal: s.codigoPostal,
        municipio: s.municipio,
        estado: s.estado,
        referencias: s.referencias,
        lat: s.lat,
        lng: s.lng,
        supervisorId: s.supervisorId,
        // Todo sitio nace con su puesto; aquí aún sin horario (el estado "Sin horario" ya existe).
        puestos: { create: { nombre: 'General', presentes: 1 } },
      },
      select: { id: true },
    });
    return r.id;
  }
}
