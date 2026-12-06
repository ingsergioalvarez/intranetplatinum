import { describe, expect, it } from 'vitest';
import type { AsistenciaGuardia, Jornada, Marcacion, MiSitio } from '@platinum/shared';
import {
  fichaParaCliente,
  fichaSinAlertasDeRh,
  filaParaCliente,
  filaSinAlertasDeRh,
  jornadaParaCliente,
  jornadaSinAlertasDeRh,
} from '../src/modules/asistencia/vista-cliente';

const marca = (id: number, tipo: Marcacion['tipo']): Marcacion => ({
  id,
  tipo,
  registradaEn: '2026-10-20T14:00:00.000Z',
  sitio: { id: 1, nombre: 'POETAS' },
  lat: 0,
  lng: 0,
  precisionM: 10,
  distanciaM: 20,
  alertas: ['retardo', 'rostro_no_coincide', 'sin_lentes_declarado', 'fuera_de_rango'],
  foto: 'https://x/foto.jpg',
  rostro: { distancia: 0.31, intentos: 2 },
  rostroAprobadoEn: '2026-10-20T15:00:00.000Z',
});

const jornada = (sitioId: number): Jornada => ({
  entrada: marca(1, 'entrada'),
  inicioComida: null,
  finComida: null,
  comidas: [{ inicio: marca(2, 'inicio_comida'), fin: marca(3, 'fin_comida') }],
  comidasPermitidas: 1,
  salida: marca(4, 'salida'),
  sitio: { id: sitioId, nombre: `Sitio ${sitioId}` },
  alertas: ['retardo', 'rostro_pendiente', 'rostro_rechazado', 'gps_impreciso'],
  justificadas: [],
  programada: null,
  retardoMin: 12,
  salidaAnticipadaMin: null,
});

describe('asistencia para el cliente (DA-48): sin biometría ni datos de otros clientes', () => {
  it('quita las alertas y el resultado del reconocimiento facial, pero deja lo operativo', () => {
    const j = jornadaParaCliente(jornada(1));
    expect(j.alertas).toEqual(['retardo', 'gps_impreciso']);
    for (const m of [j.entrada, j.comidas[0].inicio, j.comidas[0].fin!, j.salida!]) {
      expect(m.alertas).toEqual(['retardo', 'fuera_de_rango']);
      expect(m.rostro).toBeNull();
      expect(m.rostroAprobadoEn).toBeNull();
    }
    // La foto de la checada (avatar) y los horarios no se tocan.
    expect(j.entrada.foto).toBe('https://x/foto.jpg');
    expect(j.retardoMin).toBe(12);
  });

  it('el cliente solo ve la foto del registro del guardia si está aprobada (A-53)', () => {
    const base = { sitio: null, jornada: null };
    const aprobada = filaParaCliente({
      ...base,
      guardia: { id: 4, nombre: 'Juan', email: 'j@x.mx', foto: '/api/archivos/a.jpg', fotoAprobada: true },
    });
    expect(aprobada.guardia.foto).toBe('/api/archivos/a.jpg');
    const pendiente = filaParaCliente({
      ...base,
      guardia: { id: 5, nombre: 'Ana', email: 'a@x.mx', foto: '/api/archivos/b.jpg', fotoAprobada: false },
    });
    expect(pendiente.guardia.foto).toBeNull();
    // La foto de una marca del día (sin la bandera) no se toca.
    expect(
      filaParaCliente({ ...base, guardia: { id: 6, nombre: 'Rosa', email: 'r@x.mx', foto: '/api/archivos/c.jpg' } }).guardia.foto,
    ).toBe('/api/archivos/c.jpg');
  });

  it('la fila del día pasa por el mismo filtro', () => {
    const f = filaParaCliente({
      guardia: { id: 4, nombre: 'Juan', email: 'j@x.mx' },
      sitio: { id: 1, nombre: 'POETAS' },
      jornada: jornada(1),
    });
    expect(f.jornada!.entrada.alertas).not.toContain('rostro_no_coincide');
    expect(filaParaCliente({ guardia: f.guardia, sitio: null, jornada: null }).jornada).toBeNull();
  });

  it('la ficha no trae el rostro registrado ni jornadas ni sitios de otros clientes', () => {
    const asignacion = (id: number) =>
      ({ asignacionId: id, sitio: { id, nombre: `Sitio ${id}` } }) as MiSitio;
    const ficha: AsistenciaGuardia = {
      guardia: { id: 4, nombre: 'Juan', email: 'j@x.mx' },
      rostro: { id: 1, fotoUrl: 'https://x/ref.jpg', fotos: ['a', 'b'] } as AsistenciaGuardia['rostro'],
      jornadas: [jornada(1), jornada(2)],
      asignaciones: [asignacion(1), asignacion(2)],
    };
    const r = fichaParaCliente(ficha, { sitioIds: new Set([1]), guardiaIds: new Set([4]) });
    expect(r.rostro).toBeNull();
    expect(r.jornadas.map((j) => j.sitio!.id)).toEqual([1]);
    expect(r.asignaciones.map((a) => a.sitio.id)).toEqual([1]);
  });
});

describe('asistencia para el supervisor (A-194): sin las alertas de rostro, que son de RH', () => {
  it('quita «Verificación baja» y «Posible pantalla» y deja todo lo demás, incluido el rostro y las otras alertas', () => {
    const base = jornada(1);
    base.entrada.alertas = ['retardo', 'rostro_no_coincide', 'posible_pantalla', 'rostro_pendiente', 'fuera_de_rango'];
    base.alertas = ['retardo', 'rostro_no_coincide', 'posible_pantalla', 'gps_impreciso'];
    const j = jornadaSinAlertasDeRh(base);
    expect(j.alertas).toEqual(['retardo', 'gps_impreciso']);
    expect(j.entrada.alertas).toEqual(['retardo', 'rostro_pendiente', 'fuera_de_rango']);
    // Lo operativo y la foto no se tocan; solo cambia la lista de alertas.
    expect(j.entrada.rostro).toEqual({ distancia: 0.31, intentos: 2 });
    expect(j.entrada.foto).toBe('https://x/foto.jpg');
    expect(j.retardoMin).toBe(12);
    expect(j.comidas[0].inicio.alertas).toEqual(['retardo', 'sin_lentes_declarado', 'fuera_de_rango']);
  });

  it('la fila del día y la ficha del guardia pasan por el mismo filtro', () => {
    const f = filaSinAlertasDeRh({ guardia: { id: 4, nombre: 'Juan', email: 'j@x.mx' }, sitio: { id: 1, nombre: 'POETAS' }, jornada: jornada(1) });
    expect(f.jornada!.entrada.alertas).not.toContain('rostro_no_coincide');
    expect(filaSinAlertasDeRh({ guardia: f.guardia, sitio: null, jornada: null }).jornada).toBeNull();
    const ficha = fichaSinAlertasDeRh({ guardia: f.guardia, rostro: null, jornadas: [jornada(1)], asignaciones: [] });
    expect(ficha.jornadas[0].entrada.alertas).not.toContain('rostro_no_coincide');
  });
});
