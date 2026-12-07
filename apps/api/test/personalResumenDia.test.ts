import { describe, expect, it } from 'vitest';
import type { FilaChecadasZona, FilaPersonalDia, FilaAsistencia } from '@platinum/shared';
import { resumirDia } from '../src/modules/checadas/personal.service';

/** El resumen del día del Inicio de RH (A-217) sale de las mismas filas y estados de la tabla de asistencia. */
const checada = { id: 1 } as never;
const oficina = (estado: FilaChecadasZona['estado'], conEntrada: boolean): FilaPersonalDia => ({
  tipo: 'oficina',
  fila: { persona: { id: 1, nombre: 'X', rol: 'rh', noChecaZona: false }, estado, entrada: conEntrada ? checada : null } as unknown as FilaChecadasZona,
});
const guardia = (jornada: { alertas: string[]; justificadas: string[] } | null, turnoEstado?: string): FilaPersonalDia => ({
  tipo: 'guardia',
  fila: { guardia: { id: 2, nombre: 'G' }, jornada, turno: turnoEstado ? { estado: turnoEstado } : null } as unknown as FilaAsistencia,
});

describe('resumen del día de todo el personal (A-217)', () => {
  it('cuenta lo esperado, lo que ya checó, lo tarde, las faltas y lo pendiente', () => {
    const r = resumirDia([
      oficina('a_tiempo', true),
      oficina('tarde', true),
      oficina('falta', false),
      oficina('pendiente', false),
      // No cuentan: quien no checa y los días sin trabajo.
      oficina('excluida', false),
      oficina('dia_sin_trabajo', false),
      guardia({ alertas: [], justificadas: [] }),
      guardia({ alertas: ['retardo'], justificadas: [] }),
      // Un retardo ya justificado no cuenta como tarde.
      guardia({ alertas: ['retardo'], justificadas: ['retardo'] }),
      guardia(null, 'no_se_presento'),
      guardia(null, 'falta'),
      guardia(null, 'por_entrar'),
    ]);
    expect(r).toEqual({ esperados: 10, checaron: 5, tarde: 2, faltas: 3, pendientes: 2 });
  });

  it('sin filas, todo en cero', () => {
    expect(resumirDia([])).toEqual({ esperados: 0, checaron: 0, tarde: 0, faltas: 0, pendientes: 0 });
  });
});
