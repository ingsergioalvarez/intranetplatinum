import { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, MapPinOff, RotateCcw, Trash2 } from 'lucide-react';
import { PERMISOS, sitioSchema, type Puesto, type Sitio, type SitioCrearInput } from '@platinum/shared';
import { ApiError, mensajeDeError } from '../../core/api';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { Button, ConfirmDialog, FormModal, Modal, cn, toast } from '../../components/ui';
import { clientesService, sitiosService } from './clientes.service';
import { EliminarSitioDialog } from './EliminarSitioClienteDialogs';
import { SitioCampos } from './SitioCampos';
import { BitacoraSitio } from './BitacoraSitio';
import { PuestoModal } from './PuestoModal';
import { PuestosAlta } from './PuestosAlta';
import { usePuestosAlta } from './usePuestosAlta';
import { useSitioForm } from './useSitioForm';
import { VigilanciaSitio } from './VigilanciaSitio';

type Accion = 'baja' | 'reactivar';

/** Alta (en dos pasos) o edición de un sitio o inmueble del cliente (F2-04, A-103, A-105). */
export function SitioModal({
  clienteId,
  sitio,
  readOnly,
  onClose,
}: {
  clienteId: number;
  sitio: Sitio | null;
  readOnly?: boolean;
  onClose: () => void;
}) {
  return sitio === null ? (
    <AltaSitioModal clienteId={clienteId} onClose={onClose} />
  ) : (
    <EditarSitioModal clienteId={clienteId} sitio={sitio} readOnly={readOnly} onClose={onClose} />
  );
}

/**
 * Alta de un sitio en dos pasos (A-103): 1) dónde está (nombre y coordenadas obligatorias) y 2) qué necesita (su lista de
 * puestos, de 1 a 10, obligatoria). Todo se guarda al final: si se cancela en el paso 2 no queda un sitio a medias.
 */
