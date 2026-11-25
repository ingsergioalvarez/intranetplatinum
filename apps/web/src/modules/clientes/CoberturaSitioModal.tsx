import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarX, Clock, Plus, Trash2 } from 'lucide-react';
import {
  ESTADO_PUESTO_LABEL,
  ROLES,
  esUnoYUno,
  horaLegible,
  letraDia,
  patronDe,
  sumarDiasFecha,
  textoDias,
  textoVentana,
  trabajaEl,
  type Asignacion,
  type EstadoPuesto,
  type Puesto,
  type Sitio,
  type TurnoCatalogo,
} from '@platinum/shared';
import { mensajeDeError } from '../../core/api';
import { useAuthStore } from '../../core/auth/authStore';
import { formatFecha, hoyLocal } from '../../core/format/fechas';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
  Select,
  Spinner,
  cn,
  toast,
  type BadgeTone,
} from '../../components/ui';
import { TurnoModal } from '../catalogos/TurnoModal';
import { textoHorario } from '../catalogos/turnos.texto';
import { turnosService } from '../catalogos/turnos.service';
import { gruposService } from '../grupos/grupos.service';
import { coberturaService } from '../cobertura/cobertura.service';
import { AsignarTurnoModal, Avatar } from './AsignarTurnoModal';
import { clientesService, sitiosService } from './clientes.service';
import { CoberturasDelSitio } from './CoberturasDelSitio';
import { DiaPuestoModal } from './DiaPuestoModal';
import { EnviarCubrirModal } from './EnviarCubrirModal';
import { ResumenPersonas } from './ResumenPersonas';
import { colorPuesto } from './puestoTexto';
import { datosDelHueco } from './semanaPuestos';
import { SemanaCobertura } from './SemanaCobertura';

function estadoAsignacion(a: Asignacion, hoy: string): { label: string; tone: BadgeTone } {
  if (a.vigente) return { label: 'Vigente', tone: 'success' };
  if (a.desde > hoy) return { label: 'Programada', tone: 'info' };
  return { label: 'Terminada', tone: 'neutral' };
}

const nombreDe = (a: Asignacion) => (a.grupo ? a.grupo.nombre : (a.guardia?.nombre ?? '—'));

const TONO_PUESTO: Record<EstadoPuesto, BadgeTone> = {
  sin_horario: 'neutral',
  cubierto: 'success',
  a_medias: 'warning',
  sin_asignar: 'danger',
};

interface GrupoTurno {
  clave: string;
  turno: TurnoCatalogo | null;
  asignaciones: Asignacion[];
}

/**
 * Cobertura del sitio (DA-37, A-102, A-108): asignar guardias a lo que el sitio necesita. Arriba la semana de un vistazo
 * (puestos × días); cada puesto dice cuántos guardias a la vez pide, cuántos tiene y cuántos faltan. Los puestos se
 * definen en la pestaña Vigilancia del sitio; las coberturas de un día, en la pestaña Coberturas.
 */
