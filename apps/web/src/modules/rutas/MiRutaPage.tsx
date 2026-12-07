import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, CircleCheck, Circle, Clock, MapPinPlus, Navigation, RefreshCw, TriangleAlert, WifiOff } from 'lucide-react';
import {
  MOTIVOS_VISITA_EXTRA,
  MOTIVO_VISITA_EXTRA_LABEL,
  PRECISION_GPS_MAX_M,
  distanciaMetros,
  type MiRuta,
  type MotivoVisitaExtra,
  type SitioMiRuta,
  type SitioVisita,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Button, Card, EmptyState, FormField, FormModal, Input, Modal, Select, Spinner, VisorFotos, cn, toast } from '../../components/ui';
import { ApiError, mensajeDeError } from '../../core/api';
import { useAuthStore } from '../../core/auth/authStore';
import { comprimirImagen } from '../../core/files/comprimirImagen';
import { formatFechaHora } from '../../core/format/fechas';
import { enviarLlegadasPendientes, encolarLlegada, formularioDeLlegada, llegadaConError, quitarLlegada, useColaRuta } from '../../core/offline/colaRuta';
import { useEnLinea } from '../../core/offline/enLinea';
import { horaEstimada, ultimoContacto } from '../../core/offline/reloj';
import { MENSAJES_SIN_UBICACION, SinUbicacionError, nuevoIdMarca, obtenerUbicacion, type MotivoSinUbicacion, type Ubicacion } from '../asistencia/ubicacion';
import { CamaraRuta, type FotoOrigen } from './CamaraRuta';
import { tituloDia } from './fechasRuta';
import { rutasService, sitiosVisitaGuardados } from './rutas.service';

const LEER_CADA_MS = 15_000;

/** Una lectura del GPS y cuándo se hizo (para usarla como «última ubicación conocida» si después falla). */
type LecturaGps = Ubicacion & { en: Date };

/** La ubicación del celular, leída al abrir y cada 15 segundos mientras la pantalla está a la vista. */
function useUbicacionViva() {
  const [estado, setEstado] = useState<{ ubic: Ubicacion | null; error: MotivoSinUbicacion | null; leyendo: boolean }>({ ubic: null, error: null, leyendo: true });
  const viva = useRef(true);
  const ultima = useRef<LecturaGps | null>(null);

  const leer = useCallback(async () => {
    setEstado((e) => ({ ...e, leyendo: true }));
    try {
      const ubic = await obtenerUbicacion({ fresca: true });
      ultima.current = { ...ubic, en: new Date() };
      if (viva.current) setEstado({ ubic, error: null, leyendo: false });
    } catch (err) {
      if (viva.current) setEstado({ ubic: null, error: err instanceof SinUbicacionError ? err.motivo : 'no_disponible', leyendo: false });
    }
  }, []);

  useEffect(() => {
    viva.current = true;
    void leer();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void leer();
    }, LEER_CADA_MS);
    return () => {
      viva.current = false;
      clearInterval(t);
    };
  }, [leer]);

  return { ...estado, reintentar: leer, ultima: () => ultima.current };
}

/** Lo que se sabe de la ubicación al marcar sin verificar: una lectura nueva, o la última conocida, o nada. */
interface UbicacionDeMarca {
  ubic?: Ubicacion;
  origen?: 'gps' | 'ultima';
  en?: string;
}

async function ubicacionParaMarcar(ultima: LecturaGps | null): Promise<UbicacionDeMarca> {
  try {
    return { ubic: await obtenerUbicacion({ fresca: true }), origen: 'gps' };
  } catch {
    return ultima ? { ubic: ultima, origen: 'ultima', en: ultima.en.toISOString() } : {};
  }
}

type EstadoNormal =
  | { tipo: 'listo'; distanciaM: number }
  | { tipo: 'lejos'; distanciaM: number }
  | { tipo: 'impreciso'; precisionM: number }
  | { tipo: 'sin_gps'; motivo: MotivoSinUbicacion | null }
  | { tipo: 'sin_ubicacion_del_sitio' };
