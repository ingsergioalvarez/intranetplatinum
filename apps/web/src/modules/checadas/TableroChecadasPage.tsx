import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ChevronLeft, ChevronRight, Search, Settings } from 'lucide-react';
import {
  ESTADO_DIA_CHECADA_LABEL,
  PERMISOS,
  ROL_DESCRIPCIONES,
  DIA_SEMANA_CORTO,
  type ChecadaZona,
  type FilaChecadasZona,
  type FilaOficina,
  type Rol,
} from '@platinum/shared';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { useVolverAsistencia } from '../asistencia/volverAsistencia';
import { Badge, Button, Card, EmptyState, Input, Select, Spinner, cn, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { formatFecha, hoyLocal } from '../../core/format/fechas';
import { zonasService } from '../zonas/zonas.service';
import { AjustesChecadasModal } from './AjustesChecadasModal';
import { DetalleChecadasModal, DetalleOficinaModal } from './DetalleChecadasModal';
import { DondeChecó, TONO_ESTADO, duracion, horaDe, sumarDias } from './tableroUtil';
import { checadasService } from './checadas.service';
import { VistaMapaChecadas } from './VistaMapaChecadas';

/** Una checada en la tabla: foto chica, hora y dónde estaba. */
export function Celda({ c }: { c: ChecadaZona | null }) {
  if (!c) return <span className="text-slate-400">—</span>;
  return (
    <div className="flex items-start gap-2">
      {c.foto && <img src={c.foto} alt="" className="size-9 shrink-0 rounded-md object-cover ring-1 ring-slate-200" />}
      <div className="min-w-0 text-xs">
        <p className="text-sm font-medium text-slate-900">{horaDe(c.registradaEn)}</p>
        <DondeChecó c={c} />
      </div>
    </div>
  );
}

export function EstadoBadge({ fila }: { fila: FilaChecadasZona }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Badge tone={TONO_ESTADO[fila.estado]}>
        {ESTADO_DIA_CHECADA_LABEL[fila.estado]}
        {fila.minutosTarde ? ` · ${fila.minutosTarde} min` : ''}
      </Badge>
      {fila.enCurso && <Badge tone="info">En curso</Badge>}
      {fila.sinSalida && <Badge tone="warning">Sin salida</Badge>}
      {fila.comidaLarga && <Badge tone="warning">Comida larga</Badge>}
    </div>
  );
}

const rolDe = (rol: string) => ROL_DESCRIPCIONES[rol as Rol] ?? rol;
/** Rol y, si lleva turno del catálogo, su turno con el horario (A-144). */
const rolYTurno = (f: FilaChecadasZona) => `${rolDe(f.persona.rol)}${f.turno ? ` · ${f.turno.nombre} (${f.turno.horaEntrada} a ${f.turno.horaSalida})` : ''}`;

/**
 * Checadas de zonas (A-119c): quién checó dónde en un día. Supervisores y administradores con su entrada, comida y salida
 * (con la zona, la foto y cómo les fue según el horario base) y, aparte, los guardias que checaron en las oficinas. Solo la
 * jefa y los administradores. Todo se calcula al momento: no guarda retardos ni faltas.
 */
