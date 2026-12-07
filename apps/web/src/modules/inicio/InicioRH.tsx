import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, FileText, Hourglass, ScanFace, ScrollText, Timer, Users, type LucideIcon } from 'lucide-react';
import { PERMISOS, type Permiso, type TipoMarcacion } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { cn } from '../../components/ui';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { hoyLocal } from '../../core/format/fechas';
import { formatDiaLargo } from '../asistencia/formato';
import { checadasService } from '../checadas/checadas.service';
import { horasExtraService } from '../horas-extra/horasExtra.service';
import { horasExtraPersonalService } from '../horas-extra-personal/horasExtraPersonal.service';
import { privacidadService } from '../privacidad/privacidad.service';
import { useConteosRostros } from '../rostros/useConteosRostros';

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

/** Un número del resumen del día. */
function Dato({ etiqueta, valor, tono, cargando }: { etiqueta: string; valor: number | undefined; tono?: 'rojo' | 'ambar'; cargando: boolean }) {
  return (
    <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200 ring-inset">
      <p className={cn('text-2xl font-bold tabular-nums', tono === 'rojo' && !!valor && 'text-red-600', tono === 'ambar' && !!valor && 'text-amber-700')}>{cargando ? '…' : (valor ?? 0)}</p>
      <p className="text-xs text-slate-500">{etiqueta}</p>
    </div>
  );
}

function Atajo({ to, icono: Icono, etiqueta }: { to: string; icono: LucideIcon; etiqueta: string }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-xl bg-white p-3 text-slate-900 ring-1 ring-slate-200 ring-inset transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand-600"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600">
        <Icono className="size-5" aria-hidden />
      </span>
      <span className="flex-1 text-sm font-semibold">{etiqueta}</span>
      <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden />
    </Link>
  );
}

/**
 * Inicio de Recursos Humanos (A-195, A-217): el botón de checar, cómo va el día de todo el personal, lo que hay que atender (rostros,
 * aviso de privacidad y jornada extraordinaria sin respuesta) y atajos a lo que más se usa. Cada tarjeta lleva a su pantalla.
 */
export function InicioRH() {
  const user = useAuthStore((s) => s.user);
  const puede = (p: Permiso) => hasPermission(user, p);
  const hoy = hoyLocal();

  const estado = useQuery({ queryKey: checadasService.keys.estado, queryFn: checadasService.estado, refetchInterval: 60_000 });
  const parametros = { fecha: hoy, grupo: 'todos' as const, page: 1, limit: 1 };
  const dia = useQuery({
    queryKey: checadasService.keys.personal(parametros),
    queryFn: () => checadasService.personal(parametros),
    refetchInterval: 60_000,
    enabled: puede(PERMISOS.ASISTENCIA_VER_CHECADAS_ZONA),
  });
  const rostros = useConteosRostros();
  const privacidad = useQuery({ queryKey: privacidadService.keys.personal('pendientes'), queryFn: () => privacidadService.personal('pendientes'), refetchInterval: 5 * 60_000 });
  // Lo que lleva 12 h sin respuesta de quien debía decidir (RH solo ve esas, A-202): guardias y personal, sumados.
  const horasGuardias = useQuery({
    queryKey: horasExtraService.keys.list({ estado: 'pendientes', page: 1, limit: 1 }),
    queryFn: () => horasExtraService.list({ estado: 'pendientes', page: 1, limit: 1 }),
    refetchInterval: 60_000,
  });
  const horasPersonal = useQuery({
    queryKey: horasExtraPersonalService.keys.lista('por_aprobar'),
    queryFn: () => horasExtraPersonalService.list('por_aprobar'),
    refetchInterval: 60_000,
  });
  const jornada = (horasGuardias.data?.pendientes ?? 0) + (horasPersonal.data?.length ?? 0);

  const siguiente = estado.data?.permitidas[0];
  const r = dia.data?.resumen;
  const atajos = [
    puede(PERMISOS.USUARIOS_PERFIL) ? { to: '/usuarios', icono: Users, etiqueta: 'Usuarios' } : null,
    puede(PERMISOS.INFORMES_ADMINISTRAR) ? { to: '/asistencia/reportes', icono: FileText, etiqueta: 'Reportes oficiales' } : null,
    puede(PERMISOS.DOCUMENTOS_VER) ? { to: '/documentos', icono: FileText, etiqueta: 'Documentos' } : null,
  ].filter((a): a is { to: string; icono: LucideIcon; etiqueta: string } => a !== null);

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

      {puede(PERMISOS.ASISTENCIA_VER_CHECADAS_ZONA) && (
        <section className="mb-5" aria-label="Resumen del día">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Hoy, todo el personal</h2>
            <Link to="/asistencia" className="text-sm font-medium text-brand-700">
              Ver asistencia
            </Link>
          </div>
          {dia.data && !dia.data.esDiaLaboral && dia.data.diaSinTrabajo ? (
            <p className="rounded-xl bg-white p-4 text-sm text-slate-600 ring-1 ring-slate-200 ring-inset">Hoy es día sin trabajo: {dia.data.diaSinTrabajo}.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Dato etiqueta={r ? `Ya checaron de ${r.esperados}` : 'Ya checaron'} valor={r?.checaron} cargando={dia.isPending} />
              <Dato etiqueta="Llegaron tarde" valor={r?.tarde} tono="ambar" cargando={dia.isPending} />
              <Dato etiqueta="Con falta" valor={r?.faltas} tono="rojo" cargando={dia.isPending} />
              <Dato etiqueta="Sin checar aún" valor={r?.pendientes} cargando={dia.isPending} />
            </div>
          )}
        </section>
      )}

      <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Para atender</h2>
      <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        <Tarjeta
          to="/rostros"
          icono={ScanFace}
          etiqueta="Rostros"
          detalle={`${rostros.registros} por revisar · ${rostros.incidencias} incidencias · ${rostros.alertas} alertas`}
          n={rostros.total}
          cargando={rostros.cargando}
        />
        <Tarjeta to="/privacidad" icono={ScrollText} etiqueta="Sin aviso de privacidad" detalle="No pueden checar" n={privacidad.data?.sinAceptar} cargando={privacidad.isPending} />
        <Tarjeta
          to={(horasPersonal.data?.length ?? 0) > 0 ? '/horas-extra-personal' : '/asistencia/horas-extra'}
          icono={Hourglass}
          etiqueta="Jornada extraordinaria sin respuesta"
          detalle="Llevan más de 12 horas"
          n={jornada}
          cargando={horasGuardias.isPending || horasPersonal.isPending}
        />
      </div>

      {atajos.length > 0 && (
        <>
          <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Atajos</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {atajos.map((a) => (
              <Atajo key={a.to} {...a} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
