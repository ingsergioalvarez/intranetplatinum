import type { DiasTurno } from './turnos';
import { z } from 'zod';
import { fechaSchema, telefonoOpcional, telefonoRequerido, textoOpcional } from './comunes';
import type { ReglasAviso } from './avisos';
import { paginationQuerySchema } from './pagination';

const emailOpcional = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => v || null)
  .pipe(z.email('Correo inválido').max(160).nullable())
  .nullish();

/** RFC mexicano: 12 caracteres (persona moral) o 13 (persona física). */
const rfcOpcional = z
  .string()
  .trim()
  .toUpperCase()
  .transform((v) => v || null)
  .pipe(
    z
      .string()
      .regex(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/, 'RFC inválido (12 o 13 caracteres)')
      .nullable(),
  )
  .nullish();

// ---------- Clientes ----------

export const ESTATUS_CLIENTE = ['activo', 'suspendido'] as const;
export type EstatusCliente = (typeof ESTATUS_CLIENTE)[number];

export const ESTATUS_CLIENTE_LABEL: Record<EstatusCliente, string> = {
  activo: 'Activo',
  suspendido: 'Suspendido',
};

const clienteBase = z.object({
  nombreComercial: z.string().trim().min(2, 'Escribe el nombre comercial').max(150),
  razonSocial: z.string().trim().min(2, 'Escribe la razón social').max(200),
  rfc: rfcOpcional,
  giro: textoOpcional(100),
  direccionFiscal: textoOpcional(300),
  telefono: telefonoOpcional(),
  email: emailOpcional,
  estatus: z.enum(ESTATUS_CLIENTE),
  notas: textoOpcional(2000),
});

// Sin valores por defecto: un PATCH parcial no debe tocar campos omitidos (p. ej. estatus).
export const clienteUpdateSchema = clienteBase.partial();
export type ClienteUpdate = z.input<typeof clienteUpdateSchema>;

export const clienteFiltroSchema = paginationQuerySchema.extend({
  /** Busca en nombre comercial, razón social y RFC. */
  q: z.string().trim().max(100).optional(),
  estatus: z.enum(ESTATUS_CLIENTE).optional(),
  estado: z.enum(['activos', 'baja', 'todos']).default('activos'),
  /** Solo el super admin: los de un admin (A-65). */
  propietarioId: z.coerce.number().int().positive().optional(),
  /** Solo el super admin: los que no tienen dueño (A-65). */
  sinAsignar: z.stringbool().optional(),
});

export type ClienteFiltro = z.infer<typeof clienteFiltroSchema>;

export interface Cliente {
  id: number;
  nombreComercial: string;
  razonSocial: string;
  rfc: string | null;
  giro: string | null;
  direccionFiscal: string | null;
  telefono: string | null;
  email: string | null;
  logoUrl: string | null;
  estatus: EstatusCliente;
  notas: string | null;
  createdAt: string;
  deletedAt: string | null;
}

/** Fila de la lista de clientes con totales. */
export interface ClienteResumen extends Cliente {
  totalSitios: number;
  totalContactos: number;
  /** Nombre del primer responsable, para mostrar en la lista. */
  responsable: string | null;
  /** Admin dueño (A-65); null = sin asignar. */
  propietario: { id: number; nombre: string } | null;
}

// ---------- Contactos ----------

/**
 * Datos de un contacto del cliente (A-101): puesto, teléfono de la empresa y correo son obligatorios; el teléfono
 * personal es opcional. El principal (el primero) y hasta otro más pueden tener acceso a la intranet.
 */
export const contactoSchema = z.object({
  nombre: z.string().trim().min(2, 'Escribe el nombre').max(120),
  puesto: z.string().trim().min(2, 'Escribe el puesto').max(100),
  telefono: telefonoRequerido('Escribe el teléfono de la empresa (10 dígitos)'),
  celular: telefonoOpcional(),
  email: z.string().trim().toLowerCase().pipe(z.email('Correo inválido').max(160)),
  recibeNotificaciones: z.boolean().default(true),
});

