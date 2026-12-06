import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  CameraOff,
  CircleCheck,
  Eye,
  Glasses,
  Lightbulb,
  Move,
  RefreshCw,
  ShieldAlert,
  SmartphoneNfc,
  UserCheck,
} from 'lucide-react';
import type { ResultadoVerificacion } from '@platinum/shared';
import { Button, Spinner, cn } from '../../../components/ui';
import {
  DetectorParpadeo,
  aperturaOjos,
  CABECEO_DESDE_ABAJO,
  CABECEO_DESDE_ARRIBA,
  cabeceo,
  evaluarEncuadre,
  evaluarLuz,
  CONTRASTE_OJOS_MIN,
  contrasteOjos,
  evaluarPose,
  geometriaOvalo,
  mensajeCorreccion,
  pareceTenerLentes,
  recortarRostro,
  segundosRestantes,
  textoDelPaso,
  textoQuieto,
  type Luz,
  type Mirada,
  type Objetivo,
  type Ovalo,
  type Pose,
  type Posicion,
} from './calidad';
import {
  AYUDA_GESTO,
  AYUDA_GESTO_MS,
  DetectorGesto,
  TEXTO_GESTO,
  medidasRostro,
  mezclarMedidas,
  sortearGesto,
  type Gesto,
  type Medidas,
} from './gestos';
import { INCLINACION_MAX, INCLINACION_MIN } from './inclinacion';
import { cargarMotor, type Motor, type Punto } from './motor';
import { PantallaCamara } from './PantallaCamara';

export interface Captura {
  foto: Blob;
  /** URL local para vista previa (quien la recibe la libera con `URL.revokeObjectURL`). */
  url: string;
  /** Vector facial de 128 valores, o null si no se pudo leer el rostro. */
  descriptor: number[] | null;
  /** Hacia dónde estaba girada la cabeza (para pedir el lado contrario en la siguiente). */
  giro: Pose['giro'];
  /** Cabeceo de la cara en la foto (la de frente sirve de base para pedir arriba / abajo). */
  cabeceo: number | null;
  /** Se detectaron lentes al tomar la foto (A-50): el servidor usa un margen un poco más amplio. */
  conLentes: boolean;
  /** Puntaje del detector de pantalla al checar (0 a 1) y si salió dudoso: la checada pasa con la etiqueta «Posible pantalla» (A-193). */
  vida?: number | null;
  posiblePantalla?: boolean;
}

/** Intentos rechazados que detecta la cámara (DA-31). */
export type MotivoCamara = 'pantalla' | 'no_titular';

/** Verificación en vivo del dueño de la cuenta (marcas, DA-28 a DA-30). */
export interface Titular {
  /** Nombre del titular para el saludo ("Hola, Juan"). */
  nombre: string;
  verificar: (descriptor: number[], conLentes: boolean) => Promise<ResultadoVerificacion>;
  /** Intento rechazado con su foto (cada motivo se reporta una sola vez por apertura de la cámara). */
  onIncidencia: (motivo: MotivoCamara, foto: Blob, descriptor: number[] | null) => void;
}

interface Props {
  titulo: string;
  etiqueta?: ReactNode;
  onCerrar: () => void;
  onCaptura: (c: Captura) => void;
  /** Pose pedida (de frente o girando a un lado). */
  objetivo?: Objetivo;
  /** Texto de la pose pedida. */
  indicacion?: string;
  /** Detiene el análisis (p. ej. ya se tomaron todas las fotos). */
  pausado?: boolean;
  /** Qué se dice a los 30 s sin lograr una foto (A-181); por omisión, para quien se registra a sí mismo. */
  textoAyuda?: string;
  /** Contenido extra del panel inferior (miniaturas, botones). */
  children?: ReactNode;
  /**
   * Marcas: no se habilita la foto hasta confirmar que es el titular y que no es una pantalla o
   * foto; en lugar del parpadeo se pide un gesto al azar.
   */
  titular?: Titular;
  /** Ya se la reconoció en esta checada (repetir la foto): se salta «Perfecto» y el saludo y va directo al gesto (A-192). */
  yaReconocido?: boolean;
}

type Identidad = 'buscando' | 'titular' | 'no_titular';

/** Gesto en curso (para la vista). */
interface RetoVista {
  gesto: Gesto;
  /** Cuándo se pidió (reinicia la barra de tiempo). */
  inicio: number;
  paso: number;
  total: number;
  regresando: boolean;
}

type Fase =
  | { tipo: 'cargando'; progreso: number }
  | { tipo: 'iniciando' }
  | { tipo: 'activo' }
  | { tipo: 'error'; mensaje: string };

interface Calidad {
  luz: Luz;
  posicion: Posicion | null;
  mirada: Mirada | null;
  instruccion: string;
  listo: boolean;
  /** Listo y estable: se pide parpadear (animación). */
  armado: boolean;
  /** Segundos que faltan para la foto mientras se queda quieto (2, 1); null si no está listo (A-175). */
  cuenta: number | null;
  /** Teléfono abajo apuntando hacia arriba, o muy arriba apuntando hacia abajo (DA-44). */
  telefono: 'bajo' | 'alto' | null;
  /** Fase del checador (null en el registro) y si óvalo, puntos y mensaje van en verde a la vez (A-192). */
  fase: FaseChecar | null;
  verde: boolean;
}

/**
 * Cara oscura u ojos que no se distinguen (DA-44): se pide más luz o quitarse los lentes, pero si
 * después de este tiempo no mejora se deja continuar (no se bloquea para siempre).
 */
const TOLERAR_VISTA_MS = 12_000;

/** El análisis en vivo usa una copia reducida del video: más cuadros por segundo para no perder el parpadeo. */
const ANCHO_ANALISIS = 360;
/** La foto que se guarda sí va en mejor calidad. */
const ANCHO_FOTO = 960;
/** Luz y lentes se revisan cada medio segundo (leer los píxeles en cada cuadro es lento). */
const LUZ_CADA_MS = 500;
/**
 * Proceso de centrado (A-37): con la cara bien colocada y quieta durante este tiempo ("No te muevas,
 * mira al frente") recién se pide el gesto.
 */
const ESTABLE_MS = 2000;
/**
 * Una corrección ("Acércate", "Gira menos"…) se dice en cuanto el problema dura este instante (evita el parpadeo del mensaje);
 * antes tardaba 3 s y mientras tanto solo decía "Centra tu cara" (A-175).
 */
const MENSAJE_DETALLE_MS = 600;
/** Tras el parpadeo se espera a que los ojos estén bien abiertos antes de la foto. */
const ESPERA_TRAS_PARPADEO_MS = 400;
const MAX_ESPERA_OJOS_MS = 1500;
/** Sin lograr una foto en este tiempo sale la ayuda («pide que te registren en persona»). Ya no hay «Tomar foto» manual (A-181). */
const ESPERA_AYUDA_MS = 30_000;
/** Pausa tras cada foto: se muestra "Foto lista" y se vuelve a exigir estabilidad. */
const PAUSA_TRAS_FOTO_MS = 1200;
/** Un indicador que falla un instante (p. ej. durante el parpadeo) no reinicia la espera. */
const TOLERANCIA_NO_LISTO_MS = 400;
/** Verificación del titular en vivo: una consulta por segundo como máximo. */
const VERIFICAR_CADA_MS = 900;
/** Verificaciones seguidas que confirman al titular. */
const TITULAR_SEGUIDAS = 2;
/** Verificaciones de "no es el titular" antes de guardar la evidencia y avisar. */
const NO_TITULAR_PARA_AVISO = 3;
/** Sin cara este tiempo (5 s, A-192), puede ser otra persona: se vuelve a empezar y a buscar al titular. */
const SIN_CARA_REINICIA_MS = 5000;
/** Los primeros instantes con la cara a la vista solo se dibuja la malla (lo demás espera). */
const PRIORIDAD_MALLA_MS = 500;
/** Mensaje cuando la foto final no pasa la revisión. */
const RECHAZO_MS = 1800;
/**
 * Ritmo del checador (A-192): una fase a la vez y sin prisa, para que la persona alcance a entender qué pasa. Las fases solo avanzan:
 * colocarse → «Perfecto» y reconocerla → saludo → gesto → «¡Bien!» → regresar al frente → cuenta → foto.
 */
