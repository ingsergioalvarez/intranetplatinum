import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import {
  DIA_SEMANA_CORTO,
  DIA_SEMANA_LABEL,
  DIAS_SEMANA,
  ROL_DESCRIPCIONES,
  configChecadasSchema,
  diaSinTrabajoSchema,
  type Rol,
} from '@platinum/shared';
import { ApiError, mensajeDeError } from '../../core/api';
import { erroresDeCampos } from '../../core/forms/fieldErrors';
import { formatFecha, hoyLocal } from '../../core/format/fechas';
import { Button, Checkbox, FormField, FormModal, Input, Spinner, toast } from '../../components/ui';
import { checadasService } from './checadas.service';

type Errores = Record<string, string | undefined>;

/**
 * Ajustes de "Checadas de zonas" (A-119c): horario base (igual para todos), días sin trabajo y quién no checa. El horario se
 * guarda con el botón; los días y las casillas de "no checa" se aplican al momento.
 */
export function AjustesChecadasModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const ajustes = useQuery({ queryKey: checadasService.keys.ajustes, queryFn: checadasService.ajustes });
  const refrescar = () => qc.invalidateQueries({ queryKey: checadasService.keys.all });

  const [form, setForm] = useState<{ horaEntrada: string; horaSalida: string; dias: number[]; toleranciaMin: string; comidaMin: string } | null>(null);
  const [errores, setErrores] = useState<Errores>({});
  const [diaNuevo, setDiaNuevo] = useState({ fecha: hoyLocal(), nombre: '' });
  const [erroresDia, setErroresDia] = useState<Errores>({});

  const c = ajustes.data?.config;
  const valores = form ?? (c ? { horaEntrada: c.horaEntrada, horaSalida: c.horaSalida, dias: c.dias, toleranciaMin: String(c.toleranciaMin), comidaMin: String(c.comidaMin) } : null);
  const cambiado = form !== null;

  const guardar = useMutation({
    mutationFn: () => {
      const r = configChecadasSchema.safeParse(valores);
      if (!r.success) {
        setErrores(erroresDeCampos(r.error));
        throw new Error('validacion');
      }
      return checadasService.guardarConfig(r.data);
    },
    onSuccess: () => {
      void refrescar();
      toast.success('Horario guardado');
      onClose();
    },
    onError: (e) => {
      if (e instanceof Error && e.message === 'validacion') return;
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length) setErrores(e.fieldErrors);
      else toast.error(mensajeDeError(e));
    },
  });

  const agregar = useMutation({
    mutationFn: () => {
      const r = diaSinTrabajoSchema.safeParse(diaNuevo);
      if (!r.success) {
        setErroresDia(erroresDeCampos(r.error));
        throw new Error('validacion');
      }
      return checadasService.agregarDia(r.data);
    },
    onSuccess: () => {
      setDiaNuevo({ fecha: hoyLocal(), nombre: '' });
      setErroresDia({});
      void refrescar();
    },
    onError: (e) => {
      if (e instanceof Error && e.message === 'validacion') return;
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length) setErroresDia(e.fieldErrors);
      else toast.error(mensajeDeError(e));
    },
  });

  const quitar = useMutation({
    mutationFn: (id: number) => checadasService.quitarDia(id),
    onSuccess: () => void refrescar(),
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  const noChecas = useMutation({
    mutationFn: ({ id, valor }: { id: number; valor: boolean }) => checadasService.noChecaZona(id, valor),
    onSuccess: () => void refrescar(),
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  const cambiar = (parcial: Partial<NonNullable<typeof valores>>) => {
    if (!valores) return;
    setForm({ ...valores, ...parcial });
    setErrores({});
  };
  const alternarDia = (d: number) => {
    if (!valores) return;
    cambiar({ dias: valores.dias.includes(d) ? valores.dias.filter((x) => x !== d) : [...valores.dias, d] });
  };

  return (
    <FormModal
      title="Ajustes de checadas de zonas"
      description="El horario base es el mismo para todos."
      onClose={onClose}
      onSubmit={() => guardar.mutate()}
      submitLabel="Guardar horario"
      loading={guardar.isPending}
      dirty={cambiado}
      submitDisabled={!cambiado}
      size="md"
    >
      {!valores || !ajustes.data ? (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-6">
          <section className="space-y-3" aria-label="Horario base">
            <h3 className="text-sm font-semibold text-slate-900">Horario base</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Entrada" error={errores.horaEntrada}>
                <Input type="time" value={valores.horaEntrada} onChange={(e) => cambiar({ horaEntrada: e.target.value })} />
              </FormField>
              <FormField label="Salida" error={errores.horaSalida}>
                <Input type="time" value={valores.horaSalida} onChange={(e) => cambiar({ horaSalida: e.target.value })} />
              </FormField>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">Días de trabajo</p>
              <div className="flex flex-wrap gap-2">
                {DIAS_SEMANA.map((d) => {
                  const activo = valores.dias.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={activo}
                      aria-label={DIA_SEMANA_LABEL[d]}
                      onClick={() => alternarDia(d)}
                      className={`size-10 rounded-full text-sm font-semibold ring-1 ring-inset ${activo ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-600 ring-slate-300'}`}
                    >
                      {DIA_SEMANA_CORTO[d]}
                    </button>
                  );
                })}
              </div>
              {errores.dias && <p className="mt-1 text-sm text-red-600">{errores.dias}</p>}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Tolerancia de llegada (min)" error={errores.toleranciaMin} hint="Dentro de ella no es retardo.">
                <Input type="number" inputMode="numeric" min={0} max={120} value={valores.toleranciaMin} onChange={(e) => cambiar({ toleranciaMin: e.target.value })} />
              </FormField>
              <FormField label="Comida (min)" error={errores.comidaMin} hint="Más que esto se marca comida larga.">
                <Input type="number" inputMode="numeric" min={0} max={240} value={valores.comidaMin} onChange={(e) => cambiar({ comidaMin: e.target.value })} />
              </FormField>
            </div>
          </section>

          <section className="space-y-3" aria-label="Días sin trabajo">
            <h3 className="text-sm font-semibold text-slate-900">Días sin trabajo (festivos)</h3>
            <p className="text-sm text-slate-500">Ese día nadie sale con falta.</p>
            {ajustes.data.dias.length === 0 ? (
              <p className="text-sm text-slate-400">Todavía no hay días registrados.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                {ajustes.data.dias.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span>
                      <span className="font-medium text-slate-900">{formatFecha(d.fecha)}</span> · {d.nombre}
                    </span>
                    <Button variant="ghost" size="sm" aria-label={`Quitar ${d.nombre}`} onClick={() => quitar.mutate(d.id)} disabled={quitar.isPending}>
                      <Trash2 className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr_auto] sm:items-end">
              <FormField label="Fecha" error={erroresDia.fecha}>
                <Input type="date" value={diaNuevo.fecha} onChange={(e) => setDiaNuevo({ ...diaNuevo, fecha: e.target.value })} />
              </FormField>
              <FormField label="Nombre" error={erroresDia.nombre}>
                <Input value={diaNuevo.nombre} maxLength={100} placeholder="Navidad" onChange={(e) => setDiaNuevo({ ...diaNuevo, nombre: e.target.value })} />
              </FormField>
              <Button variant="secondary" onClick={() => agregar.mutate()} loading={agregar.isPending}>
                Agregar día
              </Button>
            </div>
          </section>

          <section aria-label="Quién no checa">
            <h3 className="text-sm font-semibold text-slate-900">Quién no checa</h3>
            <p className="mb-1 text-sm text-slate-500">Quien esté marcado no saldrá con falta.</p>
            {ajustes.data.personas.map((p) => (
              <Checkbox
                key={p.id}
                label={p.nombre}
                description={ROL_DESCRIPCIONES[p.rol as Rol] ?? p.rol}
                checked={p.noChecaZona}
                disabled={noChecas.isPending}
                onChange={(e) => noChecas.mutate({ id: p.id, valor: e.target.checked })}
              />
            ))}
          </section>
        </div>
      )}
    </FormModal>
  );
}
