import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Eye, Hourglass, ScanFace, ScrollText, ShieldAlert, Timer, type LucideIcon } from 'lucide-react';
import { ALERTA_ROSTRO_LABEL, TIPOS_ALERTA_ROSTRO, nombreConRol, type TipoMarcacion } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Card, CardHeader, cn } from '../../components/ui';
import { useAuthStore } from '../../core/auth/authStore';
import { formatFechaHora, hoyLocal } from '../../core/format/fechas';
import { alertasRostroService } from '../alertas-rostro/alertasRostro.service';
import { asistenciaService } from '../asistencia/asistencia.service';
import { formatDiaLargo } from '../asistencia/formato';
import { checadasService } from '../checadas/checadas.service';
import { horasExtraService } from '../horas-extra/horasExtra.service';
import { horasExtraPersonalService } from '../horas-extra-personal/horasExtraPersonal.service';
import { privacidadService } from '../privacidad/privacidad.service';

/** Lo que dice el botón de checar según lo que sigue en la jornada de hoy. */
const CHECAR: Record<TipoMarcacion, string> = {
  entrada: 'Checar mi entrada',
  inicio_comida: 'Salir a comer',
  fin_comida: 'Regresar de comer',
  salida: 'Checar mi salida',
  salida_extra: 'Checar mi salida',
};

function Tarjeta({ to, icono: Icono, etiqueta, detalle, n, cargando }: { to: string; icono: LucideIcon; etiqueta: string; detalle?: string; n: number | undefined; cargando: boolean }) {
  const hay = !!n;
  return (
    <Link
      to={to}
      className={cn(
        'flex items-center gap-3 rounded-xl p-4 ring-1 ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-brand-600',
        hay ? 'bg-amber-50 text-amber-900 ring-amber-200 hover:bg-amber-100' : 'bg-white text-slate-900 ring-slate-200 hover:bg-slate-50',
      )}
    >
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', hay ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500')}>
        <Icono className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{etiqueta}</span>
        <span className={cn('block text-xs', hay ? 'text-amber-800' : 'text-slate-500')}>{cargando ? 'Cargando…' : hay ? (detalle ?? 'Por revisar') : 'Todo al día'}</span>
      </span>
      <span className={cn('text-2xl font-bold tabular-nums', !hay && 'text-slate-300')}>{cargando ? '…' : (n ?? 0)}</span>
      <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden />
    </Link>
  );
}

/**
 * Inicio de Recursos Humanos (A-195): arriba el botón de checar, luego lo que hay que atender (rostros, incidencias, alertas,
 * aviso de privacidad, horas extra) y las últimas alertas de rostro. Cada tarjeta lleva a su pantalla.
 */
export function InicioRH() {
  const user = useAuthStore((s) => s.user);
  const mes = hoyLocal().slice(0, 7);

  const estado = useQuery({ queryKey: checadasService.keys.estado, queryFn: checadasService.estado, refetchInterval: 60_000 });
  const rostros = useQuery({ queryKey: asistenciaService.keys.pendientes, queryFn: asistenciaService.rostrosPendientes, refetchInterval: 60_000 });
  const incidencias = useQuery({
    queryKey: asistenciaService.keys.incidenciasPorGuardia(mes),
    queryFn: () => asistenciaService.incidenciasPorGuardia(mes),
    refetchInterval: 60_000,
  });
  const alertas = useQuery({ queryKey: alertasRostroService.keys.lista({}), queryFn: () => alertasRostroService.lista({}), refetchInterval: 60_000 });
  const privacidad = useQuery({ queryKey: privacidadService.keys.personal('pendientes'), queryFn: () => privacidadService.personal('pendientes'), refetchInterval: 5 * 60_000 });
  // Las de guardias que llevan 12 h sin respuesta del supervisor (RH solo ve esas, A-202).
  const horasGuardias = useQuery({
    queryKey: horasExtraService.keys.list({ estado: 'pendientes', page: 1, limit: 1 }),
    queryFn: () => horasExtraService.list({ estado: 'pendientes', page: 1, limit: 1 }),
    refetchInterval: 60_000,
  });
  const horasExtra = useQuery({
    queryKey: horasExtraPersonalService.keys.lista('por_aprobar'),
    queryFn: () => horasExtraPersonalService.list('por_aprobar'),
    refetchInterval: 60_000,
  });

  const siguiente = estado.data?.permitidas[0];

  return (
    <>
      <PageHeader title={`Hola, ${user?.nombre ?? ''}`} subtitle={formatDiaLargo(new Date())} />

      <Link
        to="/checar"
        className="mb-5 flex items-center gap-3 rounded-xl bg-brand-700 p-4 text-white shadow-sm transition-colors hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-white/15">
          <Timer className="size-6" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{siguiente ? CHECAR[siguiente] : 'Ir al Checador'}</span>
          <span className="block text-sm text-white/80">{estado.isPending ? 'Cargando…' : siguiente ? 'Toca para checar con tu cámara' : 'Tu jornada de hoy ya está completa'}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-white/70" aria-hidden />
      </Link>

      <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Para atender</h2>
      <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Tarjeta to="/asistencia/rostros" icono={ScanFace} etiqueta="Rostros por revisar" n={rostros.data?.length} cargando={rostros.isPending} />
        <Tarjeta
          to="/asistencia/incidencias?clase=rostro"
          icono={ShieldAlert}
          etiqueta="Incidencias de rostro"
          detalle="Sin atender"
          n={incidencias.data?.reduce((t, f) => t + f.pendientesRostro, 0)}
          cargando={incidencias.isPending}
        />
        <Tarjeta to="/alertas-rostro" icono={Eye} etiqueta="Alertas de rostro" detalle="Personas por revisar" n={alertas.data?.personas} cargando={alertas.isPending} />
        <Tarjeta to="/privacidad" icono={ScrollText} etiqueta="Sin aviso de privacidad" detalle="No pueden checar" n={privacidad.data?.sinAceptar} cargando={privacidad.isPending} />
        <Tarjeta to="/horas-extra-personal" icono={Hourglass} etiqueta="Horas extra sin respuesta" n={horasExtra.data?.length} cargando={horasExtra.isPending} />
        <Tarjeta to="/asistencia/horas-extra" icono={Timer} etiqueta="Horas extra de guardias sin respuesta" n={horasGuardias.data?.pendientes} cargando={horasGuardias.isPending} />
      </div>

      <Card>
        <CardHeader
          title="Últimas alertas de rostro"
          actions={
            <Link to="/alertas-rostro" className="text-sm font-medium text-brand-700">
              Ver todas
            </Link>
          }
        />
        {alertas.isPending ? (
          <p className="px-4 py-6 text-center text-sm text-slate-500">Cargando…</p>
        ) : !alertas.data?.items.length ? (
          <p className="px-4 py-6 text-center text-sm text-slate-500">Sin alertas por revisar</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {alertas.data.items.slice(0, 3).map((i) => (
              <li key={i.usuario.id}>
                <Link to={`/alertas-rostro/${i.usuario.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{nombreConRol(i.usuario.nombre, i.usuario.rol)}</span>
                    <span className="block text-xs text-slate-500">
                      {i.total} {i.total === 1 ? 'alerta' : 'alertas'} · {formatFechaHora(i.ultima)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    {TIPOS_ALERTA_ROSTRO.filter((t) => i.porTipo[t] > 0).map((t) => (
                      <Badge key={t} tone={t === 'posible_pantalla' ? 'danger' : 'warning'}>
                        {ALERTA_ROSTRO_LABEL[t]}
                      </Badge>
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