type FaseChecar = 'colocar' | 'reconocer' | 'saludo' | 'gesto' | 'bien' | 'regreso' | 'cuenta';
/** Cuánto debe estar bien puesta para pasar de colocarse a «Perfecto, no te muevas». */
const BIEN_MS = 1500;
/** «Perfecto, no te muevas» se queda al menos esto mientras se la reconoce. */
const PERFECTO_MS = 2000;
/** Si el reconocimiento tarda más, se sigue igual (la checada queda con «Verificación baja»). */
const RECONOCER_MAX_MS = 5000;
/** El saludo «Hola, Luis» se queda esto antes de pedir el gesto. */
const SALUDO_MS = 2000;
/** «¡Bien!» se queda esto antes de pedir que regrese al frente. */
const BIEN_GESTO_MS = 2000;
/** Ya en el frente, debe estar bien puesta esto antes de la cuenta. */
const REGRESO_MS = 1500;
/** Cuenta «3, 2, 1» antes de la foto. */
const CUENTA_MS = 3000;
/** Si en la cuenta se sale de la posición esto, vuelve a «regresa al frente» (no se reinicia nada más). */
const CUENTA_PERDIDA_MS = 800;
/** Un mensaje del checador se queda al menos esto en pantalla antes de cambiar (no parpadea aunque la mano tiemble). */
const MENSAJE_MIN_MS = 2000;
/** Detector de pantalla (DA-30): por debajo es pantalla o foto; entre ambos, duda (segundo gesto). */
const UMBRAL_PANTALLA = 0.2;
/**
 * Solo con un puntaje así de bajo, y varias lecturas seguidas, se bloquea y se avisa (A-193). Entre este y UMBRAL_PANTALLA la checada
 * pasa con la etiqueta «Posible pantalla» y su foto: con lentes, poca luz o el celular en la mano el detector se equivocaba.
 */
const UMBRAL_PANTALLA_SEGURA = 0.1;
/** Lecturas seguidas (una por segundo, más o menos) muy bajas para dar por hecho que es una pantalla en vivo. */
const LECTURAS_PANTALLA_SEGURA = 5;
/** Lecturas seguidas muy bajas que se exigen al tomar la foto para rechazarla como pantalla. */
const LECTURAS_PANTALLA_AL_TOMAR = 3;
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Para no llenar la pantalla de mensajes: mientras el problema de encuadre es reciente solo se dice
 * "Centra tu cara"; el detalle aparece si sigue igual pasados unos segundos.
 */
function correccionVisible(desde: { current: number | null }, texto: string | null, ahora: number, general: string) {
  if (!texto) {
    desde.current = null;
    return null;
  }
  desde.current ??= ahora;
  return ahora - desde.current >= MENSAJE_DETALLE_MS ? texto : general;
}

/** Con lentes la confianza del detector baja sin que algo tape la cara: se compensa para no decir «Algo tapa tu cara» (A-191). */
function confianzaConLentes(confianza: number, lentes: boolean) {
  return lentes ? Math.min(1, confianza * 1.6) : confianza;
}

function mensajeCamara(err: unknown) {
  const nombre = (err as { name?: string })?.name;
  if (nombre === 'NotAllowedError' || nombre === 'PermissionDeniedError') {
    return 'Permite el acceso a la cámara en el navegador para continuar.';
  }
  if (nombre === 'NotFoundError' || nombre === 'DevicesNotFoundError') return 'No se encontró una cámara.';
  if (nombre === 'NotReadableError' || nombre === 'TrackStartError') {
    return 'La cámara está ocupada por otra aplicación.';
  }
  if (nombre === 'NotSupportedError' || !navigator.mediaDevices) {
    return 'La cámara requiere una conexión segura (HTTPS).';
  }
  return 'No se pudo preparar el reconocimiento facial. Revisa tu conexión e intenta de nuevo.';
}

/**
 * Cámara frontal a pantalla completa con guía en vivo (luz, mirada, posición dentro del óvalo).
 * Proceso (A-37): 1) centrar la cara en el óvalo (el borde se pone verde), 2) quedarse quieto 2 s ("No te
 * muevas, mira al frente"), 3) hacer el gesto o parpadear y 4) la foto. Sin botón de foto manual: la
 * foto siempre la toma la cámara con la cara bien puesta; a los 30 s sin lograrla sale la ayuda (A-181).
 *
 * Con `titular` (marcas) además:
 * - Busca al dueño de la cuenta desde que abre (DA-28): hasta confirmarlo no hay foto; si es otra
 *   persona lo dice y se reporta la incidencia.
 * - Revisa que no sea una pantalla o foto (DA-30); si hay duda se piden dos gestos.
 * - En lugar del parpadeo pide un gesto al azar (DA-29) y la foto se toma al terminarlo. Nunca
 *   hay "Tomar foto" manual (sería una forma de saltarse la prueba de vida; en el registro se quitó en A-181).
 * La foto final se vuelve a revisar (de frente, dentro del óvalo, persona real y titular).
 */
