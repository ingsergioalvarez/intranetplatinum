import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { generateKeyPairSync, verify } from 'node:crypto';
import { PERMISOS, PERMISOS_POR_ROL, ROLES, type Rol } from '@platinum/shared';
import { createApp } from '../src/app';
import { createEscanerModule } from '../src/modules/escaner';
import { nivelEscaner } from '../src/modules/escaner/escaner.pase';
import { signAccessToken } from '../src/core';
import { MemoryAuditLogger } from './helpers/memoryAudit';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const PEM_PRIVADA = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const AHORA = Date.UTC(2026, 11, 4, 18, 0, 0);

const personas: Record<number, { nombre: string; email: string; activo: boolean }> = {
  1: { nombre: 'Martinez Lopez Alexis', email: 'alexis@platinumagency.com.mx', activo: true },
  2: { nombre: 'Zamora Aguilar Luis Adrian', email: 'luis@platinumagency.com.mx', activo: true },
  3: { nombre: 'Baja Antigua', email: 'baja@platinumagency.com.mx', activo: false },
};

function crear(llavePrivada: string | null = PEM_PRIVADA) {
  const audit = new MemoryAuditLogger();
  const app = createApp([
    createEscanerModule({
      config: { llavePrivada: llavePrivada ?? undefined, issuer: 'platinum', url: 'https://escaner.example/' },
      datos: async (id) => personas[id] ?? null,
      audit,
      ahora: () => AHORA,
    }),
  ]);
  return { app, audit };
}

const token = (id: number, rol: Rol, permisos: string[], extra: { esSuperAdmin?: boolean } = {}) =>
  signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: [...permisos], ...extra });
const pedir = (app: ReturnType<typeof crear>['app'], t: string | null, query = '') =>
  request(app).get(`/api/escaner/pase${query}`).set(t ? { Authorization: `Bearer ${t}` } : {});

/** Lo que haría Escáner: comprobar la firma con la llave pública y leer el contenido. */
function comprobar(url: string) {
  const u = new URL(url);
  const [v, payload, firma] = (u.searchParams.get('pase') ?? '').split('.');
  const valida = verify(null, Buffer.from('escaner-pdr-pase-v1.' + payload), publicKey, Buffer.from(firma, 'base64url'));
  return { v, valida, datos: JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<string, unknown>, destino: u.searchParams.get('destino'), origen: u.origin + u.pathname };
}

const ADMIN = (id = 2) => token(id, ROLES.ADMIN, [...PERMISOS_POR_ROL.admin, PERMISOS.ESCANER_ADMINISTRAR]);
const INSPECTOR = (id = 1) => token(id, ROLES.GUARDIA, [...PERMISOS_POR_ROL.guardia, PERMISOS.ESCANER_INSPECCIONAR]);

