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
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Button, Card, EmptyState, FormField, FormModal, Input, Modal, Select, Spinner, VisorFotos, cn, toast } from '../../components/ui';
import { ApiError, mensajeDeError } from '../../core/api';
import { useAuthStore } from '../../core/auth/authStore';
import { comprimirImagen } from '../../core/files/comprimirImagen';
import { formatFechaHora } from '../../core/format/fechas';
import { useEnLinea } from '../../core/offline/enLinea';
import { encolarLlegada, formularioDeLlegada, llegadaConError, quitarLlegada, useColaRuta } from '../../core/offline/colaRuta';
import { horaEstimada } from '../../core/offline/reloj';
import { MENSAJES_SIN_UBICACION, SinUbicacionError, nuevoIdMarca, obtenerUbicacion, type MotivoSinUbicacion, type Ubicacion } from '../asistencia/ubicacion';
import { tituloDia } from './fechasRuta';
import { rutasService } from './rutas.service';

const LEER_CADA_MS = 15_000;

/** La ubicación del celular, leída al abrir y cada 15 segundos mientras la pantalla está a la vista. */
function useUbicacionViva() {
  const [estado, setEstado] = useState<{ ubic: Ubicacion | null; error: MotivoSinUbicacion | null; leyendo: boolean }>({ ubic: null, error: null, leyendo: true });
  const viva = useRef(true);

  const leer = useCallback(async () => {
    setEstado((e) => ({ ...e, leyendo: true }));
    try {
      const ubic = await obtenerUbicacion({ fresca: true });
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

  return { ...estado, reintentar: leer };
}

type EstadoBoton = { tipo: 'listo'; distanciaM: number } | { tipo: 'lejos'; distanciaM: number } | { tipo: 'impreciso'; precisionM: number } | { tipo: 'sin_gps'; motivo: MotivoSinUbicacion | null } | { tipo: 'sin_ubicacion_del_sitio' };

function estadoDelBoton(s: SitioMiRuta, ubic: Ubicacion | null, error: MotivoSinUbicacion | null): EstadoBoton {
  if (s.lat === null || s.lng === null) return { tipo: 'sin_ubicacion_del_sitio' };
  if (!ubic) return { tipo: 'sin_gps', motivo: error };
  if (ubic.precisionM > PRECISION_GPS_MAX_M) return { tipo: 'impreciso', precisionM: ubic.precisionM };
  const distanciaM = distanciaMetros({ lat: s.lat, lng: s.lng }, ubic);
  return distanciaM <= s.radioM ? { tipo: 'listo', distanciaM } : { tipo: 'lejos', distanciaM };
}

/** Abre Google Maps con la ruta desde donde está hasta el sitio. */
const urlComoLlegar = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;

const metros = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

function textoDelBoton(e: EstadoBoton, radioM: number): string {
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

/**
 * Mi ruta (A-132): los sitios que me tocan hoy. El botón «Llegué» de cada uno se habilita solo dentro de su radio; al marcarlo
 * se toma la foto del sitio. Funciona sin internet: la llegada queda guardada en el celular y se envía sola. Solo quien tiene
 * `rutas.hacer`.
 */
export function MiRutaPage() {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const enLinea = useEnLinea();
  const ubicacion = useUbicacionViva();
  const ruta = useQuery({ queryKey: rutasService.keys.miRuta, queryFn: rutasService.miRuta, refetchInterval: 60_000 });
  const cola = useColaRuta(user?.id);

  const entrada = useRef<HTMLInputElement>(null);
  const [elegido, setElegido] = useState<SitioMiRuta | null>(null);
  const [captura, setCaptura] = useState<{ sitio: SitioMiRuta; foto: File; url: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [extra, setExtra] = useState(false);
  const [verFoto, setVerFoto] = useState<string | null>(null);

  useEffect(() => () => void (captura && URL.revokeObjectURL(captura.url)), [captura]);

  // Lo guardado sin conexión cuenta como marcado (con su aviso de «por enviar»).
  const porEnviar = useMemo(() => new Map(cola.filter((m) => m.tipo === 'ruta' && !m.error).map((m) => [m.sitioId, m])), [cola]);
  const conError = cola.filter((m) => m.error);

  const sitios = ruta.data?.sitios ?? [];
  const hechos = sitios.filter((s) => s.visitado || porEnviar.has(s.sitioId)).length;
  const total = sitios.length;

  const elegirFoto = (s: SitioMiRuta) => {
    setElegido(s);
    entrada.current?.click();
  };

  const alTomarFoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || !elegido) return;
    setCaptura({ sitio: elegido, foto: f, url: URL.createObjectURL(f) });
  };

  const enviarLlegada = async () => {
    if (!captura || !user || !ubicacion.ubic) return;
    const { sitio } = captura;
    const ubic = ubicacion.ubic;
    setEnviando(true);
    try {
      const foto = await comprimirImagen(captura.foto);
      const base = { idCliente: nuevoIdMarca(), sitioId: sitio.sitioId, lat: ubic.lat, lng: ubic.lng, precisionM: ubic.precisionM, foto };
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
          <p className="font-medium">No se pudo enviar tu llegada a {m.sitioNombre}</p>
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
            const pendiente = porEnviar.has(s.sitioId);
            const marcado = s.visitado || pendiente;
            const estado = estadoDelBoton(s, ubicacion.ubic, ubicacion.error);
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

                  {marcado ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-8 text-sm text-green-800">
                      {pendiente ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <Clock className="size-4" aria-hidden /> Llegada guardada: por enviar
                        </span>
                      ) : (
                        <span>Llegué {formatFechaHora(s.llegadaEn)}</span>
                      )}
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
                        <Button icon={<Camera className="size-4" />} disabled={estado.tipo !== 'listo'} onClick={() => elegirFoto(s)}>
                          Llegué
                        </Button>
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
                        {(estado.tipo === 'impreciso' || estado.tipo === 'sin_gps') && (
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

      {ruta.data.extras.length > 0 && (
        <Card className="mt-4 p-4">
          <h2 className="mb-1 text-sm font-semibold text-slate-900">Visitas extra de hoy</h2>
          <ul className="divide-y divide-slate-100">
            {ruta.data.extras.map((x) => (
              <li key={x.id} className="py-2 text-sm">
                <p className="font-medium text-slate-900">{x.sitio}</p>
                <p className="text-xs text-slate-500">
                  {x.motivo === 'otro' ? (x.motivoTexto ?? 'Otro') : MOTIVO_VISITA_EXTRA_LABEL[x.motivo]} · {formatFechaHora(x.registradaEn)}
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
        <p className="mt-1 text-center text-xs text-slate-500">Para un sitio donde estás y no te tocaba hoy. Necesita internet.</p>
      </div>

      <input ref={entrada} type="file" accept="image/*" capture="environment" className="hidden" onChange={alTomarFoto} aria-hidden tabIndex={-1} />

      {captura && (
        <Modal
          open
          onClose={() => !enviando && setCaptura(null)}
          title="¿Se ve bien la foto?"
          description={`${captura.sitio.nombre}. Debe verse el sitio, sin rostros.`}
          footer={
            <>
              <Button
                variant="secondary"
                disabled={enviando}
                onClick={() => {
                  const sitio = captura.sitio;
                  setCaptura(null);
                  elegirFoto(sitio);
                }}
              >
                Repetir
              </Button>
              <Button loading={enviando} onClick={() => void enviarLlegada()}>
                Enviar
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
          enLinea={enLinea}
          onClose={() => setExtra(false)}
          onListo={(nueva) => {
            qc.setQueryData<MiRuta>(rutasService.keys.miRuta, nueva);
            setExtra(false);
            toast.success('Visita extra registrada. Se avisó al administrador.');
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
  enLinea,
  onClose,
  onListo,
}: {
  ubic: Ubicacion | null;
  errorUbic: MotivoSinUbicacion | null;
  enLinea: boolean;
  onClose: () => void;
  onListo: (ruta: MiRuta) => void;
}) {
  const cercanos = useQuery({
    queryKey: ['rutas', 'cercanos', ubic?.lat, ubic?.lng],
    queryFn: () => rutasService.cercanos(ubic!.lat, ubic!.lng),
    enabled: enLinea && !!ubic,
  });
  const entrada = useRef<HTMLInputElement>(null);
  const [sitioId, setSitioId] = useState('');
  const [motivo, setMotivo] = useState<MotivoVisitaExtra | ''>('');
  const [motivoTexto, setMotivoTexto] = useState('');
  const [nota, setNota] = useState('');
  const [foto, setFoto] = useState<File | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const url = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const enviar = async () => {
    const nuevo: Record<string, string> = {};
    if (!sitioId) nuevo.sitioId = 'Elige el sitio donde estás';
    if (!motivo) nuevo.motivo = 'Elige el motivo';
    if (motivo === 'otro' && motivoTexto.trim().length < 3) nuevo.motivoTexto = 'Escribe el motivo';
    if (!foto) nuevo.foto = 'Toma la foto del sitio';
    setErrores(nuevo);
    if (Object.keys(nuevo).length > 0 || !ubic || !foto || !motivo) return;
    setEnviando(true);
    try {
      const comprimida = await comprimirImagen(foto);
      const form = formularioDeLlegada({
        idCliente: nuevoIdMarca(),
        sitioId: Number(sitioId),
        lat: ubic.lat,
        lng: ubic.lng,
        precisionM: ubic.precisionM,
        foto: comprimida,
        motivo,
        motivoTexto: motivo === 'otro' ? motivoTexto.trim() : undefined,
        nota: nota.trim() || undefined,
      });
      onListo(await rutasService.visitaExtra(form));
    } catch (err) {
      toast.error(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <FormModal title="Visita extra" description="Un sitio donde estás y no te tocaba hoy. No cuenta para tu avance." onClose={onClose} onSubmit={() => void enviar()} submitLabel="Enviar" loading={enviando}>
      {!enLinea ? (
        <p className="flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <WifiOff className="size-4 shrink-0" aria-hidden /> La visita extra necesita internet. Inténtalo cuando tengas señal.
        </p>
      ) : !ubic ? (
        <p className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          <TriangleAlert className="size-4 shrink-0" aria-hidden /> {errorUbic ? MENSAJES_SIN_UBICACION[errorUbic] : 'Buscando tu ubicación…'}
        </p>
      ) : (
        <>
          <FormField label="Sitio donde estás" required error={errores.sitioId} hint={cercanos.isSuccess && cercanos.data.length === 0 ? 'No hay ningún sitio cerca de ti: acércate al sitio.' : undefined}>
            <Select
              value={sitioId}
              onChange={(e) => setSitioId(e.target.value)}
              options={(cercanos.data ?? []).map((s) => ({ value: s.id, label: `${s.cliente} · ${s.nombre} (a ${metros(s.distanciaM)})` }))}
              placeholder={cercanos.isPending ? 'Buscando sitios cerca…' : 'Elige el sitio'}
            />
          </FormField>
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
            <Button type="button" variant="secondary" icon={<Camera className="size-4" />} onClick={() => entrada.current?.click()}>
              {foto ? 'Repetir foto' : 'Tomar foto del sitio'}
            </Button>
            {errores.foto && <p className="mt-1 text-xs text-red-600">{errores.foto}</p>}
            <input
              ref={entrada}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              aria-hidden
              tabIndex={-1}
              onChange={(e) => {
                setFoto(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
          </div>
        </>
      )}
    </FormModal>
  );
}
