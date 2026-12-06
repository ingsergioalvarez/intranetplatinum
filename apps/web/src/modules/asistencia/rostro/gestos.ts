import type { Punto } from './motor';

/**
 * Gesto al azar al marcar (DA-29): un video grabado no puede adivinar cuál se pedirá. Desde A-188 solo son movimientos de
 * cabeza fáciles (girar a un lado u otro, mirar arriba o abajo); sonreír, parpadear y abrir la boca se quitaron. Se miden con
 * los puntos de FaceMesh, relativos a las medidas normales de la persona (aprendidas mientras estaba quieta de frente), así
 * que no dependen de la distancia a la cámara.
 */
export const GESTOS = ['girar_izq', 'girar_der', 'mirar_arriba', 'asentir'] as const;
export type Gesto = (typeof GESTOS)[number];

export const TEXTO_GESTO: Record<Gesto, string> = {
  girar_izq: 'Gira la cabeza hacia la flecha',
  girar_der: 'Gira la cabeza hacia la flecha',
  mirar_arriba: 'Inclina la cabeza hacia arriba',
  asentir: 'Baja la cabeza',
};

const ULTIMO = 'asistencia.ultimoGesto';

/** Sortea un gesto distinto de los de `evitar` y del de la marca anterior (guardado en el celular). */
export function sortearGesto(evitar: Gesto[] = []): Gesto {
  let ultimo: string | null = null;
  try {
    ultimo = localStorage.getItem(ULTIMO);
  } catch {
    // Sin almacenamiento (modo privado): solo se evita repetir dentro de esta marca.
  }
  const opciones = GESTOS.filter((g) => g !== ultimo && !evitar.includes(g));
  const gesto = opciones[Math.floor(Math.random() * opciones.length)];
  try {
    localStorage.setItem(ULTIMO, gesto);
  } catch {
    // Igual que arriba.
  }
  return gesto;
}

/** Medidas del rostro relativas a su propio tamaño. */
export interface Medidas {
  /** Desplazamiento horizontal de la nariz respecto al centro de los ojos (+ = gira a su izquierda). */
  giro: number;
  /** Altura de la nariz entre ojos y barbilla (baja al mirar arriba, sube al bajar la cabeza). */
  cabeceo: number;
}

export function medidasRostro(p: Punto[], w: number, h: number): Medidas {
  const px = (i: number) => ({ x: p[i].x * w, y: p[i].y * h });
  const d = (a: number, b: number) => Math.hypot(px(a).x - px(b).x, px(a).y - px(b).y);
  const ojos = d(33, 263) || 1;
  const centroOjos = { x: (px(33).x + px(263).x) / 2, y: (px(33).y + px(263).y) / 2 };
  const nariz = px(1);
  const barbilla = px(152);
  return {
    giro: (nariz.x - centroOjos.x) / ojos,
    cabeceo: (nariz.y - centroOjos.y) / (barbilla.y - centroOjos.y || 1),
  };
}

/** Promedio móvil de las medidas normales (mientras la persona está quieta de frente). */
export function mezclarMedidas(base: Medidas | null, m: Medidas): Medidas {
  if (!base) return m;
  return {
    giro: base.giro * 0.8 + m.giro * 0.2,
    cabeceo: base.cabeceo * 0.8 + m.cabeceo * 0.2,
  };
}

/** Si se atora este tiempo con el gesto, sale una ayuda suave (no hay límite de tiempo ni incidencia; A-191). */
export const AYUDA_GESTO_MS = 10_000;

export const AYUDA_GESTO: Record<Gesto, string> = {
  girar_izq: 'Gira un poco más hacia la flecha',
  girar_der: 'Gira un poco más hacia la flecha',
  mirar_arriba: 'Inclina un poco más la cabeza hacia arriba',
  asentir: 'Baja un poco más la cabeza',
};

/** Cuadros seguidos con el gesto hecho para darlo por bueno (evita falsos por ruido). */
const CUADROS_SEGUIDOS = 2;

/**
 * Detecta un gesto. `actualizar` devuelve true cuando ya hizo el movimiento y regresó a la posición normal, para que la foto
 * salga de frente.
 */
export class DetectorGesto {
  private seguidos = 0;
  private hecho = false;

  constructor(
    readonly gesto: Gesto,
    private readonly base: Medidas,
  ) {}

  /** Ya hizo el movimiento y falta regresar al frente. */
  get regresando() {
    return this.hecho;
  }

  actualizar(p: Punto[], w: number, h: number): boolean {
    const m = medidasRostro(p, w, h);
    const b = this.base;
    const giro = m.giro - b.giro;
    const cabeceo = m.cabeceo / (b.cabeceo || 1);
    const [logrado, normal] = (
      {
        girar_izq: [giro > 0.17, Math.abs(giro) < 0.09],
        girar_der: [giro < -0.17, Math.abs(giro) < 0.09],
        mirar_arriba: [cabeceo < 0.86, Math.abs(cabeceo - 1) < 0.08],
        asentir: [cabeceo > 1.14, Math.abs(cabeceo - 1) < 0.08],
      } satisfies Record<Gesto, [boolean, boolean]>
    )[this.gesto];

    if (!this.hecho) {
      this.seguidos = logrado ? this.seguidos + 1 : 0;
      if (this.seguidos >= CUADROS_SEGUIDOS) this.hecho = true;
      return false;
    }
    return normal;
  }
}
