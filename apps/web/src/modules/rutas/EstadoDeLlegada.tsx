import { MOTIVO_SIN_VERIFICAR_LABEL, type LlegadaDetalle } from '@platinum/shared';
import { AdvertenciasLlegada } from './AdvertenciasLlegada';

/** Lo que el jefe debe saber de una llegada sin verificar: por qué, y en qué va su revisión. */
export function EstadoDeLlegada({ ll }: { ll: LlegadaDetalle }) {
  if (ll.verificacion === 'verificada') return <AdvertenciasLlegada lista={ll.advertencias} compacto />;
  const motivo = ll.motivoSinVerificar ? MOTIVO_SIN_VERIFICAR_LABEL[ll.motivoSinVerificar] : 'Sin verificar';
  const distancia = ll.distanciaM !== null ? ` (a ${ll.distanciaM} m)` : '';
  return (
    <>
      <p className="text-xs text-amber-800">
      Sin verificar: {motivo}
      {distancia} ·{' '}
      {ll.revision === 'pendiente' ? (
        <span className="font-semibold">por revisar</span>
      ) : ll.revision === 'aceptada' ? (
        <span className="text-green-700">aceptada{ll.revisadaPor ? ` por ${ll.revisadaPor}` : ''}</span>
      ) : (
        <span className="text-red-700">rechazada: {ll.revisionMotivo}</span>
      )}
      </p>
      <AdvertenciasLlegada lista={ll.advertencias} compacto />
    </>
  );
}