describe('entrar al Escáner PDR (A-171)', () => {
  it('firma un pase de un minuto que Escáner puede comprobar, con el nombre completo y el nivel', async () => {
    const { app } = crear();
    const r = await pedir(app, INSPECTOR());
    expect(r.status).toBe(200);
    const p = comprobar(r.body.data.url);
    expect(p).toMatchObject({ v: 'v1', valida: true, destino: 'app', origen: 'https://escaner.example/entrar' });
    expect(p.datos).toMatchObject({ iss: 'platinum', sub: '1', name: 'Martinez Lopez Alexis', email: 'alexis@platinumagency.com.mx', nivel: 'inspector' });
    expect(p.datos.iat).toBe(AHORA / 1000);
    expect(Number(p.datos.exp) - Number(p.datos.iat)).toBe(60);
    expect(String(p.datos.jti).length).toBeGreaterThan(10);
  });

  it('cada pase trae un jti distinto (solo sirve una vez)', async () => {
    const { app } = crear();
    const a = comprobar((await pedir(app, INSPECTOR())).body.data.url).datos.jti;
    const b = comprobar((await pedir(app, INSPECTOR())).body.data.url).datos.jti;
    expect(a).not.toBe(b);
  });

  it('el nivel sale de los permisos: administrar manda sobre inspeccionar y el inspector siempre va a la app', async () => {
    const { app } = crear();
    const admin = comprobar((await pedir(app, ADMIN())).body.data.url);
    expect(admin.datos.nivel).toBe('admin');
    expect(admin.destino).toBe('panel');
    expect(comprobar((await pedir(app, ADMIN(), '?destino=app')).body.data.url).destino).toBe('app');
    const inspector = comprobar((await pedir(app, INSPECTOR(), '?destino=panel')).body.data.url);
    expect(inspector.datos.nivel).toBe('inspector');
    expect(inspector.destino).toBe('app');
    const ambos = token(2, ROLES.SUPERVISOR, [PERMISOS.ESCANER_INSPECCIONAR, PERMISOS.ESCANER_ADMINISTRAR]);
    expect(comprobar((await pedir(app, ambos)).body.data.url).datos.nivel).toBe('admin');
    expect((await pedir(app, ADMIN(), '?destino=otro')).status).toBe(400);
  });

  it('sin el permiso no entra, aunque tenga sesión; sin sesión, 401', async () => {
    const { app, audit } = crear();
    expect((await pedir(app, null)).status).toBe(401);
    for (const [rol, permisos] of [[ROLES.GUARDIA, PERMISOS_POR_ROL.guardia], [ROLES.RH, PERMISOS_POR_ROL.rh], [ROLES.C2, PERMISOS_POR_ROL.c2], [ROLES.CLIENTE, PERMISOS_POR_ROL.cliente]] as const) {
      expect((await pedir(app, token(1, rol, [...permisos]))).status, rol).toBe(403);
    }
    expect(audit.eventos).toHaveLength(0);
  });

  it('de partida: el supervisor entra como inspector y el administrador como administrador; los demás roles lo traen apagado (A-212)', async () => {
    expect(PERMISOS_POR_ROL[ROLES.SUPERVISOR]).toContain(PERMISOS.ESCANER_INSPECCIONAR);
    expect(PERMISOS_POR_ROL[ROLES.SUPERVISOR]).not.toContain(PERMISOS.ESCANER_ADMINISTRAR);
    expect(PERMISOS_POR_ROL[ROLES.ADMIN]).toContain(PERMISOS.ESCANER_ADMINISTRAR);
    for (const rol of [ROLES.GUARDIA, ROLES.CLIENTE, ROLES.C2, ROLES.RH]) {
      expect(PERMISOS_POR_ROL[rol]).not.toContain(PERMISOS.ESCANER_INSPECCIONAR);
      expect(PERMISOS_POR_ROL[rol]).not.toContain(PERMISOS.ESCANER_ADMINISTRAR);
    }
    const { app } = crear();
    expect((await pedir(app, token(1, ROLES.SUPERVISOR, [...PERMISOS_POR_ROL.supervisor]))).status).toBe(200);
  });

  it('un super administrador entra como administrador del cliente, no como superadmin de Escáner', async () => {
    const { app } = crear();
    const t = token(2, ROLES.ADMIN, [...PERMISOS_POR_ROL.admin], { esSuperAdmin: true });
    const r = await pedir(app, t);
    expect(r.status).toBe(200);
    expect(comprobar(r.body.data.url).datos.nivel).toBe('admin');
  });

  it('sin la llave privada avisa que no está configurado, y con los saltos de línea escritos como \\n también firma', async () => {
    const sin = await pedir(crear(null).app, INSPECTOR());
    expect(sin.status).toBe(503);
    expect(sin.body.error.code).toBe('ESCANER_NO_CONFIGURADO');
    expect((await pedir(crear('   ').app, INSPECTOR())).status).toBe(503);
    const enUnaLinea = PEM_PRIVADA.trim().replace(/\n/g, '\\n');
    const r = await pedir(crear(enUnaLinea).app, INSPECTOR());
    expect(r.status).toBe(200);
    expect(comprobar(r.body.data.url).valida).toBe(true);
  });

  it('una persona dada de baja o inexistente no recibe pase', async () => {
    const { app } = crear();
    expect((await pedir(app, INSPECTOR(3))).status).toBe(403);
    expect((await pedir(app, INSPECTOR(99))).status).toBe(403);
  });

  it('queda en la auditoría quién entró y con qué nivel', async () => {
    const { app, audit } = crear();
    await pedir(app, ADMIN());
    expect(audit.eventos.find((e) => e.accion === 'escaner.entrar')).toMatchObject({ usuarioId: 2, datos: { nivel: 'admin', destino: 'panel' } });
  });

  it('nivelEscaner', () => {
    expect(nivelEscaner(() => false)).toBeNull();
    expect(nivelEscaner((p) => p === PERMISOS.ESCANER_INSPECCIONAR)).toBe('inspector');
    expect(nivelEscaner(() => true)).toBe('admin');
  });
});
