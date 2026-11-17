import type {
  Documento,
  DocumentoCorregirData,
  DocumentoCrearData,
  DocumentoFila,
  DocumentoGuardarData,
  Paginated,
  VerificacionDocumento,
} from '@platinum/shared';
import { api, type ListParams } from '../../core/api';

export const documentosService = {
  keys: {
    all: ['documentos'] as const,
    list: (params: ListParams) => ['documentos', 'lista', params] as const,
    uno: (id: number) => ['documentos', 'uno', id] as const,
  },
  list: (params: ListParams) => api.get<Paginated<DocumentoFila>>('/documentos', { query: params }),
  obtener: (id: number) => api.get<Documento>(`/documentos/${id}`),
  eliminar: (id: number) => api.delete(`/documentos/${id}`),
  crear: (data: DocumentoCrearData) => api.post<Documento>('/documentos', data),
  guardar: (id: number, data: DocumentoGuardarData) => api.patch<Documento>(`/documentos/${id}`, data),
  emitir: (id: number) => api.post<Documento>(`/documentos/${id}/emitir`, {}),
  corregir: (id: number, data: DocumentoCorregirData) =>
    api.post<Documento>(`/documentos/${id}/corregir`, data),
  /** Pública (la abre el QR del PDF). */
  verificar: (folio: string, codigo?: string) =>
    api.get<VerificacionDocumento>(`/documentos/verificar/${folio}`, { query: { c: codigo } }),
  /** El PDF se abre en una pestaña con el visor del navegador (la pestaña se abre al instante para que no la bloqueen). */
  async abrirPdf(doc: { id: number }, ventana: Window | null = window.open('', '_blank')) {
    let blob: Blob;
    try {
      blob = await api.blob(`/documentos/${doc.id}/pdf`);
    } catch (e) {
      ventana?.close();
      throw e;
    }
    const url = URL.createObjectURL(blob);
    if (ventana) {
      ventana.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = `documento-${doc.id}.pdf`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};
