import { MUCHAS_SIN_VERIFICAR, distanciaMetros, type AdvertenciaLlegada, type SitioRuta } from '@platinum/shared';
import type { LlegadaFila } from './rutas.repository';

/** Velocidad a partir de la cual dos llegadas seguidas no son posibles (km/h), y distancia mínima para juzgarlo. */
const VELOCIDAD_IMPOSIBLE_KMH = 130;
const DISTANCIA_MIN_IMPOSIBLE_M = 3000;
/** Dos lecturas de GPS reales casi nunca salen idénticas: más cerca que esto se considera la misma coordenada. */
const COORDENADA_IDENTICA_M = 1;

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaTexto = (f: string) => `${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1] ?? ''}`;

const conPunto = (l: LlegadaFila): l is LlegadaFila & { lat: number; lng: number } => l.lat !== null && l.lng !== null;

interface Contexto {
  /** Todas las llegadas del periodo (de todas las personas), con las que se compara. */
  universo: LlegadaFila[];
  sitios: Map<number, SitioRuta>;
  nombres: Map<number, string>;
  /** Hoy (YYYY-MM-DD): el contador de sin verificar mira los 30 días anteriores. */
  desde30: string;
}

/**
 * Advertencias automáticas de cada llegada (A-161). Solo informan: el jefe decide. Se calculan al momento con lo que hay
 * guardado, no se guardan.
 */
export function advertenciasDe(l: LlegadaFila, c: Contexto): AdvertenciaLlegada[] {
  const sitio = (id: number) => c.sitios.get(id)?.nombre ?? 'otro sitio';
  const out: AdvertenciaLlegada[] = [];
  const otras = c.universo.filter((o) => o.id !== l.id);

  // 1) Imposible físicamente: la llegada más lejana en poco tiempo, del mismo día y la misma persona.
  if (conPunto(l) && l.ubicacionOrigen !== 'ultima') {
    let peor: { o: LlegadaFila; km: number; min: number; kmh: number } | null = null;
    for (const o of otras) {
      if (o.usuarioId !== l.usuarioId || o.fecha !== l.fecha || !conPunto(o) || o.ubicacionOrigen === 'ultima') continue;
      const m = distanciaMetros({ lat: l.lat, lng: l.lng }, { lat: o.lat, lng: o.lng });
      if (m < DISTANCIA_MIN_IMPOSIBLE_M) continue;
      const min = Math.max(1, Math.abs(l.registradaEn.getTime() - o.registradaEn.getTime()) / 60000);
      const kmh = m / 1000 / (min / 60);
      if (kmh > VELOCIDAD_IMPOSIBLE_KMH && (!peor || kmh > peor.kmh)) peor = { o, km: m / 1000, min, kmh };
    }
    if (peor) {
      out.push({
        tipo: 'imposible',
        texto: `Está a ${peor.km.toFixed(peor.km < 10 ? 1 : 0)} km de su llegada a ${sitio(peor.o.sitioId)} y marcó con solo ${Math.round(peor.min)} min de diferencia: no alcanzaba a llegar.`,
      });
    }
  }

  // 2) Coordenadas repetidas: la misma lectura de GPS al metro, de la misma persona, en otra llegada.
  if (conPunto(l) && l.ubicacionOrigen !== 'ultima') {
    const igual = otras.find(
      (o) => o.usuarioId === l.usuarioId && conPunto(o) && o.ubicacionOrigen !== 'ultima' && distanciaMetros({ lat: l.lat, lng: l.lng }, { lat: o.lat, lng: o.lng }) <= COORDENADA_IDENTICA_M,
    );
    if (igual) out.push({ tipo: 'coordenadas_repetidas', texto: `Mismas coordenadas, al metro, que su llegada del ${fechaTexto(igual.fecha)} a ${sitio(igual.sitioId)}: un GPS real casi nunca repite la lectura.` });
  }

  // 3) Misma foto en otra llegada.
  if (l.fotoHash) {
    const repetida = otras.find((o) => o.fotoHash === l.fotoHash);
    if (repetida) {
      const quien = repetida.usuarioId === l.usuarioId ? 'la misma persona' : (c.nombres.get(repetida.usuarioId) ?? 'otra persona');
      out.push({ tipo: 'misma_foto', texto: `La misma foto se usó en la llegada del ${fechaTexto(repetida.fecha)} a ${sitio(repetida.sitioId)} (${quien}).` });
    }
  }

  // 5) La foto no salió de la cámara de la app (respaldo del celular o galería).
  if (l.fotoOrigen === 'sistema') out.push({ tipo: 'foto_sin_camara', texto: 'La foto no se tomó con la cámara de la app (el celular no la dejó abrir): puede ser una foto de la galería.' });

  // 4) Demasiadas sin verificar en 30 días.
  if (l.verificacion === 'sin_verificar') {
    const n = sinVerificar30(c.universo, l.usuarioId, c.desde30);
    if (n >= MUCHAS_SIN_VERIFICAR) out.push({ tipo: 'muchas_sin_verificar', texto: `Lleva ${n} llegadas sin verificar en los últimos 30 días.` });
  }
  return out;
}

/** Cuántas llegadas sin verificar tiene una persona desde cierto día. */
export function sinVerificar30(universo: LlegadaFila[], usuarioId: number, desde: string): number {
  return universo.filter((o) => o.usuarioId === usuarioId && o.verificacion === 'sin_verificar' && o.fecha >= desde).length;
}
