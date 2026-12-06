import { PERMISOS } from '@platinum/shared';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';

/**
 * A dónde regresa el enlace «volver» de las pantallas de Asistencia (Rostros, Incidencias…): a Asistencia, o al Inicio para quien no
 * puede abrirla (Recursos Humanos llega a estas pantallas desde su menú, A-195).
 */
export function useVolverAsistencia() {
  const user = useAuthStore((s) => s.user);
  return hasPermission(user, PERMISOS.ASISTENCIA_VER) ? { to: '/asistencia', texto: 'Asistencia' } : { to: '/', texto: 'Inicio' };
}
