import { describe, expect, it } from 'vitest';
import { MENU_POR_ROL, PERMISOS_POR_ROL, ROLES, type Rol } from '@platinum/shared';
import { navItems, ordenarMenu, type NavItem } from '../../web/src/components/layout/navItems';

/** Lo que ve cada rol: la misma regla que usa el menú de la app (permiso, rol y super admin). */
const visibles = (rol: Rol): NavItem[] =>
  navItems.filter(
    (i) =>
      (!i.permiso || PERMISOS_POR_ROL[rol].includes(i.permiso)) &&
      (!i.algunPermiso || i.algunPermiso.some((p) => PERMISOS_POR_ROL[rol].includes(p))) &&
      (!i.sinPermiso || !PERMISOS_POR_ROL[rol].includes(i.sinPermiso)) &&
      (!i.roles || i.roles.includes(rol)) &&
      // El super admin es un admin con marca: se prueba como tal.
      (!i.superAdmin || rol === ROLES.ADMIN),
  );

const rutas = (items: NavItem[]) => items.map((i) => i.to);

describe('menú por rol (A-83)', () => {
  it('cada rol tiene su plan, sin rutas repetidas', () => {
    for (const rol of Object.values(ROLES)) {
      const plan = MENU_POR_ROL[rol];
      const todas = [...plan.barra, ...plan.mas.flatMap((g) => g.rutas)];
      expect(new Set(todas).size, `rutas repetidas en ${rol}`).toBe(todas.length);
      expect(plan.barra.length, `la barra de ${rol} es muy larga`).toBeLessThanOrEqual(5);
    }
  });

  it('ninguna opción del menú se queda sin lugar: lo que ve cada rol está en su plan', () => {
    for (const rol of Object.values(ROLES)) {
      const menu = ordenarMenu(rol, visibles(rol));
      // Un grupo sin título son opciones que el plan no menciona: hay que ubicarlas.
      expect(menu.grupos.filter((g) => g.titulo === '').flatMap((g) => rutas(g.items)), `sin lugar en ${rol}`).toEqual([]);
      expect(new Set(rutas(menu.todos))).toEqual(new Set(rutas(visibles(rol))));
    }
  });

  it('supervisor: lo de uso diario abajo, con el Escáner de partida (A-212) y sin lo del C2', () => {
    const m = ordenarMenu(ROLES.SUPERVISOR, visibles(ROLES.SUPERVISOR));
    expect(m.barra.map((i) => i.label)).toEqual(['Inicio', 'Asistencia', 'Reportes', 'Quejas', 'Escáner PDR']);
    // "Mi jornada": el Checador en zonas de quien se mueve (A-119a).
    expect(m.grupos.map((g) => g.titulo)).toEqual(['Mi jornada', 'Operación', 'Administración', 'Consulta']);
    expect(m.grupos[0].items.map((i) => i.label)).toEqual(['Checador', 'Mi ruta']);
    expect(m.grupos[1].items.map((i) => i.label)).toEqual(['Clientes', 'Grupos', 'Turnos']);
    expect(m.grupos[3].items.map((i) => i.label)).toEqual(['Documentos']);
    // El supervisor ya no ve lo del C2 (A-212): sus reportes siguen en Reportes.
    expect(rutas(m.todos)).not.toContain('/bitacora-c2');
    expect(rutas(m.todos)).not.toContain('/c2');
    // La Privacidad es de RH (A-196): el supervisor ya no la necesita.
    expect(rutas(m.todos)).not.toContain('/privacidad');
  });

  it('admin: Inicio, Asistencia, Reportes y Clientes abajo; «Más» en cuatro grupos y lo de personal dentro de Asistencia (A-196)', () => {
    const m = ordenarMenu(ROLES.ADMIN, visibles(ROLES.ADMIN));
    expect(m.barra.map((i) => i.label)).toEqual(['Inicio', 'Asistencia', 'Reportes', 'Clientes', 'Escáner PDR']);
    expect(m.grupos.map((g) => g.titulo)).toEqual(['Mi jornada', 'Operación del sitio', 'Seguimiento', 'Administración']);
    expect(m.grupos[0].items.map((i) => i.label)).toEqual(['Checador']);
    expect(m.grupos[1].items.map((i) => i.label)).toEqual(['Grupos', 'Turnos', 'Zonas']); // Rutas sale si se le da el permiso
    expect(m.grupos[2].items.map((i) => i.label)).toEqual(['C2', 'Quejas', 'Documentos']);
    // El admin no ve la «Bitácora C2» del supervisor: la lee dentro de C2.
    expect(rutas(m.todos)).not.toContain('/bitacora-c2');
    // Lo de personal ya no está en el menú: son botones dentro de Asistencia.
    for (const ruta of ['/checadas-zona', '/horas-extra-personal', '/privacidad', '/alertas-rostro', '/asistencia/rostros']) {
      expect(rutas(m.todos), ruta).not.toContain(ruta);
    }
  });

  it('RH (A-195, A-217): Inicio, Asistencia, Rostros y Checador abajo; Usuarios, Documentos y Privacidad en «Más»', () => {
    const m = ordenarMenu(ROLES.RH, visibles(ROLES.RH));
    expect(m.barra.map((i) => i.label)).toEqual(['Inicio', 'Asistencia', 'Rostros', 'Checador']);
    expect(m.grupos.map((g) => g.titulo)).toEqual(['Personal', 'Operación', 'Administración']);
    expect(m.grupos[0].items.map((i) => i.label)).toEqual(['Usuarios', 'Documentos', 'Privacidad']);
    expect(m.grupos[1].items.map((i) => i.label)).toEqual(['Clientes', 'Zonas', 'Turnos']);
    // Incidencias, ausencias, reportes, horas extra del personal y checadas de zonas son botones de Asistencia, no del menú.
    for (const ruta of ['/checadas-zona', '/horas-extra-personal', '/asistencia/incidencias']) {
      expect(rutas(m.todos), ruta).not.toContain(ruta);
    }
    // El supervisor no ve las pantallas de RH en su menú, y las rutas viejas de rostros ya no están en ningún menú (redirigen, A-217).
    const sup = rutas(ordenarMenu(ROLES.SUPERVISOR, visibles(ROLES.SUPERVISOR)).todos);
    expect(sup).not.toContain('/rostros');
    for (const vieja of ['/alertas-rostro', '/asistencia/rostros']) expect(rutas(m.todos), vieja).not.toContain(vieja);
  });

  it('C2, guardia y cliente no tienen "Más": todo va en la barra', () => {
    expect(ordenarMenu(ROLES.C2, visibles(ROLES.C2)).barra.map((i) => i.label)).toEqual(['C2', 'Reportes']);
    expect(ordenarMenu(ROLES.GUARDIA, visibles(ROLES.GUARDIA)).barra.map((i) => i.label)).toEqual(['Checador', 'Mis sitios', 'Ausencias', 'Reportes']);
    for (const rol of [ROLES.C2, ROLES.GUARDIA, ROLES.CLIENTE]) {
      expect(ordenarMenu(rol, visibles(rol)).grupos, rol).toEqual([]);
    }
  });

  it('Escáner PDR (A-171): de partida lo ven el administrador y el supervisor (A-212); a los demás, al darles el permiso, les queda suelto después de la barra', () => {
    for (const rol of [ROLES.ADMIN, ROLES.SUPERVISOR]) expect(rutas(visibles(rol)), rol).toContain('/escaner');
    for (const rol of [ROLES.RH, ROLES.GUARDIA, ROLES.C2, ROLES.CLIENTE]) expect(rutas(visibles(rol)), rol).not.toContain('/escaner');
    const escaner = navItems.find((i) => i.to === '/escaner')!;
    expect(escaner.algunPermiso).toEqual(['escaner.inspeccionar', 'escaner.administrar']);
    for (const rol of [ROLES.RH, ROLES.GUARDIA, ROLES.C2]) {
      const m = ordenarMenu(rol, [...visibles(rol), escaner]);
      expect(rutas(m.barra), rol).toContain('/escaner');
      expect(rutas(m.todos).at(-1) === '/escaner' || m.barra.at(-1)?.to === '/escaner', rol).toBe(true);
      // Sin opciones perdidas en un grupo sin título.
      expect(m.grupos.filter((g) => g.titulo === ''), rol).toEqual([]);
    }
  });

  it('una opción nueva que el plan no menciona va al final, sin perderse', () => {
    const nueva: NavItem = { ...navItems[0], label: 'Nueva', to: '/nueva' };
    const m = ordenarMenu(ROLES.SUPERVISOR, [...visibles(ROLES.SUPERVISOR), nueva]);
    expect(m.todos.at(-1)).toBe(nueva);
    expect(m.grupos.at(-1)).toMatchObject({ titulo: '' });
  });
});
