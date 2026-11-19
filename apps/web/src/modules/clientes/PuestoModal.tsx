import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { HORAS_SUGERIDAS, PRESENTES_MAX, puestoSchema, type DiasPuesto, type Puesto } from '@platinum/shared';
import { ApiError, mensajeDeError } from '../../core/api';
import { Button, ConfirmDialog, FormField, FormModal, Input, cn, toast } from '../../components/ui';
import { coberturaService } from '../cobertura/cobertura.service';
import { textoHorario } from '../catalogos/turnos.texto';
import { clientesService, sitiosService } from './clientes.service';

const SEMANA = [
  [1, 'L'],
  [2, 'M'],
  [3, 'M'],
  [4, 'J'],
  [5, 'V'],
  [6, 'S'],
  [0, 'D'],
] as const;
const NOMBRE_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const LUNES_A_VIERNES = [1, 2, 3, 4, 5];

type TipoDias = 'diario' | 'lv' | 'semanal';

const boton = (activo: boolean) =>
  cn(
    'rounded-lg border-2 px-3 py-2 text-sm font-medium',
    activo ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-600',
  );

const tipoInicial = (d: DiasPuesto | undefined): TipoDias =>
  !d || d.tipo === 'diario' ? 'diario' : d.semana.join() === LUNES_A_VIERNES.join() ? 'lv' : 'semanal';

/**
 * Alta / edición de un puesto del sitio (A-102): lo que el sitio necesita cubrir. Horas que se cubren, hora de
 * entrada, qué días y cuántos guardias presentes a la vez. Quién lo cubre (y con qué horario propio) se define al
 * asignar guardias. Sirve también para "definir el horario" del puesto General de un sitio nuevo.
 */
