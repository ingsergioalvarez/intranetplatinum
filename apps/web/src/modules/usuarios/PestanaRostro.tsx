import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ScanFace, Trash2, TriangleAlert } from 'lucide-react';
import { NIVEL_PARECIDO_LABEL, PERMISOS, ROLES, type NivelParecido, type Usuario } from '@platinum/shared';
import { Button, ConfirmDialog, Spinner, VisorFotos, toast } from '../../components/ui';
import { ApiError } from '../../core/api';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { formatFechaHora } from '../../core/format/fechas';
import { asistenciaService } from '../asistencia/asistencia.service';
import { puedeRevisarRostros } from '../asistencia/puedeRevisarRostros';
import { RevisionRostro } from '../asistencia/RevisionRostro';
import { CapturaRegistro } from '../asistencia/rostro/CapturaRegistro';
import { ListaConsejos } from '../asistencia/rostro/ConsejosCamara';
import { formularioRostro } from '../asistencia/rostro/registro';

/**
 * Pestaña Rostro del perfil (A-165): el rostro registrado y su revisión (aprobar o rechazar), registrarlo en persona para casos
 * raros (queda aprobado; si la cara se parece a la de otra cuenta se muestran las dos fotos y se puede registrar de todos modos),
 * eliminarlo, y los intentos recientes en su cuenta o con su cara.
 */
