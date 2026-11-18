import type { Rol, RolConPermisos } from '@platinum/shared';
import { api } from '../../core/api';

/** Roles y permisos (A-88): solo el super administrador. */
export const rolesService = {
  keys: { todos: ['roles'] as const },
  listar: () => api.get<RolConPermisos[]>('/roles'),
  /** Deja al rol con su base y estos permisos opcionales. */
  guardar: (clave: Rol, permisos: string[]) => api.put<RolConPermisos>(`/roles/${clave}/permisos`, { permisos }),
  restablecer: (clave: Rol) => api.post<RolConPermisos>(`/roles/${clave}/restablecer`),
};
