import type { RequestHandler } from 'express';
import { superAdminPasa, type Rol } from '@platinum/shared';
import { HttpError } from '../errors/HttpError';
import { verifyAccessToken } from '../security/jwt';
import type { AuthUser } from '../types/auth';

function createAuthenticate(permitirPasswordTemporal: boolean): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return next(HttpError.unauthorized());
    }
    try {
      req.user = verifyAccessToken(header.slice(7));
    } catch {
      return next(new HttpError(401, 'TOKEN_INVALID', 'Sesión inválida o expirada'));
    }
    if (req.user.debeCambiarPassword && !permitirPasswordTemporal) {
      return next(
        new HttpError(403, 'PASSWORD_CHANGE_REQUIRED', 'Debes cambiar tu contraseña temporal para continuar'),
      );
    }
    next();
  };
}

/**
 * Exige `Authorization: Bearer <accessToken>` válido y deja el usuario en `req.user`.
 * Con contraseña temporal pendiente responde 403 PASSWORD_CHANGE_REQUIRED (D-012).
 */
export const authenticate = createAuthenticate(false);

/** Igual que `authenticate` pero admite contraseña temporal: solo para cambiarla. */
export const authenticateAllowingTemporaryPassword = createAuthenticate(true);

/** Permite el acceso solo a los roles indicados. Usar después de `authenticate`. */
export function requireRoles(...roles: Rol[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(HttpError.unauthorized());
    if (!roles.includes(req.user.rol)) return next(HttpError.forbidden());
    next();
  };
}

/** Exige un permiso granular (ej. `usuarios.crear`). El rol admin pasa siempre. */
export function requirePermission(permiso: string): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(HttpError.unauthorized());
    if (!tienePermiso(req.user, permiso)) return next(HttpError.forbidden());
    next();
  };
}

/** Deja pasar a quien tenga cualquiera de esos permisos (para lo que se usa desde dos pantallas con permisos distintos). */
export function requireAnyPermission(...permisos: string[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(HttpError.unauthorized());
    if (!permisos.some((p) => tienePermiso(req.user!, p))) return next(HttpError.forbidden());
    next();
  };
}

/**
 * Misma regla que `requirePermission`, para decisiones dentro de servicios. Solo el super administrador pasa por encima
 * de los permisos (A-88), menos los de los puestos de guardia y cliente; el resto, incluido el administrador, tiene los
 * que su rol trae. A un super administrador se le pueden apagar permisos (A-158) y entonces no pasa por ellos.
 */
export function tienePermiso(user: Pick<AuthUser, 'permisos' | 'esSuperAdmin' | 'permisosQuitados'>, permiso: string) {
  const pasaPorSuper = user.esSuperAdmin === true && superAdminPasa(permiso) && !(user.permisosQuitados ?? []).includes(permiso);
  return pasaPorSuper || user.permisos.includes(permiso);
}