export function PestanaRostro({ usuario }: { usuario: Usuario }) {
  const yo = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const rostro = useQuery({ queryKey: asistenciaService.keys.rostro(usuario.id), queryFn: () => asistenciaService.rostro(usuario.id) });
  const intentos = useQuery({ queryKey: asistenciaService.keys.intentos(usuario.id), queryFn: () => asistenciaService.intentos(usuario.id) });
  const puedeRevisar = puedeRevisarRostros(yo);
  const puedeEliminar = hasPermission(yo, PERMISOS.ASISTENCIA_ELIMINAR_ROSTROS);
  // Registrar a alguien en persona solo aplica a guardias: los demás registran el suyo al checar (A-119a).
  const puedeRegistrar = puedeRevisar && usuario.rol === ROLES.GUARDIA;

  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [capturando, setCapturando] = useState(false);
  const [viendoConsejos, setViendoConsejos] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicado, setDuplicado] = useState<{ nombre: string; foto: string | null; nivel: NivelParecido | null; form: FormData } | null>(null);
  const [verFoto, setVerFoto] = useState<string | null>(null);
  const [verTodos, setVerTodos] = useState(false);

  const refrescar = () => queryClient.invalidateQueries({ queryKey: asistenciaService.keys.all });

  const guardar = useMutation({
    mutationFn: (form: FormData) => asistenciaService.registrarRostro(usuario.id, form),
    onSuccess: () => {
      toast.success('Rostro registrado');
      setCapturando(false);
      setDuplicado(null);
      void refrescar();
    },
    onError: (err, form) => {
      setCapturando(false);
      if (err instanceof ApiError && err.code === 'ROSTRO_DUPLICADO') {
        const d = (err.details ?? {}) as { rostroDe?: { nombre?: string; foto?: string }; parecido?: { nivel?: NivelParecido } };
        setDuplicado({ nombre: d.rostroDe?.nombre ?? 'otra persona', foto: d.rostroDe?.foto ?? null, nivel: d.parecido?.nivel ?? null, form });
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudo registrar el rostro');
    },
  });

  const eliminar = useMutation({
    mutationFn: () => asistenciaService.eliminarRostro(usuario.id),
    onSuccess: () => {
      toast.success('Rostro eliminado');
      setConfirmarBorrado(false);
      void refrescar();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el rostro'),
  });

  if (capturando) {
    return (
      <CapturaRegistro
        titulo={`Rostro · ${usuario.nombre}`}
        onCerrar={() => setCapturando(false)}
        guardando={guardar.isPending}
        onGuardar={(capturas) => guardar.mutate(formularioRostro(capturas))}
        textoAyuda="¿Problemas con esta cámara? Prueba con más luz o registra desde otro celular."
      />
    );
  }

  const registrado = rostro.data;
  const lista = intentos.data ?? [];
  const visibles = verTodos ? lista : lista.slice(0, 5);

  return (
    <div className="space-y-4">
      {viendoConsejos ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Para que sea reconocido a la primera, toma las fotos en las condiciones en que marcará:</p>
          <ListaConsejos />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setViendoConsejos(false)}>
              Atrás
            </Button>
            <Button
              icon={<ScanFace className="size-4" />}
              onClick={() => {
                setViendoConsejos(false);
                setCapturando(true);
              }}
            >
              Entendido, abrir cámara
            </Button>
          </div>
        </div>
      ) : rostro.isPending ? (
        <div className="flex justify-center py-10 text-brand-600">
          <Spinner className="size-7" />
        </div>
      ) : (
        <>
          {error && (
            <p role="alert" className="flex gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {error}
            </p>
          )}
          {duplicado && (
            <div role="alert" className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              <p>
                <strong>Esta cara ya está registrada en la cuenta de {duplicado.nombre}</strong>
                {duplicado.nivel && ` (parecido ${NIVEL_PARECIDO_LABEL[duplicado.nivel]})`}. No se guardó el rostro de {usuario.nombre}.
              </p>
              {duplicado.foto && <img src={duplicado.foto} alt={`Rostro registrado de ${duplicado.nombre}`} className="h-40 -scale-x-100 rounded-lg object-cover ring-1 ring-red-200" />}
              <p className="text-xs">
                Compara con la persona que tienes enfrente. Si son personas distintas, puedes registrarlo de todos modos: queda aprobado y en la bitácora con quién se parecía.
              </p>
              <Button
                variant="danger"
                loading={guardar.isPending}
                onClick={() => {
                  duplicado.form.set('forzar', 'true');
                  guardar.mutate(duplicado.form);
                }}
              >
                Son personas distintas: registrar de todos modos
              </Button>
            </div>
          )}
          {registrado ? (
            <RevisionRostro guardia={usuario} rostro={registrado} puedeRevisar={puedeRevisar} />
          ) : (
            <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              Sin rostro registrado. Se le pedirá registrarlo la primera vez que marque; mientras tanto sus marcas llevan la alerta «Sin rostro registrado».
            </p>
          )}
          {registrado?.estado === 'rechazado' && (
            <p className="flex gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              Mientras esté rechazado, no vale para checar: se le pedirá registrar su rostro de nuevo.
            </p>
          )}
          {(puedeRegistrar || (registrado && puedeEliminar)) && (
            <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 md:flex-row">
              {puedeRegistrar && (
                <Button
                  variant={registrado?.estado === 'rechazado' ? 'primary' : 'secondary'}
                  icon={<ScanFace className="size-4" />}
                  onClick={() => {
                    setError(null);
                    setViendoConsejos(true);
                  }}
                >
                  Registrar en persona
                </Button>
              )}
              {registrado && puedeEliminar && (
                <Button variant="ghost" className="text-red-700 hover:bg-red-50" icon={<Trash2 className="size-4" />} onClick={() => setConfirmarBorrado(true)}>
                  {registrado.estado === 'rechazado' ? 'Borrar este registro' : 'Eliminar rostro'}
                </Button>
              )}
            </div>
          )}
          {puedeRegistrar && <p className="text-xs text-slate-500">«Registrar en persona» es para casos raros: queda aprobado y reemplaza el registro actual.</p>}

          <section className="border-t border-slate-100 pt-3">
            <h3 className="text-sm font-semibold text-slate-900">Intentos recientes</h3>
            <p className="mb-2 text-xs text-slate-500">En su cuenta, o cuando la cámara reconoció su cara en la cuenta de otra persona.</p>
            {intentos.isPending ? (
              <Spinner className="size-5 text-brand-600" />
            ) : lista.length === 0 ? (
              <p className="text-sm text-slate-500">Sin intentos rechazados.</p>
            ) : (
              <>
                <ul className="divide-y divide-slate-100">
                  {visibles.map((i) => (
                    <li key={i.id} className="flex items-start gap-3 py-2">
                      <button type="button" className="shrink-0 overflow-hidden rounded-md border border-slate-200" aria-label="Ver la foto del intento" onClick={() => setVerFoto(i.foto)}>
                        <img src={i.foto} alt="" className="size-12 -scale-x-100 object-cover" />
                      </button>
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="text-xs text-slate-500">{formatFechaHora(i.creadaEn)}</p>
                        <p className="text-slate-800">{i.texto}</p>
                        {i.parecido && (
                          <p className="text-xs text-slate-500">
                            Parecido {NIVEL_PARECIDO_LABEL[i.parecido.nivel]} (distancia {i.parecido.distancia})
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                {lista.length > 5 && (
                  <Button variant="ghost" size="sm" onClick={() => setVerTodos((v) => !v)}>
                    {verTodos ? 'Ver menos' : `Ver los ${lista.length}`}
                  </Button>
                )}
              </>
            )}
          </section>
        </>
      )}
      <ConfirmDialog
        open={confirmarBorrado}
        title="Eliminar rostro"
        description={`Se borrarán el rostro de ${usuario.nombre} y sus fotos de registro. Sus marcas pasadas conservan su foto. Se le pedirá registrarse de nuevo la próxima vez que marque.`}
        confirmLabel="Eliminar rostro"
        variant="danger"
        loading={eliminar.isPending}
        onConfirm={() => eliminar.mutate()}
        onCancel={() => setConfirmarBorrado(false)}
      />
      <VisorFotos fotos={verFoto ? [{ url: verFoto }] : []} indice={verFoto ? 0 : null} onClose={() => setVerFoto(null)} espejo />
    </div>
  );
}
