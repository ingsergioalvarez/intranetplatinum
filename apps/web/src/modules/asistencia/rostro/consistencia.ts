// Revisar que las fotos del registro de rostro sean consistentes entre sí (A-176). Sin dependencias de pantalla para poder probarlo.

/**
 * Una foto cuyo vector queda más lejos que esto de TODAS las demás de la misma persona salió claramente distinta (otra luz, otra
 * condición o hasta otra persona). Fotos de la misma persona en otros ángulos quedan cerca de al menos una de las demás.
 */
export const DISTANCIA_FOTO_DISTINTA = 0.62;

export interface FotoDistinta {
  /** Posición de la foto (desde 0, en el orden en que se tomó). */
  indice: number;
  /** `lentes`: salió con (o sin) lentes y las demás no; `distinta`: no se parece a ninguna de las otras. */
  motivo: 'lentes' | 'distinta';
  /** Para `lentes`: si esta foto salió con lentes y las demás sin ellos (o al revés). */
  conLentes?: boolean;
}

/** Distancia entre dos vectores faciales (menos es más parecido). */
export function distanciaEntre(a: number[], b: number[]): number {
  let suma = 0;
  for (let i = 0; i < a.length; i++) suma += (a[i] - b[i]) ** 2;
  return Math.sqrt(suma);
}

/**
 * Qué fotos del registro salieron distintas a las demás (A-176), para pedir repetir solo esas. Primero los lentes: todas con o todas
 * sin ellos (si se mezclan, sale la minoría; en empate, las que no son como la primera foto); luego las que no se parecen a ninguna
 * de las otras. Con menos de 3 fotos no se juzga la semejanza.
 */
export function fotosDistintas(capturas: { descriptor: number[] | null; conLentes: boolean }[]): FotoDistinta[] {
  const out: FotoDistinta[] = [];
  const con = capturas.flatMap((c, i) => (c.conLentes ? [i] : []));
  const sin = capturas.flatMap((c, i) => (c.conLentes ? [] : [i]));
  if (con.length > 0 && sin.length > 0) {
    const minoria = con.length === sin.length ? (capturas[0].conLentes ? sin : con) : con.length < sin.length ? con : sin;
    for (const indice of minoria) out.push({ indice, motivo: 'lentes', conLentes: capturas[indice].conLentes });
  }
  if (capturas.length >= 3) {
    capturas.forEach((c, i) => {
      if (!c.descriptor || out.some((o) => o.indice === i)) return;
      const otras = capturas.flatMap((o, j) => (j !== i && o.descriptor ? [distanciaEntre(c.descriptor!, o.descriptor)] : []));
      if (otras.length >= 2 && Math.min(...otras) > DISTANCIA_FOTO_DISTINTA) out.push({ indice: i, motivo: 'distinta' });
    });
  }
  return out.sort((a, b) => a.indice - b.indice);
}

/** Por qué una foto salió distinta, en una frase (A-176, A-182). */
export function textoDistinta(d: FotoDistinta): string {
  return d.motivo === 'lentes'
    ? `Salió ${d.conLentes ? 'con' : 'sin'} lentes y las demás ${d.conLentes ? 'sin' : 'con'} ellos`
    : 'Salió distinta a las demás (luz o postura)';
}
