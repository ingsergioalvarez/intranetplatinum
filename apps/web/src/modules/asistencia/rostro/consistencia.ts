// Revisar que las fotos del registro de rostro sean de la misma persona (A-176, A-184). Sin dependencias de pantalla para poder probarlo.

import { distanciaRostro, fotosFueraDelGrupo } from '@platinum/shared';

export interface FotoDistinta {
  /** Posición de la foto (desde 0, en el orden en que se tomó). */
  indice: number;
  /** Siempre `distinta`: no se parece a ninguna de las otras (otra luz, otra persona, foto movida). */
  motivo: 'distinta';
}

/** Distancia entre dos vectores faciales (menos es más parecido). */
export const distanciaEntre = (a: number[], b: number[]): number => distanciaRostro(a, b);

/**
 * Qué fotos del registro salieron distintas a las demás, para pedir repetir solo esas: justo las que el servidor rechazaría por no
 * ser de la misma persona (`fotosFueraDelGrupo`, la regla compartida, A-184). Con menos de 3 fotos no se juzga. Ya no se avisa de
 * lentes mezclados (la cámara los adivina mal y a la persona no se le pregunta nada, A-186).
 */
export function fotosDistintas(capturas: { descriptor: number[] | null }[]): FotoDistinta[] {
  if (capturas.length < 3) return [];
  return fotosFueraDelGrupo(capturas.map((c) => c.descriptor)).map((indice) => ({ indice, motivo: 'distinta' as const }));
}

/** Por qué una foto salió distinta, en una frase (A-176, A-182). */
export function textoDistinta(_d: FotoDistinta): string {
  return 'Salió distinta a las demás (otra luz, postura o persona)';
}
