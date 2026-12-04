import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Glasses, Lightbulb, ScanFace, Smartphone, UserRoundX } from 'lucide-react';
import { PERMISOS, ROLES } from '@platinum/shared';
import { Button, Modal, toast } from '../../components/ui';
import { ApiError } from '../../core/api';
import { hasPermission, hasRole, useAuthStore } from '../../core/auth/authStore';
import { asistenciaService } from './asistencia.service';
import { useAvisoPrivacidad } from '../privacidad/useAvisoPrivacidad';
import { alPedirBienvenidaRostro } from './bienvenidaRostroEvento';
import { RostroAjenoModal } from './RostroAjeno';
import { rostroAjenoDe, type RostroAjeno } from './datosRostroAjeno';
import { CapturaRegistro } from './rostro/CapturaRegistro';
import { GuiaTelefono } from './rostro/GuiaTelefono';
import { pedirSensorInclinacion } from './rostro/inclinacion';
import { formularioRostro } from './rostro/registro';

/** Tras "Ahora no" vuelve a salir pasado este tiempo (o al refrescar la página). */
const VUELVE_A_SALIR_MS = 30 * 60_000;

const PASOS = [
  // Los lentes no son obligatorios (A-50, D-025): quien los necesita para ver la pantalla se los deja, pero las 5 fotos iguales (A-177).
  { icono: Glasses, texto: 'Lentes: es mejor sin ellos, pero no es obligatorio. Si los dejas, tómate las 5 fotos igual' },
  { icono: UserRoundX, texto: 'Quítate la gorra y el cubrebocas' },
  { icono: Smartphone, texto: 'Sostén el teléfono a la altura de tus ojos' },
  { icono: Lightbulb, texto: 'Busca buena luz, sin ventana detrás' },
  { icono: ScanFace, texto: 'Sigue las flechas: son 5 fotos' },
];

/**
 * Primera vez del guardia (DA-43): si no tiene rostro registrado (o se lo rechazaron), al abrir la
 * app le pide registrarlo, sin tener que buscar dónde. "Ahora no" la oculta 30 minutos (un refresh
 * la vuelve a mostrar); al intentar checar sale otra vez, y también desde el aviso del Checador.
 */
export function BienvenidaRostro() {
  const user = useAuthStore((s) => s.user);
  const esGuardia = hasRole(user, [ROLES.GUARDIA]) && hasPermission(user, PERMISOS.ASISTENCIA_MARCAR);
  const qc = useQueryClient();
  const [cerrada, setCerrada] = useState(false);
  const [capturando, setCapturando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  /** La cámara reconoció a otra persona al registrar (A-164): se explica qué pasó y qué hacer. */
  const [ajeno, setAjeno] = useState<RostroAjeno | null>(null);

  const estado = useQuery({
    queryKey: asistenciaService.keys.estado,
    queryFn: asistenciaService.estado,
    enabled: esGuardia,
  });
  const rostro = estado.data?.rostro;
  const falta = !!rostro && (rostro.estado === 'sin_registro' || rostro.estado === 'rechazado');
  // Primero el aviso de privacidad (A-68): sin aceptarlo no se registra el rostro.
  const { sinAceptar: sinAviso } = useAvisoPrivacidad();
  const visible = esGuardia && falta && !cerrada && !sinAviso;

  // Al intentar checar o tocar el aviso del Checador.
  useEffect(() => alPedirBienvenidaRostro(() => setCerrada(false)), []);
  // Tras "Ahora no" vuelve a salir pasado un rato.
  useEffect(() => {
    if (!cerrada) return;
    const t = setTimeout(() => setCerrada(false), VUELVE_A_SALIR_MS);
    return () => clearTimeout(t);
  }, [cerrada]);

  if (!visible) return null;

  const ahoraNo = () => {
    setCerrada(true);
  };

  if (ajeno) return <RostroAjenoModal a={ajeno} onClose={() => setAjeno(null)} />;

  if (capturando) {
    return (
      <CapturaRegistro
        titulo="Registra tu rostro"
        onCerrar={() => setCapturando(false)}
        guardando={guardando}
        textoGuardar="Enviar"
        onGuardar={async (capturas) => {
          setGuardando(true);
          try {
            await asistenciaService.autoregistrarRostro(formularioRostro(capturas));
            toast.success('¡Listo! Tu rostro quedó registrado; ya puedes checar');
            setCapturando(false);
            setCerrada(true);
            void qc.invalidateQueries({ queryKey: asistenciaService.keys.all });
          } catch (err) {
            const otro = rostroAjenoDe(err, 'registro');
            if (otro) {
              setCapturando(false);
              setAjeno(otro);
            } else {
              toast.error(
                (err instanceof Error ? err.message : 'No se pudo registrar tu rostro') +
                  (err instanceof ApiError && err.status === 409 ? '. Se avisó a tu supervisor.' : ''),
              );
            }
          } finally {
            setGuardando(false);
          }
        }}
      />
    );
  }

  const nombre = user?.nombre.split(' ')[0] ?? '';
  return (
    <Modal
      open
      onClose={ahoraNo}
      size="sm"
      title={`Hola, ${nombre}`}
      description={
        rostro?.estado === 'rechazado'
          ? `Tu registro de rostro fue rechazado${rostro.motivoRechazo ? `: ${rostro.motivoRechazo}` : ''}. Regístralo de nuevo para poder checar.`
          : 'Antes de checar, registra tu rostro. Solo se hace una vez.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={ahoraNo}>
            Ahora no
          </Button>
          <Button
            icon={<ScanFace className="size-4" />}
            onClick={() => {
              pedirSensorInclinacion();
              setCapturando(true);
            }}
          >
            Empezar
          </Button>
        </>
      }
    >
      <GuiaTelefono />
      <ol className="mt-4 space-y-3">
        {PASOS.map(({ icono: Icono, texto }, i) => (
          <li key={texto} className="flex items-center gap-3 text-slate-700">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <Icono className="size-5" />
            </span>
            <span>
              <span className="font-semibold text-slate-900">{i + 1}.</span> {texto}
            </span>
          </li>
        ))}
      </ol>
    </Modal>
  );
}
