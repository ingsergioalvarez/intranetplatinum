import { describe, expect, it } from 'vitest';
import { DISTANCIA_MISMA_PERSONA, fotosFueraDelGrupo } from '@platinum/shared';
import { distanciaEntre, fotosDistintas, textoDistinta } from '../../web/src/modules/asistencia/rostro/consistencia';
import { AYUDA_GESTO, AYUDA_GESTO_MS, DetectorGesto, GESTOS, medidasRostro, TEXTO_GESTO } from '../../web/src/modules/asistencia/rostro/gestos';
import {
  correccionPrincipal,
  evaluarEncuadre,
  mensajeCorreccion,
  type Lectura,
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

describe('las fotos del registro deben ser de la misma persona; ya no se pregunta ni se avisa de lentes (A-176, A-186)', () => {
  // Vector de 128 valores iguales: dos de ellos quedan a 11.3 × la diferencia (cerca: ≤ 0.2; lejos: > 1).
  const v = (x: number) => Array.from({ length: 128 }, () => x);
  const foto = (x: number) => ({ descriptor: v(x) });
  const iguales = [foto(0.1), foto(0.105), foto(0.11), foto(0.115), foto(0.12)];

  it('midiendo la distancia', () => {
    expect(distanciaEntre(v(0.1), v(0.1))).toBe(0);
    expect(distanciaEntre(v(0.1), v(0.2))).toBeCloseTo(Math.sqrt(128) * 0.1, 5);
  });

  it('cinco fotos parecidas no piden repetir nada', () => {
    expect(fotosDistintas(iguales)).toEqual([]);
    expect(fotosDistintas([])).toEqual([]);
  });

  it('una foto que no se parece a ninguna de las otras se pide repetir', () => {
    const fotos = [...iguales.slice(0, 4), foto(0.3)];
    expect(fotosDistintas(fotos)).toEqual([{ indice: 4, motivo: 'distinta' }]);
  });

  it('una foto en otro ángulo pero cerca de alguna de las otras no cuenta como distinta', () => {
    // Cadena de fotos: cada una cerca de la anterior aunque la primera y la última queden lejos entre sí.
    const cadena = [foto(0.1), foto(0.14), foto(0.18), foto(0.22), foto(0.26)];
    expect(distanciaEntre(cadena[0].descriptor, cadena[4].descriptor)).toBeGreaterThan(1.5);
    expect(fotosDistintas(cadena)).toEqual([]);
  });

  it('con menos de 3 fotos no se juzga y con vectores faltantes no se rompe', () => {
    expect(fotosDistintas([foto(0.1), foto(0.5)])).toEqual([]);
    expect(fotosDistintas([{ descriptor: null }, foto(0.1), foto(0.1)])).toEqual([]);
  });

  it('con lentes o sin ellos, mientras las fotos se parezcan, no hay aviso (los lentes no se adivinan ni se preguntan)', () => {
    // Antes (A-176) se avisaba de lentes mezclados; la cámara los adivinaba mal y la persona no debe contestar nada.
    const mezcla = [{ descriptor: v(0.1), conLentes: true }, ...iguales.slice(1).map((f) => ({ ...f, conLentes: false }))];
    expect(fotosDistintas(mezcla)).toEqual([]);
  });

  it('dice por qué salió distinta la foto, para la pantalla de revisión', () => {
    expect(textoDistinta({ indice: 4, motivo: 'distinta' })).toBe('Salió distinta a las demás (otra luz, postura o persona)');
  });
});

describe('una sola regla de «misma persona» en la pantalla y en el servidor (A-184)', () => {
  const v = (x: number) => Array.from({ length: 128 }, () => x);

  it('el límite es 0.6 y vive en un solo lugar', () => {
    expect(DISTANCIA_MISMA_PERSONA).toBe(0.6);
  });

  it('fotos enlazadas en cadena forman un solo grupo aunque las de las puntas queden lejos', () => {
    const cadena = [v(0.5), v(0.54), v(0.58), v(0.62), v(0.66)];
    expect(distanciaEntre(cadena[0], cadena[4])).toBeGreaterThan(1.5);
    expect(fotosFueraDelGrupo(cadena)).toEqual([]);
  });

  it('una foto suelta o un grupo más chico quedan fuera; en empate gana el grupo de la primera foto', () => {
    expect(fotosFueraDelGrupo([v(0.5), v(0.51), v(0.49), v(0.25), v(0.5)])).toEqual([3]);
    expect(fotosFueraDelGrupo([v(0.5), v(0.51), v(0.49), v(0.25), v(0.26)])).toEqual([3, 4]);
    expect(fotosFueraDelGrupo([v(0.5), v(0.51), v(0.25), v(0.26)])).toEqual([2, 3]);
    expect(fotosFueraDelGrupo([v(0.25), v(0.26), v(0.5), v(0.51)])).toEqual([2, 3]);
  });

  it('sin vectores o con uno solo no hay nada que rechazar', () => {
    expect(fotosFueraDelGrupo([])).toEqual([]);
    expect(fotosFueraDelGrupo([v(0.5), null, v(0.5)])).toEqual([]);
  });

  it('lo que la pantalla marca como «distinta» es justo lo que rechazaría el servidor', () => {
    const fotos = [v(0.5), v(0.51), v(0.49), v(0.25), v(0.5)].map((d) => ({ descriptor: d }));
    const pantalla = fotosDistintas(fotos).filter((f) => f.motivo === 'distinta').map((f) => f.indice);
    expect(pantalla).toEqual(fotosFueraDelGrupo(fotos.map((f) => f.descriptor)));
  });

  it('dos grupos de fotos se pide repetir el más chico en la pantalla', () => {
    const fotos = [v(0.1), v(0.12), v(0.14), v(0.5), v(0.52)].map((d) => ({ descriptor: d }));
    expect(fotosDistintas(fotos)).toEqual([{ indice: 3, motivo: 'distinta' }, { indice: 4, motivo: 'distinta' }]);
  });
});

describe('el óvalo manda: una corrección a la vez y en orden (A-180)', () => {
  /** Una cara de la altura pedida, desplazada (sx, sy) píxeles del centro del óvalo, tal como se ve en pantalla (el video va en espejo). */
  function caraEnPantalla(alturaRelativa: number, sx: number, sy: number) {
    const base = caraConAltura(alturaRelativa);
    return base.map((p) => ({ ...p, x: p.x - sx / VIDEO.ancho, y: p.y + sy / VIDEO.alto }));
  }
  const bien: Lectura = { encuadre: null, luz: 'ok', obstruido: false, ojosBorrosos: false, telefono: null, postura: null };

  it('si la cara está fuera del óvalo dice hacia dónde moverse', () => {
    const dice = (sx: number, sy: number) => evaluarEncuadre(caraEnPantalla(0.85, sx, sy), VIDEO, VISOR).instruccion;
    expect(dice(120, 0)).toBe('Muévete un poco a la izquierda');
    expect(dice(-120, 0)).toBe('Muévete un poco a la derecha');
    expect(dice(0, 150)).toBe('Mueve tu cara un poco hacia arriba');
    expect(dice(0, -150)).toBe('Mueve tu cara un poco hacia abajo');
    expect(dice(120, 40)).toBe('Muévete un poco a la izquierda');
    expect(evaluarEncuadre(caraEnPantalla(0.85, 0, 0), VIDEO, VISOR)).toEqual({ ok: true, instruccion: null });
  });

  it('si está fuera pero casi centrada, o muy grande, no inventa una dirección', () => {
    expect(evaluarEncuadre(caraEnPantalla(1.2, 20, 0), VIDEO, VISOR).instruccion).toBe('Aléjate un poco');
  });

  it('el óvalo va primero: muy cerca ya no se confunde con una cara tapada', () => {
    // Antes, con la cara muy cerca salía «Quítate la gorra o retira la mano» y nunca llegaba el «Aléjate».
    expect(mensajeCorreccion({ ...bien, encuadre: 'Aléjate un poco', obstruido: true })).toBe('Aléjate un poco');
    expect(mensajeCorreccion({ ...bien, encuadre: 'Muévete un poco a la derecha', luz: 'oscuro', postura: 'Gira menos' })).toBe('Muévete un poco a la derecha');
  });

  it('luego la luz, lo que tapa la cara (mensaje general), los ojos, el teléfono y por último la postura', () => {
    expect(mensajeCorreccion({ ...bien, luz: 'oscuro', obstruido: true })).toBe('Hay poca luz: busca un lugar más iluminado');
    expect(mensajeCorreccion({ ...bien, luz: 'reflejo' })).toBe('Hay demasiado reflejo: aléjate de la ventana o la luz');
    expect(mensajeCorreccion({ ...bien, luz: 'cara_oscura' })).toBe('Tu cara se ve oscura: busca más luz o voltéate hacia la luz');
    expect(mensajeCorreccion({ ...bien, obstruido: true, ojosBorrosos: true, telefono: 'bajo' })).toBe('Algo tapa tu cara: despéjala');
    expect(mensajeCorreccion({ ...bien, ojosBorrosos: true, telefono: 'bajo' })).toBe('No se ven bien tus ojos: busca más luz');
    expect(mensajeCorreccion({ ...bien, telefono: 'bajo', postura: 'Gira menos' })).toBe('Sube el teléfono a la altura de tus ojos');
    expect(mensajeCorreccion({ ...bien, telefono: 'alto' })).toBe('Baja el teléfono a la altura de tus ojos');
    expect(mensajeCorreccion({ ...bien, postura: 'No tanto: inclina la cabeza un poco menos' })).toBe('No tanto: inclina la cabeza un poco menos');
  });

  it('con todo bien no hay corrección', () => {
    expect(mensajeCorreccion(bien)).toBeNull();
  });
});

/** Gestos del checador (A-188, A-191): solo movimientos de cabeza fáciles, sin tiempo límite. */
describe('gestos del checador', () => {
  /** Una cara de frente a 100 px entre ojos; `giro` desplaza la nariz (en distancias entre ojos) y `cabeceo` baja o sube la nariz. */
  const rostro = (giro = 0, cabeceo = 0.5) => {
    const p = Array.from({ length: 468 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    p[33] = { x: 0.45, y: 0.4, z: 0 };
    p[263] = { x: 0.55, y: 0.4, z: 0 };
    p[152] = { x: 0.5, y: 0.8, z: 0 };
    p[1] = { x: 0.5 + giro * 0.1, y: 0.4 + cabeceo * 0.4, z: 0 };
    return p;
  };
  const W = 1000;
  const H = 1000;
  const base = medidasRostro(rostro(), W, H);

  it('solo hay giros a un lado u otro, mirar arriba y bajar la cabeza', () => {
    expect([...GESTOS].sort()).toEqual(['asentir', 'girar_der', 'girar_izq', 'mirar_arriba']);
    for (const g of GESTOS) {
      expect(TEXTO_GESTO[g]).toBeTruthy();
      expect(AYUDA_GESTO[g]).toBeTruthy();
    }
    expect(AYUDA_GESTO_MS).toBe(10_000);
  });

  it('un giro moderado ya cuenta, y hay que regresar al frente para terminar', () => {
    const d = new DetectorGesto('girar_izq', base);
    expect(d.actualizar(rostro(0.2), W, H)).toBe(false);
    expect(d.actualizar(rostro(0.2), W, H)).toBe(false);
    expect(d.regresando).toBe(true);
    expect(d.actualizar(rostro(0.2), W, H)).toBe(false);
    expect(d.actualizar(rostro(0), W, H)).toBe(true);
  });

  it('un movimiento chico o hacia el otro lado no cuenta', () => {
    const d = new DetectorGesto('girar_izq', base);
    for (let i = 0; i < 5; i++) expect(d.actualizar(rostro(0.08), W, H)).toBe(false);
    for (let i = 0; i < 5; i++) expect(d.actualizar(rostro(-0.3), W, H)).toBe(false);
    expect(d.regresando).toBe(false);
  });

  it('mirar arriba y bajar la cabeza se detectan por la altura de la nariz', () => {
    const arriba = new DetectorGesto('mirar_arriba', base);
    arriba.actualizar(rostro(0, 0.38), W, H);
    arriba.actualizar(rostro(0, 0.38), W, H);
    expect(arriba.regresando).toBe(true);
    const abajo = new DetectorGesto('asentir', base);
    abajo.actualizar(rostro(0, 0.62), W, H);
    abajo.actualizar(rostro(0, 0.62), W, H);
    expect(abajo.regresando).toBe(true);
  });
});
