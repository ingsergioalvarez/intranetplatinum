import { beforeEach, describe, expect, it } from 'vitest';
import {
  ESPERA_AUSENCIA_MS,
  EscalamientoAusencias,
  EscalamientoAusenciasRepository,
  TITULO_ESCALAMIENTO_AUSENCIA,
  type AusenciaSinAtender,
} from '../src/modules/ausencias/escalamiento';
import type { AvisoUsuario } from '../src/modules/avisos/avisar';

const AHORA = new Date('2026-12-05T18:00:00.000Z');
const hace = (horas: number) => new Date(AHORA.getTime() - horas * 3_600_000);

interface Fila extends AusenciaSinAtender {
  pedidaEn: Date;
  estado: 'pendiente' | 'aprobada';
}

class Memoria extends EscalamientoAusenciasRepository {
  filas: Fila[] = [];
  escaladas = new Set<number>();
  async sinAtender(antesDe: Date) {
    return this.filas.filter((f) => f.estado === 'pendiente' && f.pedidaEn < antesDe);
  }
  async yaEscaladas(ids: number[]) {
    return new Set(ids.filter((id) => this.escaladas.has(id)));
  }
  async admins() {
    return [1, 2];
  }
}

const fila = (id: number, horas: number, extra: Partial<Fila> = {}): Fila => ({
  id,
  guardiaId: 10,
  guardiaNombre: 'Juan Pérez',
  tipo: 'vacaciones',
  desde: '2026-12-08',
  hasta: '2026-12-10',
  pedidaEn: hace(horas),
  estado: 'pendiente',
  ...extra,
});

let repo: Memoria;
let avisos: { usuarioIds: number[]; aviso: AvisoUsuario }[];
let job: EscalamientoAusencias;

beforeEach(() => {
  repo = new Memoria();
  avisos = [];
  job = new EscalamientoAusencias(
    repo,
    async (usuarioIds, aviso) => {
      avisos.push({ usuarioIds, aviso });
      // Como el aviso real: queda ligado a la solicitud y ya no se vuelve a escalar.
      if (aviso.entidad) repo.escaladas.add(aviso.entidad.id);
    },
    () => AHORA,
  );
});

describe('escalamiento de ausencias sin atender (A-199)', () => {
  it('a las 24 h sin que la atienda el supervisor, el administrador se entera, ligado a la solicitud', async () => {
    repo.filas = [fila(1, 25)];
    await job.revisar();
    expect(avisos).toHaveLength(1);
    expect(avisos[0].usuarioIds).toEqual([1, 2]);
    expect(avisos[0].aviso).toMatchObject({
      titulo: TITULO_ESCALAMIENTO_AUSENCIA,
      ruta: '/asistencia/ausencias',
      entidad: { tipo: 'ausencia', id: 1 },
    });
    expect(avisos[0].aviso.mensaje).toMatch(/Juan Pérez pidió vacaciones del .* hace más de 24 h y su supervisor no la ha resuelto/);
  });

  it('antes de 24 h no avisa', async () => {
    repo.filas = [fila(1, 23)];
    await job.revisar();
    expect(ESPERA_AUSENCIA_MS).toBe(24 * 3_600_000);
    expect(avisos).toEqual([]);
  });

  it('avisa una sola vez, aunque la revisión corra cada minuto', async () => {
    repo.filas = [fila(1, 30)];
    await job.revisar();
    await job.revisar();
    await job.revisar();
    expect(avisos).toHaveLength(1);
  });

  it('una ya resuelta no se escala; cada pendiente vieja avisa por separado', async () => {
    repo.filas = [fila(1, 40, { estado: 'aprobada' }), fila(2, 30), fila(3, 26, { guardiaNombre: 'Rosa Gil', tipo: 'incapacidad' })];
    await job.revisar();
    expect(avisos.map((a) => a.aviso.entidad?.id)).toEqual([2, 3]);
    expect(avisos[1].aviso.mensaje).toMatch(/Rosa Gil pidió incapacidad/);
  });
});
