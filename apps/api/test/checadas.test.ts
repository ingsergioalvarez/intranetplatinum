import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS_POR_ROL, ROLES, clasificarPunto, permitidasEnZona, type Rol, type ZonaParaChecar } from '@platinum/shared';
import { createApp } from '../src/app';
import { StorageService, signAccessToken } from '../src/core';
import { createChecadasModule } from '../src/modules/checadas';
import { ChecadasRepository, type ChecadaRow, type NuevaChecada } from '../src/modules/checadas/checadas.repository';
import type { RostrosPuerto } from '../src/modules/checadas/checadas.service';
import { avisoSiempreAceptado } from '../src/modules/privacidad/aceptado';

class Memoria extends ChecadasRepository {
  filas: ChecadaRow[] = [];
  zonas: ZonaParaChecar[] = [];
  mias = new Map<number, number[]>();
  async findByIdCliente(id: string) {
    return this.filas.find((f) => f.idCliente === id) ?? null;
  }
  async ultimasAlertasConFoto(usuarioId: number, cuantas: number) {
    return this.filas
      .filter((f) => f.usuarioId === usuarioId && f.fotoClave)
      .slice(-cuantas)
      .reverse()
      .map((f) => f.alertas as string[]);
  }
  async ultimaJornada(usuarioId: number) {
    const propias = this.filas.filter((f) => f.usuarioId === usuarioId);
    const entrada = [...propias].reverse().find((f) => f.tipo === 'entrada');
    if (!entrada) return [];
    return propias.filter((f) => f.id === entrada.id || f.entradaId === entrada.id);
  }
  async crear(d: NuevaChecada) {
    const fila: ChecadaRow = {
      id: this.filas.length + 1,
      idCliente: d.idCliente,
      usuarioId: d.usuarioId,
      entradaId: d.entradaId,
      tipo: d.tipo,
      registradaEn: d.registradaEn ?? new Date(ahora),
      lat: d.lat,
      lng: d.lng,
      precisionM: d.precisionM,
      zonaId: d.zonaId,
      zonaNombre: d.zonaNombre,
      fueraDeZona: d.fueraDeZona,
      motivoFuera: d.motivoFuera,
      nota: d.nota,
      alertas: d.alertas,
      fotoClave: d.fotoClave ?? null,
    };
    this.filas.push(fila);
    return fila;
  }
  async zonasActivas() {
    return this.zonas;
  }
  async misZonas(usuarioId: number) {
    return this.mias.get(usuarioId) ?? [];
  }
}

class MemoryStorage extends StorageService {
  archivos = new Map<string, Buffer>();
  async guardar(contenido: Buffer, mime: string, carpeta: string) {
    const clave = this.nuevaClave(carpeta, mime);
    this.archivos.set(clave, contenido);
    return clave;
  }
  async leer() {
    return null;
  }
  async eliminar(clave: string) {
    this.archivos.delete(clave);
  }
}

/** Reconocimiento facial de mentira: quién tiene rostro, cuál es la distancia y si la cara es de otro. */
class RostrosDeMentira implements RostrosPuerto {
  propio: { id: number; estado: string } | null = { id: 1, estado: 'aprobado' };
  distancia: number | null = 0.1;
  otro: { usuario: { id: number; nombre: string }; distancia: number } | null = null;
  incidencias: unknown[] = [];
  avisosVerificacionBaja = 0;
  avisosPosiblePantalla = 0;
  rechazado = false;
  registros: number[] = [];
  async miRostro() {
    if (this.rechazado) return { estado: 'rechazado' as const, motivoRechazo: 'Foto borrosa' };
    return { estado: (this.propio?.estado ?? 'sin_registro') as 'aprobado' | 'pendiente' | 'sin_registro', motivoRechazo: null };
  }
  async registrar(usuarioId: number) {
    this.registros.push(usuarioId);
    this.propio = { id: 7, estado: 'pendiente' };
    return {} as never;
  }
  async identificar() {
    return { propio: this.propio, distancia: this.distancia, otro: this.otro };
  }
  async incidencia(_u: number, datos: unknown) {
    this.incidencias.push(datos);
  }
  async alertaDeRostro(_u: number, alerta: 'rostro_no_coincide' | 'posible_pantalla', previas: string[][]) {
    let seguidas = 1;
    for (const a of previas) {
      if (!a.includes(alerta)) break;
      seguidas++;
    }
    if (seguidas === 3) {
      if (alerta === 'rostro_no_coincide') this.avisosVerificacionBaja++;
      else this.avisosPosiblePantalla++;
    }
  }
}

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);

