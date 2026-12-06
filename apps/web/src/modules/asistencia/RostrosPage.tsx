import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft, LayoutGrid, List, ScanFace, Search, TriangleAlert } from 'lucide-react';
import {
  ESTADOS_ROSTRO_PERSONA,
  ESTADO_ROSTRO_PERSONA_LABEL,
  ROLES,
  ROL_DESCRIPCIONES,
  type EstadoRostroPersona,
  type FilaRostro,
  type Rol,
  type Usuario,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Card, EmptyState, Input, Pagination, Select, Spinner, cn, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { formatFecha } from '../../core/format/fechas';
import { useDebounced } from '../../core/hooks/useDebounced';
import { ROLES_CON_ROSTRO } from '../usuarios/rolesConRostro';
import { UsuarioModal } from '../usuarios/UsuarioModal';
import { usuariosService } from '../usuarios/usuarios.service';
import { asistenciaService } from './asistencia.service';
import { useVolverAsistencia } from './volverAsistencia';

const POR_PAGINA = 24;

type Vista = 'cuadricula' | 'lista';
const CLAVE_VISTA = 'rostros.vista';

/** La última vista elegida; sin elegir, lista en celular (los nombres largos se leen completos) y cuadrícula en escritorio. */
function vistaInicial(): Vista {
  try {
    const v = localStorage.getItem(CLAVE_VISTA);
    if (v === 'lista' || v === 'cuadricula') return v;
  } catch {
    // Sin almacenamiento: se usa la de por omisión.
  }
  return window.matchMedia('(min-width: 768px)').matches ? 'cuadricula' : 'lista';
}

const opcionesRol = [
  { value: '', label: 'Rol: todos' },
  ...ROLES_CON_ROSTRO.map((r) => ({ value: r, label: ROL_DESCRIPCIONES[r as Rol] })),
];

/** Pie de cada tarjeta, según la pestaña: qué más interesa saber de esa persona. */
function Detalle({ f }: { f: FilaRostro }) {
  if (f.estado === 'pendiente') {
    return (
      <>
        {f.registradoEn && <p className="text-xs text-slate-500">Registrado el {formatFecha(f.registradoEn)}</p>}
        {f.parecido && (
          <p className="flex gap-1 rounded bg-amber-50 px-1.5 py-1 text-xs text-amber-800">
            <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
            Se parece a {f.parecido.con} ({f.parecido.coinciden}/{f.parecido.de})
          </p>
        )}
      </>
    );
  }
  if (f.estado === 'aprobado') {
    return <p className="text-xs text-slate-500">{f.revisadoPor ? `Aprobó ${f.revisadoPor}` : 'Aprobado'}{f.revisadoEn && ` · ${formatFecha(f.revisadoEn)}`}</p>;
  }
  if (f.estado === 'rechazado') {
    return <p className="text-xs text-red-700">{f.motivoRechazo ?? 'Rechazado'}</p>;
  }
  return <p className="text-xs text-slate-500">Aún no se registra</p>;
}

/**
 * Pantalla Rostros (A-167): todas las personas que checan con la situación de su rostro, en pestañas (por revisar, aprobados,
 * rechazados, sin rostro) y en cuadrícula de fotos, con filtros de rol y sitio. Al tocar a una persona se abre su perfil en la
 * pestaña Rostro, donde se aprueba, rechaza o registra.
 */
export function RostrosPage() {
  const volver = useVolverAsistencia();
  const [estado, setEstado] = useState<EstadoRostroPersona>('pendiente');
  const [busqueda, setBusqueda] = useState('');
  const [rol, setRol] = useState('');
  const [sitioId, setSitioId] = useState('');
  const [page, setPage] = useState(1);
  const [vista, setVista] = useState<Vista>(vistaInicial);
  const [abriendo, setAbriendo] = useState<number | null>(null);
  const [abierto, setAbierto] = useState<Usuario | null>(null);

  const q = useDebounced(busqueda.trim());
  useEffect(() => setPage(1), [estado, q, rol, sitioId]);

  const params = { estado, page, limit: POR_PAGINA, q: q || undefined, rol: rol || undefined, sitioId: sitioId ? Number(sitioId) : undefined };
  const lista = useQuery({ queryKey: asistenciaService.keys.lista(params), queryFn: () => asistenciaService.listaRostros(params), placeholderData: keepPreviousData });
  const sitios = useQuery({ queryKey: ['sitios', 'opciones'], queryFn: () => usuariosService.sitiosOpciones(), staleTime: 5 * 60_000 });
  const conteos = lista.data?.conteos;

  const elegirVista = (v: Vista) => {
    setVista(v);
    try {
      localStorage.setItem(CLAVE_VISTA, v);
    } catch {
      // Se queda solo en esta sesión.
    }
  };

  const abrir = async (id: number) => {
    setAbriendo(id);
    try {
      setAbierto(await usuariosService.get(id));
    } catch (e) {
      toast.error(mensajeDeError(e));
    } finally {
      setAbriendo(null);
    }
  };

  return (
    <>
      <Link to={volver.to} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> {volver.texto}
      </Link>
      <PageHeader title="Rostros" subtitle="El rostro de quienes checan: revísalo, apruébalo o ve a quién le falta" />

      <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 px-1" role="tablist" aria-label="Estado del rostro">
        {ESTADOS_ROSTRO_PERSONA.map((e) => (
          <button
            key={e}
            type="button"
            role="tab"
            aria-selected={estado === e}
            onClick={() => setEstado(e)}
            className={cn(
              '-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              estado === e ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900',
            )}
          >
            {ESTADO_ROSTRO_PERSONA_LABEL[e]}
            {conteos && (
              <span className={cn('rounded-full px-1.5 text-xs', e === 'pendiente' && conteos[e] > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600')}>{conteos[e]}</span>
            )}
          </button>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_200px_240px_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input type="search" placeholder="Nombre o correo" aria-label="Buscar persona" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="pl-9" />
        </div>
        <Select aria-label="Filtrar por rol" options={opcionesRol} value={rol} onChange={(e) => setRol(e.target.value)} />
        <Select
          aria-label="Filtrar por sitio"
          options={[{ value: '', label: 'Sitio: todos' }, ...(sitios.data ?? []).map((s) => ({ value: String(s.id), label: `${s.nombre} · ${s.cliente}` }))]}
          value={sitioId}
          onChange={(e) => setSitioId(e.target.value)}
        />
        <div className="inline-flex self-stretch overflow-hidden rounded-lg border border-slate-300" role="group" aria-label="Vista">
          {([
            ['cuadricula', 'Cuadrícula', LayoutGrid],
            ['lista', 'Lista', List],
          ] as const).map(([v, nombre, Icono]) => (
            <button
              key={v}
              type="button"
              aria-pressed={vista === v}
              aria-label={`Vista de ${nombre.toLowerCase()}`}
              onClick={() => elegirVista(v)}
              className={cn('flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-sm md:flex-none', vista === v ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-600 hover:bg-slate-50')}
            >
              <Icono className="size-4" aria-hidden />
              <span className="md:hidden">{nombre}</span>
            </button>
          ))}
        </div>
      </div>

      {lista.isPending ? (
        <div className="flex justify-center py-12 text-brand-600">
          <Spinner className="size-7" />
        </div>
      ) : lista.isError ? (
        <EmptyState title="No se pudieron cargar los rostros" description="Revisa tu conexión." />
      ) : lista.data.items.length === 0 ? (
        <EmptyState
          icon={<ScanFace className="size-10" />}
          title={estado === 'pendiente' ? 'Nada por revisar' : 'Sin resultados'}
          description={estado === 'pendiente' ? 'Cuando alguien registre su rostro aparecerá aquí.' : 'Prueba con otra pestaña o con otros filtros.'}
        />
      ) : (
        <Card>
          {vista === 'lista' ? (
            <ul className="divide-y divide-slate-100">
              {lista.data.items.map((f) => (
                <li key={f.usuario.id}>
                  <button
                    type="button"
                    onClick={() => void abrir(f.usuario.id)}
                    disabled={abriendo !== null}
                    aria-label={`Abrir el perfil de ${f.usuario.nombre}`}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-60"
                  >
                    {f.foto ? (
                      <img src={f.foto} alt="" className="size-12 shrink-0 -scale-x-100 rounded-full object-cover ring-1 ring-slate-200" />
                    ) : (
                      <div className="grid size-12 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 ring-1 ring-slate-200">
                        <ScanFace className="size-6" aria-hidden />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">{f.usuario.nombre}</p>
                      <p className="text-xs text-slate-600">
                        {ROL_DESCRIPCIONES[f.usuario.rol as Rol] ?? f.usuario.rol}
                        {f.usuario.sitio && ` · ${f.usuario.sitio}`}
                      </p>
                    </div>
                    <div className="hidden max-w-[45%] shrink-0 space-y-1 text-right md:block">
                      <Detalle f={f} />
                    </div>
                  </button>
                  <div className="space-y-1 px-3 pb-2.5 pl-[4.5rem] md:hidden empty:hidden">
                    <Detalle f={f} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
          <ul className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {lista.data.items.map((f) => (
              <li key={f.usuario.id}>
                <button
                  type="button"
                  onClick={() => void abrir(f.usuario.id)}
                  disabled={abriendo !== null}
                  aria-label={`Abrir el perfil de ${f.usuario.nombre}`}
                  className="block w-full space-y-1.5 rounded-lg p-1.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-60"
                >
                  {f.foto ? (
                    <img src={f.foto} alt="" className="aspect-square w-full -scale-x-100 rounded-lg object-cover ring-1 ring-slate-200" />
                  ) : (
                    <div className="grid aspect-square w-full place-items-center rounded-lg bg-slate-100 text-slate-400 ring-1 ring-slate-200">
                      <ScanFace className="size-10" aria-hidden />
                    </div>
                  )}
                  <p className="truncate text-sm font-semibold text-slate-900">{f.usuario.nombre}</p>
                  <p className="truncate text-xs text-slate-600">
                    {ROL_DESCRIPCIONES[f.usuario.rol as Rol] ?? f.usuario.rol}
                    {f.usuario.rol === ROLES.GUARDIA && f.usuario.sitio && ` · ${f.usuario.sitio}`}
                  </p>
                  <Detalle f={f} />
                </button>
              </li>
            ))}
          </ul>
          )}
          <Pagination page={page} limit={POR_PAGINA} total={lista.data.total} onPageChange={setPage} />
        </Card>
      )}

      {abierto && <UsuarioModal key={abierto.id} usuario={abierto} pestanaInicial="rostro" onClose={() => setAbierto(null)} onPasswordTemporal={() => undefined} />}
    </>
  );
}
