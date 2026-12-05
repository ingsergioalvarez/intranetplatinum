import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS_POR_ROL, ROLES, type EntradaPerfil, type Paginated, type Rol } from '@platinum/shared';
import { createApp } from '../src/app';
import { createUsuariosModule } from '../src/modules/usuarios';
import { armarLinea, type BitacoraPerfilPuerto, type FilasPerfil } from '../src/modules/usuarios/bitacoraPerfil';
import { signAccessToken } from '../src/core';
import { MemoryAuditLogger } from './helpers/memoryAudit';

const dia = (d: number, h = 10) => new Date(Date.UTC(2026, 11, d, h + 6));

const filas: FilasPerfil = {
  nombre: 'Lorena Pérez',
  eventos: [
    { id: 1, tipo: 'rostro_registrado', ocurrioEn: dia(2), detalle: 'Registró su rostro (pendiente de revisión)', actorNombre: null, fotoClave: null },
    { id: 2, tipo: 'incidencia_rostro', ocurrioEn: dia(3), detalle: 'Rostro no guardado: la cámara vio una cara que ya está registrada en la cuenta de José', actorNombre: null, fotoClave: 'intentos/x.jpg' },
    { id: 3, tipo: 'retardo', ocurrioEn: dia(4), detalle: 'Llegó 12 min tarde a Torre Norte', actorNombre: null, fotoClave: null },
    { id: 4, tipo: 'asignacion', ocurrioEn: dia(1), detalle: 'Asignada a Torre Norte', actorNombre: 'Ana Admin', fotoClave: null },
  ],
  auditoria: [
    { id: 10, accion: 'usuarios.crear', fecha: dia(1, 9), datos: { rol: 'guardia', sitio: 'Torre Norte' }, actorId: 1, actorNombre: 'Ana Admin' },
    { id: 11, accion: 'usuarios.editar', fecha: dia(5), datos: { antes: { telefono: null }, despues: { telefono: '5511223344' } }, actorId: 1, actorNombre: 'Ana Admin' },
    { id: 12, accion: 'auth.login', fecha: dia(6), datos: null, actorId: 7, actorNombre: 'Lorena Pérez' },
    { id: 13, accion: 'auth.dispositivo_quitado_admin', fecha: dia(7), datos: { guardiaId: 7 }, actorId: 1, actorNombre: 'Ana Admin' },
    { id: 14, accion: 'asistencia.intento_fuera_de_rango', fecha: dia(8), datos: { tipo: 'entrada', distanciaM: 480, radioM: 150 }, actorId: 7, actorNombre: 'Lorena Pérez' },
    { id: 15, accion: 'asistencia.registrar_rostro', fecha: dia(9), datos: {}, actorId: 1, actorNombre: 'Ana Admin' },
  ],
  conSuCara: [{ id: 5, creadaEn: dia(10), motivo: 'rostro_de_otro', distancia: 0.3, fotoClave: 'intentos/y.jpg', deNombre: 'Mario Ruiz' }],
};

const puerto: BitacoraPerfilPuerto = { filas: async (id) => (id === 7 ? filas : null) };
const app = createApp([createUsuariosModule({ repo: {} as never, audit: new MemoryAuditLogger(), sitios: {} as never, bitacoraPerfil: puerto })]);
const token = (id: number, rol: Rol, permisos: readonly string[] = PERMISOS_POR_ROL[rol]) =>
  signAccessToken({ id, email: `u${id}@platinum.local`, rol, permisos: [...permisos] });
const pedir = (t: string, url: string) => request(app).get(`/api/usuarios/${url}`).set('Authorization', `Bearer ${t}`);
const ADMIN = token(1, ROLES.ADMIN);