const norte: ZonaParaChecar = { id: 1, nombre: 'Zona Norte', esBase: true, forma: 'circulo', lat: 19.4326, lng: -99.1332, radioM: 2000, puntos: null, orden: 0 };
const sur: ZonaParaChecar = { id: 2, nombre: 'Zona Sur', esBase: false, forma: 'circulo', lat: 19.3, lng: -99.1, radioM: 2000, puntos: null, orden: 1 };
const ENZONA_NORTE = { lat: 19.4326, lng: -99.1332 };
const ENZONA_SUR = { lat: 19.3, lng: -99.1 };
const LEJOS = { lat: 25.0, lng: -100.0 };

let repo: Memoria;
let rostros: RostrosDeMentira;
let storage: MemoryStorage;
let ahora: Date;
let app: ReturnType<typeof createApp>;
let avisosOficina: { usuarioId: number; tipo: string; motivo: string }[];
let n = 0;

const token = (id: number, rol: Rol) => signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol] });
const SUP = token(5, ROLES.SUPERVISOR);
const ADMIN = token(10, ROLES.ADMIN);
const GUARDIA = token(20, ROLES.GUARDIA);

const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

function checar(t: string, body: Record<string, unknown>, { foto = true }: { foto?: boolean } = {}) {
  const req = request(app).post('/api/checadas').set('Authorization', `Bearer ${t}`);
  const campos = { idCliente: uuid(), ...body };
  if (!['entrada', 'salida'].includes(String(body.tipo))) return req.send(campos);
  for (const [k, v] of Object.entries(campos)) if (v !== undefined) req.field(k, String(v));
  return foto ? req.attach('foto', JPEG, { filename: 'foto.jpg', contentType: 'image/jpeg' }) : req;
}
const estado = (t: string) => request(app).get('/api/checadas/estado').set('Authorization', `Bearer ${t}`);

beforeEach(() => {
  repo = new Memoria();
  repo.zonas = [norte, sur];
  rostros = new RostrosDeMentira();
  storage = new MemoryStorage();
  ahora = new Date('2026-11-24T15:00:00Z');
  avisosOficina = [];
  app = createApp([createChecadasModule({ repo, rostros, avisos: { checadaOficina: async (usuarioId, tipo, motivo) => void avisosOficina.push({ usuarioId, tipo, motivo }) }, storage, ahora: () => ahora, avisoAceptado: avisoSiempreAceptado })]);
});

