import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Siren, VolumeX, WifiOff } from 'lucide-react';
import { emergenciaSuena } from '@platinum/shared';
import { Button, Modal } from '../../components/ui';
import { consumirEntradaSala } from '../../core/auth/entradaSala';
import { emergenciasService } from '../emergencias/emergencias.service';
import { activarAudio, audioListo, detenerSirena, iniciarSirena, probarSirena } from '../emergencias/sirena';
import { useAhora } from './c2.estilos';

/** Cada cuánto se consultan los SOS; sigue consultando aunque la pestaña esté en segundo plano. */
const CONSULTA_MS = 8000;
/** Sin respuesta del servidor durante este tiempo, la franja se pone roja. */
const SIN_CONEXION_MS = 45_000;

/** Los SOS activos, consultados sin parar: lo usan el sonido y la franja de estado. */
function useSosActivos() {
  return useQuery({
    queryKey: emergenciasService.keys.activas,
    queryFn: () => emergenciasService.lista('activas'),
    refetchInterval: CONSULTA_MS,
    refetchIntervalInBackground: true,
  });
}

/**
 * La sala del C2 (A-99): para la cuenta del C2 el sonido está siempre armado y nadie puede apagarlo. Suena en cualquier
 * pantalla mientras haya un SOS sin ninguna respuesta y se calla solo con la primera (A-223): que supervisor o admin
 * lo reciban, o que el C2 anote «Estamos atendiendo» o cualquier cosa que hizo. El rojo sigue hasta que se cierre.
 * El navegador solo deja sonar después de un toque: iniciar sesión ya lo es; si la página se recarga sin que nadie la
 * toque, una puerta a pantalla completa pide el toque. También mantiene la pantalla encendida.
 */
export function SalaC2() {
  const activas = useSosActivos();
  const hay = (activas.data?.items ?? []).some(emergenciaSuena);
  const [listo, setListo] = useState(audioListo);
  const [fallo, setFallo] = useState(false);
  const [aviso, setAviso] = useState(consumirEntradaSala);

  // El navegador puede cambiar de opinión (o la persona toca otra parte): se revisa cada segundo.
  useEffect(() => {
    const id = setInterval(() => setListo(audioListo()), 1000);
    return () => clearInterval(id);
  }, []);

  // Suena (y vibra) mientras haya un SOS sin recibir.
  useEffect(() => {
    if (!hay || !listo) return;
    iniciarSirena();
    const reintento = setInterval(() => iniciarSirena(), 3000);
    const vibrar = setInterval(() => navigator.vibrate?.([400, 200, 400]), 2500);
    return () => {
      clearInterval(reintento);
      clearInterval(vibrar);
      detenerSirena();
    };
  }, [hay, listo]);

  // Pantalla siempre encendida mientras la sala esté lista.
  useEffect(() => {
    if (!listo || !navigator.wakeLock) return;
    let candado: WakeLockSentinel | null = null;
    let activo = true;
    const pedir = () => {
      navigator.wakeLock
        .request('screen')
        .then((c) => {
          if (activo) candado = c;
          else void c.release();
        })
        .catch(() => undefined);
    };
    pedir();
    const alVolver = () => document.visibilityState === 'visible' && pedir();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      activo = false;
      document.removeEventListener('visibilitychange', alVolver);
      void candado?.release();
    };
  }, [listo]);

  const activar = async () => {
    const ok = await activarAudio();
    setListo(ok);
    setFallo(!ok);
    // Un tono corto para comprobar el volumen; solo al entrar.
    if (ok) probarSirena(1000);
  };

  return (
    <>
      {!listo &&
        createPortal(
          <div role="alertdialog" aria-modal="true" aria-label="Activar la sala del C2" className="fixed inset-0 z-[90] grid place-items-center bg-brand-900 p-6 text-white">
            <div className="max-w-lg space-y-5 text-center">
              <VolumeX className="mx-auto size-16 text-amber-300" aria-hidden />
              <h2 className="text-3xl font-extrabold">Sala del C2 sin sonido</h2>
              <p className="text-lg text-brand-100">Toca el botón para activar el sonido. Sin esto, los SOS no sonarán en esta pantalla.</p>
              <Button className="h-16 w-full text-xl" onClick={() => void activar()}>
                <Siren className="size-6" aria-hidden /> Activar la sala
              </Button>
              {fallo && (
                <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900">
                  El navegador no dejó activar el sonido. Revisa que el sitio tenga permitido el sonido y vuelve a tocar.
                </p>
              )}
            </div>
          </div>,
          document.body,
        )}
      <Modal
        open={aviso && listo}
        onClose={() => setAviso(false)}
        title="Esta pantalla sonará con cada SOS"
        footer={<Button onClick={() => setAviso(false)}>Entendido</Button>}
      >
        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">
          <li>Déjala abierta y no cierres la sesión: así se oye cada SOS.</li>
          <li>El sonido no se puede apagar. Se calla solo cuando alguien responde: tú con «Estamos atendiendo» o «Registrar respuesta», o supervisor o admin al recibirlo. El SOS sigue en rojo hasta que se cierre.</li>
          <li>Si la página se recarga, tendrás que tocar la pantalla una vez para volver a activar el sonido.</li>
        </ul>
      </Modal>
    </>
  );
}

/** Franja de estado de la sala: verde y discreta si todo va bien; roja y grande si se pierde la conexión. Sin sonidos. */
export function EstadoSala() {
  const activas = useSosActivos();
  const ahora = useAhora(5000);
  const ultima = activas.dataUpdatedAt;
  const caida = ultima > 0 ? ahora - ultima > SIN_CONEXION_MS : activas.isError;

  if (caida) {
    return (
      <div role="alert" className="sticky top-0 z-40 -mx-4 mb-4 flex items-center gap-4 bg-red-700 px-6 py-5 text-white shadow-lg md:-mx-8">
        <WifiOff className="size-10 shrink-0" aria-hidden />
        <div>
          <p className="text-2xl font-extrabold">SIN CONEXIÓN CON EL SERVIDOR</p>
          <p className="text-base font-medium">No se recibirán SOS en esta pantalla. Reintentando…</p>
        </div>
      </div>
    );
  }
  return (
    <p className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-emerald-700">
      <span className="size-2 rounded-full bg-emerald-500" aria-hidden /> Sala activa
      {ultima > 0 && <span className="font-normal text-slate-400">· actualizada a las {new Date(ultima).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>}
    </p>
  );
}
