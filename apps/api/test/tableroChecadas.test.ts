import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS_POR_ROL, ROLES, type ConfigChecadas, type DiaSinTrabajo, type FilaAsistencia, type Rol } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createChecadasModule } from '../src/modules/checadas';
import { ChecadasRepository, type ChecadaRow } from '../src/modules/checadas/checadas.repository';
import { TableroRepository, type ChecadaDeDia, type PersonaChecada } from '../src/modules/checadas/tablero.repository';
import { diaSemanaISO, evaluarDia, minutosDelDia } from '../src/modules/checadas/tablero.calculo';
import { CONFIG_CHECADAS_BASE } from '@platinum/shared';
import { MemoryAuditLogger } from './helpers/memoryAudit';

class ChecadasVacio extends ChecadasRepository {
  async ultimasAlertasConFoto() {
    return [];
  }
  async findByIdCliente() {
    return null;
  }
  async ultimaJornada() {
    return [];
  }
  async crear(): Promise<ChecadaRow> {
    throw new Error('no se usa');
  }
  async zonasActivas() {
    return [];
  }
  async misZonas() {
    return [];
  }
}

class TableroMemoria extends TableroRepository {
  cfg: ConfigChecadas | null = null;
  dias: DiaSinTrabajo[] = [];
  gente: PersonaChecada[] = [];
  filas: ChecadaDeDia[] = [];
  async config() {
    return this.cfg;
  }
  async guardarConfig(c: ConfigChecadas) {
    this.cfg = c;
  }
  async diasSinTrabajo() {
    return this.dias;
  }
  async diaSinTrabajoDe(fecha: string) {
    return this.dias.find((d) => d.fecha === fecha) ?? null;
  }
  async agregarDia(fecha: string, nombre: string) {
    const d = { id: this.dias.length + 1, fecha, nombre };
    this.dias.push(d);
    return d;
  }
  async quitarDia(id: number) {
    const antes = this.dias.length;
    this.dias = this.dias.filter((d) => d.id !== id);
    return this.dias.length < antes;
  }
  private visible(p: { id: number; propietarioId: number | null }, cartera: number | undefined) {
    return cartera === undefined || p.propietarioId === cartera || p.id === cartera;
  }
  async personas(cartera: number | undefined, q?: string) {
    return this.gente.filter((p) => p.rol !== ROLES.GUARDIA && this.visible(p, cartera) && (!q || p.nombre.toLowerCase().includes(q.toLowerCase())));
  }
  async persona(id: number) {
    return this.gente.find((p) => p.id === id) ?? null;
  }
  async fijarNoChecaZona(id: number, valor: boolean) {
    const p = this.gente.find((x) => x.id === id);
    if (p) p.noChecaZona = valor;
  }
  async checadasDelDia(inicio: Date, fin: Date, cartera: number | undefined) {
    const dueno = (id: number) => this.gente.find((p) => p.id === id);
    const entradas = this.filas.filter((f) => f.tipo === 'entrada' && f.registradaEn >= inicio && f.registradaEn < fin && dueno(f.usuarioId) && this.visible(dueno(f.usuarioId)!, cartera));
    const ids = new Set(entradas.map((e) => e.id));
    return this.filas.filter((f) => ids.has(f.id) || (f.entradaId !== null && ids.has(f.entradaId)));
  }
}

const token = (id: number, rol: Rol, esSuperAdmin = false) =>
  signAccessToken({ id, email: `u${id}@x.mx`, rol, permisos: PERMISOS_POR_ROL[rol], esSuperAdmin, propietarioId: null });
const JEFA = token(1, ROLES.ADMIN, true);
const ADMIN = token(10, ROLES.ADMIN);
const OTRO_ADMIN = token(11, ROLES.ADMIN);
const SUP = token(5, ROLES.SUPERVISOR);
const GUARDIA = token(20, ROLES.GUARDIA);

// 2026-11-24 es martes; la hora local es UTC-6 (America/Mexico_City).
const dia = '2026-11-24';
let repo: TableroMemoria;
let ahora: Date;
let app: ReturnType<typeof createApp>;
let id = 0;

const hora = (hhmm: string, fecha = dia) => new Date(`${fecha}T${hhmm}:00-06:00`);