describe('checadas en zonas: dónde estaba (A-119a)', () => {
  it('dentro de una zona checa normal y queda en qué zona estaba', async () => {
    const r = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE, precisionM: 20 });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ tipo: 'entrada', zona: { id: 1, nombre: 'Zona Norte' }, fueraDeZona: false, motivoFuera: null });
    expect(r.body.data.alertas).toEqual([]);
  });

  it('en otra zona que no es la suya no pide motivo: solo queda anotado', async () => {
    repo.mias.set(5, [1]);
    const r = await checar(SUP, { tipo: 'entrada', ...ENZONA_SUR, precisionM: 20 });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ zona: { id: 2, nombre: 'Zona Sur' }, fueraDeZona: false });
    expect(r.body.data.alertas).toEqual(['otra_zona']);
  });

  it('en su zona no hay ninguna alerta aunque haya otra cerca', async () => {
    repo.mias.set(5, [2]);
    const r = await checar(SUP, { tipo: 'entrada', ...ENZONA_SUR });
    expect(r.body.data.alertas).toEqual([]);
  });

  it('sin zona asignada (o un administrador) tampoco es "otra zona": solo se anota dónde estaba', async () => {
    const r = await checar(ADMIN, { tipo: 'entrada', ...ENZONA_NORTE });
    expect(r.status).toBe(201);
    expect(r.body.data.zona).toMatchObject({ nombre: 'Zona Norte' });
    expect(r.body.data.alertas).toEqual([]);
  });

  it('fuera de todas las zonas, con señal, pide motivo pero no bloquea cuando lo da', async () => {
    const sin = await checar(SUP, { tipo: 'entrada', ...LEJOS, precisionM: 20 });
    expect(sin.status).toBe(422);
    expect(sin.body.error.code).toBe('MOTIVO_FUERA_DE_ZONA');
    expect(repo.filas).toHaveLength(0);

    const con = await checar(SUP, { tipo: 'entrada', ...LEJOS, precisionM: 20, motivoFuera: 'visita_cliente' });
    expect(con.status).toBe(201);
    expect(con.body.data).toMatchObject({ zona: null, fueraDeZona: true, motivoFuera: 'Visita a un cliente' });
    expect(con.body.data.alertas).toContain('fuera_de_zona');
  });

  it('el motivo "otro" exige escribirlo y queda con su texto', async () => {
    const sin = await checar(SUP, { tipo: 'entrada', ...LEJOS, motivoFuera: 'otro' });
    expect(sin.status).toBe(400);
    const con = await checar(SUP, { tipo: 'entrada', ...LEJOS, motivoFuera: 'otro', motivoTexto: 'Capacitación en otra ciudad' });
    expect(con.body.data.motivoFuera).toBe('Capacitación en otra ciudad');
  });

  it('sin GPS nunca se bloquea: checa sin motivo, con la alerta y su nota opcional', async () => {
    const r = await checar(SUP, { tipo: 'entrada', nota: 'Sin señal de GPS en el túnel' });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ zona: null, fueraDeZona: false, lat: null, lng: null, nota: 'Sin señal de GPS en el túnel' });
    expect(r.body.data.alertas).toContain('sin_ubicacion');
  });

  it('sin internet y fuera de las zonas checa sin motivo, con las alertas, y con la hora de cuando checó', async () => {
    const antes = new Date(ahora.getTime() - 3 * 3_600_000).toISOString();
    const r = await checar(SUP, { tipo: 'entrada', ...LEJOS, capturadaEn: antes });
    expect(r.status).toBe(201);
    expect(r.body.data.alertas).toEqual(expect.arrayContaining(['fuera_de_zona', 'enviada_sin_conexion']));
    expect(r.body.data.registradaEn).toBe(antes);
  });

  it('sin zonas registradas no hay de qué estar fuera: no pide motivo', async () => {
    repo.zonas = [];
    const r = await checar(SUP, { tipo: 'entrada', ...LEJOS });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ zona: null, fueraDeZona: false });
  });

  it('una ubicación poco precisa se avisa pero no bloquea', async () => {
    const r = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE, precisionM: 900 });
    expect(r.status).toBe(201);
    expect(r.body.data.alertas).toContain('gps_impreciso');
  });

  it('con las dos coordenadas o con ninguna', async () => {
    expect((await checar(SUP, { tipo: 'entrada', lat: 19.4 })).status).toBe(400);
  });
});

