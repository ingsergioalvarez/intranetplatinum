import { ClipboardPlus, Megaphone, NotebookPen, Phone } from 'lucide-react';
import { Button, Modal } from '../../components/ui';
import { useAuthStore } from '../../core/auth/authStore';

const Titulo = ({ children }: { children: string }) => <h3 className="text-sm font-bold text-slate-900">{children}</h3>;

/** "¿Cómo leer esta pantalla?": se abre sola la primera vez y con el botón Ayuda. */
export function AyudaC2({ open, onClose }: { open: boolean; onClose: () => void }) {
  const esC2 = useAuthStore((s) => s.user?.rol) === 'c2';
  return (
    <Modal open={open} onClose={onClose} size="md" title="¿Cómo leer esta pantalla?" footer={<Button onClick={onClose}>Entendido</Button>}>
      <div className="grid grid-cols-1 gap-4 text-sm text-slate-700">
        <section>
          <Titulo>Qué vigilas</Titulo>
          <p>Que no haya un SOS sin atender. Si alguien pide ayuda, sale arriba, en rojo, y suena. Lo demás del día lo ve el supervisor.</p>
        </section>
        <section>
          <Titulo>Si hay un SOS</Titulo>
          <p>
            Sale arriba, en rojo, con los teléfonos para llamar. Toca "Estamos atendiendo" para avisar que lo atiendes y "Registrar
            respuesta" para dejar lo que hiciste (llamaste al guardia, avisaste al supervisor, pediste apoyo externo). Con cualquier respuesta el
            sonido se calla; el SOS se queda en rojo hasta que se cierra.
          </p>
        </section>
        <section>
          <Titulo>La lista de sitios</Titulo>
          <p>
            Cada fila es un sitio. La columna <strong>"En el sitio"</strong> dice quién está ahora, con su foto y la hora a la que entró.
            Si dice "Sin guardia registrado", nadie ha checado: no es una alerta. Un sitio con SOS sube arriba y se pinta de rojo.
          </p>
          <p className="mt-1">
            Usa el buscador para encontrar un cliente, un sitio o un guardia, y "Con SOS" para ver solo los sitios con una emergencia.
          </p>
        </section>
        <section>
          <Titulo>Los iconos de la derecha</Titulo>
          <ul className="mt-1 grid grid-cols-1 gap-1.5">
            <li className="flex gap-2">
              <Phone className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden />
              <span>
                <strong>Llamar:</strong> los números del supervisor del sitio.
              </span>
            </li>
            <li className="flex gap-2">
              <Megaphone className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden />
              <span>
                <strong>Avisar al supervisor:</strong> le llega un aviso a él y al administrador del sitio.
              </span>
            </li>
            <li className="flex gap-2">
              <NotebookPen className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden />
              <span>
                <strong>Nota:</strong> anotas lo que pasó o lo que hiciste. La última nota del día se ve en el sitio.
              </span>
            </li>
            <li className="flex gap-2">
              <ClipboardPlus className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden />
              <span>
                <strong>Reporte:</strong> levantas un reporte sobre lo que ves (actos inseguros, actividad sospechosa, alguien durmiendo…). Lo
                ven el supervisor y el administrador, nunca el cliente.
              </span>
            </li>
          </ul>
          <p className="mt-1">
            Todo lo que haces queda en la pestaña <strong>Bitácora</strong>, con tu nombre y la hora.
          </p>
        </section>
        <section>
          <Titulo>Sonido</Titulo>
          {esC2 ? (
            <p>
              El sonido está siempre activo y no se puede apagar: suena con cada SOS, en cualquier pantalla, hasta que alguien toca "Estamos
              atendiendo". Si la página se recarga, toca la pantalla una vez para volver a activarlo. La franja "Sala activa" arriba se pone
              roja si se pierde la conexión.
            </p>
          ) : (
            <p>Toca "Activar sonido". Suena mientras haya un SOS. "Silenciar" apaga lo de ahora; si aparece otro SOS, vuelve a sonar.</p>
          )}
        </section>
      </div>
    </Modal>
  );
}
