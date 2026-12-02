import { describe, expect, it } from 'vitest';
import { PERMISOS, PERMISOS_POR_ROL, ROLES } from '@platinum/shared';
import { signAccessToken, tienePermiso } from '../src/core';
import { verifyAccessToken } from '../src/core/security/jwt';

describe('permisos apagados a un super administrador (A-158)', () => {
  const apagado = PERMISOS.DATOS_ELIMINAR_DEFINITIVO;
  const permisos = PERMISOS_POR_ROL[ROLES.ADMIN].filter((p) => p !== apagado);

  it('un super administrador sin ajustes pasa por todo, como antes', () => {
    expect(tienePermiso({ permisos: [], esSuperAdmin: true }, apagado)).toBe(true);
    expect(tienePermiso({ permisos: [], esSuperAdmin: true, permisosQuitados: [] }, PERMISOS.USUARIOS_BAJA)).toBe(true);
  });

  it('lo que se le apagó ya no pasa, y lo demás sí', () => {
    const u = { permisos, esSuperAdmin: true, permisosQuitados: [apagado] };
    expect(tienePermiso(u, apagado)).toBe(false);
    expect(tienePermiso(u, PERMISOS.USUARIOS_BAJA)).toBe(true);
  });

  it('los apagados viajan en el token del super administrador y no en el de los demás', () => {
    const base = { id: 1, email: 'x@x.mx', rol: ROLES.ADMIN, permisos };
    const superToken = verifyAccessToken(signAccessToken({ ...base, esSuperAdmin: true, permisosQuitados: [apagado] }));
    expect(superToken.permisosQuitados).toEqual([apagado]);
    expect(tienePermiso(superToken, apagado)).toBe(false);
    const comun = verifyAccessToken(signAccessToken({ ...base, permisosQuitados: [apagado] }));
    expect(comun.permisosQuitados).toEqual([]);
  });
});
