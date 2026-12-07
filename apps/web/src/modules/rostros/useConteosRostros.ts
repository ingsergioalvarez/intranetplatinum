import { useQuery } from '@tanstack/react-query';
import { PERMISOS } from '@platinum/shared';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { hoyLocal } from '../../core/format/fechas';
import { alertasRostroService } from '../alertas-rostro/alertasRostro.service';
import { asistenciaService } from '../asistencia/asistencia.service';

/**
 * Lo que hay por atender en el módulo Rostros (A-217): registros por revisar, incidencias de rostro sin atender y personas con alertas.
 * Cada consulta solo se hace si la persona tiene el permiso de esa pestaña; las demás cuentan 0. Comparten consulta (y caché) con las
 * pantallas, así que los números coinciden.
 */
export function useConteosRostros() {
  const user = useAuthStore((s) => s.user);
  const revisa = hasPermission(user, PERMISOS.ASISTENCIA_REVISAR_ROSTROS);
  const leeBitacora = hasPermission(user, PERMISOS.BITACORA_GESTIONAR) || hasPermission(user, PERMISOS.BITACORA_VER);
  const verAlertas = revisa && hasPermission(user, PERMISOS.USUARIOS_PERFIL);
  const mes = hoyLocal().slice(0, 7);

  const registros = useQuery({ queryKey: asistenciaService.keys.pendientes, queryFn: asistenciaService.rostrosPendientes, refetchInterval: 60_000, enabled: revisa });
  const incidencias = useQuery({
    queryKey: asistenciaService.keys.incidenciasPorGuardia(mes),
    queryFn: () => asistenciaService.incidenciasPorGuardia(mes),
    refetchInterval: 60_000,
    enabled: revisa && leeBitacora,
  });
  const alertas = useQuery({ queryKey: alertasRostroService.keys.lista({}), queryFn: () => alertasRostroService.lista({}), refetchInterval: 60_000, enabled: verAlertas });

  const n = {
    registros: registros.data?.length ?? 0,
    incidencias: incidencias.data?.reduce((t, f) => t + f.pendientesRostro, 0) ?? 0,
    alertas: alertas.data?.personas ?? 0,
  };
  return {
    ...n,
    total: n.registros + n.incidencias + n.alertas,
    cargando: (revisa && registros.isPending) || (revisa && leeBitacora && incidencias.isPending) || (verAlertas && alertas.isPending),
  };
}
