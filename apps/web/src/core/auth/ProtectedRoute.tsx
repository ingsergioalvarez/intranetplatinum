import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { Permiso, Rol } from '@platinum/shared';
import { EmptyState, Spinner } from '../../components/ui';
import { hasPermission, hasRole, useAuthStore } from './authStore';

interface ProtectedRouteProps {
  children: ReactNode;
  /** Permiso granular requerido (el admin pasa siempre). */
  permiso?: Permiso;
  /** Basta con uno de estos permisos (A-196: la pantalla que abren a la vez quien la gestiona y quien solo la lee). */
  algunPermiso?: Permiso[];
  /** Roles permitidos; vacío = cualquier rol con sesión. */
  roles?: Rol[];
  /** Solo el super admin (A-65). */
  superAdmin?: boolean;
  /** Admite usuarios con contraseña temporal (solo la pantalla para cambiarla, D-012). */
  allowTemporaryPassword?: boolean;
}

/** Exige sesión (y opcionalmente permiso/rol). Sin sesión redirige a /login conservando el destino. */
export function ProtectedRoute({ children, permiso, algunPermiso, roles, superAdmin, allowTemporaryPassword }: ProtectedRouteProps) {
  const { user, restoring, loggedOut } = useAuthStore();
  const location = useLocation();

  if (restoring) return <FullScreenSpinner />;

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={loggedOut ? undefined : { from: location.pathname + location.search }}
      />
    );
  }

  if (user.debeCambiarPassword && !allowTemporaryPassword) {
    return <Navigate to="/cambiar-password" replace />;
  }

  const conAlguno = !algunPermiso || algunPermiso.some((p) => hasPermission(user, p));
  if (!hasRole(user, roles) || !hasPermission(user, permiso) || !conAlguno || (superAdmin && !user.esSuperAdmin)) {
    return <EmptyState title="Sin acceso" description="No tienes permiso para ver esta sección." />;
  }

  return <>{children}</>;
}

export function FullScreenSpinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-brand-600">
      <Spinner className="size-8" />
    </div>
  );
}
