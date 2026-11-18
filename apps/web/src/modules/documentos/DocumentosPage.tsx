import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FilePlus2, Search, Trash2 } from 'lucide-react';
import {
  CATEGORIAS_INCIDENCIA,
  CATEGORIA_INCIDENCIA_LABEL,
  ESTADOS_DOCUMENTO,
  ESTADO_DOCUMENTO_LABEL,
  PERMISOS,
  TIPOS_DOCUMENTO,
  TIPO_DOCUMENTO_LABEL,
  type CategoriaIncidencia,
  type DocumentoFila,
  type EstadoDocumento,
  type InformeResumenFila,
  type TipoDocumento,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  FormField,
  Input,
  Modal,
  Pagination,
  Select,
  toast,
  type Column,
} from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { formatFechaHora } from '../../core/format/fechas';
import { useDebounced } from '../../core/hooks/useDebounced';
import { periodoTexto } from '../informes/formato';
import { informesService } from '../informes/informes.service';
import { NuevoInformeModal } from '../informes/NuevoInformeModal';
import { documentosService } from './documentos.service';

const LIMIT = 15;
/** Tope que acepta el servidor por consulta: la mezcla por fecha llega hasta aquí. */
const MAX_TRAIDOS = 100;

/** Fila de la lista: un documento del editor o un reporte oficial de asistencia (el mismo folio ASIS de Asistencia). */
type Fila =
  { clase: 'doc'; fecha: string; d: DocumentoFila } | { clase: 'asis'; fecha: string; i: InformeResumenFila };
type TipoFiltro = TipoDocumento | 'asistencia' | '';

const DESCRIPCION: Record<TipoDocumento, string> = {
  incidencia: 'Narra lo ocurrido en un sitio, con datos del guardia, fecha y hora.',
  carta: 'Una carta en hoja con membrete, con el texto que tú escribas.',
  interno:
    'Documento de uso interno sobre un guardia (faltas, retardos). El texto formal lo revisa el abogado.',
};