export function CoberturaSitioModal({
  sitio,
  puedeEditar,
  onClose,
}: {
  sitio: Sitio;
  puedeEditar: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const hoy = hoyLocal();
  const editable = puedeEditar && !sitio.deletedAt;
  const [asignando, setAsignando] = useState<{ turno: TurnoCatalogo | null; puesto: Puesto | null; existentes: Asignacion[]; puestoId: number | null; guardiaInicial?: number } | null>(null);
  /** Puesto al que se asignan los pendientes de turno (A-127). */
  const [puestoPendientes, setPuestoPendientes] = useState('');
  const [eligiendo, setEligiendo] = useState<{ puesto: Puesto | null } | null>(null);
  const [verDia, setVerDia] = useState<{ puesto: Puesto; fecha: string } | null>(null);
  const [cubriendo, setCubriendo] = useState<{ puesto: Puesto; fecha: string } | null>(null);
  const [legado, setLegado] = useState<Asignacion | null>(null);
  const [quitar, setQuitar] = useState<Asignacion | null>(null);
  const [eliminar, setEliminar] = useState<Asignacion | null>(null);
  const esAdmin = useAuthStore((s) => s.user?.rol === ROLES.ADMIN);

  const asignaciones = useQuery({
    queryKey: sitiosService.keys.guardias(sitio.id, false),
    queryFn: () => sitiosService.asignaciones(sitio.id, false),
  });
  const turnos = useQuery({ queryKey: turnosService.keys.all, queryFn: turnosService.list });
  const puestos = useQuery({ queryKey: sitiosService.keys.puestos(sitio.id), queryFn: () => sitiosService.puestos(sitio.id) });
  const pendientes = useQuery({
    queryKey: sitiosService.keys.pendientes(sitio.id),
    queryFn: () => sitiosService.pendientes(sitio.id),
  });
  const disponibles = useQuery({
    queryKey: sitiosService.keys.disponibles,
    queryFn: sitiosService.guardiasDisponibles,
    enabled: editable,
  });
  const fotos = new Map((disponibles.data ?? []).map((g) => [g.id, g.foto]));
  const turnoPorId = new Map((turnos.data ?? []).map((t) => [t.id, t]));

  const refrescar = () => {
    void qc.invalidateQueries({ queryKey: sitiosService.keys.all });
    void qc.invalidateQueries({ queryKey: clientesService.keys.all });
    void qc.invalidateQueries({ queryKey: gruposService.keys.all });
    void qc.invalidateQueries({ queryKey: turnosService.keys.all });
    void qc.invalidateQueries({ queryKey: coberturaService.keys.all });
  };

  const eliminarAsignacion = useMutation({
    mutationFn: (a: Asignacion) => sitiosService.cancelarAsignacion(sitio.id, a.id),
    onSuccess: () => {
      refrescar();
      setEliminar(null);
      toast.success('Asignación eliminada');
    },
    onError: (e) => {
      setEliminar(null);
      toast.error(mensajeDeError(e));
    },
  });

  const quitarAsignacion = useMutation({
    mutationFn: async (a: Asignacion) => {
      if (a.desde > hoy) await sitiosService.cancelarAsignacion(sitio.id, a.id);
      else await sitiosService.actualizarAsignacion(sitio.id, a.id, { hasta: hoy });
    },
    onSuccess: (_r, a) => {
      refrescar();
      setQuitar(null);
      toast.success(a.desde > hoy ? 'Asignación cancelada' : 'Asignación terminada');
    },
    onError: (e) => {
      setQuitar(null);
      toast.error(mensajeDeError(e));
    },
  });

  const lista = asignaciones.data ?? [];
  const deTurno = lista.filter((a) => a.tipo !== 'eventual');
  /** Asignaciones anteriores a los puestos: no cubren ningún puesto. */
  const sinPuesto = deTurno.filter((a) => !a.puestoId);

  // Agrupadas por turno del catálogo; las anteriores al catálogo, aparte.
  const agrupar = (asignadas: Asignacion[]): GrupoTurno[] => {
    const mapa = new Map<string, GrupoTurno>();
    for (const a of asignadas) {
      const clave = a.turnoCatalogo ? String(a.turnoCatalogo.id) : 'sin';
      const g = mapa.get(clave) ?? {
        clave,
        turno: a.turnoCatalogo ? (turnoPorId.get(a.turnoCatalogo.id) ?? null) : null,
        asignaciones: [],
      };
      g.asignaciones.push(a);
      mapa.set(clave, g);
    }
    return [...mapa.values()].sort((x, y) => (x.clave === 'sin' ? 1 : y.clave === 'sin' ? -1 : 0));
  };
  const renglon = (a: Asignacion, referencia: string | null) => {
    const estado = estadoAsignacion(a, hoy);
    const terminable = editable && ((a.vigente && a.hasta !== hoy) || a.desde > hoy);
    const elegible = editable && !a.turnoCatalogo && a.tipo !== 'eventual' && (a.vigente || a.desde > hoy);
    return (
      <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
        <Avatar foto={a.guardia ? fotos.get(a.guardia.id) : null} nombre={nombreDe(a)} grupo={!!a.grupo} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-slate-900">
            {nombreDe(a)}
            {a.grupo && <span className="text-xs font-normal text-slate-500"> ({a.grupo.integrantes})</span>}
          </p>
          <p className="text-xs text-slate-500">
            {referencia && (esUnoYUno(a.dias) || a.turno === '24x24') && (
              <span className="font-semibold text-brand-700">Día {letraDia(a.desde, referencia)} · </span>
            )}
            {a.tipo === 'eventual' &&
              a.horaInicio &&
              a.horaFin &&
              `${horaLegible(a.horaInicio)} a ${horaLegible(a.horaFin)} · `}
            desde {formatFecha(a.desde)}
            {a.hasta && ` hasta ${formatFecha(a.hasta)}`}
          </p>
        </div>
        <Badge tone={estado.tone}>{estado.label}</Badge>
        {(elegible || terminable || (esAdmin && editable)) && (
          // En celular los botones van en su propio renglón para no apretar el nombre.
          <div className="flex w-full justify-end gap-2 sm:w-auto">
            {elegible && (
              <Button variant="secondary" size="sm" onClick={() => setLegado(a)}>
                Elegir turno
              </Button>
            )}
            {terminable && (
              <Button
                variant="ghost"
                size="sm"
                icon={<CalendarX className="size-4" />}
                onClick={() => setQuitar(a)}
              >
                Quitar
              </Button>
            )}
            {esAdmin && editable && (
              <Button
                variant="ghost"
                size="sm"
                icon={<Trash2 className="size-4" />}
                className="text-red-700"
                onClick={() => setEliminar(a)}
              >
                Eliminar
              </Button>
            )}
          </div>
        )}
      </li>
    );
  };

  const bloqueTurno = (g: GrupoTurno, puestoId: number | null) => {
    const t = g.turno;
    const referencia = g.asignaciones.map((a) => a.desde).sort()[0] ?? null;
    return (
      <section key={g.clave} className="rounded-xl border border-slate-200">
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
          <div className="min-w-0">
            <h4 className="font-semibold text-slate-900">{t ? t.nombre : 'Sin turno del catálogo'}</h4>
            <p className="text-xs text-slate-500">
              {t
                ? `${textoHorario(t.horas, t.horaEntrada)} · ${textoDias(t.dias).toLowerCase()}`
                : 'Asignaciones anteriores al catálogo: elige su turno para controlar días y horarios.'}
            </p>
          </div>
          {editable && t?.activo && (
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus className="size-4" />}
              onClick={() => setAsignando({ turno: t, puesto: null, existentes: g.asignaciones, puestoId })}
            >
              Guardias o grupo
            </Button>
          )}
        </header>
        <ul className="divide-y divide-slate-100">{g.asignaciones.map((a) => renglon(a, referencia))}</ul>
      </section>
    );
  };

  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="lg"
        title={`Cobertura · ${sitio.nombre}`}
        description={
          sitio.deletedAt
            ? 'Sitio dado de baja'
            : 'Aquí asignas guardias a lo que el sitio necesita y cubres los huecos. Los puestos se definen en la pestaña Vigilancia del sitio. Cada guardia sigue su propio horario.'
        }
        footer={
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
        }
      >
        {asignaciones.isPending ? (
          <div className="flex justify-center py-8 text-brand-600">
            <Spinner className="size-6" />
          </div>
        ) : (
          <div className="space-y-4">
            {(pendientes.data ?? []).length > 0 && (
              <section className="rounded-xl border border-amber-200 bg-amber-50/60" aria-label="Pendientes de turno">
                <header className="px-3 py-2.5">
                  <h3 className="font-semibold text-slate-900">Pendientes de turno ({pendientes.data!.length})</h3>
                  <p className="text-xs text-slate-600">Pertenecen a este sitio, pero todavía no tienen turno: hasta entonces no ven el sitio ni checan.</p>
                </header>
                <div className="space-y-2 border-t border-amber-200 px-3 py-2.5">
                  {(() => {
                    const conHorario = (puestos.data ?? []).filter((p) => p.estado !== 'sin_horario');
                    const elegido = conHorario.find((p) => String(p.id) === puestoPendientes) ?? conHorario[0];
                    return (
                      <>
                        {editable && conHorario.length > 1 && (
                          <Select
                            aria-label="Puesto al que se asignan"
                            value={String(elegido?.id ?? '')}
                            onChange={(e) => setPuestoPendientes(e.target.value)}
                            options={conHorario.map((p) => ({ value: p.id, label: `Puesto: ${p.nombre}` }))}
                          />
                        )}
                        {editable && conHorario.length === 0 && (
                          <p className="text-sm text-slate-600">Define el horario de un puesto en la pestaña Vigilancia del sitio para poder asignarles turno.</p>
                        )}
                        <ul className="divide-y divide-amber-100">
                          {pendientes.data!.map((g) => (
                            <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-900">{g.nombre}</p>
                                {g.telefono && <p className="text-xs text-slate-500">{g.telefono}</p>}
                              </div>
                              {editable && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={!elegido}
                                  onClick={() =>
                                    elegido &&
                                    setAsignando({
                                      turno: null,
                                      puesto: elegido,
                                      puestoId: elegido.id,
                                      existentes: deTurno.filter((a) => a.puestoId === elegido.id),
                                      guardiaInicial: g.id,
                                    })
                                  }
                                >
                                  Asignar turno
                                </Button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </>
                    );
                  })()}
                </div>
              </section>
            )}
            <ResumenPersonas puestos={puestos.data ?? []} />
            <SemanaCobertura puestos={puestos.data ?? []} hoy={hoy} sitioId={sitio.id} onDia={(puesto, fecha) => setVerDia({ puesto, fecha })} />
            <CoberturasDelSitio sitio={sitio} editable={editable} />
            {puestos.data?.length === 0 && (
              <EmptyState
                icon={<Clock className="size-9" />}
                title="Sin puestos en este sitio"
                description={editable ? 'Define lo que el sitio necesita en la pestaña Vigilancia del sitio y luego asígnale guardias aquí.' : undefined}
              />
            )}
            {(puestos.data ?? []).map((p, i) => {
              const propias = deTurno.filter((a) => a.puestoId === p.id);
              const sinHorario = p.estado === 'sin_horario';
              // Cuántos guardias hacen falta: los que pide el turno elegido o, sin turno aún, los que pide a la vez.
              const meta = p.necesarios ?? p.presentes;
              const faltan = meta - p.asignados;
              // "Un día sí y uno no": a quién le falta cada lado (A o B) para llegar a los que pide a la vez (A-115).
              const uno = propias.filter((a) => esUnoYUno(a.dias) && (a.vigente || a.desde > hoy));
              const refUno = uno.map((a) => a.desde).sort()[0];
              const lados = refUno
                ? (['A', 'B'] as const).map((l) => {
                    const dentro = uno.filter((a) => letraDia(a.desde, refUno) === l);
                    const personas = dentro.reduce((s, a) => s + (a.grupo?.integrantes ?? 1), 0);
                    const dias = Array.from({ length: 7 }, (_, k) => sumarDiasFecha(hoy, k))
                      .filter((f) => letraDia(f, refUno) === l)
                      .map((f) => Number(f.slice(8, 10)));
                    return { l, nombres: dentro.map(nombreDe), dias, falta: Math.max(0, p.presentes - personas) };
                  })
                : null;
              return (
                <section key={p.id} className="rounded-xl border border-slate-200">
                  <header className="flex items-start justify-between gap-2 px-3 py-2.5">
                    <div className="flex min-w-0 gap-2.5">
                      <span className={cn('w-1.5 shrink-0 self-stretch rounded-full', colorPuesto(i))} aria-hidden />
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-slate-900">{p.nombre}</h3>
                        <p className="text-xs text-slate-500">
                          {p.horas && p.horaEntrada
                            ? `${textoVentana(p.horas, p.horaEntrada)} · ${textoDias(p.dias).toLowerCase()}`
                            : 'Aún sin horario: no se exige cobertura.'}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0">
                      <Badge tone={TONO_PUESTO[p.estado]}>{ESTADO_PUESTO_LABEL[p.estado]}</Badge>
                    </span>
                  </header>

                  {(!sinHorario || propias.length > 0 || editable) && (
                    <div className="space-y-2 border-t border-slate-100 px-3 py-2.5">
                      {sinHorario ? (
                        <p className="text-sm text-slate-500">Define lo que necesita este puesto en la pestaña Vigilancia del sitio para poder asignarle guardias.</p>
                      ) : (
                        <p className="text-sm text-slate-700">
                          {p.asignados} de {meta} {meta === 1 ? 'guardia asignado' : 'guardias asignados'}
                          {p.huecos.length > 0 && (
                            <span className="text-amber-800">
                              {' '}
                              · Sin cubrir {p.huecos.length} {p.huecos.length === 1 ? 'día' : 'días'}
                            </span>
                          )}
                        </p>
                      )}
                      {!sinHorario && p.asignados > 0 && faltan > 0 && (
                        <p className="text-sm font-medium text-red-700">
                          Faltan {faltan} {faltan === 1 ? 'guardia' : 'guardias'}
                        </p>
                      )}
                      {!sinHorario && (
                        <p className="text-xs text-slate-500">
                          Pide {p.presentes} a la vez{meta > p.presentes ? ` · con este horario necesitas ${meta} personas` : ''}.
                        </p>
                      )}
                      {!sinHorario && lados && (
                        <ul className="space-y-0.5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          {lados.map((x) => (
                            <li key={x.l}>
                              <strong>Día {x.l}</strong> ({x.dias.join(', ')}): {x.nombres.length > 0 ? x.nombres.join(', ') : 'nadie'} ·{' '}
                              {x.falta > 0 ? <span className="font-medium text-red-700">falta{x.falta === 1 ? '' : 'n'} {x.falta}</span> : 'completo'}
                            </li>
                          ))}
                        </ul>
                      )}
                      {agrupar(propias).map((g) => bloqueTurno(g, p.id))}
                      {editable && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<Plus className="size-4" />}
                          disabled={sinHorario}
                          onClick={() => setAsignando({ turno: null, puesto: p, puestoId: p.id, existentes: propias })}
                        >
                          Asignar guardia
                        </Button>
                      )}
                    </div>
                  )}
                </section>
              );
            })}

            {sinPuesto.length > 0 && (
              <section className="rounded-xl border border-dashed border-slate-300">
                <header className="px-3 py-2.5">
                  <h3 className="font-semibold text-slate-900">Asignaciones anteriores a los puestos</h3>
                  <p className="text-xs text-slate-500">
                    No cuentan para la cobertura de ningún puesto. Quítalas y vuelve a asignar a los guardias dentro de un puesto.
                  </p>
                </header>
                <div className="space-y-3 border-t border-slate-100 p-3">{agrupar(sinPuesto).map((g) => bloqueTurno(g, null))}</div>
              </section>
            )}
          </div>
        )}
      </Modal>

      {eligiendo && (
        <ElegirTurnoModal
          titulo={eligiendo.puesto ? `Turno para ${eligiendo.puesto.nombre}` : 'Agregar turno al sitio'}
          puesto={eligiendo.puesto}
          onClose={() => setEligiendo(null)}
          onElegido={(t) => {
            const puestoId = eligiendo.puesto?.id ?? null;
            setEligiendo(null);
            setAsignando({
              turno: t,
              puesto: null,
              puestoId,
              existentes: deTurno.filter((a) => a.turnoCatalogo?.id === t.id && (a.puestoId ?? null) === puestoId),
            });
          }}
        />
      )}
      {verDia && (
        <DiaPuestoModal
          puesto={verDia.puesto}
          fecha={verDia.fecha}
          guardias={deTurno
            .filter((a) => a.puestoId === verDia.puesto.id && (a.vigente || a.desde > hoy))
            .map((a) => ({
              nombre: nombreDe(a),
              turno: a.turnoCatalogo?.nombre ?? 'Sin turno del catálogo',
              trabaja: trabajaEl(verDia.fecha, patronDe(a)),
              personas: a.grupo?.integrantes ?? 1,
            }))}
          puedeAsignar={editable && verDia.puesto.estado !== 'sin_horario'}
          onAsignar={() => {
            const puesto = verDia.puesto;
            setVerDia(null);
            setAsignando({ turno: null, puesto, puestoId: puesto.id, existentes: deTurno.filter((a) => a.puestoId === puesto.id) });
          }}
          onCubrir={() => {
            const dia = verDia;
            setVerDia(null);
            setCubriendo(dia);
          }}
          onClose={() => setVerDia(null)}
        />
      )}
      {cubriendo && (
        <EnviarCubrirModal
          sitio={sitio}
          fecha={cubriendo.fecha}
          puestoNombre={cubriendo.puesto.nombre}
          {...datosDelHueco(cubriendo.puesto, cubriendo.fecha)}
          onClose={() => {
            setCubriendo(null);
            refrescar();
          }}
        />
      )}
      {legado && (
        <ElegirTurnoModal
          titulo={`Turno de ${nombreDe(legado)}`}
          onClose={() => setLegado(null)}
          onElegido={async (t) => {
            try {
              await sitiosService.actualizarAsignacion(sitio.id, legado.id, { turnoId: t.id });
              toast.success('Turno actualizado');
              refrescar();
            } catch (e) {
              toast.error(mensajeDeError(e));
            }
            setLegado(null);
          }}
        />
      )}
      {asignando && (
        <AsignarTurnoModal
          sitio={sitio}
          turno={asignando.turno}
          puesto={asignando.puesto}
          puestoId={asignando.puestoId}
          existentes={asignando.existentes}
          guardiaInicial={asignando.guardiaInicial}
          onClose={() => setAsignando(null)}
        />
      )}

      <ConfirmDialog
        open={eliminar !== null}
        title="Eliminar asignación"
        description={
          eliminar &&
          `Se borra al momento la asignación de ${nombreDe(eliminar)} en ${sitio.nombre}. Sus marcas de asistencia no se pierden.${
            eliminar.vigente || eliminar.desde > hoy ? ' Se le avisará.' : ''
          }`
        }
        confirmLabel="Eliminar"
        variant="danger"
        loading={eliminarAsignacion.isPending}
        onConfirm={() => eliminar && eliminarAsignacion.mutate(eliminar)}
        onCancel={() => setEliminar(null)}
      />
      <ConfirmDialog
        open={quitar !== null}
        title={quitar && quitar.desde > hoy ? 'Cancelar asignación' : 'Quitar del sitio'}
        description={
          quitar &&
          (quitar.desde > hoy
            ? `${nombreDe(quitar)} ya no empezará el ${formatFecha(quitar.desde)}. Se le avisará.`
            : `${nombreDe(quitar)} dejará de ver ${sitio.nombre} a partir de mañana (la asignación termina hoy). Se le avisará.`)
        }
        confirmLabel={quitar && quitar.desde > hoy ? 'Cancelar asignación' : 'Terminar hoy'}
        variant="danger"
        loading={quitarAsignacion.isPending}
        onConfirm={() => quitar && quitarAsignacion.mutate(quitar)}
        onCancel={() => setQuitar(null)}
      />
    </>
  );
}