function checada(usuarioId: number, usuarioNombre: string, usuarioRol: string, tipo: ChecadaRow['tipo'], hhmm: string, extra: Partial<ChecadaDeDia> = {}): ChecadaDeDia {
  return {
    id: ++id,
    idCliente: `c-${id}`,
    usuarioId,
    entradaId: null,
    tipo,
    registradaEn: hora(hhmm),
    lat: null,
    lng: null,
    precisionM: null,
    zonaId: 1,
    zonaNombre: 'Zona Norte',
    fueraDeZona: false,
    motivoFuera: null,
    nota: null,
    alertas: [],
    fotoClave: null,
    usuarioNombre,
    usuarioRol,
    ...extra,
  };
}

const get = (t: string, url: string) => request(app).get(`/api/checadas${url}`).set('Authorization', `Bearer ${t}`);

beforeEach(() => {
  id = 0;
  repo = new TableroMemoria();
  repo.gente = [
    { id: 10, nombre: 'Admin Uno', rol: ROLES.ADMIN, propietarioId: 1, noChecaZona: false },
    { id: 11, nombre: 'Admin Dos', rol: ROLES.ADMIN, propietarioId: 1, noChecaZona: false },
    { id: 5, nombre: 'Ana Pérez', rol: ROLES.SUPERVISOR, propietarioId: 10, noChecaZona: false },
    { id: 6, nombre: 'Luis Mora', rol: ROLES.SUPERVISOR, propietarioId: 10, noChecaZona: false },
    { id: 7, nombre: 'Marta Gil', rol: ROLES.SUPERVISOR, propietarioId: 10, noChecaZona: false },
    { id: 8, nombre: 'Pedro Ajeno', rol: ROLES.SUPERVISOR, propietarioId: 11, noChecaZona: false },
    { id: 20, nombre: 'Juan López', rol: ROLES.GUARDIA, propietarioId: 10, noChecaZona: false },
  ];
  ahora = hora('20:00'); // ya pasó la hora de salida
  app = createApp([createChecadasModule({ repo: new ChecadasVacio(), tablero: repo, audit: new MemoryAuditLogger(), avisos: { checadaOficina: async () => undefined }, rostros: {} as never, ahora: () => ahora })]);
});

describe('cálculo del día (A-119c)', () => {
  const jornada = (r: ChecadaRow | null) => ({ entrada: r, inicioComida: null, finComida: null, salida: null });
  const base = { config: CONFIG_CHECADAS_BASE, fecha: dia, hoy: dia, ahora: hora('12:00'), esDiaLaboral: true, excluida: false };

  it('día de la semana y hora local', () => {
    expect(diaSemanaISO('2026-11-24')).toBe(2);
    expect(diaSemanaISO('2026-11-29')).toBe(7);
    expect(minutosDelDia(hora('09:22'))).toBe(9 * 60 + 22);
  });

  it('dentro de la tolerancia es a tiempo; pasada, tarde con los minutos desde la hora de entrada', () => {
    const a = evaluarDia({ ...base, jornada: jornada(checada(5, 'A', 'supervisor', 'entrada', '09:10')) });
    expect(a).toMatchObject({ estado: 'a_tiempo', minutosTarde: null, enCurso: true });
    const t = evaluarDia({ ...base, jornada: jornada(checada(5, 'A', 'supervisor', 'entrada', '09:22')) });
    expect(t).toMatchObject({ estado: 'tarde', minutosTarde: 22 });
  });

  it('sin entrada: pendiente antes de la hora de salida, falta después o si el día ya pasó', () => {
    const vacio = jornada(null);
    expect(evaluarDia({ ...base, jornada: vacio }).estado).toBe('pendiente');
    expect(evaluarDia({ ...base, ahora: hora('18:00'), jornada: vacio }).estado).toBe('falta');
    expect(evaluarDia({ ...base, hoy: '2026-11-25', jornada: vacio }).estado).toBe('falta');
    expect(evaluarDia({ ...base, fecha: '2026-11-26', jornada: vacio }).estado).toBe('pendiente');
  });

  it('no checa y día sin trabajo no son falta', () => {
    expect(evaluarDia({ ...base, ahora: hora('20:00'), excluida: true, jornada: jornada(null) }).estado).toBe('excluida');
    expect(evaluarDia({ ...base, ahora: hora('20:00'), esDiaLaboral: false, jornada: jornada(null) }).estado).toBe('dia_sin_trabajo');
  });

  it('horas trabajadas descuentan la comida y marca la comida larga', () => {
    const entrada = checada(5, 'A', 'supervisor', 'entrada', '09:00');
    const r = evaluarDia({
      ...base,
      hoy: '2026-11-25',
      jornada: {
        entrada,
        inicioComida: checada(5, 'A', 'supervisor', 'inicio_comida', '13:00'),
        finComida: checada(5, 'A', 'supervisor', 'fin_comida', '14:20'),
        salida: checada(5, 'A', 'supervisor', 'salida', '18:00'),
      },
    });
    expect(r).toMatchObject({ minutosComida: 80, comidaLarga: true, minutosTrabajados: 9 * 60 - 80, enCurso: false, sinSalida: false });
  });

  it('entrada sin salida en un día que ya pasó queda "sin salida"', () => {
    const r = evaluarDia({ ...base, hoy: '2026-11-25', jornada: jornada(checada(5, 'A', 'supervisor', 'entrada', '09:00')) });
    expect(r).toMatchObject({ sinSalida: true, enCurso: false, minutosTrabajados: null });
  });
});

