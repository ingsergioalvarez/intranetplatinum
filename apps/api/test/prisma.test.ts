import { describe, expect, it, vi } from 'vitest';
import { PERMISOS, PERMISOS_POR_ROL, PERMISO_DESCRIPCIONES, ROLES } from '@platinum/shared';
import { getPrisma, parseDatabaseUrl } from '../src/core/data/prisma';

// Independiente del .env de cada máquina: simula que no hay DATABASE_URL.
vi.mock('../src/config/env', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../src/config/env')>();
  return { ...mod, env: { ...mod.env, DATABASE_URL: undefined } };
});

describe('capa de datos (sin BD)', () => {
  it('parseDatabaseUrl interpreta la URL de MySQL', () => {
    expect(parseDatabaseUrl('mysql://plat%40user:p%40ss@10.0.0.5:3307/platinum?connection_limit=5')).toEqual({
      host: '10.0.0.5',
      port: 3307,
      user: 'plat@user',
      password: 'p@ss',
      database: 'platinum',
      connectionLimit: 5,
      allowPublicKeyRetrieval: false,
    });
    expect(
      parseDatabaseUrl('mysql://u:p@localhost/db?allowPublicKeyRetrieval=true').allowPublicKeyRetrieval,
    ).toBe(true);
  });

  it('usa el puerto 3306 por defecto', () => {
    expect(parseDatabaseUrl('mysql://u:p@db/platinum').port).toBe(3306);
  });

  it('getPrisma falla con mensaje claro si no hay DATABASE_URL', () => {
    expect(() => getPrisma()).toThrow(/DATABASE_URL/);
  });
});

describe('catálogo de permisos (datos del seed)', () => {
  it('cada permiso tiene descripción', () => {
    for (const p of Object.values(PERMISOS)) expect(PERMISO_DESCRIPCIONES[p]).toBeTruthy();
  });

  it('admin trae todo salvo lo que es de otro rol o se concede aparte; guardia y cliente no administran usuarios', () => {
    // Desde A-88 el admin ya no "tiene todo": marcar asistencia es del guardia, el portal y levantar quejas son del cliente,
    // y eliminar (definitivo y documentos) se concede aparte (el super admin pasa por encima de los permisos).
    const faltan = Object.values(PERMISOS).filter((p) => !PERMISOS_POR_ROL[ROLES.ADMIN].includes(p));
    expect(faltan.sort()).toEqual(
      [
        PERMISOS.ASISTENCIA_MARCAR,
        PERMISOS.PORTAL_CLIENTE,
        PERMISOS.QUEJAS_CREAR,
        PERMISOS.DATOS_ELIMINAR_DEFINITIVO,
        PERMISOS.DOCUMENTOS_ELIMINAR,
        // Rutas (A-131): se da por persona desde Roles y permisos, Por persona (A-156).
        PERMISOS.RUTAS_GESTIONAR,
        PERMISOS.RUTAS_HACER,
        // Escáner PDR (A-171): apagado para todos hasta que se dé en Roles y permisos.
        // El administrador trae el Escáner como administrador de partida (A-212); inspector se da aparte.
        PERMISOS.ESCANER_INSPECCIONAR,
        // Cobertura de todos los sitios (A-222): se da por persona a quien coordina la cobertura.
        PERMISOS.COBERTURAS_TODOS_LOS_SITIOS,
        // Solo lectura para RH (A-196): el admin ya puede leer con `bitacora.gestionar` y `ausencias.usar`.
        PERMISOS.BITACORA_VER,
        PERMISOS.AUSENCIAS_VER,
        // Horas extra (A-202, A-204): RH baja el anexo y desatora lo que lleva 12 h sin respuesta; el administrador puede recibirlo.
        // El permiso viejo de «horas extra del personal» ya no se usa.
        PERMISOS.HORAS_EXTRA_DESATORAR,
        PERMISOS.INFORMES_TIEMPO_EXTRA,
        PERMISOS.ASISTENCIA_HORAS_EXTRA_PERSONAL,
      ].sort(),
    );
    expect(PERMISOS_POR_ROL[ROLES.GUARDIA]).not.toContain(PERMISOS.USUARIOS_CREAR);
    expect(PERMISOS_POR_ROL[ROLES.CLIENTE]).not.toContain(PERMISOS.REPORTES_CREAR);
  });
});