function NuevoDocumentoModal({
  onClose,
  onAsistencia,
  puedeAsistencia,
}: {
  onClose: () => void;
  onAsistencia: () => void;
  puedeAsistencia: boolean;
}) {
  const navigate = useNavigate();
  const [tipo, setTipo] = useState<TipoDocumento | 'asistencia'>('carta');
  const [categoria, setCategoria] = useState<CategoriaIncidencia>('otra');
  const crear = useMutation({
    mutationFn: (t: TipoDocumento) =>
      documentosService.crear({ tipo: t, ...(t === 'incidencia' ? { categoria } : {}) }),
    onSuccess: (d) => navigate(`/documentos/${d.id}`),
    onError: (e) => toast.error(mensajeDeError(e)),
  });
  const opcion = (activo: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${activo ? 'border-brand-600 bg-brand-50' : 'border-slate-200'}`;
  return (
    <Modal
      open
      onClose={onClose}
      title="Nuevo documento"
      description="Elige el tipo; después escribes directo sobre la hoja."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={crear.isPending}
            onClick={() => (tipo === 'asistencia' ? onAsistencia() : crear.mutate(tipo))}
          >
            {tipo === 'asistencia' ? 'Continuar' : 'Crear'}
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2">
        <legend className="sr-only">Tipo de documento</legend>
        {puedeAsistencia && (
          <label className={opcion(tipo === 'asistencia')}>
            <input
              type="radio"
              name="tipo"
              className="mt-1"
              checked={tipo === 'asistencia'}
              onChange={() => setTipo('asistencia')}
            />
            <span>
              <span className="block text-sm font-semibold text-slate-900">Reporte de asistencia</span>
              <span className="block text-xs text-slate-500">
                El reporte oficial de un guardia o de un sitio en un periodo, con folio ASIS y QR. También
                queda en Asistencia → Reportes emitidos.
              </span>
            </span>
          </label>
        )}
        {TIPOS_DOCUMENTO.map((t) => (
          <div key={t} className={`rounded-xl border p-3 ${tipo === t ? 'border-brand-600 bg-brand-50' : 'border-slate-200'}`}>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="radio" name="tipo" className="mt-1" checked={tipo === t} onChange={() => setTipo(t)} />
              <span>
                <span className="block text-sm font-semibold text-slate-900">{TIPO_DOCUMENTO_LABEL[t]}</span>
                <span className="block text-xs text-slate-500">{DESCRIPCION[t]}</span>
              </span>
            </label>
            {t === 'incidencia' && tipo === 'incidencia' && (
              <div className="mt-3 border-t border-brand-200 pt-3">
                <FormField label="Categoría de la incidencia" hint="Abre la hoja con un texto genérico; los datos por llenar salen resaltados.">
                  <Select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value as CategoriaIncidencia)}
                    options={CATEGORIAS_INCIDENCIA.map((c) => ({ value: c, label: CATEGORIA_INCIDENCIA_LABEL[c] }))}
                  />
                </FormField>
              </div>
            )}
          </div>
        ))}
      </fieldset>
    </Modal>
  );
}

/** Documentos membretados (A-91): borradores, documentos emitidos y reportes de asistencia, del más reciente al más antiguo. */
export function DocumentosPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const puedeCrear = hasPermission(user, PERMISOS.DOCUMENTOS_CREAR);
  const puedeAsistencia = hasPermission(user, PERMISOS.ASISTENCIA_VER);
  const [nuevo, setNuevo] = useState(false);
  const [nuevoReporte, setNuevoReporte] = useState(false);
  const qc = useQueryClient();
  const [borrar, setBorrar] = useState<DocumentoFila | null>(null);
  const eliminar = useMutation({
    mutationFn: (id: number) => documentosService.eliminar(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: documentosService.keys.all });
      toast.success('Documento eliminado');
      setBorrar(null);
    },
    onError: (e) => {
      setBorrar(null);
      toast.error(mensajeDeError(e));
    },
  });
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState<TipoFiltro>('');
  const [estado, setEstado] = useState<EstadoDocumento | ''>('');
  const [page, setPage] = useState(1);
  const busqueda = useDebounced(q.trim());

  // Los reportes de asistencia viven en otra tabla: se traen los de las páginas vistas y se mezclan por fecha.
  const traer = Math.min(page * LIMIT, MAX_TRAIDOS);
  const verDocs = tipo !== 'asistencia';
  const verAsis =
    puedeAsistencia && (tipo === '' || tipo === 'asistencia') && (estado === '' || estado === 'emitido');
  const paramsDocs = {
    q: busqueda || undefined,
    tipo: tipo && tipo !== 'asistencia' ? tipo : undefined,
    estado: estado || undefined,
    page: 1,
    limit: traer,
  };
  const paramsAsis = { q: busqueda || undefined, page: 1, limit: traer };
  const docs = useQuery({
    queryKey: documentosService.keys.list(paramsDocs),
    queryFn: () => documentosService.list(paramsDocs),
    placeholderData: keepPreviousData,
    enabled: verDocs,
  });
  const asis = useQuery({
    queryKey: informesService.keys.list(paramsAsis),
    queryFn: () => informesService.list(paramsAsis),
    placeholderData: keepPreviousData,
    enabled: verAsis,
  });
  const cargando = (verDocs && docs.isPending) || (verAsis && asis.isPending);
  const todas: Fila[] = [
    ...(verDocs
      ? (docs.data?.items ?? []).map((d): Fila => ({ clase: 'doc', fecha: d.emitidoEn ?? d.updatedAt, d }))
      : []),
    ...(verAsis ? (asis.data?.items ?? []).map((i): Fila => ({ clase: 'asis', fecha: i.createdAt, i })) : []),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const filas = todas.slice((page - 1) * LIMIT, page * LIMIT);
  const total = Math.min(
    (verDocs ? (docs.data?.total ?? 0) : 0) + (verAsis ? (asis.data?.total ?? 0) : 0),
    MAX_TRAIDOS * 2,
  );

  const columns: Column<Fila>[] = [
    {
      key: 'titulo',
      header: 'Documento',
      mobile: 'title',
      render: (f) =>
        f.clase === 'doc' ? (
          <span className="block">
            <span className="font-medium text-slate-900">{f.d.titulo}</span>
            {f.d.folio && <span className="block font-mono text-xs text-slate-500">{f.d.folio}</span>}
          </span>
        ) : (
          <span className="block">
            <span className="font-medium text-slate-900">{f.i.guardia?.nombre ?? f.i.alcance}</span>
            <span className="block text-xs text-slate-500">{periodoTexto(f.i)}</span>
            <span className="block font-mono text-xs text-slate-500">{f.i.folio}</span>
          </span>
        ),
    },
    {
      key: 'tipo',
      header: 'Tipo',
      mobile: 'subtitle',
      render: (f) =>
        f.clase === 'doc' ? (
          <span className="text-slate-700">{TIPO_DOCUMENTO_LABEL[f.d.tipo]}</span>
        ) : (
          <Badge tone="info">Reporte de asistencia</Badge>
        ),
    },
    {
      key: 'estado',
      header: 'Estado',
      render: (f) =>
        f.clase === 'doc' ? (
          <Badge tone={f.d.estado === 'emitido' ? 'success' : 'warning'}>
            {ESTADO_DOCUMENTO_LABEL[f.d.estado]}
          </Badge>
        ) : (
          <Badge tone={f.i.reemplazadoPor ? 'neutral' : 'success'}>
            {f.i.reemplazadoPor ? 'Reemplazado' : 'Emitido'}
          </Badge>
        ),
    },
    {
      key: 'autor',
      header: 'Creó',
      mobile: 'hidden',
      render: (f) => (
        <span className="text-slate-700">{(f.clase === 'doc' ? f.d.creadoPor : f.i.generadoPor) ?? '—'}</span>
      ),
    },
    {
      key: 'fecha',
      header: 'Última vez',
      className: 'whitespace-nowrap',
      render: (f) => <span className="text-slate-600">{formatFechaHora(f.fecha)}</span>,
    },
    ...(hasPermission(user, PERMISOS.DOCUMENTOS_ELIMINAR)
      ? [
          {
            key: 'acciones',
            header: '',
            mobile: 'hidden' as const,
            className: 'w-10 text-right',
            render: (f: Fila) =>
              f.clase === 'doc' ? (
                <button
                  type="button"
                  aria-label={`Eliminar ${f.d.titulo}`}
                  className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  onClick={(e) => {
                    e.stopPropagation();
                    setBorrar(f.d);
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Documentos"
        subtitle="Cartas, informes y reportes de asistencia. Al emitirlos reciben folio y ya no se editan."
        actions={
          puedeCrear && (
            <Button icon={<FilePlus2 className="size-4" />} onClick={() => setNuevo(true)}>
              Nuevo documento
            </Button>
          )
        }
      />
      <Card>
        <div className="grid grid-cols-1 gap-2 border-b border-slate-100 p-3 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por título, folio, guardia o sitio"
              aria-label="Buscar documentos"
            />
          </div>
          <Select
            aria-label="Tipo de documento"
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value as TipoFiltro);
              setPage(1);
            }}
            placeholder="Todos los tipos"
            options={[
              ...(puedeAsistencia ? [{ value: 'asistencia', label: 'Reporte de asistencia' }] : []),
              ...TIPOS_DOCUMENTO.map((t) => ({ value: t, label: TIPO_DOCUMENTO_LABEL[t] })),
            ]}
          />
          <Select
            aria-label="Estado"
            value={estado}
            onChange={(e) => {
              setEstado(e.target.value as EstadoDocumento | '');
              setPage(1);
            }}
            placeholder="Todos"
            options={ESTADOS_DOCUMENTO.map((t) => ({ value: t, label: ESTADO_DOCUMENTO_LABEL[t] }))}
          />
        </div>
        <DataTable
          columns={columns}
          rows={filas}
          rowKey={(f) => (f.clase === 'doc' ? `d${f.d.id}` : `a${f.i.id}`)}
          loading={cargando}
          onRowClick={(f) =>
            navigate(f.clase === 'doc' ? `/documentos/${f.d.id}` : `/asistencia/reportes/${f.i.id}`)
          }
          emptyTitle="Aún no hay documentos"
          emptyDescription="Crea uno con “Nuevo documento”."
        />
        <Pagination page={page} limit={LIMIT} total={total} onPageChange={setPage} />
      </Card>
      {nuevo && (
        <NuevoDocumentoModal
          puedeAsistencia={puedeAsistencia}
          onClose={() => setNuevo(false)}
          onAsistencia={() => {
            setNuevo(false);
            setNuevoReporte(true);
          }}
        />
      )}
      <ConfirmDialog
        open={borrar !== null}
        title="¿Eliminar este documento?"
        description={`Se borra “${borrar?.titulo ?? ''}”${borrar?.folio ? ` (${borrar.folio})` : ''} y no se puede recuperar. Queda registrado en la auditoría.`}
        confirmLabel="Eliminar"
        loading={eliminar.isPending}
        onConfirm={() => borrar && eliminar.mutate(borrar.id)}
        onCancel={() => setBorrar(null)}
      />
      {nuevoReporte && <NuevoInformeModal sinExcel onClose={() => setNuevoReporte(false)} />}
    </>
  );
}
