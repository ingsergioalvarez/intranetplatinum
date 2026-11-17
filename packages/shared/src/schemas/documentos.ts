import { z } from 'zod';
import { paginationQuerySchema } from './pagination';

/**
 * Documentos membretados (A-91): cartas e informes que se escriben en una hoja con el membrete de la empresa y se
 * emiten en PDF con folio y QR de verificación. El texto se guarda como estructura (formato del editor), no como HTML
 * libre: así solo existen los elementos permitidos y el PDF los dibuja igual que la pantalla.
 */
export const TIPOS_DOCUMENTO = ['incidencia', 'carta', 'interno'] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];
export const TIPO_DOCUMENTO_LABEL: Record<TipoDocumento, string> = {
  incidencia: 'Informe de incidencia',
  carta: 'Carta libre',
  interno: 'Documento interno de guardia',
};

/** Categorías del informe de incidencia: cada una arranca con un borrador genérico con huecos por llenar. */
export const CATEGORIAS_INCIDENCIA = [
  'agresion',
  'estado_inconveniente',
  'robo',
  'abandono',
  'acceso_no_autorizado',
  'dano',
  'accidente',
  'retardos_faltas',
  'otra',
] as const;
export type CategoriaIncidencia = (typeof CATEGORIAS_INCIDENCIA)[number];
export const CATEGORIA_INCIDENCIA_LABEL: Record<CategoriaIncidencia, string> = {
  agresion: 'Agresión o riña',
  estado_inconveniente: 'Guardia en estado inconveniente',
  robo: 'Robo o faltante',
  abandono: 'Abandono de servicio o falta',
  acceso_no_autorizado: 'Acceso no autorizado',
  dano: 'Daño a instalaciones',
  accidente: 'Accidente o lesión',
  retardos_faltas: 'Retardos y faltas reiteradas',
  otra: 'Otra',
};

export const ESTADOS_DOCUMENTO = ['borrador', 'emitido'] as const;
export type EstadoDocumento = (typeof ESTADOS_DOCUMENTO)[number];
export const ESTADO_DOCUMENTO_LABEL: Record<EstadoDocumento, string> = { borrador: 'Borrador', emitido: 'Emitido' };

// ---------- Contenido del editor ----------

export const ALINEACIONES = ['left', 'center', 'right', 'justify'] as const;
export const TAMANOS_TEXTO = ['chico', 'normal', 'grande'] as const;
export const FUENTES_TEXTO = ['sans', 'serif', 'mono'] as const;
export type TamanoTexto = (typeof TAMANOS_TEXTO)[number];
export type FuenteTexto = (typeof FUENTES_TEXTO)[number];
export const TAMANO_TEXTO_LABEL: Record<TamanoTexto, string> = { chico: 'Chico', normal: 'Normal', grande: 'Grande' };
export const FUENTE_TEXTO_LABEL: Record<FuenteTexto, string> = { sans: 'Sans', serif: 'Serif', mono: 'Mono' };

export interface MarcaTexto {
  type: 'bold' | 'italic' | 'underline' | 'textStyle';
  attrs?: Record<string, unknown>;
}
export interface NodoDocumento {
  type: string;
  attrs?: Record<string, unknown>;
  content?: NodoDocumento[];
  text?: string;
  marks?: MarcaTexto[];
}
export interface ContenidoDocumento {
  type: 'doc';
  content: NodoDocumento[];
}

const TIPOS_NODO = [
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'horizontalRule',
  'hardBreak',
  'text',
] as const;

const marcaSchema = z.object({
  type: z.enum(['bold', 'italic', 'underline', 'textStyle']),
  attrs: z.record(z.string(), z.unknown()).optional(),
});

const nodoSchema: z.ZodType<NodoDocumento> = z.lazy(() =>
  z.object({
    type: z.enum(TIPOS_NODO),
    attrs: z.record(z.string(), z.unknown()).optional(),
    content: z.array(nodoSchema).max(2000).optional(),
    text: z.string().max(30_000).optional(),
    marks: z.array(marcaSchema).max(6).optional(),
  }),
);

