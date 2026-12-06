import { PERMISOS } from '@platinum/shared';
import { hasPermission } from '../../core/auth/authStore';
import type { SessionUser } from '../../core/auth/authStore';

/**
 * Revisar y aprobar rostros es un permiso (A-207): de partida lo traen administradores y RH, no los supervisores (A-119d, A-165).
 */
export const puedeRevisarRostros = (user: SessionUser | null | undefined) =>
  !!user && hasPermission(user, PERMISOS.ASISTENCIA_REVISAR_ROSTROS);
