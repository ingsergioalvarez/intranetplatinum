import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, CircleCheck, CircleX, Copy, MapPinPlus, Pencil, Shuffle, TriangleAlert, X } from 'lucide-react';
import { MOTIVO_SIN_VERIFICAR_LABEL, MOTIVO_VISITA_EXTRA_LABEL, diaSemanaDe, type LlegadaDetalle, type LlegadaPorRevisar, type PersonaRuta, type PlanSemana, type SitioPlan } from '@platinum/shared';
import { Button, Card, EmptyState, FormField, FormModal, Input, Select, Spinner, VisorFotos, cn, toast } from '../../components/ui';
import { ApiError, mensajeDeError } from '../../core/api';
import { formatFechaHora, hoyLocal } from '../../core/format/fechas';
import { ErrorDelMapa } from '../zonas/ErrorDelMapa';
import { nombreDiaSemana, tituloDia } from './fechasRuta';
import { MapaRuta, type MarcaMapa, type PuntoMapa } from './MapaRuta';
import { RevisarLlegadaModal } from './RevisarLlegadaModal';
import { AdvertenciasLlegada } from './AdvertenciasLlegada';
import { rutasService } from './rutas.service';

const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** Un botón chico de solo ícono, para las acciones de cada sitio. */
function Accion({ etiqueta, icono, onClick, disabled }: { etiqueta: string; icono: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      disabled={disabled}
      onClick={onClick}
      className="rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-30"
    >
      {icono}
    </button>
  );
}

