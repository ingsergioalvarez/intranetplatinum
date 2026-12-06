import { useMemo, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CalendarOff } from 'lucide-react';
import {
  ROL_DESCRIPCIONES,
  type FilaAsistencia,
  type FilaChecadasZona,
  type FilaPersonalDia,
  type GrupoPersonal,
  type Rol,
} from '@platinum/shared';
import { Badge, DataTable, EmptyState, Pagination, type Column } from '../../components/ui';
import { Celda, EstadoBadge } from '../checadas/TableroChecadasPage';
import { DetalleChecadasModal } from '../checadas/DetalleChecadasModal';
import { checadasService } from '../checadas/checadas.service';
import { duracion } from '../checadas/tableroUtil';
import { formatFecha } from '../../core/format/fechas';
import { formatHora } from './formato';

const rolDe = (rol: string | undefined) => (rol ? (ROL_DESCRIPCIONES[rol as Rol] ?? rol) : '');

const nombreDe = (r: FilaPersonalDia) => (r.tipo === 'guardia' ? r.fila.guardia.nombre : r.fila.persona.nombre);

/** Rol y, si la persona de oficina lleva turno del catálogo, su turno con el horario. */
const rolYTurno = (f: FilaChecadasZona) =>
  `${rolDe(f.persona.rol)}${f.turno ? ` · ${f.turno.nombre} (${f.turno.horaEntrada} a ${f.turno.horaSalida})` : ''}`;

