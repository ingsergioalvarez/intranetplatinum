import { z } from 'zod';
import type { TipoMarcacion } from './asistencia';

/**
 * Alertas de rostro para Recursos Humanos (A-195): las checadas que pasaron con «Verificación baja» o «Posible pantalla».
 * No bloquean a nadie; RH las revisa con la foto y las marca como revisadas.
 */
export const TIPOS_ALERTA_ROSTRO = ['rostro_no_coincide', 'posible_pantalla'] as const;
export type TipoAlertaRostro = (typeof TIPOS_ALERTA_ROSTRO)[number];

export const ALERTA_ROSTRO_LABEL: Record<TipoAlertaRostro, string> = {
  rostro_no_coincide: 'Verificación baja',
  posible_pantalla: 'Posible pantalla o foto',
};

/** Cuántos días hacia atrás se miran las alertas sin revisar. */
export const DIAS_ALERTAS_ROSTRO = 30;

export const alertasRostroQuerySchema = z.object({
  tipo: z.enum(TIPOS_ALERTA_ROSTRO).optional(),
  /** Clave del rol (`guardia`, `supervisor`…). */
  rol: z.string().trim().max(40).optional(),
  /** Busca por nombre. */
  q: z.string().trim().max(80).optional(),
});
export type AlertasRostroQuery = z.infer<typeof alertasRostroQuerySchema>;

export interface PersonaAlertaRostro {
  id: number;
  nombre: string;
  /** Clave del rol (para mostrar «Nombre (Rol)» con `nombreConRol`). */
  rol: string;
  /** Foto de su rostro registrado (firmada), si tiene. */
  foto: string | null;
}

/** Una persona con alertas sin revisar. */
export interface AlertaRostroPersona {
  usuario: PersonaAlertaRostro;
  /** Alertas sin revisar en los últimos 30 días. */
  total: number;
  porTipo: Record<TipoAlertaRostro, number>;
  /** La checada con alerta más reciente (ISO). */
  ultima: string;
}

export interface ListaAlertasRostro {
  items: AlertaRostroPersona[];
  /** Personas con alertas sin revisar (sin aplicar el filtro de tipo, rol ni búsqueda). */
  personas: number;
  dias: number;
}

/** Una checada con alerta, con su foto. */
export interface AlertaRostroChecada {
  /** `s-12` (checada en un sitio) o `z-7` (checada en una zona). */
  id: string;
  origen: 'sitio' | 'zona';
  tipo: TipoMarcacion;
  registradaEn: string;
  alertas: TipoAlertaRostro[];
  /** Foto de la checada (firmada). */
  foto: string | null;
  /** Sitio o zona donde checó. */
  lugar: string | null;
  /** Puntaje del detector de pantalla (0 a 1), solo si se guardó. */
  puntaje: number | null;
}

export interface DetalleAlertasRostro {
  usuario: PersonaAlertaRostro;
  checadas: AlertaRostroChecada[];
  /** Cuándo y quién revisó por última vez las alertas de esta persona. */
  revisadaEn: string | null;
  revisadaPor: string | null;
}
