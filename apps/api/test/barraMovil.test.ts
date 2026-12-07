import { describe, expect, it } from 'vitest';
import { PERMISOS_POR_ROL, ROLES, type Rol } from '@platinum/shared';
import { navItems, ordenarMenu, type NavItem } from '../../web/src/components/layout/navItems';
import { MAX_BARRA, partirBarra } from '../../web/src/components/layout/barraMovil';

/** Lo que ve cada rol: la misma regla que usa el menú de la app (permiso, rol y super admin). */
const visibles = (rol: Rol): NavItem[] =>
  navItems.filter(
    (i) =>
      (!i.permiso || PERMISOS_POR_ROL[rol].includes(i.permiso)) &&
      (!i.algunPermiso || i.algunPermiso.some((p) => PERMISOS_POR_ROL[rol].includes(p))) &&
      (!i.sinPermiso || !PERMISOS_POR_ROL[rol].includes(i.sinPermiso)) &&
      (!i.roles || i.roles.includes(rol)) &&
      (!i.superAdmin || rol === ROLES.ADMIN),
  );

const partir = (rol: Rol, extra: NavItem[] = []) => {
  const menu = ordenarMenu(rol, [...visibles(rol), ...extra]);
  return { menu, ...partirBarra(menu.todos, menu.grupos) };
};
const rutas = (items: { to: string }[]) => items.map((i) => i.to);

describe('menú de abajo del celular: barra y «Más» (A-217)', () => {
  it('el Escáner PDR del administrador y del supervisor aparece en «Más» y no se pierde', () => {
    for (const rol of [ROLES.ADMIN, ROLES.SUPERVISOR]) {
      const { menu, desborda, items, gruposMas } = partir(rol);
      expect(desborda, rol).toBe(true);
      expect(items, rol).toHaveLength(MAX_BARRA - 1);
      expect(rutas(items), rol).not.toContain('/escaner');
      expect(rutas(gruposMas.flatMap((g) => g.items)), rol).toContain('/escaner');
      // Y cada opción del menú está o en la barra o en «Más»: ninguna desaparece.
      const enPantalla = new Set([...rutas(items), ...gruposMas.flatMap((g) => rutas(g.items))]);
      expect(enPantalla, rol).toEqual(new Set(rutas(menu.todos)));
      // Sin repetirse.
      expect([...rutas(items), ...gruposMas.flatMap((g) => rutas(g.items))], rol).toHaveLength(menu.todos.length);
    }
  });

  it('lo sobrante sale en un grupo sin título, y los grupos con título se conservan', () => {
    const { gruposMas } = partir(ROLES.SUPERVISOR);
    expect(gruposMas.filter((g) => g.titulo === '')).toHaveLength(1);
    expect(gruposMas[0]).toMatchObject({ titulo: '' });
    expect(rutas(gruposMas[0].items)).toEqual(['/escaner']);
    expect(gruposMas.some((g) => g.titulo === 'Mi jornada')).toBe(true);
  });

  it('RH sin Escáner: cuatro opciones y «Más», como antes', () => {
    const { desborda, items, gruposMas } = partir(ROLES.RH);
    expect(desborda).toBe(true);
    // Cuatro en la barra y el resto en «Más», sin grupo sin título (no hay Escáner que sobre).
    expect(items).toHaveLength(MAX_BARRA - 1);
    expect(rutas(items).slice(0, 2)).toEqual(['/', '/asistencia']);
    expect(gruposMas.every((g) => g.titulo !== '')).toBe(true);
    expect(rutas(gruposMas.flatMap((g) => g.items))).not.toContain('/escaner');
  });

  it('el guardia con cinco opciones las lleva todas en la barra, sin «Más»', () => {
    const escaner = navItems.find((i) => i.to === '/escaner')!;
    const { desborda, items, resto, gruposMas } = partir(ROLES.GUARDIA, [escaner]);
    expect(items.length).toBeLessThanOrEqual(MAX_BARRA);
    expect(desborda).toBe(false);
    expect(resto).toEqual([]);
    expect(gruposMas).toEqual([]);
    expect(rutas(items)).toContain('/escaner');
  });

  it('la función es pura: sin desborde todo va en la barra; con desborde, lo sobrante sin grupo sale sin título', () => {
    const o = (to: string) => ({ to });
    expect(partirBarra([o('/a'), o('/b')], [], 5)).toEqual({ desborda: false, items: [o('/a'), o('/b')], resto: [], gruposMas: [] });
    const r = partirBarra([o('/a'), o('/b'), o('/c')], [{ titulo: 'G', items: [o('/c')] }], 2);
    expect(r.items).toEqual([o('/a')]);
    expect(r.gruposMas).toEqual([
      { titulo: '', items: [o('/b')] },
      { titulo: 'G', items: [o('/c')] },
    ]);
  });
});
