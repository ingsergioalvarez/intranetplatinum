import { Plus, Shuffle } from 'lucide-react';
import { MOTIVO_HUECO_LABEL, horaLegible, textoVentana, type Puesto } from '@platinum/shared';
import { Badge, Button, Modal, type BadgeTone } from '../../components/ui';
import { diaLargo, estadoDelDia, type EstadoDia } from './semanaPuestos';

const ESTADO: Record<EstadoDia, { texto: string; tono: BadgeTone }> = {
  cubierto: { texto: 'Cubierto', tono: 'success' },
  a_medias: { texto: 'Cubierto a medias', tono: 'warning' },
  sin_cubrir: { texto: 'Sin cubrir', tono: 'danger' },
  no_aplica: { texto: 'No se cubre', tono: 'neutral' },
};

/**
 * Detalle de un puesto en un día (A-108): cuánto se pide, quiénes lo cubren, qué horas faltan y por qué. Desde aquí se
 * puede asignar otro guardia al puesto.
 */
export function DiaPuestoModal({
  puesto,
  fecha,
  guardias,
  puedeAsignar,
  onAsignar,
  onCubrir,
  onClose,
}: {
  puesto: Puesto;
  fecha: string;
  /** Quiénes están asignados al puesto (nombre y turno). */
  guardias: { nombre: string; turno: string; trabaja?: boolean; personas?: number }[];
  puedeAsignar: boolean;
  onAsignar: () => void;
  /** Mandar a otro guardia a cubrir el hueco de ese día (suplencia). */
  onCubrir: () => void;
  onClose: () => void;
}) {
  const estado = estadoDelDia(puesto, fecha);
  const hueco = puesto.huecos.find((h) => h.fecha === fecha);
  const trabajan = guardias.filter((g) => g.trabaja);
  const presentes = trabajan.reduce((n, g) => n + (g.personas ?? 1), 0);
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`${puesto.nombre} · ${diaLargo(fecha)}`}
      description={
        puesto.horas && puesto.horaEntrada
          ? `${textoVentana(puesto.horas, puesto.horaEntrada)} · ${puesto.presentes} ${puesto.presentes === 1 ? 'guardia' : 'guardias'} a la vez`
          : undefined
      }
      footer={
        <>
          {puedeAsignar && hueco && (
            <Button variant="secondary" icon={<Shuffle className="size-4" />} onClick={onCubrir}>
              Cubrir este hueco
            </Button>
          )}
          {puedeAsignar && (
            <Button variant="secondary" icon={<Plus className="size-4" />} onClick={onAsignar}>
              Asignar guardia
            </Button>
          )}
          <Button onClick={onClose}>Cerrar</Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <Badge tone={ESTADO[estado].tono}>{ESTADO[estado].texto}</Badge>

        {estado !== 'no_aplica' && (
          <p className="text-slate-700">
            Ese día trabajan <strong>{presentes}</strong> de los <strong>{puesto.presentes}</strong> que pide el puesto
            {trabajan.length > 0 && <> ({trabajan.map((g) => g.nombre).join(', ')})</>}
            {presentes < puesto.presentes && (
              <>
                . <strong className="text-red-700">{puesto.presentes - presentes === 1 ? 'Falta 1 guardia' : `Faltan ${puesto.presentes - presentes} guardias`}</strong>
              </>
            )}
            . <span className="text-xs text-slate-500">Según su turno; no cuenta ausencias.</span>
          </p>
        )}

        <div className="space-y-1">
          <p className="font-medium text-slate-700">Asignados a este puesto</p>
          {guardias.length === 0 ? (
            <p className="text-slate-500">Nadie todavía.</p>
          ) : (
            <ul className="space-y-0.5 text-slate-700">
              {guardias.map((g, i) => (
                <li key={i}>
                  {g.nombre} <span className="text-xs text-slate-500">· {g.turno}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {hueco && (
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900 ring-1 ring-amber-200 ring-inset">
            <p className="text-xs font-semibold">Falta cubrir</p>
            <ul className="mt-1 space-y-0.5 text-xs">
              {hueco.tramos.map((t, i) => (
                <li key={i}>
                  De {horaLegible(t.desde)} a {horaLegible(t.hasta)}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs">Causa: {MOTIVO_HUECO_LABEL[hueco.motivo]}</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
