import { ROLES, type Rol } from './roles';

/**
 * Menú de cada rol (A-83). `barra` va en la barra de abajo del celular (hasta 4; si el rol tiene 5 o menos opciones, van
 * todas) y lo demás, en "Más", ordenado de más a menos frecuente y con títulos. La barra de escritorio sigue el mismo
 * orden. Las rutas son las de `navItems`; lo que el rol no puede ver se omite solo y una opción nueva que no esté aquí
 * va al final de "Más".
 */
export interface MenuRol {
  barra: readonly string[];
  mas: readonly { titulo: string; rutas: readonly string[] }[];
}

export const MENU_POR_ROL: Record<Rol, MenuRol> = {
  [ROLES.ADMIN]: {
    barra: ['/', '/asistencia', '/reportes', '/clientes', '/escaner'],
    mas: [
      { titulo: 'Mi jornada', rutas: ['/checar', '/mi-ruta'] },
      { titulo: 'Seguimiento', rutas: ['/c2', '/reportes-cliente', '/documentos'] },
      { titulo: 'Operación', rutas: ['/grupos', '/catalogos/turnos', '/zonas', '/rutas', '/checadas-zona', '/horas-extra-personal'] },
      { titulo: 'Administración', rutas: ['/usuarios', '/roles', '/cargar-datos', '/correo', '/catalogos/categorias'] },
      { titulo: 'Consulta', rutas: ['/privacidad', '/alertas-rostro'] },
    ],
  },
  [ROLES.SUPERVISOR]: {
    barra: ['/', '/asistencia', '/reportes', '/reportes-cliente', '/escaner'],
    mas: [
      { titulo: 'Mi jornada', rutas: ['/checar', '/mi-ruta'] },
      { titulo: 'Operación', rutas: ['/clientes', '/grupos', '/rutas', '/catalogos/turnos'] },
      { titulo: 'Administración', rutas: ['/catalogos/categorias'] },
      { titulo: 'Consulta', rutas: ['/documentos', '/bitacora-c2', '/privacidad'] },
    ],
  },
  [ROLES.GUARDIA]: { barra: ['/marcar', '/mis-sitios', '/mis-ausencias', '/reportes', '/escaner'], mas: [] },
  [ROLES.CLIENTE]: { barra: ['/', '/guardias', '/reportes', '/reportes-cliente', '/asistencia'], mas: [] },
  [ROLES.C2]: { barra: ['/c2', '/reportes', '/escaner'], mas: [] },
  // Recursos Humanos (A-195): su inicio, rostros, alertas de rostro y el checador abajo; lo demás en «Más».
  [ROLES.RH]: {
    barra: ['/', '/asistencia/rostros', '/alertas-rostro', '/checar', '/escaner'],
    mas: [
      { titulo: 'Atención', rutas: ['/asistencia/incidencias', '/privacidad'] },
      { titulo: 'Personal', rutas: ['/horas-extra-personal', '/checadas-zona', '/usuarios'] },
    ],
  },
};
