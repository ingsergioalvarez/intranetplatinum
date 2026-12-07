import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PERMISOS } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { cn } from '../../components/ui';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { AlertasRostroPage } from '../alertas-rostro/AlertasRostroPage';
import { IncidenciasPage } from '../asistencia/IncidenciasPage';
import { RostrosPage } from '../asistencia/RostrosPage';
import { useVolverAsistencia } from '../asistencia/volverAsistencia';
import { useConteosRostros } from './useConteosRostros';

const PESTANAS = ['registros', 'incidencias', 'alertas'] as const;
type Pestana = (typeof PESTANAS)[number];

const ETIQUETA: Record<Pestana, string> = { registros: 'Registros', incidencias: 'Incidencias', alertas: 'Alertas' };
const AYUDA: Record<Pestana, string> = {
  registros: 'El rostro que cada persona registró: revísalo y apruébalo, o ve a quién le falta.',
  incidencias: 'Intentos que el sistema rechazó al checar: pantalla o foto, cara de otra persona, rostro repetido.',
  alertas: 'Checadas que sí pasaron, pero con duda («Verificación baja» o «Posible pantalla»).',
};

/**
 * Rostros (A-217): todo lo de rostros de Recursos Humanos en un solo módulo, con tres pestañas y el número de pendientes de cada una.
 * Los avisos abren directo en su pestaña (`?pestana=`; en Incidencias, `&id=` abre el detalle; en Alertas, `&persona=` a la persona).
 */
export function RostrosModuloPage() {
  const volver = useVolverAsistencia();
  const user = useAuthStore((s) => s.user);
  const [params, setParams] = useSearchParams();
  const conteos = useConteosRostros();
  // Alertas muestra checadas de personas con su perfil: pide también abrir perfiles.
  const disponibles = PESTANAS.filter((p) => p !== 'alertas' || hasPermission(user, PERMISOS.USUARIOS_PERFIL));
  const pedida = params.get('pestana') as Pestana | null;
  const activa: Pestana = pedida && disponibles.includes(pedida) ? pedida : 'registros';

  return (
    <>
      <Link to={volver.to} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> {volver.texto}
      </Link>
      <PageHeader title="Rostros" subtitle={AYUDA[activa]} />

      <div className="-mx-1 mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 px-1" role="tablist" aria-label="Rostros">
        {disponibles.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={activa === p}
            onClick={() => setParams({ pestana: p }, { replace: true })}
            className={cn(
              '-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              activa === p ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900',
            )}
          >
            {ETIQUETA[p]}
            {conteos[p] > 0 && (
              <span className="rounded-full bg-red-100 px-1.5 text-xs text-red-700" aria-label={`${conteos[p]} por atender`}>
                {conteos[p]}
              </span>
            )}
          </button>
        ))}
      </div>

      {activa === 'registros' && <RostrosPage />}
      {activa === 'incidencias' && <IncidenciasPage claseFija="rostro" embebida />}
      {activa === 'alertas' && <AlertasRostroPage />}
    </>
  );
}
