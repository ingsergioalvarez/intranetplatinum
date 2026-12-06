import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, RotateCcw, ScanFace, ShieldAlert } from 'lucide-react';
import { TIPO_MARCACION_LABEL, type ChecadaZona } from '@platinum/shared';
import { Button, Spinner, toast } from '../../components/ui';
import { ApiError } from '../../core/api';
import { useAuthStore } from '../../core/auth/authStore';
import { asistenciaService } from '../asistencia/asistencia.service';
import { formatHora } from '../asistencia/formato';
import { EscanerRostro, type Captura, type Titular } from '../asistencia/rostro/EscanerRostro';
import { RostroAjenoFondo, RostroAjenoPanel } from '../asistencia/RostroAjeno';
import { rostroAjenoDe, type RostroAjeno } from '../asistencia/datosRostroAjeno';
import { PantallaCamara } from '../asistencia/rostro/PantallaCamara';
import { nuevoIdMarca, type Ubicacion } from '../asistencia/ubicacion';
import { checadasService } from './checadas.service';
import type { MotivoElegido } from './MotivoFueraZonaModal';

/** Lo que acompaña a la checada y se resuelve al enviarla: la ubicación (si la hay), el motivo y la nota. */
export interface ContextoBase {
  ubicacion: Ubicacion | null;
  motivo: { motivoFuera: string; motivoTexto?: string } | null;
  nota: string;
}

/** El contexto de las checadas en zonas (supervisores y administradores). */
export interface ContextoChecada extends ContextoBase {
  motivo: MotivoElegido | null;
}

type Paso =
  | { tipo: 'bloqueado'; titulo: string; mensaje: string; ajeno?: RostroAjeno }
  | { tipo: 'camara' }
  | { tipo: 'confirmar'; captura: Captura }
  | { tipo: 'verificando'; captura: Captura }
  | { tipo: 'noCoincide' };

/**
 * Entrada / salida en zonas con foto y reconocimiento facial, a pantalla completa (A-119a): la misma cámara de los guardias
 * (rostro en vivo, anti pantallas, gesto al azar), sin pedir sitio. Si no hay GPS o no hay señal no se bloquea: la checada se
 * envía sin ubicación o se guarda en el celular.
 */