function Persona({ r }: { r: FilaPersonalDia }) {
  const nombre = nombreDe(r);
  const foto = r.tipo === 'guardia' ? r.fila.guardia.foto || r.fila.jornada?.entrada?.foto : r.fila.entrada?.foto;
  return (
    <div className="flex items-center gap-2.5">
      {foto ? (
        <img src={foto} alt={nombre} className="size-8 shrink-0 rounded-full object-cover ring-1 ring-slate-200" />
      ) : (
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800">
          {nombre.slice(0, 2).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <span className="block truncate font-medium text-slate-900">{nombre}</span>
        <span className="block truncate text-xs text-slate-500">
          {r.tipo === 'guardia' ? (rolDe(r.fila.guardia.rol) || 'Guardia') : rolYTurno(r.fila)}
        </span>
      </div>
    </div>
  );
}

/** Las comidas de una persona de oficina: de qué hora a qué hora, o «en curso». */
function ComidasOficina({ f }: { f: FilaChecadasZona }) {
  if (!f.inicioComida) return <>—</>;
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-700">
      {formatHora(f.inicioComida.registradaEn)} –{' '}
      {f.finComida ? formatHora(f.finComida.registradaEn) : !f.salida ? <span className="font-medium text-amber-700">en curso</span> : '—'}
    </span>
  );
}

/**
 * Asistencia de todo el personal en una sola tabla (A-197): los guardias, con las mismas celdas de siempre, y la oficina
 * (supervisores, administradores y RH) con las de Checadas de zonas, una fila por persona y con su rol y su lugar. Los estados salen
 * del servidor, de las mismas cuentas de cada pantalla. Al tocar a un guardia se abre su ficha; a alguien de oficina, su detalle del día.
 */
export function TablaPersonalDia({
  grupo,
  fecha,
  q,
  soloAlertas,
  page,
  limite,
  onPage,
  columnasGuardia,
  accionesGuardia,
  alAbrirGuardia,
}: {
  grupo: Exclude<GrupoPersonal, 'guardias'>;
  fecha: string;
  q: string;
  soloAlertas: boolean;
  page: number;
  limite: number;
  onPage: (p: number) => void;
  /** Las columnas de la tabla de guardias: de ahí salen las celdas de entrada, comidas, salida, horas y estado de los guardias. */
  columnasGuardia: Column<FilaAsistencia>[];
  accionesGuardia?: (f: FilaAsistencia) => ReactNode;
  alAbrirGuardia: (id: number) => void;
}) {
  const [detalle, setDetalle] = useState<FilaChecadasZona | null>(null);
  const params = { fecha, q: q || undefined, soloAlertas: soloAlertas || undefined, grupo, page, limit: limite };
  const lista = useQuery({
    queryKey: checadasService.keys.personal(params),
    queryFn: () => checadasService.personal(params),
    placeholderData: keepPreviousData,
  });

  const columnas = useMemo<Column<FilaPersonalDia>[]>(() => {
    // Para las columnas que comparten guardias y oficina: la celda del guardia es la de siempre; la de oficina, la de Checadas de zonas.
    const mixta = (key: string, oficina: (f: FilaChecadasZona) => ReactNode, extra: Partial<Column<FilaPersonalDia>> = {}): Column<FilaPersonalDia> => {
      const g = columnasGuardia.find((c) => c.key === key)!;
      return { key, header: g.header, className: g.className, mobile: g.mobile, ...extra, render: (r) => (r.tipo === 'guardia' ? g.render(r.fila) : oficina(r.fila)) };
    };
    return [
      { key: 'persona', header: 'Persona', mobile: 'title', render: (r) => <Persona r={r} /> },
      {
        key: 'lugar',
        header: 'Lugar',
        mobile: 'subtitle',
        render: (r) =>
          r.tipo === 'guardia' ? (
            <>
              {r.fila.sitio?.nombre ?? '—'}
              {r.fila.cobertura && (
                <Badge tone="brand" className="ml-1.5 align-middle">
                  Cobertura
                </Badge>
              )}
            </>
          ) : (
            (r.fila.entrada?.zona?.nombre ?? (r.fila.entrada ? 'Sin zona' : '—'))
          ),
      },
      mixta('entrada', (f) => <Celda c={f.entrada} />),
      mixta('comidas', (f) => <ComidasOficina f={f} />),
      mixta('salida', (f) => <Celda c={f.salida} />),
      mixta('horas', (f) => (f.minutosTrabajados === null ? '—' : duracion(f.minutosTrabajados))),
      mixta('estado', (f) => <EstadoBadge fila={f} />),
    ];
  }, [columnasGuardia]);

  if (lista.isError) {
    return <EmptyState title="No se pudo cargar la asistencia" description="Revisa tu conexión e intenta de nuevo." />;
  }

  const avisoDia = lista.data?.diaSinTrabajo ? `Día sin trabajo: ${lista.data.diaSinTrabajo}` : lista.data && !lista.data.esDiaLaboral ? 'No es día laboral de la oficina' : null;
  return (
    <>
      {avisoDia && (
        <p className="flex items-center gap-2 border-b border-slate-100 bg-sky-50 px-4 py-2 text-sm text-sky-800">
          <CalendarOff className="size-4 shrink-0" aria-hidden />
          {avisoDia} · {formatFecha(fecha)}. La oficina no cuenta falta.
        </p>
      )}
      <DataTable
        columns={columnas}
        rows={lista.data?.items ?? []}
        rowKey={(r) => (r.tipo === 'guardia' ? `g-${r.fila.guardia.id}-${r.fila.jornada?.entrada.id ?? 'sin'}` : `o-${r.fila.persona.id}`)}
        loading={lista.isPending}
        onRowClick={(r) => (r.tipo === 'guardia' ? alAbrirGuardia(r.fila.guardia.id) : setDetalle(r.fila))}
        actions={accionesGuardia ? (r) => (r.tipo === 'guardia' ? accionesGuardia(r.fila) : null) : undefined}
        emptyTitle="Sin personal"
        emptyDescription={q || soloAlertas ? 'Prueba con otros filtros.' : 'Nadie tenía asignación ni checó este día.'}
      />
      {lista.data && <Pagination page={page} limit={limite} total={lista.data.total} onPageChange={onPage} />}
      {detalle && <DetalleChecadasModal fila={detalle} fecha={fecha} onClose={() => setDetalle(null)} puedeEditar={false} onNoChecaCambia={() => undefined} />}
    </>
  );
}