/** Lo que el jefe debe saber de una llegada sin verificar: por qué, y en qué va su revisión. */
function EstadoDeLlegada({ ll }: { ll: LlegadaDetalle }) {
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

/**
 * La ruta de una persona (A-131): su semana completa, de lunes a domingo, se ve y se edita en la misma pantalla, con el
 * mapa debajo (el día elegido o toda la semana). Se llega desde el panel; sin persona en la dirección, parte de la primera.
 * Solo quien tiene `rutas.gestionar`.
 */
export function PlaneacionRutasPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { supervisorId: idUrl } = useParams();
  const [params, setParams] = useSearchParams();
  const hoy = hoyLocal();
  const diaHoy = diaSemanaDe(hoy);
  const diaUrl = Number(params.get('dia'));
  const [diaElegido, setDiaElegido] = useState(diaUrl >= 1 && diaUrl <= 7 ? diaUrl : diaHoy);
  const [mapaSemana, setMapaSemana] = useState(false);
  const [agregandoEn, setAgregandoEn] = useState<number | null>(null);
  const [editando, setEditando] = useState<SitioPlan | null>(null);
  const [copiando, setCopiando] = useState(false);
  const [pasando, setPasando] = useState(false);
  const [verFoto, setVerFoto] = useState<string | null>(null);
  const [revisando, setRevisando] = useState<LlegadaPorRevisar | null>(null);

  const personas = useQuery({ queryKey: rutasService.keys.personas, queryFn: rutasService.personas });

  // Sin persona en la dirección, se parte de la primera de la lista.
  const supervisorId = idUrl ? Number(idUrl) : (personas.data?.[0]?.id ?? null);
  useEffect(() => {
    if (!idUrl && supervisorId !== null) navigate(`/rutas/persona/${supervisorId}${params.toString() ? `?${params}` : ''}`, { replace: true });
  }, [idUrl, supervisorId, navigate, params]);

  const sid = supervisorId ?? 0;
  const plan = useQuery({ queryKey: rutasService.keys.plan(sid), queryFn: () => rutasService.plan(sid), enabled: supervisorId !== null });
  const delDiaDeHoy = useQuery({
    queryKey: rutasService.keys.dia(sid, hoy),
    queryFn: () => rutasService.dia(sid, hoy),
    enabled: supervisorId !== null,
    refetchInterval: 60_000,
  });
  const persona = personas.data?.find((p) => p.id === supervisorId);
  const porRevisar = useQuery({ queryKey: rutasService.keys.porRevisar, queryFn: rutasService.porRevisar, refetchInterval: 60_000 });
  const paraRevisar = (llegadaId: number) => porRevisar.data?.find((x) => x.llegada.id === llegadaId) ?? null;

  const alCambiar = (nuevo: PlanSemana) => {
    qc.setQueryData(rutasService.keys.plan(nuevo.supervisorId), nuevo);
    void qc.invalidateQueries({ queryKey: rutasService.keys.personas });
    void qc.invalidateQueries({ queryKey: rutasService.keys.semana });
    void qc.invalidateQueries({ queryKey: ['rutas', 'panel'] });
    void qc.invalidateQueries({ queryKey: ['rutas', 'dia'] });
  };
  const quitar = useMutation({ mutationFn: (id: number) => rutasService.quitar(id), onSuccess: alCambiar, onError: (e) => toast.error(mensajeDeError(e)) });
  const mover = useMutation({
    mutationFn: (v: { id: number; direccion: 'arriba' | 'abajo' }) => rutasService.mover(v.id, v.direccion),
    onSuccess: alCambiar,
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  const elegirPersona = (id: number) => navigate(`/rutas/persona/${id}?dia=${diaElegido}`);
  const elegirDia = (n: number) => {
    setDiaElegido(n);
    setMapaSemana(false);
    setParams({ dia: String(n) }, { replace: true });
  };

  // Lo que ve el mapa: el día elegido o toda la semana. Si el día elegido es hoy, se usa lo real de hoy (con visitados y
  // con lo que se haya pasado a otro).
  const puntos = useMemo<PuntoMapa[]>(() => {
    if (!plan.data) return [];
    if (mapaSemana) {
      const porSitio = new Map<number, { sitio: SitioPlan; dias: number[] }>();
      plan.data.dias.forEach((sitios, i) => {
        for (const s of sitios) {
          const previo = porSitio.get(s.sitioId);
          if (previo) previo.dias.push(i + 1);
          else porSitio.set(s.sitioId, { sitio: s, dias: [i + 1] });
        }
      });
      return [...porSitio.values()].map(({ sitio, dias }) => ({
        id: sitio.sitioId,
        lat: sitio.lat,
        lng: sitio.lng,
        titulo: `${sitio.nombre} · ${sitio.cliente} (${dias.map((d) => DIAS_CORTOS[d - 1]).join(', ')})`,
      }));
    }
    if (diaElegido === diaHoy && delDiaDeHoy.data) {
      return delDiaDeHoy.data.sitios.map((s) => ({
        id: s.sitioId,
        lat: s.lat,
        lng: s.lng,
        titulo: `${s.nombre} · ${s.cliente}${s.llegada?.revision === 'pendiente' ? ' (por revisar)' : s.visitado ? ' (visitado)' : ''}`,
        estado: s.llegada?.revision === 'pendiente' ? ('por_revisar' as const) : s.visitado ? ('visitado' as const) : ('pendiente' as const),
      }));
    }
    return plan.data.dias[diaElegido - 1]!.map((s) => ({ id: s.sitioId, lat: s.lat, lng: s.lng, titulo: `${s.nombre} · ${s.cliente}` }));
  }, [plan.data, mapaSemana, diaElegido, diaHoy, delDiaDeHoy.data]);

  // Dónde marcaron realmente las llegadas sin verificar de hoy (A-160).
  const marcas = useMemo<MarcaMapa[]>(() => {
    if (mapaSemana || diaElegido !== diaHoy || !delDiaDeHoy.data) return [];
    return delDiaDeHoy.data.sitios.flatMap((s) => {
      const ll = s.llegada;
      if (!ll || ll.verificacion !== 'sin_verificar' || ll.revision === 'rechazada' || ll.lat === null || ll.lng === null) return [];
      return [
        {
          lat: ll.lat,
          lng: ll.lng,
          precisionM: ll.precisionM,
          titulo: `${s.nombre}: marcó aquí${ll.distanciaM !== null ? `, a ${ll.distanciaM} m del sitio` : ''}, ${formatFechaHora(ll.llegadaEn)}`,
          hacia: s.lat !== null && s.lng !== null ? { lat: s.lat, lng: s.lng } : undefined,
        },
      ];
    });
  }, [mapaSemana, diaElegido, diaHoy, delDiaDeHoy.data]);

  if (personas.isPending) {
    return (
      <div className="flex justify-center py-16 text-brand-600">
        <Spinner className="size-8" />
      </div>
    );
  }
  if (personas.isError) return <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />;

  const hoyTotal = delDiaDeHoy.data?.sitios.length ?? 0;
  const hoyHechos = delDiaDeHoy.data?.sitios.filter((s) => s.llegada && s.llegada.revision !== 'rechazada' && (s.llegada.verificacion === 'verificada' || s.llegada.revision === 'aceptada')).length ?? 0;
  const hoyPorRevisar = delDiaDeHoy.data?.sitios.filter((s) => s.llegada?.revision === 'pendiente').length ?? 0;
  const totalSemana = plan.data?.dias.reduce((a, d) => a + d.length, 0) ?? 0;

  return (
    <>
      <div className="mb-4">
        <Link to="/rutas" className="mb-1 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Rutas
        </Link>
        <h1 className="text-xl font-bold text-slate-900 md:text-2xl">{persona ? `Ruta de ${persona.nombre}` : 'Planear rutas'}</h1>
        <p className="text-sm text-slate-500">La semana se repite sola. Aquí la ves completa y la editas.</p>
      </div>

      {personas.data.length === 0 ? (
        <EmptyState
          title="Nadie recorre sitios todavía"
          description="Los supervisores aparecen aquí solos. A un administrador, dale el permiso «Recorrer una ruta de sitios» en Roles y permisos, Por persona."
        />
      ) : (
        <>
          <Card className="mb-4 space-y-3 p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] md:items-end">
              <FormField label="Supervisor">
                <Select
                  value={supervisorId ?? ''}
                  onChange={(e) => elegirPersona(Number(e.target.value))}
                  options={personas.data.map((p) => ({ value: p.id, label: `${p.nombre} (${p.sitiosAsignados} ${p.sitiosAsignados === 1 ? 'sitio' : 'sitios'})` }))}
                />
              </FormField>
              <div>
                <p className="text-xs text-slate-500">Hoy, {tituloDia(hoy).toLowerCase()}</p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <div className="h-full rounded-full bg-green-500" style={{ width: `${hoyTotal ? Math.round((hoyHechos / hoyTotal) * 100) : 0}%` }} />
                </div>
                <p className="mt-1 text-sm text-slate-700">
                  {delDiaDeHoy.data ? (
                    hoyTotal === 0 ? (
                      'Hoy no tiene sitios'
                    ) : (
                      <>
                        <span className="font-semibold">
                          {hoyHechos} de {hoyTotal}
                        </span>{' '}
                        {hoyTotal === 1 ? 'sitio' : 'sitios'}
                        {hoyPorRevisar > 0 && <span className="ml-2 text-xs font-semibold text-amber-700">· {hoyPorRevisar} por revisar</span>}
                      </>
                    )
                  ) : (
                    '…'
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<Copy className="size-4" />} onClick={() => setCopiando(true)} disabled={personas.data.length < 2}>
                <span className="hidden sm:inline">Copiar la ruta de otro supervisor</span>
                <span className="sm:hidden">Copiar ruta de otro</span>
              </Button>
              <Button variant="secondary" icon={<Shuffle className="size-4" />} onClick={() => setPasando(true)} disabled={personas.data.length < 2}>
                <span className="hidden sm:inline">Pasar un día a otro supervisor</span>
                <span className="sm:hidden">Pasar un día</span>
              </Button>
            </div>
          </Card>

          {plan.isPending ? (
            <div className="flex justify-center py-12 text-brand-600">
              <Spinner className="size-7" />
            </div>
          ) : plan.isError ? (
            <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />
          ) : (
            <>
              {/* En celular, los días son pestañas y se ve uno a la vez; en pantalla grande se ven los siete. */}
              <div className="mb-3 flex gap-1 overflow-x-auto md:hidden" role="tablist" aria-label="Día de la semana">
                {DIAS_CORTOS.map((d, i) => (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    aria-selected={diaElegido === i + 1}
                    onClick={() => elegirDia(i + 1)}
                    className={cn(
                      'shrink-0 rounded-lg border px-3 py-1.5 text-sm font-medium',
                      diaElegido === i + 1 ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700',
                      i + 1 === diaHoy && diaElegido !== i + 1 && 'ring-2 ring-brand-300',
                    )}
                  >
                    {d}
                    <span className={cn('ml-1 text-xs', diaElegido === i + 1 ? 'text-white/80' : 'text-slate-400')}>{plan.data.dias[i]!.length}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-4 xl:grid-cols-7">
                {plan.data.dias.map((sitios, i) => {
                  const n = i + 1;
                  const elegido = diaElegido === n;
                  return (
                    <Card
                      key={n}
                      className={cn('min-w-0 flex-col p-3', elegido ? 'flex' : 'hidden md:flex', elegido && 'md:ring-2 md:ring-brand-400', n === diaHoy && !elegido && 'md:ring-1 md:ring-brand-200')}
                    >
                      <button
                        type="button"
                        onClick={() => elegirDia(n)}
                        className="mb-2 flex w-full items-baseline justify-between gap-2 text-left"
                        aria-label={`${nombreDiaSemana(n)}: ver en el mapa`}
                      >
                        <span className="text-sm font-semibold text-slate-900">
                          {nombreDiaSemana(n)}
                          {n === diaHoy && <span className="ml-1.5 rounded-full bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-800">Hoy</span>}
                        </span>
                        <span className="text-xs font-normal whitespace-nowrap text-slate-500">
                          {sitios.length} {sitios.length === 1 ? 'sitio' : 'sitios'}
                        </span>
                      </button>
                      <ul className="flex-1 space-y-1.5">
                        {sitios.length === 0 && <li className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400">Sin sitios</li>}
                        {sitios.map((s, k) => (
                          <li key={s.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                            <p className="text-sm leading-tight font-medium break-words text-slate-900">{s.nombre}</p>
                            <p className="truncate text-xs text-slate-500">{s.cliente}</p>
                            {s.nota && <p className="mt-0.5 text-xs font-medium break-words text-amber-700">{s.nota}</p>}
                            <div className="mt-1 flex items-center justify-end">
                              <Accion etiqueta={`Subir ${s.nombre}`} icono={<ArrowUp className="size-4" />} disabled={k === 0 || mover.isPending} onClick={() => mover.mutate({ id: s.id, direccion: 'arriba' })} />
                              <Accion
                                etiqueta={`Bajar ${s.nombre}`}
                                icono={<ArrowDown className="size-4" />}
                                disabled={k === sitios.length - 1 || mover.isPending}
                                onClick={() => mover.mutate({ id: s.id, direccion: 'abajo' })}
                              />
                              <Accion etiqueta={`Cambiar la nota de ${s.nombre}`} icono={<Pencil className="size-4" />} onClick={() => setEditando(s)} />
                              <Accion
                                etiqueta={`Quitar ${s.nombre} del ${nombreDiaSemana(n)}`}
                                icono={<X className="size-4" />}
                                disabled={quitar.isPending}
                                onClick={() => quitar.mutate(s.id)}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                      <Button variant="secondary" size="sm" className="mt-2 w-full" icon={<MapPinPlus className="size-4" />} onClick={() => setAgregandoEn(n)}>
                        Agregar sitio
                      </Button>
                    </Card>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-500">El orden de cada día es solo una guía: quien recorre marca en el orden que le convenga.</p>

              <Card className="mt-4 overflow-hidden p-0">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
                  <h2 className="mr-auto text-base font-semibold text-slate-900">Mapa</h2>
                  <Button size="sm" variant={mapaSemana ? 'secondary' : 'primary'} onClick={() => setMapaSemana(false)}>
                    Día: {DIAS_CORTOS[diaElegido - 1]}
                  </Button>
                  <Button size="sm" variant={mapaSemana ? 'primary' : 'secondary'} onClick={() => setMapaSemana(true)}>
                    Toda la semana
                  </Button>
                </div>
                {totalSemana === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">Todavía no tiene sitios. Usa «Agregar sitio» en cualquier día.</p>
                ) : (
                  <ErrorDelMapa className="h-[320px] lg:h-[420px]">
                    <MapaRuta puntos={puntos} marcas={marcas} className="h-[320px] w-full lg:h-[420px]" />
                  </ErrorDelMapa>
                )}
                <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
                  {mapaSemana ? 'Todos los sitios de la semana; al pasar el cursor ves en qué días va.' : `Sitios del ${nombreDiaSemana(diaElegido).toLowerCase()}.`}{' '}
                  <span className="font-medium text-green-700">Verde</span>: ya visitado con evidencia. <span className="font-medium text-amber-700">Ámbar</span>: llegada sin verificar (el círculo es dónde marcó). <span className="font-medium text-blue-700">Azul</span>: pendiente.
                </p>
              </Card>

              {delDiaDeHoy.data && (delDiaDeHoy.data.sitios.some((s) => s.llegada) || delDiaDeHoy.data.extras.length > 0) && (
                <Card className="mt-4 p-4">
                  <h2 className="mb-2 text-base font-semibold text-slate-900">Lo que lleva hoy</h2>
                  <ul className="grid grid-cols-1 divide-y divide-slate-100">
                    {delDiaDeHoy.data.sitios
                      .filter((s) => s.llegada)
                      .map((s) => {
                        const ll = s.llegada!;
                        const item = ll.revision === 'pendiente' ? paraRevisar(ll.id) : null;
                        return (
                          <li key={s.sitioId} className="flex items-center gap-3 py-2">
                            {ll.revision === 'rechazada' ? (
                              <CircleX className="size-5 shrink-0 text-red-600" aria-label="Rechazada" />
                            ) : ll.revision === 'pendiente' ? (
                              <TriangleAlert className="size-5 shrink-0 text-amber-600" aria-label="Por revisar" />
                            ) : (
                              <CircleCheck className="size-5 shrink-0 text-green-600" aria-label="Visitado" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-slate-900">{s.nombre}</p>
                              <p className="truncate text-xs text-slate-500">
                                {s.cliente} · llegó {formatFechaHora(ll.llegadaEn)}
                              </p>
                              <EstadoDeLlegada ll={ll} />
                            </div>
                            {item && (
                              <Button size="sm" variant="secondary" onClick={() => setRevisando(item)}>
                                Revisar
                              </Button>
                            )}
                            {s.foto && (
                              <button type="button" className="shrink-0 overflow-hidden rounded-md border border-slate-200" aria-label={`Ver la foto de ${s.nombre}`} onClick={() => setVerFoto(s.foto)}>
                                <img src={s.foto} alt="" className="size-12 object-cover" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    {delDiaDeHoy.data.extras.map((x) => {
                      const item = x.llegada.revision === 'pendiente' ? paraRevisar(x.llegada.id) : null;
                      return (
                        <li key={`e${x.id}`} className="flex items-center gap-3 py-2">
                          <MapPinPlus className="size-5 shrink-0 text-amber-600" aria-label="Visita extra" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {x.sitio} <span className="text-xs font-normal text-amber-700">visita extra</span>
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {x.motivo === 'otro' ? (x.motivoTexto ?? 'Otro') : MOTIVO_VISITA_EXTRA_LABEL[x.motivo]}
                              {x.nota ? ` · ${x.nota}` : ''} · {formatFechaHora(x.registradaEn)}
                            </p>
                            <EstadoDeLlegada ll={x.llegada} />
                          </div>
                          {item && (
                            <Button size="sm" variant="secondary" onClick={() => setRevisando(item)}>
                              Revisar
                            </Button>
                          )}
                          {x.foto && (
                            <button type="button" className="shrink-0 overflow-hidden rounded-md border border-slate-200" aria-label={`Ver la foto de la visita a ${x.sitio}`} onClick={() => setVerFoto(x.foto)}>
                              <img src={x.foto} alt="" className="size-12 object-cover" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              )}
            </>
          )}
        </>
      )}

      {revisando && <RevisarLlegadaModal item={revisando} onClose={() => setRevisando(null)} />}

      <VisorFotos fotos={verFoto ? [{ url: verFoto }] : []} indice={verFoto ? 0 : null} onClose={() => setVerFoto(null)} />

      {agregandoEn !== null && supervisorId !== null && plan.data && (
        <AgregarSitioModal
          supervisorId={supervisorId}
          nombre={persona?.nombre ?? ''}
          diaSemana={agregandoEn}
          yaEstan={new Set(plan.data.dias[agregandoEn - 1]!.map((s) => s.sitioId))}
          onClose={() => setAgregandoEn(null)}
          onListo={(nuevo) => {
            alCambiar(nuevo);
            setAgregandoEn(null);
          }}
        />
      )}

      {editando && (
        <NotaModal
          sitio={editando}
          onClose={() => setEditando(null)}
          onListo={(nuevo) => {
            alCambiar(nuevo);
            setEditando(null);
          }}
        />
      )}

      {copiando && supervisorId !== null && (
        <CopiarModal
          haciaId={supervisorId}
          haciaNombre={persona?.nombre ?? ''}
          candidatos={personas.data.filter((p) => p.id !== supervisorId && p.sitiosAsignados > 0)}
          onClose={() => setCopiando(false)}
          onListo={(nuevo) => {
            alCambiar(nuevo);
            setCopiando(false);
          }}
        />
      )}

      {pasando && supervisorId !== null && (
        <PasarDiaModal
          deId={supervisorId}
          deNombre={persona?.nombre ?? ''}
          candidatos={personas.data.filter((p) => p.id !== supervisorId)}
          onClose={() => setPasando(false)}
          onListo={() => {
            void qc.invalidateQueries({ queryKey: rutasService.keys.todos });
            setPasando(false);
          }}
        />
      )}
    </>
  );
}

function AgregarSitioModal({
  supervisorId,
  nombre,
  diaSemana,
  yaEstan,
  onClose,
  onListo,
}: {
  supervisorId: number;
  nombre: string;
  diaSemana: number;
  yaEstan: Set<number>;
  onClose: () => void;
  onListo: (plan: PlanSemana) => void;
}) {
  const sitios = useQuery({ queryKey: rutasService.keys.sitios, queryFn: rutasService.sitios });
  const [sitioId, setSitioId] = useState('');
  const [nota, setNota] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});

  const guardar = useMutation({
    mutationFn: () => rutasService.agregar({ supervisorId, diaSemana, sitioId: Number(sitioId), nota: nota.trim() || null }),
    onSuccess: (plan) => {
      toast.success('Sitio agregado a la ruta.');
      onListo(plan);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) setErrores({ sitioId: e.message });
      else toast.error(mensajeDeError(e));
    },
  });

  const opciones = (sitios.data ?? []).filter((s) => !yaEstan.has(s.id)).map((s) => ({ value: s.id, label: `${s.cliente} · ${s.nombre}` }));

  return (
    <FormModal
      title={`Agregar sitio al ${nombreDiaSemana(diaSemana).toLowerCase()}`}
      description={`Ruta de ${nombre}. Se repite todas las semanas.`}
      onClose={onClose}
      onSubmit={() => {
        if (!sitioId) setErrores({ sitioId: 'Elige un sitio' });
        else if (nota.length > 60) setErrores({ nota: 'Máximo 60 caracteres' });
        else {
          setErrores({});
          guardar.mutate();
        }
      }}
      submitLabel="Agregar"
      loading={guardar.isPending}
    >
      <FormField label="Sitio" required error={errores.sitioId}>
        <Select value={sitioId} onChange={(e) => setSitioId(e.target.value)} options={opciones} placeholder={sitios.isPending ? 'Cargando…' : 'Elige un sitio'} />
      </FormField>
      <FormField label="Nota (opcional)" error={errores.nota} hint="Solo es un recordatorio, por ejemplo «cada 15 días» o «1 vez al mes».">
        <Input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={60} />
      </FormField>
    </FormModal>
  );
}

function NotaModal({ sitio, onClose, onListo }: { sitio: SitioPlan; onClose: () => void; onListo: (plan: PlanSemana) => void }) {
  const [nota, setNota] = useState(sitio.nota ?? '');
  const guardar = useMutation({
    mutationFn: () => rutasService.nota(sitio.id, nota.trim() || null),
    onSuccess: onListo,
    onError: (e) => toast.error(mensajeDeError(e)),
  });
  return (
    <FormModal title="Nota del sitio" description={`${sitio.nombre} · ${sitio.cliente}`} onClose={onClose} onSubmit={() => guardar.mutate()} submitLabel="Guardar" loading={guardar.isPending}>
      <FormField label="Nota (opcional)" hint="Solo es un recordatorio, por ejemplo «cada 15 días» o «1 vez al mes». Déjala vacía para quitarla.">
        <Input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={60} />
      </FormField>
    </FormModal>
  );
}

function CopiarModal({
  haciaId,
  haciaNombre,
  candidatos,
  onClose,
  onListo,
}: {
  haciaId: number;
  haciaNombre: string;
  candidatos: PersonaRuta[];
  onClose: () => void;
  onListo: (plan: PlanSemana) => void;
}) {
  const [desdeId, setDesdeId] = useState('');
  const [error, setError] = useState<string>();
  const copiar = useMutation({
    mutationFn: () => rutasService.copiar({ desdeSupervisorId: Number(desdeId), haciaSupervisorId: haciaId }),
    onSuccess: (r) => {
      toast.success(r.agregados === 0 ? 'Ya tenía todos esos sitios: no se agregó nada.' : `Se agregaron ${r.agregados} ${r.agregados === 1 ? 'sitio' : 'sitios'} a su ruta.`);
      onListo(r.plan);
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });
  return (
    <FormModal
      title="Copiar la ruta de otro supervisor"
      description={`Se agrega a la ruta de ${haciaNombre}.`}
      onClose={onClose}
      onSubmit={() => (desdeId ? copiar.mutate() : setError('Elige de quién copiar'))}
      submitLabel="Copiar"
      loading={copiar.isPending}
    >
      <FormField label="Copiar la ruta de" required error={error}>
        <Select
          value={desdeId}
          onChange={(e) => {
            setDesdeId(e.target.value);
            setError(undefined);
          }}
          options={candidatos.map((p) => ({ value: p.id, label: `${p.nombre} (${p.sitiosAsignados} sitios por semana)` }))}
          placeholder="Elige a un supervisor"
        />
      </FormField>
      <p className="text-xs text-slate-500">Solo agrega los sitios que le falten a {haciaNombre}: no borra nada de lo que ya tiene.</p>
    </FormModal>
  );
}

function PasarDiaModal({
  deId,
  deNombre,
  candidatos,
  onClose,
  onListo,
}: {
  deId: number;
  deNombre: string;
  candidatos: PersonaRuta[];
  onClose: () => void;
  onListo: () => void;
}) {
  const [fecha, setFecha] = useState(hoyLocal());
  const [aId, setAId] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const pasar = useMutation({
    mutationFn: () => rutasService.pasarDia({ fecha, deSupervisorId: deId, aSupervisorId: Number(aId) }),
    onSuccess: () => {
      toast.success('Listo: ese día lo cubre el otro supervisor. La semana siguiente sigue igual.');
      onListo();
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });
  return (
    <FormModal
      title="Pasar un día a otro supervisor"
      description={`Todos los sitios que ${deNombre} tiene ese día pasan a quien elijas, solo esa fecha.`}
      onClose={onClose}
      onSubmit={() => {
        const nuevo: Record<string, string> = {};
        if (!fecha) nuevo.fecha = 'Elige la fecha';
        if (!aId) nuevo.aId = 'Elige quién lo cubre';
        setErrores(nuevo);
        if (Object.keys(nuevo).length === 0) pasar.mutate();
      }}
      submitLabel="Pasar el día"
      loading={pasar.isPending}
    >
      <FormField label="Fecha" required error={errores.fecha} hint={fecha ? tituloDia(fecha) : undefined}>
        <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </FormField>
      <FormField label="¿Quién cubre?" required error={errores.aId}>
        <Select value={aId} onChange={(e) => setAId(e.target.value)} options={candidatos.map((p) => ({ value: p.id, label: p.nombre }))} placeholder="Elige a un supervisor" />
      </FormField>
    </FormModal>
  );
}