describe('turno de quien checa en zonas (A-144)', () => {
  const NOCHE = { horaEntrada: '21:00', minutosJornada: 12 * 60 };
  const lunes = '2026-11-23';
  const jornada = (r: ChecadaRow | null) => ({ entrada: r, inicioComida: null, finComida: null, salida: null });
  const base = { config: CONFIG_CHECADAS_BASE, fecha: lunes, hoy: dia, esDiaLaboral: true, excluida: false, horario: NOCHE };
  const entrada = (hhmm: string) => ({ ...checada(9, 'Edgar', 'supervisor', 'entrada', '09:00'), registradaEn: hora(hhmm, lunes) });

  it('una jornada de noche sigue en curso después de la medianoche y se evalúa con la hora de su turno', () => {
    // Entró el lunes a las 9:05 pm; ya es martes de madrugada: no es "sin salida" ni "falta".
    const r = evaluarDia({ ...base, ahora: hora('02:00'), jornada: jornada(entrada('21:05')) });
    expect(r).toMatchObject({ estado: 'a_tiempo', enCurso: true, sinSalida: false });
    // Llegó 25 minutos tarde a las 21:00.
    expect(evaluarDia({ ...base, ahora: hora('02:00'), jornada: jornada(entrada('21:25')) })).toMatchObject({ estado: 'tarde', minutosTarde: 25 });
  });

  it('sin salida tras muchas horas: deja de estar en curso', () => {
    const r = evaluarDia({ ...base, hoy: '2026-11-25', ahora: hora('10:00', '2026-11-25'), jornada: jornada(entrada('21:05')) });
    expect(r).toMatchObject({ enCurso: false, sinSalida: true });
  });

  it('sin entrada: pendiente mientras dure su jornada (aunque ya sea otro día) y falta cuando termina', () => {
    expect(evaluarDia({ ...base, ahora: hora('02:00'), jornada: jornada(null) }).estado).toBe('pendiente');
    expect(evaluarDia({ ...base, ahora: hora('08:59'), jornada: jornada(null) }).estado).toBe('pendiente');
    expect(evaluarDia({ ...base, ahora: hora('09:00'), jornada: jornada(null) }).estado).toBe('falta');
  });

  it('el tablero evalúa a quien lleva turno con su horario y le muestra su turno', async () => {
    repo.gente.push({
      id: 9,
      nombre: 'Edgar Noche',
      rol: ROLES.SUPERVISOR,
      propietarioId: 10,
      noChecaZona: false,
      turno: { id: 1, nombre: 'Nocturno', horaEntrada: '21:00', horas: 12, dias: { tipo: 'diario' } },
      turnoDesde: '2026-01-01',
    });
    // Son las 8 pm: con el horario base (sale a las 6 pm) sería falta; con su turno (entra a las 9 pm) todavía no le toca.
    const fila = (await get(JEFA, `/tablero?fecha=${dia}`)).body.data.personas.find((p: { persona: { id: number } }) => p.persona.id === 9);
    expect(fila.estado).toBe('pendiente');
    expect(fila.turno).toEqual({ id: 1, nombre: 'Nocturno', horaEntrada: '21:00', horaSalida: '09:00' });
    const otra = (await get(JEFA, `/tablero?fecha=${dia}`)).body.data.personas.find((p: { persona: { id: number } }) => p.persona.id === 5);
    expect(otra.turno).toBeNull();
    expect(otra.estado).toBe('falta');
  });

  it('sus días de trabajo salen del turno: en un día de descanso no hay falta', async () => {
    repo.gente.push({
      id: 9,
      nombre: 'Edgar Noche',
      rol: ROLES.SUPERVISOR,
      propietarioId: 10,
      noChecaZona: false,
      turno: { id: 1, nombre: 'Nocturno L-V', horaEntrada: '21:00', horas: 12, dias: { tipo: 'semanal', semana: [1, 2, 3, 4, 5] } },
      turnoDesde: '2026-01-01',
    });
    const domingo = '2026-11-29';
    ahora = hora('23:00', '2026-11-30');
    const fila = (await get(JEFA, `/tablero?fecha=${domingo}`)).body.data.personas.find((p: { persona: { id: number } }) => p.persona.id === 9);
    expect(fila.estado).toBe('dia_sin_trabajo');
  });

  it('antes de la fecha en que recibió el turno cuenta el horario base', async () => {
    repo.gente.push({
      id: 9,
      nombre: 'Edgar Noche',
      rol: ROLES.SUPERVISOR,
      propietarioId: 10,
      noChecaZona: false,
      turno: { id: 1, nombre: 'Nocturno', horaEntrada: '21:00', horas: 12, dias: { tipo: 'diario' } },
      turnoDesde: '2026-11-25',
    });
    const fila = (await get(JEFA, `/tablero?fecha=${dia}`)).body.data.personas.find((p: { persona: { id: number } }) => p.persona.id === 9);
    expect(fila.turno).toBeNull();
    expect(fila.estado).toBe('falta');
  });
});

