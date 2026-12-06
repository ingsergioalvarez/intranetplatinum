import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, RotateCcw, TriangleAlert } from 'lucide-react';
import {
  MODULOS_PERMISOS,
  PERMISOS_BASE_POR_ROL,
  PERMISOS_OCULTOS,
  PERMISOS_META,
  PERMISOS_OPCIONALES_POR_ROL,
  PERMISO_DESCRIPCIONES,
  type Permiso,
  type RolConPermisos,
} from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Button, Card, Checkbox, ConfirmDialog, EmptyState, Spinner, cn, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { PermisosPorPersona } from './PermisosPorPersona';
import { rolesService } from './roles.service';

const ORDEN_PERMISOS = Object.keys(PERMISOS_META) as Permiso[];

/** Lo que el panel de un rol muestra de un módulo: sus permisos base (con candado) y los opcionales (con casilla). */
function PanelRol({ rol }: { rol: RolConPermisos }) {
  const qc = useQueryClient();
  const base = PERMISOS_BASE_POR_ROL[rol.clave];
  const opcionales = PERMISOS_OPCIONALES_POR_ROL[rol.clave];
  const inicial = useMemo(() => new Set(opcionales.filter((p) => rol.activos.includes(p))), [opcionales, rol.activos]);
  const [elegidos, setElegidos] = useState<Set<Permiso>>(inicial);
  const [confirmando, setConfirmando] = useState<'guardar' | 'restablecer' | null>(null);

  const cambiado = elegidos.size !== inicial.size || [...elegidos].some((p) => !inicial.has(p));
  const delicadosNuevos = [...elegidos].filter((p) => !inicial.has(p) && PERMISOS_META[p].delicado);

  const refrescar = () => qc.invalidateQueries({ queryKey: rolesService.keys.todos });
  const guardar = useMutation({
    // Los permisos base siguen encendidos en esta pantalla hasta que se quiten los candados (A-209); el servidor ya acepta apagarlos.
    mutationFn: () => rolesService.guardar(rol.clave, [...base, ...elegidos]),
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
    permisos: ORDEN_PERMISOS.filter((p) => PERMISOS_META[p].modulo === modulo && !PERMISOS_OCULTOS.includes(p) && (base.includes(p) || opcionales.includes(p))),
  })).filter((m) => m.permisos.length > 0);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-sm text-slate-600">
          <span className="inline-flex items-center gap-1 font-medium text-slate-800">
            <Lock className="size-3.5" aria-hidden /> Base
          </span>{' '}
          es lo que el rol necesita para funcionar y no se puede quitar. Las casillas son opcionales.
        </p>
        {opcionales.length > 0 && (
          <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={() => setConfirmando('restablecer')}>
            Restablecer a lo recomendado
          </Button>
        )}
      </Card>

      {modulos.map(({ modulo, permisos }) => (
        <Card key={modulo} className="p-4">
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{modulo}</h3>
          <ul className="divide-y divide-slate-100">
            {permisos.map((p) => {
              const esBase = base.includes(p);
              const delicado = PERMISOS_META[p].delicado;
              return (
                <li key={p}>
                  {esBase ? (
                    <div className="flex items-start gap-3 py-2">
                      <Lock className="mt-0.5 size-5 shrink-0 text-slate-400" aria-label="Base: no se puede quitar" />
                      <span className="text-sm text-slate-700">{PERMISO_DESCRIPCIONES[p]}</span>
                    </div>
                  ) : (
                    <Checkbox
                      checked={elegidos.has(p)}
                      onChange={(e) => alternar(p, e.target.checked)}
                      label={
                        <span className="inline-flex flex-wrap items-center gap-2">
                          {PERMISO_DESCRIPCIONES[p]}
                          {delicado && <Badge tone="danger">Delicado</Badge>}
                        </span>
                      }
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      ))}

      {opcionales.length === 0 && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200 ring-inset">
          Este rol no tiene permisos opcionales: todo lo que necesita ya viene como base.
        </p>
      )}

      {opcionales.length > 0 && (
        <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white/95 px-1 py-3 backdrop-blur">
          <p className="inline-flex items-start gap-2 text-xs text-slate-500">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
            Se aplica a las personas de este rol cuando renueven su sesión (hasta 15 minutos). Queda en la auditoría.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={!cambiado} onClick={() => setElegidos(new Set(inicial))}>
              Cancelar
            </Button>
            <Button
              disabled={!cambiado}
              loading={guardar.isPending}
              onClick={() => (delicadosNuevos.length > 0 ? setConfirmando('guardar') : guardar.mutate())}
            >
              Guardar cambios
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmando === 'guardar'}
        title="Vas a encender permisos delicados"
        description={`${delicadosNuevos.map((p) => PERMISO_DESCRIPCIONES[p]).join('; ')}. Quien tenga este rol podrá hacerlo en cuanto renueve su sesión.`}
        confirmLabel="Guardar"
        loading={guardar.isPending}
        onConfirm={() => guardar.mutate()}
        onCancel={() => setConfirmando(null)}
      />
      <ConfirmDialog
        open={confirmando === 'restablecer'}
        title="¿Restablecer a lo recomendado?"
        description={`Los permisos opcionales de ${rol.nombre} vuelven a como vienen de partida. Se pierde lo que hayas cambiado.`}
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
