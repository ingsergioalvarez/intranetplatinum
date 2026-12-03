import { PERMISOS, ROLES } from '@platinum/shared';
import { hasPermission } from '../../core/auth/authStore';
import type { SessionUser } from '../../core/auth/authStore';

/**
 * Solo los administradores y RH revisan y aprueban rostros: los supervisores ya no (A-119d, A-165).
 */
export const puedeRevisarRostros = (user: SessionUser | null | undefined) =>
  !!user && (user.rol === ROLES.ADMIN || user.rol === ROLES.RH) && hasPermission(user, PERMISOS.ASISTENCIA_ROSTROS);