/** Máximo del contenido serializado (unos 200 KB). */
export const CONTENIDO_MAX_BYTES = 200_000;

export const contenidoDocumentoSchema = z
  .object({ type: z.literal('doc'), content: z.array(nodoSchema).max(2000) })
  .refine((c) => JSON.stringify(c).length <= CONTENIDO_MAX_BYTES, 'El documento es demasiado largo');

/** Contenido vacío: un párrafo sin texto. */
export const contenidoVacio = (): ContenidoDocumento => ({ type: 'doc', content: [{ type: 'paragraph' }] });

// ---------- Firmas y oficinas ----------

export const firmaDocumentoSchema = z.object({
  rol: z.string().trim().min(1, 'Escribe el cargo de quien firma').max(40),
  leyenda: z.string().trim().max(40).default(''),
});
export type FirmaDocumento = z.infer<typeof firmaDocumentoSchema>;
export const MAX_FIRMAS = 6;
export const firmasDocumentoSchema = z.array(firmaDocumentoSchema).max(MAX_FIRMAS, `Máximo ${MAX_FIRMAS} firmas`);

export const MODOS_OFICINA = ['ambas', 'naucalpan', 'tlalnepantla', 'otra'] as const;
export type ModoOficina = (typeof MODOS_OFICINA)[number];
export const MODO_OFICINA_LABEL: Record<ModoOficina, string> = {
  ambas: 'Las dos oficinas',
  naucalpan: 'Solo Naucalpan',
  tlalnepantla: 'Solo Tlalnepantla',
  otra: 'Otra dirección',
};

export const direccionOtraSchema = z.object({
  lugar: z.string().trim().min(1, 'Escribe el nombre del lugar').max(40),
  direccion1: z.string().trim().min(1, 'Escribe la dirección').max(80),
  direccion2: z.string().trim().max(80).default(''),
  telefono: z.string().trim().max(30).default(''),
});
export type DireccionOtra = z.infer<typeof direccionOtraSchema>;

export const oficinasDocumentoSchema = z
  .object({ modo: z.enum(MODOS_OFICINA), otra: direccionOtraSchema.nullish() })
  .superRefine((v, ctx) => {
    if (v.modo === 'otra' && !v.otra) {
      ctx.addIssue({ code: 'custom', path: ['otra'], message: 'Escribe la dirección' });
    }
  });
export type OficinasDocumento = z.infer<typeof oficinasDocumentoSchema>;

export interface OficinaEmpresa {
  lugar: string;
  /** Dirección en dos renglones. */
  direccion: [string, string];
  telefono: string;
}

/** Oficinas de la empresa para el pie de los documentos: un solo lugar para pantalla y PDF. */
export const OFICINAS_EMPRESA: OficinaEmpresa[] = [
  {
    lugar: 'Naucalpan',
    direccion: ['Purépechas No. 23, Col. Santa Cruz Acatlán', 'Naucalpan de Juárez, Estado de México, C.P. 53150'],
    telefono: '55 9489 6895',
  },
  {
    lugar: 'Tlalnepantla',
    direccion: ['Cerro de las Campanas No. 3, Col. San Andrés Atenco', 'Tlalnepantla de Baz, Estado de México, C.P. 54040'],
    telefono: '55 2271 0087',
  },
];

/** Oficinas que salen en el pie de un documento según lo elegido: las dos, una o una dirección propia. */
export function oficinasDelDocumento(o: OficinasDocumento): OficinaEmpresa[] {
  if (o.modo === 'naucalpan') return [OFICINAS_EMPRESA[0]];
  if (o.modo === 'tlalnepantla') return [OFICINAS_EMPRESA[1]];
  if (o.modo === 'otra' && o.otra) {
    return [{ lugar: o.otra.lugar, direccion: [o.otra.direccion1, o.otra.direccion2 ?? ''], telefono: o.otra.telefono ?? '' }];
  }
  return OFICINAS_EMPRESA;
}

export const FIRMAS_INICIALES: FirmaDocumento[] = [
  { rol: 'Supervisor', leyenda: '' },
  { rol: 'Administración', leyenda: '' },
];

// ---------- Entradas ----------

