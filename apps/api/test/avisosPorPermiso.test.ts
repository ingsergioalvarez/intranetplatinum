import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISOS } from '@platinum/shared';

/**
 * Avisos por permiso (A-168): cada aviso de oficina busca a quien tiene el permiso de su función, no a «los administradores».
 * Sin base de datos: se registra qué consulta de usuarios se hace y se revisa que pida ese permiso.
 */
const consultas: { modelo: string; metodo: string; args: unknown }[] = [];

vi.mock('../src/core/data/prisma', () => {
  const metodo = (modelo: string, nombre: string) => async (args: unknown) => {
    consultas.push({ modelo, metodo: nombre, args });
    return nombre === 'count' ? 0 : nombre.startsWith('find') && nombre !== 'findMany' ? null : [];
  };
  const modelo = (nombre: string) => new Proxy({}, { get: (_t, m: string) => metodo(nombre, m) });
  const prisma = new Proxy({}, { get: (_t, nombre: string) => modelo(nombre) });
  return { getPrisma: () => prisma, connectPrisma: async () => undefined, disconnectPrisma: async () => undefined };
});

import { oficinaConPermiso } from '../src/modules/avisos/duenos';
import { PrismaAsistenciaRepository } from '../src/modules/asistencia/asistencia.repository';
import { PrismaAusenciasRepository } from '../src/modules/ausencias/ausencias.repository';
import { PrismaAvisosRepository } from '../src/modules/avisos/avisos.repository';
import { PrismaC2Repository } from '../src/modules/c2/c2.repository';
import { PrismaCambiosRepository } from '../src/modules/cambios/cambios.repository';
import { PrismaClientesRepository } from '../src/modules/clientes/clientes.repository';
import { PrismaEmergenciasRepository } from '../src/modules/emergencias/emergencias.repository';
import { PrismaHorasExtraRepository } from '../src/modules/horas-extra/horasExtra.repository';
import { PrismaPrivacidadRepository } from '../src/modules/privacidad/privacidad.repository';
import { PrismaReportesClienteRepository } from '../src/modules/reportes-cliente/reportesCliente.repository';
import { PrismaSolicitudesRepository } from '../src/modules/solicitudes-cobertura/solicitudes.repository';

beforeEach(() => {
  consultas.length = 0;
});

/** Las búsquedas de usuarios que se hicieron, como texto para revisar qué permisos pidieron (después puede haber una de respaldo). */
const buscoUsuarios = () => consultas.filter((c) => c.modelo === 'usuario' && c.metodo === 'findMany').map((c) => JSON.stringify(c.args)).join(' ');
const pidePermisos = (...claves: string[]) => {
  const q = buscoUsuarios();
  for (const c of claves) expect(q).toContain(`"clave":"${c}"`);
};

