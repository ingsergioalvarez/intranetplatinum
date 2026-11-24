import { z } from 'zod';

/** Texto opcional: vacío o solo espacios se guarda como null. */
export const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .transform((v) => v || null)
    .nullish();

export const MENSAJE_TELEFONO = 'El teléfono debe tener 10 dígitos';

/** Deja solo los 10 dígitos de un teléfono de México (quita espacios, guiones, paréntesis y el +52). */
export function normalizarTelefono(v: string): string {
  let d = v.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('52')) d = d.slice(2);
  return d;
}

const telefonoTexto = z
  .string()
  .trim()
  .refine((v) => /^[\d\s()+.-]*$/.test(v), { message: MENSAJE_TELEFONO, abort: true });

/** Teléfono obligatorio: exactamente 10 dígitos (se guardan sin espacios ni guiones). */
export const telefonoRequerido = (mensajeVacio = 'Escribe el teléfono (10 dígitos)') =>
  telefonoTexto
    .refine((v) => v.length > 0, { message: mensajeVacio, abort: true })
    .transform(normalizarTelefono)
    .pipe(z.string().regex(/^\d{10}$/, MENSAJE_TELEFONO));

/** Teléfono opcional: vacío se guarda como null; si se escribe, exactamente 10 dígitos. */
export const telefonoOpcional = () =>
  telefonoTexto
    .transform((v) => (v ? normalizarTelefono(v) : null))
    .pipe(z.string().regex(/^\d{10}$/, MENSAJE_TELEFONO).nullable())
    .nullish();

/** Coordenada opcional (número o texto, p. ej. desde un formulario multipart). */
export const coordenada = (min: number, max: number) =>
  z
    .union([z.number(), z.string().trim()])
    .transform((v) => (v === '' ? null : Number(v)))
    .pipe(z.number().min(min, 'Coordenada fuera de rango').max(max, 'Coordenada fuera de rango').nullable())
    .nullish();

/** Fecha `AAAA-MM-DD` (sin hora; se interpreta en la zona del negocio). */
export const fechaSchema = z.iso.date('Fecha inválida');

/** Id numérico que puede llegar como texto (query o multipart). */
export const idCoerce = (mensaje = 'Selecciona una opción') =>
  z.coerce.number(mensaje).int().positive(mensaje);
