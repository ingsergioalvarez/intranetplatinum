// Revisar que las fotos del registro de rostro sean consistentes entre sí (A-176). Sin dependencias de pantalla para poder probarlo.

import { distanciaRostro, fotosFueraDelGrupo } from '@platinum/shared';

export interface FotoDistinta {
  /** Posición de la foto (desde 0, en el orden en que se tomó). */
  indice: number;
  /** `lentes`: salió con (o sin) lentes y las demás no; `distinta`: no se parece a ninguna de las otras. */
  motivo: 'lentes' | 'distinta';
  /** Para `lentes`: si esta foto salió con lentes y las demás sin ellos (o al revés). */
  conLentes?: boolean;
}

/** Distancia entre dos vectores faciales (menos es más parecido). */
export const distanciaEntre = (a: number[], b: number[]): number => distanciaRostro(a, b);

/**
 * Qué fotos del registro salieron distintas a las demás (A-176), para pedir repetir solo esas. Primero los lentes: todas con o todas
 * sin ellos (si se mezclan, sale la minoría; en empate, las que no son como la primera foto); luego las que el servidor
 * rechazaría por no ser de la misma persona (`fotosFueraDelGrupo`, la regla compartida, A-184). Con menos de 3 fotos no se juzga
 * la semejanza.
 */
export function fotosDistintas(capturas: { descriptor: number[] | null; conLentes: boolean }[]): FotoDistinta[] {
  const out: FotoDistinta[] = [];
  const con = capturas.flatMap((c, i) => (c.conLentes ? [i] : []));
  const sin = capturas.flatMap((c, i) => (c.conLentes ? [] : [i]));
  if (con.length > 0 && sin.length > 0) {
    const minoria = con.length === sin.length ? (capturas[0].conLentes ? sin : con) : con.length < sin.length ? con : sin;
    for (const indice of minoria) out.push({ indice, motivo: 'lentes', conLentes: capturas[indice].conLentes });
  }
  // La misma regla y el mismo límite que usa el servidor al recibir las fotos (A-184): enlazadas en cadena por fotos cercanas.
  if (capturas.length >= 3) {
    for (const i of fotosFueraDelGrupo(capturas.map((c) => c.descriptor))) {
      if (!out.some((o) => o.indice === i)) out.push({ indice: i, motivo: 'distinta' });
    }
  }
  return out.sort((a, b) => a.indice - b.indice);
}

/** Por qué una foto salió distinta, en una frase (A-176, A-182). */
export function textoDistinta(d: FotoDistinta): string {
  return d.motivo === 'lentes'
    ? `Salió ${d.conLentes ? 'con' : 'sin'} lentes y las demás ${d.conLentes ? 'sin' : 'con'} ellos`
    : 'Salió distinta a las demás (luz o postura)';
}
