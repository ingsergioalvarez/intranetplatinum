import { z } from 'zod';

// ---------- Carga masiva de clientes, sitios, supervisores y guardias (A-126) ----------

export const HOJAS_CARGA = ['clientes', 'supervisores', 'sitios', 'guardias'] as const;
export type HojaCarga = (typeof HOJAS_CARGA)[number];

/** Nombre de cada hoja en el Excel de carga (A-125). */
export const HOJA_CARGA_NOMBRE: Record<HojaCarga, string> = {
  clientes: 'Clientes',
  supervisores: 'Administradores y supervisores',
  sitios: 'Sitios',
  guardias: 'Guardias',
};

export interface ColumnaCarga {
  clave: string;
  titulo: string;
  /** Texto del encabezado del Excel, ya normalizado (sin acentos, asteriscos ni paréntesis). */
  encabezado: string;
  obligatoria?: boolean;
  /** Ancho sugerido en la tabla de la pantalla. */
  ancho?: number;
}

/** Normaliza un encabezado del Excel: "Teléfono del cliente (opcional)" → "telefono del cliente". */
export function normalizarEncabezado(h: string): string {
  return h
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[*.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Las columnas que se leen de cada hoja (las demás del Excel —enlaces, fórmulas, dudas— se ignoran). */
export const COLUMNAS_CARGA: Record<HojaCarga, ColumnaCarga[]> = {
  clientes: [
    { clave: 'cliente', titulo: 'Cliente', encabezado: 'cliente', obligatoria: true, ancho: 180 },
    { clave: 'razonSocial', titulo: 'Razón social', encabezado: 'razon social', obligatoria: true, ancho: 200 },
    { clave: 'rfc', titulo: 'RFC', encabezado: 'rfc', ancho: 120 },
    { clave: 'giro', titulo: 'Giro', encabezado: 'giro', ancho: 120 },
    { clave: 'direccionFiscal', titulo: 'Dirección fiscal', encabezado: 'direccion fiscal', ancho: 220 },
    { clave: 'telefono', titulo: 'Teléfono del cliente', encabezado: 'telefono del cliente', ancho: 130 },
    { clave: 'correo', titulo: 'Correo del cliente', encabezado: 'correo del cliente', ancho: 180 },
    { clave: 'contacto', titulo: 'Contacto principal', encabezado: 'contacto principal', obligatoria: true, ancho: 170 },
    { clave: 'cargo', titulo: 'Cargo del contacto', encabezado: 'cargo del contacto', obligatoria: true, ancho: 140 },
    { clave: 'telefonoContacto', titulo: 'Teléfono del contacto', encabezado: 'telefono del contacto', obligatoria: true, ancho: 130 },
    { clave: 'correoContacto', titulo: 'Correo del contacto', encabezado: 'correo del contacto', obligatoria: true, ancho: 200 },
  ],
  supervisores: [
    { clave: 'nombre', titulo: 'Nombre completo', encabezado: 'nombre completo', obligatoria: true, ancho: 200 },
    { clave: 'rol', titulo: 'Rol', encabezado: 'rol', obligatoria: true, ancho: 120 },
    { clave: 'telefono', titulo: 'Teléfono de la empresa', encabezado: 'telefono de la empresa', obligatoria: true, ancho: 130 },
    { clave: 'telefonoPersonal', titulo: 'Teléfono personal', encabezado: 'telefono personal', ancho: 130 },
    { clave: 'correo', titulo: 'Correo de la empresa', encabezado: 'correo de la empresa', ancho: 240 },
    { clave: 'zona', titulo: 'Zona principal', encabezado: 'zona principal', ancho: 110 },
  ],
  sitios: [
    { clave: 'zona', titulo: 'Zona', encabezado: 'zona', ancho: 100 },
    { clave: 'cliente', titulo: 'Cliente', encabezado: 'cliente', obligatoria: true, ancho: 170 },
    { clave: 'sitio', titulo: 'Sitio', encabezado: 'sitio', obligatoria: true, ancho: 220 },
    { clave: 'supervisor', titulo: 'Supervisor del sitio', encabezado: 'supervisor del sitio', ancho: 170 },
    { clave: 'coordenadas', titulo: 'Coordenadas', encabezado: 'coordenadas', obligatoria: true, ancho: 190 },
    { clave: 'calle', titulo: 'Calle', encabezado: 'calle', ancho: 160 },
    { clave: 'numExterior', titulo: 'Núm. ext.', encabezado: 'num exterior', ancho: 80 },
    { clave: 'numInterior', titulo: 'Núm. int.', encabezado: 'num interior', ancho: 80 },
    { clave: 'colonia', titulo: 'Colonia', encabezado: 'colonia', ancho: 140 },
    { clave: 'codigoPostal', titulo: 'C.P.', encabezado: 'cp', ancho: 70 },
    { clave: 'municipio', titulo: 'Alcaldía o municipio', encabezado: 'alcaldia o municipio', ancho: 150 },
    { clave: 'estado', titulo: 'Estado', encabezado: 'estado', ancho: 130 },
    { clave: 'referencias', titulo: 'Referencias', encabezado: 'referencias', ancho: 200 },
  ],
  guardias: [
    { clave: 'nombre', titulo: 'Nombre completo', encabezado: 'nombre completo', obligatoria: true, ancho: 200 },
    { clave: 'telefono', titulo: 'Teléfono de la empresa', encabezado: 'telefono de la empresa', obligatoria: true, ancho: 130 },
    { clave: 'telefonoPersonal', titulo: 'Teléfono personal', encabezado: 'telefono personal', ancho: 130 },
    { clave: 'correo', titulo: 'Correo de la empresa', encabezado: 'correo de la empresa', ancho: 240 },
    { clave: 'tipo', titulo: 'Tipo', encabezado: 'tipo', obligatoria: true, ancho: 100 },
    { clave: 'sitio', titulo: 'Sitio (guardia fijo)', encabezado: 'sitio', ancho: 220 },
    { clave: 'supervisorComodin', titulo: 'Supervisor del comodín', encabezado: 'supervisor del comodin', ancho: 170 },
  ],
};

/** Una fila leída del Excel: su número en la hoja y sus valores como texto. */
export interface FilaCarga {
  fila: number;
  [clave: string]: string | number;
}

export interface DatosCarga {
  clientes: FilaCarga[];
  supervisores: FilaCarga[];
  sitios: FilaCarga[];
  guardias: FilaCarga[];
}

export const MAX_FILAS_CARGA = 300;

const filaCargaSchema = z.object({ fila: z.number().int().min(1) }).catchall(z.string().max(500));

/** Lo que viaja entre la pantalla y el servidor al revisar o cargar (los datos ya pueden venir corregidos a mano). */
export const cargaSchema = z.object({
  administradorId: z.coerce.number().int().positive('Elige el administrador dueño'),
  datos: z.object({
    clientes: z.array(filaCargaSchema).max(MAX_FILAS_CARGA),
    supervisores: z.array(filaCargaSchema).max(MAX_FILAS_CARGA),
    sitios: z.array(filaCargaSchema).max(MAX_FILAS_CARGA),
    guardias: z.array(filaCargaSchema).max(MAX_FILAS_CARGA),
  }),
});
/** Lo que se manda al servidor: el administrador dueño y los datos (ya corregidos, si hace falta). */
export interface CargaInput {
  administradorId: number;
  datos: DatosCarga;
}

export const cargaLeerSchema = z.object({ administradorId: z.coerce.number().int().positive('Elige el administrador dueño') });

/**
 * Qué pasará con cada fila al cargar: se crea, ya existe (se salta), aviso (se salta o se crea con una observación) o tiene
 * un error (no se carga hasta corregirla).
 */
export type EstadoFilaCarga = 'crear' | 'existe' | 'aviso' | 'error';

export interface ErrorCampoCarga {
  /** Clave de la columna; vacío si es de toda la fila. */
  campo: string;
  mensaje: string;
  /** Lo que probablemente quiso escribir ("Luis Mora"). */
  sugerencia?: string;
}

export interface ResultadoFilaCarga {
  fila: number;
  estado: EstadoFilaCarga;
  errores: ErrorCampoCarga[];
  /** Observaciones que no bloquean (zona que no coincide, sitio sin supervisor…). */
  avisos: string[];
  /** Correo que se asignará (el del archivo o el generado). */
  correo?: string;
  /** Para los guardias: la cadena a la que quedan ligados. */
  liga?: string;
}

export interface ValidacionCarga {
  hojas: Record<HojaCarga, ResultadoFilaCarga[]>;
  /** Cuántas filas hay de cada estado, por hoja. */
  resumen: Record<HojaCarga, Record<EstadoFilaCarga, number>>;
}

export interface LecturaCarga {
  datos: DatosCarga;
  validacion: ValidacionCarga;
}

export interface FilaFallidaCarga {
  hoja: HojaCarga;
  fila: number;
  mensaje: string;
}

export interface ResultadoCarga {
  creados: Record<HojaCarga, number>;
  fallidos: FilaFallidaCarga[];
  /** Excel con las contraseñas temporales de lo creado, en base64: se entrega una sola vez. */
  credenciales: { nombreArchivo: string; base64: string } | null;
}

export interface ArchivoDescargable {
  nombreArchivo: string;
  base64: string;
}