export const documentoCrearSchema = z.object({
  tipo: z.enum(TIPOS_DOCUMENTO, 'Elige el tipo de documento'),
  titulo: z.string().trim().max(120).optional(),
  /** Solo para el informe de incidencia. */
  categoria: z.enum(CATEGORIAS_INCIDENCIA).optional(),
});
export type DocumentoCrearData = z.infer<typeof documentoCrearSchema>;

/** Guardado del borrador: todo opcional y sin valores por omisión (un guardado parcial no pisa lo demás). */
export const documentoGuardarSchema = z.object({
  titulo: z.string().trim().min(1, 'Escribe un título').max(120).optional(),
  contenido: contenidoDocumentoSchema.optional(),
  firmas: firmasDocumentoSchema.optional(),
  oficinas: oficinasDocumentoSchema.optional(),
  enviarCliente: z.boolean().optional(),
  clienteDescarga: z.boolean().optional(),
  /** Reporte de asistencia que se anexa al PDF (null lo quita). Solo informes de incidencia. */
  anexoInformeId: z.number().int().positive().nullable().optional(),
});
export type DocumentoGuardarData = z.infer<typeof documentoGuardarSchema>;

export const documentoCorregirSchema = z.object({
  motivo: z.string().trim().min(5, 'Explica el motivo de la corrección').max(300),
});
export type DocumentoCorregirData = z.infer<typeof documentoCorregirSchema>;

export const documentosQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  tipo: z.enum(TIPOS_DOCUMENTO).optional(),
  estado: z.enum(ESTADOS_DOCUMENTO).optional(),
});
export type DocumentosQuery = z.infer<typeof documentosQuerySchema>;

// ---------- Salidas ----------

export interface DocumentoFila {
  id: number;
  folio: string | null;
  titulo: string;
  tipo: TipoDocumento;
  estado: EstadoDocumento;
  editado: boolean;
  enviarCliente: boolean;
  creadoPor: string | null;
  emitidoEn: string | null;
  updatedAt: string;
}

export interface AnexoDocumento {
  id: number;
  folio: string;
}

export interface Documento extends DocumentoFila {
  contenido: ContenidoDocumento;
  /** Borrador con el que nació (para comparar lo editado). */
  original: ContenidoDocumento;
  firmas: FirmaDocumento[];
  oficinas: OficinasDocumento;
  clienteDescarga: boolean;
  /** Reporte de asistencia anexado al final del PDF. */
  anexo: AnexoDocumento | null;
  codigo: string | null;
  emitidoPor: string | null;
  reemplaza: { id: number; folio: string } | null;
  reemplazadoPor: { id: number; folio: string } | null;
  motivoCorreccion: string | null;
  createdAt: string;
}

export interface VerificacionDocumento {
  folio: string;
  tipo: TipoDocumento;
  titulo: string;
  emitidoEn: string;
  codigoValido: boolean | null;
  vigente: boolean;
  reemplazadoPor: string | null;
}

/** Folio `DOC-AAAA-NNNNNN`. */
export const folioDocumento = (id: number, creado: Date) =>
  `DOC-${creado.getUTCFullYear()}-${String(id).padStart(6, '0')}`;

/** Texto plano de un contenido (para buscar y para saber si está vacío). */
export function textoDeContenido(c: ContenidoDocumento | NodoDocumento): string {
  if ('text' in c && typeof c.text === 'string') return c.text;
  const partes = (c.content ?? []).map(textoDeContenido);
  const bloque = ['paragraph', 'heading', 'listItem'].includes(c.type);
  return partes.join(bloque ? '' : '\n');
}

/**
 * Huecos por llenar del borrador: texto entre corchetes y en mayúsculas, como `[NOMBRE DEL GUARDIA]`.
 * El editor los resalta y, al emitir, se avisa si quedó alguno.
 */
export const HUECO_REGEX = /\[[A-ZÁÉÍÓÚÑ0-9][A-ZÁÉÍÓÚÑ0-9 /,.:()-]{1,60}\]/g;

export function contarHuecos(c: ContenidoDocumento): number {
  return (textoDeContenido(c).match(HUECO_REGEX) ?? []).length;
}