export type ContactoInput = z.input<typeof contactoSchema>;
export type ContactoData = z.output<typeof contactoSchema>;

/** Alta de un contacto: puede darle acceso a la intranet en el mismo paso. */
export const contactoNuevoSchema = contactoSchema.extend({ conAcceso: z.boolean().default(false) });
export type ContactoNuevoInput = z.input<typeof contactoNuevoSchema>;
export type ContactoNuevoData = z.output<typeof contactoNuevoSchema>;

/** Todo cliente nace con su contacto principal, que tendrá acceso a la intranet (A-101). */
export const clienteCreateSchema = clienteBase.extend({
  estatus: z.enum(ESTATUS_CLIENTE).default('activo'),
  contactoPrincipal: contactoSchema,
});

export type ClienteCreate = z.input<typeof clienteCreateSchema>;
export type ClienteCreateData = z.output<typeof clienteCreateSchema>;

/** Acceso a la intranet de un contacto (el usuario con rol cliente ligado a él). */
export interface ContactoAcceso {
  usuarioId: number;
  /** false = el acceso se quitó (el contacto sigue; el usuario está dado de baja). */
  activo: boolean;
  ultimoAcceso: string | null;
  /** Aún no cambia la contraseña temporal. */
  debeCambiarPassword: boolean;
}

export interface Contacto {
  id: number;
  clienteId: number;
  nombre: string;
  puesto: string | null;
  telefono: string | null;
  celular: string | null;
  email: string | null;
  esResponsable: boolean;
  recibeNotificaciones: boolean;
  prioridad: number;
  /** Acceso a la intranet de este contacto; null = sin acceso. */
  acceso: ContactoAcceso | null;
}

/** Alta de contacto: trae la contraseña temporal si se le dio acceso (se muestra una sola vez). */
export type ContactoCreado = Contacto & { passwordTemporal: string | null };

// ---------- Sitios ----------

/** Radio de la geocerca de un sitio si no se indica otro (DA-36). */
export const RADIO_SITIO_DEFAULT_M = 100;

/** Estados de la república, para la dirección del sitio. */
export const ESTADOS_MX = [
  'Aguascalientes',
  'Baja California',
  'Baja California Sur',
  'Campeche',
  'Chiapas',
  'Chihuahua',
  'Ciudad de México',
  'Coahuila',
  'Colima',
  'Durango',
  'Guanajuato',
  'Guerrero',
  'Hidalgo',
  'Jalisco',
  'México',
  'Michoacán',
  'Morelos',
  'Nayarit',
  'Nuevo León',
  'Oaxaca',
  'Puebla',
  'Querétaro',
  'Quintana Roo',
  'San Luis Potosí',
  'Sinaloa',
  'Sonora',
  'Tabasco',
  'Tamaulipas',
  'Tlaxcala',
  'Veracruz',
  'Yucatán',
  'Zacatecas',
] as const;

/** Coordenada obligatoria (número o texto de un formulario). */
const coordenadaObligatoria = (min: number, max: number, nombre: string) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? (v.trim() === '' ? undefined : Number(v.trim())) : v),
    z.number(`Escribe la ${nombre}`).min(min, 'Coordenada fuera de rango').max(max, 'Coordenada fuera de rango'),
  );

const estadoOpcional = textoOpcional(60).refine((v) => !v || (ESTADOS_MX as readonly string[]).includes(v), 'Elige un estado de la lista');

const codigoPostalOpcional = z
  .string()
  .trim()
  .regex(/^(\d{5})?$/, 'El C.P. tiene 5 dígitos')
  .transform((v) => v || null)
  .nullish();

/**
 * Alta y edición de un sitio (A-103): nombre y coordenadas son obligatorios (sin ubicación no hay geocerca); la
 * dirección va en campos y es opcional. La dirección completa (`direccion`) la arma el servidor con esos campos.
 */
