import type { PersonaPermisos, PersonaPermisosFila, Rol, RolConPermisos } from '@platinum/shared';
import { api } from '../../core/api';

/** Roles y permisos (A-88): solo el super administrador. */
export const rolesService = {
  keys: {
    todos: ['roles'] as const,
    personas: ['roles', 'personas'] as const,
    persona: (id: number) => ['roles', 'personas', id] as const,
  },
  listar: () => api.get<RolConPermisos[]>('/roles'),
  /** Deja al rol con su base y estos permisos opcionales. */
  guardar: (clave: Rol, permisos: string[]) => api.put<RolConPermisos>(`/roles/${clave}/permisos`, { permisos }),
  restablecer: (clave: Rol) => api.post<RolConPermisos>(`/roles/${clave}/restablecer`),
  /** Permisos por persona (A-156). */
  personas: () => api.get<PersonaPermisosFila[]>('/roles/personas'),
  persona: (id: number) => api.get<PersonaPermisos>(`/roles/personas/${id}`),
  /** Deja a la persona con estos ajustes sobre los de su rol. */
  guardarPersona: (id: number, concedidos: string[], quitados: string[]) =>
    api.put<PersonaPermisos>(`/roles/personas/${id}`, { concedidos, quitados }),
};
