import type { ArchivoDescargable, CargaInput, LecturaCarga, ResultadoCarga, ValidacionCarga } from '@platinum/shared';
import { api } from '../../core/api';

/** Carga masiva de clientes, sitios, supervisores y guardias (A-126). */
export const cargaService = {
  /** Lee el Excel y lo revisa, sin guardar nada. */
  leer(archivo: File, administradorId: number) {
    const form = new FormData();
    form.append('archivo', archivo);
    form.append('administradorId', String(administradorId));
    return api.upload<LecturaCarga>('/carga/leer', form);
  },
  /** Vuelve a revisar los datos ya corregidos. */
  validar: (input: CargaInput) => api.post<ValidacionCarga>('/carga/validar', input),
  cargar: (input: CargaInput) => api.post<ResultadoCarga>('/carga/cargar', input),
  /** Excel con las filas que siguen con error. */
  errores: (input: CargaInput) => api.post<ArchivoDescargable>('/carga/errores', input),
};

/** Baja un archivo que el servidor entregó en base64. */
export function descargarArchivo({ nombreArchivo, base64 }: ArchivoDescargable) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