export const sitioSchema = z.object({
  nombre: z.string().trim().min(2, 'Escribe el nombre del sitio').max(150),
  referencias: textoOpcional(300),
  calle: textoOpcional(120),
  numExterior: textoOpcional(20),
  numInterior: textoOpcional(20),
  colonia: textoOpcional(100),
  codigoPostal: codigoPostalOpcional,
  municipio: textoOpcional(100),
  estado: estadoOpcional,
  lat: coordenadaObligatoria(-90, 90, 'latitud'),
  lng: coordenadaObligatoria(-180, 180, 'longitud'),
  /** Radio en metros para marcar asistencia (sitios grandes: plazas, bodegas). */
  radioM: z.coerce
    .number('Escribe el radio en metros')
    .int('Solo metros enteros')
    .min(20, 'Mínimo 20 m')
    .max(2000, 'Máximo 2,000 m')
    .default(RADIO_SITIO_DEFAULT_M),
});

/** Campos de la dirección de un sitio. */
export interface DireccionSitio {
  calle?: string | null;
  numExterior?: string | null;
  numInterior?: string | null;
  colonia?: string | null;
  codigoPostal?: string | null;
  municipio?: string | null;
  estado?: string | null;
}

/** "Calle 12 Int. 3, Col. Centro, C.P. 06000, Cuauhtémoc, Ciudad de México"; null si no hay ningún campo. */
export function componerDireccion(d: DireccionSitio): string | null {
  const limpio = (v?: string | null) => v?.trim() || '';
  const calle = [limpio(d.calle), limpio(d.numExterior)].filter(Boolean).join(' ');
  const partes = [
    [calle, limpio(d.numInterior) && `Int. ${limpio(d.numInterior)}`].filter(Boolean).join(' '),
    limpio(d.colonia) && `Col. ${limpio(d.colonia)}`,
    limpio(d.codigoPostal) && `C.P. ${limpio(d.codigoPostal)}`,
    limpio(d.municipio),
    limpio(d.estado),
  ].filter(Boolean);
  return partes.length ? partes.join(', ') : null;
}

/**
 * Lee unas coordenadas pegadas tal cual de Google Maps ("19.4326, -99.1332", con paréntesis, espacios o punto y
 * coma). null si no son exactamente dos números dentro de rango.
 */
