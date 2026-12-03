import { useState, type ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Button, Modal, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { authService } from '../../core/auth/AuthService';
import { asistenciaService } from './asistencia.service';
import type { RostroAjeno } from './datosRostroAjeno';

const titulo = (a: RostroAjeno) => (a.contexto === 'registro' ? 'Esta cara ya está registrada' : 'No eres el titular de esta cuenta');

function Explicacion({ a }: { a: RostroAjeno }) {
  return (
    <>
      <p>
        La cámara reconoció el rostro de <strong>{a.nombre}</strong>, que ya tiene su propia cuenta.{' '}
        {a.contexto === 'registro' ? 'Por eso no se pudo registrar aquí. No se guardó nada.' : 'Por eso no se registró la marca.'}
      </p>
      <p>
        Si eres {a.nombre}, cierra sesión y entra con tu propia cuenta. Si no lo eres, avisa a RH: lo revisan contigo en persona.
      </p>
    </>
  );
}

/** Los dos botones: cerrar sesión para entrar con la propia cuenta, y «no soy esa persona» (avisa a quien revisa). */
function useAcciones(a: RostroAjeno) {
  const [avisando, setAvisando] = useState(false);
  const [avisado, setAvisado] = useState(false);
  const cerrarSesion = () => void authService.logout();
  const noSoy = async () => {
    if (a.incidenciaId === null) return;
    setAvisando(true);
    try {
      await asistenciaService.noSoy(a.incidenciaId);
      setAvisado(true);
      toast.success('Listo: avisamos a RH. Te van a revisar en persona.');
    } catch (err) {
      toast.error(mensajeDeError(err));
    } finally {
      setAvisando(false);
    }
  };
  return { avisando, avisado, cerrarSesion, noSoy };
}

/** El contenido para la pantalla de la cámara (fondo oscuro, texto claro). */
export function RostroAjenoFondo({ a }: { a: RostroAjeno }) {
  return (
    <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
      <ShieldAlert className="size-16 text-red-400" />
      <p className="text-xl font-semibold">{titulo(a)}</p>
      <div className="max-w-xs space-y-2 text-white/80">
        <Explicacion a={a} />
      </div>
    </div>
  );
}

/** Los botones para la pantalla de la cámara. */
export function RostroAjenoPanel({ a, onCerrar }: { a: RostroAjeno; onCerrar: () => void }) {
  const { avisando, avisado, cerrarSesion, noSoy } = useAcciones(a);
  return (
    <div className="space-y-2">
      <Button size="lg" fullWidth onClick={cerrarSesion}>
        Cerrar sesión e iniciar con mi cuenta
      </Button>
      {a.incidenciaId !== null && (
        <Button size="lg" fullWidth variant="secondary" loading={avisando} disabled={avisado} onClick={() => void noSoy()}>
          {avisado ? 'Avisamos a RH' : `No soy ${a.nombre}, avisar a RH`}
        </Button>
      )}
      <Button size="lg" fullWidth variant="ghost" className="text-white" onClick={onCerrar}>
        Cerrar
      </Button>
    </div>
  );
}

/** La misma ventana como cuadro, para donde no hay pantalla de cámara (primera vez que entra). */
export function RostroAjenoModal({ a, onClose }: { a: RostroAjeno; onClose: () => void }) {
  const { avisando, avisado, cerrarSesion, noSoy } = useAcciones(a);
  const pie: ReactNode = (
    <div className="flex w-full flex-col gap-2">
      <Button onClick={cerrarSesion}>Cerrar sesión e iniciar con mi cuenta</Button>
      {a.incidenciaId !== null && (
        <Button variant="secondary" loading={avisando} disabled={avisado} onClick={() => void noSoy()}>
          {avisado ? 'Avisamos a RH' : `No soy ${a.nombre}, avisar a RH`}
        </Button>
      )}
      <Button variant="ghost" onClick={onClose}>
        Cerrar
      </Button>
    </div>
  );
  return (
    <Modal open onClose={onClose} size="sm" title={titulo(a)} footer={pie}>
      <div className="space-y-2 text-sm text-slate-700">
        <Explicacion a={a} />
      </div>
    </Modal>
  );
}
