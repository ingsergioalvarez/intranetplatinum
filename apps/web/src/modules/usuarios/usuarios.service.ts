import type { BitacoraPerfilQuery, EntradaPerfil, OpcionSitio, Paginated, Usuario, UsuarioConPassword, UsuarioCreate, UsuarioUpdate } from '@platinum/shared';
import { api, CrudService } from '../../core/api';

class UsuariosService extends CrudService<Usuario, UsuarioCreate, UsuarioUpdate> {
  /** Alta: devuelve la contraseña temporal, que solo se muestra una vez (D-012). */
  crear(data: UsuarioCreate) {
    return this.api.post<UsuarioConPassword>(this.resource, data);
  }

  /** Sitios que se pueden elegir al dar de alta o cambiar a un guardia (A-127). */
  sitiosOpciones() {
    return this.api.get<OpcionSitio[]>('/sitios/opciones');
  }

  /** Da o quita el super administrador (A-88): solo lo hace otro super administrador. */
  superAdmin(id: number, activo: boolean) {
    return this.api.patch<Usuario>(`${this.resource}/${id}/super-admin`, { activo });
  }

  /** Bitácora completa de la persona (A-166): una página de su línea de tiempo, con filtro por categoría. */
  bitacora(id: number, query: Partial<BitacoraPerfilQuery>) {
    return this.api.get<Paginated<EntradaPerfil>>(`${this.resource}/${id}/bitacora`, { query });
  }

  /** Genera una contraseña temporal nueva y cierra las sesiones del usuario. */
  resetPassword(id: number) {
    return this.api.post<UsuarioConPassword>(`${this.resource}/${id}/reset-password`);
  }
}

export const bitacoraKey = (id: number, categoria: string | undefined) => ['usuarios', 'bitacora', id, categoria ?? 'todo'] as const;

export const usuariosService = new UsuariosService(api, '/usuarios');
