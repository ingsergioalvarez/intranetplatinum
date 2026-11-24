import { PERMISOS, ROLES } from '@platinum/shared';
import { hasPermission } from '../../core/auth/authStore';
import type { SessionUser } from '../../core/auth/authStore';

/**
 * Solo el administrador (dueño de la cartera; la jefa ve todo) revisa y aprueba rostros: los supervisores ya no (A-119d).
 * El servidor hace cumplir el límite de cartera; aquí solo se esconde lo que no les toca.
 */
export const puedeRevisarRostros = (user: SessionUser | null | undefined) =>
  !!user && user.rol === ROLES.ADMIN && hasPermission(user, PERMISOS.ASISTENCIA_ROSTROS);
