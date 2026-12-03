import { useQuery } from '@tanstack/react-query';
import { ScanFace, User } from 'lucide-react';
import { PERMISOS, ROL_DESCRIPCIONES, type Usuario } from '@platinum/shared';
import { Badge } from '../../components/ui';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { asistenciaService } from '../asistencia/asistencia.service';
import { EstadoRostroBadge } from '../asistencia/RevisionRostro';
import { estadoUsuario } from './estadoUsuario';
import { ROLES_CON_ROSTRO } from './rolesConRostro';

/**
 * Encabezado del perfil (A-165): la foto del rostro registrado (o un círculo gris si no tiene), quién es y cómo está, para
 * que se vea de un vistazo antes de abrir cualquier pestaña.
 */
export function PerfilEncabezado({ usuario }: { usuario: Usuario }) {
  const yo = useAuthStore((s) => s.user);
  const conRostro = ROLES_CON_ROSTRO.includes(usuario.rol);
  const rostro = useQuery({
    queryKey: asistenciaService.keys.rostro(usuario.id),
    queryFn: () => asistenciaService.rostro(usuario.id),
    enabled: conRostro && hasPermission(yo, PERMISOS.ASISTENCIA_ROSTROS),
  });
  const estado = estadoUsuario(usuario);
  const foto = rostro.data?.fotoUrl;

  return (
    <div className="mb-3 flex items-center gap-3">
      {foto ? (
        <img src={foto} alt={`Rostro registrado de ${usuario.nombre}`} className="size-16 shrink-0 rounded-full object-cover ring-2 ring-slate-200" />
      ) : (
        <div className="grid size-16 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 ring-2 ring-slate-200" aria-label="Sin rostro registrado">
          {conRostro ? <ScanFace className="size-8" aria-hidden /> : <User className="size-8" aria-hidden />}
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="truncate text-sm text-slate-600">
          {ROL_DESCRIPCIONES[usuario.rol]}
          {usuario.sitio && ` · ${usuario.sitio.nombre}`}
          {usuario.esComodin && ' · comodín'}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={estado.tone}>{estado.label}</Badge>
          {conRostro &&
            !rostro.isPending &&
            (rostro.data ? <EstadoRostroBadge estado={rostro.data.estado} /> : <Badge tone="neutral">Sin rostro registrado</Badge>)}
        </div>
      </div>
    </div>
  );
}