describe('quién checó dónde: tablero (A-119c)', () => {
  it('solo lo ven la jefa y los administradores; supervisores y guardias no', async () => {
    expect((await get(JEFA, `/tablero?fecha=${dia}`)).status).toBe(200);
    expect((await get(ADMIN, `/tablero?fecha=${dia}`)).status).toBe(200);
    expect((await get(SUP, `/tablero?fecha=${dia}`)).status).toBe(403);
    expect((await get(GUARDIA, `/tablero?fecha=${dia}`)).status).toBe(403);
  });

  it('muestra llegada, falta y horas de cada persona; un administrador ve a todos (A-150)', async () => {
    const e1 = checada(5, 'Ana Pérez', 'supervisor', 'entrada', '09:02');
    const e2 = checada(6, 'Luis Mora', 'supervisor', 'entrada', '09:22');
    repo.filas = [
      e1,
      checada(5, 'Ana Pérez', 'supervisor', 'salida', '18:05', { entradaId: e1.id }),
      e2,
    ];
    const r = await get(ADMIN, `/tablero?fecha=${dia}`);
    expect(r.status).toBe(200);
    const filas = r.body.data.personas as { persona: { id: number }; estado: string; minutosTarde: number | null; minutosTrabajados: number | null }[];
    const por = (pid: number) => filas.find((f) => f.persona.id === pid)!;
    expect(por(5)).toMatchObject({ estado: 'a_tiempo', minutosTrabajados: 9 * 60 + 3 });
    expect(por(6)).toMatchObject({ estado: 'tarde', minutosTarde: 22 });
    expect(por(7)).toMatchObject({ estado: 'falta' });
    // Un administrador ve a todos, también al otro administrador y a su gente.
    expect(filas.map((f) => f.persona.id).sort()).toEqual([10, 11, 5, 6, 7, 8].sort());
    expect(r.body.data.resumen).toMatchObject({ aTiempo: 1, tarde: 1, falta: 4 });
  });

  it('la jefa ve a todos', async () => {
    const r = await get(JEFA, `/tablero?fecha=${dia}`);
    expect(r.body.data.personas.map((f: { persona: { id: number } }) => f.persona.id).sort()).toEqual([10, 11, 5, 6, 7, 8].sort());
  });

  it('un día sin trabajo (festivo o fin de semana) no marca faltas', async () => {
    repo.dias = [{ id: 1, fecha: dia, nombre: 'Día de prueba' }];
    const r = await get(JEFA, `/tablero?fecha=${dia}`);
    expect(r.body.data).toMatchObject({ esDiaLaboral: false, diaSinTrabajo: 'Día de prueba' });
    expect(r.body.data.personas.every((f: { estado: string }) => f.estado === 'dia_sin_trabajo')).toBe(true);
    const sabado = await get(JEFA, '/tablero?fecha=2026-11-28');
    expect(sabado.body.data.esDiaLaboral).toBe(false);
    expect(sabado.body.data.resumen.falta).toBe(0);
  });

  it('quien no checa sale excluido y no cuenta como falta', async () => {
    repo.gente.find((p) => p.id === 7)!.noChecaZona = true;
    const r = await get(ADMIN, `/tablero?fecha=${dia}`);
    expect(r.body.data.personas.find((f: { persona: { id: number } }) => f.persona.id === 7).estado).toBe('excluida');
  });

  it('filtra por zona y por nombre', async () => {
    repo.filas = [checada(5, 'Ana Pérez', 'supervisor', 'entrada', '09:00', { zonaId: 2, zonaNombre: 'Zona Sur' }), checada(6, 'Luis Mora', 'supervisor', 'entrada', '09:00')];
    const z = await get(ADMIN, `/tablero?fecha=${dia}&zonaId=2`);
    expect(z.body.data.personas.map((f: { persona: { id: number } }) => f.persona.id)).toEqual([5]);
    const q = await get(ADMIN, `/tablero?fecha=${dia}&q=luis`);
    expect(q.body.data.personas.map((f: { persona: { id: number } }) => f.persona.id)).toEqual([6]);
  });

  it('los guardias que checaron en las oficinas salen aparte, con su motivo', async () => {
    const e = checada(20, 'Juan López', 'guardia', 'entrada', '10:15', { alertas: ['checada_oficina'], motivoFuera: 'Capacitación' });
    repo.filas = [e, checada(20, 'Juan López', 'guardia', 'salida', '11:45', { entradaId: e.id, alertas: ['checada_oficina'] })];
    const r = await get(ADMIN, `/tablero?fecha=${dia}`);
    expect(r.body.data.oficina).toHaveLength(1);
    expect(r.body.data.oficina[0]).toMatchObject({ guardia: { id: 20 }, motivo: 'Capacitación', minutos: 90 });
    expect(r.body.data.personas.every((f: { persona: { id: number } }) => f.persona.id !== 20)).toBe(true);
  });

  it('sin fecha usa hoy', async () => {
    const r = await get(ADMIN, '/tablero');
    expect(r.body.data.fecha).toBe(dia);
  });
});

