import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, RotateCcw, Search, TriangleAlert, UserRound } from 'lucide-react';
import {
  MODULOS_PERMISOS,
  PERMISOS_AGREGABLES,
  PERMISOS_META,
  PERMISOS_OPCIONALES_POR_ROL,
  PERMISO_DESCRIPCIONES,
  ROL_DESCRIPCIONES,
  ROLES,
  type Permiso,
  type PersonaPermisos,
  type PersonaPermisosFila,
  type Rol,
} from '@platinum/shared';
import { Badge, Button, Card, Checkbox, ConfirmDialog, EmptyState, Input, Spinner, cn, toast } from '../../components/ui';
import { mensajeDeError } from '../../core/api';
import { rolesService } from './roles.service';

const ORDEN_PERMISOS = Object.keys(PERMISOS_META) as Permiso[];

/** Roles que se pueden filtrar en la lista. */
const ROLES_FILTRO = Object.values(ROLES) as Rol[];

/**
 * Roles y permisos, pestaña «Por persona» (A-156): la lista de personas y, al elegir a una, sus permisos. Cada persona tiene
 * los de su rol; aquí se le agregan permisos o se le quitan opcionales sin tocar a los demás de su rol. Solo el super
 * administrador llega a esta pantalla.
 */
export function PermisosPorPersona() {
  const lista = useQuery({ queryKey: rolesService.keys.personas, queryFn: rolesService.personas });
  const [buscar, setBuscar] = useState('');
  const [rolFiltro, setRolFiltro] = useState<Rol | ''>('');
  const [elegido, setElegido] = useState<number | null>(null);

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return (lista.data ?? []).filter((p) => (!rolFiltro || p.rol === rolFiltro) && (!q || p.nombre.toLowerCase().includes(q)));
  }, [lista.data, buscar, rolFiltro]);

  if (lista.isPending) {
    return (
      <div className="flex justify-center py-12 text-brand-600">
        <Spinner className="size-7" />
      </div>
    );
  }
  if (lista.isError) return <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
      {/* En celular, la lista y el detalle se alternan; en escritorio van lado a lado. */}
      <Card className={cn('p-3 lg:block', elegido !== null && 'hidden')}>
        <div className="space-y-2 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <Input
              type="search"
              aria-label="Buscar persona"
              placeholder="Buscar persona…"
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            aria-label="Filtrar por rol"
            value={rolFiltro}
            onChange={(e) => setRolFiltro(e.target.value as Rol | '')}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">Todos los roles</option>
            {ROLES_FILTRO.map((r) => (
              <option key={r} value={r}>
                {ROL_DESCRIPCIONES[r]}
              </option>
            ))}
          </select>
        </div>
        {visibles.length === 0 ? (
          <p className="px-1 py-6 text-center text-sm text-slate-500">Nadie coincide con la búsqueda.</p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
            {visibles.map((p) => (
              <FilaPersona key={p.id} persona={p} activa={p.id === elegido} onElegir={() => setElegido(p.id)} />
            ))}
          </ul>
        )}
        <p className="pt-3 text-xs text-slate-500">Los super administradores no aparecen: lo tienen todo.</p>
      </Card>

      <div className={cn('min-w-0', elegido === null && 'hidden lg:block')}>
        {elegido === null ? (
          <Card className="p-6">
            <EmptyState icon={<UserRound className="size-10" />} title="Elige a una persona" description="Verás sus permisos y podrás agregarle o quitarle alguno." />
          </Card>
        ) : (
          <PanelPersona key={elegido} id={elegido} onVolver={() => setElegido(null)} />
        )}
      </div>
    </div>
  );
}

function FilaPersona({ persona, activa, onElegir }: { persona: PersonaPermisosFila; activa: boolean; onElegir: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onElegir}
        aria-current={activa}
        className={cn('flex w-full items-center gap-3 px-2 py-2.5 text-left transition-colors hover:bg-slate-50', activa && 'bg-brand-50')}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-slate-900">{persona.nombre}</span>
          <span className="block truncate text-xs text-slate-500">{ROL_DESCRIPCIONES[persona.rol]}</span>
        </span>
        {persona.personalizados > 0 && <Badge tone="warning">{persona.personalizados} personalizado{persona.personalizados === 1 ? '' : 's'}</Badge>}
      </button>
    </li>
  );
}

