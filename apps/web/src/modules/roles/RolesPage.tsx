import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import {
  MODULOS_PERMISOS,
  PERMISOS_OCULTOS,
  PERMISOS_META,
  PERMISOS_POR_ROL,
  PERMISO_DESCRIPCIONES,
  permisosDisponibles,
  type Permiso,
  type RolConPermisos,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Button, Card, Checkbox, ConfirmDialog, EmptyState, Spinner, cn, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { PermisosPorPersona } from './PermisosPorPersona';
import { rolesService } from './roles.service';

const ORDEN_PERMISOS = Object.keys(PERMISOS_META) as Permiso[];

/**
 * El panel de un rol (A-209): todos los permisos disponibles son casillas. Los que el rol trae de partida llevan «Recomendado»; lo que
 * se aparta de eso (encendido sin ser recomendado o apagado siendo recomendado) se marca, y apagar un recomendado pide confirmar.
 */
function PanelRol({ rol }: { rol: RolConPermisos }) {
  const qc = useQueryClient();
  const recomendados = useMemo(() => new Set<Permiso>(PERMISOS_POR_ROL[rol.clave]), [rol.clave]);
  const disponibles = useMemo(() => new Set<Permiso>(permisosDisponibles(rol.clave)), [rol.clave]);
  const inicial = useMemo(() => new Set<Permiso>(rol.activos), [rol.activos]);
  const [elegidos, setElegidos] = useState<Set<Permiso>>(inicial);
  const [confirmando, setConfirmando] = useState<'guardar' | 'restablecer' | null>(null);

  const cambiado = elegidos.size !== inicial.size || [...elegidos].some((p) => !inicial.has(p));
  const delicadosNuevos = [...elegidos].filter((p) => !inicial.has(p) && PERMISOS_META[p]?.delicado);
  const recomendadosApagados = [...inicial].filter((p) => recomendados.has(p) && !elegidos.has(p) && !PERMISOS_OCULTOS.includes(p));
  const pideConfirmar = delicadosNuevos.length > 0 || recomendadosApagados.length > 0;
  // Cuántos permisos se apartan de lo recomendado con lo que está marcado ahora (los que ninguna pantalla pide no cuentan).
  const visibles = (p: Permiso) => !PERMISOS_OCULTOS.includes(p);
  const aparte = [
    ...[...elegidos].filter((p) => !recomendados.has(p) && visibles(p)),
    ...[...recomendados].filter((p) => !elegidos.has(p) && visibles(p)),
  ].length;

  const refrescar = () => qc.invalidateQueries({ queryKey: rolesService.keys.todos });
  const guardar = useMutation({
    mutationFn: () => rolesService.guardar(rol.clave, [...elegidos]),
    onSuccess: () => {
      void refrescar();
      setConfirmando(null);
      toast.success('Permisos guardados. Se aplican cuando cada persona renueve su sesión (hasta 15 minutos).');
    },
    onError: (e) => {
      setConfirmando(null);
      toast.error(mensajeDeError(e));
    },
  });
  const restablecer = useMutation({
    mutationFn: () => rolesService.restablecer(rol.clave),
    onSuccess: () => {
      void refrescar();
      setConfirmando(null);
      toast.success('Se restablecieron los permisos de partida');
    },
    onError: (e) => {
      setConfirmando(null);
      toast.error(mensajeDeError(e));
    },
  });

  const alternar = (p: Permiso, activo: boolean) =>
    setElegidos((actual) => {
      const nuevo = new Set(actual);
      if (activo) nuevo.add(p);
      else nuevo.delete(p);
      return nuevo;
    });

  const modulos = MODULOS_PERMISOS.map((modulo) => ({
    modulo,
    permisos: ORDEN_PERMISOS.filter((p) => PERMISOS_META[p].modulo === modulo && visibles(p) && (disponibles.has(p) || inicial.has(p))),
  })).filter((m) => m.permisos.length > 0);

  const avisoConfirmar = [
    recomendadosApagados.length > 0 ? `Vas a apagar permisos recomendados: ${recomendadosApagados.map((p) => PERMISO_DESCRIPCIONES[p]).join('; ')}.` : '',
    delicadosNuevos.length > 0 ? `Vas a encender permisos delicados: ${delicadosNuevos.map((p) => PERMISO_DESCRIPCIONES[p]).join('; ')}.` : '',
    `Quien tenga el rol ${rol.nombre} lo notará en cuanto renueve su sesión.`,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-slate-600">
            Todos los permisos se pueden encender o apagar. <span className="font-medium text-slate-800">Recomendado</span> es lo que el rol trae de
            partida.
          </p>
          <p className={cn('text-sm font-medium', aparte > 0 ? 'text-amber-700' : 'text-emerald-700')}>
            {aparte === 0 ? 'Está como se recomienda.' : `${aparte} ${aparte === 1 ? 'permiso distinto' : 'permisos distintos'} a lo recomendado.`}
          </p>
        </div>
        <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={() => setConfirmando('restablecer')}>
          Restablecer a lo recomendado
        </Button>
      </Card>

      {modulos.map(({ modulo, permisos }) => (
        <Card key={modulo} className="p-4">
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{modulo}</h3>
          <ul className="divide-y divide-slate-100">
            {permisos.map((p) => {
              const delicado = PERMISOS_META[p].delicado;
              const recomendado = recomendados.has(p);
              const encendido = elegidos.has(p);
              const extra = encendido && !recomendado;
              const apagado = !encendido && recomendado;
              return (
                <li key={p}>
                  <Checkbox
                    checked={encendido}
                    onChange={(e) => alternar(p, e.target.checked)}
                    label={
                      <span className="inline-flex flex-wrap items-center gap-2">
                        {PERMISO_DESCRIPCIONES[p]}
                        {recomendado && <Badge tone="neutral">Recomendado</Badge>}
                        {delicado && <Badge tone="danger">Delicado</Badge>}
                        {extra && <Badge tone="warning">Extra: no es recomendado</Badge>}
                        {apagado && <Badge tone="warning">Apagado: es recomendado</Badge>}
                      </span>
                    }
                  />
                </li>
              );
            })}
          </ul>
        </Card>
      ))}

      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white/95 px-1 py-3 backdrop-blur">
        <p className="inline-flex items-start gap-2 text-xs text-slate-500">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
          Se aplica a las personas de este rol cuando renueven su sesión (hasta 15 minutos). Queda en la auditoría.
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" disabled={!cambiado} onClick={() => setElegidos(new Set(inicial))}>
            Cancelar
          </Button>
          <Button disabled={!cambiado} loading={guardar.isPending} onClick={() => (pideConfirmar ? setConfirmando('guardar') : guardar.mutate())}>
            Guardar cambios
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmando === 'guardar'}
        title="Vas a cambiar permisos importantes"
        description={avisoConfirmar}
        confirmLabel="Guardar"
        loading={guardar.isPending}
        onConfirm={() => guardar.mutate()}
        onCancel={() => setConfirmando(null)}
      />
      <ConfirmDialog
        open={confirmando === 'restablecer'}
        title="¿Restablecer a lo recomendado?"
        description={`Los permisos de ${rol.nombre} vuelven a como vienen de partida. Se pierde lo que hayas cambiado.`}
        confirmLabel="Restablecer"
        loading={restablecer.isPending}
        onConfirm={() => restablecer.mutate()}
        onCancel={() => setConfirmando(null)}
      />
    </div>
  );
}