describe('quién checó dónde: ajustes (A-119c)', () => {
  const put = (t: string, url: string, body: unknown) => request(app).put(`/api/checadas${url}`).set('Authorization', `Bearer ${t}`).send(body as object);
  const post = (t: string, url: string, body: unknown) => request(app).post(`/api/checadas${url}`).set('Authorization', `Bearer ${t}`).send(body as object);
  const patch = (t: string, url: string, body: unknown) => request(app).patch(`/api/checadas${url}`).set('Authorization', `Bearer ${t}`).send(body as object);

  it('trae el horario de partida y se puede editar', async () => {
    const a = await get(ADMIN, '/ajustes');
    expect(a.body.data.config).toEqual(CONFIG_CHECADAS_BASE);
    const r = await put(ADMIN, '/ajustes/config', { horaEntrada: '08:30', horaSalida: '17:30', dias: [5, 1, 2, 3, 4, 4], toleranciaMin: 5, comidaMin: 45 });
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual({ horaEntrada: '08:30', horaSalida: '17:30', dias: [1, 2, 3, 4, 5], toleranciaMin: 5, comidaMin: 45 });
    // El tablero usa el horario nuevo: 08:50 ya es tarde con tolerancia de 5.
    repo.filas = [checada(5, 'Ana Pérez', 'supervisor', 'entrada', '08:50')];
    const t = await get(ADMIN, `/tablero?fecha=${dia}`);
    expect(t.body.data.personas.find((f: { persona: { id: number } }) => f.persona.id === 5)).toMatchObject({ estado: 'tarde', minutosTarde: 20 });
  });

  it('rechaza horarios inválidos', async () => {
    const mal = { horaEntrada: '18:00', horaSalida: '09:00', dias: [1], toleranciaMin: 10, comidaMin: 60 };
    expect((await put(ADMIN, '/ajustes/config', mal)).status).toBe(400);
    expect((await put(ADMIN, '/ajustes/config', { ...mal, horaEntrada: '9:00', horaSalida: '18:00' })).status).toBe(400);
    expect((await put(ADMIN, '/ajustes/config', { ...mal, horaEntrada: '09:00', horaSalida: '18:00', dias: [] })).status).toBe(400);
  });

  it('agrega y quita días sin trabajo; no repite una fecha', async () => {
    const c = await post(ADMIN, '/ajustes/dias-sin-trabajo', { fecha: '2026-12-25', nombre: 'Navidad' });
    expect(c.status).toBe(201);
    expect((await post(ADMIN, '/ajustes/dias-sin-trabajo', { fecha: '2026-12-25', nombre: 'Otra vez' })).status).toBe(409);
    expect((await get(ADMIN, '/ajustes')).body.data.dias).toHaveLength(1);
    expect((await request(app).delete(`/api/checadas/ajustes/dias-sin-trabajo/${c.body.data.id}`).set('Authorization', `Bearer ${ADMIN}`)).status).toBe(204);
    expect((await request(app).delete('/api/checadas/ajustes/dias-sin-trabajo/99').set('Authorization', `Bearer ${ADMIN}`)).status).toBe(404);
  });

  it('"no checa" se apaga y enciende, en cualquier administrador o supervisor (A-150)', async () => {
    expect((await patch(ADMIN, '/ajustes/personas/7/no-checa', { noChecaZona: true })).status).toBe(200);
    expect(repo.gente.find((p) => p.id === 7)!.noChecaZona).toBe(true);
    // El supervisor 8 es del admin 11: el admin 10 también puede (A-150).
    expect((await patch(ADMIN, '/ajustes/personas/8/no-checa', { noChecaZona: true })).status).toBe(200);
    expect((await patch(JEFA, '/ajustes/personas/8/no-checa', { noChecaZona: true })).status).toBe(200);
    // Un guardia no es de quienes checan en zonas.
    expect((await patch(JEFA, '/ajustes/personas/20/no-checa', { noChecaZona: true })).status).toBe(404);
    // Supervisores y guardias no tocan los ajustes.
    expect((await patch(SUP, '/ajustes/personas/7/no-checa', { noChecaZona: true })).status).toBe(403);
    expect((await put(SUP, '/ajustes/config', CONFIG_CHECADAS_BASE)).status).toBe(403);
    expect((await get(GUARDIA, '/ajustes')).status).toBe(403);
    expect((await patch(OTRO_ADMIN, '/ajustes/personas/7/no-checa', { noChecaZona: true })).status).toBe(200);
  });
});

