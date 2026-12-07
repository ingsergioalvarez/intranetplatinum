import { describe, expect, it } from 'vitest';
import { PERMISOS, PERMISOS_POR_ROL, ROLES, permisosDisponibles } from '@platinum/shared';
import { supervisorDe, supervisorDeCobertura } from '../src/core';
import { alcanceCobertura } from '../src/modules/sitios/alcance';

/** Permiso «Cobertura de todos los sitios» (A-222): quita el límite de sitios solo donde hace falta. */
const supervisor = (permisos: string[] = PERMISOS_POR_ROL[ROLES.SUPERVISOR]) => ({
  id: 7,
  email: 'sup@x.mx',
  rol: ROLES.SUPERVISOR,
  permisos,
});

describe('cobertura de todos los sitios (A-222)', () => {
  it('ningún rol lo trae de partida, pero se puede dar a cualquier persona o rol', () => {
    for (const rol of Object.values(ROLES)) {
      expect(PERMISOS_POR_ROL[rol]).not.toContain(PERMISOS.COBERTURAS_TODOS_LOS_SITIOS);
    }
    expect(permisosDisponibles(ROLES.SUPERVISOR)).toContain(PERMISOS.COBERTURAS_TODOS_LOS_SITIOS);
  });

  it('el supervisor sin el permiso se limita a sus sitios; con él, no', () => {
    expect(supervisorDeCobertura(supervisor())).toBe(7);
    expect(supervisorDeCobertura(supervisor([...PERMISOS_POR_ROL[ROLES.SUPERVISOR], PERMISOS.COBERTURAS_TODOS_LOS_SITIOS]))).toBeUndefined();
  });

  it('lo demás (reportes, privacidad, cambiar datos) sigue limitado a sus sitios aunque tenga el permiso', () => {
    expect(supervisorDe(supervisor([...PERMISOS_POR_ROL[ROLES.SUPERVISOR], PERMISOS.COBERTURAS_TODOS_LOS_SITIOS]))).toBe(7);
  });

  it('en las pantallas de cobertura no tiene límite de sitios ni de guardias', async () => {
    const con = supervisor([...PERMISOS_POR_ROL[ROLES.SUPERVISOR], PERMISOS.COBERTURAS_TODOS_LOS_SITIOS]);
    expect(await alcanceCobertura(con)).toBeNull();
  });

  it('los administradores no cambian: ya ven todo', () => {
    expect(supervisorDeCobertura({ id: 1, rol: ROLES.ADMIN, permisos: PERMISOS_POR_ROL[ROLES.ADMIN] })).toBeUndefined();
  });
});
