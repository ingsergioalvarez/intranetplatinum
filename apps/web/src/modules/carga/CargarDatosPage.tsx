import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, CircleCheck, Download, FileSpreadsheet, TriangleAlert, Upload } from 'lucide-react';
import {
  COLUMNAS_CARGA,
  HOJAS_CARGA,
  HOJA_CARGA_NOMBRE,
  type DatosCarga,
  type HojaCarga,
  type ResultadoCarga,
  type ValidacionCarga,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Button, Card, Checkbox, ConfirmDialog, Select, Spinner, cn, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { useAuthStore } from '../../core/auth/authStore';
import { useDebounced } from '../../core/hooks/useDebounced';
import { usuariosService } from '../usuarios/usuarios.service';
import { cargaService, descargarArchivo } from './carga.service';
import { DetalleCarga, TablaCarga, type CeldaCarga } from './TablaCarga';

type Paso = 'subir' | 'revisar' | 'resultado';

const NOMBRE_CORTO: Record<HojaCarga, string> = {
  clientes: 'Clientes',
  supervisores: 'Administradores y supervisores',
  sitios: 'Sitios',
  guardias: 'Guardias',
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Cargar datos (A-126): sube el Excel de carga, lo muestra como tabla por hojas con el estado de cada fila, se corrige ahí
 * mismo (se revisa de nuevo al momento) y crea solo lo válido. Solo el super administrador.
 */
export function CargarDatosPage() {
  const qc = useQueryClient();
  const yo = useAuthStore((s) => s.user);
  const [paso, setPaso] = useState<Paso>('subir');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [administradorId, setAdministradorId] = useState('');
  const [datos, setDatos] = useState<DatosCarga | null>(null);
  const [validacion, setValidacion] = useState<ValidacionCarga | null>(null);
  const [hoja, setHoja] = useState<HojaCarga>('clientes');
  const [soloErrores, setSoloErrores] = useState(false);
  const [seleccion, setSeleccion] = useState<CeldaCarga | null>(null);
  const [enfocar, setEnfocar] = useState<(CeldaCarga & { n: number }) | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoCarga | null>(null);
  const [bajandoErrores, setBajandoErrores] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  // Administrador dueño de todo lo que se cargue.
  const admins = useQuery({
    queryKey: ['carga', 'administradores'],
    queryFn: () => usuariosService.list({ rol: 'admin', estado: 'activos', page: 1, limit: 100 }),
  });
  useEffect(() => {
    if (administradorId || !admins.data) return;
    const items = admins.data.items;
    setAdministradorId(String((items.find((a) => a.id === yo?.id) ?? items[0])?.id ?? ''));
  }, [admins.data, administradorId, yo?.id]);

  const leer = useMutation({
    mutationFn: () => cargaService.leer(archivo!, Number(administradorId)),
    onSuccess: ({ datos: d, validacion: v }) => {
      ultimoRevisado.current = d;
      setDatos(d);
      setValidacion(v);
      setHoja(HOJAS_CARGA.find((h) => v.resumen[h].error > 0) ?? 'clientes');
      setSoloErrores(false);
      setPaso('revisar');
    },
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  // Cada corrección se revisa de nuevo, un momento después de dejar de escribir.
  const ultimoRevisado = useRef<DatosCarga | null>(null);
  const datosEstables = useDebounced(datos, 500);
  const revisar = useMutation({
    mutationFn: (d: DatosCarga) => cargaService.validar({ administradorId: Number(administradorId), datos: d }),
    onSuccess: (v) => setValidacion(v),
    onError: (e) => toast.error(mensajeDeError(e)),
  });
  useEffect(() => {
    if (paso !== 'revisar' || !datosEstables || datosEstables === ultimoRevisado.current) return;
    ultimoRevisado.current = datosEstables;
    revisar.mutate(datosEstables);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datosEstables, paso]);
  const revisando = revisar.isPending || datos !== datosEstables;

  const cargar = useMutation({
    mutationFn: () => cargaService.cargar({ administradorId: Number(administradorId), datos: datos! }),
    onSuccess: (r) => {
      setConfirmando(false);
      setResultado(r);
      setPaso('resultado');
      void qc.invalidateQueries();
    },
    onError: (e) => {
      setConfirmando(false);
      toast.error(mensajeDeError(e));
    },
  });

  const editar = (h: HojaCarga) => (fila: number, campo: string, valor: string) =>
    setDatos((d) => d && { ...d, [h]: d[h].map((f) => (f.fila === fila ? { ...f, [campo]: valor } : f)) });
  const quitar = (h: HojaCarga) => (fila: number) => setDatos((d) => d && { ...d, [h]: d[h].filter((f) => f.fila !== fila) });

  const reiniciar = () => {
    setSeleccion(null);
    setEnfocar(null);
    setPaso('subir');
    setArchivo(null);
    setDatos(null);
    setValidacion(null);
    setResultado(null);
    ultimoRevisado.current = null;
    if (entrada.current) entrada.current.value = '';
  };

  const cambiarHoja = (h: HojaCarga) => {
    setHoja(h);
    setSeleccion(null);
  };

  /** Las celdas con error de una hoja, en el orden de la tabla. */
  const erroresDe = (h: HojaCarga): CeldaCarga[] => {
    if (!datos || !validacion) return [];
    const primera = COLUMNAS_CARGA[h][0].clave;
    const porFila = new Map(validacion.hojas[h].map((r) => [r.fila, r]));
    const vistas = new Set<string>();
    const celdas: CeldaCarga[] = [];
    for (const f of datos[h]) {
      for (const e of porFila.get(f.fila)?.errores ?? []) {
        const campo = e.campo || primera;
        if (!vistas.has(`${f.fila}:${campo}`)) {
          vistas.add(`${f.fila}:${campo}`);
          celdas.push({ fila: f.fila, campo });
        }
      }
    }
    return celdas;
  };

  /** Salta a la siguiente (o anterior) celda con error; si esta hoja ya no tiene, pasa a la siguiente que sí. */
  const irAError = (dir: 1 | -1) => {
    let h = hoja;
    let lista = erroresDe(h);
    if (lista.length === 0) {
      const i = HOJAS_CARGA.indexOf(hoja);
      const otra = [...HOJAS_CARGA.slice(i + 1), ...HOJAS_CARGA.slice(0, i)].find((x) => erroresDe(x).length > 0);
      if (!otra) return void toast.success('No queda ningún error');
      h = otra;
      lista = erroresDe(h);
      setHoja(h);
    }
    const actual = seleccion && h === hoja ? lista.findIndex((c) => c.fila === seleccion.fila && c.campo === seleccion.campo) : -1;
    const destino = lista[actual === -1 ? (dir === 1 ? 0 : lista.length - 1) : (actual + dir + lista.length) % lista.length];
    setSeleccion(destino);
    setEnfocar({ ...destino, n: Date.now() });
  };

  const total = (estado: 'crear' | 'existe' | 'aviso' | 'error') => (validacion ? HOJAS_CARGA.reduce((s, h) => s + validacion.resumen[h][estado], 0) : 0);

  const bajarErrores = async () => {
    if (!datos) return;
    setBajandoErrores(true);
    try {
      descargarArchivo(await cargaService.errores({ administradorId: Number(administradorId), datos }));
    } catch (e) {
      toast.error(mensajeDeError(e));
    } finally {
      setBajandoErrores(false);
    }
  };

  const adminOpciones = (admins.data?.items ?? []).map((a) => ({ value: String(a.id), label: a.nombre }));
  const nombreAdmin = adminOpciones.find((a) => a.value === administradorId)?.label ?? '';

  return (
    <div>
      <PageHeader title="Cargar datos" subtitle="Clientes, sitios, supervisores y guardias, desde el Excel de carga" />

      {paso === 'subir' && (
        <Card>
          <div className="space-y-5 p-4 md:p-6">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Paso 1 de 3 · Sube el archivo</h2>
              <p className="mt-1 text-sm text-slate-500">Todavía no se guarda nada: primero lo revisas aquí, como tabla, y corriges lo que haga falta.</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input ref={entrada} type="file" accept=".xlsx" className="sr-only" id="archivo-carga" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
              <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => entrada.current?.click()}>
                Elegir archivo…
              </Button>
              <span className="flex items-center gap-1.5 text-sm text-slate-600">
                {archivo ? (
                  <>
                    <FileSpreadsheet className="size-4 text-emerald-600" aria-hidden /> {archivo.name}
                  </>
                ) : (
                  'Ningún archivo elegido (.xlsx)'
                )}
              </span>
            </div>

            <div className="max-w-sm">
              <label htmlFor="admin-carga" className="mb-1.5 block text-sm font-medium text-slate-700">
                Administrador dueño de todo lo que se cargue
              </label>
              <Select id="admin-carga" options={adminOpciones} value={administradorId} onChange={(e) => setAdministradorId(e.target.value)} placeholder={admins.isLoading ? 'Cargando…' : 'Elige al administrador…'} />
            </div>

            <Button onClick={() => leer.mutate()} loading={leer.isPending} disabled={!archivo || !administradorId}>
              Revisar archivo
            </Button>
          </div>
        </Card>
      )}

      {paso === 'revisar' && datos && validacion && (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="space-y-1.5 text-sm">
                <h2 className="font-semibold text-slate-900">Paso 2 de 3 · Revisa y corrige · {archivo?.name}</h2>
                <p className="text-slate-600">
                  Se crearán: {HOJAS_CARGA.map((h) => `${validacion.resumen[h].crear} ${NOMBRE_CORTO[h].toLowerCase()}`).join(' · ')}
                </p>
                <p className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{plural(total('existe'), 'ya existe', 'ya existen')}</Badge>
                  {total('aviso') > 0 && <Badge tone="warning">{plural(total('aviso'), 'se omite', 'se omiten')}</Badge>}
                  <Badge tone={total('error') ? 'danger' : 'success'}>{total('error') ? plural(total('error'), 'fila con error', 'filas con error') : 'Sin errores'}</Badge>
                  <span className="text-slate-500">Dueño: {nombreAdmin}</span>
                  {revisando && (
                    <span className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Spinner className="size-3.5" /> Revisando…
                    </span>
                  )}
                </p>
              </div>
              <Button variant="secondary" onClick={reiniciar}>
                Subir otro archivo
              </Button>
            </div>

          </Card>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="tablist" aria-label="Hojas del archivo" className="flex flex-wrap gap-1">
                {HOJAS_CARGA.map((h) => {
                  const errores = validacion.resumen[h].error;
                  return (
                    <button
                      key={h}
                      type="button"
                      role="tab"
                      aria-selected={hoja === h}
                      onClick={() => cambiarHoja(h)}
                      className={cn(
                        'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium',
                        hoja === h ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
                      )}
                    >
                      {HOJA_CARGA_NOMBRE[h]} <span className="opacity-75">{datos[h].length}</span>
                      {errores > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-red-600 px-1.5 text-xs text-white">
                          <TriangleAlert className="size-3" aria-hidden /> {errores}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" icon={<ChevronLeft className="size-4" />} onClick={() => irAError(-1)} disabled={total('error') === 0}>
                  Error anterior
                </Button>
                <Button variant="secondary" size="sm" onClick={() => irAError(1)} disabled={total('error') === 0}>
                  Siguiente error <ChevronRight className="size-4" />
                </Button>
                <Checkbox label="Solo con error" checked={soloErrores} onChange={(e) => setSoloErrores(e.target.checked)} />
              </div>
            </div>

            <TablaCarga
              hoja={hoja}
              filas={datos[hoja]}
              resultados={validacion.hojas[hoja]}
              soloErrores={soloErrores}
              seleccion={seleccion}
              enfocar={enfocar}
              onSeleccionar={setSeleccion}
              onEditar={editar(hoja)}
              onQuitar={quitar(hoja)}
            />
            <DetalleCarga
              hoja={hoja}
              seleccion={seleccion && datos[hoja].some((f) => f.fila === seleccion.fila) ? seleccion : null}
              resultado={seleccion ? validacion.hojas[hoja].find((r) => r.fila === seleccion.fila) : undefined}
              onEditar={editar(hoja)}
            />
          </div>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="text-sm text-slate-600">
                <h2 className="font-semibold text-slate-900">Paso 3 de 3 · Cargar</h2>
                {total('error') > 0 ? (
                  <p className="text-red-700">{plural(total('error'), 'fila con error no se cargará', 'filas con error no se cargarán')}; lo demás sí.</p>
                ) : (
                  <p>Todo lo que dice «Se crea» se guardará. Lo que ya existe se salta.</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {total('error') > 0 && (
                  <Button variant="secondary" icon={<Download className="size-4" />} loading={bajandoErrores} onClick={() => void bajarErrores()}>
                    Descargar filas con error
                  </Button>
                )}
                <Button onClick={() => setConfirmando(true)} disabled={revisando || total('crear') === 0}>
                  Cargar {plural(total('crear'), 'fila válida', 'filas válidas')}
                </Button>
              </div>
            </div>
          </Card>

          <ConfirmDialog
            open={confirmando}
            title="Cargar los datos"
            description={
              <>
                Se crearán {HOJAS_CARGA.map((h) => `${validacion.resumen[h].crear} ${NOMBRE_CORTO[h].toLowerCase()}`).join(', ')}, a nombre de {nombreAdmin}. Los clientes quedan sin acceso a la intranet, los sitios con su puesto sin horario y los guardias sin turno. Después se descargan las contraseñas temporales, una sola vez.
              </>
            }
            confirmLabel="Cargar"
            loading={cargar.isPending}
            onConfirm={() => cargar.mutate()}
            onCancel={() => setConfirmando(false)}
          />
        </div>
      )}

      {paso === 'resultado' && resultado && (
        <Card>
          <div className="space-y-5 p-4 md:p-6">
            <div className="flex items-start gap-3">
              <CircleCheck className="mt-0.5 size-6 shrink-0 text-emerald-600" aria-hidden />
              <div>
                <h2 className="text-base font-semibold text-slate-900">Listo</h2>
                <p className="text-sm text-slate-600">
                  Se crearon {HOJAS_CARGA.map((h) => `${resultado.creados[h]} ${NOMBRE_CORTO[h].toLowerCase()}`).join(' · ')}.
                </p>
              </div>
            </div>

            {resultado.credenciales && (
              <div className="rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200 ring-inset">
                <p className="text-sm font-medium text-amber-900">Contraseñas temporales: se descargan una sola vez.</p>
                <p className="mt-0.5 text-sm text-amber-800">El archivo trae el correo y la contraseña de cada persona nueva; cada quien la cambia al entrar. Guárdalo en un lugar seguro.</p>
                <Button className="mt-3" icon={<Download className="size-4" />} onClick={() => descargarArchivo(resultado.credenciales!)}>
                  Descargar credenciales
                </Button>
              </div>
            )}

            {resultado.fallidos.length > 0 && (
              <div className="rounded-lg bg-red-50 p-3 ring-1 ring-red-200 ring-inset">
                <p className="text-sm font-medium text-red-900">{plural(resultado.fallidos.length, 'fila no se pudo crear', 'filas no se pudieron crear')}</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-red-800">
                  {resultado.fallidos.map((f, i) => (
                    <li key={i}>
                      {HOJA_CARGA_NOMBRE[f.hoja]}, fila {f.fila}: {f.mensaje}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-sm text-red-800">Vuelve a subir el archivo: lo ya creado se salta y solo se intenta lo que faltó.</p>
              </div>
            )}

            <div className="space-y-1 text-sm text-slate-600">
              <p className="font-medium text-slate-900">Siguiente:</p>
              <ul className="list-disc pl-5">
                <li>El administrador asigna las zonas a los supervisores (Usuarios).</li>
                <li>Los supervisores asignan el turno a sus guardias pendientes (en el sitio, pestaña Cobertura).</li>
                <li>Se capturan los requerimientos de cada sitio (puestos con horario) y se da acceso a los clientes, uno por uno.</li>
              </ul>
            </div>

            <Button variant="secondary" onClick={reiniciar}>
              Cargar otro archivo
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
