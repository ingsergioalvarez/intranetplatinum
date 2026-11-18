import { beforeEach, describe, expect, it } from 'vitest';
import type { Aviso, PrioridadReporte, ReglasAviso } from '@platinum/shared';
import { resolverDestino } from '@platinum/shared';
import { AvisosRepository, type NuevoAviso } from '../src/modules/avisos/avisos.repository';
import { NotificadorAvisos } from '../src/modules/avisos/notificador';

class MemoryAvisos extends AvisosRepository {
  avisos: (NuevoAviso & { usuarioId: number })[] = [];
  correos: number[] = [];
  reglas: ReglasAviso = { porDefecto: 'supervisor', porPrioridad: {} };
  falla = false;

  async crear(ids: number[], aviso: NuevoAviso) {
    if (this.falla) throw new Error('BD caída');
    for (const usuarioId of ids) this.avisos.push({ usuarioId, ...aviso });
  }
  async listar(): Promise<Aviso[]> {
    return [];
  }
  async contarNoLeidos() {
    return 0;
  }
  async marcarLeido() {
    return true;
  }
  async marcarTodos() {}
  guardias: number[] = [];

  async guardiasDelSitio() {
    return this.guardias;
  }
  sitiosConsultados: number[] = [];
  async supervisores(sitioId: number) {
    this.sitiosConsultados.push(sitioId);
    return [1, 2]; // admin y supervisor del sitio
  }
  async reglasDelCliente() {
    return this.reglas;
  }
  async encolarCorreosCliente(reporteId: number) {
    this.correos.push(reporteId);
    return 1;
  }
  clientes: number[] = [];
  async usuariosDelCliente() {
    return this.clientes;
  }
  admins: number[] = [9];
  async administradoresDelSitio() {
    return this.admins;
  }
  destinatarios() {
    return this.avisos.map((a) => a.usuarioId).sort((a, b) => a - b);
  }
}

const reporte = (prioridad: PrioridadReporte = 'media') => ({
  id: 10,
  folio: 'PLT-2026-000010',
  titulo: 'Cámara sin imagen',
  prioridad,
  sitio: { id: 1, nombre: 'Acceso' },
  cliente: { id: 1, nombreComercial: 'Plaza' },
  creadoPor: { id: 3, nombre: 'Gabriel' },
});

let repo: MemoryAvisos;
let notificador: NotificadorAvisos;

beforeEach(() => {
  repo = new MemoryAvisos();
  notificador = new NotificadorAvisos(repo);
});

describe('reglas de aviso (D-016)', () => {
  it('la excepción por prioridad gana a la regla por defecto', () => {
    const reglas: ReglasAviso = { porDefecto: 'supervisor', porPrioridad: { critica: 'ambos' } };
    expect(resolverDestino(reglas, 'media')).toBe('supervisor');
    expect(resolverDestino(reglas, 'critica')).toBe('ambos');
  });

  it('solo supervisor: avisa en la app a supervisores, sin correo al cliente', async () => {
    await notificador.reporteCreado(reporte(), 3);
    expect(repo.destinatarios()).toEqual([1, 2]);
    expect(repo.avisos[0]).toMatchObject({ tipo: 'reporte_nuevo', reporteId: 10 });
    expect(repo.avisos[0].mensaje).toContain('PLT-2026-000010');
    expect(repo.correos).toEqual([]);
  });

  it('solo cliente: encola correos y no avisa a supervisores', async () => {
    repo.reglas = { porDefecto: 'cliente', porPrioridad: {} };
    await notificador.reporteCreado(reporte(), 3);
    expect(repo.avisos).toEqual([]);
    expect(repo.correos).toEqual([10]);
  });

  it('ambos por prioridad crítica', async () => {
    repo.reglas = { porDefecto: 'supervisor', porPrioridad: { critica: 'ambos' } };
    await notificador.reporteCreado(reporte('critica'), 3);
    expect(repo.destinatarios()).toEqual([1, 2]);
    expect(repo.correos).toEqual([10]);
  });

  it('quien crea el reporte no se avisa a sí mismo', async () => {
    await notificador.reporteCreado(reporte(), 2);
    expect(repo.destinatarios()).toEqual([1]);
  });

  it('notifica también a los compañeros guardias del mismo sitio', async () => {
    repo.guardias = [4, 5];
    await notificador.reporteCreado(reporte(), 3);
    expect(repo.destinatarios()).toEqual([1, 2, 4, 5]);
  });
});