export function EscanerRostro({
  titulo,
  etiqueta,
  onCerrar,
  onCaptura,
  objetivo = { tipo: 'frente' },
  indicacion,
  pausado = false,
  textoAyuda = '¿Problemas con la cámara? Pide a tu supervisor o a RH que te registren en persona.',
  children,
  titular,
  yaReconocido = false,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const visorRef = useRef<HTMLDivElement>(null);
  const mallaRef = useRef<HTMLCanvasElement>(null);
  const analisisRef = useRef<HTMLCanvasElement | null>(null);
  const luzRef = useRef<{ luz: Luz; en: number }>({ luz: 'ok', en: 0 });
  const lentesRef = useRef(0);
  const motorRef = useRef<Motor | null>(null);
  const giroRef = useRef<Pose['giro']>(0);
  const confianzaRef = useRef(1);
  const ultimaConfianzaRef = useRef(0);
  const parpadeoRef = useRef(new DetectorParpadeo());
  const listoDesdeRef = useRef<number | null>(null);
  const correccionDesdeRef = useRef<number | null>(null);
  const noListoDesdeRef = useRef<number | null>(null);
  const bloqueoHastaRef = useRef(0);
  const pausadoRef = useRef(pausado);
  const capturandoRef = useRef(false);
  const onCapturaRef = useRef(onCaptura);
  const objetivoRef = useRef(objetivo);
  const ayudaTimerRef = useRef(0);
  const titularRef = useRef(titular);
  const identidadRef = useRef<Identidad>(yaReconocido ? 'titular' : 'buscando');
  const verificandoRef = useRef(false);
  const ultimaVerificacionRef = useRef(0);
  const seguidasRef = useRef({ titular: 0, otro: 0 });
  /** Cambia cuando se pierde la cara: las verificaciones en curso ya no cuentan. */
  const generacionRef = useRef(0);
  const sinCaraDesdeRef = useRef<number | null>(null);
  /** Desde cuándo se ve la cara (para dar prioridad a la malla al inicio). */
  const caraDesdeRef = useRef<number | null>(null);
  const reportadosRef = useRef(new Set<MotivoCamara>());
  /** Resultados seguidos del detector de pantalla. */
  const vidaRef = useRef({ seguras: 0, altas: 0 });
  const pantallaRef = useRef(false);
  /** El detector tuvo duda en esta apertura: se piden dos gestos. */
  /** Medidas normales de la cara (aprendidas de frente) para detectar los gestos. */
  const baseRef = useRef<Medidas | null>(null);
  /** Gestos completados antes de la foto en curso (con duda se exigen dos). */
  /** Fase del checador (A-192) y desde cuándo se cumple lo que esa fase espera. */
  const faseChecarRef = useRef<{ fase: FaseChecar; desde: number | null }>({ fase: 'colocar', desde: null });
  /** Mensaje que se está mostrando y desde cuándo (para que dure al menos MENSAJE_MIN_MS). */
  const mensajeFijoRef = useRef<{ texto: string; desde: number; fase: FaseChecar | null }>({ texto: '', desde: 0, fase: null });
  /** Se salta reconocer y saludar (ya se la reconoció en esta checada). */
  const omitirReconocerRef = useRef(yaReconocido);
  /** Lo último que se mostró de "regresa al frente" (para actualizar la vista solo al cambiar). */
  const regresandoVistoRef = useRef(false);
  const retoRef = useRef<{
    detector: DetectorGesto;
    inicio: number;
    hechos: number;
    total: number;
    usados: Gesto[];
  } | null>(null);

  const [fase, setFase] = useState<Fase>({ tipo: 'cargando', progreso: 0 });
  const [calidad, setCalidad] = useState<Calidad>({
    luz: 'ok',
    posicion: null,
    mirada: null,
    instruccion: 'Coloca tu cara dentro del óvalo',
    fase: null,
    verde: false,
    listo: false,
    armado: false,
    cuenta: null,
    telefono: null,
  });
  const [ovalo, setOvalo] = useState<Ovalo | null>(null);
  const [capturando, setCapturando] = useState(false);
  const [fotoLista, setFotoLista] = useState(false);
  const [ayuda, setAyuda] = useState(false);
  const [lentes, setLentes] = useState(false);
  // Con lentes se recomienda quitárselos pero ya no bloquea (A-50): se evita el parpadeo y el servidor
  // verifica con un margen un poco más amplio.
  const lentesBloqueanRef = useRef(false);
  // Ojos que no se distinguen (con histéresis) y la tolerancia si no mejora.
  const ojosRef = useRef(0);
  const ojosMalRef = useRef(false);
  const vistaDesdeRef = useRef<number | null>(null);
  const vistaToleradaRef = useRef(false);
  /** Inclinación del teléfono (beta, grados: 90 = vertical); null si no hay sensor. */
  const inclinacionRef = useRef<number | null>(null);
  const [intento, setIntento] = useState(0);
  const [identidad, setIdentidad] = useState<Identidad>(yaReconocido ? 'titular' : 'buscando');
  const [reportados, setReportados] = useState<MotivoCamara[]>([]);
  const [pantalla, setPantalla] = useState(false);
  const [reto, setReto] = useState<RetoVista | null>(null);
  const [rechazo, setRechazo] = useState<string | null>(null);
  /** Ya se analizó el primer cuadro (hasta entonces: "Ubicando tu rostro…"). */
  const [analizando, setAnalizando] = useState(false);

  useEffect(() => {
    onCapturaRef.current = onCaptura;
    objetivoRef.current = objetivo;
    titularRef.current = titular;
  });

  const fijarIdentidad = useCallback((i: Identidad) => {
    identidadRef.current = i;
    setIdentidad(i);
  }, []);

  const fijarPantalla = useCallback((p: boolean) => {
    pantallaRef.current = p;
    setPantalla(p);
  }, []);

  /** Gesto en curso → vista (null: sin gesto). */
  const mostrarReto = useCallback(() => {
    const r = retoRef.current;
    regresandoVistoRef.current = r?.detector.regresando ?? false;
    setReto(
      r && {
        gesto: r.detector.gesto,
        inicio: r.inicio,
        paso: r.hechos + 1,
        total: r.total,
        regresando: r.detector.regresando,
      },
    );
  }, []);

  /** Pide un gesto nuevo (distinto de los ya pedidos en esta marca). No tiene límite de tiempo (A-191). */
  const nuevoGesto = useCallback(
    (ahora: number) => {
      const r = retoRef.current;
      const gesto = sortearGesto(r?.usados ?? []);
      retoRef.current = {
        detector: new DetectorGesto(gesto, baseRef.current!),
        inicio: ahora,
        hechos: r?.hechos ?? 0,
        total: r?.total ?? 1,
        usados: [...(r?.usados ?? []), gesto],
      };
      mostrarReto();
    },
    [mostrarReto],
  );

  const cancelarReto = useCallback(() => {
    if (!retoRef.current) return;
    retoRef.current = null;
    listoDesdeRef.current = null;
    setReto(null);
  }, []);

  /** Se perdió la cara (pudo cambiar la persona): se vuelve a buscar al titular. */
  const reiniciarIdentidad = useCallback(() => {
    generacionRef.current++;
    seguidasRef.current = { titular: 0, otro: 0 };
    baseRef.current = null;
    faseChecarRef.current = { fase: 'colocar', desde: null };
    omitirReconocerRef.current = false;
    cancelarReto();
    if (identidadRef.current !== 'buscando') fijarIdentidad('buscando');
  }, [fijarIdentidad, cancelarReto]);

  /** Reporta una incidencia con la foto del momento (una vez por motivo en esta apertura). */
  const reportar = useCallback(
    (motivo: MotivoCamara, foto: HTMLCanvasElement, descriptor: number[] | null) => {
      const t = titularRef.current;
      if (!t || reportadosRef.current.has(motivo)) return;
      reportadosRef.current.add(motivo);
      setReportados([...reportadosRef.current]);
      foto.toBlob((b) => b && t.onIncidencia(motivo, b, descriptor), 'image/jpeg', 0.85);
    },
    [],
  );

  /**
   * Detector de pantalla o foto (DA-30). Dos resultados muy bajos seguidos → pantalla; tres
   * normales seguidos la quitan. Un resultado intermedio ya no pide nada más (A-193).
   */
  const evaluarVida = useCallback(
    (vida: number, foto: HTMLCanvasElement, descriptor: number[] | null) => {
      const v = vidaRef.current;
      if (vida < UMBRAL_PANTALLA_SEGURA) {
        v.altas = 0;
        // Muy seguro y sostenido varias lecturas: ahí sí se bloquea y se avisa (A-193).
        if (++v.seguras >= LECTURAS_PANTALLA_SEGURA && !pantallaRef.current) {
          fijarPantalla(true);
          cancelarReto();
          reportar('pantalla', foto, descriptor);
        }
        return;
      }
      v.seguras = 0;
      // Cualquier otra lectura (aunque sea dudosa) ya no cuenta como pantalla; tres normales seguidas quitan el bloqueo.
      if (vida >= UMBRAL_PANTALLA && ++v.altas >= 3 && pantallaRef.current) fijarPantalla(false);
    },
    [fijarPantalla, cancelarReto, reportar],
  );

  /** Muestra un momento por qué no se tomó la foto. */
  const rechazar = useCallback((motivo: string) => {
    setRechazo(motivo);
    setTimeout(() => setRechazo(null), RECHAZO_MS);
  }, []);

  /** La ayuda se oculta al lograr una foto y reaparece a los 30 s sin lograr la siguiente. */
  const reiniciarAyuda = useCallback(() => {
    setAyuda(false);
    clearTimeout(ayudaTimerRef.current);
    ayudaTimerRef.current = window.setTimeout(() => setAyuda(true), ESPERA_AYUDA_MS);
  }, []);

  // Cambiar de pose pedida o pausar reinicia la espera (estabilidad y parpadeo).
  const claveObjetivo =
    objetivo.tipo === 'lado'
      ? `lado${objetivo.signo ?? ''}`
      : objetivo.tipo === 'vertical'
        ? objetivo.sentido
        : 'frente';
  useEffect(() => {
    pausadoRef.current = pausado;
    parpadeoRef.current.reiniciar();
    listoDesdeRef.current = null;
  }, [pausado, claveObjetivo]);

  // Óvalo guía calculado con la misma fórmula que usa la revisión del encuadre.
  useEffect(() => {
    const visor = visorRef.current;
    if (!visor) return;
    const medir = () => setOvalo(geometriaOvalo(visor.clientWidth, visor.clientHeight));
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(visor);
    return () => obs.disconnect();
  }, []);

  /** Cuadro nuevo del video: foto en buena calidad y los puntos del rostro de ese mismo instante. */
  const tomarCuadro = useCallback(async () => {
    const foto = fotoDelVideo(videoRef.current!);
    const puntos = await motorRef.current!.analizar(reducir(foto, ANCHO_ANALISIS));
    return { foto, puntos };
  }, []);

  /**
   * Verificación en vivo: vector de la cara actual → servidor. Dos "titular" seguidos lo confirman;
   * tres "no es el titular" guardan la foto como evidencia y avisan (una vez por apertura).
   */
  const verificarEnVivo = useCallback(
    async (puntos: Punto[]) => {
      const t = titularRef.current;
      const motor = motorRef.current;
      const video = videoRef.current;
      if (!t || !motor || !video) return;
      verificandoRef.current = true;
      ultimaVerificacionRef.current = Date.now();
      const generacion = generacionRef.current;
      try {
        const foto = fotoDelVideo(video);
        const descriptor = await motor.vector(recortarRostro(foto, puntos));
        if (!descriptor) return;
        evaluarVida(await motor.vida(foto, puntos), foto, descriptor);
        if (pantallaRef.current) return;
        const resultado = await t.verificar(descriptor, lentesBloqueanRef.current);
        if (generacion !== generacionRef.current) return;
        const seguidas = seguidasRef.current;
        // «Dudoso» (el parecido salió bajo por luz, lluvia, etc.) ya no frena a nadie: la marca se registra y la bitácora lo anota
        // como verificación baja (A-188). Solo «no_titular» (casi idéntico a otro usuario) detiene.
        if (resultado === 'titular' || resultado === 'dudoso' || resultado === 'sin_rostro') {
          seguidas.otro = 0;
          seguidas.titular++;
          if (seguidas.titular >= TITULAR_SEGUIDAS || resultado === 'sin_rostro') fijarIdentidad('titular');
        } else if (resultado === 'no_titular') {
          seguidas.titular = 0;
          seguidas.otro++;
          fijarIdentidad('no_titular');
          cancelarReto();
          if (seguidas.otro >= NO_TITULAR_PARA_AVISO) reportar('no_titular', foto, descriptor);
        }
      } catch {
        // Sin conexión o error del servidor: se reintenta en la siguiente vuelta.
      } finally {
        verificandoRef.current = false;
      }
    },
    [fijarIdentidad, evaluarVida, cancelarReto, reportar],
  );

  /**
   * Toma la foto. Tras un parpadeo espera a que los ojos estén bien abiertos (hasta 1 s) y se
   * queda con el cuadro más abierto, para que la foto no salga con ojos cerrados. El cuadro
   * elegido debe seguir en la pose pedida y dentro del óvalo, y (con `titular`) ser del titular.
   */
  const capturar = useCallback(
    async (trasParpadeo: boolean) => {
      const motor = motorRef.current;
      const visor = visorRef.current;
      if (!motor || !visor || !videoRef.current || capturandoRef.current) return;
      capturandoRef.current = true;
      setCapturando(true);
      try {
        const enPose = (c: { foto: HTMLCanvasElement; puntos: Punto[] | null }) => {
          if (!c.puntos) return false;
          const { width: w, height: h } = c.foto;
          const pose = evaluarPose(c.puntos, w, h, confianzaConLentes(confianzaRef.current, lentesBloqueanRef.current), objetivoRef.current);
          const encuadre = evaluarEncuadre(
            c.puntos,
            { ancho: w, alto: h },
            { ancho: visor.clientWidth, alto: visor.clientHeight },
            objetivoRef.current,
          );
          return pose.posicion !== 'obstruido' && pose.mirada === 'ok' && encuadre.ok;
        };

        const primero = await tomarCuadro();
        let cuadro: typeof primero | null = enPose(primero) ? primero : null;
        const normal = parpadeoRef.current.apertura;
        if (trasParpadeo && normal) {
          await espera(ESPERA_TRAS_PARPADEO_MS);
          const limite = Date.now() + MAX_ESPERA_OJOS_MS;
          let mejor = cuadro && { ...cuadro, apertura: -1 };
          for (;;) {
            const c = await tomarCuadro();
            const valido = enPose(c);
            const apertura = valido ? aperturaOjos(c.puntos!, c.foto.width, c.foto.height) : -1;
            if (valido && apertura > (mejor?.apertura ?? -1)) mejor = { ...c, apertura };
            if ((valido && apertura >= normal * 0.85) || Date.now() > limite) break;
            await espera(80);
          }
          cuadro = mejor;
        }
        if (!cuadro) {
          rechazar('Mantén la cara de frente y dentro del óvalo');
          return;
        }
        const { foto: canvas, puntos } = cuadro;
        const descriptor = await motor.vector(recortarRostro(canvas, puntos!));
        const t = titularRef.current;
        let vidaFoto: number | null = null;
        let posiblePantalla = false;
        if (t) {
          // Pantalla o foto: solo se rechaza si el detector está muy seguro y lo estuvo en varias lecturas (A-193). Con duda la
          // checada pasa con la etiqueta «Posible pantalla» y su foto; ya no se pide un segundo gesto.
          const vida = await motor.vida(canvas, puntos!);
          vidaFoto = Math.round(vida * 1000) / 1000;
          if (vida < UMBRAL_PANTALLA_SEGURA && vidaRef.current.seguras >= LECTURAS_PANTALLA_AL_TOMAR) {
            fijarPantalla(true);
            reportar('pantalla', canvas, descriptor);
            rechazar('No pudimos confirmar que seas una persona real frente a la cámara');
            return;
          }
          posiblePantalla = vida < UMBRAL_PANTALLA;
          const resultado = descriptor ? await t.verificar(descriptor, lentesBloqueanRef.current).catch(() => null) : null;
          if (resultado !== 'titular' && resultado !== 'dudoso' && resultado !== 'sin_rostro') {
            if (resultado === 'no_titular') fijarIdentidad('no_titular');
            else reiniciarIdentidad();
            rechazar(
              resultado === null
                ? 'No se pudo verificar: revisa tu conexión'
                : 'No pudimos verificar tu rostro: intenta de nuevo',
            );
            return;
          }
        }
        const foto = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.88));
        if (!foto) return;
        onCapturaRef.current({
          foto,
          url: URL.createObjectURL(foto),
          descriptor,
          giro: giroRef.current,
          cabeceo: puntos ? cabeceo(puntos, canvas.height) : null,
          conLentes: lentesBloqueanRef.current,
          vida: vidaFoto,
          posiblePantalla,
        });
        if (descriptor) {
          // Una vibración corta avisa que la foto ya se tomó (A-175); no todos los celulares la tienen.
          try {
            navigator.vibrate?.(70);
          } catch {
            // sin vibración
          }
          setFotoLista(true);
          setTimeout(() => setFotoLista(false), PAUSA_TRAS_FOTO_MS);
        }
      } finally {
        parpadeoRef.current.reiniciar();
        listoDesdeRef.current = null;
        bloqueoHastaRef.current = Date.now() + PAUSA_TRAS_FOTO_MS;
        capturandoRef.current = false;
        setCapturando(false);
        reiniciarAyuda();
      }
    },
    [tomarCuadro, reiniciarAyuda, rechazar, fijarIdentidad, reiniciarIdentidad, fijarPantalla, reportar],
  );

  useEffect(() => {
    let cancelado = false;
    let raf = 0;
    let stream: MediaStream | null = null;

    async function cuadro() {
      if (cancelado) return;
      const video = videoRef.current;
      const visor = visorRef.current;
      const motor = motorRef.current;
      if (pausadoRef.current || capturandoRef.current || !video || !visor || !motor || video.readyState < 2) {
        raf = requestAnimationFrame(cuadro);
        return;
      }

      const canvas = (analisisRef.current ??= document.createElement('canvas'));
      reducir(video, ANCHO_ANALISIS, canvas);
      const { width: w, height: h } = canvas;

      const puntos = await motor.analizar(canvas);
      if (cancelado) return;
      setAnalizando(true);
      if (Date.now() - luzRef.current.en > LUZ_CADA_MS) {
        const img = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h);
        luzRef.current = { luz: evaluarLuz(img, puntos), en: Date.now() };
        if (puntos) {
          // Puntaje con histéresis para que el aviso de lentes no parpadee.
          lentesRef.current = pareceTenerLentes(img, puntos)
            ? Math.min(lentesRef.current + 1, 10)
            : Math.max(lentesRef.current - 1, 0);
          ojosRef.current =
            contrasteOjos(img, puntos) < CONTRASTE_OJOS_MIN
              ? Math.min(ojosRef.current + 1, 6)
              : Math.max(ojosRef.current - 1, 0);
          if (ojosRef.current >= 4) ojosMalRef.current = true;
          else if (ojosRef.current <= 1) ojosMalRef.current = false;
          if (lentesRef.current >= 6) {
            lentesBloqueanRef.current = true;
            setLentes(true);
          } else if (lentesRef.current <= 2) {
            lentesBloqueanRef.current = false;
            setLentes(false);
          }
        }
      }
      const ahora = Date.now();
      // Cara oscura u ojos borrosos: se pide mejorar, pero pasado un rato se deja continuar.
      const vistaMalaCruda = !!puntos && (luzRef.current.luz === 'cara_oscura' || ojosMalRef.current);
      if (!vistaMalaCruda) vistaDesdeRef.current = null;
      else if (!vistaToleradaRef.current) {
        vistaDesdeRef.current ??= ahora;
        if (ahora - vistaDesdeRef.current >= TOLERAR_VISTA_MS) vistaToleradaRef.current = true;
      }
      const luz: Luz =
        luzRef.current.luz === 'cara_oscura' && vistaToleradaRef.current ? 'ok' : luzRef.current.luz;
      // Con lentes los ojos se ven con reflejos: no se bloquea por eso (A-50).
      const ojosBorrosos = !titularRef.current && ojosMalRef.current && !vistaToleradaRef.current && !lentesBloqueanRef.current;

      let siguiente: Calidad;
      if (!puntos) {
        parpadeoRef.current.reiniciar();
        listoDesdeRef.current = null;
        sinCaraDesdeRef.current ??= ahora;
        correccionDesdeRef.current = null;
        if (ahora - sinCaraDesdeRef.current >= SIN_CARA_REINICIA_MS) {
          caraDesdeRef.current = null;
          reiniciarIdentidad();
        }
        siguiente = {
          luz,
          posicion: null,
          mirada: null,
          listo: false,
          armado: false,
          cuenta: null,
          telefono: null,
          fase: titularRef.current ? faseChecarRef.current.fase : null,
          verde: false,
          instruccion:
            luz === 'oscuro'
              ? 'Hay poca luz: busca un lugar más iluminado'
              : 'Coloca tu cara dentro del óvalo',
        };
      } else {
        sinCaraDesdeRef.current = null;
        caraDesdeRef.current ??= ahora;
        // Al aparecer la cara, primero la malla; los detectores pesados entran medio segundo después.
        const conPrioridad = ahora - caraDesdeRef.current < PRIORIDAD_MALLA_MS;
        // Detector de face-api como señal de obstrucción, máximo cada 1.5 s.
        if (!conPrioridad && ahora - ultimaConfianzaRef.current > 1500) {
          ultimaConfianzaRef.current = ahora;
          motor
            .confianza(canvas)
            .then((c) => (confianzaRef.current = c))
            .catch(() => (confianzaRef.current = 0));
        }
        const pose = evaluarPose(puntos, w, h, confianzaConLentes(confianzaRef.current, lentesBloqueanRef.current), objetivoRef.current);
        const encuadre = evaluarEncuadre(
          puntos,
          { ancho: w, alto: h },
          { ancho: visor.clientWidth, alto: visor.clientHeight },
          objetivoRef.current,
        );
        giroRef.current = pose.giro;
        // Primero el óvalo (A-180): una cara muy cerca o fuera de lugar daba «obstruido» y tapaba el «Aléjate». Solo si la cara está
        // bien en el óvalo se revisa si algo la tapa.
        const posicion: Posicion = !encuadre.ok ? 'ajustar' : pose.posicion === 'obstruido' ? 'obstruido' : 'ok';
        // Teléfono abajo apuntando a la cara (DA-44): por el sensor, o porque la cara se ve desde abajo.
        const inclinacion = inclinacionRef.current;
        const vertical = cabeceo(puntos, h);
        const telefono: Calidad['telefono'] =
          objetivoRef.current.tipo !== 'frente' || retoRef.current
            ? null
            : (inclinacion !== null && inclinacion < INCLINACION_MIN) || vertical < CABECEO_DESDE_ABAJO
              ? 'bajo'
              : (inclinacion !== null && inclinacion > INCLINACION_MAX) || vertical > CABECEO_DESDE_ARRIBA
                ? 'alto'
                : null;
        const enPose =
          luz === 'ok' &&
          posicion === 'ok' &&
          pose.mirada === 'ok' &&
          !telefono &&
          !ojosBorrosos;
        // Verificación del titular en vivo (solo con la cara bien colocada, para un vector confiable).
        if (
          titularRef.current &&
          enPose &&
          !conPrioridad &&
          !verificandoRef.current &&
          ahora - ultimaVerificacionRef.current >= VERIFICAR_CADA_MS
        ) {
          void verificarEnVivo(puntos);
        }
        // Quien checa no tiene que estar «confirmado» para avanzar de fase: la fase «reconocer» espera el resultado y, si tarda,
        // sigue y la checada queda con «Verificación baja» (A-192). Solo frena una pantalla o la cara de otro usuario.
        const valido = !pantallaRef.current && identidadRef.current !== 'no_titular';
        const listo = enPose && valido && ahora >= bloqueoHastaRef.current;
        let armado = false;
        let cuenta: number | null = null;
        let verde = listo;
        // La corrección del momento (una sola, en orden): óvalo, luz, obstrucción, ojos, teléfono y postura (A-180).
        const correccion = mensajeCorreccion({
          encuadre: encuadre.ok ? null : encuadre.instruccion,
          luz,
          obstruido: pose.posicion === 'obstruido',
          ojosBorrosos,
          telefono,
          postura: pose.instruccion,
        });
        let instruccion: string;
        let faseVista: FaseChecar | null = null;

        if (!titularRef.current) {
          // ---- Registro: estabilidad de 2 s y foto sola ----
          if (listo) {
            noListoDesdeRef.current = null;
            listoDesdeRef.current ??= ahora;
          } else {
            noListoDesdeRef.current ??= ahora;
            if (ahora - noListoDesdeRef.current >= TOLERANCIA_NO_LISTO_MS) {
              listoDesdeRef.current = null;
              parpadeoRef.current.reiniciar();
            }
          }
          armado = listoDesdeRef.current !== null && ahora - listoDesdeRef.current >= ESTABLE_MS;
          if (armado) {
            void capturar(false);
          } else if (listo) {
            // Mientras se estabiliza se aprenden la apertura normal de los ojos y las medidas de la cara.
            parpadeoRef.current.actualizar(aperturaOjos(puntos, w, h));
            parpadeoRef.current.reiniciar();
            baseRef.current = mezclarMedidas(baseRef.current, medidasRostro(puntos, w, h));
          }
          cuenta = listo && !armado ? segundosRestantes(listoDesdeRef.current, ahora, ESTABLE_MS) : null;
          instruccion =
            correccionVisible(correccionDesdeRef, correccion, ahora, textoDelPaso(objetivoRef.current)) ??
            (armado ? '¡Listo! Tomando foto…' : listo ? textoQuieto(objetivoRef.current) : textoDelPaso(objetivoRef.current));
        } else {
          // ---- Checador (A-192): una fase a la vez, sin prisa, y solo avanza ----
          const f = faseChecarRef.current;
          const ir = (fase: FaseChecar) => {
            f.fase = fase;
            f.desde = ahora;
            noListoDesdeRef.current = null;
          };
          // Cuánto lleva cumpliéndose «listo» (un fallo de menos de 0.4 s no la reinicia); 0 si no se cumple.
          const sostenida = (ok: boolean) => {
            if (ok) {
              noListoDesdeRef.current = null;
              f.desde ??= ahora;
            } else {
              noListoDesdeRef.current ??= ahora;
              if (ahora - noListoDesdeRef.current >= TOLERANCIA_NO_LISTO_MS) f.desde = null;
            }
            return f.desde === null ? 0 : ahora - f.desde;
          };
          const empezarGesto = () => {
            baseRef.current ??= medidasRostro(puntos, w, h);
            nuevoGesto(ahora);
            ir('gesto');
          };
          const identificado = identidadRef.current === 'titular';
          const rr = retoRef.current;
          let t = 0;

          // 1) Transiciones (todas antes de decidir qué se dice, para que mensaje y fase vayan juntos).
          switch (f.fase) {
            case 'colocar':
              t = sostenida(listo);
              if (listo) baseRef.current = mezclarMedidas(baseRef.current, medidasRostro(puntos, w, h));
              if (t >= BIEN_MS) {
                if (omitirReconocerRef.current) empezarGesto();
                else ir('reconocer');
              }
              break;
            case 'reconocer':
              t = sostenida(listo);
              if (listo) baseRef.current = mezclarMedidas(baseRef.current, medidasRostro(puntos, w, h));
              if (t >= PERFECTO_MS && identificado) ir('saludo');
              else if (t >= RECONOCER_MAX_MS) empezarGesto();
              break;
            case 'saludo':
              if (f.desde !== null && ahora - f.desde >= SALUDO_MS) empezarGesto();
              break;
            case 'gesto':
              if (!rr) {
                empezarGesto();
              } else {
                rr.detector.actualizar(puntos, w, h);
                if (rr.detector.regresando) {
                  rr.hechos++;
                  ir('bien');
                  mostrarReto();
                }
              }
              break;
            case 'bien':
              if (f.desde !== null && ahora - f.desde >= BIEN_GESTO_MS) {
                if (rr && rr.hechos < rr.total) {
                  nuevoGesto(ahora);
                  ir('gesto');
                } else {
                  cancelarReto();
                  ir('regreso');
                }
              }
              break;
            case 'regreso':
              t = sostenida(listo);
              if (t >= REGRESO_MS) ir('cuenta');
              break;
            case 'cuenta':
              t = sostenida(listo);
              if (!listo && noListoDesdeRef.current !== null && ahora - noListoDesdeRef.current >= CUENTA_PERDIDA_MS) {
                ir('regreso');
              } else if (t >= CUENTA_MS) {
                armado = true;
                ir('regreso');
                void capturar(false);
              }
              break;
          }

          // 2) Qué se dice y qué se ve, según la fase en la que quedó.
          faseVista = f.fase;
          let texto: string;
          switch (f.fase) {
            case 'colocar':
              texto = correccion ?? (listo ? 'Perfecto, así' : textoDelPaso(objetivoRef.current));
              verde = listo;
              break;
            case 'reconocer':
              texto = correccion ?? 'Perfecto, no te muevas';
              verde = listo;
              break;
            case 'saludo':
              texto = `Hola, ${titularRef.current?.nombre.split(' ')[0] ?? ''}`.trim();
              verde = true;
              break;
            case 'gesto': {
              const g = retoRef.current;
              texto = g ? (ahora - g.inicio > AYUDA_GESTO_MS ? AYUDA_GESTO[g.detector.gesto] : TEXTO_GESTO[g.detector.gesto]) : 'Hazlo con calma';
              verde = true;
              break;
            }
            case 'bien':
              texto = '¡Bien!';
              verde = true;
              break;
            case 'regreso':
              texto = correccion ?? (listo ? 'Muy bien, quédate así' : 'Ahora regresa al frente con calma');
              verde = listo;
              break;
            case 'cuenta':
              texto = armado ? '¡Listo! Tomando foto…' : listo ? 'No te muevas' : (correccion ?? 'Vuelve al óvalo y quédate quieto');
              verde = listo || armado;
              cuenta = listo && !armado ? Math.max(1, Math.ceil((CUENTA_MS - t) / 1000)) : null;
              break;
          }

          // 3) Un mensaje dura al menos MENSAJE_MIN_MS; al cambiar de fase cambia al instante (A-192).
          const fijo = mensajeFijoRef.current;
          if (fijo.fase !== f.fase || fijo.texto === '') {
            fijo.fase = f.fase;
            fijo.texto = texto;
            fijo.desde = ahora;
          } else if (texto !== fijo.texto && ahora - fijo.desde >= MENSAJE_MIN_MS) {
            fijo.texto = texto;
            fijo.desde = ahora;
          }
          instruccion = pantallaRef.current
            ? 'Parece una pantalla o foto: pon tu cara real frente a la cámara'
            : identidadRef.current === 'no_titular'
              ? 'El rostro frente a la cámara no es el titular de esta cuenta'
              : fijo.texto;
        }

        siguiente = {
          luz,
          posicion,
          mirada: pose.mirada,
          listo,
          armado,
          cuenta,
          telefono,
          fase: faseVista,
          verde: titularRef.current ? verde : listo,
          instruccion,
        };
      }
      dibujarMalla(mallaRef.current, puntos, w, h, siguiente.verde);
      setCalidad((prev) =>
        prev.luz === siguiente.luz &&
        prev.posicion === siguiente.posicion &&
        prev.mirada === siguiente.mirada &&
        prev.instruccion === siguiente.instruccion &&
        prev.listo === siguiente.listo &&
        prev.fase === siguiente.fase &&
        prev.verde === siguiente.verde &&
        prev.armado === siguiente.armado &&
        prev.cuenta === siguiente.cuenta &&
        prev.telefono === siguiente.telefono
          ? prev
          : siguiente,
      );
      raf = requestAnimationFrame(cuadro);
    }

    (async () => {
      // La cámara se pide al mismo tiempo que se cargan los modelos (no después).
      const camara = navigator.mediaDevices?.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      try {
        setFase({ tipo: 'cargando', progreso: 0 });
        motorRef.current = await cargarMotor((hechos, total) => {
          if (!cancelado) setFase({ tipo: 'cargando', progreso: Math.round((hechos / total) * 100) });
        });
        if (cancelado)
          return void camara?.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => undefined);
        setFase({ tipo: 'iniciando' });
        if (!camara) throw Object.assign(new Error('Sin cámara'), { name: 'NotSupportedError' });
        stream = await camara;
        if (cancelado) return stream.getTracks().forEach((t) => t.stop());
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        setFase({ tipo: 'activo' });
        reiniciarAyuda();
        raf = requestAnimationFrame(cuadro);
      } catch (err) {
        // Si falló la carga, la cámara pudo abrirse: se libera.
        camara?.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => undefined);
        if (!cancelado) setFase({ tipo: 'error', mensaje: mensajeCamara(err) });
      }
    })();

    return () => {
      cancelado = true;
      cancelAnimationFrame(raf);
      clearTimeout(ayudaTimerRef.current);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [
    capturar,
    intento,
    reiniciarAyuda,
    reiniciarIdentidad,
    verificarEnVivo,
    nuevoGesto,
    cancelarReto,
    mostrarReto,
    reportar,
  ]);

  // Sensor de inclinación (Android lo da directo; en iPhone se pidió permiso al tocar el botón).
  useEffect(() => {
    // Solo se confía en el sensor si sus lecturas cambian (en la mano siempre tiembla un poco):
    // algunos navegadores mandan un valor fijo sin tener sensor.
    let primera: number | null = null;
    let real = false;
    const leer = (e: DeviceOrientationEvent) => {
      if (e.beta === null) return;
      primera ??= e.beta;
      real ||= Math.abs(e.beta - primera) > 0.5;
      inclinacionRef.current = real ? Math.abs(e.beta) : null;
    };
    window.addEventListener('deviceorientation', leer);
    return () => window.removeEventListener('deviceorientation', leer);
  }, []);

  const activo = fase.tipo === 'activo';
  const pidiendoGiro = objetivo.tipo !== 'frente' && !calidad.armado;
  const noTitular = !!titular && identidad === 'no_titular';

  // Un solo mensaje a la vez en la zona de arriba (registro): lo más urgente primero (A-179).
  type AvisoZona = { tono: 'verde' | 'ambar' | 'oscuro'; texto: string; icono?: ReactNode; cuenta?: number | null };
  const iconoCabeza =
    objetivo.tipo === 'vertical' ? (
      <CabezaVertical desplazamiento={objetivo.sentido === 'arriba' ? '-4px' : '4px'} />
    ) : objetivo.tipo === 'lado' ? (
      <CabezaGirando signo={objetivo.signo} />
    ) : undefined;
  const avisoZona: AvisoZona | null =
    !activo || capturando || pausado || !ovalo || (!!titular && (pantalla || noTitular))
      ? null
      : titular
        ? calidad.posicion === null && (calidad.fase === 'colocar' || calidad.fase === 'regreso' || calidad.fase === 'cuenta')
          ? { tono: 'oscuro', texto: 'No veo tu cara: ponla en el óvalo' }
          : {
              // Una fase a la vez, con su mensaje y todo en verde junto (A-192).
              tono: calidad.verde ? 'verde' : 'ambar',
              texto: calidad.instruccion,
              cuenta: calidad.cuenta,
              icono:
                calidad.fase === 'gesto' || calidad.fase === 'bien' ? (
                  reto ? <IconoGesto gesto={reto.gesto} regresando={calidad.fase === 'bien'} /> : undefined
                ) : calidad.fase === 'reconocer' ? (
                  <Spinner className="size-5 shrink-0" />
                ) : calidad.fase === 'saludo' ? (
                  <UserCheck className="size-6 shrink-0" />
                ) : calidad.verde ? (
                  <CircleCheck className="size-6 shrink-0" />
                ) : undefined,
            }
        : calidad.telefono
          ? {
              tono: 'ambar',
              texto: `${calidad.telefono === 'bajo' ? 'Sube' : 'Baja'} el teléfono a la altura de tus ojos`,
              icono: <TelefonoMoviendo sube={calidad.telefono === 'bajo'} />,
            }
          : calidad.posicion === null
            ? { tono: 'oscuro', texto: 'No veo tu cara: ponla en el óvalo' }
            : calidad.armado
              ? { tono: 'oscuro', texto: '¡Listo! Tomando foto…', icono: <CircleCheck className="size-6 shrink-0 text-emerald-400" /> }
              : calidad.listo
                ? { tono: 'verde', texto: textoQuieto(objetivo), icono: <CircleCheck className="size-6 shrink-0" />, cuenta: calidad.cuenta }
                : { tono: 'ambar', texto: calidad.instruccion, icono: iconoCabeza };

  return (
    <PantallaCamara
      titulo={titulo}
      etiqueta={etiqueta}
      onCerrar={onCerrar}
      fondo={
        <div ref={visorRef} className="absolute inset-0 overflow-hidden">
          <style>{ANIMACIONES}</style>
          <video
            ref={videoRef}
            playsInline
            muted
            className="absolute inset-0 size-full -scale-x-100 object-cover"
          />
          <canvas ref={mallaRef} className="absolute inset-0 size-full -scale-x-100 object-cover" />
          {activo && ovalo && (
            <div
              className={cn(
                'pointer-events-none absolute rounded-[50%] border-4 border-dashed transition-colors',
                noTitular || pantalla
                  ? 'border-red-500'
                  : (titular ? calidad.verde : calidad.posicion === 'ok')
                    ? 'border-emerald-400'
                    : calidad.posicion === null
                      ? 'border-white'
                      : 'border-amber-400',
              )}
              style={{
                left: ovalo.cx - ovalo.rx,
                top: ovalo.cy - ovalo.ry,
                width: ovalo.rx * 2,
                height: ovalo.ry * 2,
                // Lo de afuera se oscurece para que resalte dónde poner la cara (A-36).
                boxShadow: '0 0 0 100vmax rgba(2, 6, 23, 0.62)',
              }}
            />
          )}

          {activo && titular && !capturando && ovalo && (pantalla || noTitular) && (
            <div
              className="pointer-events-none absolute left-1/2 flex max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-lg"
              style={{ top: Math.max(8, ovalo.cy - ovalo.ry - 20) }}
              role="status"
            >
              {pantalla ? (
                <>
                  <SmartphoneNfc className="size-5 shrink-0" /> Parece una pantalla o foto
                </>
              ) : (
                <>
                  <ShieldAlert className="size-5 shrink-0" /> No eres el titular de esta cuenta
                </>
              )}
            </div>
          )}

          {activo && !capturando && ovalo && calidad.telefono && !reto && (!titular || calidad.fase === 'colocar' || calidad.fase === 'regreso') && (
            <FlechaGuia direccion={calidad.telefono === 'bajo' ? 'arriba' : 'abajo'} ovalo={ovalo} />
          )}

          {activo && !capturando && ovalo && reto && !reto.regresando && DIRECCION_GESTO[reto.gesto] && (
            <FlechaGuia direccion={DIRECCION_GESTO[reto.gesto]!} ovalo={ovalo} />
          )}

          {activo && !titular && !pausado && !capturando && ovalo && pidiendoGiro && !calidad.listo && (
            <FlechaGuia
              direccion={
                objetivo.tipo === 'vertical'
                  ? objetivo.sentido
                  : objetivo.tipo === 'lado' && objetivo.signo === -1
                    ? 'der'
                    : 'izq'
              }
              ovalo={ovalo}
            />
          )}
          {/* Zona fija de mensajes del registro (A-179): siempre debajo de «Foto N de 5», sin tapar la cara ni chocar con la flecha o el panel. */}
          {avisoZona && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3" role="status">
              <div
                className={cn(
                  'flex max-w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-2.5 text-center text-lg leading-tight font-semibold text-white shadow-lg',
                  avisoZona.tono === 'verde' ? 'bg-emerald-600/95' : avisoZona.tono === 'ambar' ? 'bg-amber-500/95' : 'bg-slate-950/80',
                )}
              >
                {avisoZona.icono}
                <span>{avisoZona.texto}</span>
                {avisoZona.cuenta != null && (
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-xl font-bold text-emerald-700" aria-label={`Foto en ${avisoZona.cuenta}`}>
                    {avisoZona.cuenta}
                  </span>
                )}
              </div>
            </div>
          )}

          {rechazo && (
            <Aviso>
              <RefreshCw className="size-12 text-amber-300" />
              <p className="text-lg font-semibold">No se tomó la foto</p>
              <p className="max-w-xs text-sm text-white/80">{rechazo}</p>
            </Aviso>
          )}
          {fotoLista && (
            <Aviso>
              <CircleCheck className="size-14 text-emerald-400" />
              <p className="text-lg font-semibold">¡Foto lista!</p>
            </Aviso>
          )}
          {fase.tipo === 'cargando' && (
            <Aviso>
              <Camera className="size-10 text-platinum-300" />
              <p className="font-medium">Preparando la cámara… {fase.progreso}%</p>
              <div className="h-2 w-48 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{ width: `${fase.progreso}%` }}
                />
              </div>
              <p className="text-xs text-white/70">Puede tardar unos segundos; no cierres esta pantalla</p>
            </Aviso>
          )}
          {activo && !analizando && (
            <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center">
              <span className="flex items-center gap-2 rounded-full bg-slate-950/75 px-4 py-2 text-sm font-medium text-white">
                <Spinner className="size-4" /> Ubicando tu rostro…
              </span>
            </div>
          )}
          {fase.tipo === 'iniciando' && (
            <Aviso>
              <Spinner className="size-8" />
              <p>Abriendo la cámara…</p>
            </Aviso>
          )}
          {fase.tipo === 'error' && (
            <Aviso>
              <CameraOff className="size-10 text-red-300" />
              <p className="font-medium">No se pudo usar la cámara</p>
              <p className="max-w-xs text-sm text-white/80">{fase.mensaje}</p>
              <Button
                size="sm"
                variant="secondary"
                icon={<RefreshCw className="size-4" />}
                onClick={() => setIntento((n) => n + 1)}
              >
                Reintentar
              </Button>
            </Aviso>
          )}
          {capturando && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3" role="status">
              <div className="flex items-center gap-2.5 rounded-2xl bg-slate-950/80 px-4 py-2.5 text-lg font-semibold text-white shadow-lg">
                <Spinner className="size-5" /> Tomando foto… No te muevas
              </div>
            </div>
          )}
        </div>
      }
      panel={
        titular && !pantalla && !noTitular ? undefined : (
        <>
          {indicacion && (
            <p className="text-center text-base leading-tight font-semibold text-slate-900">{indicacion}</p>
          )}
          {activo && !pausado && (
            <>
              {!titular && (
              <div className="flex flex-wrap justify-center gap-1.5 text-xs font-medium">
                <Indicador icono={<Lightbulb className="size-3.5" />} texto="Luz" ok={calidad.luz === 'ok'} />
                <Indicador icono={<Eye className="size-3.5" />} texto={objetivo.tipo === 'frente' ? 'Mira al frente' : 'Postura'} ok={calidad.mirada === 'ok'} />
                <Indicador
                  icono={<Move className="size-3.5" />}
                  texto="Posición"
                  ok={calidad.posicion === 'ok'}
                />
                {lentes && <Indicador icono={<Glasses className="size-3.5" />} texto="Con lentes" ok />}
              </div>
              )}
              {pantalla ? (
                <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-1.5 text-sm text-red-800">
                  <SmartphoneNfc className="size-4 shrink-0" />
                  <span>
                    Parece una pantalla o foto: pon tu cara real.
                    {reportados.includes('pantalla') && ' Se avisó a tu supervisor.'}
                  </span>
                </p>
              ) : noTitular ? (
                <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-1.5 text-sm text-red-800">
                  <ShieldAlert className="size-4 shrink-0" />
                  <span>
                    No eres el titular de esta cuenta.
                    {reportados.includes('no_titular') && ' Se avisó a tu supervisor.'}
                  </span>
                </p>
              ) : null /* el mensaje sale una sola vez, arriba, en la zona fija (A-179, A-192) */}
              {lentes && !titular && (
                <p className="flex items-center justify-center gap-1.5 text-center text-sm text-slate-500">
                  <Glasses className="size-4 shrink-0" /> Si puedes, quítate los lentes: se reconoce mejor.
                </p>
              )}
            </>
          )}
          {/* Sin botón de foto manual (A-181): a los 30 s sin lograr una foto, se ofrece otra salida. */}
          {activo && ayuda && !pausado && !titular && (
            <p role="status" className="rounded-lg bg-slate-100 p-2.5 text-center text-sm text-slate-700">
              {textoAyuda}
            </p>
          )}
          {children}
        </>
        )
      }
    />
  );
}

