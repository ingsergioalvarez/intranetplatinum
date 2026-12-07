import {
  type FilaAsistencia,
  type FilaChecadasZona,
  type FilaPersonalDia,
  type PersonalDelDia,
  type PersonalDelDiaQuery,
  type ResumenPersonalDia,
  type TableroChecadas,
  type TableroChecadasFiltro,
} from '@platinum/shared';
import { hoyISO } from '../../core';

/** Los guardias del día con su jornada o su turno: lo que ya calcula la asistencia de los guardias. */
export type GuardiasDelDia = (filtro: { fecha: string; q?: string; soloAlertas?: boolean }) => Promise<FilaAsistencia[]>;

/** Quién checó dónde en la oficina: lo que ya calcula Checadas de zonas. */
export interface TableroDeOficina {
  tablero(filtro: TableroChecadasFiltro, cartera: number | undefined): Promise<TableroChecadas>;
}

/** Una persona de oficina «con alerta»: llegó tarde, faltó, no checó salida, comió de más o alguna checada trae alerta. */
export const oficinaConAlerta = (f: FilaChecadasZona) =>
  f.estado === 'tarde' ||
  f.estado === 'falta' ||
  f.sinSalida ||
  f.comidaLarga ||
  [f.entrada, f.inicioComida, f.finComida, f.salida].some((c) => !!c && c.alertas.length > 0);

/** Cómo va el día de estas filas, con las mismas funciones de estado de cada pantalla (A-217). */
export function resumirDia(filas: FilaPersonalDia[]): ResumenPersonalDia {
  const r: ResumenPersonalDia = { esperados: 0, checaron: 0, tarde: 0, faltas: 0, pendientes: 0 };
  for (const f of filas) {
    if (f.tipo === 'oficina') {
      const { estado } = f.fila;
      if (estado === 'excluida' || estado === 'dia_sin_trabajo') continue;
      r.esperados++;
      if (f.fila.entrada) r.checaron++;
      if (estado === 'tarde') r.tarde++;
      else if (estado === 'falta') r.faltas++;
      else if (estado === 'pendiente') r.pendientes++;
    } else {
      r.esperados++;
      const { jornada, turno } = f.fila;
      if (jornada) {
        r.checaron++;
        if (jornada.alertas.includes('retardo') && !jornada.justificadas.includes('retardo')) r.tarde++;
      } else if (turno?.estado === 'falta' || turno?.estado === 'no_se_presento') r.faltas++;
      else r.pendientes++;
    }
  }
  return r;
}

const nombreDe = (f: FilaPersonalDia) => (f.tipo === 'guardia' ? f.fila.guardia.nombre : f.fila.persona.nombre);

/**
 * Asistencia de todo el personal en una sola tabla (A-197): junta a los guardias (por sitio y turno) con la oficina
 * (supervisores, administradores y RH que checan en zonas), una fila por persona y ordenadas por nombre. No calcula nada propio:
 * cada estado (a tiempo, tarde, falta, sin checar aún…) sale de las mismas funciones que usan las pantallas de cada grupo, así que
 * una persona nunca aparece con un estado distinto aquí y allá.
 */
export class PersonalDelDiaService {
  constructor(
    private readonly guardias: GuardiasDelDia,
    private readonly oficina: TableroDeOficina,
    private readonly hoy: () => string = () => hoyISO(),
  ) {}

  async personal({ fecha, q, soloAlertas, grupo, page, limit }: PersonalDelDiaQuery, cartera: number | undefined): Promise<PersonalDelDia> {
    const dia = fecha ?? this.hoy();
    const [losGuardias, tablero] = await Promise.all([
      grupo === 'oficina' ? Promise.resolve<FilaAsistencia[]>([]) : this.guardias({ fecha: dia, q, soloAlertas }),
      // Siempre se consulta: de ahí salen los datos del día (laboral o sin trabajo), aunque no se muestre la oficina.
      this.oficina.tablero({ fecha: dia, q }, cartera),
    ]);
    const deOficina = grupo === 'guardias' ? [] : tablero.personas.filter((f) => !soloAlertas || oficinaConAlerta(f));

    const filas: FilaPersonalDia[] = [
      ...losGuardias.map((fila): FilaPersonalDia => ({ tipo: 'guardia', fila })),
      ...deOficina.map((fila): FilaPersonalDia => ({ tipo: 'oficina', fila })),
    ].sort((a, b) => nombreDe(a).localeCompare(nombreDe(b), 'es'));

    return {
      items: filas.slice((page - 1) * limit, page * limit),
      total: filas.length,
      page,
      limit,
      fecha: dia,
      resumen: resumirDia(filas),
      esDiaLaboral: tablero.esDiaLaboral,
      diaSinTrabajo: tablero.diaSinTrabajo,
    };
  }
}
