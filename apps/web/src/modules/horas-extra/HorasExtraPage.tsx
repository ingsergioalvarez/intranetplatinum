import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Plus } from 'lucide-react';
import { PERMISOS } from '@platinum/shared';
import { PageHeader } from '../../components/layout/AppShell';
import { Button, Card, Pagination, Spinner } from '../../components/ui';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { CapturaHorasModal } from './CapturaHorasModal';
import { HorasExtraLista } from './HorasExtraLista';
import { horasExtraService } from './horasExtra.service';

const LIMIT = 15;

/**
 * Horas extra por decidir (A-202, A-203): solo lo pendiente que le toca a quien abre la pantalla. Sin pestañas de historial ni
 * reporte: eso es del anexo del reporte de asistencia (RH). El supervisor y el administrador aprueban, rechazan o fijan la hora
 * de salida; RH decide únicamente lo que lleva 12 horas sin respuesta.
 */
export function HorasExtraPage() {
  const [page, setPage] = useState(1);
  const [capturando, setCapturando] = useState(false);
  const puedeCapturar = useAuthStore((s) => hasPermission(s.user, PERMISOS.HORAS_EXTRA_DECIDIR));
  const params = { estado: 'pendientes' as const, page, limit: LIMIT };
  const lista = useQuery({
    queryKey: horasExtraService.keys.list(params),
    queryFn: () => horasExtraService.list(params),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  return (
    <>
      <Link to="/asistencia" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Asistencia
      </Link>
      <PageHeader
        title="Horas extra por decidir"
        subtitle="Nada cuenta hasta que se aprueba. Cada decisión queda en la auditoría y le llega a RH."
        actions={
          puedeCapturar ? (
            <Button icon={<Plus className="size-4" />} onClick={() => setCapturando(true)}>
              Capturar horas
            </Button>
          ) : undefined
        }
      />
      <Card>
        {lista.isPending ? (
          <div className="flex justify-center py-12 text-brand-600">
            <Spinner className="size-7" />
          </div>
        ) : (
          <>
            <HorasExtraLista items={lista.data?.items ?? []} />
            {lista.data && <Pagination page={page} limit={LIMIT} total={lista.data.total} onPageChange={setPage} />}
          </>
        )}
      </Card>
      {capturando && <CapturaHorasModal onClose={() => setCapturando(false)} />}
    </>
  );
}