/** Elige un turno activo del catálogo o crea uno nuevo ahí mismo. */
function ElegirTurnoModal({
  titulo,
  puesto,
  onClose,
  onElegido,
}: {
  titulo: string;
  /** Puesto al que se asigna: los turnos con su mismo horario salen primero. */
  puesto?: Puesto | null;
  onClose: () => void;
  onElegido: (t: TurnoCatalogo) => void;
}) {
  const turnos = useQuery({ queryKey: turnosService.keys.all, queryFn: turnosService.list });
  const [elegido, setElegido] = useState<number | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const coincide = (t: TurnoCatalogo) => !!puesto && t.horas === puesto.horas && t.horaEntrada === puesto.horaEntrada;
  const activos = (turnos.data ?? [])
    .filter((t) => t.activo)
    .sort((a, b) => Number(coincide(b)) - Number(coincide(a)));

  if (nuevo) return <TurnoModal turno={null} onClose={() => setNuevo(false)} onGuardado={onElegido} />;

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={titulo}
      description="Elige un turno del catálogo"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={elegido === null}
            onClick={() => onElegido(activos.find((t) => t.id === elegido)!)}
          >
            Continuar
          </Button>
        </>
      }
    >
      {turnos.isPending ? (
        <div className="flex justify-center py-6 text-brand-600">
          <Spinner className="size-6" />
        </div>
      ) : (
        <div className="space-y-2">
          {activos.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={elegido === t.id}
              onClick={() => setElegido(t.id)}
              className={cn(
                'w-full rounded-lg border-2 px-3 py-2.5 text-left',
                elegido === t.id ? 'border-brand-600 bg-brand-50' : 'border-slate-200',
              )}
            >
              <span className="flex items-center gap-2 font-medium text-slate-900">
                {t.nombre}
                {coincide(t) && <Badge tone="success">Coincide con el puesto</Badge>}
              </span>
              <span className="block text-xs text-slate-500">
                {textoHorario(t.horas, t.horaEntrada)} · {textoDias(t.dias).toLowerCase()}
              </span>
            </button>
          ))}
          {activos.length === 0 && (
            <p className="text-sm text-slate-500">Aún no hay turnos en el catálogo.</p>
          )}
          <Button variant="ghost" fullWidth icon={<Plus className="size-4" />} onClick={() => setNuevo(true)}>
            Nuevo turno
          </Button>
        </div>
      )}
    </Modal>
  );
}
