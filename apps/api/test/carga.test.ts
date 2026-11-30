import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { PERMISOS_POR_ROL, ROLES, type DatosCarga, type FilaCarga, type Rol, type ValidacionCarga } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createCargaModule } from '../src/modules/carga';
import { CargaRepository, type SitioNuevoCarga, type UsuarioNuevoCarga } from '../src/modules/carga/carga.repository';
import { leerExcelDeCarga } from '../src/modules/carga/carga.parser';
import { leerCoordenadas, revisarCarga, type ContextoCarga, type PlanCliente } from '../src/modules/carga/carga.validador';
import { MemoryAuditLogger } from './helpers/memoryAudit';

const PLANTILLA = join(__dirname, '../../../docs/plantillas/platinum-carga-clientes-sitios-usuarios-v2b.xlsx');

// ---------- Datos de prueba ----------
const fila = (n: number, valores: Record<string, string>): FilaCarga => ({ fila: n, ...valores });

const cliente = (n: number, extra: Record<string, string> = {}) =>
  fila(n, { cliente: 'MG', razonSocial: 'MG Autos SA', contacto: 'Ana López', cargo: 'Gerente', telefonoContacto: '5512345678', correoContacto: 'ana@mg.mx', ...extra });
const supervisor = (n: number, extra: Record<string, string> = {}) => fila(n, { nombre: 'Luis Mora', rol: 'Supervisor', telefono: '5598765432', ...extra });
const sitio = (n: number, extra: Record<string, string> = {}) => fila(n, { zona: 'Norte', cliente: 'MG', sitio: 'MG Atizapán', supervisor: 'Luis Mora', coordenadas: '19.5555, -99.2222', ...extra });
const guardia = (n: number, extra: Record<string, string> = {}) => fila(n, { nombre: 'Juan Pérez López', telefono: '5511111111', tipo: 'Fijo', sitio: 'MG Atizapán', ...extra });
const vacia = (): DatosCarga => ({ clientes: [], supervisores: [], sitios: [], guardias: [] });
const completa = (): DatosCarga => ({
  clientes: [cliente(3)],
  supervisores: [supervisor(3)],
  sitios: [sitio(3)],
  guardias: [guardia(3), guardia(4, { nombre: 'Pedro Ruiz', tipo: 'Comodín' })],
});
const ctxVacio = (): ContextoCarga => ({ clientes: [], sitios: [], usuarios: [], zonas: [] });
const errorDe = (v: ValidacionCarga, hoja: keyof DatosCarga, n: number, campo?: string) => v.hojas[hoja].find((r) => r.fila === n)?.errores.find((e) => !campo || e.campo === campo);

// ---------- Doble en memoria ----------
class MemoriaCarga extends CargaRepository {
  ctx: ContextoCarga = ctxVacio();
  sitiosSupervisor = new Map<number, number | null>();
  creados: { tipo: string; id: number; datos: unknown }[] = [];
  falla: string | null = null;
  private seq = 100;
  async contexto() {
    return { ...this.ctx, supervisorDeSitio: this.sitiosSupervisor };
  }
  async administrador(id: number) {
    return id === 1 ? { id: 1, nombre: 'Alexis' } : null;
  }
  async crearCliente(c: PlanCliente, propietarioId: number) {
    if (this.falla === c.nombreComercial) throw new Error('Falló a propósito');
    const id = ++this.seq;
    this.ctx.clientes.push({ id, nombre: c.nombreComercial, rfc: c.rfc });
    this.creados.push({ tipo: 'cliente', id, datos: { ...c, propietarioId } });
    return id;
  }
  async crearUsuario(u: UsuarioNuevoCarga) {
    const id = ++this.seq;
    this.ctx.usuarios.push({ id, nombre: u.nombre, email: u.email, rol: u.rol, activo: true });
    this.creados.push({ tipo: 'usuario', id, datos: u });
    return id;
  }
  async crearSitio(s: SitioNuevoCarga) {
    const id = ++this.seq;
    const dueno = this.ctx.clientes.find((c) => c.id === s.clienteId)!;
    this.ctx.sitios.push({ id, nombre: s.nombre, clienteId: s.clienteId, clienteNombre: dueno.nombre });
    this.sitiosSupervisor.set(id, s.supervisorId);
    this.creados.push({ tipo: 'sitio', id, datos: s });
    return id;
  }
}