function AltaSitioModal({ clienteId, onClose }: { clienteId: number; onClose: () => void }) {
  const qc = useQueryClient();
  const formId = useId();
  const [paso, setPaso] = useState<1 | 2>(1);
  const sitio = useSitioForm(null);
  const puestos = usePuestosAlta();

  const crear = useMutation({
    mutationFn: async (data: SitioCrearInput) => {
      const creado = await clientesService.crearSitio(clienteId, data);
      if (sitio.supervisorId) await sitiosService.asignarSupervisor(creado.id, Number(sitio.supervisorId));
      return creado;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: clientesService.keys.all });
      void qc.invalidateQueries({ queryKey: sitiosService.keys.all });
      onClose();
      toast.success('Sitio agregado');
    },
    onError: (e) => {
      const campos = e instanceof ApiError ? e.fieldErrors : {};
      const dePuesto = Object.values(Object.fromEntries(Object.entries(campos).filter(([k]) => k.startsWith('puesto'))));
      if (dePuesto.length > 0) toast.error(dePuesto[0]);
      else if (sitio.form.aplicarErrorApi(e)) setPaso(1);
      else toast.error(mensajeDeError(e));
    },
  });

  const onSubmit = () => {
    const datos = sitio.form.validar(sitioSchema);
    if (!datos) return setPaso(1);
    if (paso === 1) return setPaso(2);
    const lista = puestos.validar();
    if (lista) crear.mutate({ ...datos, puestos: lista });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      dismissible={!sitio.form.cambiado}
      title="Nuevo sitio"
      description={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>{paso === 1 ? 'Paso 1 de 2 · ¿Dónde está?' : 'Paso 2 de 2 · ¿Qué vigilancia necesita este sitio?'}</span>
          <span className="flex w-32 gap-1.5" aria-hidden>
            <span className="h-1.5 flex-1 rounded-full bg-brand-600" />
            <span className={cn('h-1.5 flex-1 rounded-full', paso === 2 ? 'bg-brand-600' : 'bg-slate-200')} />
          </span>
        </span>
      }
      footer={
        <>
          {paso === 2 && (
            <Button variant="secondary" icon={<ArrowLeft className="size-4" />} onClick={() => setPaso(1)} className="md:mr-auto">
              Atrás
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} loading={crear.isPending}>
            {paso === 1 ? (
              <>
                Siguiente <ArrowRight className="ml-1.5 size-4" aria-hidden />
              </>
            ) : (
              'Crear sitio'
            )}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {paso === 1 ? (
          <SitioCampos estado={sitio} sitio={null} />
        ) : (
          <div className="space-y-4">
            <PuestosAlta estado={puestos} />
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200 ring-inset">
              Después podrás cambiar o agregar puestos desde la pestaña <strong>Vigilancia</strong> del sitio y asignarles guardias desde <strong>Cobertura</strong>.
            </p>
          </div>
        )}
      </form>
    </Modal>
  );
}

/** Edición de un sitio: un solo formulario con los datos del paso 1 (los puestos se editan desde Cobertura). */
function EditarSitioModal({ clienteId, sitio, readOnly, onClose }: { clienteId: number; sitio: Sitio; readOnly?: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const deBaja = !!sitio.deletedAt;
  const [confirmar, setConfirmar] = useState<Accion | null>(null);
  // Borrar definitivamente requiere el permiso de eliminar (DA-50, A-86, A-88); quien no lo tiene da de baja.
  const esAdmin = useAuthStore((s) => hasPermission(s.user, PERMISOS.DATOS_ELIMINAR_DEFINITIVO));
  const [eliminando, setEliminando] = useState(false);
  const estado = useSitioForm(sitio);
  const { form, supervisorId, cambiaSupervisor } = estado;
  const [pestana, setPestana] = useState<'datos' | 'vigilancia' | 'bitacora'>('datos');
  /** Puesto que se edita en su modal ('nuevo' = agregar). Va fuera del formulario del sitio. */
  const [puestoModal, setPuestoModal] = useState<Puesto | 'nuevo' | null>(null);

  const refrescar = () => qc.invalidateQueries({ queryKey: clientesService.keys.all });

  const guardar = useMutation({
    mutationFn: async (data: ReturnType<typeof sitioSchema.parse>) => {
      if (form.cambiado) await clientesService.actualizarSitio(clienteId, sitio.id, data);
      if (cambiaSupervisor) await sitiosService.asignarSupervisor(sitio.id, supervisorId ? Number(supervisorId) : null);
    },
    onSuccess: () => {
      void refrescar();
      void qc.invalidateQueries({ queryKey: sitiosService.keys.all });
      onClose();
      toast.success('Sitio actualizado');
    },
    onError: (e) => {
      if (!form.aplicarErrorApi(e)) toast.error(mensajeDeError(e));
    },
  });

  const accion = useMutation({
    mutationFn: (a: Accion) => (a === 'baja' ? clientesService.bajaSitio(clienteId, sitio.id) : clientesService.reactivarSitio(clienteId, sitio.id)),
    onSuccess: (_r, a) => {
      void refrescar();
      void qc.invalidateQueries({ queryKey: ['sitios'] });
      onClose();
      toast.success(a === 'baja' ? 'Sitio dado de baja' : 'Sitio reactivado');
    },
    onError: (e) => {
      setConfirmar(null);
      toast.error(mensajeDeError(e));
    },
  });

  const onSubmit = () => {
    const data = form.validar(sitioSchema);
    if (data) guardar.mutate(data);
  };

  const soloLectura = readOnly || deBaja;

  return (
    <>
      <FormModal
        title={sitio.nombre}
        description={deBaja ? 'Sitio dado de baja' : 'Inmueble donde se presta el servicio'}
        size="xl"
        onClose={onClose}
        onSubmit={onSubmit}
        submitLabel="Guardar cambios"
        loading={guardar.isPending}
        dirty={form.cambiado || cambiaSupervisor}
        submitDisabled={pestana !== 'datos' || (!form.cambiado && !cambiaSupervisor)}
        readOnly={soloLectura}
        secondaryAction={
          !readOnly && (
            <div className="flex flex-wrap gap-2">
              {deBaja ? (
                <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={() => setConfirmar('reactivar')}>
                  Reactivar sitio
                </Button>
              ) : (
                <Button variant="ghost" className="text-red-700 hover:bg-red-50" icon={<MapPinOff className="size-4" />} onClick={() => setConfirmar('baja')}>
                  Dar de baja
                </Button>
              )}
              {esAdmin && (
                <Button variant="ghost" className="text-red-700 hover:bg-red-50" icon={<Trash2 className="size-4" />} onClick={() => setEliminando(true)}>
                  Eliminar
                </Button>
              )}
            </div>
          )
        }
      >
        <div role="tablist" className="mb-4 flex gap-1 border-b border-slate-200">
          {(
            [
              ['datos', 'Datos del sitio'],
              ['vigilancia', 'Vigilancia'],
              ['bitacora', 'Bitácora'],
            ] as const
          ).map(([id, etiqueta]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={pestana === id}
              onClick={() => setPestana(id)}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-sm font-medium',
                pestana === id ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-500 hover:text-slate-700',
              )}
            >
              {etiqueta}
            </button>
          ))}
        </div>
        {pestana === 'datos' && <SitioCampos estado={estado} sitio={sitio} soloLectura={soloLectura} />}
        {pestana === 'vigilancia' && (
          <VigilanciaSitio sitio={sitio} readOnly={soloLectura} onEditar={setPuestoModal} onAgregar={() => setPuestoModal('nuevo')} />
        )}
        {pestana === 'bitacora' && <BitacoraSitio sitio={sitio} />}
      </FormModal>

      {puestoModal !== null && (
        <PuestoModal sitioId={sitio.id} puesto={puestoModal === 'nuevo' ? null : puestoModal} onClose={() => setPuestoModal(null)} />
      )}

      {eliminando && (
        <EliminarSitioDialog
          sitio={sitio}
          onCancel={() => setEliminando(false)}
          onEliminado={() => {
            void refrescar();
            void qc.invalidateQueries({ queryKey: ['sitios'] });
            void qc.invalidateQueries({ queryKey: ['asistencia'] });
            void qc.invalidateQueries({ queryKey: ['reportes'] });
            onClose();
          }}
        />
      )}

      <ConfirmDialog
        open={confirmar !== null}
        title={confirmar === 'baja' ? 'Dar de baja el sitio' : 'Reactivar sitio'}
        description={
          confirmar === 'baja'
            ? `Se terminarán hoy las asignaciones de guardias en ${sitio.nombre} y dejará de aparecerles.`
            : `${sitio.nombre} volverá a estar disponible. Las asignaciones de guardias deben registrarse de nuevo.`
        }
        confirmLabel={confirmar === 'baja' ? 'Dar de baja' : 'Reactivar'}
        variant={confirmar === 'baja' ? 'danger' : 'primary'}
        loading={accion.isPending}
        onConfirm={() => confirmar && accion.mutate(confirmar)}
        onCancel={() => setConfirmar(null)}
      />
    </>
  );
}
