import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, TriangleAlert, X } from 'lucide-react';
import { Button } from '../../components/ui';
import { horaEstimada } from '../../core/offline/reloj';

/** Cómo salió la foto: de la cámara en vivo de la app, o de la del celular (respaldo si no se pudo abrir). */
export type FotoOrigen = 'app' | 'sistema';

interface Props {
  /** Qué se está fotografiando (se imprime en la foto). */
  sitio: string;
  /** Dónde está ahora (se imprime en la foto); sin ubicación se imprime «Sin ubicación». */
  ubicacion: { lat: number; lng: number; precisionM?: number } | null;
  onFoto: (foto: File, origen: FotoOrigen) => void;
  onCerrar: () => void;
}

const LADO_MAXIMO = 1600;

const formatoFechaHora = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/** Las líneas que se imprimen en la foto: sitio, fecha y hora, y coordenadas. */
function lineasDeSello(sitio: string, ubicacion: Props['ubicacion'], cuando: Date): string[] {
  return [
    sitio,
    formatoFechaHora.format(cuando).replace(',', ''),
    ubicacion ? `${ubicacion.lat.toFixed(5)}, ${ubicacion.lng.toFixed(5)}${ubicacion.precisionM !== undefined ? ` (±${Math.round(ubicacion.precisionM)} m)` : ''}` : 'Sin ubicación',
  ];
}

/** Dibuja las líneas en una franja al pie de la imagen: quedan dentro de la foto, no como dato aparte. */
function imprimirSello(ctx: CanvasRenderingContext2D, ancho: number, alto: number, lineas: string[]) {
  const tam = Math.max(16, Math.round(ancho / 34));
  const margen = Math.round(tam * 0.6);
  const franja = lineas.length * tam * 1.3 + margen * 2;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  ctx.fillRect(0, alto - franja, ancho, franja);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${tam}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  lineas.forEach((l, i) => ctx.fillText(l, margen, alto - franja + margen + i * tam * 1.3, ancho - margen * 2));
}

/**
 * Cámara propia de la app (A-162): la foto solo se toma en vivo (no se puede elegir de la galería) y se le imprime el sitio, la
 * fecha y hora y las coordenadas. Funciona sin internet. Si el navegador no deja abrir la cámara, ofrece la del celular como
 * respaldo; esa foto se marca con otro origen y el jefe ve la advertencia.
 */
export function CamaraRuta({ sitio, ubicacion, onFoto, onCerrar }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const respaldo = useRef<HTMLInputElement>(null);
  const [lista, setLista] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [ahora, setAhora] = useState(() => horaEstimada());
  // La ubicación más reciente para sellar la foto (cambia mientras la cámara está abierta).
  const ubicacionActual = useRef(ubicacion);
  ubicacionActual.current = ubicacion;

  const apagar = useCallback(() => {
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
  }, []);

  useEffect(() => {
    let vivo = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setFallo('Este navegador no deja abrir la cámara dentro de la app.');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => {
        if (!vivo) return s.getTracks().forEach((t) => t.stop());
        flujo.current = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => undefined);
        }
      })
      .catch((e: unknown) => {
        const nombre = e instanceof DOMException ? e.name : '';
        setFallo(nombre === 'NotAllowedError' ? 'No diste permiso para usar la cámara. Actívalo en los permisos del navegador.' : 'No se pudo abrir la cámara.');
      });
    return () => {
      vivo = false;
      apagar();
    };
  }, [apagar]);

  // El reloj de la vista previa corre solo para que el jefe vea la misma hora que se imprime.
  useEffect(() => {
    const t = setInterval(() => setAhora(horaEstimada()), 1000);
    return () => clearInterval(t);
  }, []);

  const tomar = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const escala = Math.min(1, LADO_MAXIMO / Math.max(v.videoWidth, v.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(v.videoWidth * escala);
    canvas.height = Math.round(v.videoHeight * escala);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    imprimirSello(ctx, canvas.width, canvas.height, lineasDeSello(sitio, ubicacionActual.current, horaEstimada()));
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        apagar();
        onFoto(new File([blob], 'sitio.jpg', { type: 'image/jpeg', lastModified: Date.now() }), 'app');
      },
      'image/jpeg',
      0.85,
    );
  };

  const lineas = lineasDeSello(sitio, ubicacion, ahora);

  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label="Cámara">
      <div className="flex items-center gap-2 px-4 py-3 pt-safe">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">Foto de {sitio}</p>
        <button type="button" aria-label="Cerrar la cámara" className="rounded-full p-2 hover:bg-white/10" onClick={onCerrar}>
          <X className="size-6" aria-hidden />
        </button>
      </div>

      {fallo ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <TriangleAlert className="size-10 text-amber-400" aria-hidden />
          <p className="text-sm">{fallo}</p>
          <p className="text-xs text-slate-300">Puedes usar la cámara del celular, pero el jefe verá que la foto no salió de la app.</p>
          <Button onClick={() => respaldo.current?.click()}>Usar la cámara del celular</Button>
          <Button variant="secondary" onClick={onCerrar}>
            Cancelar
          </Button>
          <input
            ref={respaldo}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            aria-hidden
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onFoto(f, 'sistema');
            }}
          />
        </div>
      ) : (
        <>
          <div className="relative flex-1 overflow-hidden">
            <video ref={video} className="absolute inset-0 size-full object-cover" playsInline muted autoPlay onLoadedMetadata={() => setLista(true)} />
            <div className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-xs font-semibold leading-snug" aria-hidden>
              {lineas.map((l) => (
                <p key={l} className="truncate">
                  {l}
                </p>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-center px-4 py-5 pb-safe">
            <button
              type="button"
              aria-label="Tomar foto"
              disabled={!lista}
              onClick={tomar}
              className="grid size-16 place-items-center rounded-full border-4 border-white bg-white/20 disabled:opacity-40"
            >
              <Camera className="size-7" aria-hidden />
            </button>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
