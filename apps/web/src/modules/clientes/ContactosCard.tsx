import { useState } from 'react';
import { KeyRound, Plus, Users } from 'lucide-react';
import { MAX_ACCESOS_CLIENTE, type ClienteDetalle, type Contacto } from '@platinum/shared';
import { Badge, Button, Card, CardHeader, EmptyState } from '../../components/ui';
import { PasswordTemporalModal } from '../usuarios/PasswordTemporalModal';
import { ContactoModal, type PasswordNuevoAcceso } from './ContactoModal';

/** Etiqueta de cada contacto según su acceso a la intranet: principal, con acceso, acceso quitado o respaldo. */
function EtiquetaAcceso({ contacto }: { contacto: Contacto }) {
  const a = contacto.acceso;
  if (a?.activo) {
    return (
      <Badge tone="brand">
        <KeyRound className="mr-1 size-3" aria-hidden />
        {contacto.esResponsable ? 'Acceso · Principal' : 'Acceso'}
      </Badge>
    );
  }
  if (a) return <Badge tone="neutral">Acceso quitado</Badge>;
  return <Badge tone="neutral">Respaldo</Badge>;
}

/**
 * Contactos del cliente y su acceso a la intranet, en una sola tarjeta (A-101): hasta 2 contactos con acceso (el primero
 * es el principal) y los demás de respaldo. El acceso se da y se quita desde la ficha de cada contacto.
 */
export function ContactosCard({
  cliente,
  puedeEditar,
  puedeAcceso,
}: {
  cliente: ClienteDetalle;
  puedeEditar: boolean;
  puedeAcceso: boolean;
}) {
  const [abierto, setAbierto] = useState<{ contacto: Contacto | null } | null>(null);
  const [password, setPassword] = useState<PasswordNuevoAcceso | null>(null);
  const conAcceso = cliente.contactos.filter((c) => c.acceso?.activo).length;

  return (
    <Card className="md:col-span-2">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Users className="size-4 text-slate-400" />
            Contactos y acceso a la intranet
          </span>
        }
        subtitle={`${cliente.contactos.length} ${cliente.contactos.length === 1 ? 'contacto' : 'contactos'} · ${conAcceso} de ${MAX_ACCESOS_CLIENTE} con acceso`}
        actions={
          puedeEditar && (
            <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAbierto({ contacto: null })}>
              Agregar contacto
            </Button>
          )
        }
      />
      {conAcceso === 0 && cliente.contactos.length > 0 && (
        <p className="mx-4 mb-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200 ring-inset">
          Ningún contacto tiene acceso a la intranet: el cliente no puede ver sus sitios. Abre un contacto y dale acceso.
        </p>
      )}
      {cliente.contactos.length === 0 ? (
        <EmptyState
          title="Sin contactos"
          description="Agrega al contacto principal y dale acceso a la intranet para que el cliente vea sus sitios, guardias y reportes."
        />
      ) : (
        <ul className="divide-y divide-slate-100">
          {cliente.contactos.map((ct) => (
            <li key={ct.id}>
              <button
                type="button"
                onClick={() => setAbierto({ contacto: ct })}
                className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 active:bg-slate-100"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900">
                    {ct.nombre}
                    {ct.puesto && <span className="font-normal text-slate-500"> · {ct.puesto}</span>}
                  </p>
                  <p className="truncate text-sm text-slate-500">
                    {[ct.telefono && `Tel. ${ct.telefono}`, ct.celular && `Personal ${ct.celular}`, ct.email].filter(Boolean).join(' · ') ||
                      'Sin datos de contacto'}
                  </p>
                  {ct.acceso?.activo && ct.acceso.debeCambiarPassword && <p className="text-xs text-amber-700">Aún no cambia su contraseña temporal</p>}
                </div>
                <div className="shrink-0">
                  <EtiquetaAcceso contacto={ct} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {abierto && (
        <ContactoModal
          key={abierto.contacto?.id ?? 'nuevo'}
          clienteId={cliente.id}
          contacto={abierto.contacto}
          readOnly={!puedeEditar}
          puedeAcceso={puedeAcceso}
          accesosActivos={conAcceso}
          onPassword={setPassword}
          onClose={() => setAbierto(null)}
        />
      )}
      <PasswordTemporalModal
        titulo="Acceso a la intranet"
        resultado={password}
        onClose={() => setPassword(null)}
      />
    </Card>
  );
}
