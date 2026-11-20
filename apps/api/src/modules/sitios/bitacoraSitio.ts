import type { Request, Response } from 'express';
import {
  horaLegible,
  horaSalida,
  textoDias,
  type DiasPuesto,
  type EventoBitacoraSitio,
  type IdParam,
  type TipoEventoSitio,
} from '@platinum/shared';
import { BaseController, HttpError } from '../../core';
import { getPrisma } from '../../core/data/prisma';

/** Un registro de la auditoría que toca al sitio. */
export interface FilaAuditoria {
  id: string;
  fecha: Date;
  autor: string | null;
  accion: string;
  datos: Record<string, unknown> | null;
}

/** Lee de la auditoría lo que le pasó a un sitio (A-112). */
export abstract class BitacoraSitioRepository {
  abstract existeSitio(sitioId: number): Promise<boolean>;
  abstract eventos(sitioId: number, limite: number): Promise<FilaAuditoria[]>;
}

export class PrismaBitacoraSitioRepository extends BitacoraSitioRepository {
  async existeSitio(sitioId: number) {
    return (await getPrisma().sitio.count({ where: { id: sitioId } })) > 0;
  }

  async eventos(sitioId: number, limite: number) {
    const filas = await getPrisma().auditoria.findMany({
      where: {
        OR: [
          // Eventos del sitio mismo (alta, edición, baja, supervisor)…
          { entidad: 'sitios', entidadId: String(sitioId) },
          // …y los que lo mencionan en sus datos (puestos, asignaciones, suplencias).
          { datos: { path: '$.sitioId', equals: sitioId } },
        ],
      },
      orderBy: { fecha: 'desc' },
      take: limite,
      include: { usuario: { select: { nombre: true } } },
    });
    return filas.map((f) => ({
      id: String(f.id),
      fecha: f.fecha,
      autor: f.usuario?.nombre ?? null,
      accion: f.accion,
      datos: (f.datos as Record<string, unknown> | null) ?? null,
    }));
  }
}

type Datos = Record<string, unknown>;
const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);
const numero = (v: unknown) => (typeof v === 'number' ? v : null);
const objeto = (v: unknown): Datos => (v && typeof v === 'object' ? (v as Datos) : {});

