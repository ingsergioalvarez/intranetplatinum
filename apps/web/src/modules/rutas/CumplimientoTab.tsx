import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, CircleX, MapPinPlus, TriangleAlert } from 'lucide-react';
import {
  MOTIVO_VISITA_EXTRA_LABEL,
  diaSemanaDe,
  sumarDias,
  type CeldaCumplimiento,
  type DiaDeRuta,
  type FilaCumplimiento,
  type LlegadaPorRevisar,
} from '@platinum/shared';
import { Button, Card, EmptyState, Input, Modal, Select, Spinner, VisorFotos, cn } from '../../components/ui';
import { formatFechaHora, hoyLocal } from '../../core/format/fechas';
import { ErrorDelMapa } from '../zonas/ErrorDelMapa';
import { EstadoDeLlegada } from './EstadoDeLlegada';
import { tituloDia } from './fechasRuta';
import { MapaRuta, type PuntoMapa } from './MapaRuta';
import { RevisarLlegadaModal } from './RevisarLlegadaModal';
import { rutasService } from './rutas.service';

const DIAS_CORTOS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

type Rango = 'semana' | 'pasada' | '30' | 'otro';

const porcentaje = (cumplidos: number, planeados: number) => (planeados === 0 ? 0 : Math.round((cumplidos / planeados) * 100));

/** Cómo se pinta un día: verde si cumplió todo, rojo si no cumplió nada, ámbar si faltó algo; gris si el día sigue en curso. */
function colorDelDia(d: CeldaCumplimiento, hoy: string): string {
  if (d.total === 0) return 'border-violet-200 bg-violet-50 text-violet-800';
  if (d.cumplidos >= d.total) return 'border-green-200 bg-green-50 text-green-800';
  if (d.fecha === hoy) return 'border-slate-200 bg-slate-50 text-slate-700';
  if (d.cumplidos === 0) return 'border-red-200 bg-red-50 text-red-800';
  return 'border-amber-200 bg-amber-50 text-amber-800';
}

/**
 * Cumplimiento de las rutas (A-133): por persona y día, los sitios que le tocaban contra los que cuentan como visitados
 * (llegada verificada o aceptada por el jefe). Se toca un día para ver el mapa y la lista con las fotos.
 */