/** Roles y permisos (A-88, A-156): qué puede hacer cada rol y, por persona, qué se le agregó o quitó. Solo el super administrador. */
export function RolesPage() {
  const [vista, setVista] = useState<'rol' | 'persona'>('rol');
  return (
    <>
      <PageHeader
        title="Roles y permisos"
        subtitle="Qué puede hacer cada rol en la plataforma y, si hace falta, cada persona. El super administrador tiene todo y no se edita: se asigna desde Usuarios."
      />
      <div role="tablist" aria-label="Vista" className="mb-4 inline-flex rounded-lg bg-slate-100 p-1">
        {(
          [
            ['rol', 'Por rol'],
            ['persona', 'Por persona'],
          ] as const
        ).map(([clave, texto]) => (
          <button
            key={clave}
            type="button"
            role="tab"
            aria-selected={vista === clave}
            onClick={() => setVista(clave)}
            className={cn(
              'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
              vista === clave ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {texto}
          </button>
        ))}
      </div>
      {vista === 'rol' ? <PorRol /> : <PermisosPorPersona />}
    </>
  );
}

/** Pestaña «Por rol» (A-88): los permisos de cada rol. */
function PorRol() {
  const roles = useQuery({ queryKey: rolesService.keys.todos, queryFn: rolesService.listar });
  const [elegido, setElegido] = useState<string>('supervisor');
  const rol = roles.data?.find((r) => r.clave === elegido) ?? roles.data?.[0];

  return (
    <>
      {roles.isPending ? (
        <div className="flex justify-center py-12 text-brand-600">
          <Spinner className="size-7" />
        </div>
      ) : roles.isError || !rol ? (
        <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />
      ) : (
        <>
          <div role="tablist" aria-label="Rol" className="-mx-1 mb-4 flex gap-1 overflow-x-auto overflow-y-hidden px-1 pb-1">
            {roles.data.map((r) => (
              <button
                key={r.clave}
                type="button"
                role="tab"
                aria-selected={r.clave === rol.clave}
                onClick={() => setElegido(r.clave)}
                className={cn(
                  'shrink-0 rounded-lg px-4 py-2 text-left text-sm font-medium ring-1 ring-inset transition-colors',
                  r.clave === rol.clave ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50',
                )}
              >
                {r.nombre}
                <span className={cn('block text-xs font-normal', r.clave === rol.clave ? 'text-brand-100' : 'text-slate-500')}>
                  {r.personas} {r.personas === 1 ? 'persona' : 'personas'}
                </span>
              </button>
            ))}
          </div>
          <PanelRol key={`${rol.clave}:${rol.activos.join(',')}`} rol={rol} />
        </>
      )}
    </>
  );
}