/** "2026-11-12" → "12 nov" */
const fechaCorta = (f: unknown) =>
  typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f)
    ? new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${f}T12:00:00Z`)).replace('.', '')
    : '';

const rangoFechas = (desde: unknown, hasta: unknown) =>
  hasta && hasta !== desde ? `${fechaCorta(desde)} al ${fechaCorta(hasta)}` : fechaCorta(desde);

/** "las 24 horas" o "de 8:00 a.m. a 8:00 p.m." (sin horario = null). */
function rangoPuesto(horas: unknown, entrada: unknown) {
  const h = numero(horas);
  const e = texto(entrada);
  if (!h || !e) return null;
  return h >= 24 ? 'las 24 horas' : `de ${horaLegible(e)} a ${horaLegible(horaSalida(h, e))}`;
}

const guardias = (n: number) => `${n} ${n === 1 ? 'guardia' : 'guardias'}`;
const diasTexto = (d: unknown) => (d && typeof d === 'object' && 'tipo' in d ? textoDias(d as DiasPuesto).toLowerCase() : null);

function cambiosDePuesto(antes: Datos, despues: Datos) {
  const cambios: string[] = [];
  if (antes.nombre !== despues.nombre) cambios.push(`ahora se llama «${texto(despues.nombre) ?? ''}»`);
  const a = rangoPuesto(antes.horas, antes.horaEntrada);
  const d = rangoPuesto(despues.horas, despues.horaEntrada);
  if (a !== d) cambios.push(a ? `horario ${d ?? 'sin definir'} (antes ${a})` : `horario ${d ?? 'sin definir'}`);
  if (antes.presentes !== despues.presentes) {
    const x = numero(antes.presentes);
    const y = numero(despues.presentes);
    if (x !== null && y !== null) cambios.push(`de ${guardias(x)} a ${guardias(y)} a la vez`);
  }
  const da = diasTexto(antes.dias);
  const dd = diasTexto(despues.dias);
  if (da !== dd && dd) cambios.push(`días: ${dd}${da ? ` (antes ${da})` : ''}`);
  return cambios;
}

const CAMPOS_SITIO: Record<string, string> = {
  nombre: 'el nombre',
  lat: 'la ubicación',
  lng: 'la ubicación',
  radioM: 'el radio de asistencia',
  referencias: 'las referencias',
  direccion: 'la dirección',
  calle: 'la dirección',
  numExterior: 'la dirección',
  numInterior: 'la dirección',
  colonia: 'la dirección',
  codigoPostal: 'la dirección',
  municipio: 'la dirección',
  estado: 'la dirección',
};

/** Redacta un registro de auditoría como línea de la bitácora del sitio; null si no es de las que se muestran. */
export function describirEvento(accion: string, datos: Datos | null): { tipo: TipoEventoSitio; texto: string } | null {
  const d = datos ?? {};
  const quien = texto(d.destinatario);
  switch (accion) {
    case 'clientes.sitio_crear': {
      const puestos = Array.isArray(d.puestos) ? d.puestos.filter((p): p is string => typeof p === 'string') : [];
      const detalle = puestos.length > 0 ? ` con ${puestos.length === 1 ? 'el puesto' : 'los puestos'} ${puestos.map((p) => `«${p}»`).join(', ')}` : '';
      return { tipo: 'sitio', texto: `Se creó el sitio${detalle}` };
    }
    case 'clientes.sitio_editar': {
      const campos = [...new Set(Object.keys(objeto(d.despues)).map((k) => CAMPOS_SITIO[k]).filter(Boolean))];
      return { tipo: 'sitio', texto: campos.length > 0 ? `Se editó ${campos.join(', ')}` : 'Se editaron los datos del sitio' };
    }
    case 'clientes.sitio_baja':
      return { tipo: 'sitio', texto: 'El sitio se dio de baja' };
    case 'clientes.sitio_reactivar':
      return { tipo: 'sitio', texto: 'El sitio se reactivó' };
    case 'sitios.supervisor': {
      const nombre = texto(d.supervisor);
      return { tipo: 'sitio', texto: nombre ? `Supervisor del sitio: ${nombre}` : 'Se quitó al supervisor del sitio' };
    }

    case 'puestos.crear': {
      const rango = rangoPuesto(d.horas, d.horaEntrada);
      return { tipo: 'puesto', texto: `Puesto «${texto(d.nombre) ?? ''}» creado${rango ? `: ${rango}` : ''}` };
    }
    case 'puestos.actualizar': {
      const despues = objeto(d.despues);
      const cambios = cambiosDePuesto(objeto(d.antes), despues);
      return { tipo: 'puesto', texto: `Puesto «${texto(despues.nombre) ?? ''}»: ${cambios.length > 0 ? cambios.join('; ') : 'sin cambios en lo que necesita'}` };
    }
    case 'puestos.eliminar':
      return { tipo: 'puesto', texto: `Puesto «${texto(d.nombre) ?? ''}» eliminado` };

    case 'sitios.asignar': {
      const turno = texto(d.turno);
      const hasta = fechaCorta(d.hasta);
      return {
        tipo: 'guardia',
        texto: `${quien ?? 'Alguien'} asignado${turno ? ` (turno ${turno})` : ''} desde el ${fechaCorta(d.desde)}${hasta ? ` hasta el ${hasta}` : ''}`,
      };
    }
    case 'sitios.reasignar':
      return { tipo: 'guardia', texto: `Se cambió el inicio de una asignación al ${fechaCorta(d.nuevoDesde)}` };
    case 'sitios.editar_asignacion': {
      const antes = objeto(d.antes);
      const despues = objeto(d.despues);
      if (despues.hasta && !antes.hasta) {
        return { tipo: 'guardia', texto: `${quien ?? 'Una asignación'} ${quien ? 'dejó el sitio' : 'terminó'} el ${fechaCorta(despues.hasta)}` };
      }
      return { tipo: 'guardia', texto: `Se editó la asignación${quien ? ` de ${quien}` : ''} (horario o fecha final)` };
    }
    case 'sitios.cancelar_asignacion':
      return { tipo: 'guardia', texto: `Se canceló la asignación de ${quien ?? 'un guardia'}${fechaCorta(d.desde) ? ` (empezaba el ${fechaCorta(d.desde)})` : ''}` };
    case 'sitios.eliminar_asignacion':
      return { tipo: 'guardia', texto: `Se eliminó la asignación de ${quien ?? 'un guardia'}` };

    case 'coberturas.crear': {
      const cubre = texto(d.cubreA);
      const motivo = texto(d.motivo);
      const horario = texto(d.horario);
      return {
        tipo: 'suplencia',
        texto: `${texto(d.guardia) ?? 'Un guardia'} cubre${cubre ? ` a ${cubre}` : ''} · ${rangoFechas(d.desde, d.hasta)}${horario ? ` · ${horario}` : ''}${motivo ? ` · «${motivo}»` : ''}`,
      };
    }
    case 'coberturas.cancelar':
      return { tipo: 'suplencia', texto: `Se canceló la suplencia de ${texto(d.guardia) ?? 'un guardia'} (${rangoFechas(d.desde, d.hasta)})` };
    default:
      return null;
  }
}

/** Líneas redactadas de lo que le ha pasado al sitio, de la más reciente a la más vieja. */
export async function bitacoraDelSitio(repo: BitacoraSitioRepository, sitioId: number, limite = 300): Promise<EventoBitacoraSitio[]> {
  const filas = await repo.eventos(sitioId, limite);
  return filas.flatMap((f) => {
    const e = describirEvento(f.accion, f.datos);
    return e ? [{ id: f.id, fecha: f.fecha.toISOString(), autor: f.autor, ...e }] : [];
  });
}

export class BitacoraSitioController extends BaseController {
  constructor(private readonly repo: BitacoraSitioRepository) {
    super();
  }

  listar = async (req: Request, res: Response) => {
    const { id } = this.params<IdParam>(req);
    if (!(await this.repo.existeSitio(id))) throw HttpError.notFound('Sitio no encontrado');
    return this.ok(res, await bitacoraDelSitio(this.repo, id));
  };
}
