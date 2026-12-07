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
  // Administrador y super administrador (A-196): Asistencia es el centro (los botones de personal viven ahí) y «Más» queda en cuatro
  // grupos: lo de cada día, lo del sitio, el seguimiento y la administración.
  [ROLES.ADMIN]: {
    barra: ['/', '/asistencia', '/reportes', '/clientes', '/escaner'],
    mas: [
      { titulo: 'Mi jornada', rutas: ['/checar', '/mi-ruta'] },
      { titulo: 'Operación del sitio', rutas: ['/grupos', '/catalogos/turnos', '/zonas', '/rutas'] },
      { titulo: 'Seguimiento', rutas: ['/c2', '/reportes-cliente', '/documentos'] },
      { titulo: 'Administración', rutas: ['/usuarios', '/roles', '/cargar-datos', '/correo', '/catalogos/categorias'] },
    ],
  },
  [ROLES.SUPERVISOR]: {
    barra: ['/', '/asistencia', '/reportes', '/reportes-cliente', '/escaner'],
    mas: [
      { titulo: 'Mi jornada', rutas: ['/checar', '/mi-ruta'] },
      { titulo: 'Operación', rutas: ['/clientes', '/grupos', '/rutas', '/catalogos/turnos'] },
      { titulo: 'Administración', rutas: ['/catalogos/categorias'] },
      { titulo: 'Consulta', rutas: ['/documentos', '/bitacora-c2'] },
    ],
  },
  [ROLES.GUARDIA]: { barra: ['/marcar', '/mis-sitios', '/mis-ausencias', '/reportes', '/escaner'], mas: [] },
  [ROLES.CLIENTE]: { barra: ['/', '/guardias', '/reportes', '/reportes-cliente', '/asistencia'], mas: [] },
  [ROLES.C2]: { barra: ['/c2', '/reportes', '/escaner'], mas: [] },
  // Recursos Humanos (A-195, A-196): su inicio, la asistencia de todos, el módulo Rostros (registros, incidencias y alertas, A-217) y su checador abajo;
  // Usuarios, Documentos y Privacidad en «Más». Incidencias, ausencias, reportes, horas extra del personal y checadas de zonas son botones dentro de Asistencia.
  [ROLES.RH]: {
    barra: ['/', '/asistencia', '/rostros', '/checar', '/escaner'],
    mas: [
      { titulo: 'Personal', rutas: ['/usuarios', '/documentos', '/privacidad'] },
      // Lo que su rol trae además (A-213): clientes y zonas para ubicar a la gente, y Turnos y Catálogos para los horarios.
      { titulo: 'Operación', rutas: ['/clientes', '/zonas', '/catalogos/turnos'] },
      { titulo: 'Administración', rutas: ['/catalogos/categorias'] },
    ],
  },
};
