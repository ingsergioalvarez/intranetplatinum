import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FileText, Plus, Save, SendHorizontal, Trash2, FilePen } from 'lucide-react';
import {
  MAX_FIRMAS,
  contarHuecos,
  MODOS_OFICINA,
  MODO_OFICINA_LABEL,
  PERMISOS,
  TIPO_DOCUMENTO_LABEL,
  type ContenidoDocumento,
  type Documento,
  type FirmaDocumento,
  type ModoOficina,
  type OficinasDocumento,
} from '@platinum/shared';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  FormField,
  Input,
  Modal,
  Spinner,
  Textarea,
  toast,
} from '../../components/ui';
import { ApiError, mensajeDeError } from '../../core/api';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { formatFechaHora } from '../../core/format/fechas';
import { NuevoInformeModal } from '../informes/NuevoInformeModal';
import { documentosService } from './documentos.service';
import { BarraFormato, EditorContent, useHojaEditor } from './HojaEditor';
import { HojaMembrete } from './HojaMembrete';

type EstadoGuardado = 'guardado' | 'pendiente' | 'guardando' | 'error';
const AVISO_GUARDADO: Record<EstadoGuardado, string> = {
  guardado: 'Guardado',
  pendiente: 'Cambios sin guardar',
  guardando: 'Guardando…',
  error: 'No se pudo guardar',
};

function FirmasHoja({ firmas }: { firmas: FirmaDocumento[] }) {
  if (firmas.length === 0) return null;
  return (
    <div
      className="mt-8 grid gap-x-6 gap-y-6"
      style={{ gridTemplateColumns: `repeat(${Math.min(firmas.length, 3)}, minmax(0, 1fr))` }}
    >
      {firmas.map((f, i) => (
        <div key={i} className="border-t border-[#143251] pt-1.5 text-center">
          <p className="text-xs font-bold text-[#143251]">{f.rol}</p>
          {f.leyenda && <p className="text-[10px] text-slate-500">{f.leyenda}</p>}
        </div>
      ))}
    </div>
  );
}

