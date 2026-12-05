import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleCheck, RotateCcw, ScanFace, TriangleAlert } from 'lucide-react';
import { MUESTRAS_ROSTRO_MAX, MUESTRAS_ROSTRO_MIN } from '@platinum/shared';
import { Button, cn, toast } from '../../../components/ui';
import { EscanerRostro, type Captura } from './EscanerRostro';
import { fotosDistintas, textoDistinta } from './consistencia';
import { RevisionFotos } from './RevisionFotos';
import { PASOS_REGISTRO } from './registro';

/**
 * Toma de las fotos del registro de rostro a pantalla completa (guía por ángulo, miniaturas y
 * "Guardar"). La usan el supervisor (en persona) y el guardia (autoregistro). Cada foto se toma
 * automáticamente al sostener la pose dentro del óvalo (prueba de vida por giros 3D).
 */
export function CapturaRegistro({
  titulo,
  onCerrar,
  onGuardar,
  guardando,
  textoGuardar = 'Guardar rostro',
  aviso,
  textoAyuda,
}: {
  titulo: string;
  onCerrar: () => void;
  onGuardar: (capturas: Captura[]) => void;
  guardando: boolean;
  textoGuardar?: string;
  /** Nota en el panel (p. ej. motivo de un rechazo anterior). */
  aviso?: ReactNode;
  /** Qué se dice a los 30 s sin lograr una foto (A-181); por omisión, para quien se registra a sí mismo. */
  textoAyuda?: string;
}) {
  const [capturas, setCapturas] = useState<Captura[]>([]);
  /** Foto que se está repitiendo (posición desde 0) porque salió distinta a las demás (A-176). */
  const [repetir, setRepetir] = useState<number | null>(null);
  /** Pantalla de revisión de las fotos antes de enviar (A-182); con las 5 fotos se abre sola. */
  const [revisando, setRevisando] = useState(false);
  const urls = useRef<string[]>([]);

  // Libera las vistas previas al cerrar.
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const limpiar = () => {
    capturas.forEach((c) => URL.revokeObjectURL(c.url));
    setCapturas([]);
    setRepetir(null);
    setRevisando(false);
  };

  const onCaptura = (c: Captura) => {
    if (!c.descriptor) {
      URL.revokeObjectURL(c.url);
      toast.warning('No se pudo leer el rostro. Intenta de nuevo.');
      return;
    }
    urls.current.push(c.url);
    if (repetir !== null) {
      // Se repite una sola foto: reemplaza a la que salió distinta y las demás se quedan.
      const vieja = capturas[repetir];
      if (vieja) URL.revokeObjectURL(vieja.url);
      setCapturas((prev) => prev.map((x, i) => (i === repetir ? c : x)));
      setRepetir(null);
      setRevisando(true); // tras repetir una foto se vuelve a la revisión
      return;
    }
    setCapturas((prev) => [...prev, c]);
  };

  const completas = capturas.length >= MUESTRAS_ROSTRO_MAX;
  const indicePaso = repetir ?? Math.min(capturas.length, PASOS_REGISTRO.length - 1);
  const paso = PASOS_REGISTRO[indicePaso];
  // La primera foto que salió distinta a las demás, para pedir repetirla (de una en una; al repetirla se vuelve a revisar).
  // Lo confirmado por foto (con o sin lentes) y los vectores: de ahí sale cuáles salieron distintas.
  const todasDistintas = capturas.length >= 2 ? fotosDistintas(capturas.map((c) => ({ descriptor: c.descriptor, conLentes: c.conLentesFoto }))) : [];
  const distinta = repetir === null ? (todasDistintas[0] ?? null) : null;

  // Con las 5 fotos (o al tocar Enviar con 3 o 4) se apaga la cámara y se revisan las fotos antes de mandarlas (A-182).
  if (repetir === null && (revisando || completas)) {
    return (
      <RevisionFotos
        titulo={titulo}
        capturas={capturas}
        distintas={todasDistintas}
        guardando={guardando}
        textoEnviar={textoGuardar}
        onCerrar={onCerrar}
        onRepetir={(i) => {
          setRevisando(false);
          setRepetir(i);
        }}
        onSeguir={completas ? null : () => setRevisando(false)}
        onTodas={limpiar}
        onLentes={(i, valor) => setCapturas((prev) => prev.map((x, k) => (k === i ? { ...x, conLentesFoto: valor } : x)))}
        onEnviar={() => onGuardar(capturas)}
        hayQueRepetir={todasDistintas.some((d) => d.motivo === 'distinta')}
      />
    );
  }

  return (
    <EscanerRostro
      titulo={titulo}
      etiqueta={repetir !== null ? `Repite la foto ${repetir + 1}` : `Foto ${Math.min(capturas.length + 1, MUESTRAS_ROSTRO_MAX)} de ${MUESTRAS_ROSTRO_MAX}`}
      onCerrar={onCerrar}
      objetivo={paso.objetivo(capturas)}
      indicacion={repetir !== null ? `Repite la foto ${repetir + 1}: ${paso.texto}` : completas ? 'Listo: revisa las fotos y guarda' : paso.texto}
      pausado={(completas && repetir === null) || guardando}
      textoAyuda={textoAyuda}
      onCaptura={onCaptura}
    >
      {capturas.length === 0 && aviso}
      {distinta && !guardando && (
        <div role="alert" className="flex items-center gap-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1">
            La foto {distinta.indice + 1}: {textoDistinta(distinta).charAt(0).toLowerCase() + textoDistinta(distinta).slice(1)}.
            {distinta.motivo === 'lentes' && ' Todas deben salir igual.'}
          </p>
          <Button size="sm" variant="secondary" onClick={() => setRepetir(distinta.indice)}>
            Repetir foto {distinta.indice + 1}
          </Button>
        </div>
      )}
      <ul className="flex justify-center gap-2" aria-label="Fotos tomadas">
        {Array.from({ length: MUESTRAS_ROSTRO_MAX }, (_, i) => (
          <li
            key={i}
            className={cn(
              'relative size-11 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-inset [@media(max-height:720px)]:size-9',
              (repetir !== null ? i === repetir : i === capturas.length && !completas)
                ? 'ring-2 ring-brand-600'
                : distinta?.indice === i
                  ? 'ring-2 ring-amber-400'
                  : 'ring-slate-200',
            )}
          >
            {capturas[i] && (
              <>
                <img
                  src={capturas[i].url}
                  alt={`Foto ${i + 1}`}
                  className="size-full -scale-x-100 object-cover"
                />
                <CircleCheck className="absolute right-0.5 bottom-0.5 size-4 rounded-full bg-white text-emerald-600" />
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          icon={<RotateCcw className="size-4" />}
          disabled={capturas.length === 0 || guardando}
          onClick={limpiar}
        >
          De nuevo
        </Button>
        <Button
          icon={<ScanFace className="size-4" />}
          disabled={capturas.length < MUESTRAS_ROSTRO_MIN}
          loading={guardando}
          onClick={() => setRevisando(true)}
        >
          {capturas.length < MUESTRAS_ROSTRO_MIN
            ? `Faltan ${MUESTRAS_ROSTRO_MIN - capturas.length} fotos`
            : 'Revisar y enviar'}
        </Button>
      </div>
    </EscanerRostro>
  );
}
