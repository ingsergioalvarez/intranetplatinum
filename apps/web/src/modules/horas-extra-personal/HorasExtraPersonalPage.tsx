import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { ESTADO_HORA_EXTRA_LABEL, ROL_DESCRIPCIONES, duracionExtra, type EstadoHoraExtra, type HoraExtraPersonal, type Rol } from '@platinum/shared';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { useVolverAsistencia } from '../asistencia/volverAsistencia';
import { Badge, Button, Card, EmptyState, FormField, Modal, Spinner, Textarea, cn, toast, type BadgeTone } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { formatFecha } from '../../core/format/fechas';
import { horaDe } from '../checadas/tableroUtil';
import { horasExtraPersonalService } from './horasExtraPersonal.service';

const TONO: Record<EstadoHoraExtra, BadgeTone> = {
  abierta: 'info',
  por_aprobar: 'warning',
  aprobada: 'success',
  rechazada: 'danger',
  sin_salida: 'warning',
};

const rolDe = (rol: string) => ROL_DESCRIPCIONES[rol as Rol] ?? rol;

/** Aprobar o rechazar unas horas extra; rechazar pide el motivo (A-148). */
function ResolverModal({ hora, decision, onClose }: { hora: HoraExtraPersonal; decision: 'aprobar' | 'rechazar'; onClose: () => void }) {
  const qc = useQueryClient();
  const [nota, setNota] = useState('');
  const [error, setError] = useState('');
  const aprueba = decision === 'aprobar';
  const guardar = useMutation({
    mutationFn: () => horasExtraPersonalService.resolver(hora.id, { decision, nota: nota.trim() || null }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: horasExtraPersonalService.keys.all });
      toast.success(aprueba ? 'Horas extra aprobadas' : 'Horas extra rechazadas');
      onClose();
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });
  const confirmar = () => {
    if (!aprueba && nota.trim().length < 3) return setError('Escribe el motivo del rechazo');
    guardar.mutate();
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={aprueba ? 'Aprobar horas extra' : 'Rechazar horas extra'}
      description={`${hora.persona.nombre} · ${formatFecha(hora.fecha)}${hora.minutos ? ` · ${duracionExtra(hora.minutos)}` : ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant={aprueba ? 'primary' : 'danger'} loading={guardar.isPending} onClick={confirmar}>
            {aprueba ? 'Aprobar' : 'Rechazar'}
          </Button>
        </>
      }
    >
      <FormField label={aprueba ? 'Nota (opcional)' : 'Motivo del rechazo'} required={!aprueba} error={error}>
        <Textarea
          value={nota}
          onChange={(e) => {
            setNota(e.target.value);
            setError('');
          }}
          maxLength={255}
          rows={3}
          autoFocus
        />
      </FormField>
    </Modal>
  );
}

/**
 * Horas extra del personal (A-148): lo que trabajaron de más supervisores, administradores y RH con turno, pasada la hora de
 * salida de su turno. Cada quien ve lo que le toca decidir (el administrador, la gente de su cartera; RH, todo).
 */
export function HorasExtraPersonalPage() {
  const volver = useVolverAsistencia();
  const [vista, setVista] = useState<'por_aprobar' | 'todas'>('por_aprobar');
  const [resolviendo, setResolviendo] = useState<{ hora: HoraExtraPersonal; decision: 'aprobar' | 'rechazar' } | null>(null);
  const lista = useQuery({
    queryKey: horasExtraPersonalService.keys.lista(vista),
    queryFn: () => horasExtraPersonalService.list(vista),
    refetchInterval: 60_000,
  });

  return (
    <div>
      <Link to={volver.to} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> {volver.texto}
      </Link>
      <PageHeader title="Horas extra del personal" subtitle="Supervisores, administradores y RH con turno" />
      <div role="tablist" aria-label="Vista" className="mb-3 flex gap-1">
        {(['por_aprobar', 'todas'] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={vista === v}
            onClick={() => setVista(v)}
            className={cn('rounded-lg px-4 py-1.5 text-sm font-medium', vista === v ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')}
          >
            {v === 'por_aprobar' ? 'Por resolver' : 'Todas'}
          </button>
        ))}
      </div>

      {lista.isLoading && (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      )}
      {lista.isError && <p className="py-8 text-center text-sm text-red-600">{mensajeDeError(lista.error)}</p>}
      {lista.data && lista.data.length === 0 && (
        <Card>
          <EmptyState
            title={vista === 'por_aprobar' ? 'Nada por resolver' : 'Todavía no hay horas extra'}
            description="Aquí aparecen las horas que trabajan de más quienes llevan un turno asignado."
          />
        </Card>
      )}
      {lista.data && lista.data.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {lista.data.map((h) => {
            const pendiente = h.estado === 'por_aprobar' || h.estado === 'abierta' || h.estado === 'sin_salida';
            return (
              <li key={h.id}>
                <Card className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{h.persona.nombre}</p>
                      <p className="text-xs text-slate-500">
                        {rolDe(h.persona.rol)} · {formatFecha(h.fecha)}
                      </p>
                    </div>
                    <Badge tone={TONO[h.estado]}>{ESTADO_HORA_EXTRA_LABEL[h.estado]}</Badge>
                  </div>
                  <p className="text-sm text-slate-700">
                    Desde las {horaDe(h.desde)}
                    {h.hasta ? ` hasta las ${horaDe(h.hasta)}` : ' · sigue en turno'}
                    {h.minutos ? ` · ${duracionExtra(h.minutos)}` : ''}
                  </p>
                  {h.resolucion && (
                    <p className="text-xs text-slate-600">
                      {h.estado === 'aprobada' ? 'Aprobó' : 'Rechazó'} {h.resolucion.por ?? 'alguien'}
                      {h.resolucion.nota ? `: ${h.resolucion.nota}` : ''}
                    </p>
                  )}
                  {pendiente && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {h.estado === 'por_aprobar' && (
                        <Button size="sm" icon={<Check className="size-4" />} onClick={() => setResolviendo({ hora: h, decision: 'aprobar' })}>
                          Aprobar
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" icon={<X className="size-4" />} onClick={() => setResolviendo({ hora: h, decision: 'rechazar' })}>
                        Rechazar
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {resolviendo && <ResolverModal hora={resolviendo.hora} decision={resolviendo.decision} onClose={() => setResolviendo(null)} />}
    </div>
  );
}
