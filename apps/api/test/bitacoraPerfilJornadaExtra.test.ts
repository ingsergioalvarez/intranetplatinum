import { describe, expect, it } from 'vitest';
import { BitacoraPerfilService, type FilasPerfil } from '../src/modules/usuarios/bitacoraPerfil';

/** La jornada extraordinaria (horas extra) solo aparece en el perfil de quien tiene `informes.tiempo_extra` (A-214). */
const filas = (): FilasPerfil => ({
  nombre: 'Juan Pérez',
  eventos: [
    { id: 1, tipo: 'retardo', ocurrioEn: new Date('2026-12-02T14:00:00Z'), detalle: 'Llegó 12 min tarde', actorNombre: null, fotoClave: null },
    { id: 2, tipo: 'horas_extra', ocurrioEn: new Date('2026-12-03T14:00:00Z'), detalle: 'Aprobó las horas extra del 3 dic (1 h 30 min)', actorNombre: 'Zamora', fotoClave: null },
  ],
  auditoria: [],
  conSuCara: [],
});

const servicio = () => new BitacoraPerfilService({ filas: async () => filas() });
const consulta = { page: 1, limit: 50 } as never;

describe('bitácora del perfil y jornada extraordinaria (A-214)', () => {
  it('sin el permiso no sale ninguna línea de horas extra', async () => {
    const r = await servicio().delUsuario(10, consulta);
    expect(r.total).toBe(1);
    expect(JSON.stringify(r.items)).not.toContain('horas extra');
  });

  it('con el permiso salen también las de horas extra', async () => {
    const r = await servicio().delUsuario(10, consulta, true);
    expect(r.total).toBe(2);
    expect(JSON.stringify(r.items)).toContain('horas extra');
  });
});