describe('checadas en zonas: la jornada y el rostro (A-119a)', () => {
  it('entrada, comida y salida en orden; la comida es opcional', async () => {
    expect((await estado(SUP)).body.data.permitidas).toEqual(['entrada']);
    await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect((await estado(SUP)).body.data.permitidas).toEqual(['inicio_comida', 'salida']);
    expect((await checar(SUP, { tipo: 'fin_comida', ...ENZONA_NORTE })).status).toBe(409);
    expect((await checar(SUP, { tipo: 'inicio_comida', ...ENZONA_NORTE })).status).toBe(201);
    expect((await estado(SUP)).body.data.permitidas).toEqual(['fin_comida']);
    expect((await checar(SUP, { tipo: 'fin_comida', ...ENZONA_NORTE })).status).toBe(201);
    expect((await checar(SUP, { tipo: 'salida', ...ENZONA_NORTE })).status).toBe(201);
    const e = (await estado(SUP)).body.data;
    expect(e.permitidas).toEqual(['entrada']);
    expect(e.jornada).toMatchObject({ entrada: { tipo: 'entrada' }, inicioComida: { tipo: 'inicio_comida' }, finComida: { tipo: 'fin_comida' }, salida: { tipo: 'salida' } });
  });

  it('sin comida se puede checar la salida directo', async () => {
    await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect((await checar(SUP, { tipo: 'salida', ...ENZONA_NORTE })).status).toBe(201);
  });

  it('una entrada abierta de hace más de 30 horas deja volver a checar entrada', async () => {
    await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    ahora = new Date(ahora.getTime() + 31 * 3_600_000);
    expect((await estado(SUP)).body.data.permitidas).toEqual(['entrada']);
  });

  it('la entrada y la salida piden foto; la comida no', async () => {
    const sinFoto = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE }, { foto: false });
    expect(sinFoto.status).toBe(400);
    await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect(storage.archivos.size).toBe(1);
    await checar(SUP, { tipo: 'inicio_comida', ...ENZONA_NORTE });
    expect(storage.archivos.size).toBe(1);
  });

  it('el mismo identificador no duplica la checada', async () => {
    const id = uuid();
    const a = await checar(SUP, { idCliente: id, tipo: 'entrada', ...ENZONA_NORTE });
    const b = await checar(SUP, { idCliente: id, tipo: 'entrada', ...ENZONA_NORTE });
    expect(b.status).toBe(201);
    expect(b.body.data.id).toBe(a.body.data.id);
    expect(repo.filas).toHaveLength(1);
    expect(storage.archivos.size).toBe(1);
  });

  it('sin rostro registrado no se puede checar nada (ni la comida) hasta registrarlo; con rostro pendiente sí', async () => {
    rostros.propio = null;
    const a = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect(a.status).toBe(409);
    expect(a.body.error.code).toBe('ROSTRO_REQUERIDO');
    const c = await checar(SUP, { tipo: 'inicio_comida', ...ENZONA_NORTE });
    expect(c.body.error.code).toBe('ROSTRO_REQUERIDO');
    expect(repo.filas).toHaveLength(0);
    rostros.propio = { id: 1, estado: 'pendiente' };
    const b = await checar(ADMIN, { tipo: 'entrada', ...ENZONA_NORTE });
    expect(b.status).toBe(201);
    expect(b.body.data.alertas).toContain('rostro_pendiente');
  });

  it('un rostro rechazado también obliga a registrarlo de nuevo', async () => {
    rostros.rechazado = true;
    const r = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect(r.body.error.code).toBe('ROSTRO_REQUERIDO');
  });

  it('registra su propio rostro (supervisor y administrador) y luego ya puede checar', async () => {
    rostros.propio = null;
    const antes = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect(antes.status).toBe(409);
    for (const t of [SUP, ADMIN]) {
      const r = await request(app)
        .post('/api/checadas/mi-rostro')
        .set('Authorization', `Bearer ${t}`)
        .field('descriptores', JSON.stringify([0, 1, 2].map(() => Array(128).fill(0.1))))
        .attach('fotos', JPEG, { filename: '1.jpg', contentType: 'image/jpeg' });
      expect(r.status).toBe(201);
    }
    expect(rostros.registros).toHaveLength(2);
    const despues = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect(despues.status).toBe(201);
  });

  it('una checada guardada sin conexión no se rechaza al llegar aunque el rostro ya no esté', async () => {
    rostros.propio = null;
    const antes = new Date(ahora.getTime() - 3_600_000).toISOString();
    const r = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE, capturadaEn: antes });
    expect(r.status).toBe(201);
    expect(r.body.data.alertas).toContain('sin_rostro_registrado');
  });

  it('un parecido bajo con su propio rostro ya no bloquea: checa con la alerta de verificación baja y su foto (A-188)', async () => {
    rostros.distancia = 0.9;
    const r = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect(r.status).toBe(201);
    expect(r.body.data.alertas).toContain('rostro_no_coincide');
    expect(repo.filas).toHaveLength(1);
    expect(storage.archivos.size).toBe(1);
    expect(rostros.incidencias).toHaveLength(0);
  });

  it('si el detector de pantalla duda, checa con la alerta «Posible pantalla» y no se bloquea (A-193)', async () => {
    const r = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE, posiblePantalla: true, vidaPantalla: 0.14 });
    expect(r.status).toBe(201);
    expect(r.body.data.alertas).toContain('posible_pantalla');
    expect(repo.filas).toHaveLength(1);
  });

  it('si la cara es de otra persona se bloquea y se reporta; sin conexión checa con alerta', async () => {
    rostros.otro = { usuario: { id: 99, nombre: 'Otra Persona' }, distancia: 0.1 };
    const r = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('ROSTRO_DE_OTRO');
    expect(rostros.incidencias).toHaveLength(1);
    const sinRed = await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE, capturadaEn: new Date(ahora.getTime() - 60_000).toISOString() });
    expect(sinRed.status).toBe(201);
    expect(sinRed.body.data.alertas).toContain('rostro_no_coincide');
  });

  it('el estado trae las zonas activas y solo las zonas propias que siguen activas', async () => {
    repo.mias.set(5, [1, 77]);
    const e = (await estado(SUP)).body.data;
    expect(e.zonas.map((z: { nombre: string }) => z.nombre)).toEqual(['Zona Norte', 'Zona Sur']);
    expect(e.misZonas).toEqual([1]);
    expect(e.rostro.estado).toBe('aprobado');
  });
});

