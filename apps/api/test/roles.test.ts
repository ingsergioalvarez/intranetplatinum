import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  PERMISOS,
  PERMISOS_BASE_POR_ROL,
  PERMISOS_OPCIONALES_POR_ROL,
  PERMISOS_POR_ROL,
  ROLES,
  type Rol,
} from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createRolesModule } from '../src/modules/roles';
import { RolesRepository, type RolFila } from '../src/modules/roles/roles.repository';
import { MemoryAuditLogger } from './helpers/memoryAudit';

const NOMBRES: Record<Rol, string> = { admin: 'Administrador', supervisor: 'Supervisor', guardia: 'Guardia', cliente: 'Cliente', c2: 'Operador C2', rh: 'Recursos Humanos' };

class Memoria extends RolesRepository {
  filas: RolFila[] = (Object.values(ROLES) as Rol[]).map((clave) => ({ clave, nombre: NOMBRES[clave], personas: 2, activos: [...PERMISOS_POR_ROL[clave]] }));
  async listar() {
    return this.filas.map((f) => ({ ...f, activos: [...f.activos] }));
  }
  async reemplazarPermisos(clave: Rol, permisos: string[]) {
    this.filas.find((f) => f.clave === clave)!.activos = [...permisos];
  }
}

const token = (rol: Rol, esSuperAdmin = false) => `Bearer ${signAccessToken({ id: 1, email: 'x@x.mx', rol, permisos: PERMISOS_POR_ROL[rol], esSuperAdmin })}`;
const SUPER = token(ROLES.ADMIN, true);
const ADMIN = token(ROLES.ADMIN);
const SUP = token(ROLES.SUPERVISOR);

describe('roles y permisos (A-88)', () => {
  let repo: Memoria;
  let audit: MemoryAuditLogger;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repo = new Memoria();
    audit = new MemoryAuditLogger();
    app = createApp([createRolesModule({ repo, audit })]);
  });

  const guardar = (rol: Rol, permisos: string[], auth = SUPER) => request(app).put(`/api/roles/${rol}/permisos`).set('Authorization', auth).send({ permisos });

  it('solo el super administrador entra: ni el admin ni nadie más', async () => {
    expect((await request(app).get('/api/roles')).status).toBe(401);
    expect((await request(app).get('/api/roles').set('Authorization', ADMIN)).status).toBe(403);
    expect((await request(app).get('/api/roles').set('Authorization', SUP)).status).toBe(403);
    expect((await guardar(ROLES.SUPERVISOR, [], ADMIN)).status).toBe(403);
    const r = await request(app).get('/api/roles').set('Authorization', SUPER);
    expect(r.status).toBe(200);
    expect(r.body.data.map((x: { clave: string }) => x.clave).sort()).toEqual(['admin', 'c2', 'cliente', 'guardia', 'rh', 'supervisor']);
  });

  it('enciende un opcional y lo apaga; la base nunca se quita', async () => {
    const opcional = PERMISOS.USUARIOS_CREAR;
    const sin = (await guardar(ROLES.SUPERVISOR, [])).body.data.activos as string[];
    expect(sin).not.toContain(opcional);
    for (const b of PERMISOS_BASE_POR_ROL[ROLES.SUPERVISOR]) expect(sin).toContain(b);

    const con = (await guardar(ROLES.SUPERVISOR, [opcional])).body.data.activos as string[];
    expect(con).toContain(opcional);
    for (const b of PERMISOS_BASE_POR_ROL[ROLES.SUPERVISOR]) expect(con).toContain(b);
    expect(audit.acciones().includes('roles.permisos_editar')).toBe(true);
  });

  it('no deja conceder lo que ese rol no puede tener', async () => {
    const r = await guardar(ROLES.GUARDIA, [PERMISOS.USUARIOS_BAJA]);
    expect(r.status).toBe(400);
    expect(repo.filas.find((f) => f.clave === 'guardia')!.activos).toEqual(PERMISOS_POR_ROL[ROLES.GUARDIA]);
    // Un opcional de otro rol tampoco: el supervisor no puede borrar definitivamente.
    expect((await guardar(ROLES.SUPERVISOR, [PERMISOS.DATOS_ELIMINAR_DEFINITIVO])).status).toBe(400);
  });

  it('el admin puede recibir eliminar definitivo y eliminar documentos, apagados por defecto', async () => {
    expect(PERMISOS_POR_ROL[ROLES.ADMIN]).not.toContain(PERMISOS.DATOS_ELIMINAR_DEFINITIVO);
    const r = await guardar(ROLES.ADMIN, [PERMISOS.DATOS_ELIMINAR_DEFINITIVO, PERMISOS.DOCUMENTOS_ELIMINAR]);
    expect(r.body.data.activos).toEqual(expect.arrayContaining([PERMISOS.DATOS_ELIMINAR_DEFINITIVO, PERMISOS.DOCUMENTOS_ELIMINAR]));
  });

  it('restablecer vuelve a los permisos de partida y audita', async () => {
    await guardar(ROLES.SUPERVISOR, [PERMISOS.USUARIOS_CREAR]);
    const r = await request(app).post('/api/roles/supervisor/restablecer').set('Authorization', SUPER);
    expect(r.status).toBe(200);
    expect([...r.body.data.activos].sort()).toEqual([...PERMISOS_POR_ROL[ROLES.SUPERVISOR]].sort());
    expect(audit.acciones().includes('roles.permisos_restablecer')).toBe(true);
  });

  it('sin cambios no escribe ni audita', async () => {
    const actuales = PERMISOS_OPCIONALES_POR_ROL[ROLES.SUPERVISOR].filter((p) => PERMISOS_POR_ROL[ROLES.SUPERVISOR].includes(p));
    await guardar(ROLES.SUPERVISOR, actuales);
    expect(audit.acciones().includes('roles.permisos_editar')).toBe(false);
  });

  it('un rol que no existe da 400', async () => {
    expect((await request(app).put('/api/roles/dios/permisos').set('Authorization', SUPER).send({ permisos: [] })).status).toBe(400);
  });
});
