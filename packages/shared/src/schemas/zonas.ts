import { z } from 'zod';
import { distanciaMetros } from './asistencia';

// ---------- Zonas (A-117): dónde pueden checar supervisores y administradores ----------

/** Radio de una zona en forma de círculo: de 100 m a 50 km. */
export const ZONA_RADIO_MIN_M = 100;
export const ZONA_RADIO_MAX_M = 50_000;
/** Puntos que se pueden poner al dibujar una zona. */
export const ZONA_PUNTOS_MIN = 3;
export const ZONA_PUNTOS_MAX = 100;

export const FORMAS_ZONA = ['circulo', 'poligono'] as const;
export type FormaZona = (typeof FORMAS_ZONA)[number];

export const FORMA_ZONA_LABEL: Record<FormaZona, string> = {
  circulo: 'Círculo',
  poligono: 'Dibujada',
};

const coordenada = (min: number, max: number, nombre: string) =>
  z.coerce
    .number(`Escribe la ${nombre}`)
    .refine((n) => n >= min && n <= max, `La ${nombre} va de ${min} a ${max}`);

const lat = coordenada(-90, 90, 'latitud');
const lng = coordenada(-180, 180, 'longitud');

export const puntoZonaSchema = z.object({ lat, lng });
export type PuntoZona = z.output<typeof puntoZonaSchema>;

const base = {
  nombre: z.string().trim().min(2, 'Escribe el nombre de la zona').max(100, 'Máximo 100 caracteres'),
  /** Base principal: solo una zona lo es (la que se marca quita la marca a la anterior). */
  esBase: z.boolean().default(false),
  notas: z
    .string()
    .trim()
    .max(300, 'Máximo 300 caracteres')
    .optional()
    .transform((v) => v || null),
};

/** Círculo: un centro y un radio. */
const circuloSchema = z.object({
  ...base,
  forma: z.literal('circulo'),
  lat,
  lng,
  radioM: z.coerce
    .number('Escribe el radio')
    .int('Solo metros enteros')
    .min(ZONA_RADIO_MIN_M, `Mínimo ${ZONA_RADIO_MIN_M} m`)
    .max(ZONA_RADIO_MAX_M, 'Máximo 50 km'),
});

/** Dibujada: las esquinas de la zona. */
const poligonoSchema = z.object({
  ...base,
  forma: z.literal('poligono'),
  puntos: z
    .array(puntoZonaSchema)
    .min(ZONA_PUNTOS_MIN, `Pon al menos ${ZONA_PUNTOS_MIN} puntos`)
    .max(ZONA_PUNTOS_MAX, `Máximo ${ZONA_PUNTOS_MAX} puntos`),
});

export const zonaSchema = z.discriminatedUnion('forma', [circuloSchema, poligonoSchema], 'Elige la forma de la zona');
export type ZonaInput = z.input<typeof zonaSchema>;
export type ZonaData = z.output<typeof zonaSchema>;

/** Una zona tal como la ve la pantalla. */
export interface Zona {
  id: number;
  nombre: string;
  esBase: boolean;
  forma: FormaZona;
  /** Centro del círculo, o el centro de las esquinas si es dibujada (para centrar el mapa). */
  lat: number;
  lng: number;
  /** Solo en círculos. */
  radioM: number | null;
  /** Solo en zonas dibujadas. */
  puntos: PuntoZona[] | null;
  notas: string | null;
  /** Posición entre todas las zonas: da su color en el mapa. */
  orden: number;
  /** Sitios con coordenadas que caen dentro (dato calculado, no una asignación). */
  sitios: number;
  /** Clientes distintos de esos sitios (A-117b). */
  clientes: number;
  /** Supervisores activos que checan en esta zona (A-118). */
  supervisores: number;
  deletedAt: string | null;
}

/** Un sitio de la lista de clientes y sitios de las zonas (A-117b); sin coordenadas aún puede estar en la lista. */
export interface SitioDeZona {
  id: number;
  nombre: string;
  /** Nombre comercial y razón social del cliente. */
  cliente: { id: number; nombre: string; razonSocial: string };
  supervisor: { id: number; nombre: string } | null;
  lat: number | null;
  lng: number | null;
}

/** Un sitio con coordenadas: se dibuja en el mapa. */
export type SitioEnMapa = SitioDeZona & { lat: number; lng: number };

export interface ZonasVista {
  zonas: Zona[];
  sitios: SitioEnMapa[];
  /** Sitios activos que no tienen coordenadas y por eso no salen en el mapa (salen en la lista). */
  sitiosSinCoordenadas: SitioDeZona[];
  /** Cuántos son (igual a `sitiosSinCoordenadas.length`). */
  sinCoordenadas: number;
  /** false = quien consulta no puede ver clientes: no se le mandan sitios ni clientes, solo las zonas. */
  clientes: boolean;
  /** Supervisores activos que no tienen ninguna zona activa (A-118). */
  supervisoresSinZona: { id: number; nombre: string }[];
}