describe('checadas en zonas: permisos (A-119a)', () => {
  it('supervisor y administrador checan; guardia, C2 y cliente no', async () => {
    expect((await estado(SUP)).status).toBe(200);
    expect((await estado(ADMIN)).status).toBe(200);
    for (const rol of [ROLES.GUARDIA, ROLES.C2, ROLES.CLIENTE] as Rol[]) {
      expect((await estado(token(20, rol))).status, rol).toBe(403);
      expect((await checar(token(20, rol), { tipo: 'inicio_comida', ...ENZONA_NORTE })).status, rol).toBe(403);
    }
    expect((await request(app).get('/api/checadas/estado')).status).toBe(401);
  });

  it('Recursos Humanos también checa en zonas (A-143)', async () => {
    const RH = token(30, ROLES.RH);
    expect((await estado(RH)).status).toBe(200);
    expect((await checar(RH, { tipo: 'entrada', ...ENZONA_NORTE })).status).toBe(201);
    expect((await estado(RH)).body.data.permitidas).toEqual(['inicio_comida', 'salida']);
  });

  it('cada quien tiene sus propias checadas', async () => {
    await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    expect((await estado(ADMIN)).body.data.permitidas).toEqual(['entrada']);
    expect((await estado(SUP)).body.data.permitidas).toEqual(['inicio_comida', 'salida']);
  });
});

