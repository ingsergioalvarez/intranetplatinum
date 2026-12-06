import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Eye, MapPin, ScanFace, Search, UserRoundCog } from 'lucide-react';
import {
  ALERTA_ROSTRO_LABEL,
  ROL_DESCRIPCIONES,
  TIPOS_ALERTA_ROSTRO,
  TIPO_MARCACION_LABEL,
  type AlertaRostroChecada,
  type AlertaRostroPersona,
  type Rol,
  type TipoAlertaRostro,
  type Usuario,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Select, Spinner, VisorFotos, cn, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { formatFechaHora } from '../../core/format/fechas';
import { useDebounced } from '../../core/hooks/useDebounced';
import { asistenciaService } from '../asistencia/asistencia.service';
import { Chips } from '../asistencia/BitacoraGuardia';
import { ROLES_CON_ROSTRO } from '../usuarios/rolesConRostro';
import { UsuarioModal } from '../usuarios/UsuarioModal';
import { usuariosService } from '../usuarios/usuarios.service';
import { alertasRostroService } from './alertasRostro.service';

const opcionesRol = [{ value: '', label: 'Rol: todos' }, ...ROLES_CON_ROSTRO.map((r) => ({ value: r, label: ROL_DESCRIPCIONES[r as Rol] }))];

/** Qué tan seria es cada alerta (para el color de su etiqueta). */
const TONO: Record<TipoAlertaRostro, 'warning' | 'danger'> = { rostro_no_coincide: 'warning', posible_pantalla: 'danger' };

function Foto({ foto, className }: { foto: string | null; className?: string }) {
  return foto ? (
    <img src={foto} alt="" className={cn('shrink-0 -scale-x-100 rounded-full object-cover ring-1 ring-slate-200', className)} />
  ) : (
    <div className={cn('grid shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 ring-1 ring-slate-200', className)}>
      <ScanFace className="size-1/2" aria-hidden />
    </div>
  );
}

/**
 * Alertas de rostro (A-195): las personas con checadas que pasaron con «Verificación baja» o «Posible pantalla» y nadie ha revisado
 * (últimos 30 días). Lista a la izquierda y, al elegir a una persona, sus checadas con foto a la derecha (en celular son dos
 * pantallas). RH las compara con el registro, las marca como revisadas o le actualiza el registro.
 */
export function AlertasRostroPage() {
  const { id } = useParams();
  const elegido = id ? Number(id) : null;
  const [tipo, setTipo] = useState<TipoAlertaRostro | null>(null);
  const [rol, setRol] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const q = useDebounced(busqueda.trim());
  const query = { tipo: tipo ?? undefined, rol: rol || undefined, q: q || undefined };

  const lista = useQuery({
    queryKey: alertasRostroService.keys.lista(query),
    queryFn: () => alertasRostroService.lista(query),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  return (
    <>
      {/* En celular, con una persona abierta, el encabezado sobra: arriba va el «volver» a la lista. */}
      <div className={cn(elegido !== null && 'hidden lg:block')}>
        <PageHeader title="Alertas de rostro" subtitle={`Checadas que pasaron con duda, de los últimos ${lista.data?.dias ?? 30} días y sin revisar`} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(320px,400px)_1fr]">
        <div className={cn('min-w-0 space-y-3', elegido !== null && 'hidden lg:block')}>
          <Chips
            label="Tipo de alerta"
            todas="Todas"
            opciones={TIPOS_ALERTA_ROSTRO.map((t) => [t, ALERTA_ROSTRO_LABEL[t]] as const)}
            valor={tipo}
            onChange={setTipo}
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_180px] lg:grid-cols-1 xl:grid-cols-[1fr_180px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input type="search" placeholder="Buscar persona" aria-label="Buscar persona" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="pl-9" />
            </div>
            <Select aria-label="Filtrar por rol" options={opcionesRol} value={rol} onChange={(e) => setRol(e.target.value)} />
          </div>

          {lista.isPending ? (
            <div className="flex justify-center py-12 text-brand-600">
              <Spinner className="size-7" />
            </div>
          ) : lista.isError ? (
            <EmptyState title="No se pudieron cargar las alertas" description="Revisa tu conexión." />
          ) : lista.data.items.length === 0 ? (
            <EmptyState
              icon={<Eye className="size-10" />}
              title={lista.data.personas === 0 ? 'Sin alertas por revisar' : 'Sin resultados'}
              description={lista.data.personas === 0 ? 'Cuando una checada pase con duda, la persona aparecerá aquí.' : 'Prueba con otros filtros.'}
            />
          ) : (
            <Card>
              <ul className="divide-y divide-slate-100">
                {lista.data.items.map((i) => (
                  <FilaPersona key={i.usuario.id} i={i} activa={elegido === i.usuario.id} />
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className={cn('min-w-0', elegido === null && 'hidden lg:block')}>
          {elegido === null ? (
            <Card className="hidden lg:block">
              <EmptyState icon={<Eye className="size-10" />} title="Elige una persona" description="Verás sus checadas con foto y podrás revisarlas." />
            </Card>
          ) : (
            <DetallePersona key={elegido} id={elegido} />
          )}
        </div>
      </div>
    </>
  );
}

function FilaPersona({ i, activa }: { i: AlertaRostroPersona; activa: boolean }) {
  return (
    <li>
      <Link
        to={`/alertas-rostro/${i.usuario.id}`}
        aria-label={`Ver las alertas de ${i.usuario.nombre}`}
        className={cn('flex items-start gap-3 px-3 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand-600', activa && 'bg-brand-50 hover:bg-brand-50')}
      >
        <Foto foto={i.usuario.foto} className="size-11" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{i.usuario.nombre}</p>
          <p className="truncate text-xs text-slate-600">{ROL_DESCRIPCIONES[i.usuario.rol as Rol] ?? i.usuario.rol}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {i.total} {i.total === 1 ? 'alerta' : 'alertas'} · última {formatFechaHora(i.ultima)}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {TIPOS_ALERTA_ROSTRO.filter((t) => i.porTipo[t] > 0).map((t) => (
              <Badge key={t} tone={TONO[t]}>
                {ALERTA_ROSTRO_LABEL[t]} ×{i.porTipo[t]}
              </Badge>
            ))}
          </div>
        </div>
      </Link>
    </li>
  );
}

function TarjetaChecada({ c, nombre, onVer }: { c: AlertaRostroChecada; nombre: string; onVer: () => void }) {
  return (
    <li className="overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
      {c.foto ? (
        <button type="button" onClick={onVer} aria-label={`Ver la foto de ${nombre}, ${formatFechaHora(c.registradaEn)}`} className="block w-full">
          <img src={c.foto} alt="" className="aspect-[3/4] w-full -scale-x-100 object-cover" />
        </button>
      ) : (
        <div className="grid aspect-[3/4] w-full place-items-center bg-slate-100 text-slate-400">
          <ScanFace className="size-10" aria-hidden />
        </div>
      )}
      <div className="space-y-1.5 p-2.5">
        <p className="text-sm font-semibold text-slate-900">
          {TIPO_MARCACION_LABEL[c.tipo]} · {formatFechaHora(c.registradaEn)}
        </p>
        {c.lugar && (
          <p className="flex items-center gap-1 text-xs text-slate-600">
            <MapPin className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{c.lugar}</span>
          </p>
        )}
        <div className="flex flex-wrap gap-1.5">
          {c.alertas.map((a) => (
            <Badge key={a} tone={TONO[a]}>
              {ALERTA_ROSTRO_LABEL[a]}
            </Badge>
          ))}
        </div>
        {c.puntaje !== null && <p className="text-xs text-slate-500">Puntaje del detector: {c.puntaje.toFixed(2)}</p>}
      </div>
    </li>
  );
}

function DetallePersona({ id }: { id: number }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [viendo, setViendo] = useState<number | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [abriendo, setAbriendo] = useState(false);
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  const detalle = useQuery({ queryKey: alertasRostroService.keys.detalle(id), queryFn: () => alertasRostroService.detalle(id) });
  // El registro de la persona, para comparar con las fotos de sus checadas. Si no se puede cargar, solo no se muestra.
  const registro = useQuery({ queryKey: asistenciaService.keys.rostro(id), queryFn: () => asistenciaService.rostro(id), retry: false });

  const revisar = useMutation({
    mutationFn: () => alertasRostroService.revisar(id),
    onSuccess: () => {
      toast.success('Alertas marcadas como revisadas');
      setConfirmando(false);
      void queryClient.invalidateQueries({ queryKey: alertasRostroService.keys.all });
      navigate('/alertas-rostro');
    },
    onError: (e) => {
      setConfirmando(false);
      toast.error(mensajeDeError(e));
    },
  });

  const abrirRegistro = async () => {
    setAbriendo(true);
    try {
      setUsuario(await usuariosService.get(id));
    } catch (e) {
      toast.error(mensajeDeError(e));
    } finally {
      setAbriendo(false);
    }
  };

  if (detalle.isPending) {
    return (
      <div className="flex justify-center py-12 text-brand-600">
        <Spinner className="size-7" />
      </div>
    );
  }
  if (detalle.isError) {
    return (
      <Card>
        <EmptyState title="No se pudo cargar a la persona" description="Revisa tu conexión o vuelve a la lista." />
      </Card>
    );
  }

  const d = detalle.data;
  const fotosChecadas = d.checadas.flatMap((c) => (c.foto ? [{ url: c.foto, titulo: `${d.usuario.nombre} · ${TIPO_MARCACION_LABEL[c.tipo]} · ${formatFechaHora(c.registradaEn)}` }] : []));
  const indiceFoto = (c: AlertaRostroChecada) => fotosChecadas.findIndex((f) => f.url === c.foto);

  return (
    <div className="space-y-4">
      <Link to="/alertas-rostro" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800 lg:hidden">
        <ArrowLeft className="size-4" /> Alertas de rostro
      </Link>

      <Card>
        <div className="flex items-center gap-3 p-4">
          <Foto foto={d.usuario.foto} className="size-14" />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900">{d.usuario.nombre}</h2>
            <p className="text-sm text-slate-600">{ROL_DESCRIPCIONES[d.usuario.rol as Rol] ?? d.usuario.rol}</p>
            <p className="text-sm text-slate-500">
              {d.checadas.length === 0 ? 'Sin alertas por revisar' : `${d.checadas.length} ${d.checadas.length === 1 ? 'checada con alerta' : 'checadas con alerta'} sin revisar`}
            </p>
          </div>
        </div>
        {d.revisadaEn && (
          <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
            Última revisión: {d.revisadaPor ?? 'alguien'} · {formatFechaHora(d.revisadaEn)}
          </p>
        )}
      </Card>

      {registro.data && registro.data.fotos.length > 0 && (
        <Card>
          <div className="space-y-2 p-4">
            <h3 className="text-sm font-semibold text-slate-800">Su registro</h3>
            <ul className="grid grid-cols-5 gap-1.5" aria-label="Fotos del registro">
              {registro.data.fotos.map((url, i) => (
                <li key={url}>
                  <img src={url} alt={`Foto ${i + 1} del registro`} className="aspect-[3/4] w-full -scale-x-100 rounded-lg object-cover ring-1 ring-slate-200" />
                </li>
              ))}
            </ul>
          </div>
        </Card>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">Checadas con alerta</h3>
        {d.checadas.length === 0 ? (
          <Card>
            <EmptyState icon={<Eye className="size-10" />} title="Todo revisado" description="Si vuelve a haber una alerta con esta persona, aparecerá aquí." />
          </Card>
        ) : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {d.checadas.map((c) => (
              <TarjetaChecada key={c.id} c={c} nombre={d.usuario.nombre} onVer={() => setViendo(indiceFoto(c))} />
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button className="sm:flex-1" disabled={d.checadas.length === 0} icon={<Eye className="size-4" />} onClick={() => setConfirmando(true)}>
          Marcar revisadas
        </Button>
        <Button variant="secondary" className="sm:flex-1" loading={abriendo} icon={<UserRoundCog className="size-4" />} onClick={() => void abrirRegistro()}>
          Actualizar su registro
        </Button>
      </div>

      <VisorFotos fotos={fotosChecadas} indice={viendo !== null && viendo >= 0 ? viendo : null} onClose={() => setViendo(null)} espejo />
      <ConfirmDialog
        open={confirmando}
        title={`¿Marcar revisadas las alertas de ${d.usuario.nombre}?`}
        description="Quedará registrado quién las revisó y cuándo. Si vuelve a haber una alerta nueva, aparecerá otra vez."
        confirmLabel="Marcar revisadas"
        loading={revisar.isPending}
        onConfirm={() => revisar.mutate()}
        onCancel={() => setConfirmando(false)}
      />
      {usuario && <UsuarioModal key={usuario.id} usuario={usuario} pestanaInicial="rostro" onClose={() => setUsuario(null)} onPasswordTemporal={() => undefined} />}
    </div>
  );
}