describe('lectura del Excel de carga (A-126)', () => {
  it('lee la plantilla real: sus clientes y sitios, sin las filas de ejemplo', async () => {
    const datos = await leerExcelDeCarga(readFileSync(PLANTILLA));
    expect(datos.clientes).toHaveLength(11);
    expect(datos.sitios).toHaveLength(24);
    expect(datos.supervisores).toHaveLength(0);
    expect(datos.guardias).toHaveLength(0);
    expect(datos.sitios[0]).toMatchObject({ zona: 'Norte', cliente: 'MG', sitio: 'MG Atizapán', coordenadas: '' });
    expect(datos.clientes.some((c) => c.cliente === 'Agencia Demo')).toBe(false);
  });

  it('la plantilla sin llenar sale toda con error (faltan coordenadas y contacto)', async () => {
    const datos = await leerExcelDeCarga(readFileSync(PLANTILLA));
    const { validacion } = revisarCarga(datos, ctxVacio());
    expect(validacion.resumen.clientes.error).toBe(11);
    expect(validacion.resumen.sitios.crear).toBe(0);
    expect(errorDe(validacion, 'sitios', 3, 'coordenadas')?.mensaje).toContain('obligatorias');
  });

  it('un archivo que no es el Excel de carga se rechaza con un mensaje claro', async () => {
    await expect(leerExcelDeCarga(Buffer.from('no es un excel'))).rejects.toMatchObject({ status: 400 });
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('Otra cosa');
    const raro = Buffer.from(await wb.xlsx.writeBuffer());
    await expect(leerExcelDeCarga(raro)).rejects.toThrow(/Falta la hoja "Clientes"/);
  });
});

describe('coordenadas (A-126)', () => {
  it('entiende lo que da Google Maps', () => {
    expect(leerCoordenadas('19.4326, -99.1332')).toEqual({ lat: 19.4326, lng: -99.1332 });
    expect(leerCoordenadas('(19.4326; -99.1332)')).toEqual({ lat: 19.4326, lng: -99.1332 });
    expect(leerCoordenadas('https://www.google.com/maps/place/X/@19.4326,-99.1332,17z/data=!3m1')).toEqual({ lat: 19.4326, lng: -99.1332 });
    expect(leerCoordenadas('https://www.google.com/maps?q=19.4326,-99.1332')).toEqual({ lat: 19.4326, lng: -99.1332 });
    expect(leerCoordenadas('hola')).toBeNull();
    expect(leerCoordenadas('19.4326')).toBeNull();
  });
});

