// ---------- Bitácora del sitio (A-112): qué ha pasado con el sitio, sus puestos, sus guardias y sus suplencias ----------

export const TIPOS_EVENTO_SITIO = ['sitio', 'puesto', 'guardia', 'suplencia'] as const;
export type TipoEventoSitio = (typeof TIPOS_EVENTO_SITIO)[number];

export const TIPO_EVENTO_SITIO_LABEL: Record<TipoEventoSitio, string> = {
  sitio: 'Sitio',
  puesto: 'Puestos',
  guardia: 'Guardias',
  suplencia: 'Suplencias',
};

/** Una línea de la bitácora del sitio, ya redactada. */
export interface EventoBitacoraSitio {
  id: string;
  /** ISO 8601. */
  fecha: string;
  /** Quién lo hizo (null = el sistema). */
  autor: string | null;
  tipo: TipoEventoSitio;
  texto: string;
}
