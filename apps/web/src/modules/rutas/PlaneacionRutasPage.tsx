import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, MapPinPlus, Route, Shuffle, Trash2 } from 'lucide-react';
import {
  DIAS_SEMANA_RUTA,
  FRECUENCIAS_RUTA,
  TEXTO_FRECUENCIA,
  diaSemanaDe,
  reglaRutaSchema,
  type DiaDeRuta,
  type FrecuenciaRuta,
  type ReglaRutaDetalle,
  type SitioDelDiaDetalle,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Button, Card, EmptyState, FormField, FormModal, Input, Modal, Select, Spinner, cn, toast } from '../../components/ui';
import { ApiError, mensajeDeError } from '../../core/api';
import { formatFecha, hoyLocal } from '../../core/format/fechas';
import { ErrorDelMapa } from '../zonas/ErrorDelMapa';
import { MapaRuta } from './MapaRuta';
import { rutasService } from './rutas.service';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_CORTOS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const mesDe = (fecha: string) => fecha.slice(0, 7);
const primerDia = (mes: string) => `${mes}-01`;
const ultimoDia = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  return `${mes}-${String(new Date(a!, m!, 0).getDate()).padStart(2, '0')}`;
};
const mesSiguiente = (mes: string, d: number) => {
  const [a, m] = mes.split('-').map(Number);
  const f = new Date(a!, m! - 1 + d, 1);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`;
};
/** «martes 1 de diciembre». */
const tituloDia = (fecha: string) => {
  const [, m, d] = fecha.split('-').map(Number);
  const texto = `${DIAS_SEMANA_RUTA[diaSemanaDe(fecha)]} ${d} de ${MESES[m! - 1]}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

/** Planeación de rutas (A-131): qué sitios le tocan a cada supervisor cada día. Solo quien tiene `rutas.gestionar`. */
export function PlaneacionRutasPage() {
  const qc = useQueryClient();
  const hoy = hoyLocal();
  const [supervisorId, setSupervisorId] = useState<number | null>(null);
  const [fecha, setFecha] = useState(hoy);
  const [mes, setMes] = useState(mesDe(hoy));
  const [agregando, setAgregando] = useState<{ sitioId: number | null } | null>(null);
  const [quitando, setQuitando] = useState<SitioDelDiaDetalle | null>(null);
  const [pasando, setPasando] = useState(false);
  const [terminando, setTerminando] = useState<ReglaRutaDetalle | null>(null);

  const personas = useQuery({ queryKey: rutasService.keys.personas, queryFn: rutasService.personas });
  const sitios = useQuery({ queryKey: rutasService.keys.sitios, queryFn: rutasService.sitios });

  // Si no se ha elegido a nadie, se parte del primero de la lista.
  useEffect(() => {
    if (supervisorId === null && personas.data && personas.data.length > 0) setSupervisorId(personas.data[0]!.id);
  }, [personas.data, supervisorId]);

  const sid = supervisorId ?? 0;
  const desde = primerDia(mes);
  const hasta = ultimoDia(mes);
  const calendario = useQuery({
    queryKey: rutasService.keys.calendario(sid, desde, hasta),
    queryFn: () => rutasService.calendario(sid, desde, hasta),
    enabled: supervisorId !== null,
  });
  const dia = useQuery({ queryKey: rutasService.keys.dia(sid, fecha), queryFn: () => rutasService.dia(sid, fecha), enabled: supervisorId !== null });
  const reglas = useQuery({ queryKey: rutasService.keys.reglas(sid), queryFn: () => rutasService.reglas(sid), enabled: supervisorId !== null });

  const refrescar = () => void qc.invalidateQueries({ queryKey: rutasService.keys.todos });
  const conteo = useMemo(() => new Map((calendario.data ?? []).map((c) => [c.fecha, c.total])), [calendario.data]);
  const persona = personas.data?.find((p) => p.id === supervisorId);

  const cambiarMes = (d: number) => setMes((m) => mesSiguiente(m, d));
  const elegirDia = (f: string) => {
    setFecha(f);
    setMes(mesDe(f));
  };

  const quitarSoloEseDia = useMutation({
    mutationFn: (s: SitioDelDiaDetalle) => rutasService.ajustar({ fecha, supervisorId: sid, sitioId: s.sitioId, tipo: 'quitar' }),
    onSuccess: () => {
      refrescar();
      setQuitando(null);
      toast.success('Se quitó de este día. La regla sigue igual.');
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });
  const quitarDesdeAqui = useMutation({
    mutationFn: (reglaId: number) => rutasService.terminarRegla(reglaId, fecha),
    onSuccess: () => {
      refrescar();
      setQuitando(null);
      setTerminando(null);
      toast.success('Listo: desde esa fecha ya no le toca ese sitio.');
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  if (personas.isPending) {
    return (
      <div className="flex justify-center py-16 text-brand-600">
        <Spinner className="size-8" />
      </div>
    );
  }
  if (personas.isError) return <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />;

  const primeroSemana = (diaSemanaDe(primerDia(mes)) + 6) % 7; // celdas vacías antes del día 1 (semana desde lunes)
  const diasDelMes = Number(hasta.slice(8, 10));

  return (
    <>
      <PageHeader
        title="Planeación de rutas"
        subtitle="A qué sitios va cada supervisor y cada cuánto: cada semana, cada 15 días o una vez al mes. Se visitan sin orden fijo."
      />

      <Card className="mb-4 p-4">
        <FormField label="Supervisor">
          <Select
            value={supervisorId ?? ''}
            onChange={(e) => setSupervisorId(Number(e.target.value))}
            options={personas.data.map((p) => ({ value: p.id, label: `${p.nombre} (${p.sitiosAsignados} ${p.sitiosAsignados === 1 ? 'sitio' : 'sitios'})` }))}
          />
        </FormField>
      </Card>

      {supervisorId === null ? (
        <EmptyState title="No hay supervisores" description="Da de alta supervisores en Usuarios para planear sus rutas." />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <Button variant="ghost" size="sm" icon={<ChevronLeft className="size-4" />} aria-label="Mes anterior" onClick={() => cambiarMes(-1)} />
                <div className="text-center">
                  <p className="font-semibold text-slate-900 capitalize">
                    {MESES[Number(mes.slice(5, 7)) - 1]} {mes.slice(0, 4)}
                  </p>
                  {mes !== mesDe(hoy) && (
                    <button type="button" className="text-xs font-medium text-brand-700 hover:underline" onClick={() => elegirDia(hoy)}>
                      Ir a hoy
                    </button>
                  )}
                </div>
                <Button variant="ghost" size="sm" icon={<ChevronRight className="size-4" />} aria-label="Mes siguiente" onClick={() => cambiarMes(1)} />
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-500">
                {DIAS_CORTOS.map((d, i) => (
                  <span key={i} aria-hidden>
                    {d}
                  </span>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1">
                {Array.from({ length: primeroSemana }, (_, i) => (
                  <span key={`v${i}`} />
                ))}
                {Array.from({ length: diasDelMes }, (_, i) => {
                  const f = `${mes}-${String(i + 1).padStart(2, '0')}`;
                  const total = conteo.get(f) ?? 0;
                  const elegido = f === fecha;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => elegirDia(f)}
                      aria-label={`${tituloDia(f)}: ${total} ${total === 1 ? 'sitio' : 'sitios'}`}
                      aria-pressed={elegido}
                      className={cn(
                        'flex h-11 flex-col items-center justify-center rounded-lg border text-sm transition-colors',
                        elegido ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50',
                        f === hoy && !elegido && 'ring-2 ring-brand-300',
                      )}
                    >
                      <span className="leading-none font-medium">{i + 1}</span>
                      <span className={cn('mt-0.5 text-[10px] leading-none', elegido ? 'text-white/90' : total > 0 ? 'font-semibold text-brand-700' : 'text-slate-300')}>
                        {total > 0 ? total : '·'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>

            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{tituloDia(fecha)}</h2>
                  <p className="text-sm text-slate-600">
                    {persona?.nombre ?? ''} · {dia.data ? `${dia.data.sitios.length} ${dia.data.sitios.length === 1 ? 'sitio' : 'sitios'}` : '…'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button icon={<MapPinPlus className="size-4" />} onClick={() => setAgregando({ sitioId: null })}>
                    Agregar sitio
                  </Button>
                  {dia.data && dia.data.sitios.length > 0 && (
                    <Button variant="secondary" icon={<Shuffle className="size-4" />} onClick={() => setPasando(true)}>
                      <span className="hidden sm:inline">Pasar este día a otro supervisor</span>
                      <span className="sm:hidden">Pasar a otro</span>
                    </Button>
                  )}
                </div>
              </div>
              {dia.isPending ? (
                <div className="flex justify-center py-6 text-brand-600">
                  <Spinner className="size-6" />
                </div>
              ) : dia.isError ? (
                <p className="text-sm text-red-600">No se pudo cargar el día.</p>
              ) : dia.data.sitios.length === 0 ? (
                <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Ese día no tiene sitios. Usa «Agregar sitio» para ponerle uno.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {dia.data.sitios.map((s) => (
                    <li key={s.sitioId} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">{s.nombre}</p>
                        <p className="truncate text-xs text-slate-500">
                          {s.origen === 'ajuste' ? s.cliente : `${s.cliente} · ${s.texto}`}
                        </p>
                      </div>
                      {s.origen === 'ajuste' && <Badge tone="warning">Solo este día</Badge>}
                      <Button variant="ghost" size="sm" icon={<Trash2 className="size-4" />} aria-label={`Quitar ${s.nombre}`} onClick={() => setQuitando(s)} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="min-w-0 space-y-4">
            <Card className="overflow-hidden p-0">
              <ErrorDelMapa className="h-[340px] lg:h-[460px]">
                <MapaRuta delDia={dia.data?.sitios ?? []} otros={sitios.data ?? []} onAgregar={(id) => setAgregando({ sitioId: id })} className="h-[340px] w-full lg:h-[460px]" />
              </ErrorDelMapa>
              <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
                Azul: los sitios de este día. Gris: los demás; tócalos para agregarlos a este día.
              </p>
            </Card>

            <Card className="p-4">
              <h2 className="mb-2 flex items-center gap-2 text-base font-semibold text-slate-900">
                <Route className="size-4 text-slate-500" aria-hidden /> Reglas de su ruta
              </h2>
              {reglas.isPending ? (
                <Spinner className="size-5 text-brand-600" />
              ) : reglas.data && reglas.data.length > 0 ? (
                <ul className="divide-y divide-slate-100">
                  {reglas.data.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">{r.sitio}</p>
                        <p className="truncate text-xs text-slate-500">
                          {r.cliente} · {r.texto}
                        </p>
                      </div>
                      <Button variant="ghost" size="sm" icon={<Trash2 className="size-4" />} aria-label={`Terminar la regla de ${r.sitio}`} onClick={() => setTerminando(r)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-600">Todavía no tiene sitios asignados.</p>
              )}
            </Card>
          </div>
        </div>
      )}

      {agregando && supervisorId !== null && (
        <AgregarSitioModal
          supervisorId={supervisorId}
          nombre={persona?.nombre ?? ''}
          fecha={fecha}
          sitioInicial={agregando.sitioId}
          yaEstan={new Set((dia.data?.sitios ?? []).map((s) => s.sitioId))}
          onClose={() => setAgregando(null)}
          onListo={() => {
            refrescar();
            setAgregando(null);
          }}
        />
      )}

      {pasando && supervisorId !== null && dia.data && (
        <PasarDiaModal
          dia={dia.data}
          deNombre={persona?.nombre ?? ''}
          candidatos={personas.data.filter((p) => p.id !== supervisorId)}
          onClose={() => setPasando(false)}
          onListo={() => {
            refrescar();
            setPasando(false);
          }}
        />
      )}

      {quitando && (
        <Modal
          open
          onClose={() => setQuitando(null)}
          title={`Quitar ${quitando.nombre}`}
          description={`Del ${tituloDia(fecha)}. ¿Solo ese día o también los siguientes?`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setQuitando(null)}>
                Cancelar
              </Button>
              {quitando.reglaId !== null && (
                <Button variant="secondary" loading={quitarDesdeAqui.isPending} onClick={() => quitarDesdeAqui.mutate(quitando.reglaId!)}>
                  Desde este día en adelante
                </Button>
              )}
              <Button loading={quitarSoloEseDia.isPending} onClick={() => quitarSoloEseDia.mutate(quitando)}>
                Solo este día
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-600">
            {quitando.reglaId !== null
              ? `«${quitando.texto}»: con «Solo este día» la regla sigue igual y vuelve a tocar en su siguiente fecha. Con «Desde este día en adelante» la regla termina y lo anterior se conserva.`
              : 'Este sitio se había puesto solo para este día: se quita y listo.'}
          </p>
        </Modal>
      )}

      {terminando && (
        <Modal
          open
          onClose={() => setTerminando(null)}
          title={`Terminar la regla de ${terminando.sitio}`}
          description={`${terminando.texto}. Dejará de tocar desde el ${formatFecha(fecha)} (la fecha que tienes elegida); lo anterior se conserva.`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setTerminando(null)}>
                Cancelar
              </Button>
              <Button variant="danger" loading={quitarDesdeAqui.isPending} onClick={() => quitarDesdeAqui.mutate(terminando.id)}>
                Terminar regla
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-600">Si quieres otra fecha de término, elígela primero en el calendario.</p>
        </Modal>
      )}
    </>
  );
}

const OPCIONES_FRECUENCIA = FRECUENCIAS_RUTA.map((f) => ({ value: f, label: TEXTO_FRECUENCIA[f] }));
const OPCIONES_DIA_SEMANA = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: DIAS_SEMANA_RUTA[n]!.replace(/^./, (c) => c.toUpperCase()) }));
const OPCIONES_DIA_MES = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: `Día ${i + 1}` }));

function AgregarSitioModal({
  supervisorId,
  nombre,
  fecha,
  sitioInicial,
  yaEstan,
  onClose,
  onListo,
}: {
  supervisorId: number;
  nombre: string;
  fecha: string;
  sitioInicial: number | null;
  yaEstan: Set<number>;
  onClose: () => void;
  onListo: () => void;
}) {
  const sitios = useQuery({ queryKey: rutasService.keys.sitios, queryFn: rutasService.sitios });
  const [sitioId, setSitioId] = useState<string>(sitioInicial ? String(sitioInicial) : '');
  const [alcance, setAlcance] = useState<'dia' | 'regla'>('dia');
  const [frecuencia, setFrecuencia] = useState<FrecuenciaRuta>('semanal');
  const [diaSemana, setDiaSemana] = useState(String(diaSemanaDe(fecha)));
  const [diaMes, setDiaMes] = useState(String(Number(fecha.slice(8, 10))));
  const [errores, setErrores] = useState<Record<string, string>>({});

  const guardar = useMutation({
    mutationFn: async () => {
      const id = Number(sitioId);
      if (alcance === 'dia') return rutasService.ajustar({ fecha, supervisorId, sitioId: id, tipo: 'agregar' });
      const datos = {
        supervisorId,
        sitioId: id,
        frecuencia,
        ...(frecuencia === 'semanal' ? { diaSemana: Number(diaSemana) } : {}),
        ...(frecuencia === 'mensual' ? { diaMes: Number(diaMes) } : {}),
        // Desde el día elegido: en la quincenal es la primera visita; en las demás, que no cuente hacia atrás.
        desde: fecha,
      };
      return rutasService.crearRegla(datos);
    },
    onSuccess: () => {
      toast.success(alcance === 'dia' ? 'Sitio agregado a este día.' : 'Sitio agregado a su ruta.');
      onListo();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) setErrores({ sitioId: e.message });
      else toast.error(mensajeDeError(e));
    },
  });

  const enviar = () => {
    const nuevo: Record<string, string> = {};
    if (!sitioId) nuevo.sitioId = 'Elige un sitio';
    else if (yaEstan.has(Number(sitioId)) && alcance === 'dia') nuevo.sitioId = 'Ese sitio ya está en este día';
    if (alcance === 'regla' && sitioId) {
      const r = reglaRutaSchema.safeParse({
        supervisorId,
        sitioId: Number(sitioId),
        frecuencia,
        ...(frecuencia === 'semanal' ? { diaSemana: Number(diaSemana) } : {}),
        ...(frecuencia === 'mensual' ? { diaMes: Number(diaMes) } : {}),
        desde: fecha,
      });
      if (!r.success) nuevo.frecuencia = r.error.issues[0]?.message ?? 'Revisa la frecuencia';
    }
    setErrores(nuevo);
    if (Object.keys(nuevo).length === 0) guardar.mutate();
  };

  const opciones = (sitios.data ?? []).map((s) => ({ value: s.id, label: `${s.cliente} · ${s.nombre}${yaEstan.has(s.id) ? ' (ya está hoy)' : ''}` }));

  return (
    <FormModal
      title="Agregar sitio a la ruta"
      description={`${nombre} · ${tituloDia(fecha)}`}
      onClose={onClose}
      onSubmit={enviar}
      submitLabel="Agregar"
      loading={guardar.isPending}
    >
      <FormField label="Sitio" required error={errores.sitioId}>
        <Select value={sitioId} onChange={(e) => setSitioId(e.target.value)} options={opciones} placeholder={sitios.isPending ? 'Cargando…' : 'Elige un sitio'} />
      </FormField>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium text-slate-700">¿Cuándo?</legend>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
          <input type="radio" name="alcance" className="mt-1" checked={alcance === 'dia'} onChange={() => setAlcance('dia')} />
          <span className="text-sm">
            <span className="font-medium text-slate-900">Solo esta fecha</span>
            <span className="block text-slate-600">Una visita extra o un cambio de un día.</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
          <input type="radio" name="alcance" className="mt-1" checked={alcance === 'regla'} onChange={() => setAlcance('regla')} />
          <span className="text-sm">
            <span className="font-medium text-slate-900">Siempre, con una frecuencia</span>
            <span className="block text-slate-600">Se repite solo desde esta fecha en adelante.</span>
          </span>
        </label>
      </fieldset>

      {alcance === 'regla' && (
        <div className="grid grid-cols-1 gap-4">
          <FormField label="Cada cuándo" required error={errores.frecuencia}>
            <Select value={frecuencia} onChange={(e) => setFrecuencia(e.target.value as FrecuenciaRuta)} options={OPCIONES_FRECUENCIA} />
          </FormField>
          {frecuencia === 'semanal' && (
            <FormField label="Día de la semana" required>
              <Select value={diaSemana} onChange={(e) => setDiaSemana(e.target.value)} options={OPCIONES_DIA_SEMANA} />
            </FormField>
          )}
          {frecuencia === 'mensual' && (
            <FormField label="Día del mes" required hint="En un mes más corto toca el último día.">
              <Select value={diaMes} onChange={(e) => setDiaMes(e.target.value)} options={OPCIONES_DIA_MES} />
            </FormField>
          )}
          {frecuencia === 'quincenal' && (
            <FormField label="Primera visita" hint="Se repite cada 15 días contando desde esta fecha.">
              <Input value={formatFecha(fecha)} readOnly />
            </FormField>
          )}
        </div>
      )}
    </FormModal>
  );
}

function PasarDiaModal({
  dia,
  deNombre,
  candidatos,
  onClose,
  onListo,
}: {
  dia: DiaDeRuta;
  deNombre: string;
  candidatos: { id: number; nombre: string }[];
  onClose: () => void;
  onListo: () => void;
}) {
  const [aId, setAId] = useState('');
  const [error, setError] = useState<string>();
  const pasar = useMutation({
    mutationFn: () => rutasService.pasarDia({ fecha: dia.fecha, deSupervisorId: dia.supervisorId, aSupervisorId: Number(aId) }),
    onSuccess: () => {
      toast.success('Listo: ese día lo cubre el otro supervisor. La semana siguiente sigue igual.');
      onListo();
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });
  return (
    <FormModal
      title="Pasar este día a otro supervisor"
      description={`${tituloDia(dia.fecha)} · ${dia.sitios.length} ${dia.sitios.length === 1 ? 'sitio' : 'sitios'} de ${deNombre}`}
      onClose={onClose}
      onSubmit={() => (aId ? pasar.mutate() : setError('Elige quién lo cubre'))}
      submitLabel="Pasar el día"
      loading={pasar.isPending}
    >
      <FormField label="¿Quién cubre?" required error={error}>
        <Select
          value={aId}
          onChange={(e) => {
            setAId(e.target.value);
            setError(undefined);
          }}
          options={candidatos.map((p) => ({ value: p.id, label: p.nombre }))}
          placeholder="Elige a un supervisor"
        />
      </FormField>
      <ul className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
        {dia.sitios.map((s) => (
          <li key={s.sitioId}>
            {s.nombre} <span className="text-slate-500">· {s.cliente}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">Solo cambia ese día: las reglas de cada quien no se tocan.</p>
    </FormModal>
  );
}

