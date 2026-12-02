import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { PERMISOS } from '@platinum/shared';
import { EmptyState } from '../../components/ui';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';

/**
 * Quien entró sin internet (sesión sin token, A-157) solo tiene Checar (y Mi ruta, A-132): la pantalla de su rol (Marcar para el guardia, Checar
 * en zonas para supervisores, administradores y RH). Lo demás necesita datos en vivo y dice "Sin conexión". Al volver la red la
 * sesión se abre sola y todo vuelve a verse.
 */
export function SoloChecarSinConexion({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const sinSesionReal = useAuthStore((s) => !!s.user && s.accessToken === '');
  const { pathname } = useLocation();
  if (!sinSesionReal) return <>{children}</>;

  const checador = hasPermission(user, PERMISOS.ASISTENCIA_MARCAR)
    ? '/marcar'
    : hasPermission(user, PERMISOS.ASISTENCIA_CHECAR_ZONA)
      ? '/checar'
      : null;
  if (pathname === '/' && checador) return <Navigate to={checador} replace />;
  if (checador && pathname === checador) return <>{children}</>;
  // Mi ruta (A-132) también funciona sin internet: las llegadas se guardan en el celular.
  if (pathname === '/mi-ruta' && hasPermission(user, PERMISOS.RUTAS_HACER)) return <>{children}</>;

  return (
    <EmptyState
      icon={<WifiOff className="size-10" />}
      title="Sin conexión"
      description="Esta sección necesita internet. Sin conexión puedes checar: se guarda en tu celular y se envía sola cuando vuelva la señal."
      action={
        checador ? (
          <Link to={checador} className="font-semibold text-brand-700 underline">
            Ir a Checar
          </Link>
        ) : undefined
      }
    />
  );
}
