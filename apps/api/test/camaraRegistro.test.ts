import { describe, expect, it } from 'vitest';
import {
  correccionPrincipal,
  evaluarEncuadre,
  segundosRestantes,
  textoDelPaso,
  textoQuieto,
  type Objetivo,
} from '../../web/src/modules/asistencia/rostro/calidad';

/** Guía de la cámara del registro de rostro (A-175): las partes que se pueden probar sin cámara. */
const FRENTE: Objetivo = { tipo: 'frente' };
const ARRIBA: Objetivo = { tipo: 'vertical', sentido: 'arriba', base: 0.29 };
const LADO: Objetivo = { tipo: 'lado', signo: 1 };

// Un visor y un video del mismo tamaño: el óvalo mide 410 px de alto (ver geometriaOvalo).
const VIDEO = { ancho: 360, alto: 640 };
const VISOR = { ancho: 360, alto: 640 };
const OVALO_ALTO = 410;

/** 468 puntos repartidos en una elipse centrada, de la altura pedida en relación al óvalo (la cara de frente es ≈ 0.8 a 1). */
function cara(alturaRelativa: number) {
  const ry = (alturaRelativa * OVALO_ALTO) / 2;
  const rx = ry * 0.72;
  return Array.from({ length: 468 }, (_, i) => {
    const a = (i / 468) * Math.PI * 2;
    const k = 0.2 + 0.8 * ((i % 7) / 6); // puntos también por dentro, no solo en el borde
    return { x: (180 + Math.cos(a) * rx * k) / VIDEO.ancho, y: (320 + Math.sin(a) * ry * k) / VIDEO.alto, z: 0 };
  });
}
// El primer y el último punto del contorno marcan la altura: se fuerzan para medirla exacta.
function caraConAltura(alturaRelativa: number) {
  const p = cara(alturaRelativa);
  const mitad = (alturaRelativa * OVALO_ALTO) / 2;
  p[0] = { x: 0.5, y: (320 - mitad) / VIDEO.alto, z: 0 };
  p[3] = { x: 0.5, y: (320 + mitad) / VIDEO.alto, z: 0 };
  return p;
}

describe('encuadre al inclinar la cabeza (A-175)', () => {
  it('una cara de tamaño normal está bien en cualquier paso', () => {
    for (const o of [FRENTE, ARRIBA, LADO]) expect(evaluarEncuadre(caraConAltura(0.85), VIDEO, VISOR, o)).toEqual({ ok: true, instruccion: null });
  });

  it('al inclinar hacia arriba la cara se ve más baja y ya no dice «Acércate» sin razón; de frente sí', () => {
    // Medida real de tu captura: la cara inclinada llegó a ≈ 0.45 del óvalo.
    const inclinada = caraConAltura(0.45);
    expect(evaluarEncuadre(inclinada, VIDEO, VISOR, FRENTE)).toEqual({ ok: false, instruccion: 'Acércate un poco más' });
    expect(evaluarEncuadre(inclinada, VIDEO, VISOR, ARRIBA)).toEqual({ ok: true, instruccion: null });
    expect(evaluarEncuadre(inclinada, VIDEO, VISOR, { tipo: 'vertical', sentido: 'abajo', base: 0.29 }).ok).toBe(true);
  });

  it('una cara de verdad lejos pide acercarse aunque esté inclinada, y una muy grande pide alejarse', () => {
    expect(evaluarEncuadre(caraConAltura(0.3), VIDEO, VISOR, ARRIBA)).toEqual({ ok: false, instruccion: 'Acércate un poco más' });
    for (const o of [FRENTE, ARRIBA]) expect(evaluarEncuadre(caraConAltura(1.2), VIDEO, VISOR, o)).toEqual({ ok: false, instruccion: 'Aléjate un poco' });
  });

  it('sin decir el paso se comporta como de frente (como antes)', () => {
    expect(evaluarEncuadre(caraConAltura(0.45), VIDEO, VISOR).instruccion).toBe('Acércate un poco más');
  });
});

describe('qué corrección se muestra (A-175)', () => {
  it('de frente manda el encuadre; en los pasos de giro o inclinación manda la postura', () => {
    expect(correccionPrincipal(FRENTE, 'Aléjate un poco', 'Mira de frente a la cámara')).toBe('Aléjate un poco');
    expect(correccionPrincipal(ARRIBA, 'Acércate un poco más', 'No tanto: inclina la cabeza un poco menos')).toBe('No tanto: inclina la cabeza un poco menos');
    expect(correccionPrincipal(LADO, 'Coloca tu cara dentro del óvalo', null)).toBe('Coloca tu cara dentro del óvalo');
    expect(correccionPrincipal(FRENTE, null, null)).toBeNull();
  });

  it('cada paso dice lo que pide y, ya bien puesto, «no te muevas» sin «mira al frente» donde no corresponde', () => {
    expect(textoDelPaso(FRENTE)).toBe('Mira de frente y centra tu cara');
    expect(textoDelPaso(ARRIBA)).toBe('Inclina la cabeza hacia arriba');
    expect(textoDelPaso({ tipo: 'vertical', sentido: 'abajo', base: null })).toBe('Baja un poco la cabeza');
    expect(textoDelPaso(LADO)).toBe('Gira la cabeza hacia la flecha');
    expect(textoQuieto(FRENTE)).toBe('No te muevas, mira al frente');
    for (const o of [ARRIBA, LADO]) expect(textoQuieto(o)).toBe('¡Así! No te muevas');
  });
});

describe('cuenta regresiva antes de la foto (A-175)', () => {
  it('muestra 2 y luego 1 durante los 2 segundos quieto, y nada si todavía no está listo', () => {
    expect(segundosRestantes(null, 5000, 2000)).toBeNull();
    expect(segundosRestantes(1000, 1000, 2000)).toBe(2);
    expect(segundosRestantes(1000, 1900, 2000)).toBe(2);
    expect(segundosRestantes(1000, 2100, 2000)).toBe(1);
    expect(segundosRestantes(1000, 2999, 2000)).toBe(1);
    expect(segundosRestantes(1000, 3500, 2000)).toBe(1);
  });
});
