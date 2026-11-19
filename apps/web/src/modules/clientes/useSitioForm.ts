import { useState } from 'react';
import { RADIO_SITIO_DEFAULT_M, type Sitio } from '@platinum/shared';
import { useForm } from '../../core/forms/useForm';

/** Estado del formulario de un sitio (A-103): el alta (en dos pasos) y la edición comparten estos campos. */
export function useSitioForm(sitio: Sitio | null) {
  const form = useForm({
    nombre: sitio?.nombre ?? '',
    referencias: sitio?.referencias ?? '',
    calle: sitio?.calle ?? '',
    numExterior: sitio?.numExterior ?? '',
    numInterior: sitio?.numInterior ?? '',
    colonia: sitio?.colonia ?? '',
    codigoPostal: sitio?.codigoPostal ?? '',
    municipio: sitio?.municipio ?? '',
    estado: sitio?.estado ?? '',
    lat: sitio?.lat?.toString() ?? '',
    lng: sitio?.lng?.toString() ?? '',
    radioM: String(sitio?.radioM ?? RADIO_SITIO_DEFAULT_M),
  });
  // Supervisor del sitio (DA-45): se guarda aparte, después del sitio.
  const supervisorInicial = sitio?.supervisor ? String(sitio.supervisor.id) : '';
  const [supervisorId, setSupervisorId] = useState(supervisorInicial);
  return { form, supervisorId, setSupervisorId, cambiaSupervisor: supervisorId !== supervisorInicial };
}

export type SitioFormState = ReturnType<typeof useSitioForm>;

