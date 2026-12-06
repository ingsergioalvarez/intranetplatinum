import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  PERMISOS,
  PERMISOS_BASE_POR_ROL,
  PERMISOS_OPCIONALES_POR_ROL,
  PERMISOS_POR_ROL,
  PERMISOS_AGREGABLES,
  ROLES,
  permisosEfectivos,
  type Rol,
} from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createRolesModule } from '../src/modules/roles';
import { RolesRepository, type PersonaFila, type RolFila } from '../src/modules/roles/roles.repository';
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
  // Personas (A-156): Luis supervisor, Ana administradora, Juan guardia.
  ajustes = new Map<number, { concedidos: string[]; quitados: string[] }>();
  private gente = [
    { id: 10, nombre: 'Luis Mora', rol: ROLES.SUPERVISOR },
    { id: 11, nombre: 'Ana Pérez', rol: ROLES.ADMIN },
    { id: 12, nombre: 'Juan Pérez', rol: ROLES.GUARDIA },
    { id: 13, nombre: 'Dueño Super', rol: ROLES.ADMIN, esSuperAdmin: true },
  ] as const;
  private fila(g: { id: number; nombre: string; rol: Rol; esSuperAdmin?: boolean }): PersonaFila {
    const a = this.ajustes.get(g.id) ?? { concedidos: [], quitados: [] };
    return {
      id: g.id,
      nombre: g.nombre,
      rol: g.rol,
      rolNombre: NOMBRES[g.rol],
      activo: true,
      esSuperAdmin: g.esSuperAdmin ?? false,
      delRol: [...(this.filas.find((f) => f.clave === g.rol)!.activos)],
      concedidos: [...a.concedidos],
      quitados: [...a.quitados],
    };
  }
  async personas() {
    return this.gente.map((g) => this.fila(g));
  }
  async persona(id: number) {
    const g = this.gente.find((x) => x.id === id);
    return g ? this.fila(g) : null;
  }
  async reemplazarAjustes(usuarioId: number, concedidos: string[], quitados: string[]) {
    this.ajustes.set(usuarioId, { concedidos, quitados });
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

  it('enciende y apaga cualquier permiso, también los que antes eran base (A-208)', async () => {
    const recomendados = PERMISOS_POR_ROL[ROLES.SUPERVISOR] as string[];
    const baseUno = PERMISOS_BASE_POR_ROL[ROLES.SUPERVISOR][0];
    const sinBase = (await guardar(ROLES.SUPERVISOR, recomendados.filter((p) => p !== baseUno))).body.data.activos as string[];
    expect(sinBase).not.toContain(baseUno);
    expect(sinBase).toHaveLength(recomendados.length - 1);

    const con = (await guardar(ROLES.SUPERVISOR, [...recomendados, PERMISOS.USUARIOS_CREAR])).body.data.activos as string[];
    expect(con).toContain(baseUno);
    expect(con).toContain(PERMISOS.USUARIOS_CREAR);
    expect(audit.acciones().includes('roles.permisos_editar')).toBe(true);
  });

  it('no deja conceder lo que es de otro puesto: marcar asistencia, portal del cliente y quejas', async () => {
    const guardia = PERMISOS_POR_ROL[ROLES.GUARDIA] as string[];
    expect((await guardar(ROLES.GUARDIA, [...guardia, PERMISOS.PORTAL_CLIENTE])).status).toBe(400);
    expect(repo.filas.find((f) => f.clave === 'guardia')!.activos).toEqual(PERMISOS_POR_ROL[ROLES.GUARDIA]);
    expect((await guardar(ROLES.SUPERVISOR, [...PERMISOS_POR_ROL[ROLES.SUPERVISOR], PERMISOS.ASISTENCIA_MARCAR])).status).toBe(400);
    // Lo que sí es de su puesto, lo puede tener (y apagar).
    expect((await guardar(ROLES.GUARDIA, guardia.filter((p) => p !== PERMISOS.ASISTENCIA_MARCAR))).status).toBe(200);
    // Y a un guardia sí se le puede dar algo más (la decisión es del super administrador).
    expect((await guardar(ROLES.GUARDIA, [...guardia, PERMISOS.USUARIOS_BAJA])).status).toBe(200);
  });

  it('el admin puede recibir eliminar definitivo y eliminar documentos, apagados por defecto', async () => {
    expect(PERMISOS_POR_ROL[ROLES.ADMIN]).not.toContain(PERMISOS.DATOS_ELIMINAR_DEFINITIVO);
    const r = await guardar(ROLES.ADMIN, [...PERMISOS_POR_ROL[ROLES.ADMIN], PERMISOS.DATOS_ELIMINAR_DEFINITIVO, PERMISOS.DOCUMENTOS_ELIMINAR]);
    expect(r.body.data.activos).toEqual(expect.arrayContaining([PERMISOS.DATOS_ELIMINAR_DEFINITIVO, PERMISOS.DOCUMENTOS_ELIMINAR]));
  });

  it('restablecer vuelve a los permisos de partida y audita', async () => {
    await guardar(ROLES.SUPERVISOR, [...PERMISOS_POR_ROL[ROLES.SUPERVISOR], PERMISOS.USUARIOS_CREAR]);
    const r = await request(app).post('/api/roles/supervisor/restablecer').set('Authorization', SUPER);
    expect(r.status).toBe(200);
    expect([...r.body.data.activos].sort()).toEqual([...PERMISOS_POR_ROL[ROLES.SUPERVISOR]].sort());
    expect(audit.acciones().includes('roles.permisos_restablecer')).toBe(true);
  });

  it('sin cambios no escribe ni audita', async () => {
    await guardar(ROLES.SUPERVISOR, PERMISOS_POR_ROL[ROLES.SUPERVISOR] as string[]);
    expect(audit.acciones().includes('roles.permisos_editar')).toBe(false);
  });

  it('un rol que no existe da 400', async () => {
    expect((await request(app).put('/api/roles/dios/permisos').set('Authorization', SUPER).send({ permisos: [] })).status).toBe(400);
  });
});

