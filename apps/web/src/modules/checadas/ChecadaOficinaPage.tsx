import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, LogIn, LogOut, MapPin, MapPinOff, RefreshCw, ScanFace, ShieldCheck, WifiOff, type LucideIcon } from 'lucide-react';
import { distanciaMetros, puntoEnZona, type ChecadaZona } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Button, EmptyState, Modal, Spinner, cn } from '../../components/ui';
import { useEnLinea } from '../../core/offline/enLinea';
import { pedirBienvenidaRostro } from '../asistencia/bienvenidaRostroEvento';
import { formatDiaLargo, formatHora } from '../asistencia/formato';
import { ConsejosCamara } from '../asistencia/rostro/ConsejosCamara';
import { debeMostrarConsejos } from '../asistencia/rostro/consejos';
import { pedirSensorInclinacion } from '../asistencia/rostro/inclinacion';
import { precargarMotor } from '../asistencia/rostro/motor';
import { MENSAJES_SIN_UBICACION, SinUbicacionError, obtenerUbicacion, type Ubicacion } from '../asistencia/ubicacion';
import { pedirAvisoPrivacidad } from '../privacidad/avisoPrivacidadEvento';
import { useAvisoPrivacidad } from '../privacidad/useAvisoPrivacidad';
import { Aviso, HoyCard } from './ChecadaZonaPage';
import { CamaraChecada, type ContextoBase } from './CamaraChecada';
import { MotivoOficinaModal, type MotivoOficinaElegido } from './MotivoOficinaModal';
import { checadasService } from './checadas.service';

const BOTONES: { tipo: 'entrada' | 'salida'; icon: LucideIcon; texto: string; accion: string }[] = [
  { tipo: 'entrada', icon: LogIn, texto: 'Checar entrada en oficinas', accion: 'checar tu entrada' },
  { tipo: 'salida', icon: LogOut, texto: 'Checar salida de oficinas', accion: 'checar tu salida' },
];

type EstadoUbicacion = { estado: 'buscando' } | { estado: 'ok'; ubicacion: Ubicacion } | { estado: 'error'; error: SinUbicacionError };

/**
 * Un guardia checa en las oficinas de Platinum (A-119b): solo dentro del círculo de la zona base, con motivo obligatorio y foto
 * con rostro. Va aparte de su turno (sin retardo ni falta). Necesita conexión y ubicación.
 */