/** Sin internet y sin poder confirmar la ubicación: se puede marcar «sin verificar» (A-160). */
type EstadoBoton = EstadoNormal | { tipo: 'sin_verificar'; razon: EstadoNormal };

function estadoNormal(s: SitioMiRuta, ubic: Ubicacion | null, error: MotivoSinUbicacion | null): EstadoNormal {
  if (s.lat === null || s.lng === null) return { tipo: 'sin_ubicacion_del_sitio' };
  if (!ubic) return { tipo: 'sin_gps', motivo: error };
  if (ubic.precisionM > PRECISION_GPS_MAX_M) return { tipo: 'impreciso', precisionM: ubic.precisionM };
  const distanciaM = distanciaMetros({ lat: s.lat, lng: s.lng }, ubic);
  return distanciaM <= s.radioM ? { tipo: 'listo', distanciaM } : { tipo: 'lejos', distanciaM };
}

/** Con internet el GPS tiene que validar; sin internet, si no valida, se ofrece marcar sin verificar. */
function estadoDelBoton(s: SitioMiRuta, ubic: Ubicacion | null, error: MotivoSinUbicacion | null, enLinea: boolean): EstadoBoton {
  const e = estadoNormal(s, ubic, error);
  return !enLinea && e.tipo !== 'listo' ? { tipo: 'sin_verificar', razon: e } : e;
}

/** Abre Google Maps con la ruta desde donde está hasta el sitio. */
const urlComoLlegar = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;

const metros = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

function textoNormal(e: EstadoNormal, radioM: number): string {
  switch (e.tipo) {
    case 'listo':
      return `Estás en el sitio (${metros(e.distanciaM)})`;
    case 'lejos':
      return `Estás a ${metros(e.distanciaM)}: acércate a menos de ${radioM} m`;
    case 'impreciso':
      return `Ubicación poco precisa (±${Math.round(e.precisionM)} m)`;
    case 'sin_gps':
      return e.motivo ? MENSAJES_SIN_UBICACION[e.motivo].replace('para poder checar', 'para marcar tu llegada') : 'Buscando tu ubicación…';
    case 'sin_ubicacion_del_sitio':
      return 'Este sitio no tiene ubicación registrada: avisa a tu administrador';
  }
}

function textoDelBoton(e: EstadoBoton, radioM: number): string {
  return e.tipo === 'sin_verificar' ? `No pudimos confirmar tu ubicación sin internet. ${textoNormal(e.razon, radioM)}` : textoNormal(e, radioM);
}

/**
 * Mi ruta (A-132): los sitios que me tocan hoy. El botón «Llegué» de cada uno se habilita solo dentro de su radio; al marcarlo
 * se toma la foto del sitio. Sin internet (A-160), si el GPS no logra confirmar, se puede marcar «sin verificar»: se pregunta
 * si ya llegó, se pide la foto y se guarda la mejor ubicación disponible para que el jefe lo revise. Solo quien tiene `rutas.hacer`.
 */