function Editor({ doc }: { doc: Documento }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const puedeEditar = hasPermission(user, PERMISOS.DOCUMENTOS_CREAR);
  const puedeEmitir = hasPermission(user, PERMISOS.DOCUMENTOS_EMITIR);
  const borrador = doc.estado === 'borrador' && puedeEditar;

  const [titulo, setTitulo] = useState(doc.titulo);
  const [firmas, setFirmas] = useState<FirmaDocumento[]>(doc.firmas);
  const [oficinas, setOficinas] = useState<OficinasDocumento>(doc.oficinas);
  const [estado, setEstado] = useState<EstadoGuardado>('guardado');
  const [confirmar, setConfirmar] = useState(false);
  const [huecosPendientes, setHuecosPendientes] = useState(0);
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [anexando, setAnexando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const contenido = useRef<ContenidoDocumento>(doc.contenido);
  const [version, setVersion] = useState(0);

  const marcar = () => {
    setEstado('pendiente');
    setVersion((v) => v + 1);
  };
  const editor = useHojaEditor(doc.contenido, borrador, (c) => {
    contenido.current = c;
    marcar();
  });

  const guardar = useMutation({
    mutationFn: () =>
      documentosService.guardar(doc.id, {
        titulo: titulo.trim() || doc.titulo,
        contenido: contenido.current,
        firmas,
        oficinas,
      }),
    onMutate: () => setEstado('guardando'),
    onSuccess: (d) => {
      qc.setQueryData(documentosService.keys.uno(doc.id), d);
      setEstado('guardado');
    },
    onError: (e) => {
      setEstado('error');
      toast.error(mensajeDeError(e));
    },
  });

  // Guardado automático un momento después del último cambio.
  const anexar = useMutation({
    mutationFn: (informeId: number | null) => documentosService.guardar(doc.id, { anexoInformeId: informeId }),
    onSuccess: (d) => {
      qc.setQueryData(documentosService.keys.uno(doc.id), d);
      toast.success(d.anexo ? `Se anexará el reporte ${d.anexo.folio} al final del PDF` : 'Se quitó el anexo');
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  const guardarRef = useRef(guardar.mutate);
  guardarRef.current = guardar.mutate;
  useEffect(() => {
    if (!borrador || version === 0) return;
    const t = setTimeout(() => guardarRef.current(), 1500);
    return () => clearTimeout(t);
  }, [version, borrador]);

  const emitir = useMutation({
    mutationFn: async () => {
      await documentosService.guardar(doc.id, {
        titulo: titulo.trim() || doc.titulo,
        contenido: contenido.current,
        firmas,
        oficinas,
      });
      return documentosService.emitir(doc.id);
    },
    onSuccess: (d) => {
      qc.setQueryData(documentosService.keys.uno(doc.id), d);
      void qc.invalidateQueries({ queryKey: documentosService.keys.all });
      setConfirmar(false);
      toast.success(`Documento emitido: ${d.folio}`);
    },
    onError: (e) => {
      setConfirmar(false);
      toast.error(mensajeDeError(e));
    },
  });

  const corregir = useMutation({
    mutationFn: () => documentosService.corregir(doc.id, { motivo }),
    onSuccess: (d) => {
      void qc.invalidateQueries({ queryKey: documentosService.keys.all });
      navigate(`/documentos/${d.id}`);
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  const [abriendo, setAbriendo] = useState(false);
  const verPdf = async () => {
    const ventana = window.open('', '_blank');
    setAbriendo(true);
    try {
      await documentosService.abrirPdf(doc, ventana);
    } catch (e) {
      toast.error(mensajeDeError(e));
    } finally {
      setAbriendo(false);
    }
  };

  const cambiarFirma = (i: number, c: Partial<FirmaDocumento>) => {
    setFirmas((f) => f.map((x, k) => (k === i ? { ...x, ...c } : x)));
    marcar();
  };
  const otra = oficinas.otra ?? { lugar: '', direccion1: '', direccion2: '', telefono: '' };
  const cambiarOficinas = (modo: ModoOficina, o = otra) => {
    setOficinas({ modo, ...(modo === 'otra' ? { otra: o } : {}) });
    marcar();
  };
  const faltaDireccion = oficinas.modo === 'otra' && (!otra.lugar.trim() || !otra.direccion1.trim());

  return (
    <>
      <Link
        to="/documentos"
        className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="size-4" /> Documentos
      </Link>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold text-slate-900 md:text-2xl">{TIPO_DOCUMENTO_LABEL[doc.tipo]}</h1>
          <Badge tone={doc.estado === 'emitido' ? 'success' : 'warning'}>
            {doc.estado === 'emitido' ? doc.folio : 'Borrador'}
          </Badge>
          {borrador && (
            <span className="text-xs text-slate-500" role="status">
              {AVISO_GUARDADO[estado]}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {borrador && (
            <>
              <Button
                variant="secondary"
                icon={<Save className="size-4" />}
                loading={guardar.isPending}
                onClick={() => guardar.mutate()}
              >
                Guardar
              </Button>
              {puedeEmitir && (
                <Button
                  icon={<SendHorizontal className="size-4" />}
                  disabled={faltaDireccion}
                  onClick={() => {
                    setHuecosPendientes(contarHuecos(contenido.current));
                    setConfirmar(true);
                  }}
                >
                  Emitir
                </Button>
              )}
            </>
          )}
          {doc.estado === 'emitido' && (
            <>
              <Button icon={<FileText className="size-4" />} loading={abriendo} onClick={() => void verPdf()}>
                Ver PDF
              </Button>
              {puedeEmitir && !doc.reemplazadoPor && (
                <Button
                  variant="secondary"
                  icon={<FilePen className="size-4" />}
                  onClick={() => setCorrigiendo(true)}
                >
                  Corregir
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {doc.reemplazadoPor && (
        <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Este documento fue sustituido por{' '}
          <Link className="font-semibold underline" to={`/documentos/${doc.reemplazadoPor.id}`}>
            {doc.reemplazadoPor.folio}
          </Link>
          .
        </p>
      )}
      {doc.estado === 'borrador' && doc.reemplaza && (
        <p className="mb-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">
          Corrección de {doc.reemplaza.folio}. Motivo: {doc.motivoCorreccion}. Al emitirla, sustituye a ese
          folio.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-3">
          {borrador && editor && <BarraFormato editor={editor} />}
          <HojaMembrete oficinas={oficinas} folio={doc.folio}>
            <EditorContent editor={editor} />
            <FirmasHoja firmas={firmas} />
          </HojaMembrete>
          <p className="text-center text-xs text-slate-500">
            {borrador
              ? 'Escribe directo sobre la hoja. El membrete, la marca de agua y el pie son fijos.'
              : 'Documento emitido: ya no se edita.'}
          </p>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Documento" />
            <CardBody className="space-y-3">
              <FormField label="Título interno" hint="Solo para encontrarlo en la lista; no sale en la hoja.">
                <Input
                  value={titulo}
                  maxLength={120}
                  disabled={!borrador}
                  onChange={(e) => {
                    setTitulo(e.target.value);
                    marcar();
                  }}
                />
              </FormField>
              {doc.estado === 'emitido' && (
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Folio</dt>
                    <dd className="font-mono font-semibold">{doc.folio}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Código</dt>
                    <dd className="font-mono">{doc.codigo}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Emitió</dt>
                    <dd>{doc.emitidoPor ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Fecha</dt>
                    <dd>{doc.emitidoEn ? formatFechaHora(doc.emitidoEn) : '—'}</dd>
                  </div>
                  {doc.reemplaza && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Reemplaza</dt>
                      <dd className="font-mono">{doc.reemplaza.folio}</dd>
                    </div>
                  )}
                </dl>
              )}
            </CardBody>
          </Card>

          {doc.tipo === 'incidencia' && (borrador || doc.anexo) && (
            <Card>
              <CardHeader title="Reporte de asistencia anexo" />
              <CardBody className="space-y-2">
                {doc.anexo ? (
                  <p className="text-sm text-slate-700">
                    Al final del PDF va el reporte oficial <span className="font-mono font-semibold">{doc.anexo.folio}</span>, con su propio QR.
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">Anexa al final del PDF el reporte oficial de un guardia o de un sitio. Queda congelado con el informe.</p>
                )}
                {borrador && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setAnexando(true)} disabled={anexar.isPending}>
                      {doc.anexo ? 'Cambiar reporte' : 'Anexar reporte de asistencia'}
                    </Button>
                    {doc.anexo && (
                      <Button variant="secondary" onClick={() => anexar.mutate(null)} loading={anexar.isPending}>
                        Quitar
                      </Button>
                    )}
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Oficina en el pie" />
            <CardBody className="space-y-2">
              {MODOS_OFICINA.map((m) => (
                <label key={m} className="flex items-center gap-2 text-sm text-slate-800">
                  <input
                    type="radio"
                    name="oficina"
                    disabled={!borrador}
                    checked={oficinas.modo === m}
                    onChange={() => cambiarOficinas(m)}
                  />
                  {MODO_OFICINA_LABEL[m]}
                </label>
              ))}
              {oficinas.modo === 'otra' && (
                <div className="space-y-2 pt-1">
                  <Input
                    aria-label="Lugar"
                    placeholder="Lugar (ej. Oficina Centro)"
                    value={otra.lugar}
                    maxLength={40}
                    disabled={!borrador}
                    onChange={(e) => cambiarOficinas('otra', { ...otra, lugar: e.target.value })}
                  />
                  <Input
                    aria-label="Dirección, primer renglón"
                    placeholder="Calle, número y colonia"
                    value={otra.direccion1}
                    maxLength={80}
                    disabled={!borrador}
                    onChange={(e) => cambiarOficinas('otra', { ...otra, direccion1: e.target.value })}
                  />
                  <Input
                    aria-label="Dirección, segundo renglón"
                    placeholder="Ciudad, estado y C.P."
                    value={otra.direccion2}
                    maxLength={80}
                    disabled={!borrador}
                    onChange={(e) => cambiarOficinas('otra', { ...otra, direccion2: e.target.value })}
                  />
                  <Input
                    aria-label="Teléfono"
                    placeholder="Teléfono (opcional)"
                    value={otra.telefono}
                    maxLength={30}
                    disabled={!borrador}
                    onChange={(e) => cambiarOficinas('otra', { ...otra, telefono: e.target.value })}
                  />
                  {faltaDireccion && (
                    <p className="text-xs text-red-600">Escribe el lugar y la dirección para poder emitir.</p>
                  )}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Firmas" />
            <CardBody className="space-y-2">
              {firmas.length === 0 && (
                <p className="text-sm text-slate-500">Sin firmas: la hoja sale sin espacio para firmar.</p>
              )}
              {firmas.map((f, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div className="grid min-w-0 flex-1 grid-cols-1 gap-1.5">
                    <Input
                      aria-label={`Cargo de la firma ${i + 1}`}
                      placeholder="Cargo (ej. Supervisor)"
                      value={f.rol}
                      maxLength={40}
                      disabled={!borrador}
                      onChange={(e) => cambiarFirma(i, { rol: e.target.value })}
                    />
                    <Input
                      aria-label={`Leyenda de la firma ${i + 1}`}
                      placeholder="Leyenda (ej. Revisó)"
                      value={f.leyenda}
                      maxLength={40}
                      disabled={!borrador}
                      onChange={(e) => cambiarFirma(i, { leyenda: e.target.value })}
                    />
                  </div>
                  {borrador && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Quitar la firma ${i + 1}`}
                      icon={<Trash2 className="size-4" />}
                      onClick={() => {
                        setFirmas((l) => l.filter((_, k) => k !== i));
                        marcar();
                      }}
                    />
                  )}
                </div>
              ))}
              {borrador && firmas.length < MAX_FIRMAS && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Plus className="size-4" />}
                  onClick={() => {
                    setFirmas((l) => [...l, { rol: '', leyenda: '' }]);
                    marcar();
                  }}
                >
                  Agregar firma
                </Button>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {anexando && <NuevoInformeModal sinExcel alAnexar={(i) => anexar.mutate(i.id)} onClose={() => setAnexando(false)} />}
      <ConfirmDialog
        open={confirmar}
        title="¿Emitir este documento?"
        description={`${
          huecosPendientes > 0
            ? `Todavía quedan ${huecosPendientes} ${huecosPendientes === 1 ? 'dato por llenar' : 'datos por llenar'} (los resaltados en amarillo). `
            : ''
        }Se le asigna folio y código de verificación y ya no se podrá editar. Para corregirlo se emite otro con el motivo.`}
        confirmLabel="Emitir"
        loading={emitir.isPending}
        onConfirm={() => emitir.mutate()}
        onCancel={() => setConfirmar(false)}
      />
      <Modal
        open={corrigiendo}
        onClose={() => setCorrigiendo(false)}
        title="Corregir documento"
        description={`Se abre un borrador copiado de ${doc.folio}. Al emitirlo, sustituye a este folio.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCorrigiendo(false)}>
              Cancelar
            </Button>
            <Button
              loading={corregir.isPending}
              disabled={motivo.trim().length < 5}
              onClick={() => corregir.mutate()}
            >
              Crear corrección
            </Button>
          </>
        }
      >
        <FormField label="Motivo de la corrección" required>
          <Textarea rows={3} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </FormField>
      </Modal>
    </>
  );
}

/** Editor de un documento membretado (A-91): se escribe directo sobre la hoja. */
export function DocumentoPage() {
  const id = Number(useParams().id);
  const q = useQuery({
    queryKey: documentosService.keys.uno(id),
    queryFn: () => documentosService.obtener(id),
    enabled: Number.isInteger(id),
  });
  if (q.isPending) {
    return (
      <div className="flex justify-center py-16 text-brand-600">
        <Spinner className="size-7" />
      </div>
    );
  }
  if (q.isError || !q.data) {
    const noExiste = q.error instanceof ApiError && q.error.status === 404;
    return (
      <p className="py-10 text-center text-slate-600">
        {noExiste ? 'No se encontró el documento.' : 'No se pudo cargar el documento.'}
      </p>
    );
  }
  // `key` reinicia el editor al pasar de borrador a emitido o al abrir otro documento.
  return <Editor key={`${q.data.id}-${q.data.estado}`} doc={q.data} />;
}
