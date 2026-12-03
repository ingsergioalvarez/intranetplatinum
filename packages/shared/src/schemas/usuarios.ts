import { z } from 'zod';
import { MENSAJE_CORREO_DE_EMPRESA, esCorreoDeEmpresa, llevaCorreoDeEmpresa } from '../constants/correo';
import { ROLES, type Rol } from '../constants/roles';
import { paginationQuerySchema } from './pagination';
import { telefonoOpcional } from './comunes';

const roles = Object.values(ROLES) as [Rol, ...Rol[]];

/** Guardias y supervisores deben tener un teléfono de contacto: es el que se marca en una emergencia (A-60). */
export const ROLES_CON_TELEFONO: readonly Rol[] = [ROLES.GUARDIA, ROLES.SUPERVISOR];
export const MENSAJE_TELEFONO_OBLIGATORIO = 'Escribe el teléfono de contacto (puede ser el de la empresa)';

/** Por qué se cambia de sitio a un guardia que ya tenía turno (A-127): se guarda siempre el motivo. */
export const MOTIVOS_CAMBIO_SITIO = ['reasignacion', 'solicitud_cliente', 'cambio_supervisor', 'otro'] as const;
export type MotivoCambioSitio = (typeof MOTIVOS_CAMBIO_SITIO)[number];

export const MOTIVO_CAMBIO_SITIO_LABEL: Record<MotivoCambioSitio, string> = {
  reasignacion: 'Reasignación operativa',
  solicitud_cliente: 'Solicitud del cliente',
  cambio_supervisor: 'Cambio de supervisor',
  otro: 'Otro',
};

/** "Reasignación operativa", o el texto escrito si eligió "Otro". */
export const textoMotivoCambioSitio = (motivo: MotivoCambioSitio, texto?: string | null) =>
  motivo === 'otro' ? (texto?.trim() ?? '') : MOTIVO_CAMBIO_SITIO_LABEL[motivo];

const idOpcional = z.coerce.number().int().positive().nullish();

/** Quién checa en zonas y por eso puede llevar un turno del catálogo (A-144). */
export const ROLES_CON_TURNO_DE_ZONA: readonly Rol[] = [ROLES.SUPERVISOR, ROLES.ADMIN, ROLES.RH];

const usuarioBaseSchema = z.object({
  nombre: z.string().trim().min(3, 'Escribe el nombre completo').max(120),
  email: z.string().trim().toLowerCase().pipe(z.email('Correo inválido').max(160)),
  /** Teléfono de contacto: puede ser el compartido de la empresa. Obligatorio en guardias y supervisores. */
  telefono: telefonoOpcional(),
  /** Número personal, opcional: si lo tiene, es el que se marca primero. */
  telefonoPersonal: telefonoOpcional(),
  rol: z.enum(roles, 'Selecciona un rol'),
  /** Guardia fijo (A-127): el sitio al que pertenece, aunque todavía no tenga turno. Obligatorio al registrarlo. */
  sitioId: idOpcional,
  /** Guardia comodín: no tiene sitio fijo, se mueve entre los de la cartera de su supervisor. */
  esComodin: z.boolean().optional(),
  /** Supervisor del comodín. */
  supervisorId: idOpcional,
  /** Turno del catálogo de quien checa en zonas (A-144); vacío = horario base. */
  turnoId: idOpcional,
});

/**
 * Alta de usuario. El personal de la empresa lleva correo de su dominio (A-128); los clientes se dan de alta desde sus
 * contactos, no aquí.
 */
export const usuarioCreateSchema = usuarioBaseSchema
  .superRefine((v, ctx) => {
    if (llevaCorreoDeEmpresa(v.rol) && !esCorreoDeEmpresa(v.email)) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: MENSAJE_CORREO_DE_EMPRESA });
    }
  })
  .superRefine(reglasDelUsuario);

/**
 * Las mismas reglas sin exigir el dominio de la empresa: para editar a quien ya existía con otro correo y no se le toca
 * (el servidor solo exige el dominio cuando cambia el correo).
 */
export const usuarioCreateSinDominioSchema = usuarioBaseSchema.superRefine(reglasDelUsuario);

function reglasDelUsuario(v: z.infer<typeof usuarioBaseSchema>, ctx: z.RefinementCtx) {
  if (ROLES_CON_TELEFONO.includes(v.rol) && !v.telefono) {
    ctx.addIssue({ code: 'custom', path: ['telefono'], message: MENSAJE_TELEFONO_OBLIGATORIO });
  }
  if (v.rol === ROLES.GUARDIA) {
    if (v.esComodin) {
      if (!v.supervisorId) ctx.addIssue({ code: 'custom', path: ['supervisorId'], message: 'Elige el supervisor del comodín' });
      if (v.sitioId) ctx.addIssue({ code: 'custom', path: ['sitioId'], message: 'El comodín no lleva sitio fijo' });
    } else if (!v.sitioId) {
      ctx.addIssue({ code: 'custom', path: ['sitioId'], message: 'Elige el sitio del guardia' });
    }
  } else if (v.sitioId || v.esComodin || v.supervisorId) {
    ctx.addIssue({ code: 'custom', path: ['rol'], message: 'Solo los guardias llevan sitio o supervisor' });
  }
  if (v.turnoId && !ROLES_CON_TURNO_DE_ZONA.includes(v.rol)) {
    ctx.addIssue({ code: 'custom', path: ['turnoId'], message: 'Solo supervisores, administradores y RH llevan turno de checadas' });
  }
}