describe('checadas en zonas: reglas de zona (A-119a)', () => {
  const dibujada: ZonaParaChecar = {
    id: 3,
    nombre: 'Zona Dibujada',
    esBase: false,
    forma: 'poligono',
    lat: 19.5,
    lng: -98.5,
    radioM: null,
    orden: 2,
    puntos: [
      { lat: 19.0, lng: -99.0 },
      { lat: 19.0, lng: -98.0 },
      { lat: 20.0, lng: -98.0 },
      { lat: 20.0, lng: -99.0 },
    ],
  };

  it('clasificarPunto prefiere la zona propia y, si hay varias, la más chica', () => {
    const grande: ZonaParaChecar = { ...norte, id: 10, radioM: 50_000 };
    const chica: ZonaParaChecar = { ...norte, id: 11, radioM: 500 };
    expect(clasificarPunto([grande, chica], [], ENZONA_NORTE).zona?.id).toBe(11);
    expect(clasificarPunto([grande, chica], [10], ENZONA_NORTE)).toMatchObject({ zona: { id: 10 }, otra: false });
    expect(clasificarPunto([grande, chica], [99], ENZONA_NORTE)).toMatchObject({ zona: { id: 11 }, otra: true });
    expect(clasificarPunto([norte], [], LEJOS)).toEqual({ zona: null, otra: false });
  });

  it('también clasifica en zonas dibujadas', async () => {
    repo.zonas = [norte, dibujada];
    const r = await checar(SUP, { tipo: 'entrada', lat: 19.5, lng: -98.5 });
    expect(r.body.data.zona).toMatchObject({ id: 3, nombre: 'Zona Dibujada' });
  });

  it('la zona queda con el nombre que tenía al checar aunque después cambie', async () => {
    await checar(SUP, { tipo: 'entrada', ...ENZONA_NORTE });
    repo.zonas = [{ ...norte, nombre: 'Renombrada' }, sur];
    expect(repo.filas[0].zonaNombre).toBe('Zona Norte');
  });

  it('permitidasEnZona sin marcas deja solo la entrada', () => {
    expect(permitidasEnZona(null)).toEqual(['entrada']);
    expect(permitidasEnZona('salida')).toEqual(['entrada']);
  });
});