describe('quién recibe el aviso de oficina (A-168)', () => {
  it('pide el permiso (el del rol, el concedido a la persona y el super administrador) y nunca quitado', async () => {
    await oficinaConPermiso(PERMISOS.AUSENCIAS_RESOLVER);
    const texto = buscoUsuarios();
    expect(texto).toContain('"esSuperAdmin":true');
    expect(texto).toContain('"permisos":{"some":{"permiso":{"clave":"ausencias.resolver"}}}');
    expect(texto).toContain('"concedido":true');
    expect(texto).toContain('"none":{"concedido":false');
    // Solo personas activas y que no sean de baja.
    expect(texto).toContain('"activo":true');
    expect(texto).toContain('"deletedAt":null');
  });

  it('el super administrador solo recibe el aviso si nadie más tiene el permiso (A-216)', async () => {
    await oficinaConPermiso(PERMISOS.AUSENCIAS_RESOLVER);
    const busquedas = consultas.filter((c) => c.modelo === 'usuario' && c.metodo === 'findMany').map((c) => JSON.stringify(c.args));
    // Primero se busca sin el super administrador; como no hubo nadie, la segunda búsqueda sí lo incluye.
    expect(busquedas).toHaveLength(2);
    expect(busquedas[0]).toContain('"esSuperAdmin":false');
    expect(busquedas[0]).not.toContain('"esSuperAdmin":true');
    expect(busquedas[1]).toContain('"esSuperAdmin":true');
  });

  it('los supervisores y los guardias no entran: a ellos les llega por su sitio', async () => {
    await oficinaConPermiso(PERMISOS.ASISTENCIA_GESTIONAR);
    expect(buscoUsuarios()).toContain('"rol":{"clave":{"notIn":["supervisor","guardia"]}}');
  });

  it('con varios permisos hay que tenerlos todos', async () => {
    await oficinaConPermiso(PERMISOS.ASISTENCIA_REVISAR_ROSTROS, PERMISOS.USUARIOS_PERFIL);
    const q = buscoUsuarios();
    expect(q).toContain('asistencia.revisar_rostros');
    expect(q).toContain('usuarios.perfil');
    expect((q.match(/"AND":\[/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});

describe('cada aviso busca a quien tiene el permiso de su función (A-168)', () => {
  it('rostro por revisar: revisar rostros y abrir perfiles (administradores y RH)', async () => {
    await new PrismaAsistenciaRepository().revisoresDeRostro(1);
    pidePermisos(PERMISOS.ASISTENCIA_REVISAR_ROSTROS, PERMISOS.USUARIOS_PERFIL);
  });

  it('asistencia sin supervisor en el sitio y retardos o salidas del guardia: gestionar asistencia', async () => {
    await new PrismaAsistenciaRepository().revisoresDe({ sitioId: 5, guardiaId: 9 });
    pidePermisos(PERMISOS.ASISTENCIA_GESTIONAR);
    consultas.length = 0;
    await new PrismaAsistenciaRepository().admins({ guardiaId: 9, sitioId: 5 });
    pidePermisos(PERMISOS.ASISTENCIA_GESTIONAR);
  });

  it('ausencias: resolver ausencias', async () => {
    await new PrismaAusenciasRepository().admins({ guardiaId: 9 });
    pidePermisos(PERMISOS.AUSENCIAS_RESOLVER);
  });

  it('cambios de turno: gestionar asistencia; horas extra: decidir la jornada extraordinaria (A-216)', async () => {
    await new PrismaCambiosRepository().admins({ guardiaId: 9, sitioId: 5 });
    pidePermisos(PERMISOS.ASISTENCIA_GESTIONAR);
    consultas.length = 0;
    await new PrismaHorasExtraRepository().admins({ guardiaId: 9, sitioId: 5 });
    pidePermisos(PERMISOS.HORAS_EXTRA_DECIDIR);
  });

  it('solicitudes de cobertura: gestionar coberturas', async () => {
    await new PrismaSolicitudesRepository().admins({ sitioId: 5 });
    pidePermisos(PERMISOS.COBERTURAS_GESTIONAR);
  });

  it('emergencias: recibir emergencias', async () => {
    await new PrismaEmergenciasRepository().adminsDe({ guardiaId: 9, sitioId: 5 });
    pidePermisos(PERMISOS.EMERGENCIAS_ATENDER);
  });

  it('aviso de privacidad pendiente: ver privacidad (también RH)', async () => {
    await new PrismaPrivacidadRepository().adminsDe({ guardiaId: 9 });
    pidePermisos(PERMISOS.PRIVACIDAD_VER);
  });

  it('reportes de clientes (quejas): atender quejas', async () => {
    await new PrismaReportesClienteRepository().adminsDe({ sitioId: 5 });
    pidePermisos(PERMISOS.QUEJAS_GESTIONAR);
  });

  it('seguimiento de reportes: ver todos los reportes', async () => {
    await new PrismaAvisosRepository().administradoresDelSitio(5);
    pidePermisos(PERMISOS.REPORTES_VER_TODOS);
    consultas.length = 0;
    await new PrismaAvisosRepository().supervisores(5);
    pidePermisos(PERMISOS.REPORTES_VER_TODOS);
  });

  it('notas del C2 sobre un sitio: gestionar asistencia (no a los demás operadores del C2)', async () => {
    await new PrismaC2Repository().destinatariosDeSitio(5);
    pidePermisos(PERMISOS.ASISTENCIA_GESTIONAR);
  });

  it('cliente o acceso nuevo: administrar accesos de clientes', async () => {
    await new PrismaClientesRepository().administradores();
    pidePermisos(PERMISOS.CLIENTES_ACCESOS);
  });
});
