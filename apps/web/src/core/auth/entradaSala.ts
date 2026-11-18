/**
 * Aviso de la sala del C2 (A-99): al iniciar sesión con la cuenta del C2 se le dice que la pantalla sonará con cada
 * SOS. Se pide en el login y se consume una sola vez, así que recargar la página no lo repite.
 */
const CLAVE = 'c2.entrada.sala';

export function marcarEntradaSala() {
  try {
    sessionStorage.setItem(CLAVE, '1');
  } catch {
    // Sin almacenamiento: simplemente no se muestra el aviso.
  }
}

/** ¿Acaba de iniciar sesión? Devuelve true una sola vez. */
export function consumirEntradaSala(): boolean {
  try {
    const hay = sessionStorage.getItem(CLAVE) === '1';
    if (hay) sessionStorage.removeItem(CLAVE);
    return hay;
  } catch {
    return false;
  }
}