/** Animaciones de las indicaciones (parpadeo y giro de cabeza). */
const ANIMACIONES = `
@keyframes escaner-parpado { 0%, 60%, 100% { transform: scaleY(1); } 70%, 80% { transform: scaleY(0.08); } }
@keyframes escaner-giro { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(var(--giro, 6px)); } }
@keyframes escaner-vertical { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(var(--giro, 4px)); } }
@keyframes escaner-latido { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.18); } }
@keyframes escaner-empuje { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(var(--dx), var(--dy)); } }
`;

/** Hacia dónde se mueve la cabeza en cada gesto (en el espejo de la cámara); null si no se mueve. */
const DIRECCION_GESTO: Record<Gesto, DireccionGuia | null> = {
  girar_izq: 'izq',
  girar_der: 'der',
  mirar_arriba: 'arriba',
  asentir: 'abajo',
};

type DireccionGuia = 'izq' | 'der' | 'arriba' | 'abajo';

/**
 * Flecha grande y animada dentro del óvalo hacia donde debe mover la cabeza (DA-44). La vista es
 * de espejo: "a tu izquierda" es hacia la izquierda de la pantalla.
 */
function FlechaGuia({ direccion, ovalo }: { direccion: DireccionGuia; ovalo: Ovalo }) {
  const Icono = { izq: ArrowLeft, der: ArrowRight, arriba: ArrowUp, abajo: ArrowDown }[direccion];
  const tam = 64;
  const pos =
    direccion === 'izq'
      ? { left: ovalo.cx - ovalo.rx - tam / 3, top: ovalo.cy - tam / 2 }
      : direccion === 'der'
        ? { left: ovalo.cx + ovalo.rx - (tam * 2) / 3, top: ovalo.cy - tam / 2 }
        : direccion === 'arriba'
          ? { left: ovalo.cx - tam / 2, top: ovalo.cy - ovalo.ry - tam / 3 }
          : { left: ovalo.cx - tam / 2, top: ovalo.cy + ovalo.ry - (tam * 2) / 3 };
  const [dx, dy] = { izq: [-10, 0], der: [10, 0], arriba: [0, -10], abajo: [0, 10] }[direccion];
  return (
    <span
      className="pointer-events-none absolute flex items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-white/80"
      style={
        {
          ...pos,
          width: tam,
          height: tam,
          '--dx': `${dx}px`,
          '--dy': `${dy}px`,
          animation: 'escaner-empuje 0.9s ease-in-out infinite',
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      <Icono className="size-10" strokeWidth={3} />
    </span>
  );
}

/** Teléfono que sube o baja (para "Sube/Baja el teléfono a la altura de tus ojos"). */
function TelefonoMoviendo({ sube }: { sube: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-10 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      style={
        {
          '--dx': '0px',
          '--dy': sube ? '-5px' : '5px',
          animation: 'escaner-empuje 1.1s ease-in-out infinite',
        } as React.CSSProperties
      }
    >
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 18h2" />
    </svg>
  );
}

/** Animación del gesto pedido. */
function IconoGesto({ gesto, regresando }: { gesto: Gesto; regresando: boolean }) {
  if (regresando) return <CircleCheck className="size-8 shrink-0 text-emerald-400" />;
  switch (gesto) {
    case 'girar_izq':
      return <CabezaGirando signo={1} />;
    case 'girar_der':
      return <CabezaGirando signo={-1} />;
    case 'mirar_arriba':
      return <CabezaVertical desplazamiento="-4px" />;
    case 'asentir':
      return <CabezaVertical desplazamiento="4px" />;
  }
}

/** Cara que sube o baja (mirar arriba / bajar la cabeza). */
function CabezaVertical({ desplazamiento }: { desplazamiento: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-8 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <g
        style={
          {
            '--giro': desplazamiento,
            animation: 'escaner-vertical 1.4s ease-in-out infinite',
          } as React.CSSProperties
        }
      >
        <circle cx="9.5" cy="10" r="1" fill="currentColor" />
        <circle cx="14.5" cy="10" r="1" fill="currentColor" />
        <path d="M12 11.5v2.5" />
        <path d="M9.5 16.5h5" />
      </g>
    </svg>
  );
}

/** Cara que se desplaza hacia el lado pedido (en espejo, como el guardia se ve en pantalla). */
function CabezaGirando({ signo }: { signo?: 1 | -1 }) {
  const desplazamiento = signo === 1 ? '-6px' : '6px';
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-7"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <g
        style={
          {
            '--giro': desplazamiento,
            animation: 'escaner-giro 1.4s ease-in-out infinite',
          } as React.CSSProperties
        }
      >
        <circle cx="9.5" cy="10" r="1" fill="currentColor" />
        <circle cx="14.5" cy="10" r="1" fill="currentColor" />
        <path d="M12 11.5v2.5" />
        <path d="M9.5 16.5h5" />
      </g>
    </svg>
  );
}

function Aviso({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/85 p-6 text-center text-white">
      {children}
    </div>
  );
}

function Indicador({ icono, texto, ok }: { icono: ReactNode; texto: string; ok: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 ring-1 ring-inset',
        ok ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200',
      )}
    >
      {icono} {texto} {ok ? '✓' : '✕'}
    </span>
  );
}