describe('guardias que checan en las oficinas (A-119b)', () => {
  // La oficina es la zona base: un círculo chico, dentro del territorio de Zona Norte.
  const oficina: ZonaParaChecar = { id: 9, nombre: 'Oficinas Platinum', esBase: true, forma: 'circulo', lat: 19.4326, lng: -99.1332, radioM: 150, puntos: null, orden: 2 };
  const territorio: ZonaParaChecar = { ...norte, esBase: false };
  const EN_OFICINA = { lat: 19.4327, lng: -99.1333 };
  const A_1KM = { lat: 19.4326 + 0.009, lng: -99.1332 };

  beforeEach(() => {
    repo.zonas = [territorio, oficina];
  });

  const oficinaPost = (t: string, body: Record<string, unknown>, { foto = true }: { foto?: boolean } = {}) => {
    const req = request(app).post('/api/checadas/oficina').set('Authorization', `Bearer ${t}`);
    for (const [k, v] of Object.entries({ idCliente: uuid(), ...body })) if (v !== undefined) req.field(k, String(v));
    return foto ? req.attach('foto', JPEG, { filename: 'foto.jpg', contentType: 'image/jpeg' }) : req;
  };
  const estadoOficina = (t: string) => request(app).get('/api/checadas/oficina/estado').set('Authorization', `Bearer ${t}`);

  it('dentro del círculo de la base y con motivo checa: queda aparte, con su motivo y avisa', async () => {
    const r = await oficinaPost(GUARDIA, { tipo: 'entrada', ...EN_OFICINA, precisionM: 20, motivoFuera: 'capacitacion' });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ tipo: 'entrada', zona: { id: 9, nombre: 'Oficinas Platinum' }, motivoFuera: 'Capacitación', fueraDeZona: false });
    expect(r.body.data.alertas).toContain('checada_oficina');
    expect(avisosOficina).toEqual([{ usuarioId: 20, tipo: 'entrada', motivo: 'Capacitación' }]);
    expect(storage.archivos.size).toBe(1);
  });

  it('fuera del círculo se bloquea y dice a cuántos metros está; aunque esté en Zona Norte', async () => {
    const lejos = await oficinaPost(GUARDIA, { tipo: 'entrada', ...A_1KM, motivoFuera: 'tramite' });
    expect(lejos.status).toBe(403);
    expect(lejos.body.error.code).toBe('FUERA_DE_OFICINA');
    expect(lejos.body.error.message).toMatch(/Estás a \d+ m de las oficinas/);
    expect(repo.filas).toHaveLength(0);
    expect(avisosOficina).toHaveLength(0);
    expect(storage.archivos.size).toBe(0);
  });

  it('el motivo y la ubicación son obligatorios, y "Otro" pide el texto', async () => {
    expect((await oficinaPost(GUARDIA, { tipo: 'entrada', ...EN_OFICINA })).status).toBe(400);
    expect((await oficinaPost(GUARDIA, { tipo: 'entrada', motivoFuera: 'tramite' })).status).toBe(400);
    expect((await oficinaPost(GUARDIA, { tipo: 'entrada', ...EN_OFICINA, motivoFuera: 'otro' })).status).toBe(400);
    const otro = await oficinaPost(GUARDIA, { tipo: 'entrada', ...EN_OFICINA, motivoFuera: 'otro', motivoTexto: 'Firmar un contrato' });
    expect(otro.body.data.motivoFuera).toBe('Firmar un contrato');
  });

  it('solo entrada y salida, en orden, sin comida', async () => {
    expect((await estadoOficina(GUARDIA)).body.data).toMatchObject({ permitidas: ['entrada'], zonas: [{ id: 9, esBase: true }] });
    expect((await oficinaPost(GUARDIA, { tipo: 'salida', ...EN_OFICINA, motivoFuera: 'tramite' })).body.error.code).toBe('MARCA_FUERA_DE_ORDEN');
    expect((await oficinaPost(GUARDIA, { tipo: 'inicio_comida', ...EN_OFICINA, motivoFuera: 'tramite' })).status).toBe(400);
    await oficinaPost(GUARDIA, { tipo: 'entrada', ...EN_OFICINA, motivoFuera: 'tramite' });
    expect((await estadoOficina(GUARDIA)).body.data.permitidas).toEqual(['salida']);
    const salida = await oficinaPost(GUARDIA, { tipo: 'salida', ...EN_OFICINA, motivoFuera: 'tramite' });
    expect(salida.status).toBe(201);
    expect((await estadoOficina(GUARDIA)).body.data.permitidas).toEqual(['entrada']);
  });

  it('sin zona base no hay oficinas; sin rostro registrado no se checa; la cara de otro se rechaza', async () => {
    repo.zonas = [territorio];
    expect((await oficinaPost(GUARDIA, { tipo: 'entrada', ...EN_OFICINA, motivoFuera: 'tramite' })).body.error.code).toBe('SIN_OFICINA');
    repo.zonas = [oficina];
    rostros.propio = null;
    expect((await oficinaPost(GUARDIA, { tipo: 'entrada', ...EN_OFICINA, motivoFuera: 'tramite' })).body.error.code).toBe('ROSTRO_REQUERIDO');
    rostros.propio = { id: 1, estado: 'aprobado' };
    rostros.otro = { usuario: { id: 99, nombre: 'Otra Persona' }, distancia: 0.1 };
    expect((await oficinaPost(GUARDIA, { tipo: 'entrada', ...EN_OFICINA, motivoFuera: 'tramite' })).body.error.code).toBe('ROSTRO_DE_OTRO');
    expect(repo.filas).toHaveLength(0);
  });

  it('reenviar la misma checada no la duplica ni vuelve a avisar', async () => {
    const id = uuid();
    const a = await oficinaPost(GUARDIA, { idCliente: id, tipo: 'entrada', ...EN_OFICINA, motivoFuera: 'tramite' });
    const b = await oficinaPost(GUARDIA, { idCliente: id, tipo: 'entrada', ...EN_OFICINA, motivoFuera: 'tramite' });
    expect(b.body.data.id).toBe(a.body.data.id);
    expect(repo.filas).toHaveLength(1);
    expect(avisosOficina).toHaveLength(1);
  });

  it('es solo de guardias: el supervisor no entra aquí y el guardia no usa el Checador de zonas', async () => {
    expect((await oficinaPost(SUP, { tipo: 'entrada', ...EN_OFICINA, motivoFuera: 'tramite' })).status).toBe(403);
    expect((await estadoOficina(SUP)).status).toBe(403);
    expect((await estado(GUARDIA)).status).toBe(403);
    expect((await checar(GUARDIA, { tipo: 'entrada', ...EN_OFICINA })).status).toBe(403);
  });
});