describe('permisos por persona (A-156)', () => {
  let repo: Memoria;
  let audit: MemoryAuditLogger;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repo = new Memoria();
    audit = new MemoryAuditLogger();
    app = createApp([createRolesModule({ repo, audit })]);
  });

  const ver = (id: number, auth = SUPER) => request(app).get(`/api/roles/personas/${id}`).set('Authorization', auth);
  const guardar = (id: number, concedidos: string[], quitados: string[], auth = SUPER) =>
    request(app).put(`/api/roles/personas/${id}`).set('Authorization', auth).send({ concedidos, quitados });

  it('solo el super administrador entra a la lista y a los ajustes', async () => {
    expect((await request(app).get('/api/roles/personas')).status).toBe(401);
    expect((await request(app).get('/api/roles/personas').set('Authorization', ADMIN)).status).toBe(403);
    expect((await ver(10, SUP)).status).toBe(403);
    expect((await guardar(10, [PERMISOS.USUARIOS_BAJA], [], ADMIN)).status).toBe(403);
    const r = await request(app).get('/api/roles/personas').set('Authorization', SUPER);
    expect(r.status).toBe(200);
    expect(r.body.data).toHaveLength(4);
    expect(r.body.data[0]).toMatchObject({ nombre: 'Luis Mora', rol: 'supervisor', personalizados: 0 });
  });

  it('le agrega un permiso a una persona y se lo quita solo a ella', async () => {
    // Luis (supervisor) no trae «dar de baja a la gente»? Es opcional del rol y está encendido por defecto: se lo quitamos a él.
    const quitable = PERMISOS_OPCIONALES_POR_ROL[ROLES.SUPERVISOR][0];
    const agregable = PERMISOS.DATOS_ELIMINAR_DEFINITIVO;
    const r = await guardar(10, [agregable], [quitable]);
    expect(r.status).toBe(200);
    expect(r.body.data.concedidos).toEqual([agregable]);
    expect(r.body.data.quitados).toEqual([quitable]);
    expect(r.body.data.efectivos).toContain(agregable);
    expect(r.body.data.efectivos).not.toContain(quitable);
    // Los demás del mismo rol no cambian.
    expect(repo.filas.find((f) => f.clave === 'supervisor')!.activos).toContain(quitable);
    expect(audit.acciones()).toContain('roles.permisos_persona');
    // La lista lo marca como personalizado (2 ajustes).
    const lista = await request(app).get('/api/roles/personas').set('Authorization', SUPER);
    expect(lista.body.data.find((x: { id: number }) => x.id === 10).personalizados).toBe(2);
  });

  it('se puede quitar también un permiso base de su rol; lo que su rol ya trae no se guarda como agregado', async () => {
    const base = PERMISOS_BASE_POR_ROL[ROLES.SUPERVISOR][0];
    const r = await guardar(10, [], [base]);
    expect(r.status).toBe(200);
    expect(r.body.data.quitados).toContain(base);
    expect(r.body.data.efectivos).not.toContain(base);
    // Un permiso que el rol no trae no se puede "quitar": no queda guardado.
    const noTrae = PERMISOS.DATOS_ELIMINAR_DEFINITIVO;
    const r2 = await guardar(10, [], [base, noTrae]);
    expect(r2.body.data.quitados).not.toContain(noTrae);
    const vuelve = await guardar(10, [], []);
    expect(vuelve.body.data.quitados).toEqual([]);
    // Agregar lo que el rol ya trae es no hacer nada: no queda ajuste.
    const yaTrae = PERMISOS_POR_ROL[ROLES.SUPERVISOR][0];
    const ok = await guardar(10, [yaTrae], []);
    expect(ok.status).toBe(200);
    expect(ok.body.data.concedidos).toEqual([]);
  });

  it('a un super administrador se le puede apagar cualquier permiso, y no agregarle nada (A-158)', async () => {
    const lista = await request(app).get('/api/roles/personas').set('Authorization', SUPER);
    expect(lista.body.data.find((x: { id: number }) => x.id === 13)).toMatchObject({ esSuperAdmin: true, personalizados: 0 });
    // Aparece con todo prendido: todo lo que el super pasa.
    const v = await ver(13);
    expect(v.status).toBe(200);
    expect(v.body.data.esSuperAdmin).toBe(true);
    expect(v.body.data.efectivos).toEqual([...PERMISOS_AGREGABLES].sort());
    // Apagar uno, aunque no esté en el rol de admin.
    const r = await guardar(13, [], [PERMISOS.DATOS_ELIMINAR_DEFINITIVO]);
    expect(r.status).toBe(200);
    expect(r.body.data.quitados).toEqual([PERMISOS.DATOS_ELIMINAR_DEFINITIVO]);
    expect(r.body.data.efectivos).not.toContain(PERMISOS.DATOS_ELIMINAR_DEFINITIVO);
    expect(audit.acciones()).toContain('roles.permisos_persona');
    // Agregar no tiene sentido: ya los tiene todos.
    expect((await guardar(13, [PERMISOS.USUARIOS_BAJA], [])).status).toBe(400);
    // Prender todo de nuevo.
    expect((await guardar(13, [], [])).body.data.quitados).toEqual([]);
    // Los de los puestos de guardia y cliente no son parte de lo que pasa, así que no se «apagan».
    const noPasa = await guardar(13, [], [PERMISOS.ASISTENCIA_MARCAR]);
    expect(noPasa.body.data.quitados).toEqual([]);
  });

  it('no se agrega lo de los puestos de guardia y cliente ni lo que no existe', async () => {
    expect((await guardar(10, [PERMISOS.ASISTENCIA_MARCAR], [])).status).toBe(400);
    expect((await guardar(10, [PERMISOS.PORTAL_CLIENTE], [])).status).toBe(400);
    expect((await guardar(10, ['inventado.permiso'], [])).status).toBe(400);
    expect((await ver(999)).status).toBe(404);
    expect(repo.ajustes.size).toBe(0);
  });

  it('«volver a los del rol» deja a la persona sin ajustes', async () => {
    await guardar(12, [PERMISOS.USUARIOS_BAJA], []);
    expect(repo.ajustes.get(12)!.concedidos).toEqual([PERMISOS.USUARIOS_BAJA]);
    const r = await guardar(12, [], []);
    expect(r.body.data.concedidos).toEqual([]);
    expect(r.body.data.quitados).toEqual([]);
    expect(r.body.data.efectivos.sort()).toEqual([...PERMISOS_POR_ROL[ROLES.GUARDIA]].sort());
  });

  it('permisosEfectivos: lo personal manda sobre el rol', () => {
    expect(permisosEfectivos(['a', 'b'], ['c'], ['a']).sort()).toEqual(['b', 'c']);
    expect(permisosEfectivos(['a'], ['b'], ['b']).sort()).toEqual(['a']);
    expect(permisosEfectivos(['a', 'a'], ['a'], []).sort()).toEqual(['a']);
    expect(PERMISOS_AGREGABLES).not.toContain(PERMISOS.ASISTENCIA_MARCAR);
  });
});