export function parseCoordenadas(texto: string): { lat: number; lng: number } | null {
  const numeros = texto.match(/-?\d+(?:\.\d+)?/g);
  if (!numeros || numeros.length !== 2) return null;
  const [lat, lng] = numeros.map(Number);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

export type SitioInput = z.input<typeof sitioSchema>;
export type SitioData = z.output<typeof sitioSchema>;

export interface Sitio {
  id: number;
  clienteId: number;
  nombre: string;
  /** Dirección armada con los campos de abajo (A-103). */
  direccion: string | null;
  calle: string | null;
  numExterior: string | null;
  numInterior: string | null;
  colonia: string | null;
  codigoPostal: string | null;
  municipio: string | null;
  estado: string | null;
  referencias: string | null;
  lat: number | null;
  lng: number | null;
  radioM: number;
  deletedAt: string | null;
  /** Asignaciones (de guardia o de grupo) vigentes hoy. */
  asignacionesVigentes: number;
  /** Supervisor del sitio (DA-45): recibe sus avisos y revisa a sus guardias. */
  supervisor: { id: number; nombre: string } | null;
}

/** Asignar o quitar (null) el supervisor de un sitio (DA-45). */
export const supervisorSitioSchema = z.object({
  supervisorId: z.number().int().positive().nullable(),
});
export type SupervisorSitioInput = z.infer<typeof supervisorSitioSchema>;

/** Supervisor que se puede asignar a un sitio, con cuántos sitios tiene ya. */
export interface SupervisorOpcion {
  id: number;
  nombre: string;
  email: string;
  sitios: number;
}

// ---------- Asignación de sitios a guardias o grupos (F2-05, F2-07, D-017) ----------

/** Diurno, nocturno y mixto ya no se ofrecen (DA-32); se conservan en asignaciones viejas. */
export const TURNOS = ['24x24', '12x12', 'diurno', 'nocturno', 'mixto'] as const;
export type Turno = (typeof TURNOS)[number];

/** Turnos que se pueden asignar: jornada de 24 h o de 12 h desde la hora de entrada (DA-32). */
export const TURNOS_JORNADA = ['24x24', '12x12'] as const;
export type TurnoJornada = (typeof TURNOS_JORNADA)[number];

export const HORAS_TURNO: Record<TurnoJornada, number> = { '24x24': 24, '12x12': 12 };

export const TURNO_LABEL: Record<Turno, string> = {
  '24x24': '24 h',
  '12x12': '12 h',
  diurno: 'Diurno',
  nocturno: 'Nocturno',
  mixto: 'Mixto',
};

export const esTurnoJornada = (t: Turno | null | undefined): t is TurnoJornada =>
  t === '24x24' || t === '12x12';

/** Hora de salida del turno: entrada + 24 h (misma hora) o + 12 h. */
export function horaSalidaTurno(turno: TurnoJornada, entrada: string): string {
  const [h, m] = entrada.split(':').map(Number);
  return `${String((h + HORAS_TURNO[turno]) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** `08:00` → `8:00 a.m.`; `20:30` → `8:30 p.m.` */
export function horaLegible(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}

export const TIPOS_ASIGNACION = ['fija', 'temporal', 'eventual'] as const;
export type TipoAsignacion = (typeof TIPOS_ASIGNACION)[number];

export const TIPO_ASIGNACION_LABEL: Record<TipoAsignacion, string> = {
  fija: 'Fija',
  temporal: 'Temporal',
  eventual: 'Eventual',
};

export const TIPO_ASIGNACION_DESCRIPCION: Record<TipoAsignacion, string> = {
  fija: 'Desde una fecha, sin fecha de término',
  temporal: 'Por un periodo: del día de inicio al de término',
  eventual: 'Un evento puntual de uno o pocos días, con horario',
};

/** Días máximos de una asignación eventual. */
export const MAX_DIAS_EVENTUAL = 7;

/** Hora `HH:MM` (24 h). */
export const horaSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:MM)');

const idOpcional = z.coerce.number().int().positive().nullish();
const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export const asignacionCreateSchema = z
  .object({
    /** Exactamente uno: guardia suelto o grupo. */
    usuarioId: idOpcional,
    grupoId: idOpcional,
    tipo: z.enum(TIPOS_ASIGNACION, 'Elige el tipo de asignación'),
    turno: z.enum(TURNOS).nullish(),
    desde: fechaSchema,
    hasta: fechaSchema.nullish(),
    horaInicio: horaSchema.nullish(),
    horaFin: horaSchema.nullish(),
  })
  .superRefine((a, ctx) => {
    const error = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (!!a.usuarioId === !!a.grupoId) error('usuarioId', 'Elige un guardia o un grupo');
    if (a.hasta && a.hasta < a.desde) error('hasta', 'Debe ser igual o posterior a la fecha de inicio');
    if (a.tipo === 'fija' && a.hasta) error('hasta', 'Una asignación fija no tiene fecha de término');
    if (a.tipo === 'temporal' && !a.hasta) error('hasta', 'Indica hasta cuándo');
    if (a.tipo !== 'eventual') {
      if (!esTurnoJornada(a.turno)) error('turno', 'Elige un turno de 24 h o de 12 h');
      if (!a.horaInicio) error('horaInicio', 'Indica la hora de entrada');
    }
    if (a.tipo === 'eventual') {
      if (!a.horaInicio) error('horaInicio', 'Indica la hora de inicio');
      if (!a.horaFin) error('horaFin', 'Indica la hora de término');
      if (a.hasta && diasEntre(a.desde, a.hasta) >= MAX_DIAS_EVENTUAL) {
        error('hasta', `Un evento dura máximo ${MAX_DIAS_EVENTUAL} días`);
      }
    }
  });

export type AsignacionCreate = z.input<typeof asignacionCreateSchema>;
export type AsignacionCreateData = z.output<typeof asignacionCreateSchema>;

export const asignacionUpdateSchema = z.object({
  /** Turno del catálogo (DA-37): copia su jornada y horario. */
  turnoId: z.coerce.number().int().positive().optional(),
  turno: z.enum(TURNOS_JORNADA, 'Elige un turno de 24 h o de 12 h').optional(),
  /** Hora de entrada (fija/temporal); la salida se recalcula. */
  horaInicio: horaSchema.optional(),
  hasta: fechaSchema.nullish(),
});

export type AsignacionUpdate = z.infer<typeof asignacionUpdateSchema>;

/**
 * Último día en que el sitio es visible: fija = sin fin; temporal = hasta;
 * eventual = último día del evento, +1 si el horario cruza la medianoche.
 */
export function calcularVigenteHasta(
  a: Pick<AsignacionCreateData, 'tipo' | 'desde' | 'hasta' | 'horaInicio' | 'horaFin'>,
): string | null {
  if (a.tipo !== 'eventual') return a.hasta ?? null;
  const ultimo = a.hasta ?? a.desde;
  if (a.horaInicio && a.horaFin && a.horaFin <= a.horaInicio) {
    return new Date(Date.parse(`${ultimo}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  }
  return ultimo;
}