export function CamaraChecada<C extends ContextoBase = ContextoChecada>({
  tipo,
  lugar,
  contexto,
  onCerrar,
  onRegistrada,
  onFaltaMotivo,
  guardarSinConexion,
  enviar = checadasService.checarConFoto,
}: {
  tipo: 'entrada' | 'salida';
  /** Dónde está, para mostrarlo al confirmar: "Zona Norte", "Fuera de las zonas"… */
  lugar: string;
  contexto: () => Promise<C>;
  onCerrar: () => void;
  onRegistrada: (c: ChecadaZona) => void;
  /** El servidor dice que hace falta el motivo (por ejemplo, la ubicación cambió): se cierra la cámara y se pide. */
  onFaltaMotivo: () => void;
  /** Guarda la checada en el celular si no hay conexión; devuelve la checada local. */
  guardarSinConexion: (c: Captura, ctx: C, intento: number, idCliente: string) => Promise<ChecadaZona>;
  /** A dónde se manda la checada con foto; por omisión, el Checador de zonas. */
  enviar?: (form: FormData) => Promise<ChecadaZona>;
}) {
  const [paso, setPaso] = useState<Paso>({ tipo: 'camara' });
  const [intento, setIntento] = useState(1);
  /** Ya se la reconoció en esta checada: al repetir la foto no se vuelve a reconocer ni a saludar (A-192). */
  const [reconocido, setReconocido] = useState(false);
  const idRef = useRef('');
  const nombre = useAuthStore((s) => s.user?.nombre ?? '');
  const titulo = TIPO_MARCACION_LABEL[tipo];

  // Verificación en vivo del titular y reporte (con foto) de los intentos rechazados: los mismos que usan los guardias.
  const titular = useMemo<Titular>(
    () => ({
      nombre,
      verificar: (descriptor, conLentes) =>
        asistenciaService.verificarRostro(descriptor, conLentes).catch((e: unknown) => {
          if (e instanceof ApiError && e.code === 'NETWORK_ERROR') return 'sin_rostro' as const;
          throw e;
        }),
      onIncidencia: (motivo, foto, descriptor) => {
        const form = new FormData();
        form.append('tipo', tipo);
        form.append('motivo', motivo);
        if (descriptor) form.append('descriptor', JSON.stringify(descriptor));
        form.append('foto', foto, 'intento.jpg');
        asistenciaService.reportarIncidencia(form).catch(() => undefined);
      },
    }),
    [nombre, tipo],
  );

  const captura = paso.tipo === 'confirmar' || paso.tipo === 'verificando' ? paso.captura : null;
  useEffect(() => () => void (captura && URL.revokeObjectURL(captura.url)), [captura]);

  const registrar = async (c: Captura) => {
    setPaso({ tipo: 'verificando', captura: c });
    try {
      const ctx = await contexto();
      const idCliente = nuevoIdMarca();
      idRef.current = idCliente;
      if (!navigator.onLine) {
        onRegistrada(await guardarSinConexion(c, ctx, intento, idCliente));
        return;
      }
      const form = new FormData();
      form.append('idCliente', idCliente);
      form.append('horaCelular', new Date().toISOString());
      form.append('tipo', tipo);
      if (ctx.ubicacion) {
        form.append('lat', String(ctx.ubicacion.lat));
        form.append('lng', String(ctx.ubicacion.lng));
        form.append('precisionM', String(ctx.ubicacion.precisionM));
      }
      if (ctx.motivo) {
        form.append('motivoFuera', ctx.motivo.motivoFuera);
        if (ctx.motivo.motivoTexto) form.append('motivoTexto', ctx.motivo.motivoTexto);
      }
      if (ctx.nota.trim()) form.append('nota', ctx.nota.trim());
      form.append('intento', String(intento));
      if (c.descriptor) form.append('descriptor', JSON.stringify(c.descriptor));
      if (c.conLentes) form.append('conLentes', 'true');
      if (c.posiblePantalla) form.append('posiblePantalla', 'true');
      if (c.vida != null) form.append('vidaPantalla', String(c.vida));
      form.append('foto', c.foto, 'checada.jpg');
      onRegistrada(await enviar(form));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
        // La red se cayó al enviar: se guarda con el mismo id (si la checada sí llegó, el servidor no la duplica).
        try {
          onRegistrada(await guardarSinConexion(c, await contexto(), intento, idRef.current));
          return;
        } catch {
          // No se pudo guardar: se muestra el error de abajo.
        }
      }
      if (err instanceof ApiError && err.code === 'MOTIVO_FUERA_DE_ZONA') {
        onFaltaMotivo();
        return;
      }
      const ajeno = rostroAjenoDe(err, 'marca');
      if (ajeno) {
        setPaso({ tipo: 'bloqueado', titulo: 'No eres el titular de esta cuenta', mensaje: err instanceof Error ? err.message : '', ajeno });
        return;
      }
      if (err instanceof ApiError && err.code === 'ROSTRO_NO_COINCIDE') {
        setIntento((n) => n + 1);
        setPaso({ tipo: 'noCoincide' });
        return;
      }
      toast.error(err instanceof Error ? err.message : 'No se pudo registrar');
      setPaso({ tipo: 'confirmar', captura: c });
    }
  };

  if (paso.tipo === 'bloqueado') {
    return (
      <PantallaCamara
        titulo={titulo}
        onCerrar={onCerrar}
        fondo={
          paso.ajeno ? (
            <RostroAjenoFondo a={paso.ajeno} />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
              <ShieldAlert className="size-16 text-red-400" />
              <p className="text-xl font-semibold">{paso.titulo}</p>
              <p className="max-w-xs text-white/80">{paso.mensaje}</p>
            </div>
          )
        }
        panel={
          paso.ajeno ? (
            <RostroAjenoPanel a={paso.ajeno} onCerrar={onCerrar} />
          ) : (
            <Button size="lg" fullWidth onClick={onCerrar}>
              Cerrar
            </Button>
          )
        }
      />
    );
  }

  if (paso.tipo === 'camara') {
    return (
      <EscanerRostro
        titulo={titulo}
        onCerrar={onCerrar}
        titular={titular}
        yaReconocido={reconocido}
        onCaptura={(c) => {
          setReconocido(true);
          setPaso({ tipo: 'confirmar', captura: c });
        }}
      />
    );
  }

  if (paso.tipo === 'noCoincide') {
    return (
      <PantallaCamara
        titulo={titulo}
        onCerrar={onCerrar}
        fondo={
          <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <p className="text-6xl">🙁</p>
            <p className="text-xl font-semibold">No pudimos reconocerte</p>
            <ul className="space-y-1 text-left text-white/80">
              <li>• Quítate gorra, cubrebocas o lentes oscuros</li>
              <li>• Busca un lugar con mejor luz</li>
              <li>• Mira de frente a la cámara</li>
            </ul>
          </div>
        }
        panel={
          <>
            <p className="text-center text-sm text-slate-600">Solo el titular de la cuenta puede checar.</p>
            <Button size="lg" fullWidth onClick={() => setPaso({ tipo: 'camara' })}>
              Intentar de nuevo
            </Button>
          </>
        }
      />
    );
  }

  const verificando = paso.tipo === 'verificando';
  return (
    <PantallaCamara
      titulo={titulo}
      onCerrar={onCerrar}
      cerrarDeshabilitado={verificando}
      fondo={
        <>
          <img src={paso.captura.url} alt="Tu foto" className="size-full -scale-x-100 object-cover" />
          {verificando && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/70 text-white">
              <Spinner className="size-8" />
              <p className="font-medium">Verificando tu rostro…</p>
            </div>
          )}
        </>
      }
      panel={
        <>
          <p className="text-center text-lg font-semibold">¿Registrar tu {titulo.toLowerCase()}?</p>
          <p className="flex items-center justify-center gap-1.5 text-sm text-slate-600">
            <MapPin className="size-4" /> {lugar} · {formatHora(new Date())}
          </p>
          <Button size="lg" fullWidth loading={verificando} icon={<ScanFace className="size-5" />} onClick={() => void registrar(paso.captura)}>
            Registrar
          </Button>
          <Button variant="secondary" fullWidth disabled={verificando} icon={<RotateCcw className="size-4" />} onClick={() => setPaso({ tipo: 'camara' })}>
            Repetir foto
          </Button>
        </>
      }
    />
  );
}
