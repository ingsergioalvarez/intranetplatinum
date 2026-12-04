import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CarFront, TriangleAlert } from 'lucide-react';
import { Button, Spinner } from '../../components/ui';
import { ApiError, api } from '../../core/api';

/**
 * Entrar al Escáner PDR con la sesión de Platinum (A-171). Pide a la API un pase firmado de un minuto y manda al navegador a
 * Escáner, que lo comprueba y abre la sesión sin pedir otra contraseña. La misma pantalla atiende el botón «Entrar con
 * Platinum» del login de Escáner (`/escaner?destino=app|panel`): si no hay sesión, pide entrar y regresa aquí.
 */
export function EscanerEntrarPage() {
  const [params] = useSearchParams();
  const destino = params.get('destino');
  // El pase se pide una sola vez aunque React monte la pantalla dos veces.
  const pedido = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (pedido.current) return;
    pedido.current = true;
    const query = destino === 'app' || destino === 'panel' ? `?destino=${destino}` : '';
    api
      .get<{ url: string }>(`/escaner/pase${query}`)
      .then((r) => window.location.assign(r.url))
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 403) setError('No tienes acceso al Escáner PDR. Pídeselo a un administrador.');
        else if (e instanceof ApiError && e.code === 'ESCANER_NO_CONFIGURADO') setError('El acceso al Escáner PDR aún no está configurado. Avisa a un administrador.');
        else setError(e instanceof Error ? e.message : 'No se pudo entrar al Escáner PDR');
      });
  }, [destino]);

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-4 py-16 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand-700">
        <CarFront className="size-9" aria-hidden />
      </span>
      <h1 className="text-xl font-bold text-slate-900">Escáner PDR</h1>
      {error ? (
        <>
          <p role="alert" className="flex gap-2 rounded-lg bg-red-50 p-3 text-left text-sm text-red-700">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
          </p>
          <Button variant="secondary" onClick={() => window.history.back()}>
            Regresar
          </Button>
        </>
      ) : (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <Spinner className="size-4 text-brand-600" /> Entrando con tu sesión de Platinum…
        </p>
      )}
    </div>
  );
}
