import { beforeEach, describe, expect, it } from 'vitest';
import {
  RecordatorioIncidencias,
  RecordatoriosIncidenciasRepository,
  type AvisoRecordatorio,
  type PendienteRow,
} from '../src/modules/bitacora/recordatorios';
import type { AvisoUsuario } from '../src/modules/avisos/avisar';

interface AvisoGuardado extends AvisoRecordatorio {
  usuarioId: number;
  titulo: string;
  leido: boolean;
  resuelto: boolean;
}

class Memoria extends RecordatoriosIncidenciasRepository {
  filas: PendienteRow[] = [];
  avisos: AvisoGuardado[] = [];
  async pendientes() {
    return this.filas;
  }
  async revisoresDe({ guardiaId }: { sitioId: number | null; guardiaId: number }) {
    return guardiaId === 10 ? [5] : [6];
  }
  async admins() {
    return [1];
  }
  async avisoAbierto(usuarioId: number, titulo: string) {
    return this.avisos.filter((a) => a.usuarioId === usuarioId && a.titulo === titulo && !a.resuelto).at(-1) ?? null;
  }
  async actualizarAviso(id: number, { mensaje, subir }: { mensaje: string; subir: boolean }) {
    const a = this.avisos.find((x) => x.id === id)!;
    a.mensaje = mensaje;
    if (subir) {
      a.createdAt = ahora;
      a.leido = false;
    }
  }
  async resolverSin(usuarioIds: number[], titulo: string, tituloAnterior: string) {
    for (const a of this.avisos) {
      if (a.resuelto) continue;
      if ((a.titulo === titulo && !usuarioIds.includes(a.usuarioId)) || a.titulo === tituloAnterior) {
        a.resuelto = true;
        a.leido = true;
      }
    }
  }
}

let repo: Memoria;
let creados: { usuarioIds: number[]; aviso: AvisoUsuario }[];
let sonaron: number[][];
let ahora: Date;
let recordatorio: RecordatorioIncidencias;
let seq: number;

/** Hora de CDMX (UTC-6) del día 2026-10-<dia>. */
const cdmx = (hhmm: string, dia = 21) => new Date(`2026-10-${dia}T${String(Number(hhmm.slice(0, 2)) + 6).padStart(2, '0')}:${hhmm.slice(3)}:00.000Z`);
const de = (usuarioId: number) => repo.avisos.filter((a) => a.usuarioId === usuarioId && !a.resuelto);

beforeEach(() => {
  repo = new Memoria();
  creados = [];
  sonaron = [];
  seq = 0;
  ahora = cdmx('07:00');
  recordatorio = new RecordatorioIncidencias(
    repo,
    async (usuarioIds, aviso) => {
      creados.push({ usuarioIds, aviso });
      for (const usuarioId of usuarioIds) {
        repo.avisos.push({ id: ++seq, usuarioId, titulo: aviso.titulo!, mensaje: aviso.mensaje, createdAt: ahora, leido: false, resuelto: false });
      }
    },
    () => ahora,
    (ids) => void sonaron.push(ids),
  );
});

