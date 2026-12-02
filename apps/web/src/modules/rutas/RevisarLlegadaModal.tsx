import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, WifiOff } from 'lucide-react';
import {
  MOTIVOS_RECHAZO_LLEGADA,
  MOTIVO_RECHAZO_LLEGADA_LABEL,
  MOTIVO_SIN_VERIFICAR_LABEL,
  type LlegadaPorRevisar,
  type MotivoRechazoLlegada,
} from '@platinum/shared';
import { Button, FormField, Input, Modal, Select, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { formatFecha, formatFechaHora } from '../../core/format/fechas';
import { ErrorDelMapa } from '../zonas/ErrorDelMapa';
import { AdvertenciasLlegada } from './AdvertenciasLlegada';
import { MapaRuta, type MarcaMapa, type PuntoMapa } from './MapaRuta';
import { rutasService } from './rutas.service';

const metros = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

/** «32 min», «2 h 5 min». */
function duracion(desde: string, hasta: string): string {
  const min = Math.max(0, Math.round((new Date(hasta).getTime() - new Date(desde).getTime()) / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

/**
 * Revisar una llegada sin verificar (A-160): el jefe ve dónde marcó la persona (mapa con la precisión del GPS y la distancia al
 * sitio), desde cuándo estaba sin señal y la foto, y la acepta o la rechaza (con motivo). Solo cuenta para el cumplimiento si
 * la acepta.
 */
export function RevisarLlegadaModal({ item, onClose }: { item: LlegadaPorRevisar; onClose: () => void }) {
  const qc = useQueryClient();
  const l = item.llegada;
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState<MotivoRechazoLlegada | ''>('');
  const [texto, setTexto] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});

  const puntos = useMemo<PuntoMapa[]>(() => [{ id: item.llegada.sitioId, lat: item.sitioLat, lng: item.sitioLng, titulo: `${item.sitio} · ${item.cliente}`, estado: 'por_revisar' }], [item]);
  const marcas = useMemo<MarcaMapa[]>(
    () =>
      l.lat !== null && l.lng !== null
        ? [
            {
              lat: l.lat,
              lng: l.lng,
              precisionM: l.precisionM,
              titulo: `Marcó aquí${l.distanciaM !== null ? `, a ${metros(l.distanciaM)} del sitio` : ''}, ${formatFechaHora(l.llegadaEn)}`,
              hacia: item.sitioLat !== null && item.sitioLng !== null ? { lat: item.sitioLat, lng: item.sitioLng } : undefined,
            },
          ]
        : [],
    [l, item],
  );
  const hayMapa = puntos.some((p) => p.lat !== null) || marcas.length > 0;

  const decidir = useMutation({
    mutationFn: (aceptar: boolean) =>
      rutasService.revisar(l.id, aceptar ? { decision: 'aceptar' } : { decision: 'rechazar', motivo: motivo || undefined, motivoTexto: motivo === 'otro' ? texto.trim() : undefined }),
    onSuccess: (_r, aceptar) => {
      void qc.invalidateQueries({ queryKey: rutasService.keys.todos });
      toast.success(aceptar ? 'Llegada aceptada. Se avisó al supervisor.' : 'Llegada rechazada. Se avisó al supervisor.');
      onClose();
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  const confirmarRechazo = () => {
    const nuevo: Record<string, string> = {};
    if (!motivo) nuevo.motivo = 'Elige el motivo';
    if (motivo === 'otro' && texto.trim().length < 3) nuevo.texto = 'Escribe el motivo';
    setErrores(nuevo);
    if (Object.keys(nuevo).length === 0) decidir.mutate(false);
  };

  return (
    <Modal
      open
      onClose={() => !decidir.isPending && onClose()}
      title="Revisar llegada"
      description={`${item.persona} · ${item.sitio}${item.extra ? ' (visita extra)' : ''} · ${formatFecha(item.fecha)}`}
      footer={
        rechazando ? (
          <>
            <Button variant="secondary" disabled={decidir.isPending} onClick={() => setRechazando(false)}>
              Volver
            </Button>
            <Button variant="danger" loading={decidir.isPending} onClick={confirmarRechazo}>
              Rechazar llegada
            </Button>
          </>
        ) : (
          <>
            <Button variant="danger" disabled={decidir.isPending} onClick={() => setRechazando(true)}>
              Rechazar
            </Button>
            <Button loading={decidir.isPending} onClick={() => decidir.mutate(true)}>
              Aceptar
            </Button>
          </>
        )
      }
    >
      <div className="space-y-3">
        <AdvertenciasLlegada lista={l.advertencias} />
        <dl className="grid grid-cols-1 gap-1 text-sm">
          <div>
            <dt className="inline text-slate-500">Marcó: </dt>
            <dd className="inline font-medium text-slate-900">{formatFechaHora(l.llegadaEn)}</dd>
          </div>
          <div>
            <dt className="inline text-slate-500">Por qué no se verificó: </dt>
            <dd className="inline font-medium text-amber-800">
              {l.motivoSinVerificar ? MOTIVO_SIN_VERIFICAR_LABEL[l.motivoSinVerificar] : 'Sin verificar'}
              {l.distanciaM !== null && ` (a ${metros(l.distanciaM)} del sitio)`}
            </dd>
          </div>
          {l.lat !== null && l.lng !== null ? (
            <div>
              <dt className="inline text-slate-500">Dónde marcó: </dt>
              <dd className="inline">
                <span className="font-medium text-slate-900">
                  {l.lat.toFixed(5)}, {l.lng.toFixed(5)}
                  {l.precisionM !== null && ` (±${l.precisionM} m)`}
                </span>{' '}
                {l.ubicacionOrigen === 'ultima' && l.ubicacionEn && <span className="text-slate-600">· última ubicación conocida, de {formatFechaHora(l.ubicacionEn)} </span>}
                <a
                  href={`https://www.google.com/maps?q=${l.lat},${l.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 underline"
                >
                  Abrir en Google Maps <ExternalLink className="size-3" aria-hidden />
                </a>
              </dd>
            </div>
          ) : (
            <div>
              <dt className="inline text-slate-500">Dónde marcó: </dt>
              <dd className="inline font-medium text-red-700">no había ubicación</dd>
            </div>
          )}
          {l.sinConexionDesde && (
            <div className="flex items-center gap-1.5">
              <WifiOff className="size-4 text-slate-500" aria-hidden />
              <span>
                <span className="text-slate-500">Sin conexión desde </span>
                <span className="font-medium text-slate-900">{formatFechaHora(l.sinConexionDesde)}</span>
                <span className="text-slate-600"> ({duracion(l.sinConexionDesde, l.llegadaEn)} antes de marcar)</span>
              </span>
            </div>
          )}
        </dl>

        {hayMapa ? (
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <ErrorDelMapa className="h-56">
              <MapaRuta puntos={puntos} marcas={marcas} className="h-56 w-full" />
            </ErrorDelMapa>
            <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-500">
              <span className="font-medium text-amber-700">Punto ámbar</span>: el sitio. <span className="font-medium text-amber-700">Círculo</span>: dónde marcó, con la precisión del GPS.
            </p>
          </div>
        ) : (
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">No hay ubicación que mostrar en el mapa.</p>
        )}

        {l.foto && <img src={l.foto} alt={`Foto de la llegada a ${item.sitio}`} className="max-h-72 w-full rounded-lg object-contain" />}

        {rechazando && (
          <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-3">
            <FormField label="Motivo del rechazo" required error={errores.motivo}>
              <Select
                value={motivo}
                onChange={(e) => setMotivo(e.target.value as MotivoRechazoLlegada)}
                options={MOTIVOS_RECHAZO_LLEGADA.map((m) => ({ value: m, label: MOTIVO_RECHAZO_LLEGADA_LABEL[m] }))}
                placeholder="Elige el motivo"
              />
            </FormField>
            {motivo === 'otro' && (
              <FormField label="¿Cuál?" required error={errores.texto}>
                <Input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} />
              </FormField>
            )}
            <p className="text-xs text-slate-600">Se le avisa al supervisor con el motivo. Si era un sitio de hoy, podrá volver a marcarlo.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
