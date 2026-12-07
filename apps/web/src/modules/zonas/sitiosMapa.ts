import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { sitiosService } from '../clientes/clientes.service';

/**
 * Los sitios reales en los mapas del sistema (A-217): se piden una vez (RH y administrador, todos; el supervisor, solo los suyos). Si
 * la carga falla (sin conexión o sin permiso), el mapa funciona como antes y no muestra ningún error.
 */
export function useSitiosMapa(activo = true) {
  return useQuery({
    queryKey: sitiosService.keys.mapa,
    queryFn: sitiosService.mapa,
    enabled: activo,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

const LLAVE = 'platinum-mapa-sitios';

/** «Mostrar sitios»: encendido de partida; la elección de cada persona se recuerda en su navegador (si se puede). */
export function useMostrarSitios(): [boolean, (valor: boolean) => void] {
  const [ver, setVer] = useState(() => {
    try {
      return localStorage.getItem(LLAVE) !== '0';
    } catch {
      return true;
    }
  });
  const cambiar = useCallback((valor: boolean) => {
    setVer(valor);
    try {
      localStorage.setItem(LLAVE, valor ? '1' : '0');
    } catch {
      /* sin almacenamiento: vale para esta sesión */
    }
  }, []);
  return [ver, cambiar];
}
