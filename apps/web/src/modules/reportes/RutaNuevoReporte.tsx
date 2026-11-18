import { Navigate } from 'react-router-dom';
import { ROLES } from '@platinum/shared';
import { useAuthStore } from '../../core/auth/authStore';
import { NuevoReportePage } from './NuevoReportePage';

/** El C2 levanta sus reportes con su propio formulario (A-100): si llega aquí a mano, vuelve a Reportes. */
export function RutaNuevoReporte() {
  const rol = useAuthStore((s) => s.user?.rol);
  return rol === ROLES.C2 ? <Navigate to="/reportes" replace /> : <NuevoReportePage />;
}
