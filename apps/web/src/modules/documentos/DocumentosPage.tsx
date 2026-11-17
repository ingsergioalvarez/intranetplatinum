import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { FilePlus2, Search } from 'lucide-react';
import {
  ESTADOS_DOCUMENTO,
  ESTADO_DOCUMENTO_LABEL,
  PERMISOS,
  TIPOS_DOCUMENTO,
  TIPO_DOCUMENTO_LABEL,
  type DocumentoFila,
  type EstadoDocumento,
  type TipoDocumento,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Button, Card, DataTable, Input, Modal, Pagination, Select, toast, type Column } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { formatFechaHora } from '../../core/format/fechas';
import { useDebounced } from '../../core/hooks/useDebounced';
import { documentosService } from './documentos.service';

const LIMIT = 15;

const DESCRIPCION: Record<TipoDocumento, string> = {
  incidencia: 'Narra lo ocurrido en un sitio, con datos del guardia, fecha y hora.',
  carta: 'Una carta en hoja con membrete, con el texto que tú escribas.',
  interno: 'Documento de uso interno sobre un guardia (faltas, retardos). El texto formal lo revisa el abogado.',
};

function NuevoDocumentoModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [tipo, setTipo] = useState<TipoDocumento>('carta');
  const crear = useMutation({
    mutationFn: () => documentosService.crear({ tipo }),
    onSuccess: (d) => navigate(`/documentos/${d.id}`),
    onError: (e) => toast.error(mensajeDeError(e)),
  });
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
          <Button loading={crear.isPending} onClick={() => crear.mutate()}>
            Crear
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2">
        <legend className="sr-only">Tipo de documento</legend>
        {TIPOS_DOCUMENTO.map((t) => (
          <label
            key={t}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${tipo === t ? 'border-brand-600 bg-brand-50' : 'border-slate-200'}`}
          >
            <input type="radio" name="tipo" className="mt-1" checked={tipo === t} onChange={() => setTipo(t)} />
            <span>
              <span className="block text-sm font-semibold text-slate-900">{TIPO_DOCUMENTO_LABEL[t]}</span>
              <span className="block text-xs text-slate-500">{DESCRIPCION[t]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="mt-3 text-xs text-slate-500">Más adelante podrás armar el borrador desde un reporte de asistencia, un SOS o la bitácora.</p>
    </Modal>
  );
}

/** Documentos membretados (A-91): lista de borradores y documentos emitidos. */
export function DocumentosPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const puedeCrear = hasPermission(user, PERMISOS.DOCUMENTOS_CREAR);
  const [nuevo, setNuevo] = useState(false);
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState<TipoDocumento | ''>('');
  const [estado, setEstado] = useState<EstadoDocumento | ''>('');
  const [page, setPage] = useState(1);
  const busqueda = useDebounced(q.trim());

  const params = { q: busqueda || undefined, tipo: tipo || undefined, estado: estado || undefined, page, limit: LIMIT };
  const lista = useQuery({
    queryKey: documentosService.keys.list(params),
    queryFn: () => documentosService.list(params),
    placeholderData: keepPreviousData,
  });

  const columns: Column<DocumentoFila>[] = [
    {
      key: 'titulo',
      header: 'Documento',
      mobile: 'title',
      render: (d) => (
        <span className="block">
          <span className="font-medium text-slate-900">{d.titulo}</span>
          {d.folio && <span className="block font-mono text-xs text-slate-500">{d.folio}</span>}
        </span>
      ),
    },
    { key: 'tipo', header: 'Tipo', mobile: 'subtitle', render: (d) => <span className="text-slate-700">{TIPO_DOCUMENTO_LABEL[d.tipo]}</span> },
    {
      key: 'estado',
      header: 'Estado',
      render: (d) => <Badge tone={d.estado === 'emitido' ? 'success' : 'warning'}>{ESTADO_DOCUMENTO_LABEL[d.estado]}</Badge>,
    },
    { key: 'autor', header: 'Creó', mobile: 'hidden', render: (d) => <span className="text-slate-700">{d.creadoPor ?? '—'}</span> },
    {
      key: 'fecha',
      header: 'Última vez',
      className: 'whitespace-nowrap',
      render: (d) => <span className="text-slate-600">{formatFechaHora(d.emitidoEn ?? d.updatedAt)}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Documentos"
        subtitle="Cartas e informes en hoja con membrete. Al emitirlos reciben folio y ya no se editan."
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
              placeholder="Buscar por título o folio"
              aria-label="Buscar documentos"
            />
          </div>
          <Select
            aria-label="Tipo de documento"
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value as TipoDocumento | '');
              setPage(1);
            }}
            placeholder="Todos los tipos"
            options={TIPOS_DOCUMENTO.map((t) => ({ value: t, label: TIPO_DOCUMENTO_LABEL[t] }))}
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
          rows={lista.data?.items ?? []}
          rowKey={(d) => d.id}
          loading={lista.isPending}
          onRowClick={(d) => navigate(`/documentos/${d.id}`)}
          emptyTitle="Aún no hay documentos"
          emptyDescription="Crea uno con “Nuevo documento”."
        />
        {lista.data && <Pagination page={page} limit={LIMIT} total={lista.data.total} onPageChange={setPage} />}
      </Card>
      {nuevo && <NuevoDocumentoModal onClose={() => setNuevo(false)} />}
    </>
  );
}