describe('recordatorios de incidencias sin atender (A-51, A-153)', () => {
  it('antes de las 8:00 no avisa; a las 8:00 un solo aviso por supervisor con el total', async () => {
    repo.filas = [
      { usuarioId: 10, sitioId: 1, ocurrioEn: cdmx('06:00') },
      { usuarioId: 10, sitioId: 1, ocurrioEn: cdmx('06:30') },
      { usuarioId: 11, sitioId: 2, ocurrioEn: cdmx('06:30') },
    ];
    await recordatorio.revisar();
    expect(creados).toEqual([]);

    ahora = cdmx('08:01');
    await recordatorio.revisar();
    await recordatorio.revisar();
    expect(creados.map((a) => [a.usuarioIds, a.aviso.mensaje])).toEqual([
      [[5], expect.stringContaining('Tienes 2 incidencias')],
      [[6], expect.stringContaining('Tienes 1 incidencia')],
    ]);
  });

  it('a las 14:00 no crea otro aviso: actualiza el mismo, sin sonar el celular (A-153)', async () => {
    repo.filas = [{ usuarioId: 10, sitioId: 1, ocurrioEn: cdmx('06:00') }];
    ahora = cdmx('08:01');
    await recordatorio.revisar();
    ahora = cdmx('13:00');
    await recordatorio.revisar();
    ahora = cdmx('14:02');
    await recordatorio.revisar();
    expect(de(5)).toHaveLength(1);
    expect(creados).toHaveLength(1);
    // Pasó a las 14:00: el mismo aviso se sube arriba, pero el celular no suena.
    expect(de(5)[0].createdAt).toEqual(cdmx('14:02'));
    expect(sonaron).toEqual([]);
  });

  it('si el total cambia durante la misma hora, el mismo aviso trae el número nuevo (A-153)', async () => {
    repo.filas = [{ usuarioId: 10, sitioId: 1, ocurrioEn: cdmx('06:00') }];
    ahora = cdmx('08:01');
    await recordatorio.revisar();
    repo.filas = [...repo.filas, { usuarioId: 10, sitioId: 1, ocurrioEn: cdmx('08:30') }, { usuarioId: 10, sitioId: 1, ocurrioEn: cdmx('08:40') }];
    ahora = cdmx('09:00');
    await recordatorio.revisar();
    expect(de(5)).toHaveLength(1);
    expect(de(5)[0].mensaje).toContain('Tienes 3 incidencias');
  });

  it('al día siguiente el mismo aviso sube de nuevo y el celular suena una vez a las 8:00 (A-153)', async () => {
    repo.filas = [{ usuarioId: 10, sitioId: 1, ocurrioEn: cdmx('06:00') }];
    ahora = cdmx('08:01');
    await recordatorio.revisar();
    de(5)[0].leido = true;
    ahora = cdmx('08:05', 22);
    await recordatorio.revisar();
    await recordatorio.revisar();
    expect(de(5)).toHaveLength(1);
    expect(de(5)[0].leido).toBe(false);
    expect(de(5)[0].createdAt).toEqual(cdmx('08:05', 22));
    expect(sonaron).toEqual([[5]]);
  });

  it('cuando ya no hay pendientes, el recordatorio se resuelve solo y no se repite (A-153)', async () => {
    repo.filas = [{ usuarioId: 10, sitioId: 1, ocurrioEn: cdmx('06:00') }];
    ahora = cdmx('08:01');
    await recordatorio.revisar();
    repo.filas = [];
    ahora = cdmx('08:30');
    await recordatorio.revisar();
    expect(repo.avisos[0]).toMatchObject({ resuelto: true, leido: true });
    ahora = cdmx('14:02');
    await recordatorio.revisar();
    expect(creados).toHaveLength(1);
    expect(repo.avisos).toHaveLength(1);
  });

  it('con más de 24 h sin atender, el administrador lo ve en el mismo aviso y es uno solo (A-153)', async () => {
    repo.filas = [{ usuarioId: 10, sitioId: 1, ocurrioEn: new Date(cdmx('07:00').getTime() - 25 * 3_600_000) }];
    ahora = cdmx('08:01');
    await recordatorio.revisar();
    ahora = cdmx('14:01');
    await recordatorio.revisar();
    expect(de(1)).toHaveLength(1);
    expect(de(1)[0].titulo).toBe('Incidencias sin atender');
    expect(de(1)[0].mensaje).toContain('1 incidencia de asistencia con más de 24 h');
    // Y el supervisor lo ve como siempre.
    expect(de(5)[0].mensaje).toContain('Tienes 1 incidencia');
    // Si es reciente, el administrador no se entera.
    repo.avisos = [];
    repo.filas = [{ usuarioId: 10, sitioId: 1, ocurrioEn: cdmx('07:00', 22) }];
    ahora = cdmx('08:01', 22);
    await recordatorio.revisar();
    expect(de(1)).toHaveLength(0);
  });

  it('el aviso aparte de "más de 24 h" que ya existía se resuelve para no dejar dos (A-153)', async () => {
    repo.avisos.push({ id: 99, usuarioId: 1, titulo: 'Incidencias sin atender más de 24 h', mensaje: 'viejo', createdAt: cdmx('07:00'), leido: false, resuelto: false });
    repo.filas = [{ usuarioId: 10, sitioId: 1, ocurrioEn: new Date(cdmx('07:00').getTime() - 25 * 3_600_000) }];
    ahora = cdmx('08:01');
    await recordatorio.revisar();
    expect(repo.avisos.find((a) => a.id === 99)!.resuelto).toBe(true);
    expect(de(1)).toHaveLength(1);
    expect(de(1)[0].titulo).toBe('Incidencias sin atender');
  });
});
