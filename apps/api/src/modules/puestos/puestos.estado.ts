import {
  DIAS_REVISION_PUESTO,
  diasDe,
  duracionPatronMin,
  elementosNecesarios,
  horaSalida,
  huecosDeVentana,
  puestoRequiereDia,
  sumarDiasFecha,
  type EstadoPuesto,
  type EstadoSitio,
  type HuecoPuesto,
  type Puesto,
} from '@platinum/shared';
import type { TurnoProgramado } from '../asistencia/vigilancia';
import type { PuestoRow } from './puestos.repository';

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** ¿Los tramos sin cubrir son toda la ventana (nadie cubre nada ese día)? */
function sinNadie(tramos: { desde: string; hasta: string }[], horas: number) {
  const total = tramos.reduce((n, t) => n + ((minutos(t.hasta) - minutos(t.desde) + 1440) % 1440 || 1440), 0);
  return total >= horas * 60;
}

/**
 * Cobertura de un puesto en los próximos días (A-102): cruza lo que el puesto pide (horas, días, presentes) con
 * los turnos de quienes están asignados a él, día por día y hora por hora. Las coberturas del sitio (DA-39) suman
 * a cualquier puesto cuyas horas toquen. `turnos` son los del sitio del puesto.
 */
export function calcularPuesto(p: PuestoRow, turnos: TurnoProgramado[], hoy: string, dias = DIAS_REVISION_PUESTO): Puesto {
  const propios = turnos.filter((t) => t.puestoId === p.id && !t.coberturaId);
  const cubren = [...propios, ...turnos.filter((t) => t.coberturaId)];
  const asignados = new Set(propios.map((t) => t.guardia.id)).size;
  const base = {
    id: p.id,
    sitioId: p.sitioId,
    nombre: p.nombre,
    horas: p.horas,
    horaEntrada: p.horaEntrada,
    horaSalida: p.horas && p.horaEntrada ? horaSalida(p.horas, p.horaEntrada) : null,
    dias: p.dias,
    presentes: p.presentes,
    asignados,
  };
  if (!p.horas || !p.horaEntrada) return { ...base, estado: 'sin_horario', huecos: [], necesarios: null };

  const muestra = propios.find((t) => t.patron.horaInicio && duracionPatronMin(t.patron));
  const necesarios = muestra
    ? elementosNecesarios({ horas: p.horas, presentes: p.presentes }, { horas: duracionPatronMin(muestra.patron)! / 60, dias: diasDe(muestra.patron) })
    : null;

  const huecos: HuecoPuesto[] = [];
  const ventana = { horaEntrada: p.horaEntrada, horas: p.horas };
  for (let i = 0; i < dias; i++) {
    const fecha = sumarDiasFecha(hoy, i);
    if (!puestoRequiereDia(fecha, p.dias)) continue;
    const tramos = huecosDeVentana(
      fecha,
      ventana,
      cubren.map((t) => ({ patron: t.patron, pausas: t.coberturaId ? undefined : t.pausas })),
      p.presentes,
    );
    if (tramos.length === 0) continue;
    let motivo: HuecoPuesto['motivo'] = 'horas';
    // Con más de un guardia a la vez, "sin nadie" se mide contra uno solo (A-114): el resto es "a medias".
    const conUno = p.presentes > 1 ? huecosDeVentana(fecha, ventana, cubren.map((t) => ({ patron: t.patron, pausas: t.coberturaId ? undefined : t.pausas })), 1) : tramos;
    const nadie = sinNadie(conUno, p.horas);
    if (!nadie && conUno.length === 0) motivo = 'guardias';
    if (nadie) {
      if (propios.length === 0) motivo = 'sin_asignar';
      else motivo = propios.some((t) => t.pausas?.some((x) => fecha >= x.desde && fecha <= x.hasta)) ? 'ausencia' : 'descanso';
    }
    huecos.push({ fecha, tramos, motivo, sinNadie: nadie });
  }
  const estado: EstadoPuesto = huecos.length === 0 ? 'cubierto' : asignados === 0 ? 'sin_asignar' : 'a_medias';
  return { ...base, estado, huecos, necesarios };
}

const PESO: Record<EstadoPuesto, number> = { sin_horario: 0, cubierto: 1, a_medias: 2, sin_asignar: 3 };

/** El estado de un sitio es el del peor de sus puestos con horario; sin ninguno con horario, "sin horario". */
export function estadoDeSitio(sitioId: number, puestos: Puesto[]): EstadoSitio {
  let estado: EstadoPuesto = 'sin_horario';
  let diasConHueco = 0;
  for (const p of puestos) {
    if (PESO[p.estado] > PESO[estado]) estado = p.estado;
    diasConHueco = Math.max(diasConHueco, p.huecos.length);
  }
  return { sitioId, estado, diasConHueco };
}