function PanelPersona({ id, onVolver }: { id: number; onVolver: () => void }) {
  const datos = useQuery({ queryKey: rolesService.keys.persona(id), queryFn: () => rolesService.persona(id) });
  if (datos.isPending) {
    return (
      <div className="flex justify-center py-12 text-brand-600">
        <Spinner className="size-7" />
      </div>
    );
  }
  if (datos.isError) return <EmptyState title="No se pudo cargar" description="Revisa tu conexión e intenta de nuevo." />;
  // Se reinicia cuando cambia lo guardado, para que las casillas partan siempre de lo que hay en el servidor.
  return <Detalle key={`${datos.data.concedidos.join(',')}|${datos.data.quitados.join(',')}`} persona={datos.data} onVolver={onVolver} />;
}

function Detalle({ persona, onVolver }: { persona: PersonaPermisos; onVolver: () => void }) {
  const qc = useQueryClient();
  const opcionales = PERMISOS_OPCIONALES_POR_ROL[persona.rol];
  const agregables = useMemo(() => new Set<Permiso>(PERMISOS_AGREGABLES), []);

  const [concedidos, setConcedidos] = useState<Set<Permiso>>(new Set(persona.concedidos));
  const [quitados, setQuitados] = useState<Set<Permiso>>(new Set(persona.quitados));
  const [confirmando, setConfirmando] = useState<'guardar' | 'volver' | null>(null);

  const igual = (a: Set<Permiso>, b: readonly Permiso[]) => a.size === b.length && b.every((p) => a.has(p));
  const cambiado = !igual(concedidos, persona.concedidos) || !igual(quitados, persona.quitados);
  const delicadosNuevos = [...concedidos].filter((p) => !persona.concedidos.includes(p) && PERMISOS_META[p].delicado);
  const totalAjustes = concedidos.size + quitados.size;

  const guardar = useMutation({
    mutationFn: (vacio: boolean) => rolesService.guardarPersona(persona.id, vacio ? [] : [...concedidos], vacio ? [] : [...quitados]),
    onSuccess: (_r, vacio) => {
      void qc.invalidateQueries({ queryKey: rolesService.keys.personas });
      void qc.invalidateQueries({ queryKey: rolesService.keys.persona(persona.id) });
      setConfirmando(null);
      toast.success(
        vacio
          ? `${persona.nombre} vuelve a tener los permisos de su rol.`
          : `Permisos guardados. Se aplican cuando ${persona.nombre} renueve su sesión (hasta 15 minutos).`,
      );
    },
    onError: (e) => {
      setConfirmando(null);
      toast.error(mensajeDeError(e));
    },
  });

  const alternar = (set: React.Dispatch<React.SetStateAction<Set<Permiso>>>, p: Permiso, activo: boolean) =>
    set((actual) => {
      const nuevo = new Set(actual);
      if (activo) nuevo.add(p);
      else nuevo.delete(p);
      return nuevo;
    });

  const modulos = MODULOS_PERMISOS.map((modulo) => ({
    modulo,
    // Todo lo que trae su rol, y lo que se le puede agregar.
    permisos: ORDEN_PERMISOS.filter((p) => PERMISOS_META[p].modulo === modulo && (persona.delRol.includes(p) || agregables.has(p))),
  })).filter((m) => m.permisos.length > 0);

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} aria-label="Volver a la lista" onClick={onVolver} className="lg:hidden" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold text-slate-900">{persona.nombre}</h2>
            <p className="text-sm text-slate-600">
              {persona.rolNombre} ·{' '}
              {totalAjustes > 0 ? (
                <span className="font-medium text-amber-700">
                  {totalAjustes} permiso{totalAjustes === 1 ? '' : 's'} distinto{totalAjustes === 1 ? '' : 's'} a su rol
                </span>
              ) : (
                'Tiene los permisos de su rol'
              )}
            </p>
          </div>
          {(persona.concedidos.length > 0 || persona.quitados.length > 0) && (
            <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={() => setConfirmando('volver')}>
              <span className="hidden sm:inline">Volver a los del rol</span>
              <span className="sm:hidden">Del rol</span>
            </Button>
          )}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          <li className="inline-flex items-center gap-1">
            <Lock className="size-3.5 text-slate-400" aria-hidden /> Base del rol: no se quita
          </li>
          <li>
            <Badge tone="neutral">del rol</Badge> lo trae su rol
          </li>
          <li>
            <Badge tone="success">agregado</Badge> solo a esta persona
          </li>
          <li>
            <Badge tone="warning">quitado</Badge> solo a esta persona
          </li>
        </ul>
      </Card>

      {modulos.map(({ modulo, permisos }) => (
        <Card key={modulo} className="p-4">
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{modulo}</h3>
          <ul className="divide-y divide-slate-100">
            {permisos.map((p) => {
              const delicado = PERMISOS_META[p].delicado;
              const delRol = persona.delRol.includes(p);
              const esBase = persona.base.includes(p);
              const puedeQuitarse = delRol && opcionales.includes(p);
              if (esBase || (delRol && !puedeQuitarse)) {
                return (
                  <li key={p}>
                    <div className="flex items-start gap-3 py-2">
                      <Lock className="mt-0.5 size-5 shrink-0 text-slate-400" aria-label="Base del rol: no se puede quitar" />
                      <span className="text-sm text-slate-700">{PERMISO_DESCRIPCIONES[p]}</span>
                    </div>
                  </li>
                );
              }
              const quitado = quitados.has(p);
              const agregado = concedidos.has(p);
              return (
                <li key={p} className={cn((quitado || agregado) && 'rounded-lg bg-slate-50')}>
                  <Checkbox
                    checked={delRol ? !quitado : agregado}
                    onChange={(e) => (delRol ? alternar(setQuitados, p, !e.target.checked) : alternar(setConcedidos, p, e.target.checked))}
                    label={
                      <span className="inline-flex flex-wrap items-center gap-2">
                        {PERMISO_DESCRIPCIONES[p]}
                        {delicado && <Badge tone="danger">Delicado</Badge>}
                        {delRol && !quitado && <Badge tone="neutral">del rol</Badge>}
                        {delRol && quitado && <Badge tone="warning">quitado</Badge>}
                        {!delRol && agregado && <Badge tone="success">agregado</Badge>}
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
          Se aplica a {persona.nombre} cuando renueve su sesión (hasta 15 minutos). Queda en la auditoría. Si le cambian el rol, estos ajustes se borran.
        </p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            disabled={!cambiado}
            onClick={() => {
              setConcedidos(new Set(persona.concedidos));
              setQuitados(new Set(persona.quitados));
            }}
          >
            Cancelar
          </Button>
          <Button
            disabled={!cambiado}
            loading={guardar.isPending && confirmando !== 'volver'}
            onClick={() => (delicadosNuevos.length > 0 ? setConfirmando('guardar') : guardar.mutate(false))}
          >
            Guardar cambios
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmando === 'guardar'}
        title="Vas a darle permisos delicados"
        description={`${delicadosNuevos.map((p) => PERMISO_DESCRIPCIONES[p]).join('; ')}. ${persona.nombre} podrá hacerlo en cuanto renueve su sesión.`}
        confirmLabel="Guardar"
        loading={guardar.isPending}
        onConfirm={() => guardar.mutate(false)}
        onCancel={() => setConfirmando(null)}
      />
      <ConfirmDialog
        open={confirmando === 'volver'}
        title="¿Volver a los permisos de su rol?"
        description={`${persona.nombre} dejará de tener lo que se le agregó o quitó y quedará con los permisos de ${persona.rolNombre}.`}
        confirmLabel="Volver a los del rol"
        loading={guardar.isPending}
        onConfirm={() => guardar.mutate(true)}
        onCancel={() => setConfirmando(null)}
      />
    </div>
  );
}
