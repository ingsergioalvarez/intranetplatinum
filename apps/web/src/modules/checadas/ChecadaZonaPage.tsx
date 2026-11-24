import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coffee, LogIn, LogOut, MapPin, MapPinOff, RefreshCw, ScanFace, ShieldCheck, TriangleAlert, Utensils, WifiOff, type LucideIcon } from 'lucide-react';
import {
  clasificarPunto,
  permitidasEnZona,
  textoMotivoFuera,
  type AlertaMarcacion,
  type ChecadaZona,
  type EstadoChecadaZona,
  type TipoMarcacion,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Button, ConfirmDialog, EmptyState, Input, Modal, Spinner, cn, toast } from '../../components/ui';
import { ApiError } from '../../core/api';
import { useAuthStore } from '../../core/auth/authStore';
import { useEnLinea } from '../../core/offline/enLinea';
import { encolarChecada, useColaZona, type ChecadaPendiente } from '../../core/offline/colaZona';
import { horaEstimada } from '../../core/offline/reloj';
import { formatDiaLargo, formatHora } from '../asistencia/formato';
import { CapturaRegistro } from '../asistencia/rostro/CapturaRegistro';
import { ConsejosCamara } from '../asistencia/rostro/ConsejosCamara';
import { debeMostrarConsejos } from '../asistencia/rostro/consejos';
import { pedirSensorInclinacion } from '../asistencia/rostro/inclinacion';
import { precargarMotor } from '../asistencia/rostro/motor';
import { formularioRostro } from '../asistencia/rostro/registro';
import { MENSAJES_SIN_UBICACION, SinUbicacionError, nuevoIdMarca, obtenerUbicacion, type Ubicacion } from '../asistencia/ubicacion';
import { pedirAvisoPrivacidad } from '../privacidad/avisoPrivacidadEvento';
import { useAvisoPrivacidad } from '../privacidad/useAvisoPrivacidad';
import { CamaraChecada, type ContextoChecada } from './CamaraChecada';
import { MotivoFueraZonaModal, type MotivoElegido } from './MotivoFueraZonaModal';
import { checadasService } from './checadas.service';

const BOTONES: { tipo: TipoMarcacion; icon: LucideIcon }[] = [
  { tipo: 'entrada', icon: LogIn },
  { tipo: 'inicio_comida', icon: Coffee },
  { tipo: 'fin_comida', icon: Utensils },
  { tipo: 'salida', icon: LogOut },
];

const ACCION: Partial<Record<TipoMarcacion, string>> = {
  entrada: 'Checar entrada',
  inicio_comida: 'Salir a comer',
  fin_comida: 'Regresar de comer',
  salida: 'Checar salida',
};
const CONFIRMAR: Partial<Record<TipoMarcacion, string>> = {
  entrada: '¿Checar tu entrada?',
  inicio_comida: '¿Salir a comer?',
  fin_comida: '¿Regresar de comer?',
  salida: '¿Checar tu salida?',
};
const PARA: Partial<Record<TipoMarcacion, string>> = {
  entrada: 'checar tu entrada',
  inicio_comida: 'salir a comer',
  fin_comida: 'regresar de comer',
  salida: 'checar tu salida',
};
const CHECADA: Partial<Record<TipoMarcacion, string>> = {
  entrada: 'Entrada checada',
  inicio_comida: 'Salida a comer checada',
  fin_comida: 'Regreso de comer checado',
  salida: 'Salida checada',
};
const HORA_DE: Partial<Record<TipoMarcacion, string>> = {
  entrada: 'Entrada',
  inicio_comida: 'Salió a comer',
  fin_comida: 'Regresó',
  salida: 'Salida',
};

type EstadoUbicacion = { estado: 'buscando' } | { estado: 'ok'; ubicacion: Ubicacion } | { estado: 'error'; error: SinUbicacionError };