describe('revisión del archivo (A-126)', () => {
  it('un archivo bien llenado: todo se crea, con el correo de la empresa generado y la cadena de cada guardia', () => {
    const { validacion, plan } = revisarCarga(completa(), ctxVacio());
    for (const hoja of ['clientes', 'supervisores', 'sitios', 'guardias'] as const) {
      expect(validacion.hojas[hoja].every((r) => r.estado === 'crear')).toBe(true);
    }
    expect(validacion.hojas.supervisores[0].correo).toBe('luis.mora@platinumagency.com.mx');
    expect(validacion.hojas.guardias[0].correo).toBe('juan.perez@platinumagency.com.mx');
    expect(validacion.hojas.guardias[0].liga).toContain('MG Atizapán');
    expect(validacion.hojas.guardias[1].liga).toContain('Comodín');
    expect(plan.sitios[0]).toMatchObject({ cliente: { fila: 3 }, supervisor: { fila: 3 }, lat: 19.5555, lng: -99.2222 });
    expect(plan.guardias[0]).toMatchObject({ esComodin: false, sitio: { fila: 3 } });
    expect(plan.guardias[1]).toMatchObject({ esComodin: true, supervisor: { fila: 3 }, sitio: null });
  });

  it('clientes: pide contacto completo, valida RFC, teléfonos y correos; la razón social es opcional', () => {
    const datos = { ...vacia(), clientes: [fila(3, { cliente: 'X' }), cliente(4, { cliente: 'Y', rfc: 'malo', telefonoContacto: '123', correoContacto: 'nada', telefono: '55', correo: 'x' }), cliente(5, { cliente: '¿? escribe el cliente' })] };
    const v = revisarCarga(datos, ctxVacio()).validacion;
    expect(v.hojas.clientes[0].errores.map((e) => e.campo)).toEqual(expect.arrayContaining(['contacto', 'cargo', 'telefonoContacto']));
    expect(v.hojas.clientes[0].errores.map((e) => e.campo)).not.toContain('razonSocial');
    expect(v.hojas.clientes[0].errores.map((e) => e.campo)).not.toContain('correoContacto');
    expect(v.hojas.clientes[1].errores.map((e) => e.campo)).toEqual(expect.arrayContaining(['rfc', 'telefonoContacto', 'correoContacto', 'telefono', 'correo']));
    expect(errorDe(v, 'clientes', 5, 'cliente')?.mensaje).toContain('¿?');
  });

  it('un cliente repetido en el archivo o que ya existe', () => {
    const datos = { ...vacia(), clientes: [cliente(3), cliente(4)] };
    const v = revisarCarga(datos, ctxVacio()).validacion;
    expect(v.hojas.clientes[1].estado).toBe('error');
    expect(errorDe(v, 'clientes', 4, 'cliente')?.mensaje).toContain('fila 3');
    const ya = revisarCarga({ ...vacia(), clientes: [cliente(3)] }, { ...ctxVacio(), clientes: [{ id: 9, nombre: 'mg', rfc: null }] }).validacion;
    expect(ya.hojas.clientes[0].estado).toBe('existe');
  });

  it('clientes: el correo del contacto es opcional; si lo escriben, debe ser válido (A-147)', () => {
    const r = revisarCarga({ ...vacia(), clientes: [cliente(3, { cliente: 'Lexus', correoContacto: '' }), cliente(4, { cliente: 'Isuzu', correoContacto: 'nada' })] }, ctxVacio());
    expect(r.validacion.hojas.clientes.map((x) => x.estado)).toEqual(['crear', 'error']);
    expect(r.plan.clientes[0].contacto.email).toBeNull();
  });

  it('clientes: sin razón social se carga con el nombre del cliente (A-146)', () => {
    const r = revisarCarga({ ...vacia(), clientes: [cliente(3, { cliente: 'Lexus', razonSocial: '' }), cliente(4, { cliente: 'Isuzu', razonSocial: 'Isuzu Motors SA' })] }, ctxVacio());
    expect(r.validacion.hojas.clientes.map((x) => x.estado)).toEqual(['crear', 'crear']);
    expect(r.plan.clientes.map((c) => c.razonSocial)).toEqual(['Lexus', 'Isuzu Motors SA']);
  });

  it('supervisores: rol, teléfono y correo de la empresa; sugiere el nombre bien escrito', () => {
    const datos = { ...vacia(), supervisores: [supervisor(3, { rol: 'Jefe', telefono: '' }), supervisor(4, { nombre: 'Ana Gil', correo: 'ana@gmail.com' })] };
    const v = revisarCarga(datos, ctxVacio()).validacion;
    expect(v.hojas.supervisores[0].errores.map((e) => e.campo)).toEqual(expect.arrayContaining(['rol']));
    expect(errorDe(v, 'supervisores', 4, 'correo')).toMatchObject({ sugerencia: 'ana.gil@platinumagency.com.mx' });
    // Un administrador no necesita teléfono.
    const admin = revisarCarga({ ...vacia(), supervisores: [supervisor(3, { nombre: 'Marta Gil', rol: 'Administrador', telefono: '' })] }, ctxVacio()).validacion;
    expect(admin.hojas.supervisores[0].estado).toBe('crear');
    // Recursos Humanos (A-143): se reconoce como RH o como Recursos Humanos, y tampoco exige teléfono personal.
    for (const rol of ['RH', 'Recursos Humanos']) {
      const rh = revisarCarga({ ...vacia(), supervisores: [supervisor(3, { nombre: 'Rocio Sanchez', rol, telefono: '5610833397', correo: 'rh@platinumagency.com.mx' })] }, ctxVacio());
      expect(rh.validacion.hojas.supervisores[0].estado, rol).toBe('crear');
      expect(rh.plan.supervisores[0].rol, rol).toBe('rh');
    }
  });

  it('sitios: el cliente debe estar en la hoja Clientes y el supervisor entre los supervisores, con sugerencia', () => {
    const datos = { ...completa(), sitios: [sitio(3, { cliente: 'Hyunday', supervisor: 'Luis Moraa' })] };
    const v = revisarCarga(datos, ctxVacio()).validacion;
    expect(errorDe(v, 'sitios', 3, 'cliente')?.mensaje).toContain('no está en la hoja Clientes');
    expect(errorDe(v, 'sitios', 3, 'supervisor')).toMatchObject({ sugerencia: 'Luis Mora' });
  });

  it('un administrador también puede ser el responsable de un sitio (A-141)', () => {
    const datos = {
      ...completa(),
      supervisores: [supervisor(3), supervisor(4, { nombre: 'Luis Zamora', rol: 'Administrador', telefono: '', correo: 'zamora@platinumagency.com.mx' })],
      sitios: [sitio(3, { supervisor: 'Luis Zamora' })],
    };
    const v = revisarCarga(datos, ctxVacio()).validacion;
    expect(v.hojas.sitios[0].estado).toBe('crear');
    expect(v.hojas.guardias[0].estado).toBe('crear');
    // Un administrador que ya existe en el sistema también sirve.
    const ctx: ContextoCarga = { ...ctxVacio(), usuarios: [{ id: 9, nombre: 'Luis Zamora', email: 'zamora@platinumagency.com.mx', rol: 'admin', activo: true }] };
    expect(revisarCarga({ ...completa(), sitios: [sitio(3, { supervisor: 'Luis Zamora' })] }, ctx).validacion.hojas.sitios[0].estado).toBe('crear');
  });

  it('sitios: las coordenadas son obligatorias, deben estar en México y se avisa si las invirtieron', () => {
    const datos = { ...completa(), sitios: [sitio(3, { coordenadas: '' }), sitio(4, { sitio: 'B', coordenadas: '-99.2, 19.5' }), sitio(5, { sitio: 'C', coordenadas: '40.7, -74.0' }), sitio(6, { sitio: 'D', coordenadas: 'xx' })] };
    const v = revisarCarga(datos, ctxVacio()).validacion;
    expect(errorDe(v, 'sitios', 3, 'coordenadas')?.mensaje).toContain('obligatorias');
    expect(errorDe(v, 'sitios', 4, 'coordenadas')).toMatchObject({ sugerencia: '19.5, -99.2' });
    expect(errorDe(v, 'sitios', 5, 'coordenadas')?.mensaje).toContain('fuera de México');
    expect(errorDe(v, 'sitios', 6, 'coordenadas')?.mensaje).toContain('No se entienden');
  });

  it('las coordenadas de Google Maps traen hasta 15 decimales: se guardan con 7', () => {
    const datos = { ...completa(), sitios: [sitio(3, { coordenadas: '19.562369477826124, -99.20123456789' })] };
    const { plan, validacion } = revisarCarga(datos, ctxVacio());
    expect(validacion.hojas.sitios[0].estado).toBe('crear');
    expect(plan.sitios[0]).toMatchObject({ lat: 19.5623695, lng: -99.2012346 });
  });

  it('un comodín sin supervisor escrito toma el del sitio que pusieron, y no se queda en ese sitio', () => {
    const datos = { ...completa(), guardias: [guardia(3, { nombre: 'Lalo Gil', tipo: 'Comodín', sitio: 'MG Atizapán' })] };
    const { validacion, plan } = revisarCarga(datos, ctxVacio());
    expect(validacion.hojas.guardias[0].estado).toBe('crear');
    expect(validacion.hojas.guardias[0].avisos.join(' ')).toContain('queda con el supervisor de MG Atizapán (Luis Mora)');
    expect(plan.guardias[0]).toMatchObject({ esComodin: true, sitio: null, supervisor: { fila: 3 } });
  });

  it('un comodín lleva un sitio con supervisor: sin sitio, o con un sitio sin supervisor, es error', () => {
    const sinSitio = { ...completa(), guardias: [guardia(3, { tipo: 'Comodín', sitio: '' })] };
    expect(errorDe(revisarCarga(sinSitio, ctxVacio()).validacion, 'guardias', 3, 'sitio')?.mensaje).toContain('lleva un sitio de su supervisor');
    // Un sitio que ya existe en el sistema pero no tiene supervisor.
    const ctx: ContextoCarga = { ...ctxVacio(), clientes: [{ id: 1, nombre: 'MG', rfc: null }], sitios: [{ id: 5, nombre: 'MG Satélite', clienteId: 1, clienteNombre: 'MG', supervisorId: null }] };
    const sinSup = { ...vacia(), guardias: [guardia(3, { tipo: 'Comodín', sitio: 'MG Satélite' })] };
    expect(errorDe(revisarCarga(sinSup, ctx).validacion, 'guardias', 3, 'sitio')?.mensaje).toContain('Ese sitio no tiene supervisor');
    // El fijo, en cambio, solo recibe un aviso: queda ligado a su sitio.
    const fijo = { ...vacia(), guardias: [guardia(3, { sitio: 'MG Satélite' })] };
    const v = revisarCarga(fijo, ctx).validacion;
    expect(v.hojas.guardias[0].estado).toBe('crear');
    expect(v.hojas.guardias[0].avisos.join(' ')).toContain('no tiene supervisor');
  });
  it('un comodín puede tomar el supervisor de un sitio que ya existe en el sistema', () => {
    const ctx: ContextoCarga = { ...ctxVacio(), clientes: [{ id: 1, nombre: 'MG', rfc: null }], sitios: [{ id: 5, nombre: 'MG Satélite', clienteId: 1, clienteNombre: 'MG', supervisorId: 8 }], usuarios: [{ id: 8, nombre: 'Luis Mora', email: 'luis.mora@platinumagency.com.mx', rol: ROLES.SUPERVISOR, activo: true }] };
    const datos = { ...vacia(), guardias: [guardia(3, { nombre: 'Lalo Gil', tipo: 'Comodín', sitio: 'MG Satélite' })] };
    const r = revisarCarga(datos, ctx);
    expect(r.validacion.hojas.guardias[0].estado).toBe('crear');
    expect(r.plan.guardias[0].supervisor).toEqual({ id: 8 });
  });
  it('sitios: el supervisor del sitio es obligatorio; la zona escrita se compara con la real', () => {
    const zonas: ContextoCarga['zonas'] = [{ nombre: 'Zona Sur', forma: 'circulo', lat: 19.3, lng: -99.1, radioM: 2000, puntos: null }];
    const sin = { ...completa(), sitios: [sitio(3, { supervisor: '' })] };
    expect(errorDe(revisarCarga(sin, ctxVacio()).validacion, 'sitios', 3, 'supervisor')?.mensaje).toContain('lleva su supervisor');
    const datos = { ...completa(), sitios: [sitio(3, { coordenadas: '19.3, -99.1', zona: 'Norte' })] };
    const v = revisarCarga(datos, { ...ctxVacio(), zonas }).validacion;
    expect(v.hojas.sitios[0].estado).toBe('crear');
    expect(v.hojas.sitios[0].avisos.join(' ')).toContain('Dice "Norte" pero cae en Zona Sur');
  });
  it('el sitio de pruebas que ya existe se reconoce aunque el cliente esté sin definir', () => {
    const ctx: ContextoCarga = { ...ctxVacio(), clientes: [{ id: 1, nombre: 'Comunicalo', rfc: null }], sitios: [{ id: 5, nombre: 'Poetas Comunicalo', clienteId: 1, clienteNombre: 'Comunicalo' }] };
    const datos = { ...vacia(), sitios: [sitio(3, { cliente: '¿? Cliente de Poetas', sitio: 'Poetas Comunicalo', coordenadas: 'ya existe en el sistema', supervisor: '' })] };
    const v = revisarCarga(datos, ctx).validacion;
    expect(v.hojas.sitios[0].estado).toBe('existe');
  });

  it('guardias: tipo, teléfono y sitio de la hoja Sitios (también el comodín)', () => {
    const datos = {
      ...completa(),
      guardias: [
        guardia(3, { tipo: 'Otro' }),
        guardia(4, { nombre: 'Beto Ruiz', telefono: '12', sitio: 'MG Atizapan' }),
        guardia(5, { nombre: 'Carlos Gil', sitio: 'Lugar inexistente' }),
        guardia(6, { nombre: 'Dani Soto', tipo: 'Comodín', sitio: '' }),
        guardia(7, { nombre: 'Eva Paz', sitio: '' }),
        guardia(8, { nombre: 'Fer Gil', correo: 'fer@gmail.com' }),
      ],
    };
    const v = revisarCarga(datos, ctxVacio()).validacion;
    expect(errorDe(v, 'guardias', 3, 'tipo')?.mensaje).toContain('Fijo o Comodín');
    expect(errorDe(v, 'guardias', 4, 'telefono')?.mensaje).toContain('10 dígitos');
    // "MG Atizapan" (sin acento) se reconoce igual.
    expect(v.hojas.guardias.find((r) => r.fila === 4)?.errores.some((e) => e.campo === 'sitio')).toBe(false);
    expect(errorDe(v, 'guardias', 5, 'sitio')?.mensaje).toContain('no está en la hoja Sitios');
    expect(errorDe(v, 'guardias', 6, 'sitio')?.mensaje).toContain('lleva un sitio');
    expect(errorDe(v, 'guardias', 7, 'sitio')?.mensaje).toContain('lleva su sitio');
    expect(errorDe(v, 'guardias', 8, 'correo')?.mensaje).toContain('@platinumagency.com.mx');
  });
  it('si el sitio tiene errores, sus guardias (fijos y comodines) también quedan bloqueados hasta corregirlo', () => {
    const datos = { ...completa(), sitios: [sitio(3, { coordenadas: '' })] };
    const v = revisarCarga(datos, ctxVacio()).validacion;
    expect(errorDe(v, 'guardias', 3, 'sitio')?.mensaje).toContain('tiene errores en la hoja Sitios');
    expect(errorDe(v, 'guardias', 4, 'sitio')?.mensaje).toContain('tiene errores en la hoja Sitios');
  });
  it('un guardia repetido en otra fila es aviso: su otro sitio se asigna con turno en la app', () => {
    const datos = { ...completa(), guardias: [guardia(3), guardia(4, { sitio: 'MG Atizapán' })] };
    const v = revisarCarga(datos, ctxVacio()).validacion;
    expect(v.hojas.guardias[0].estado).toBe('crear');
    expect(v.hojas.guardias[1]).toMatchObject({ estado: 'aviso', errores: [] });
    expect(v.hojas.guardias[1].avisos[0]).toContain('fila 3');
  });

  it('lo que ya existe se salta; el correo generado no pisa a otra persona con el mismo nombre de pila y apellido', () => {
    const ctx: ContextoCarga = { ...ctxVacio(), usuarios: [{ id: 7, nombre: 'Juan Pérez Ruiz', email: 'juan.perez@platinumagency.com.mx', rol: ROLES.GUARDIA, activo: true }, { id: 8, nombre: 'Luis Mora', email: 'luis.mora@platinumagency.com.mx', rol: ROLES.SUPERVISOR, activo: true }] };
    const v = revisarCarga({ ...completa(), supervisores: [supervisor(3)] }, ctx).validacion;
    // Luis Mora ya existe; "Juan Pérez López" es otra persona: sale con el siguiente correo libre.
    expect(v.hojas.supervisores[0].estado).toBe('existe');
    expect(v.hojas.guardias[0].correo).toBe('juan.perez2@platinumagency.com.mx');
    // Y subir otra vez a quien ya existe no lo duplica.
    const otra = revisarCarga({ ...vacia(), guardias: [guardia(3, { nombre: 'Juan Pérez Ruiz', sitio: '' })] }, ctx).validacion;
    expect(otra.hojas.guardias[0].estado).toBe('existe');
  });
});