describe('avisos de reportes por sitio (A-66)', () => {
  it('pregunta por el supervisor y el admin dueño del sitio del reporte, no por todos', async () => {
    const repo = new MemoryAvisos();
    const n = new NotificadorAvisos(repo);
    await n.reporteCreado(reporte('alta'), 3);
    await n.comentarioAgregado(reporte('alta'), 3, 'Gabriel');
    expect(repo.sitiosConsultados).toEqual([1, 1]);
  });
});

describe('avisos de seguimiento', () => {
  it('cambio de estatus avisa a quien reportó', async () => {
    await notificador.estatusCambiado(reporte(), 'en_proceso', 2);
    expect(repo.avisos).toEqual([
      expect.objectContaining({
        usuarioId: 3,
        tipo: 'reporte_estatus',
        mensaje: expect.stringContaining('En proceso'),
      }),
    ]);
  });

  it('comentario del guardia avisa a supervisores; del supervisor, al guardia', async () => {
    await notificador.comentarioAgregado(reporte(), 3, 'Gabriel');
    expect(repo.destinatarios()).toEqual([1, 2]);
    repo.avisos = [];
    await notificador.comentarioAgregado(reporte(), 2, 'Sofía');
    expect(repo.destinatarios()).toEqual([1, 3]);
  });

  it('notifica a los usuarios del cliente en portal y sincroniza la campanita', async () => {
    repo.clientes = [15];
    // Cuando el supervisor comenta, el cliente y el guardia reciben aviso
    await notificador.comentarioAgregado(reporte(), 2, 'Supervisor Carlos');
    expect(repo.destinatarios()).toEqual([1, 3, 15]);

    // Cuando el cliente comenta, supervisores y el guardia que reportó reciben aviso
    repo.avisos = [];
    await notificador.comentarioAgregado(reporte(), 15, 'Cliente Torre');
    expect(repo.destinatarios()).toEqual([1, 2, 3]);

    // Cambio de estatus avisa al cliente y a quien reportó
    repo.avisos = [];
    await notificador.estatusCambiado(reporte(), 'resuelto', 2);
    expect(repo.destinatarios()).toEqual([3, 15]);
  });

  it('un fallo al avisar no rompe la operación del reporte', async () => {
    repo.falla = true;
    await expect(notificador.reporteCreado(reporte(), 3)).resolves.toBeUndefined();
  });
});

describe('reportes internos del C2 (A-80)', () => {
  const delC2 = () => ({ ...reporte('alta'), creadoPor: { id: 90, nombre: 'Carla C2' }, creadoPorRol: 'c2' as const });

  it('al crearse solo avisa al supervisor y al admin: no a los guardias del sitio ni al cliente, y sin correo', async () => {
    repo.guardias = [30, 31];
    repo.clientes = [15];
    repo.reglas = { porDefecto: 'ambos', porPrioridad: {} };
    await notificador.reporteCreado(delC2(), 90);
    expect(repo.destinatarios()).toEqual([1, 2, 9]);
    expect(repo.correos).toEqual([]);
    expect(repo.avisos[0].titulo).toContain('Reporte del C2');
  });

  it('los cambios de estatus y los comentarios tampoco le llegan al cliente', async () => {
    repo.clientes = [15];
    repo.guardias = [30];
    await notificador.estatusCambiado(delC2(), 'resuelto', 2);
    expect(repo.destinatarios()).toEqual([90]);
    repo.avisos = [];
    await notificador.comentarioAgregado(delC2(), 2, 'Supervisor Carlos');
    expect(repo.destinatarios()).toEqual([1, 90]);
  });

  it('un reporte en una categoría solo del C2 es interno aunque lo haya levantado un admin (A-98)', async () => {
    repo.guardias = [30];
    repo.clientes = [15];
    repo.reglas = { porDefecto: 'ambos', porPrioridad: {} };
    const r = { ...reporte('alta'), creadoPorRol: 'admin' as const, categoria: { id: 7, nombre: 'Alguien durmiendo', padre: null, ambito: 'c2' as const } };
    await notificador.reporteCreado(r, 5);
    expect(repo.destinatarios()).toEqual([1, 2, 9]);
    expect(repo.destinatarios()).not.toContain(15);
    expect(repo.destinatarios()).not.toContain(30);
    expect(repo.correos).toEqual([]);
  });

  it('un reporte normal sigue avisando como siempre', async () => {
    repo.clientes = [15];
    repo.reglas = { porDefecto: 'ambos', porPrioridad: {} };
    await notificador.reporteCreado({ ...reporte(), creadoPorRol: 'guardia' }, 3);
    expect(repo.destinatarios()).toContain(15);
  });
});