export function PuestoModal({
  sitioId,
  puesto,
  onClose,
}: {
  sitioId: number;
  /** null = puesto nuevo. */
  puesto: Puesto | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const esNuevo = puesto === null;
  const definiendo = !!puesto && !puesto.horas;
  const [nombre, setNombre] = useState(puesto?.nombre ?? '');
  const [horas, setHoras] = useState(String(puesto?.horas ?? 24));
  const [hora, setHora] = useState(puesto?.horaEntrada ?? '');
  const [tipoDias, setTipoDias] = useState<TipoDias>(tipoInicial(puesto?.dias));
  const [semana, setSemana] = useState<number[]>(puesto?.dias.tipo === 'semanal' ? puesto.dias.semana : LUNES_A_VIERNES);
  const [presentes, setPresentes] = useState(String(puesto?.presentes ?? 1));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [confirmar, setConfirmar] = useState(false);

  const dias: DiasPuesto =
    tipoDias === 'diario' ? { tipo: 'diario' } : { tipo: 'semanal', semana: tipoDias === 'lv' ? LUNES_A_VIERNES : semana };
  const nHoras = Number(horas);
  const horasValidas = Number.isInteger(nHoras) && nHoras >= 1 && nHoras <= 24;

  const refrescar = () => {
    void qc.invalidateQueries({ queryKey: sitiosService.keys.all });
    void qc.invalidateQueries({ queryKey: clientesService.keys.all });
    void qc.invalidateQueries({ queryKey: coberturaService.keys.all });
  };

  const guardar = useMutation({
    mutationFn: (data: ReturnType<typeof puestoSchema.parse>) =>
      esNuevo ? sitiosService.crearPuesto(sitioId, data) : sitiosService.actualizarPuesto(sitioId, puesto.id, data),
    onSuccess: () => {
      refrescar();
      toast.success(esNuevo ? 'Puesto agregado' : 'Puesto actualizado');
      onClose();
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length > 0) setErrores(e.fieldErrors);
      else toast.error(mensajeDeError(e));
    },
  });

  const eliminar = useMutation({
    mutationFn: () => sitiosService.eliminarPuesto(sitioId, puesto!.id),
    onSuccess: () => {
      refrescar();
      toast.success('Puesto eliminado');
      onClose();
    },
    onError: (e) => {
      setConfirmar(false);
      toast.error(mensajeDeError(e));
    },
  });

  const onSubmit = () => {
    const r = puestoSchema.safeParse({ nombre, horas, horaEntrada: hora, dias, presentes });
    if (!r.success) {
      setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrores({});
    guardar.mutate(r.data);
  };

  return (
    <>
      <FormModal
        title={esNuevo ? 'Nuevo puesto' : definiendo ? 'Horario del puesto' : 'Editar puesto'}
        description="Lo que el sitio necesita cubrir: horas, hora de entrada y qué días"
        onClose={onClose}
        onSubmit={onSubmit}
        submitLabel="Guardar"
        loading={guardar.isPending}
        secondaryAction={
          puesto && (
            <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirmar(true)}>
              Eliminar
            </Button>
          )
        }
      >
        <FormField label="Nombre del puesto" required error={errores.nombre}>
          <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Caseta principal" autoComplete="off" />
        </FormField>

        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Horas que se cubren</p>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Horas que se cubren">
            {HORAS_SUGERIDAS.map((h) => (
              <button
                key={h}
                type="button"
                role="radio"
                aria-checked={horas === String(h)}
                onClick={() => setHoras(String(h))}
                className={boton(horas === String(h))}
              >
                {h} h
              </button>
            ))}
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={24}
              aria-label="Otra cantidad de horas"
              placeholder="Otra"
              value={HORAS_SUGERIDAS.some((h) => String(h) === horas) ? '' : horas}
              onChange={(e) => setHoras(e.target.value)}
              invalid={!horasValidas}
            />
          </div>
          {(errores.horas || !horasValidas) && <p className="mt-1 text-sm text-red-600">{errores.horas ?? 'De 1 a 24 horas'}</p>}
        </div>

        <FormField
          label="Hora de entrada"
          required
          error={errores.horaEntrada}
          hint={horasValidas && hora ? textoHorario(nHoras, hora) : undefined}
        >
          <Input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
        </FormField>

        <div className="space-y-1">
          <p className="text-sm font-medium text-slate-700">Días que se cubre</p>
          {(
            [
              ['diario', 'Todos los días'],
              ['lv', 'Lunes a viernes'],
              ['semanal', 'Días de la semana'],
            ] as const
          ).map(([t, label]) => (
            <label key={t} className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5">
              <input type="radio" name="dias" className="size-4 accent-brand-700" checked={tipoDias === t} onChange={() => setTipoDias(t)} />
              <span className="text-sm text-slate-800">{label}</span>
            </label>
          ))}
          {tipoDias === 'semanal' && (
            <div className="flex flex-wrap gap-1.5 pl-8" role="group" aria-label="Días de la semana">
              {SEMANA.map(([dia, letra]) => {
                const activo = semana.includes(dia);
                return (
                  <button
                    key={dia}
                    type="button"
                    aria-pressed={activo}
                    aria-label={NOMBRE_DIA[dia]}
                    onClick={() => setSemana(activo ? semana.filter((x) => x !== dia) : [...semana, dia])}
                    className={cn('size-10 rounded-full text-sm font-semibold', activo ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600')}
                  >
                    {letra}
                  </button>
                );
              })}
            </div>
          )}
          {errores.dias && <p className="text-sm text-red-600">{errores.dias}</p>}
        </div>

        <FormField
          label="Guardias presentes a la vez"
          required
          error={errores.presentes}
          hint={`Casi siempre es 1. Pon más solo si el puesto exige varias personas juntas (máximo ${PRESENTES_MAX}).`}
        >
          <Input type="number" inputMode="numeric" min={1} max={PRESENTES_MAX} value={presentes} onChange={(e) => setPresentes(e.target.value)} />
        </FormField>
      </FormModal>

      <ConfirmDialog
        open={confirmar}
        title="Eliminar puesto"
        description={`Se elimina «${puesto?.nombre ?? ''}». No se puede si tiene guardias asignados ni si es el único puesto del sitio.`}
        confirmLabel="Eliminar"
        variant="danger"
        loading={eliminar.isPending}
        onConfirm={() => eliminar.mutate()}
        onCancel={() => setConfirmar(false)}
      />
    </>
  );
}