// ---------- La API ----------
let repo: MemoriaCarga;
let audit: MemoryAuditLogger;
let avisos: { ids: number[]; mensaje: string }[];
let app: ReturnType<typeof createApp>;

const token = (id: number, rol: Rol, esSuperAdmin = false) => signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol], esSuperAdmin });
const SUPER = token(1, ROLES.ADMIN, true);
const ADMIN = token(10, ROLES.ADMIN);
const post = (t: string, url: string, body: object) => request(app).post(`/api/carga${url}`).set('Authorization', `Bearer ${t}`).send(body);

beforeEach(() => {
  repo = new MemoriaCarga();
  audit = new MemoryAuditLogger();
  avisos = [];
  app = createApp([createCargaModule({ repo, audit, avisar: async (ids, a) => void avisos.push({ ids, mensaje: a.mensaje }) })]);
});

describe('carga masiva: API (A-126)', () => {
  it('solo la ve el super administrador', async () => {
    const cuerpo = { administradorId: 1, datos: vacia() };
    expect((await post(ADMIN, '/validar', cuerpo)).status).toBe(403);
    expect((await post(token(20, ROLES.SUPERVISOR), '/validar', cuerpo)).status).toBe(403);
    expect((await post(SUPER, '/validar', cuerpo)).status).toBe(200);
    expect((await request(app).post('/api/carga/validar').send(cuerpo)).status).toBe(401);
  });

  it('el administrador dueño debe existir y ser administrador activo', async () => {
    expect((await post(SUPER, '/validar', { administradorId: 99, datos: vacia() })).status).toBe(400);
    expect((await post(SUPER, '/cargar', { administradorId: 99, datos: completa() })).status).toBe(400);
  });

  it('lee el Excel subido y lo revisa sin guardar nada', async () => {
    const r = await request(app)
      .post('/api/carga/leer')
      .set('Authorization', `Bearer ${SUPER}`)
      .field('administradorId', '1')
      .attach('archivo', readFileSync(PLANTILLA), { filename: 'carga.xlsx', contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    expect(r.status).toBe(200);
    expect(r.body.data.datos.sitios).toHaveLength(24);
    expect(r.body.data.validacion.resumen.sitios.error).toBeGreaterThan(0);
    expect(repo.creados).toHaveLength(0);
    const sinArchivo = await request(app).post('/api/carga/leer').set('Authorization', `Bearer ${SUPER}`).field('administradorId', '1');
    expect(sinArchivo.status).toBe(400);
    const malo = await request(app).post('/api/carga/leer').set('Authorization', `Bearer ${SUPER}`).field('administradorId', '1').attach('archivo', Buffer.from('hola'), { filename: 'x.txt', contentType: 'text/plain' });
    expect(malo.status).toBe(400);
  });

  it('carga en orden, deja los clientes sin acceso, los sitios con su puesto sin horario y los guardias ligados', async () => {
    const r = await post(SUPER, '/cargar', { administradorId: 1, datos: completa() });
    expect(r.status).toBe(200);
    expect(r.body.data.creados).toEqual({ clientes: 1, supervisores: 1, sitios: 1, guardias: 2 });
    expect(r.body.data.fallidos).toEqual([]);
    expect(repo.creados.map((c) => c.tipo)).toEqual(['cliente', 'usuario', 'sitio', 'usuario', 'usuario']);

    const [cli, sup, sit, fijo, comodin] = repo.creados;
    expect(cli.datos).toMatchObject({ propietarioId: 1, contacto: { nombre: 'Ana López' } });
    expect(sup.datos).toMatchObject({ rol: 'supervisor', propietarioId: 1, email: 'luis.mora@platinumagency.com.mx' });
    expect(sit.datos).toMatchObject({ clienteId: cli.id, supervisorId: sup.id, lat: 19.5555, nombre: 'MG Atizapán' });
    expect(fijo.datos).toMatchObject({ rol: 'guardia', sitioId: sit.id, esComodin: false, supervisorId: null, propietarioId: 1 });
    expect(comodin.datos).toMatchObject({ rol: 'guardia', sitioId: null, esComodin: true, supervisorId: sup.id });
    expect((fijo.datos as { passwordHash: string }).passwordHash).toBeTruthy();
    expect(audit.eventos.at(-1)).toMatchObject({ accion: 'carga.cargar', datos: { administradorId: 1, fallidos: 0 } });
  });

  it('entrega las credenciales en un Excel, una sola vez', async () => {
    const r = await post(SUPER, '/cargar', { administradorId: 1, datos: completa() });
    const { nombreArchivo, base64 } = r.body.data.credenciales;
    expect(nombreArchivo).toMatch(/^credenciales-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(base64, 'base64') as unknown as Parameters<typeof wb.xlsx.load>[0]);
    const ws = wb.getWorksheet('Credenciales')!;
    expect(ws.getRow(5).getCell(3).value).toBe('luis.mora@platinumagency.com.mx');
    expect(String(ws.getRow(5).getCell(4).value)).toHaveLength(12);
    expect(ws.rowCount).toBe(4 + 3);
    // Sin nada nuevo no hay credenciales.
    const otra = await post(SUPER, '/cargar', { administradorId: 1, datos: completa() });
    expect(otra.body.data.credenciales).toBeNull();
  });

  it('el Excel de credenciales trae una hoja por supervisor con sus guardias, para repartirlo (A-126)', async () => {
    const datos = {
      ...completa(),
      supervisores: [supervisor(3), supervisor(4, { nombre: 'Ana Gil', correo: 'ana.gil@platinumagency.com.mx' })],
      sitios: [sitio(3), sitio(4, { sitio: 'MG Satélite', supervisor: 'Ana Gil' })],
      guardias: [guardia(3), guardia(4, { nombre: 'Pedro Ruiz', tipo: 'Comodín' }), guardia(5, { nombre: 'Rita Gil', sitio: 'MG Satélite' })],
    };
    const r = await post(SUPER, '/cargar', { administradorId: 1, datos });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(r.body.data.credenciales.base64, 'base64') as unknown as Parameters<typeof wb.xlsx.load>[0]);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Credenciales', 'Personal', 'Guardias de Ana Gil', 'Guardias de Luis Mora']);
    const nombres = (hoja: string) => {
      const filas: string[] = [];
      wb.getWorksheet(hoja)!.eachRow((fila, i) => {
        if (i >= 5) filas.push(String(fila.getCell(1).value));
      });
      return filas;
    };
    expect(nombres('Credenciales')).toHaveLength(2 + 3);
    expect(nombres('Personal')).toEqual(['Luis Mora', 'Ana Gil']);
    expect(nombres('Guardias de Ana Gil')).toEqual(['Rita Gil']);
    expect(nombres('Guardias de Luis Mora')).toHaveLength(2);
    expect(nombres('Guardias de Luis Mora')).toContain('Pedro Ruiz');
    // Cada hoja de guardias trae el sitio y el supervisor; el comodín dice "Comodín".
    const ana = wb.getWorksheet('Guardias de Ana Gil')!.getRow(5);
    expect(ana.getCell(5).value).toBe('MG Satélite');
    expect(ana.getCell(6).value).toBe('Ana Gil');
    const luis = wb.getWorksheet('Guardias de Luis Mora')!;
    const comodin = [5, 6].map((i) => luis.getRow(i)).find((f) => f.getCell(1).value === 'Pedro Ruiz')!;
    expect(comodin.getCell(5).value).toBe('Comodín');
  }, 30_000);

  it('subir lo mismo dos veces no duplica nada', async () => {
    await post(SUPER, '/cargar', { administradorId: 1, datos: completa() });
    const antes = repo.creados.length;
    const otra = await post(SUPER, '/cargar', { administradorId: 1, datos: completa() });
    expect(otra.body.data.creados).toEqual({ clientes: 0, supervisores: 0, sitios: 0, guardias: 0 });
    expect(repo.creados).toHaveLength(antes);
    const v = (await post(SUPER, '/validar', { administradorId: 1, datos: completa() })).body.data;
    expect(v.resumen.clientes.existe).toBe(1);
    expect(v.resumen.sitios.existe).toBe(1);
    expect(v.resumen.guardias.existe).toBe(2);
  });

  it('solo carga lo válido: las filas con error se quedan fuera y lo que depende de ellas también', async () => {
    const datos = { ...completa(), sitios: [sitio(3, { coordenadas: '' })] };
    const r = await post(SUPER, '/cargar', { administradorId: 1, datos });
    expect(r.body.data.creados).toEqual({ clientes: 1, supervisores: 1, sitios: 0, guardias: 0 });
    expect(repo.creados.some((c) => c.tipo === 'sitio')).toBe(false);
  });
  it('carga un sitio cuyo responsable es un administrador (A-141)', async () => {
    const datos = {
      ...completa(),
      supervisores: [supervisor(3), supervisor(4, { nombre: 'Luis Zamora', rol: 'Administrador', telefono: '', correo: 'zamora@platinumagency.com.mx' })],
      sitios: [sitio(3, { supervisor: 'Luis Zamora' })],
    };
    const r = await post(SUPER, '/cargar', { administradorId: 1, datos });
    expect(r.body.data.creados).toMatchObject({ sitios: 1, guardias: 2 });
    const zamora = repo.creados.find((c) => c.tipo === 'usuario' && (c.datos as { nombre?: string }).nombre === 'Luis Zamora')!;
    const sit = repo.creados.find((c) => c.tipo === 'sitio')!;
    expect(sit.datos).toMatchObject({ supervisorId: zamora.id });
  });

  it('carga a un comodín con el supervisor de su sitio', async () => {
    const datos = { ...completa(), guardias: [guardia(3, { nombre: 'Lalo Gil', tipo: 'Comodín', sitio: 'MG Atizapán' })] };
    const r = await post(SUPER, '/cargar', { administradorId: 1, datos });
    expect(r.body.data.creados.guardias).toBe(1);
    const sup = repo.creados.find((c) => c.tipo === 'usuario' && (c.datos as { rol: string }).rol === 'supervisor')!;
    const lalo = repo.creados.at(-1)!;
    expect(lalo.datos).toMatchObject({ esComodin: true, sitioId: null, supervisorId: sup.id });
  });

  it('si una fila falla al crearse se informa y el resto sigue', async () => {
    repo.falla = 'MG';
    const r = await post(SUPER, '/cargar', { administradorId: 1, datos: completa() });
    expect(r.body.data.creados.clientes).toBe(0);
    expect(r.body.data.fallidos).toEqual(expect.arrayContaining([{ hoja: 'clientes', fila: 3, mensaje: 'Falló a propósito' }, { hoja: 'sitios', fila: 3, mensaje: 'No se pudo crear el cliente de este sitio' }]));
    expect(r.body.data.creados.supervisores).toBe(1);
  });

  it('avisa una sola vez a cada supervisor de los guardias que le llegaron', async () => {
    await post(SUPER, '/cargar', { administradorId: 1, datos: completa() });
    expect(avisos).toHaveLength(1);
    expect(avisos[0].mensaje).toBe('Se cargaron 1 guardia en tus sitios, pendiente de turno y 1 guardia comodín a tu cargo.');
  });

  it('descarga las filas con error en un Excel, con el motivo', async () => {
    const r = await post(SUPER, '/errores', { administradorId: 1, datos: { ...completa(), sitios: [sitio(3, { coordenadas: '' })] } });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(r.body.data.base64, 'base64') as unknown as Parameters<typeof wb.xlsx.load>[0]);
    const ws = wb.getWorksheet('Sitios')!;
    expect(ws.getRow(2).getCell(1).value).toBe(3);
    expect(String(ws.getRow(2).getCell(ws.columnCount).value)).toContain('obligatorias');
    expect(wb.getWorksheet('Clientes')).toBeUndefined();
  });
});