export function TableroChecadasPage() {
  const volver = useVolverAsistencia();
  const qc = useQueryClient();
  const usuario = useAuthStore((s) => s.user);
  const [fecha, setFecha] = useState(hoyLocal());
  const [zonaId, setZonaId] = useState('');
  const [q, setQ] = useState('');
  const [vista, setVista] = useState<'tabla' | 'mapa'>('tabla');
  const [ajustes, setAjustes] = useState(false);
  const [detalle, setDetalle] = useState<number | null>(null);
  const [oficina, setOficina] = useState<FilaOficina | null>(null);
  const puedeEditar = hasPermission(usuario, PERMISOS.ASISTENCIA_VER_CHECADAS_ZONA);

  const zonas = useQuery({ queryKey: zonasService.keys.catalogo, queryFn: zonasService.catalogo });
  const tablero = useQuery({
    queryKey: checadasService.keys.tablero(fecha, zonaId, q),
    queryFn: () => checadasService.tablero(fecha, zonaId, q),
    refetchInterval: fecha === hoyLocal() ? 60_000 : false,
  });
  const data = tablero.data;
  const abierta = data?.personas.find((f) => f.persona.id === detalle) ?? null;

  const noChecaZona = useMutation({
    mutationFn: ({ id, valor }: { id: number; valor: boolean }) => checadasService.noChecaZona(id, valor),
    onSuccess: () => void qc.invalidateQueries({ queryKey: checadasService.keys.all }),
    onError: (e) => toast.error(mensajeDeError(e)),
  });

  const dias = data?.config.dias.map((d) => DIA_SEMANA_CORTO[d]).join(' ');

  return (
    <div>
      <Link to={volver.to} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> {volver.texto}
      </Link>
      <PageHeader
        title="Checadas de zonas"
        subtitle="Quién checó dónde"
        actions={
          <Button variant="secondary" onClick={() => setAjustes(true)} icon={<Settings className="size-4" />} aria-label="Ajustes">
            <span className="hidden sm:inline">Ajustes</span>
          </Button>
        }
      />

      <div className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-[auto_14rem_1fr] md:items-center">
        <div className="flex items-center gap-1">
          <Button variant="secondary" aria-label="Día anterior" onClick={() => setFecha(sumarDias(fecha, -1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <Input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} aria-label="Día" className="min-w-0 flex-1" />
          <Button variant="secondary" aria-label="Día siguiente" onClick={() => setFecha(sumarDias(fecha, 1))}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <Select
          aria-label="Zona"
          value={zonaId}
          onChange={(e) => setZonaId(e.target.value)}
          placeholder="Todas las zonas"
          options={(zonas.data ?? []).map((z) => ({ value: z.id, label: z.nombre }))}
        />
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre" aria-label="Buscar por nombre" className="pl-9" />
        </div>
      </div>

      <div role="tablist" aria-label="Vista" className="mb-3 flex gap-1">
        {(['tabla', 'mapa'] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={vista === v}
            onClick={() => setVista(v)}
            className={cn('rounded-lg px-4 py-1.5 text-sm font-medium', vista === v ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')}
          >
            {v === 'tabla' ? 'Tabla' : 'Mapa'}
          </button>
        ))}
      </div>

      {tablero.isLoading && (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      )}
      {tablero.isError && <p className="py-8 text-center text-sm text-red-600">{mensajeDeError(tablero.error)}</p>}

      {data && vista === 'mapa' && <VistaMapaChecadas data={data} />}

      {data && vista === 'tabla' && (
        <>
          <p className="mb-2 text-sm text-slate-500">
            {formatFecha(data.fecha)} · Horario base: {data.config.horaEntrada} a {data.config.horaSalida}, {dias}
          </p>
          {data.diaSinTrabajo ? (
            <p className="mb-3 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">Día sin trabajo: {data.diaSinTrabajo}. Nadie sale con falta.</p>
          ) : (
            !data.esDiaLaboral && <p className="mb-3 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">No es día de trabajo según el horario base. Nadie sale con falta.</p>
          )}

          <div className="mb-4 flex flex-wrap gap-2 text-sm">
            <Badge tone="success">{data.resumen.aTiempo} a tiempo</Badge>
            <Badge tone="warning">{data.resumen.tarde} tarde</Badge>
            <Badge tone="danger">{data.resumen.falta} {data.resumen.falta === 1 ? 'falta' : 'faltas'}</Badge>
            <Badge tone="neutral">{data.resumen.alertas} con alertas</Badge>
          </div>

          <Card>
            <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">Supervisores y administradores</h2>
            {data.personas.length === 0 ? (
              <EmptyState title="Sin resultados" description="No hay personas con esos filtros." />
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2 font-medium">Persona</th>
                        <th className="px-3 py-2 font-medium">Entrada</th>
                        <th className="px-3 py-2 font-medium">Comida</th>
                        <th className="px-3 py-2 font-medium">Salida</th>
                        <th className="px-3 py-2 font-medium">Horas</th>
                        <th className="px-3 py-2 font-medium">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.personas.map((f) => (
                        <tr key={f.persona.id} className="cursor-pointer align-top hover:bg-slate-50" onClick={() => setDetalle(f.persona.id)}>
                          <td className="px-4 py-3">
                            <button type="button" className="text-left font-medium text-slate-900" onClick={() => setDetalle(f.persona.id)}>
                              {f.persona.nombre}
                            </button>
                            <p className="text-xs text-slate-500">{rolYTurno(f)}</p>
                          </td>
                          <td className="px-3 py-3"><Celda c={f.entrada} /></td>
                          <td className="px-3 py-3 text-xs text-slate-600">
                            {f.inicioComida ? (
                              <>
                                {horaDe(f.inicioComida.registradaEn)}
                                {f.finComida ? ` – ${horaDe(f.finComida.registradaEn)}` : ' – sin regresar'}
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-3 py-3"><Celda c={f.salida} /></td>
                          <td className="px-3 py-3 text-xs text-slate-600">{f.enCurso ? 'en curso' : duracion(f.minutosTrabajados)}</td>
                          <td className="px-3 py-3"><EstadoBadge fila={f} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="divide-y divide-slate-100 md:hidden">
                  {data.personas.map((f) => (
                    <li key={f.persona.id}>
                      <button type="button" className="block w-full space-y-1.5 px-4 py-3 text-left" onClick={() => setDetalle(f.persona.id)}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">{f.persona.nombre}</p>
                            <p className="text-xs text-slate-500">{rolYTurno(f)}</p>
                          </div>
                          <span className="text-xs text-slate-600">{f.enCurso ? 'en curso' : duracion(f.minutosTrabajados)}</span>
                        </div>
                        <EstadoBadge fila={f} />
                        {f.entrada && (
                          <div className="text-xs text-slate-600">
                            <p>Entrada {horaDe(f.entrada.registradaEn)}</p>
                            <DondeChecó c={f.entrada} />
                          </div>
                        )}
                        {f.inicioComida && (
                          <p className="text-xs text-slate-600">
                            Comida {horaDe(f.inicioComida.registradaEn)}
                            {f.finComida ? ` – ${horaDe(f.finComida.registradaEn)}` : ''}
                          </p>
                        )}
                        {f.salida && <p className="text-xs text-slate-600">Salida {horaDe(f.salida.registradaEn)}</p>}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <Card className="mt-4">
            <h2 className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">
              <Building2 className="size-4" aria-hidden /> Oficinas de Platinum (guardias)
            </h2>
            {data.oficina.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500">Ningún guardia checó en las oficinas este día.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.oficina.map((o) => (
                  <li key={o.entrada.id}>
                    <button type="button" className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setOficina(o)}>
                      {o.entrada.foto && <img src={o.entrada.foto} alt="" className="size-9 shrink-0 rounded-md object-cover ring-1 ring-slate-200" />}
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-medium text-slate-900">{o.guardia.nombre}</p>
                        <p className="text-xs text-slate-600">
                          Entrada {horaDe(o.entrada.registradaEn)}
                          {o.salida ? ` · Salida ${horaDe(o.salida.registradaEn)}` : ' · sin salida'}
                        </p>
                        {o.motivo && <p className="text-xs text-slate-500">{o.motivo}</p>}
                      </div>
                      <Badge tone="brand">Oficina</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      {abierta && (
        <DetalleChecadasModal
          fila={abierta}
          fecha={fecha}
          onClose={() => setDetalle(null)}
          puedeEditar={puedeEditar}
          onNoChecaCambia={(valor) => noChecaZona.mutate({ id: abierta.persona.id, valor })}
        />
      )}
      {oficina && <DetalleOficinaModal fila={oficina} onClose={() => setOficina(null)} />}
      {ajustes && <AjustesChecadasModal onClose={() => setAjustes(false)} />}
    </div>
  );
}