describe('bitácora del perfil (A-166)', () => {
  it('junta bitácora, auditoría y los intentos con su cara, lo más nuevo arriba, sin repetir lo que ya es evento', async () => {
    const r = await pedir(ADMIN, '7/bitacora?limit=100');
    expect(r.status).toBe(200);
    const items = (r.body.data as Paginated<EntradaPerfil>).items;
    const textos = items.map((e) => e.texto);
    // El registro de rostro por el administrador ya está como evento de la bitácora: no aparece dos veces desde la auditoría.
    expect(textos.some((t) => t.includes('asistencia.registrar_rostro'))).toBe(false);
    expect(items).toHaveLength(10);
    const fechas = items.map((e) => e.cuando);
    expect([...fechas].sort().reverse()).toEqual(fechas);
    expect(textos[0]).toBe('La cámara reconoció su cara cuando Mario Ruiz intentó marcar con su cuenta (parecido muy alto)');
  });

  it('cuenta lo que pasó en tercera persona y dice quién lo hizo', async () => {
    const r = await pedir(ADMIN, '7/bitacora?limit=100');
    const items = (r.body.data as Paginated<EntradaPerfil>).items;
    const por = (frag: string) => items.find((e) => e.texto.includes(frag))!;
    expect(por('Se creó su cuenta')).toMatchObject({ categoria: 'cuenta', quien: 'Ana Admin', texto: 'Se creó su cuenta (guardia, en Torre Norte)' });
    expect(por('Se cambiaron sus datos').texto).toBe('Se cambiaron sus datos. teléfono: «vacío» → «5511223344»');
    // Lo que hace la propia persona no lleva «quién».
    expect(por('Inició sesión')).toMatchObject({ categoria: 'accesos', quien: null });
    expect(por('Se le quitó un celular guardado')).toMatchObject({ categoria: 'accesos', quien: 'Ana Admin' });
    expect(por('a 480 m de su sitio').texto).toBe('Intentó marcar su entrada a 480 m de su sitio (máximo 150 m): no se registró');
    expect(por('Asignada a Torre Norte')).toMatchObject({ categoria: 'sitio', quien: 'Ana Admin' });
    expect(por('12 min tarde').categoria).toBe('asistencia');
    // Los intentos traen la foto como evidencia.
    expect(por('Rostro no guardado').foto).toContain('/api/archivos/');
    expect(por('Mario Ruiz').foto).toContain('/api/archivos/');
  });

  it('filtra por categoría y pagina', async () => {
    const rostro = (await pedir(ADMIN, '7/bitacora?categoria=rostro')).body.data as Paginated<EntradaPerfil>;
    expect(rostro.items.map((e) => e.categoria)).toEqual(['rostro', 'rostro', 'rostro']);
    const pag = await pedir(ADMIN, '7/bitacora?limit=4&page=3');
    expect(pag.body.data.items).toHaveLength(2);
    expect(pag.body.data.total).toBe(10);
  });

  it('solo administradores y RH; los demás no la ven y una persona inexistente es 404', async () => {
    expect((await pedir(token(2, ROLES.SUPERVISOR), '7/bitacora')).status).toBe(403);
    expect((await pedir(token(3, ROLES.GUARDIA), '7/bitacora')).status).toBe(403);
    expect((await pedir(token(5, ROLES.RH), '7/bitacora')).status).toBe(200);
    expect((await pedir(ADMIN, '99/bitacora')).status).toBe(404);
  });
});

describe('registro de rostro que falló (A-184)', () => {
  it('queda en la bitácora del perfil diciendo qué fotos no parecían de la misma persona', () => {
    const base: FilasPerfil = { nombre: 'Lorena Pérez', eventos: [], conSuCara: [], auditoria: [] };
    const fila = (fotos: number[]) => ({ ...base, auditoria: [{ id: 1, accion: 'asistencia.registro_fallido', fecha: dia(5), datos: { motivo: 'misma_persona', fotos }, actorId: 7, actorNombre: 'Lorena Pérez' }] });
    expect(armarLinea(fila([3]), 7)[0]).toMatchObject({ categoria: 'rostro', texto: 'Intentó registrar su rostro, pero las fotos no parecían de la misma persona (la foto 3). No se guardó' });
    expect(armarLinea(fila([4, 5]), 7)[0].texto).toContain('las fotos 4 y 5');
  });
});