export function ChecadaOficinaPage() {
  const qc = useQueryClient();
  const { sinAceptar: sinAviso } = useAvisoPrivacidad();
  const enLinea = useEnLinea();
  const estado = useQuery({
    queryKey: ['checadas', 'oficina', 'estado'],
    queryFn: checadasService.estadoOficina,
    refetchInterval: () => (navigator.onLine ? 60_000 : false),
  });
  const data = estado.data;
  const base = data?.zonas[0] ?? null;
  const faltaRostro = data?.rostro.estado === 'sin_registro' || data?.rostro.estado === 'rechazado';

  useEffect(() => {
    const t = setTimeout(precargarMotor, 800);
    return () => clearTimeout(t);
  }, []);

  const [ubic, setUbic] = useState<EstadoUbicacion>({ estado: 'buscando' });
  const [ahora, setAhora] = useState(() => new Date());
  const actualizarUbicacion = useCallback(async () => {
    setUbic({ estado: 'buscando' });
    try {
      setUbic({ estado: 'ok', ubicacion: await obtenerUbicacion() });
    } catch (err) {
      setUbic({ estado: 'error', error: err as SinUbicacionError });
    }
  }, []);
  useEffect(() => {
    void actualizarUbicacion();
    const reloj = setInterval(() => setAhora(new Date()), 30_000);
    return () => clearInterval(reloj);
  }, [actualizarUbicacion]);

  const ubicacion = ubic.estado === 'ok' ? ubic.ubicacion : null;
  const dentro = !!ubicacion && !!base && puntoEnZona(base, ubicacion);
  // A cuántos metros del borde del círculo está (solo si la base es un círculo).
  const metrosFuera =
    ubicacion && base && !dentro && base.forma === 'circulo' && base.radioM
      ? Math.max(0, Math.round(distanciaMetros(ubicacion, { lat: base.lat, lng: base.lng }) - base.radioM))
      : null;

  const [motivoPara, setMotivoPara] = useState<'entrada' | 'salida' | null>(null);
  const [consejos, setConsejos] = useState<'entrada' | 'salida' | null>(null);
  const [camara, setCamara] = useState<'entrada' | 'salida' | null>(null);
  const [resultado, setResultado] = useState<ChecadaZona | null>(null);
  const motivo = useRef<MotivoOficinaElegido | null>(null);

  // La ubicación se toma fresca al enviar: es obligatoria y decide si está dentro.
  const contexto = async (): Promise<ContextoBase> => ({ ubicacion: await obtenerUbicacion({ fresca: true }), motivo: motivo.current, nota: '' });

  const abrirCamara = (tipo: 'entrada' | 'salida') => {
    if (debeMostrarConsejos()) {
      setConsejos(tipo);
      return;
    }
    pedirSensorInclinacion();
    setCamara(tipo);
  };

  if (estado.isPending) {
    return (
      <div className="flex justify-center py-16 text-brand-600">
        <Spinner className="size-8" />
      </div>
    );
  }
  if (estado.isError || !data) {
    return (
      <EmptyState
        title="No se pudo cargar"
        description="Revisa tu conexión: para checar en las oficinas necesitas internet."
        action={<Button onClick={() => estado.refetch()}>Reintentar</Button>}
      />
    );
  }

  const bloqueado = sinAviso || faltaRostro || !enLinea || !base || !dentro;

  return (
    <>
      <PageHeader title="Checar en oficinas" subtitle={formatDiaLargo(ahora)} />

      <div className="max-w-md space-y-4">
        {!enLinea && (
          <Aviso tono="warning" icon={WifiOff}>
            <p className="font-medium">Sin conexión</p>
            <p>Para checar en las oficinas necesitas internet.</p>
          </Aviso>
        )}

        {!base ? (
          <Aviso tono="warning" icon={MapPinOff}>
            <p className="font-medium">Todavía no hay zona de oficinas</p>
            <p>Avisa a tu administrador: debe marcar la zona base de Zonas.</p>
          </Aviso>
        ) : ubic.estado === 'buscando' ? (
          <Aviso tono="neutral" icon={MapPin}>
            <p className="flex items-center gap-2 font-medium">
              <Spinner className="size-4" /> Buscando tu ubicación…
            </p>
          </Aviso>
        ) : ubic.estado === 'error' ? (
          <Aviso tono="warning" icon={MapPinOff}>
            <p className="font-medium">Sin ubicación</p>
            <p>{MENSAJES_SIN_UBICACION[ubic.error.motivo]}</p>
            <p>Para checar en las oficinas necesitamos saber dónde estás.</p>
            <div className="mt-2">
              <Button size="sm" variant="secondary" icon={<RefreshCw className="size-4" />} onClick={() => void actualizarUbicacion()}>
                Buscar de nuevo
              </Button>
            </div>
          </Aviso>
        ) : dentro ? (
          <Aviso tono="ok" icon={Building2}>
            <p className="font-medium">Estás en: {base.nombre}</p>
            <p>Puedes checar. Te pediremos el motivo.</p>
          </Aviso>
        ) : (
          <Aviso tono="warning" icon={MapPinOff}>
            <p className="font-medium">Estás fuera de las oficinas</p>
            <p>{metrosFuera !== null ? `Estás a ${metrosFuera} m: acércate para poder checar.` : 'Acércate para poder checar.'}</p>
            <div className="mt-2">
              <Button size="sm" variant="secondary" icon={<RefreshCw className="size-4" />} onClick={() => void actualizarUbicacion()}>
                Actualizar ubicación
              </Button>
            </div>
          </Aviso>
        )}

        <div className="space-y-2">
          {BOTONES.map(({ tipo, icon: Icon, texto }) => {
            const permitido = data.permitidas.includes(tipo) && !bloqueado;
            const principal = permitido && tipo === data.permitidas[0];
            return (
              <button
                key={tipo}
                type="button"
                disabled={!permitido}
                onClick={() => setMotivoPara(tipo)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-4 font-semibold transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
                  principal
                    ? 'h-16 bg-brand-700 text-lg text-white shadow-sm active:bg-brand-900'
                    : permitido
                      ? 'h-13 bg-white text-slate-800 ring-1 ring-inset ring-slate-300 active:bg-slate-100'
                      : 'h-13 bg-slate-100 text-slate-400',
                )}
              >
                <Icon className={principal ? 'size-6' : 'size-5'} />
                {texto}
              </button>
            );
          })}
        </div>

        {sinAviso && (
          <Aviso tono="warning" icon={ShieldCheck}>
            <p className="font-medium">Falta aceptar el aviso de privacidad</p>
            <p>Lo necesitas para poder checar: explica cómo usamos tu rostro.</p>
            <button
              type="button"
              onClick={pedirAvisoPrivacidad}
              className="mt-2 inline-flex h-10 items-center rounded-lg bg-amber-700 px-4 font-medium text-white active:bg-amber-800"
            >
              Leer y aceptar
            </button>
          </Aviso>
        )}
        {faltaRostro && !sinAviso && (
          <Aviso tono="warning" icon={ScanFace}>
            <p className="font-medium">Antes de checar, registra tu rostro</p>
            <p>Se hace una sola vez, desde tu Checador.</p>
            <button
              type="button"
              onClick={pedirBienvenidaRostro}
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-amber-700 px-4 font-medium text-white active:bg-amber-800"
            >
              <ScanFace className="size-4" /> Registrar mi rostro
            </button>
          </Aviso>
        )}

        <HoyCard data={data} cola={[]} />
      </div>

      {motivoPara && (
        <MotivoOficinaModal
          accion={BOTONES.find((b) => b.tipo === motivoPara)?.accion ?? 'checar'}
          onCancelar={() => setMotivoPara(null)}
          onContinuar={(m) => {
            const tipo = motivoPara;
            motivo.current = m;
            setMotivoPara(null);
            abrirCamara(tipo);
          }}
        />
      )}

      {consejos && (
        <ConsejosCamara
          onCancelar={() => setConsejos(null)}
          onContinuar={() => {
            setCamara(consejos);
            setConsejos(null);
          }}
        />
      )}

      {camara && base && (
        <CamaraChecada
          tipo={camara}
          lugar={base.nombre}
          contexto={contexto}
          enviar={checadasService.checarOficinaConFoto}
          onCerrar={() => {
            setCamara(null);
            motivo.current = null;
          }}
          onFaltaMotivo={() => {
            const tipo = camara;
            setCamara(null);
            setMotivoPara(tipo);
          }}
          // En las oficinas no se guarda para después: sin internet no se checa.
          guardarSinConexion={() => Promise.reject(new Error('Para checar en las oficinas necesitas internet'))}
          onRegistrada={(c) => {
            setCamara(null);
            motivo.current = null;
            setResultado(c);
            void qc.invalidateQueries({ queryKey: ['checadas', 'oficina'] });
          }}
        />
      )}

      <Modal
        open={resultado !== null}
        onClose={() => setResultado(null)}
        size="sm"
        title={resultado?.tipo === 'salida' ? 'Salida checada' : 'Entrada checada'}
        footer={<Button onClick={() => setResultado(null)}>Listo</Button>}
      >
        {resultado && (
          <div className="space-y-2 text-sm text-slate-700">
            <p className="flex items-center gap-1.5">
              <Building2 className="size-4" aria-hidden /> {formatHora(new Date(resultado.registradaEn))} · {resultado.zona?.nombre ?? 'Oficinas'}
            </p>
            {resultado.motivoFuera && <p>Motivo: {resultado.motivoFuera}</p>}
            <p>Quedó aparte de tu turno: no cuenta como retardo ni falta.</p>
          </div>
        )}
      </Modal>
    </>
  );
}