/** Puntos de la malla sobre el video: verdes si todo está listo, ámbar si hay que ajustar. */
function dibujarMalla(
  canvas: HTMLCanvasElement | null,
  puntos: Punto[] | null,
  w: number,
  h: number,
  listo: boolean,
) {
  if (!canvas) return;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  if (!puntos) return;
  ctx.fillStyle = listo ? 'rgba(16,185,129,0.8)' : 'rgba(245,158,11,0.8)';
  for (let i = 0; i < puntos.length; i += 2) {
    ctx.beginPath();
    ctx.arc(puntos[i].x * w, puntos[i].y * h, 1.2, 0, 2 * Math.PI);
    ctx.fill();
  }
}

/** Cuadro actual del video en la calidad de la foto (ANCHO_FOTO). */
function fotoDelVideo(video: HTMLVideoElement) {
  const escala = Math.min(1, ANCHO_FOTO / (video.videoWidth || ANCHO_FOTO));
  const foto = document.createElement('canvas');
  foto.width = Math.round((video.videoWidth || ANCHO_FOTO) * escala);
  foto.height = Math.round((video.videoHeight || ANCHO_FOTO * 0.75) * escala);
  foto.getContext('2d')!.drawImage(video, 0, 0, foto.width, foto.height);
  return foto;
}

/** Copia reducida de una imagen o del video (ancho máximo), reutilizando el canvas destino si se pasa. */
function reducir(origen: HTMLVideoElement | HTMLCanvasElement, ancho: number, destino?: HTMLCanvasElement) {
  const ow = origen instanceof HTMLVideoElement ? origen.videoWidth : origen.width;
  const oh = origen instanceof HTMLVideoElement ? origen.videoHeight : origen.height;
  const escala = Math.min(1, ancho / (ow || ancho));
  const c = destino ?? document.createElement('canvas');
  const w = Math.round((ow || ancho) * escala);
  const h = Math.round((oh || ancho * 0.75) * escala);
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  c.getContext('2d', { willReadFrequently: true })!.drawImage(origen, 0, 0, w, h);
  return c;
}