export interface Asignacion {
  id: number;
  sitioId: number;
  tipo: TipoAsignacion;
  /** Uno de los dos. */
  guardia: { id: number; nombre: string; email: string; telefono: string | null } | null;
  grupo: { id: number; nombre: string; integrantes: number } | null;
  turno: Turno | null;
  horaInicio: string | null;
  horaFin: string | null;
  /** Turno del catálogo (DA-37); null en eventos, asignaciones anteriores o si se borró el turno. */
  turnoCatalogo: { id: number; nombre: string } | null;
  /** Puesto del sitio que cubre (A-102); null en las anteriores a los puestos y en eventos. */
  puestoId?: number | null;
  /** Copia del horario del turno: horas de trabajo y qué días (null en eventos y anteriores). */
  horas: number | null;
  dias: DiasTurno | null;
  desde: string;
  hasta: string | null;
  vigente: boolean;
}

/**
 * Un guardia de un sitio del cliente (A-38). Datos básicos para el portal del cliente: nombre, foto aprobada,
 * horario y fechas; sin correo, teléfono, retardos ni alertas.
 */
export interface GuardiaDeMiSitio {
  id: number;
  nombre: string;
  /** Foto del registro, solo si está aprobada. */
  foto: string | null;
  tipo: TipoAsignacion;
  turno: Turno | null;
  horaInicio: string | null;
  horaFin: string | null;
  horas: number | null;
  dias: DiasTurno | null;
  desde: string;
  hasta: string | null;
  /** Su grupo, si lo asignaron por grupo. */
  grupo: string | null;
  /** Viene de otro sitio a cubrir (cobertura). */
  cobertura: boolean;
  /** Empieza después de hoy. */
  programada: boolean;
  /** Se asignó en los últimos días. */
  nuevo: boolean;
}

/** Un sitio del cliente con los guardias asignados (vigentes y próximos) y los que lo cubren (`GET /sitios/del-cliente`). */
export interface SitioConMisGuardias {
  id: number;
  nombre: string;
  guardias: GuardiaDeMiSitio[];
}

