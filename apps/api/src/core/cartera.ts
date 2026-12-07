import { PERMISOS, ROLES } from '@platinum/shared';
import type { AuthUser } from './types/auth';

/**
 * Carteras (A-65). Desde A-150 los administradores ya no se limitan por dueño: todos ven y administran lo mismo, igual que el
 * super admin. El dueño (`propietarioId`) se sigue guardando y sirve para decidir a quién le llega primero un aviso. Un
 * supervisor sigue viendo lo del administrador de su cartera.
 */
export const esSuperAdmin = (u: Pick<AuthUser, 'esSuperAdmin'>) => u.esSuperAdmin === true;

/**
 * Supervisor cuyos sitios limitan lo que ve (A-163): los supervisores ven por sus sitios, no por dueño. `undefined` = sin
 * límite (administradores, RH, super admin y los demás roles, que tienen sus propios límites).
 */
export function supervisorDe(u: Pick<AuthUser, 'id' | 'rol' | 'esSuperAdmin'>): number | undefined {
  return u.rol === ROLES.SUPERVISOR && !esSuperAdmin(u) ? u.id : undefined;
}

/**
 * Igual que `supervisorDe`, pero un supervisor con el permiso «Cobertura de todos los sitios» (A-222) no tiene límite: ve todos los
 * clientes y sitios para poder armar su cobertura. Solo se usa donde eso hace falta (lectura de clientes y sitios, puestos y
 * asignación de guardias); lo demás (reportes, privacidad, datos del cliente) sigue limitado a sus sitios con `supervisorDe`.
 */
export function supervisorDeCobertura(u: Pick<AuthUser, 'id' | 'rol' | 'esSuperAdmin' | 'permisos'>): number | undefined {
  if (u.permisos?.includes(PERMISOS.COBERTURAS_TODOS_LOS_SITIOS)) return undefined;
  return supervisorDe(u);
}

/** Cartera que no coincide con ningún dueño: el supervisor sin admin asignado no ve nada de ella. */
export const SIN_CARTERA = 0;

/**
 * Admin dueño por el que se filtra lo que ve este usuario: el del supervisor. `undefined` = sin límite de dueño: el super
 * admin, los administradores (A-150) y los roles con sus propios límites por sitio (guardia, cliente) o sin límite (RH).
 */
export function carteraDe(u: Pick<AuthUser, 'id' | 'rol' | 'esSuperAdmin' | 'propietarioId'>): number | undefined {
  if (esSuperAdmin(u)) return undefined;
  if (u.rol === ROLES.SUPERVISOR) return u.propietarioId ?? SIN_CARTERA;
  return undefined;
}

/** Dueño que se anota en lo que crea este usuario: él mismo (admin) o el admin de su supervisor. */
export function propietarioParaCrear(u: Pick<AuthUser, 'id' | 'rol' | 'esSuperAdmin' | 'propietarioId'>): number | null {
  if (u.rol === ROLES.SUPERVISOR) return u.propietarioId ?? null;
  return u.id;
}

/** ¿Algo con este dueño está dentro de lo que ve el usuario? (`undefined` = sin límite) */
export function enCartera(u: Pick<AuthUser, 'id' | 'rol' | 'esSuperAdmin' | 'propietarioId'>, propietarioId: number | null) {
  const cartera = carteraDe(u);
  return cartera === undefined || propietarioId === cartera;
}