/** Ubicación sin bloquear: sin GPS (o sin permiso) devuelve null y la checada sale con la alerta "sin ubicación". */
const ubicacionOpcional = (fresca: boolean) => obtenerUbicacion({ fresca }).catch(() => null);

/**
 * Checador de supervisores y administradores en zonas (A-119a): sin sitio ni turno y sin bloquear nunca por la ubicación. Dice
 * en qué zona está (o que está fuera de todas, o que no hay ubicación). Solo pide motivo si hay señal y está fuera de TODAS las
 * zonas; sin GPS o sin internet checa igual, con alerta, y se guarda en el celular hasta poder enviarla.
 */
export function ChecadaZonaPage() {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { sinAceptar: sinAviso } = useAvisoPrivacidad();
  const estado = useQuery({
    queryKey: checadasService.keys.estado,
    queryFn: checadasService.estado,
    refetchInterval: () => (navigator.onLine ? 60_000 : false),
  });
  const cola = useColaZona(user?.id);
  const enLinea = useEnLinea();
  const data = estado.data;

  const permitidas = useMemo<TipoMarcacion[]>(() => {
    if (!data) return [];
    // Lo que ya checó sin conexión cuenta para saber qué sigue, aunque aún no llegue al servidor.
    const ultima = cola.at(-1);
    return ultima ? permitidasEnZona(ultima.tipo) : data.permitidas;
  }, [data, cola]);

  // Sin rostro registrado (o rechazado) no se puede checar nada: todos lo registran primero.
  const faltaRostro = data?.rostro.estado === 'sin_registro' || data?.rostro.estado === 'rechazado';
  const conCamara = faltaRostro || permitidas.some((t) => t === 'entrada' || t === 'salida');
  useEffect(() => {
    if (!conCamara) return;
    const t = setTimeout(precargarMotor, 800);
    return () => clearTimeout(t);
  }, [conCamara]);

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
  const zonas = data?.zonas ?? [];
  const misZonas = data?.misZonas ?? [];
  const clasif = ubicacion && zonas.length > 0 ? clasificarPunto(zonas, misZonas, ubicacion) : null;
  const fuera = !!ubicacion && zonas.length > 0 && !clasif?.zona;
  const lugar = !ubicacion ? 'Sin ubicación' : clasif?.zona ? clasif.zona.nombre : zonas.length > 0 ? 'Fuera de las zonas' : 'Tu ubicación';

  const [nota, setNota] = useState('');
  const [motivoPara, setMotivoPara] = useState<TipoMarcacion | null>(null);
  const [pendiente, setPendiente] = useState<TipoMarcacion | null>(null);
  const [consejos, setConsejos] = useState<'entrada' | 'salida' | null>(null);
  const [camara, setCamara] = useState<'entrada' | 'salida' | null>(null);
  const [resultado, setResultado] = useState<ChecadaZona | null>(null);
  const [registrando, setRegistrando] = useState(false);
  /** Motivo elegido para la acción en curso (se manda con la checada). */
  const motivo = useRef<MotivoElegido | null>(null);

  const contexto = async (fresca = true): Promise<ContextoChecada> => ({ ubicacion: await ubicacionOpcional(fresca), motivo: motivo.current, nota });

  /** Guarda en el celular una checada que no se pudo enviar. Clasifica con las zonas guardadas para mostrarla. */
  const guardarLocal = async (d: {
    idCliente: string;
    tipo: TipoMarcacion;
    ctx: ContextoChecada;
    foto?: Blob;
    descriptor?: number[];
    conLentes?: boolean;
    intento?: number;
  }): Promise<ChecadaZona> => {
    if (!user) throw new Error('No se pudo guardar la checada');
    const u = d.ctx.ubicacion;
    const c = u && zonas.length > 0 ? clasificarPunto(zonas, misZonas, u) : null;
    const capturadaEn = horaEstimada().toISOString();
    const pendienteLocal: ChecadaPendiente = {
      idCliente: d.idCliente,
      usuarioId: user.id,
      tipo: d.tipo,
      ...(u ? { lat: u.lat, lng: u.lng, precisionM: u.precisionM } : {}),
      intento: d.intento ?? 1,
      descriptor: d.descriptor,
      conLentes: d.conLentes,
      foto: d.foto,
      horaCelular: new Date().toISOString(),
      capturadaEn,
      motivoFuera: d.ctx.motivo?.motivoFuera,
      motivoTexto: d.ctx.motivo?.motivoTexto,
      nota: d.ctx.nota.trim() || undefined,
      zonaNombre: c?.zona?.nombre ?? null,
    };
    await encolarChecada(pendienteLocal);
    return aChecadaLocal(pendienteLocal);
  };

  const alRegistrar = (c: ChecadaZona) => {
    setPendiente(null);
    setCamara(null);
    motivo.current = null;
    setResultado(c);
    void qc.invalidateQueries({ queryKey: checadasService.keys.all });
  };

  const enviarSinFoto = useMutation({
    mutationFn: async (tipo: TipoMarcacion) => {
      const ctx = await contexto();
      const idCliente = nuevoIdMarca();
      // Sin conexión (o sin llegar al servidor) la comida se guarda en el celular y se envía sola.
      if (!navigator.onLine) return guardarLocal({ idCliente, tipo, ctx });
      try {
        return await checadasService.checar({
          idCliente,
          tipo: tipo as 'inicio_comida' | 'fin_comida',
          ...(ctx.ubicacion ?? {}),
          horaCelular: new Date().toISOString(),
          ...(ctx.motivo ?? {}),
          ...(ctx.nota.trim() ? { nota: ctx.nota.trim() } : {}),
        });
      } catch (err) {
        if (err instanceof ApiError && err.code === 'NETWORK_ERROR') return guardarLocal({ idCliente, tipo, ctx });
        throw err;
      }
    },
    onSuccess: alRegistrar,
    onError: (err, tipo) => {
      setPendiente(null);
      if (err instanceof ApiError && err.code === 'MOTIVO_FUERA_DE_ZONA') {
        setMotivoPara(tipo);
        return;
      }
      toast.error(err instanceof Error ? err.message : 'No se pudo checar');
    },
  });

  const registrarRostro = useMutation({
    mutationFn: (form: FormData) => checadasService.registrarRostro(form),
    onSuccess: () => {
      setRegistrando(false);
      toast.success('¡Listo! Tu rostro quedó registrado; ya puedes checar');
      void qc.invalidateQueries({ queryKey: checadasService.keys.all });
    },
    onError: (err) => toast.error((err instanceof Error ? err.message : 'No se pudo registrar tu rostro') + (err instanceof ApiError && err.status === 409 ? '. Se avisó a quien te revisa.' : '')),
  });

  const abrirCamara = (tipo: 'entrada' | 'salida') => {
    if (debeMostrarConsejos()) {
      setConsejos(tipo);
      return;
    }
    pedirSensorInclinacion();
    setCamara(tipo);
  };

  /** Ya con el motivo (si hacía falta): la comida se confirma y la entrada o la salida abren la cámara. */
  const continuar = (tipo: TipoMarcacion, m: MotivoElegido | null) => {
    motivo.current = m;
    if (tipo === 'entrada' || tipo === 'salida') abrirCamara(tipo);
    else setPendiente(tipo);
  };

  const accionar = (tipo: TipoMarcacion) => {
    // Con señal y fuera de todas las zonas se pide el motivo (en cualquier zona, aunque no sea la suya, no).
    if (fuera && enLinea) setMotivoPara(tipo);
    else continuar(tipo, null);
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
        title="No se pudo cargar tu asistencia"
        description="Revisa tu conexión."
        action={<Button onClick={() => estado.refetch()}>Reintentar</Button>}
      />
    );
  }

  const bloqueado = sinAviso || faltaRostro;

  return (
    <>
      <PageHeader title={`Hola, ${user?.nombre ?? ''}`} subtitle={formatDiaLargo(ahora)} />

      <div className="max-w-md space-y-4">
        {(!enLinea || cola.length > 0) && <SinConexionAviso enLinea={enLinea} pendientes={cola} />}

        <UbicacionZonaCard
          ubic={ubic}
          clasif={clasif}
          fuera={fuera}
          hayZonas={zonas.length > 0}
          misZonas={data.zonas.filter((z) => misZonas.includes(z.id)).map((z) => z.nombre)}
          nota={nota}
          onNota={setNota}
          onReintentar={() => void actualizarUbicacion()}
        />

        <div className="space-y-2">
          {BOTONES.map(({ tipo, icon: Icon }) => {
            const permitido = permitidas.includes(tipo) && !bloqueado;
            const principal = permitido && tipo === permitidas[0];
            return (
              <button
                key={tipo}
                type="button"
                disabled={!permitido}
                onClick={() => accionar(tipo)}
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
                {ACCION[tipo]}
                {tipo === 'inicio_comida' && permitido && <span className="ml-auto text-xs font-normal opacity-70">Opcional</span>}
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
            <p>
              {data.rostro.estado === 'rechazado'
                ? `Tu registro anterior fue rechazado${data.rostro.motivoRechazo ? `: ${data.rostro.motivoRechazo}` : ''}. Regístralo de nuevo.`
                : 'Todos lo hacen una sola vez: son 5 fotos para que el sistema te reconozca.'}
            </p>
            {!enLinea && <p className="font-medium">Necesitas conexión para registrarlo.</p>}
            <button
              type="button"
              disabled={!enLinea}
              onClick={() => {
                pedirSensorInclinacion();
                setRegistrando(true);
              }}
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-amber-700 px-4 font-medium text-white active:bg-amber-800 disabled:opacity-50"
            >
              <ScanFace className="size-4" /> Registrar mi rostro
            </button>
          </Aviso>
        )}
        {data.rostro.estado === 'pendiente' && (
          <Aviso tono="ok" icon={ScanFace}>
            <p className="font-medium">Tu rostro está en revisión</p>
            <p>Puedes checar normalmente.</p>
          </Aviso>
        )}

        <HoyCard data={data} cola={cola} />
      </div>

      {registrando && (
        <CapturaRegistro
          titulo="Registra tu rostro"
          onCerrar={() => setRegistrando(false)}
          guardando={registrarRostro.isPending}
          textoGuardar="Enviar"
          onGuardar={(capturas) => registrarRostro.mutate(formularioRostro(capturas))}
        />
      )}

      {motivoPara && (
        <MotivoFueraZonaModal
          accion={PARA[motivoPara] ?? 'checar'}
          onCancelar={() => setMotivoPara(null)}
          onContinuar={(m) => {
            const tipo = motivoPara;
            setMotivoPara(null);
            continuar(tipo, m);
          }}
        />
      )}

      <ConfirmDialog
        open={pendiente !== null}
        title={pendiente ? (CONFIRMAR[pendiente] ?? '') : ''}
        description={
          <>
            {formatHora(new Date())} · {lugar}
          </>
        }
        confirmLabel="Registrar"
        loading={enviarSinFoto.isPending}
        onConfirm={() => pendiente && enviarSinFoto.mutate(pendiente)}
        onCancel={() => {
          setPendiente(null);
          motivo.current = null;
        }}
      />

      {consejos && (
        <ConsejosCamara
          onCancelar={() => setConsejos(null)}
          onContinuar={() => {
            setCamara(consejos);
            setConsejos(null);
          }}
        />
      )}

      {camara && (
        <CamaraChecada
          tipo={camara}
          lugar={lugar}
          contexto={() => contexto()}
          onCerrar={() => {
            setCamara(null);
            motivo.current = null;
          }}
          onFaltaMotivo={() => {
            const tipo = camara;
            setCamara(null);
            setMotivoPara(tipo);
          }}
          guardarSinConexion={(c, ctx, intento, idCliente) =>
            guardarLocal({ idCliente, tipo: camara, ctx, foto: c.foto, descriptor: c.descriptor ?? undefined, conLentes: c.conLentes, intento })
          }
          onRegistrada={alRegistrar}
        />
      )}

      <ResultadoModal checada={resultado} onClose={() => setResultado(null)} />
    </>
  );
}

/** La checada guardada en el celular, con la forma de las que ya están en el servidor (para mostrarla). */
function aChecadaLocal(p: ChecadaPendiente): ChecadaZona {
  const alertas: AlertaMarcacion[] = ['enviada_sin_conexion'];
  if (p.lat === undefined) alertas.push('sin_ubicacion');
  const fuera = p.lat !== undefined && !p.zonaNombre && !!p.motivoFuera;
  return {
    id: 0,
    tipo: p.tipo,
    registradaEn: p.capturadaEn,
    zona: p.zonaNombre ? { id: null, nombre: p.zonaNombre } : null,
    fueraDeZona: fuera,
    motivoFuera: p.motivoFuera ? textoMotivoFuera(p.motivoFuera, p.motivoTexto) : null,
    nota: p.nota ?? null,
    lat: p.lat ?? null,
    lng: p.lng ?? null,
    precisionM: p.precisionM ?? null,
    alertas,
    foto: null,
  };
}

function UbicacionZonaCard({
  ubic,
  clasif,
  fuera,
  hayZonas,
  misZonas,
  nota,
  onNota,
  onReintentar,
}: {
  ubic: EstadoUbicacion;
  clasif: ReturnType<typeof clasificarPunto> | null;
  fuera: boolean;
  hayZonas: boolean;
  misZonas: string[];
  nota: string;
  onNota: (t: string) => void;
  onReintentar: () => void;
}) {
  if (ubic.estado === 'buscando') {
    return (
      <Aviso tono="neutral" icon={MapPin}>
        <p className="flex items-center gap-2 font-medium">
          <Spinner className="size-4" /> Buscando tu ubicación…
        </p>
      </Aviso>
    );
  }
  if (ubic.estado === 'error') {
    return (
      <Aviso tono="warning" icon={MapPinOff}>
        <p className="font-medium">Sin ubicación</p>
        <p>{MENSAJES_SIN_UBICACION[ubic.error.motivo]}</p>
        <p>Puedes checar igual: quedará con la alerta «sin ubicación».</p>
        <div className="mt-2 space-y-2">
          <Input value={nota} onChange={(e) => onNota(e.target.value)} placeholder="Nota (opcional): por qué no hay ubicación" maxLength={200} aria-label="Nota" />
          <Button size="sm" variant="secondary" icon={<RefreshCw className="size-4" />} onClick={onReintentar}>
            Buscar de nuevo
          </Button>
        </div>
      </Aviso>
    );
  }
  if (!hayZonas) {
    return (
      <Aviso tono="neutral" icon={MapPin}>
        <p className="font-medium">Todavía no hay zonas registradas</p>
        <p>Puedes checar: quedará guardada tu ubicación.</p>
      </Aviso>
    );
  }
  if (fuera) {
    return (
      <Aviso tono="warning" icon={MapPinOff}>
        <p className="font-medium">Fuera de las zonas</p>
        <p>Al checar te pediremos el motivo. No te impide checar.</p>
      </Aviso>
    );
  }
  const zona = clasif!.zona!;
  return (
    <Aviso tono="ok" icon={MapPin}>
      <p className="font-medium">
        Estás en: {zona.nombre}
        {zona.esBase && ' ★'}
      </p>
      {clasif!.otra && misZonas.length > 0 && <p>Tu zona asignada: {misZonas.join(', ')}. No se te pide nada: solo queda anotado.</p>}
    </Aviso>
  );
}

export function Aviso({ tono, icon: Icon, children }: { tono: 'ok' | 'warning' | 'neutral'; icon: LucideIcon; children: ReactNode }) {
  return (
    <div
      className={cn(
        'flex gap-3 rounded-xl p-3 text-sm ring-1 ring-inset',
        tono === 'ok' && 'bg-emerald-50 text-emerald-900 ring-emerald-200',
        tono === 'warning' && 'bg-amber-50 text-amber-900 ring-amber-200',
        tono === 'neutral' && 'bg-white text-slate-700 ring-slate-200',
      )}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 space-y-0.5">{children}</div>
    </div>
  );
}

function SinConexionAviso({ enLinea, pendientes }: { enLinea: boolean; pendientes: ChecadaPendiente[] }) {
  return (
    <Aviso tono="warning" icon={enLinea ? RefreshCw : WifiOff}>
      {!enLinea && <p className="font-medium">Sin conexión</p>}
      {!enLinea && <p>Puedes checar: tu checada se guarda en el celular y se envía sola cuando vuelva la señal.</p>}
      {pendientes.length > 0 && (
        <p className="font-medium">
          {pendientes.length} {pendientes.length === 1 ? 'checada pendiente' : 'checadas pendientes'} de enviar
        </p>
      )}
      {pendientes.some((p) => p.error) && (
        <p className="flex items-center gap-1 text-red-700">
          <TriangleAlert className="size-4" /> El servidor rechazó una: {pendientes.find((p) => p.error)?.error}
        </p>
      )}
    </Aviso>
  );
}

export function HoyCard({ data, cola }: { data: EstadoChecadaZona; cola: ChecadaPendiente[] }) {
  const j = data.jornada;
  const filas = [
    ...(j ? [j.entrada, j.inicioComida, j.finComida, j.salida].filter((c): c is ChecadaZona => !!c).map((c) => ({ ...c, pendiente: false })) : []),
    ...cola.map((p) => ({ ...aChecadaLocal(p), pendiente: true })),
  ];
  if (filas.length === 0) return null;
  return (
    <section className="rounded-xl bg-white p-3 ring-1 ring-inset ring-slate-200">
      <h2 className="mb-2 text-sm font-semibold text-slate-800">Hoy</h2>
      <ul className="space-y-1.5 text-sm">
        {filas.map((f, i) => (
          <li key={`${f.id}-${i}`} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium text-slate-900">{HORA_DE[f.tipo]}</span>
            <span className="tabular-nums text-slate-700">{formatHora(new Date(f.registradaEn))}</span>
            <span className="text-slate-500">· {textoLugar(f)}</span>
            {f.pendiente && <span className="text-xs font-medium text-amber-700">Pendiente de enviar</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

const textoLugar = (c: ChecadaZona) =>
  c.zona ? c.zona.nombre : c.alertas.includes('sin_ubicacion') ? 'Sin ubicación' : c.fueraDeZona ? `Fuera de las zonas${c.motivoFuera ? ` (${c.motivoFuera})` : ''}` : 'Ubicación guardada';

function ResultadoModal({ checada, onClose }: { checada: ChecadaZona | null; onClose: () => void }) {
  return (
    <Modal open={checada !== null} onClose={onClose} size="sm" title={checada ? (CHECADA[checada.tipo] ?? 'Checada registrada') : ''} footer={<Button onClick={onClose}>Listo</Button>}>
      {checada && (
        <div className="space-y-2 text-sm text-slate-700">
          <p className="flex items-center gap-1.5">
            <MapPin className="size-4" aria-hidden /> {formatHora(new Date(checada.registradaEn))} · {textoLugar(checada)}
          </p>
          {checada.id === 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Se guardó en tu celular y se enviará cuando haya señal.</p>}
          {checada.alertas.includes('otra_zona') && <p>Estabas en una zona que no es la tuya: solo queda anotado.</p>}
          {checada.alertas.includes('sin_ubicacion') && <p>Quedó con la alerta «sin ubicación».</p>}
        </div>
      )}
    </Modal>
  );
}