export type UsuarioCreate = z.infer<typeof usuarioCreateSchema>;

/**
 * Al cambiar de sitio a un guardia que ya tenía turno se pide el motivo (lista + "otro" con texto); el servidor lo exige
 * cuando hace falta.
 */
export const usuarioUpdateSchema = usuarioBaseSchema
  .extend({
    motivoSitio: z.enum(MOTIVOS_CAMBIO_SITIO).optional(),
    motivoSitioTexto: z
      .string()
      .trim()
      .max(150, 'Máximo 150 caracteres')
      .optional()
      .transform((v) => v || undefined),
  })
  .partial()
  .superRefine((v, ctx) => {
    if (v.motivoSitio === 'otro' && (v.motivoSitioTexto?.length ?? 0) < 3) {
      ctx.addIssue({ code: 'custom', path: ['motivoSitioTexto'], message: 'Escribe el motivo' });
    }
  });

export type UsuarioUpdate = z.infer<typeof usuarioUpdateSchema>;

export const ESTADOS_USUARIO = ['activos', 'baja', 'todos'] as const;
export type EstadoUsuarioFiltro = (typeof ESTADOS_USUARIO)[number];

export const usuarioFiltroSchema = paginationQuerySchema.extend({
  /** Busca en nombre, correo y teléfono. */
  q: z.string().trim().max(100).optional(),
  rol: z.enum(roles).optional(),
  estado: z.enum(ESTADOS_USUARIO).default('activos'),
  /** Solo el super admin: los de un admin (A-65). */
  propietarioId: z.coerce.number().int().positive().optional(),
  /** Solo el super admin: los que no tienen dueño (A-65). */
  sinAsignar: z.stringbool().optional(),
  /** Situación de su rostro (A-167). */
  rostro: z.enum(['pendiente', 'aprobado', 'rechazado', 'sin_rostro']).optional(),
});

export type UsuarioFiltro = z.infer<typeof usuarioFiltroSchema>;

/** Usuario tal como lo expone la API (fechas en ISO). */
export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  telefono: string | null;
  telefonoPersonal: string | null;
  rol: Rol;
  /** Turno del catálogo con el que checa en zonas (A-144); null = horario base. */
  turnoId?: number | null;
  turno?: { id: number; nombre: string } | null;
  /** Cuántos permisos tiene distintos a los de su rol (A-156); se borran si le cambian el rol. */
  permisosPersonalizados?: number;
  /** Super admin (A-65). */
  esSuperAdmin: boolean;
  /** Admin dueño (A-65); null = sin asignar. */
  propietario: { id: number; nombre: string } | null;
  /** Si es un usuario de un cliente (A-101): el cliente al que pertenece; se administra desde sus contactos. */
  cliente?: { id: number; nombre: string } | null;
  /** Guardia fijo (A-127): su sitio, con o sin turno. */
  sitio?: { id: number; nombre: string; cliente: string } | null;
  /** Guardia comodín (A-127). */
  esComodin?: boolean;
  /** Supervisor del comodín. */
  supervisor?: { id: number; nombre: string } | null;
  /** Tiene sitio pero todavía ninguna asignación (turno) en él: su supervisor se la pone después. */
  pendienteDeTurno?: boolean;
  /** Situación de su rostro (A-167); solo en la lista y la ficha, y solo de quienes checan. */
  rostro?: 'pendiente' | 'aprobado' | 'rechazado' | 'sin_rostro' | null;
  activo: boolean;
  debeCambiarPassword: boolean;
  bloqueadoHasta: string | null;
  ultimoAcceso: string | null;
  createdAt: string;
  deletedAt: string | null;
}

/** Un guardia que pertenece a un sitio pero todavía no tiene turno en él (A-127). */
export interface GuardiaPendiente {
  id: number;
  nombre: string;
  telefono: string | null;
}

/** Un sitio que se puede elegir al dar de alta o cambiar a un guardia (A-127). */
export interface OpcionSitio {
  id: number;
  nombre: string;
  /** Nombre comercial del cliente. */
  cliente: string;
  supervisor: { id: number; nombre: string } | null;
}

/** Respuesta de alta y de reset: la contraseña temporal se muestra una sola vez (D-012). */
export interface UsuarioConPassword {
  usuario: Usuario;
  passwordTemporal: string;
}

export type EtiquetaTelefono = 'personal' | 'empresa';

/** A qué número se llama a una persona: el personal si lo tiene, si no el de contacto (empresa). */
export interface ContactoTelefono {
  nombre: string;
  telefono: string | null;
  telefonoEtiqueta: EtiquetaTelefono | null;
}

export function telefonoDeContacto(u: {
  telefono?: string | null;
  telefonoPersonal?: string | null;
}): { telefono: string | null; telefonoEtiqueta: EtiquetaTelefono | null } {
  if (u.telefonoPersonal) return { telefono: u.telefonoPersonal, telefonoEtiqueta: 'personal' };
  if (u.telefono) return { telefono: u.telefono, telefonoEtiqueta: 'empresa' };
  return { telefono: null, telefonoEtiqueta: null };
}
