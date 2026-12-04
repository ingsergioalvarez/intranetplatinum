// Genera el par de llaves para entrar al Escáner PDR con la sesión de Platinum (A-171).
//
//   node deploy/generar-llave-escaner.mjs
//
// Imprime DOS cosas, separadas:
//   1) la llave PÚBLICA (varias líneas): se pega en Escáner PDR, pestaña «Acceso» del cliente Platinum.
//   2) la línea de la llave PRIVADA: se pone en el archivo .env del servidor de Platinum. NO se comparte ni se sube a git.
//
// Se corre una sola vez. Si se vuelve a correr, hay que cambiar las dos llaves (la pública en Escáner, la privada en Platinum).
import { generateKeyPairSync } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const publica = publicKey.export({ type: 'spki', format: 'pem' }).toString().trim();
const privada = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().trim();

console.log('\n=== 1) LLAVE PÚBLICA (pegar en Escáner PDR → cliente Platinum → pestaña Acceso) ===\n');
console.log(publica);
console.log('\n=== 2) LLAVE PRIVADA (poner en el .env del servidor de Platinum; NO compartir) ===\n');
console.log(`ESCANER_SSO_PRIVATE_KEY="${privada.replace(/\r?\n/g, '\\n')}"`);
console.log('');