describe('asistencia de todo el personal en una sola tabla (A-197)', () => {
  const RH = token(30, ROLES.RH);
  const guardia = (id: number, nombre: string): FilaAsistencia => ({
    guardia: { id, nombre, email: `${nombre.split(' ')[0].toLowerCase()}@x.mx`, rol: ROLES.GUARDIA, foto: null },
    sitio: { id: 1, nombre: 'Plaza Norte' },
    jornada: null,
    turno: { entrada: hora('07:00').toISOString(), estado: 'falta', horas: 12 },
  });
  const GUARDIAS = [guardia(20, 'Juan López'), guardia(21, 'Carlos Ruiz')];
  const personal = (t: string, query = '') => get(t, `/personal${query}`);

  beforeEach(() => {
    app = createApp([
      createChecadasModule({
        repo: new ChecadasVacio(),
        tablero: repo,
        audit: new MemoryAuditLogger(),
        avisos: { checadaOficina: async () => undefined },
        rostros: {} as never,
        ahora: () => ahora,
        // La asistencia de los guardias (la de siempre) se simula: aquí solo se prueba cómo se junta con la oficina.
        guardiasDelDia: async ({ q }) => GUARDIAS.filter((g) => !q || g.guardia.nombre.toLowerCase().includes(q.toLowerCase())),
      }),
    ]);
    // Ana llegó tarde (9:22), Luis a tiempo (9:02); el resto de la oficina no checó y ya pasó su hora de salida.
    repo.filas.push(checada(5, 'Ana Pérez', ROLES.SUPERVISOR, 'entrada', '09:22'), checada(6, 'Luis Mora', ROLES.SUPERVISOR, 'entrada', '09:02'));
  });

  const nombres = (r: { body: { data: { items: { tipo: string; fila: { guardia?: { nombre: string }; persona?: { nombre: string } } }[] } } }) =>
    r.body.data.items.map((i) => (i.tipo === 'guardia' ? i.fila.guardia!.nombre : i.fila.persona!.nombre));

  it('junta a los guardias con la oficina, ordenados por nombre, cada uno con el estado que ya tiene en su pantalla', async () => {
    const r = await personal(JEFA, `?fecha=${dia}`);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ total: 8, page: 1, fecha: dia, esDiaLaboral: true, diaSinTrabajo: null });
    expect(nombres(r)).toEqual(['Admin Dos', 'Admin Uno', 'Ana Pérez', 'Carlos Ruiz', 'Juan López', 'Luis Mora', 'Marta Gil', 'Pedro Ajeno']);
    const ana = r.body.data.items.find((i: { tipo: string; fila: { persona?: { id: number } } }) => i.fila.persona?.id === 5);
    expect(ana).toMatchObject({ tipo: 'oficina', fila: { estado: 'tarde', minutosTarde: 22 } });
    const luis = r.body.data.items.find((i: { tipo: string; fila: { persona?: { id: number } } }) => i.fila.persona?.id === 6);
    expect(luis.fila.estado).toBe('a_tiempo');
    const juan = r.body.data.items.find((i: { tipo: string }) => i.tipo === 'guardia');
    expect(juan.fila.turno.estado).toBe('falta');
  });

  it('por grupo: solo los guardias, o solo la oficina', async () => {
    const g = await personal(JEFA, `?fecha=${dia}&grupo=guardias`);
    expect(nombres(g)).toEqual(['Carlos Ruiz', 'Juan López']);
    expect(g.body.data.items.every((i: { tipo: string }) => i.tipo === 'guardia')).toBe(true);
    const o = await personal(JEFA, `?fecha=${dia}&grupo=oficina`);
    expect(o.body.data.total).toBe(6);
    expect(o.body.data.items.every((i: { tipo: string }) => i.tipo === 'oficina')).toBe(true);
  });

  it('búsqueda y «solo con alerta»: la oficina con alerta es quien llegó tarde o faltó', async () => {
    expect(nombres(await personal(JEFA, `?fecha=${dia}&q=ana`))).toEqual(['Ana Pérez']);
    expect(nombres(await personal(JEFA, `?fecha=${dia}&q=juan`))).toEqual(['Juan López']);
    const alertas = await personal(JEFA, `?fecha=${dia}&grupo=oficina&soloAlertas=true`);
    // Luis llegó a tiempo y sigue en su jornada: no sale. Ana (tarde) y los que no checaron (falta) sí.
    expect(nombres(alertas)).not.toContain('Luis Mora');
    expect(nombres(alertas)).toContain('Ana Pérez');
    expect(nombres(alertas)).toContain('Marta Gil');
  });

  it('se pagina sobre la lista junta', async () => {
    const p1 = await personal(JEFA, `?fecha=${dia}&limit=3&page=1`);
    const p3 = await personal(JEFA, `?fecha=${dia}&limit=3&page=3`);
    expect(p1.body.data).toMatchObject({ total: 8, limit: 3 });
    expect(nombres(p1)).toEqual(['Admin Dos', 'Admin Uno', 'Ana Pérez']);
    expect(nombres(p3)).toEqual(['Marta Gil', 'Pedro Ajeno']);
  });

  it('en un día sin trabajo lo dice (para que «Falta» no engañe)', async () => {
    repo.dias.push({ id: 1, fecha: dia, nombre: 'Día de prueba' });
    const r = await personal(JEFA, `?fecha=${dia}&grupo=oficina`);
    expect(r.body.data).toMatchObject({ esDiaLaboral: false, diaSinTrabajo: 'Día de prueba' });
    expect(r.body.data.items.every((i: { fila: { estado: string } }) => i.fila.estado === 'dia_sin_trabajo' || i.fila.estado === 'a_tiempo' || i.fila.estado === 'tarde')).toBe(true);
  });

  it('solo RH y administradores; el supervisor, el guardia y quien no entró, no', async () => {
    expect((await personal(RH, `?fecha=${dia}`)).status).toBe(200);
    expect((await personal(ADMIN, `?fecha=${dia}`)).status).toBe(200);
    expect((await personal(SUP, `?fecha=${dia}`)).status).toBe(403);
    expect((await personal(GUARDIA, `?fecha=${dia}`)).status).toBe(403);
    expect((await request(app).get('/api/checadas/personal')).status).toBe(401);
    expect((await personal(JEFA, '?grupo=otro')).status).toBe(400);
  });
});