export function CumplimientoTab() {
  const hoy = hoyLocal();
  const lunes = sumarDias(hoy, -(diaSemanaDe(hoy) - 1));
  const [rango, setRango] = useState<Rango>('semana');
  const [otroDesde, setOtroDesde] = useState(sumarDias(hoy, -13));
  const [otroHasta, setOtroHasta] = useState(hoy);
  const [persona, setPersona] = useState('');
  const [abierto, setAbierto] = useState<{ supervisorId: number; nombre: string; fecha: string } | null>(null);

  const { desde, hasta } = useMemo(() => {
    if (rango === 'semana') return { desde: lunes, hasta: hoy };
    if (rango === 'pasada') return { desde: sumarDias(lunes, -7), hasta: sumarDias(lunes, -1) };
    if (rango === '30') return { desde: sumarDias(hoy, -29), hasta: hoy };
    return { desde: otroDesde, hasta: otroHasta };
  }, [rango, lunes, hoy, otroDesde, otroHasta]);
  const rangoValido = /^\d{4}-\d{2}-\d{2}$/.test(desde) && /^\d{4}-\d{2}-\d{2}$/.test(hasta) && desde <= hasta && sumarDias(desde, 61) >= hasta;

  const personas = useQuery({ queryKey: rutasService.keys.personas, queryFn: rutasService.personas });
  const idPersona = persona ? Number(persona) : null;
  const datos = useQuery({
    queryKey: rutasService.keys.cumplimiento(desde, hasta, idPersona),
    queryFn: () => rutasService.cumplimiento(desde, hasta, idPersona),
    enabled: rangoValido,
  });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1" role="group" aria-label="Periodo">
          {(
            [
              ['semana', 'Esta semana'],
              ['pasada', 'Semana pasada'],
              ['30', 'Últimos 30 días'],
              ['otro', 'Otro'],
            ] as const
          ).map(([k, t]) => (
            <button
              key={k}
              type="button"
              aria-pressed={rango === k}
              onClick={() => setRango(k)}
              className={cn('rounded-md px-3 py-1.5 text-sm font-medium', rango === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
            >
              {t}
            </button>
          ))}
        </div>
        {rango === 'otro' && (
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Input type="date" aria-label="Desde" value={otroDesde} max={hoy} onChange={(e) => setOtroDesde(e.target.value)} />
            al
            <Input type="date" aria-label="Hasta" value={otroHasta} max={hoy} onChange={(e) => setOtroHasta(e.target.value)} />
          </div>
        )}
        <div className="min-w-48">
          <Select
            aria-label="Supervisor"
            value={persona}
            onChange={(e) => setPersona(e.target.value)}
            options={[{ value: '', label: 'Todos los supervisores' }, ...(personas.data ?? []).map((p) => ({ value: p.id, label: p.nombre }))]}
          />
        </div>
      </div>

      {!rangoValido ? (
        <EmptyState title="Revisa las fechas" description="La fecha inicial debe ser antes de la final, y se pueden ver hasta 62 días." />
      ) : datos.isPending ? (
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner className="size-8" />
        </div>
      ) : datos.isError ? (
        <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />
      ) : datos.data.filas.length === 0 ? (
        <EmptyState title="Sin rutas en este periodo" description="Nadie tenía sitios asignados en esos días." />
      ) : (
        <>
          <Card className="mb-4 p-4">
            <p className="text-sm text-slate-600">
              {tituloDia(datos.data.desde)} al {tituloDia(datos.data.hasta)}
            </p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-3 text-slate-700">
              <span className="text-3xl font-semibold text-slate-900">{porcentaje(datos.data.cumplidos, datos.data.planeados)} %</span>
              <span className="text-sm">
                {datos.data.cumplidos} de {datos.data.planeados} sitios visitados
              </span>
              {datos.data.porRevisar > 0 && (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-amber-700">
                  <TriangleAlert className="size-4" aria-hidden /> {datos.data.porRevisar} por revisar
                </span>
              )}
            </p>
            <p className="mt-1 text-xs text-slate-500">Solo cuentan las llegadas verificadas o aceptadas por el jefe. Los días futuros no se cuentan.</p>
            <p className="mt-1 text-xs text-slate-500">
              Cada día: <span className="font-medium text-green-700">verde</span> cumplió todo, <span className="font-medium text-amber-700">ámbar</span> faltó algo, <span className="font-medium text-red-700">rojo</span> no visitó nada, <span className="font-medium text-violet-700">morado</span> solo visitas extra. Toca un día para ver el mapa y las fotos.
            </p>
          </Card>

          <div className="grid grid-cols-1 gap-3">
            {datos.data.filas.map((f) => (
              <FilaDeCumplimiento key={f.supervisorId} fila={f} hoy={hoy} onDia={(fecha) => setAbierto({ supervisorId: f.supervisorId, nombre: f.nombre, fecha })} />
            ))}
          </div>
        </>
      )}

      {abierto && <DiaDeCumplimiento {...abierto} hoy={hoy} onClose={() => setAbierto(null)} />}
    </>
  );
}

function FilaDeCumplimiento({ fila: f, hoy, onDia }: { fila: FilaCumplimiento; hoy: string; onDia: (fecha: string) => void }) {
  const pct = porcentaje(f.cumplidos, f.planeados);
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-base font-semibold text-slate-900">{f.nombre}</h3>
        <p className="text-sm text-slate-700">
          <span className="font-semibold">{f.cumplidos}</span> de {f.planeados} · <span className="font-semibold">{pct} %</span>
        </p>
        {f.porRevisar > 0 && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
            <TriangleAlert className="size-3.5" aria-hidden /> {f.porRevisar} por revisar
          </span>
        )}
        {f.rechazadas > 0 && <span className="text-xs font-semibold text-red-700">{f.rechazadas} rechazadas</span>}
        {f.extras > 0 && (
          <span className="text-xs text-violet-700">
            {f.extras} {f.extras === 1 ? 'visita extra' : 'visitas extra'}
          </span>
        )}
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <div className={cn('h-full rounded-full', pct >= 90 ? 'bg-green-500' : pct >= 60 ? 'bg-amber-500' : 'bg-red-500')} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {f.dias.map((d) => (
          <button
            key={d.fecha}
            type="button"
            onClick={() => onDia(d.fecha)}
            aria-label={`${f.nombre}, ${tituloDia(d.fecha)}: ${d.cumplidos} de ${d.total} sitios`}
            className={cn('rounded-lg border px-2 py-1 text-center text-xs leading-tight hover:brightness-95', colorDelDia(d, hoy))}
          >
            <span className="block font-medium">
              {DIAS_CORTOS[diaSemanaDe(d.fecha) - 1]} {Number(d.fecha.slice(8))}
            </span>
            <span className="block font-semibold">{d.total === 0 ? `+${d.extras}` : `${d.cumplidos}/${d.total}`}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}

/** Un día de una persona: el mapa y la lista, con la foto de cada visita. */
function DiaDeCumplimiento({ supervisorId, nombre, fecha, hoy, onClose }: { supervisorId: number; nombre: string; fecha: string; hoy: string; onClose: () => void }) {
  const dia = useQuery({ queryKey: rutasService.keys.dia(supervisorId, fecha), queryFn: () => rutasService.dia(supervisorId, fecha) });
  const porRevisar = useQuery({ queryKey: rutasService.keys.porRevisar, queryFn: rutasService.porRevisar });
  const [verFoto, setVerFoto] = useState<string | null>(null);
  const [revisando, setRevisando] = useState<LlegadaPorRevisar | null>(null);
  const paraRevisar = (id: number) => porRevisar.data?.find((x) => x.llegada.id === id) ?? null;

  return (
    <>
      <Modal open onClose={onClose} title={nombre} description={tituloDia(fecha)} size="lg">
        {dia.isPending ? (
          <div className="flex justify-center py-10 text-brand-600">
            <Spinner className="size-7" />
          </div>
        ) : dia.isError ? (
          <p className="py-6 text-center text-sm text-slate-600">No se pudo cargar el día.</p>
        ) : (
          <Contenido dia={dia.data} hoy={hoy} paraRevisar={paraRevisar} onRevisar={setRevisando} onFoto={setVerFoto} />
        )}
      </Modal>
      {revisando && <RevisarLlegadaModal item={revisando} onClose={() => setRevisando(null)} />}
      <VisorFotos fotos={verFoto ? [{ url: verFoto }] : []} indice={verFoto ? 0 : null} onClose={() => setVerFoto(null)} />
    </>
  );
}

function Contenido({
  dia,
  hoy,
  paraRevisar,
  onRevisar,
  onFoto,
}: {
  dia: DiaDeRuta;
  hoy: string;
  paraRevisar: (id: number) => LlegadaPorRevisar | null;
  onRevisar: (x: LlegadaPorRevisar) => void;
  onFoto: (url: string) => void;
}) {
  const pasado = dia.fecha < hoy;
  const cuenta = (s: DiaDeRuta['sitios'][number]) => !!s.llegada && s.llegada.revision !== 'rechazada' && (s.llegada.verificacion === 'verificada' || s.llegada.revision === 'aceptada');
  const cumplidos = dia.sitios.filter(cuenta).length;

  const puntos: PuntoMapa[] = [
    ...dia.sitios.map((s): PuntoMapa => {
      const estado = cuenta(s) ? 'visitado' : s.llegada?.revision === 'pendiente' ? 'por_revisar' : pasado ? 'no_visitado' : 'pendiente';
      return { id: s.sitioId, lat: s.lat, lng: s.lng, titulo: `${s.nombre}${estado === 'no_visitado' ? ' · no se visitó' : ''}`, estado };
    }),
    ...dia.extras.map((x): PuntoMapa => ({ id: -x.id, lat: x.llegada.lat, lng: x.llegada.lng, titulo: `${x.sitio} · visita extra`, estado: 'extra' })),
  ];
  const hayMapa = puntos.some((p) => p.lat !== null && p.lng !== null);

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700">
        <span className="font-semibold">
          {cumplidos} de {dia.sitios.length}
        </span>{' '}
        sitios visitados{dia.extras.length > 0 && ` · ${dia.extras.length} ${dia.extras.length === 1 ? 'visita extra' : 'visitas extra'}`}
      </p>

      {hayMapa && (
        <div className="overflow-hidden rounded-lg border border-slate-200">
          <ErrorDelMapa className="h-64">
            <MapaRuta puntos={puntos} className="h-64 w-full" />
          </ErrorDelMapa>
          <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-500">
            <span className="font-medium text-green-700">Verde</span>: visitado. <span className="font-medium text-amber-700">Ámbar</span>: por revisar.{' '}
            {pasado ? <span className="font-medium text-red-700">Rojo: no se visitó. </span> : <span className="font-medium text-blue-700">Azul: pendiente. </span>}
            <span className="font-medium text-violet-700">Morado</span>: visita extra.
          </p>
        </div>
      )}

      <ul className="grid grid-cols-1 divide-y divide-slate-100">
        {dia.sitios.map((s, i) => {
          const ll = s.llegada;
          const item = ll?.revision === 'pendiente' ? paraRevisar(ll.id) : null;
          return (
            <li key={s.sitioId} className="flex items-center gap-3 py-2">
              {cuenta(s) ? (
                <CircleCheck className="size-5 shrink-0 text-green-600" aria-label="Visitado" />
              ) : ll?.revision === 'pendiente' ? (
                <TriangleAlert className="size-5 shrink-0 text-amber-600" aria-label="Por revisar" />
              ) : (
                <CircleX className={cn('size-5 shrink-0', pasado || ll ? 'text-red-600' : 'text-slate-300')} aria-label={pasado ? 'No se visitó' : 'Pendiente'} />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {i + 1}. {s.nombre}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {s.cliente} · {ll ? `llegó ${formatFechaHora(ll.llegadaEn)}` : pasado ? 'No se visitó' : 'Pendiente'}
                </p>
                {ll && <EstadoDeLlegada ll={ll} />}
              </div>
              {item && (
                <Button size="sm" variant="secondary" onClick={() => onRevisar(item)}>
                  Revisar
                </Button>
              )}
              {s.foto && (
                <button type="button" className="shrink-0 overflow-hidden rounded-md border border-slate-200" aria-label={`Ver la foto de ${s.nombre}`} onClick={() => onFoto(s.foto!)}>
                  <img src={s.foto} alt="" className="size-12 object-cover" />
                </button>
              )}
            </li>
          );
        })}
        {dia.extras.map((x) => {
          const item = x.llegada.revision === 'pendiente' ? paraRevisar(x.llegada.id) : null;
          return (
            <li key={`e${x.id}`} className="flex items-center gap-3 py-2">
              <MapPinPlus className="size-5 shrink-0 text-violet-600" aria-label="Visita extra" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {x.sitio} <span className="text-xs font-normal text-violet-700">visita extra</span>
                </p>
                <p className="truncate text-xs text-slate-500">
                  {x.motivo === 'otro' ? (x.motivoTexto ?? 'Otro') : MOTIVO_VISITA_EXTRA_LABEL[x.motivo]} · {formatFechaHora(x.registradaEn)}
                </p>
                <EstadoDeLlegada ll={x.llegada} />
              </div>
              {item && (
                <Button size="sm" variant="secondary" onClick={() => onRevisar(item)}>
                  Revisar
                </Button>
              )}
              {x.foto && (
                <button type="button" className="shrink-0 overflow-hidden rounded-md border border-slate-200" aria-label={`Ver la foto de la visita a ${x.sitio}`} onClick={() => onFoto(x.foto!)}>
                  <img src={x.foto} alt="" className="size-12 object-cover" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
