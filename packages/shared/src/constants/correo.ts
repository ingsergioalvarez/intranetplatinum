import { ROLES, type Rol } from './roles';

/**
 * Correo de la empresa (A-128): el personal de Platinum (guardias, supervisores, administradores y operadores C2) usa un
 * correo de este dominio; los clientes y sus contactos, el suyo. Es el único lugar donde está el dominio.
 */
export const DOMINIO_CORREO_EMPRESA = 'platinumagency.com.mx';

/** Roles que llevan correo de la empresa: todos menos el cliente. */
export const ROLES_CON_CORREO_DE_EMPRESA: readonly Rol[] = (Object.values(ROLES) as Rol[]).filter((r) => r !== ROLES.CLIENTE);

export const llevaCorreoDeEmpresa = (rol: Rol | '' | undefined) => !!rol && ROLES_CON_CORREO_DE_EMPRESA.includes(rol);

export const esCorreoDeEmpresa = (email: string) => email.trim().toLowerCase().endsWith(`@${DOMINIO_CORREO_EMPRESA}`);

export const MENSAJE_CORREO_DE_EMPRESA = `El correo debe ser de la empresa (@${DOMINIO_CORREO_EMPRESA})`;

/**
 * Parte del correo antes de la arroba, a partir del nombre completo: el primer nombre y el apellido paterno, sin acentos ni
 * ñ, en minúsculas ("María Pérez López" → `maria.perez`). Con tres o más palabras toma la penúltima como apellido paterno;
 * con nombres compuestos ("María del Carmen López Ruiz") puede fallar y se corrige a mano. Las palabras de enlace (de, del,
 * la, las, los, y, e) no cuentan como nombre ni apellido (A-142): "Flor de María" no da `flor.de`. La fórmula del Excel de
 * carga sigue la regla anterior; al cargar, el sistema calcula la suya.
 */
export const PALABRAS_DE_ENLACE: readonly string[] = ['de', 'del', 'la', 'las', 'los', 'y', 'e'];

export function correoLocalDeNombre(nombre: string): string {
  const todas = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  // Sin las palabras de enlace; si el nombre fuera solo eso, se usan tal cual.
  const utiles = todas.filter((p) => !PALABRAS_DE_ENLACE.includes(p));
  const palabras = utiles.length > 0 ? utiles : todas;
  if (palabras.length === 0) return '';
  if (palabras.length === 1) return palabras[0];
  return `${palabras[0]}.${palabras.length === 2 ? palabras[1] : palabras[palabras.length - 2]}`;
}

/** `juan.perez@platinumagency.com.mx`, o '' si el nombre no da nada. */
export function correoDeEmpresaDeNombre(nombre: string): string {
  const local = correoLocalDeNombre(nombre);
  return local ? `${local}@${DOMINIO_CORREO_EMPRESA}` : '';
}

/** En el login se puede escribir solo la parte antes de la arroba: se le agrega el dominio de la empresa. */
export const completarCorreoDeEmpresa = (valor: string) => {
  const v = valor.trim();
  return v && !v.includes('@') ? `${v}@${DOMINIO_CORREO_EMPRESA}` : v;
};
