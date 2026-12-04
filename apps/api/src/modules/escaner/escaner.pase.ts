import { createPrivateKey, randomUUID, sign } from 'node:crypto';
import { PERMISOS } from '@platinum/shared';

/**
 * Pase de entrada al Escáner PDR (A-171). Platinum lo firma con su llave PRIVADA y Escáner lo comprueba con la pública; el
 * contrato completo está en `AVANCES-acceso-sso.md` del proyecto Escáner PDR.
 *
 *   v1.<payload en base64url>.<firma en base64url>
 *   firma = Ed25519 sobre  "escaner-pdr-pase-v1." + <payload en base64url>
 */
const PREFIJO_FIRMA = 'escaner-pdr-pase-v1.';
/** Un pase vale un minuto (Escáner no acepta más de 120 s). */
export const VIGENCIA_PASE_S = 60;

export type NivelEscaner = 'inspector' | 'admin';

export interface DatosPase {
  /** Su número en Platinum. */
  sub: string;
  /** Nombre completo tal como se mostrará en Escáner. */
  name: string;
  email: string;
  nivel: NivelEscaner;
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/** La llave puede venir con los saltos de línea escritos como `\n` (así se guarda en un .env). */
export function leerLlavePrivada(pem: string) {
  return createPrivateKey(pem.trim().replace(/\\n/g, '\n'));
}

/**
 * El nivel que le toca en Escáner según sus permisos: administrar (panel y app) manda sobre inspeccionar (solo la app). Sin
 * ninguno de los dos, null: no entra. El super administrador de Platinum no se vuelve superadmin de Escáner: como mucho, es
 * administrador del cliente Platinum.
 */
export function nivelEscaner(tiene: (permiso: string) => boolean): NivelEscaner | null {
  if (tiene(PERMISOS.ESCANER_ADMINISTRAR)) return 'admin';
  if (tiene(PERMISOS.ESCANER_INSPECCIONAR)) return 'inspector';
  return null;
}

export function firmarPase(llavePrivadaPem: string, issuer: string, datos: DatosPase, ahoraMs = Date.now()): string {
  const iat = Math.floor(ahoraMs / 1000);
  const payload = b64url(JSON.stringify({ iss: issuer, ...datos, iat, exp: iat + VIGENCIA_PASE_S, jti: randomUUID() }));
  const firma = sign(null, Buffer.from(PREFIJO_FIRMA + payload), leerLlavePrivada(llavePrivadaPem));
  return `v1.${payload}.${b64url(firma)}`;
}
