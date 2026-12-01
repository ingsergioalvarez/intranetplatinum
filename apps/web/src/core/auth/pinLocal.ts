/**
 * PIN que se comprueba en el celular (A-157), para entrar sin internet.
 *
 * El servidor guarda el PIN de cada celular codificado y es quien lo revisa cuando hay señal. Para poder revisarlo sin
 * señal, el celular guarda además su propia copia codificada (PBKDF2 con sal): se calcula al crear el PIN o al escribirlo
 * una vez con internet, y nunca se guarda el PIN tal cual. Solo sirve para comparar lo que la persona escribe.
 */
export interface VerificadorPin {
  /** Sal aleatoria, en hexadecimal. */
  sal: string;
  /** PBKDF2-SHA256 del PIN con esa sal, en hexadecimal. */
  hash: string;
}

const ITERACIONES = 150_000;

const aHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const deHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));

async function derivar(pin: string, sal: Uint8Array): Promise<string> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal as BufferSource, iterations: ITERACIONES },
    base,
    256,
  );
  return aHex(new Uint8Array(bits));
}

/** Copia codificada del PIN, o null si este navegador no puede calcularla (sin ella no hay entrada sin internet). */
export async function crearVerificador(pin: string): Promise<VerificadorPin | null> {
  try {
    const sal = crypto.getRandomValues(new Uint8Array(16));
    return { sal: aHex(sal), hash: await derivar(pin, sal) };
  } catch {
    return null;
  }
}

/** ¿Este PIN coincide con la copia guardada? */
export async function verificarPin(pin: string, verificador: VerificadorPin): Promise<boolean> {
  try {
    const hash = await derivar(pin, deHex(verificador.sal));
    // Misma longitud siempre (hex de 256 bits); la comparación recorre todo para no delatar dónde difiere.
    let dif = hash.length ^ verificador.hash.length;
    for (let i = 0; i < hash.length; i++) dif |= hash.charCodeAt(i) ^ (verificador.hash.charCodeAt(i) || 0);
    return dif === 0;
  } catch {
    return false;
  }
}

/** ¿Este navegador puede calcular la copia del PIN? Necesita contexto seguro (HTTPS); sin él no se exige. */
export const puedeVerificarPin = () => typeof crypto !== 'undefined' && !!crypto.subtle;