/** Sitio asignado hoy al guardia en sesión, directo o por grupo (`GET /sitios/mios`). */
export interface MiSitio {
  asignacionId: number;
  tipo: TipoAsignacion;
  /** Nombre del grupo si la asignación es por grupo. */
  grupo: string | null;
  turno: Turno | null;
  horaInicio: string | null;
  horaFin: string | null;
  horas: number | null;
  dias: DiasTurno | null;
  desde: string;
  hasta: string | null;
  sitio: Pick<Sitio, 'id' | 'nombre' | 'direccion' | 'referencias' | 'lat' | 'lng' | 'radioM'>;
  cliente: { id: number; nombreComercial: string };
  /** Cubre este sitio (DA-39): mientras dura, sus sitios propios quedan en pausa. */
  cobertura?: { id: number; motivo: string; cubreA: string | null } | null;
  /** Días próximos en que no le toca por un cambio de turno aprobado (TC-22). */
  pausas?: string[];
}

// ---------- Grupos de guardias (F2-06) ----------

export const grupoSchema = z.object({
  nombre: z.string().trim().min(2, 'Escribe el nombre del grupo').max(80),
  descripcion: textoOpcional(255),
});

export type GrupoInput = z.input<typeof grupoSchema>;
export type GrupoData = z.output<typeof grupoSchema>;

export const integrantesSchema = z.object({
  usuarioIds: z.array(z.coerce.number().int().positive()).max(300),
});

export interface Grupo {
  id: number;
  nombre: string;
  descripcion: string | null;
  deletedAt: string | null;
  /** Admin dueño (A-65); null = sin asignar. */
  propietario: { id: number; nombre: string } | null;
  integrantes: { id: number; nombre: string; email: string }[];
  /** Sitios asignados al grupo vigentes hoy. */
  asignacionesVigentes: number;
}

export interface ClienteDetalle extends Cliente {
  contactos: Contacto[];
  sitios: Sitio[];
  reglasAviso: ReglasAviso;
  /** Usuarios con rol cliente ligados a este cliente (portal F5-01). */
  accesos: AccesoCliente[];
}

// ---------- Acceso del cliente (A-29) ----------

/** Máximo de usuarios con acceso por cliente: los dos ven lo mismo, cada uno desde su cuenta. */
export const MAX_ACCESOS_CLIENTE = 2;

export const accesoClienteNuevoSchema = z.object({
  nombre: z.string().trim().min(2, 'Escribe el nombre').max(120),
  email: z.string().trim().toLowerCase().pipe(z.email('Correo inválido').max(160)),
});
export type AccesoClienteNuevo = z.output<typeof accesoClienteNuevoSchema>;

/** Liga a un usuario cliente que ya existe (elegido de la lista, nunca por correo escrito). */
export const accesoClienteExistenteSchema = z.object({ usuarioId: z.coerce.number().int().positive() });

/** Crear un usuario nuevo, o ligar uno existente de rol cliente. */
export const accesoClienteSchema = z.union([accesoClienteExistenteSchema, accesoClienteNuevoSchema]);
export type AccesoClienteData = z.output<typeof accesoClienteSchema>;

/** Usuario cliente sin cliente asignado, que se puede ligar. */
export interface UsuarioClienteDisponible {
  id: number;
  nombre: string;
  email: string;
}

export interface AccesoCliente {
  id: number;
  nombre: string;
  email: string;
  activo: boolean;
  ultimoAcceso: string | null;
  /** Aún no cambia la contraseña temporal. */
  debeCambiarPassword: boolean;
}

/** Alta de cliente: trae al contacto principal con su acceso y la contraseña temporal (se muestra una sola vez). */
export type ClienteCreado = ClienteResumen & { acceso: AccesoCliente; passwordTemporal: string };

/** `passwordTemporal` es null cuando se ligó un usuario cliente que ya existía. */
export interface AccesoClienteCreado {
  acceso: AccesoCliente;
  passwordTemporal: string | null;
}
