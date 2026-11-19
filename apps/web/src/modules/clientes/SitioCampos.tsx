import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Crosshair } from 'lucide-react';
import { ESTADOS_MX, parseCoordenadas, type Sitio } from '@platinum/shared';
import { Button, FormField, Input, Select, cn, toast } from '../../components/ui';
import { sitiosService } from './clientes.service';
import type { SitioFormState } from './useSitioForm';

const CAMPOS_DIRECCION = ['calle', 'numExterior', 'numInterior', 'colonia', 'codigoPostal', 'municipio', 'estado'] as const;

/**
 * Datos del sitio: nombre, supervisor, ubicación (coordenadas obligatorias, con "Pegar coordenadas" y "Usar mi
 * ubicación"), radio de asistencia, referencias y dirección en campos (opcional). Dos columnas en escritorio.
 */
export function SitioCampos({ estado, sitio, soloLectura }: { estado: SitioFormState; sitio: Sitio | null; soloLectura?: boolean }) {
  const { form, supervisorId, setSupervisorId } = estado;
  const { errors, bind } = form;
  const [pegado, setPegado] = useState('');
  const [ubicando, setUbicando] = useState(false);
  const tieneDireccion = CAMPOS_DIRECCION.some((c) => form.values[c]);
  const [direccionAbierta, setDireccionAbierta] = useState(tieneDireccion);
  const direccionConError = CAMPOS_DIRECCION.some((c) => errors[c]);
  const mostrarDireccion = direccionAbierta || direccionConError;

  const supervisores = useQuery({ queryKey: sitiosService.keys.supervisores, queryFn: sitiosService.supervisores, enabled: !soloLectura });

  const alPegar = (texto: string) => {
    setPegado(texto);
    const c = parseCoordenadas(texto);
    if (c) {
      form.set('lat', String(c.lat));
      form.set('lng', String(c.lng));
    }
  };
  const leidas = pegado.trim() ? parseCoordenadas(pegado) : null;

  const usarUbicacion = () => {
    if (!navigator.geolocation) return toast.error('Este dispositivo no permite obtener la ubicación');
    setUbicando(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        form.set('lat', coords.latitude.toFixed(7));
        form.set('lng', coords.longitude.toFixed(7));
        setPegado('');
        setUbicando(false);
      },
      () => {
        setUbicando(false);
        toast.error('No se pudo obtener la ubicación. Revisa los permisos del navegador.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormField label="Nombre del sitio" required error={errors.nombre}>
          <Input {...bind('nombre')} placeholder="Ej. Torre A, Bodega Norte" autoFocus={sitio === null} />
        </FormField>
        <FormField label="Supervisor" hint="Le llegan los avisos del sitio y revisa a sus guardias. Sin supervisor, los avisos le llegan al admin.">
          <Select
            value={supervisorId}
            onChange={(e) => setSupervisorId(e.target.value)}
            disabled={soloLectura}
            placeholder="Sin supervisor"
            options={[
              // El actual aparece aunque la lista aún no cargue.
              ...(sitio?.supervisor && !supervisores.data?.some((s) => s.id === sitio.supervisor!.id)
                ? [{ value: String(sitio.supervisor.id), label: sitio.supervisor.nombre }]
                : []),
              ...(supervisores.data ?? []).map((s) => ({
                value: String(s.id),
                label: s.sitios ? `${s.nombre} (${s.sitios} ${s.sitios === 1 ? 'sitio' : 'sitios'})` : s.nombre,
              })),
            ]}
          />
        </FormField>
      </div>

      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-3" disabled={soloLectura}>
        <legend className="px-1 text-sm font-semibold text-slate-800">
          Ubicación <span className="text-red-600">*</span>
        </legend>
        {!soloLectura && (
          <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-[1fr_auto]">
            <FormField
              label="Pegar coordenadas"
              hint={
                leidas ? (
                  <span className="text-emerald-700">Coordenadas leídas: ya están en la latitud y la longitud.</span>
                ) : pegado.trim() ? (
                  <span className="text-red-600">No pude leer las coordenadas. Pégalas así: 19.4326, -99.1332</span>
                ) : (
                  'Cópialas de Google Maps y pégalas aquí: se separan solas.'
                )
              }
            >
              <Input value={pegado} onChange={(e) => alPegar(e.target.value)} placeholder="19.4326, -99.1332" inputMode="decimal" autoComplete="off" />
            </FormField>
            <Button variant="secondary" loading={ubicando} icon={<Crosshair className="size-4" />} onClick={usarUbicacion} className="md:mt-6">
              Usar mi ubicación
            </Button>
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <FormField label="Latitud" required error={errors.lat}>
            <Input {...bind('lat')} inputMode="decimal" placeholder="19.4326" />
          </FormField>
          <FormField label="Longitud" required error={errors.lng}>
            <Input {...bind('lng')} inputMode="decimal" placeholder="-99.1332" />
          </FormField>
          <FormField label="Radio para marcar asistencia (m)" error={errors.radioM} hint="Fuera de este radio no se marca entrada ni salida.">
            <Input {...bind('radioM')} type="number" inputMode="numeric" min={20} max={2000} step={10} />
          </FormField>
        </div>
      </fieldset>

      <FormField label="Referencias" error={errors.referencias} hint="Cómo llegar, acceso, caseta, etc.">
        <Input {...bind('referencias')} />
      </FormField>

      <div>
        <button
          type="button"
          aria-expanded={mostrarDireccion}
          onClick={() => setDireccionAbierta(!mostrarDireccion)}
          className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"
        >
          <ChevronDown className={cn('size-4 transition-transform', !mostrarDireccion && '-rotate-90')} aria-hidden />
          Dirección <span className="font-normal text-slate-500">(opcional)</span>
        </button>
        {mostrarDireccion && (
          <fieldset className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4" disabled={soloLectura}>
            <FormField label="Calle" error={errors.calle} className="md:col-span-2">
              <Input {...bind('calle')} autoComplete="off" />
            </FormField>
            <FormField label="N.º exterior" error={errors.numExterior}>
              <Input {...bind('numExterior')} autoComplete="off" />
            </FormField>
            <FormField label="N.º interior" error={errors.numInterior}>
              <Input {...bind('numInterior')} autoComplete="off" />
            </FormField>
            <FormField label="Colonia" error={errors.colonia} className="md:col-span-2">
              <Input {...bind('colonia')} autoComplete="off" />
            </FormField>
            <FormField label="C.P." error={errors.codigoPostal}>
              <Input {...bind('codigoPostal')} inputMode="numeric" maxLength={5} autoComplete="off" />
            </FormField>
            <div className="hidden md:block" />
            <FormField label="Alcaldía o municipio" error={errors.municipio} className="md:col-span-2">
              <Input {...bind('municipio')} autoComplete="off" />
            </FormField>
            <FormField label="Estado" error={errors.estado} className="md:col-span-2">
              <Select {...bind('estado')} placeholder="Elige un estado" options={ESTADOS_MX.map((e) => ({ value: e, label: e }))} />
            </FormField>
          </fieldset>
        )}
      </div>
    </div>
  );
}