export function MiRutaPage() {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const enLinea = useEnLinea();
  const ubicacion = useUbicacionViva();
  const ruta = useQuery({ queryKey: rutasService.keys.miRuta, queryFn: rutasService.miRuta, refetchInterval: 60_000 });
  const cola = useColaRuta(user?.id);

  const [elegido, setElegido] = useState<SitioMiRuta | null>(null);
  const [camara, setCamara] = useState(false);
  const [confirmar, setConfirmar] = useState<SitioMiRuta | null>(null);
  /** ¿Se está marcando sin verificar? (la ubicación de ese momento se toma al hacer la foto). */
  const sinVerificar = useRef(false);
  const ubicacionDeMarca = useRef<Promise<UbicacionDeMarca> | null>(null);
  const [captura, setCaptura] = useState<{ sitio: SitioMiRuta; foto: File; url: string; sinVerificar: boolean; fotoOrigen: FotoOrigen } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [extra, setExtra] = useState(false);
  const [verFoto, setVerFoto] = useState<string | null>(null);

  useEffect(() => () => void (captura && URL.revokeObjectURL(captura.url)), [captura]);

  // Lo guardado sin conexión cuenta como marcado (con su aviso de «por enviar»).
  const porEnviar = useMemo(() => new Map(cola.filter((m) => m.tipo === 'ruta' && !m.error).map((m) => [m.sitioId, m])), [cola]);
  const extrasPorEnviar = useMemo(() => cola.filter((m) => m.tipo === 'extra' && !m.error), [cola]);
  const conError = cola.filter((m) => m.error);

  const sitios = ruta.data?.sitios ?? [];
  const hechos = sitios.filter((s) => s.visitado || porEnviar.has(s.sitioId)).length;
  const total = sitios.length;

  const elegirFoto = (s: SitioMiRuta, sin: boolean) => {
    setElegido(s);
    sinVerificar.current = sin;
    setCamara(true);
  };

  const alTomarFoto = (f: File, fotoOrigen: FotoOrigen) => {
    setCamara(false);
    if (!elegido) return;
    // Marcando sin verificar, la ubicación se toma ahora, que es cuando se hace la foto en el sitio.
    ubicacionDeMarca.current = sinVerificar.current ? ubicacionParaMarcar(ubicacion.ultima()) : null;
    setCaptura({ sitio: elegido, foto: f, url: URL.createObjectURL(f), sinVerificar: sinVerificar.current, fotoOrigen });
  };

  const enviarLlegada = async () => {
    if (!captura || !user) return;
    const { sitio } = captura;
    setEnviando(true);
    try {
      const foto = await comprimirImagen(captura.foto);
      const idCliente = nuevoIdMarca();

      if (captura.sinVerificar) {
        const loc = (await ubicacionDeMarca.current) ?? {};
        await encolarLlegada({
          idCliente,
          sitioId: sitio.sitioId,
          foto,
          usuarioId: user.id,
          capturadaEn: horaEstimada().toISOString(),
          tipo: 'ruta',
          sitioNombre: sitio.nombre,
          sinVerificar: true,
          fotoOrigen: captura.fotoOrigen,
          lat: loc.ubic?.lat,
          lng: loc.ubic?.lng,
          precisionM: loc.ubic?.precisionM,
          ubicacionOrigen: loc.origen,
          ubicacionEn: loc.en,
          sinConexionDesde: ultimoContacto()?.toISOString(),
        });
        toast.info('Llegada guardada sin verificar: el jefe la revisará cuando haya señal.');
        // Si ya volvió la señal, se manda de una vez.
        if (navigator.onLine) void enviarLlegadasPendientes(user.id).then(() => qc.invalidateQueries({ queryKey: rutasService.keys.todos }));
        setCaptura(null);
        return;
      }

      const ubic = ubicacion.ubic;
      if (!ubic) throw new Error('No hay ubicación: espera a que el GPS te ubique');
      const base = { idCliente, sitioId: sitio.sitioId, lat: ubic.lat, lng: ubic.lng, precisionM: ubic.precisionM, foto, fotoOrigen: captura.fotoOrigen };
      const guardarSinConexion = async () => {
        await encolarLlegada({ ...base, usuarioId: user.id, capturadaEn: horaEstimada().toISOString(), tipo: 'ruta', sitioNombre: sitio.nombre });
        toast.info('Sin conexión: tu llegada quedó guardada y se envía sola cuando haya señal.');
      };
      if (!navigator.onLine) {
        await guardarSinConexion();
      } else {
        try {
          const nueva = await rutasService.llegada(formularioDeLlegada(base));
          qc.setQueryData<MiRuta>(rutasService.keys.miRuta, nueva);
          void qc.invalidateQueries({ queryKey: ['rutas', 'panel'] });
          toast.success(`Llegada marcada: ${sitio.nombre}`);
        } catch (err) {
          if (err instanceof ApiError && err.code === 'NETWORK_ERROR') await guardarSinConexion();
          else throw err;
        }
      }
      setCaptura(null);
    } catch (err) {
      toast.error(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  if (ruta.isPending) {
    return (
      <div className="flex justify-center py-16 text-brand-600">
        <Spinner className="size-8" />
      </div>
    );
  }
  if (ruta.isError) return <EmptyState icon={<WifiOff className="size-10" />} title="No se pudo cargar tu ruta" description="Revisa tu conexión e intenta de nuevo." />;

  return (
    <>
      <PageHeader title="Mi ruta" subtitle={tituloDia(ruta.data.fecha)} />

      <Card className="mb-4 p-4">
        <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
          <div className="h-full rounded-full bg-green-500 transition-all" style={{ width: `${total ? Math.round((hechos / total) * 100) : 0}%` }} />
        </div>
        <p className="mt-2 text-sm text-slate-700">
          {total === 0 ? (
            'Hoy no tienes sitios en tu ruta.'
          ) : (
            <>
              <span className="font-semibold">
                {hechos} de {total}
              </span>{' '}
              {total === 1 ? 'sitio' : 'sitios'}
              {hechos === total && ' ✔ Ruta completa'}
            </>
          )}
        </p>
        {!enLinea && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
            <WifiOff className="size-4" aria-hidden /> Sin conexión: tus llegadas se guardan y se envían solas.
          </p>
        )}
      </Card>

      {conError.map((m) => (
        <div key={m.idCliente} className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
          <p className="font-medium">No se pudo enviar tu {m.tipo === 'extra' ? 'visita extra' : 'llegada'} a {m.sitioNombre}</p>
          <p className="mt-0.5 text-xs">{m.error}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => void llegadaConError(m.idCliente, '').then(() => quitarLlegada(m.idCliente))}>
              Descartar
            </Button>
          </div>
        </div>
      ))}

      {total > 0 && (
        <ul className="grid grid-cols-1 gap-3">
          {sitios.map((s) => {
            const pendiente = porEnviar.get(s.sitioId);
            const marcado = s.visitado || !!pendiente;
            const estado = estadoDelBoton(s, ubicacion.ubic, ubicacion.error, enLinea);
            const sinVer = estado.tipo === 'sin_verificar';
            return (
              <li key={s.sitioId}>
                <Card className={cn('p-4', marcado && 'border-green-200 bg-green-50/50')}>
                  <div className="flex items-start gap-3">
                    {marcado ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-green-600" aria-label="Visitado" /> : <Circle className="mt-0.5 size-5 shrink-0 text-slate-300" aria-label="Pendiente" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold break-words text-slate-900">{s.nombre}</p>
                      <p className="truncate text-xs text-slate-500">
                        {s.cliente}
                        {s.nota ? ` · ${s.nota}` : ''}
                      </p>
                      {s.cubreA && <p className="mt-0.5 text-xs font-medium text-brand-700">Cubres a {s.cubreA}</p>}
                    </div>
                  </div>

                  {s.revision === 'rechazada' && !marcado && (
                    <p className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 pl-3 text-xs text-red-800" role="alert">
                      El jefe rechazó tu llegada: {s.rechazo}. Vuelve a marcarla desde el sitio.
                    </p>
                  )}

                  {marcado ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-8 text-sm text-green-800">
                      {pendiente ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <Clock className="size-4" aria-hidden /> Llegada guardada: por enviar{pendiente.sinVerificar ? ' · sin verificar' : ''}
                        </span>
                      ) : (
                        <span>Llegué {formatFechaHora(s.llegadaEn)}</span>
                      )}
                      {s.sinVerificar && s.revision === 'pendiente' && <span className="text-xs font-medium text-amber-700">Pendiente de revisión del jefe</span>}
                      {s.foto && (
                        <button type="button" className="text-xs font-medium text-brand-700 underline" onClick={() => setVerFoto(s.foto)}>
                          Ver foto
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 pl-8">
                      <p className={cn('mb-2 text-xs', estado.tipo === 'listo' ? 'font-medium text-green-700' : 'text-slate-600')}>{textoDelBoton(estado, s.radioM)}</p>
                      <div className="flex flex-wrap gap-2">
                        {sinVer ? (
                          <Button className="bg-amber-600! hover:bg-amber-700! active:bg-amber-800!" icon={<Camera className="size-4" />} onClick={() => setConfirmar(s)}>
                            Llegué (sin verificar)
                          </Button>
                        ) : (
                          <Button icon={<Camera className="size-4" />} disabled={estado.tipo !== 'listo'} onClick={() => elegirFoto(s, false)}>
                            Llegué
                          </Button>
                        )}
                        {s.lat !== null && s.lng !== null && (
                          <a
                            href={urlComoLlegar(s.lat, s.lng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-11 select-none items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-slate-800 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-slate-50 active:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                            aria-label={`Cómo llegar a ${s.nombre} (abre Google Maps)`}
                          >
                            <Navigation className="size-4" aria-hidden /> Cómo llegar
                          </a>
                        )}
                        {(estado.tipo === 'impreciso' || estado.tipo === 'sin_gps' || (sinVer && (estado.razon.tipo === 'impreciso' || estado.razon.tipo === 'sin_gps'))) && (
                          <Button variant="secondary" icon={<RefreshCw className={cn('size-4', ubicacion.leyendo && 'animate-spin')} />} onClick={() => void ubicacion.reintentar()}>
                            Reintentar ubicación
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {total === 0 && <EmptyState title="Hoy no tienes sitios" description="Si visitas un sitio que no te tocaba, regístralo como visita extra." />}

      {(ruta.data.extras.length > 0 || extrasPorEnviar.length > 0) && (
        <Card className="mt-4 p-4">
          <h2 className="mb-1 text-sm font-semibold text-slate-900">Visitas extra de hoy</h2>
          <ul className="divide-y divide-slate-100">
            {extrasPorEnviar.map((m) => (
              <li key={m.idCliente} className="py-2 text-sm">
                <p className="font-medium text-slate-900">{m.sitioNombre}</p>
                <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                  <Clock className="size-3.5" aria-hidden /> Guardada: por enviar{m.sinVerificar ? ' · sin verificar' : ''}
                </p>
              </li>
            ))}
            {ruta.data.extras.map((x) => (
              <li key={x.id} className="py-2 text-sm">
                <p className="font-medium text-slate-900">{x.sitio}</p>
                <p className="text-xs text-slate-500">
                  {x.motivo === 'otro' ? (x.motivoTexto ?? 'Otro') : MOTIVO_VISITA_EXTRA_LABEL[x.motivo]} · {formatFechaHora(x.registradaEn)}
                  {x.llegada.revision === 'pendiente' && <span className="font-medium text-amber-700"> · Pendiente de revisión del jefe</span>}
                  {x.llegada.revision === 'rechazada' && <span className="font-medium text-red-700"> · Rechazada: {x.llegada.revisionMotivo}</span>}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-4">
        <Button variant="secondary" className="w-full" icon={<MapPinPlus className="size-4" />} onClick={() => setExtra(true)}>
          Visita extra
        </Button>
        <p className="mt-1 text-center text-xs text-slate-500">Para un sitio donde estás y no te tocaba hoy.</p>
      </div>

      {camara && elegido && (
        <CamaraRuta
          sitio={elegido.nombre}
          ubicacion={ubicacion.ubic ?? ubicacion.ultima()}
          onFoto={alTomarFoto}
          onCerrar={() => setCamara(false)}
        />
      )}

      {confirmar && (
        <Modal
          open
          onClose={() => setConfirmar(null)}
          title="¿Ya llegaste?"
          description={confirmar.nombre}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmar(null)}>
                No
              </Button>
              <Button
                onClick={() => {
                  const s = confirmar;
                  setConfirmar(null);
                  elegirFoto(s, true);
                }}
              >
                Sí, ya llegué
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-700">
            No pudimos confirmar tu ubicación sin internet. Se guardará la ubicación que tengamos y el jefe la revisará cuando haya señal. Después te pedimos la foto del sitio.
          </p>
        </Modal>
      )}

      {captura && (
        <Modal
          open
          onClose={() => !enviando && setCaptura(null)}
          title="¿Se ve bien la foto?"
          description={`${captura.sitio.nombre}. Debe verse el sitio, sin rostros.${captura.sinVerificar ? ' Se guardará sin verificar.' : ''}`}
          footer={
            <>
              <Button
                variant="secondary"
                disabled={enviando}
                onClick={() => {
                  const { sitio, sinVerificar: sin } = captura;
                  setCaptura(null);
                  elegirFoto(sitio, sin);
                }}
              >
                Repetir
              </Button>
              <Button loading={enviando} onClick={() => void enviarLlegada()}>
                {captura.sinVerificar ? 'Guardar' : 'Enviar'}
              </Button>
            </>
          }
        >
          <img src={captura.url} alt={`Foto de ${captura.sitio.nombre}`} className="max-h-[60vh] w-full rounded-lg object-contain" />
        </Modal>
      )}

      {extra && (
        <VisitaExtraModal
          ubic={ubicacion.ubic}
          errorUbic={ubicacion.error}
          ultima={ubicacion.ultima}
          enLinea={enLinea}
          usuarioId={user?.id}
          onClose={() => setExtra(false)}
          onListo={(nueva) => {
            if (nueva) qc.setQueryData<MiRuta>(rutasService.keys.miRuta, nueva);
            setExtra(false);
          }}
        />
      )}

      <VisorFotos fotos={verFoto ? [{ url: verFoto }] : []} indice={verFoto ? 0 : null} onClose={() => setVerFoto(null)} />
    </>
  );
}

function VisitaExtraModal({
  ubic,
  errorUbic,
  ultima,
  enLinea,
  usuarioId,
  onClose,
  onListo,
}: {
  ubic: Ubicacion | null;
  errorUbic: MotivoSinUbicacion | null;
  ultima: () => LecturaGps | null;
  enLinea: boolean;
  usuarioId: number | undefined;
  onClose: () => void;
  /** Con la ruta nueva si se envió; sin ella si quedó guardada para enviarse sola. */
  onListo: (ruta: MiRuta | null) => void;
}) {
  // Se elige entre TODOS los sitios (el supervisor decide dónde está): con internet, la lista del servidor (que también se guarda para
  // trabajar sin conexión) y sin internet, la guardada. Si el GPS no confirma que está en el sitio, la visita se envía y queda por revisar.
  const enServidor = useQuery({ queryKey: rutasService.keys.sitiosVisita, queryFn: rutasService.sitiosVisita, enabled: enLinea });
  const guardados = useMemo(() => sitiosVisitaGuardados(), []);
  const sitios = enLinea ? (enServidor.data ?? guardados) : guardados;
  const [camara, setCamara] = useState(false);
  const [fotoOrigen, setFotoOrigen] = useState<FotoOrigen>('app');
  const [buscar, setBuscar] = useState('');
  const [sitioId, setSitioId] = useState('');
  const [motivo, setMotivo] = useState<MotivoVisitaExtra | ''>('');
  const [motivoTexto, setMotivoTexto] = useState('');
  const [nota, setNota] = useState('');
  const [foto, setFoto] = useState<File | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const url = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  // Todos los sitios, por cercanía si hay ubicación y, si no, por nombre; con buscador para encontrar el que sea.
  const lista = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return sitios
      .filter((s) => !q || `${s.cliente} ${s.nombre}`.toLowerCase().includes(q))
      .map((s) => ({ s, d: ubic && s.lat !== null && s.lng !== null ? distanciaMetros({ lat: s.lat, lng: s.lng }, ubic) : null }))
      .sort((a, b) => (a.d !== null && b.d !== null ? a.d - b.d : a.d !== null ? -1 : b.d !== null ? 1 : `${a.s.cliente}${a.s.nombre}`.localeCompare(`${b.s.cliente}${b.s.nombre}`, 'es')))
      .slice(0, 60);
  }, [sitios, buscar, ubic]);

  const enviar = async () => {
    const nuevo: Record<string, string> = {};
    if (!sitioId) nuevo.sitioId = 'Elige el sitio';
    if (!motivo) nuevo.motivo = 'Elige el motivo';
    if (motivo === 'otro' && motivoTexto.trim().length < 3) nuevo.motivoTexto = 'Escribe el motivo';
    if (!foto) nuevo.foto = 'Toma la foto del sitio';
    setErrores(nuevo);
    if (Object.keys(nuevo).length > 0 || !foto || !motivo) return;
    setEnviando(true);
    try {
      const comprimida = await comprimirImagen(foto);
      const comunes = {
        idCliente: nuevoIdMarca(),
        sitioId: Number(sitioId),
        foto: comprimida,
        fotoOrigen,
        motivo,
        motivoTexto: motivo === 'otro' ? motivoTexto.trim() : undefined,
        nota: nota.trim() || undefined,
      };
      if (enLinea) {
        // Con o sin GPS: si no se puede confirmar que está en el sitio, el servidor la deja «sin verificar», por revisar.
        const nueva = await rutasService.visitaExtra(formularioDeLlegada({ ...comunes, lat: ubic?.lat, lng: ubic?.lng, precisionM: ubic?.precisionM }));
        toast.success('Visita extra registrada. Se avisó al administrador.');
        onListo(nueva);
      } else {
        // Sin internet: se guarda con la mejor ubicación que haya y el jefe la revisa cuando llegue.
        if (usuarioId === undefined) throw new Error('No se pudo identificar tu sesión');
        const sitio = sitios.find((s) => s.id === Number(sitioId));
        const loc = ubic ? ({ ubic, origen: 'gps' } as UbicacionDeMarca) : await ubicacionParaMarcar(ultima());
        await encolarLlegada({
          ...comunes,
          usuarioId,
          capturadaEn: horaEstimada().toISOString(),
          tipo: 'extra',
          sitioNombre: sitio?.nombre ?? 'Sitio',
          sinVerificar: true,
          lat: loc.ubic?.lat,
          lng: loc.ubic?.lng,
          precisionM: loc.ubic?.precisionM,
          ubicacionOrigen: loc.origen,
          ubicacionEn: loc.en,
          sinConexionDesde: ultimoContacto()?.toISOString(),
        });
        toast.info('Visita extra guardada: se envía sola cuando haya señal y el jefe la revisará.');
        if (navigator.onLine) void enviarLlegadasPendientes(usuarioId);
        onListo(null);
      }
    } catch (err) {
      toast.error(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  const opciones = lista.map(({ s, d }: { s: SitioVisita; d: number | null }) => ({ value: s.id, label: `${s.cliente} · ${s.nombre}${d !== null ? ` (a ${metros(d)})` : ''}` }));
  const sinLista = sitios.length === 0 && (!enLinea || enServidor.isError);
  // Aviso (no bloquea): si el sitio elegido no se puede confirmar con el GPS, la visita se envía y queda por revisar.
  const elegido = sitios.find((x) => x.id === Number(sitioId));
  const fueraDeRadio =
    elegido === undefined
      ? false
      : elegido.lat === null || elegido.lng === null || !ubic || ubic.precisionM > PRECISION_GPS_MAX_M
        ? true
        : distanciaMetros({ lat: elegido.lat, lng: elegido.lng }, ubic) > elegido.radioM;

  return (
    <FormModal
      title="Visita extra"
      description="Un sitio donde estás y no te tocaba hoy. No cuenta para tu avance."
      onClose={onClose}
      onSubmit={() => void enviar()}
      submitLabel={enLinea ? 'Enviar' : 'Guardar'}
      loading={enviando}
    >
      {sinLista ? (
        <p className="flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <WifiOff className="size-4 shrink-0" aria-hidden /> Sin internet y sin la lista de sitios guardada en este celular. Ábrela una vez con señal para poder hacer visitas extra sin conexión.
        </p>
      ) : (
        <>
          {!enLinea && (
            <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden /> Sin conexión: elige el sitio de la lista guardada. Se guarda la ubicación que haya y el jefe la revisa cuando haya señal.
            </p>
          )}
          <FormField label="Buscar sitio">
            <Input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Nombre del sitio o del cliente" />
          </FormField>
          <FormField label="Sitio donde estás" required error={errores.sitioId} hint={sitios.length > 60 && !buscar ? 'Escribe arriba para encontrar el sitio entre todos.' : undefined}>
            <Select
              value={sitioId}
              onChange={(e) => setSitioId(e.target.value)}
              options={opciones}
              placeholder={enLinea && enServidor.isPending && sitios.length === 0 ? 'Cargando sitios…' : 'Elige el sitio'}
            />
          </FormField>
          {enLinea && !ubic && !elegido && (
            <p className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              <TriangleAlert className="size-4 shrink-0" aria-hidden /> {errorUbic ? MENSAJES_SIN_UBICACION[errorUbic] : 'Buscando tu ubicación…'} Puedes elegir el sitio igual.
            </p>
          )}
          {fueraDeRadio && (
            <p role="status" className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> No estás en ese sitio o no pudimos confirmarlo: la visita se envía y queda por revisar.
            </p>
          )}
          <FormField label="Motivo" required error={errores.motivo}>
            <Select
              value={motivo}
              onChange={(e) => setMotivo(e.target.value as MotivoVisitaExtra)}
              options={MOTIVOS_VISITA_EXTRA.map((m) => ({ value: m, label: MOTIVO_VISITA_EXTRA_LABEL[m] }))}
              placeholder="Elige el motivo"
            />
          </FormField>
          {motivo === 'otro' && (
            <FormField label="¿Cuál?" required error={errores.motivoTexto}>
              <Input value={motivoTexto} onChange={(e) => setMotivoTexto(e.target.value)} maxLength={150} />
            </FormField>
          )}
          <FormField label="Nota (opcional)">
            <Input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} />
          </FormField>
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">
              Foto del sitio <span className="text-red-600">*</span>
            </p>
            {url && <img src={url} alt="Foto de la visita" className="mb-2 max-h-48 w-full rounded-lg object-contain" />}
            <Button type="button" variant="secondary" icon={<Camera className="size-4" />} onClick={() => (sitioId ? setCamara(true) : setErrores((e) => ({ ...e, sitioId: 'Elige primero el sitio: se imprime en la foto' })))}>
              {foto ? 'Repetir foto' : 'Tomar foto del sitio'}
            </Button>
            {errores.foto && <p className="mt-1 text-xs text-red-600">{errores.foto}</p>}
            {camara && (
              <CamaraRuta
                sitio={elegido?.nombre ?? 'el sitio'}
                ubicacion={ubic ?? ultima()}
                onFoto={(f, origen) => {
                  setFoto(f);
                  setFotoOrigen(origen);
                  setCamara(false);
                }}
                onCerrar={() => setCamara(false)}
              />
            )}
          </div>
        </>
      )}
    </FormModal>
  );
}
