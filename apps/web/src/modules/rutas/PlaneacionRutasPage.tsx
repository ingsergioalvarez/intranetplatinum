import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Copy, MapPinPlus, Pencil, Shuffle, X } from 'lucide-react';
import type { PersonaRuta, PlanSemana, SitioPlan } from '@platinum/shared';
import { Button, Card, EmptyState, FormField, FormModal, Input, Select, Spinner, toast } from '../../components/ui';
import { PageHeader } from '../../components/layout/AppShell';
import { ApiError, mensajeDeError } from '../../core/api';
import { hoyLocal } from '../../core/format/fechas';
import { nombreDiaSemana, tituloDia } from './fechasRuta';
import { rutasService } from './rutas.service';

/**
 * Planear rutas (A-131): la semana tipo de cada persona, de lunes a domingo. Cada día es una lista de sitios que se puede
 * armar, copiar de otra persona o cubrir pasando un día. Solo quien tiene `rutas.gestionar`.
 */
export function PlaneacionRutasPage() {
  const qc = useQueryClient();
  const [supervisorId, setSupervisorId] = useState<number | null>(null);
  const [agregandoEn, setAgregandoEn] = useState<number | null>(null);
  const [editando, setEditando] = useState<SitioPlan | null>(null);
  const [copiando, setCopiando] = useState(false);
  const [pasando, setPasando] = useState(false);

  const personas = useQuery({ queryKey: rutasService.keys.personas, queryFn: rutasService.personas });

  // Si no se ha elegido a nadie, se parte del primero de la lista.
  useEffect(() => {
    if (supervisorId === null && personas.data && personas.data.length > 0) setSupervisorId(personas.data[0]!.id);
  }, [personas.data, supervisorId]);

  const sid = supervisorId ?? 0;
  const plan = useQuery({ queryKey: rutasService.keys.plan(sid), queryFn: () => rutasService.plan(sid), enabled: supervisorId !== null });
  const persona = personas.data?.find((p) => p.id === supervisorId);

  const refrescar = () => void qc.invalidateQueries({ queryKey: rutasService.keys.todos });
  const alCambiar = (nuevo: PlanSemana) => {
    qc.setQueryData(rutasService.keys.plan(nuevo.supervisorId), nuevo);
    void qc.invalidateQueries({ queryKey: rutasService.keys.personas });
    void qc.invalidateQueries({ queryKey: ['rutas', 'panel'] });
    void qc.invalidateQueries({ queryKey: ['rutas', 'dia'] });
  };

  const quitar = useMutation({ mutationFn: (id: number) => rutasService.quitar(id), onSuccess: alCambiar, onError: (e) => toast.error(mensajeDeError(e)) });
  const mover = useMutation({
    mutationFn: (v: { id: number; direccion: 'arriba' | 'abajo' }) => rutasService.mover(v.id, v.direccion),
    onSuccess: alCambiar,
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

  return (
    <>
      <PageHeader
        title="Planear rutas"
        subtitle="Los sitios que visita cada persona cada día de la semana. La semana se repite sola."
        actions={
          <Link to="/rutas" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> Volver al panel
          </Link>
        }
      />

      {personas.data.length === 0 ? (
        <EmptyState
          title="Nadie recorre sitios todavía"
          description="Los supervisores aparecen aquí solos. A un administrador, dale el permiso «Recorrer una ruta de sitios» en Roles y permisos, Por persona."
        />
      ) : (
        <>
          <Card className="mb-4 space-y-3 p-4">
            <FormField label="Supervisor">
              <Select
                value={supervisorId ?? ''}
                onChange={(e) => setSupervisorId(Number(e.target.value))}
                options={personas.data.map((p) => ({ value: p.id, label: `${p.nombre} (${p.sitiosAsignados} ${p.sitiosAsignados === 1 ? 'sitio' : 'sitios'})` }))}
              />
            </FormField>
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
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
              {plan.data.dias.map((sitios, i) => (
                <Card key={i} className="flex min-w-0 flex-col p-3">
                  <h2 className="mb-2 flex items-baseline justify-between gap-2 text-sm font-semibold text-slate-900">
                    {nombreDiaSemana(i + 1)}
                    <span className="text-xs font-normal text-slate-500">
                      {sitios.length} {sitios.length === 1 ? 'sitio' : 'sitios'}
                    </span>
                  </h2>
                  <ul className="flex-1 space-y-1.5">
                    {sitios.map((s, k) => (
                      <li key={s.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                        <p className="text-sm leading-tight font-medium break-words text-slate-900">{s.nombre}</p>
                        <p className="truncate text-xs text-slate-500">{s.cliente}</p>
                        {s.nota && <p className="mt-0.5 text-xs font-medium text-amber-700">{s.nota}</p>}
                        <div className="mt-1 flex items-center justify-end gap-0.5">
                          <Button variant="ghost" size="sm" icon={<ArrowUp className="size-4" />} aria-label={`Subir ${s.nombre}`} disabled={k === 0 || mover.isPending} onClick={() => mover.mutate({ id: s.id, direccion: 'arriba' })} />
                          <Button variant="ghost" size="sm" icon={<ArrowDown className="size-4" />} aria-label={`Bajar ${s.nombre}`} disabled={k === sitios.length - 1 || mover.isPending} onClick={() => mover.mutate({ id: s.id, direccion: 'abajo' })} />
                          <Button variant="ghost" size="sm" icon={<Pencil className="size-4" />} aria-label={`Cambiar la nota de ${s.nombre}`} onClick={() => setEditando(s)} />
                          <Button variant="ghost" size="sm" icon={<X className="size-4" />} aria-label={`Quitar ${s.nombre} del ${nombreDiaSemana(i + 1)}`} disabled={quitar.isPending} onClick={() => quitar.mutate(s.id)} />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <Button variant="secondary" size="sm" className="mt-2 w-full" icon={<MapPinPlus className="size-4" />} onClick={() => setAgregandoEn(i + 1)}>
                    Agregar sitio
                  </Button>
                </Card>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">El orden de cada día es solo una guía: quien recorre marca en el orden que le convenga.</p>
        </>
      )}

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
            refrescar();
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
