import { z } from 'zod';
import { paginationQuerySchema } from './pagination';

/** Bitácora completa de una persona, dentro de su perfil (A-166): todo lo que le pasó a su cuenta, junto y en orden. */
export const CATEGORIAS_PERFIL = ['cuenta', 'rostro', 'accesos', 'asistencia', 'sitio'] as const;
export type CategoriaPerfil = (typeof CATEGORIAS_PERFIL)[number];

export const CATEGORIA_PERFIL_LABEL: Record<CategoriaPerfil, string> = {
  cuenta: 'Cuenta',
  rostro: 'Rostro',
  accesos: 'Accesos',
  asistencia: 'Asistencia',
  sitio: 'Sitio',
};

export const bitacoraPerfilQuerySchema = paginationQuerySchema.extend({
  categoria: z.enum(CATEGORIAS_PERFIL).optional(),
});
export type BitacoraPerfilQuery = z.infer<typeof bitacoraPerfilQuerySchema>;

/** Una línea de la bitácora del perfil. El texto va en tercera persona y dice quién lo hizo. */
export interface EntradaPerfil {
  /** Único por origen (`b-12`, `a-340`, `i-7`). */
  id: string;
  cuando: string;
  categoria: CategoriaPerfil;
  texto: string;
  /** Quién lo hizo, si fue otra persona; null si fue la propia persona o el sistema. */
  quien: string | null;
  /** Foto de la evidencia (intento de rostro), si la hay. */
  foto: string | null;
}