/** Centro de unas esquinas (promedio simple: basta para centrar el mapa y poner la etiqueta). */
export function centroDePuntos(puntos: PuntoZona[]): { lat: number; lng: number } {
  const n = puntos.length || 1;
  return {
    lat: puntos.reduce((s, p) => s + p.lat, 0) / n,
    lng: puntos.reduce((s, p) => s + p.lng, 0) / n,
  };
}

/** ¿El punto cae dentro de las esquinas? (rayo hacia un lado; en zonas chicas la tierra se toma plana). */
function dentroDelPoligono(punto: { lat: number; lng: number }, puntos: PuntoZona[]): boolean {
  let dentro = false;
  for (let i = 0, j = puntos.length - 1; i < puntos.length; j = i++) {
    const a = puntos[i];
    const b = puntos[j];
    const cruza = a.lat > punto.lat !== b.lat > punto.lat && punto.lng < ((b.lng - a.lng) * (punto.lat - a.lat)) / (b.lat - a.lat) + a.lng;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

/** ¿El punto está dentro de la zona (círculo o dibujada)? */
export function puntoEnZona(
  zona: Pick<Zona, 'forma' | 'lat' | 'lng' | 'radioM' | 'puntos'>,
  punto: { lat: number; lng: number },
): boolean {
  if (zona.forma === 'circulo') return zona.radioM !== null && distanciaMetros(punto, zona) <= zona.radioM;
  return !!zona.puntos && zona.puntos.length >= ZONA_PUNTOS_MIN && dentroDelPoligono(punto, zona.puntos);
}

/** "150 m", "5 km", "2.5 km" */
export function textoRadio(m: number): string {
  if (m < 1000) return `${m} m`;
  const km = m / 1000;
  return `${Number.isInteger(km) ? km : km.toFixed(1)} km`;
}

// ---------- Zonas de los supervisores (A-118) ----------

/** Una zona activa, para elegirla al crear o editar a un supervisor. */
export interface ZonaCatalogo {
  id: number;
  nombre: string;
  esBase: boolean;
  forma: FormaZona;
  radioM: number | null;
  /** Posición entre todas las zonas: da su color. */
  orden: number;
}

/** Una zona de un supervisor; `activa: false` = la zona está de baja (se conserva la asignación). */
export interface ZonaDeSupervisor {
  id: number;
  nombre: string;
  orden: number;
  activa: boolean;
}

/** Un supervisor activo con sus zonas. `sinZona` = no tiene ninguna zona activa. */
export interface SupervisorConZonas {
  id: number;
  nombre: string;
  email: string;
  zonas: ZonaDeSupervisor[];
  sinZona: boolean;
}

/** Zonas de un supervisor: al menos una (se reemplaza el conjunto de zonas activas). */
export const asignarZonasSchema = z.object({
  zonaIds: z
    .array(z.coerce.number().int().positive())
    .min(1, 'Elige al menos una zona')
    .max(200)
    .transform((ids) => [...new Set(ids)]),
});
export type AsignarZonasInput = z.input<typeof asignarZonasSchema>;
export type AsignarZonasData = z.output<typeof asignarZonasSchema>;

export const agregarSupervisorSchema = z.object({ usuarioId: z.coerce.number().int().positive('Elige un supervisor') });
export type AgregarSupervisorInput = z.input<typeof agregarSupervisorSchema>;

export const supervisorDeZonaParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  usuarioId: z.coerce.number().int().positive(),
});

/** Un supervisor de una zona; `otrasZonas` = cuántas OTRAS zonas activas tiene (0 = esta es la única). */
export interface SupervisorDeZona {
  id: number;
  nombre: string;
  email: string;
  otrasZonas: number;
}

export interface SupervisoresDeZona {
  asignados: SupervisorDeZona[];
  /** Supervisores activos que todavía no tienen esta zona. */
  disponibles: { id: number; nombre: string; email: string }[];
}

/** Filtros del Excel de clientes y sitios de las zonas (A-121): los mismos de la pestaña Clientes. */
export const zonasExcelFiltroSchema = z.object({
  zonaId: z.coerce.number().int().positive().optional(),
  clienteId: z.coerce.number().int().positive().optional(),
  /** Busca en cliente, razón social, sitio y supervisor. */
  q: z.string().trim().max(100).optional(),
  /** Solo los que tienen coordenadas pero caen fuera de todas las zonas. */
  fuera: z.stringbool().optional(),
  /** Solo los que no tienen coordenadas. */
  sinCoordenadas: z.stringbool().optional(),
});
export type ZonasExcelFiltro = z.infer<typeof zonasExcelFiltroSchema>;
