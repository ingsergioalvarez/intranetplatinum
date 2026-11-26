import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Building2 } from 'lucide-react';
import {
  PERMISOS,
  ROL_DESCRIPCIONES,
  TIPO_MARCACION_LABEL,
  type Rol,
  type TableroChecadas,
} from '@platinum/shared';
import { Badge, Button, Card, Checkbox, VisorFotos, cn } from '../../components/ui';
import { hasPermission, useAuthStore } from '../../core/auth/authStore';
import { zonasService } from '../zonas/zonas.service';
import { ErrorDelMapa } from '../zonas/ErrorDelMapa';
import { MapaChecadas } from './MapaChecadas';
import {
  COLOR_EN_ZONA,
  COLOR_FUERA,
  COLOR_OFICINA,
  colorDe,
  conUbicacion,
  ultimaConUbicacion,
  type ItemMapa,
} from './mapaUtil';
import { horaDe } from './tableroUtil';

const rolDe = (rol: string) => ROL_DESCRIPCIONES[rol as Rol] ?? rol;

/**
 * Pestaña "Mapa" de Checadas de zonas (A-130): a la izquierda la lista de personas con su última checada y a la derecha el
 * mapa. Al elegir a alguien se ve su recorrido del día. Usa los mismos datos y filtros (día, zona, nombre) de la tabla.
 */
export function VistaMapaChecadas({ data }: { data: TableroChecadas }) {
  const usuario = useAuthStore((s) => s.user);
  const puedeVerZonas = hasPermission(usuario, PERMISOS.ZONAS_GESTIONAR);
  const [mostrarZonas, setMostrarZonas] = useState(true);
  const [mostrarSitios, setMostrarSitios] = useState(false);
  const [elegido, setElegido] = useState<string | null>(null);
  const [foto, setFoto] = useState<{ url: string; titulo: string } | null>(null);

  // Las zonas y los sitios solo se piden a quien puede verlas (la pantalla de zonas pide el mismo permiso).
  const fondo = useQuery({
    queryKey: zonasService.keys.lista(false),
    queryFn: () => zonasService.list(false),
    enabled: puedeVerZonas,
  });

  const { items, oficina } = useMemo(() => {
    const personas: ItemMapa[] = data.personas.map((f) => ({
      key: `p${f.persona.id}`,
      nombre: f.persona.nombre,
      detalle: rolDe(f.persona.rol),
      checadas: [f.entrada, f.inicioComida, f.finComida, f.salida].filter((c) => c !== null),
    }));
    const guardias: ItemMapa[] = data.oficina.map((o) => ({
      key: `o${o.entrada.id}`,
      nombre: o.guardia.nombre,
      detalle: 'Guardia en oficina',
      checadas: [o.entrada, o.salida].filter((c) => c !== null),
    }));
    return { items: [...personas, ...guardias], oficina: new Set(guardias.map((g) => g.key)) };
  }, [data]);

  const conPunto = items.filter((i) => ultimaConUbicacion(i));
  const fuera = conPunto.filter((i) => ultimaConUbicacion(i)!.fueraDeZona).length;
  const sinUbicacion = items.filter((i) => i.checadas.length > 0 && !ultimaConUbicacion(i)).length;
  const sinChecar = items.filter((i) => i.checadas.length === 0).length;
  // Si el elegido ya no está en la lista (otro día o filtro), se vuelve a todos.
  const sel = items.find((i) => i.key === elegido) ?? null;

  const renglon = (i: ItemMapa) => {
    const ultima = ultimaConUbicacion(i);
    const ultimaCualquiera = i.checadas[i.checadas.length - 1] ?? null;
    const activo = sel?.key === i.key;
    const color = ultima ? colorDe(ultima, oficina.has(i.key)) : '#cbd5e1';
    return (
      <li key={i.key}>
        <button
          type="button"
          onClick={() => setElegido(activo ? null : i.key)}
          aria-pressed={activo}
          className={cn(
            'flex w-full items-start gap-2.5 px-3 py-2.5 text-left hover:bg-slate-50',
            activo && 'bg-brand-50',
            !ultima && 'text-slate-500',
          )}
        >
          <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-slate-900">{i.nombre}</span>
            <span className="block truncate text-xs text-slate-500">
              {ultimaCualquiera
                ? `${TIPO_MARCACION_LABEL[ultimaCualquiera.tipo]} ${horaDe(ultimaCualquiera.registradaEn)}`
                : 'Sin checar'}
              {' · '}
              {ultima
                ? ultima.zona
                  ? ultima.zona.nombre
                  : ultima.fueraDeZona
                    ? 'Fuera de zona'
                    : i.detalle
                : ultimaCualquiera
                  ? 'Sin ubicación'
                  : i.detalle}
            </span>
          </span>
        </button>
      </li>
    );
  };

  const personasItems = items.filter((i) => !oficina.has(i.key));
  const oficinaItems = items.filter((i) => oficina.has(i.key));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="text-slate-600">
          <b>{conPunto.length}</b> con ubicación · <span style={{ color: COLOR_EN_ZONA }}>●</span>{' '}
          {conPunto.length - fuera} en zona · <span style={{ color: COLOR_FUERA }}>●</span> {fuera} fuera ·{' '}
          {sinUbicacion} sin ubicación · {sinChecar} sin checar
        </span>
        {puedeVerZonas && (
          <span className="ml-auto flex flex-wrap gap-4">
            <Checkbox
              label="Zonas"
              checked={mostrarZonas}
              onChange={(e) => setMostrarZonas(e.target.checked)}
            />
            <Checkbox
              label="Sitios"
              checked={mostrarSitios}
              onChange={(e) => setMostrarSitios(e.target.checked)}
            />
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[20rem_1fr]">
        {/* En celular el mapa va arriba y la lista abajo. */}
        <div className="order-2 space-y-3 lg:order-1">
          {sel && (
            <Card className="p-3">
              <Button
                variant="secondary"
                size="sm"
                icon={<ArrowLeft className="size-4" />}
                onClick={() => setElegido(null)}
              >
                Volver a todos
              </Button>
              <p className="mt-2 text-sm font-semibold text-slate-900">{sel.nombre}</p>
              <p className="mb-2 text-xs text-slate-500">{sel.detalle}</p>
              {sel.checadas.length === 0 ? (
                <p className="text-sm text-slate-500">No ha checado este día.</p>
              ) : (
                <ol className="space-y-2">
                  {(() => {
                    let n = 0;
                    return sel.checadas.map((c) => {
                      const numero = conUbicacion(c) ? ++n : null;
                      return (
                        <li key={c.id} className="flex items-start gap-2 text-sm">
                          <span
                            className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                            style={{ background: numero ? colorDe(c, oficina.has(sel.key)) : '#cbd5e1' }}
                          >
                            {numero ?? '–'}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="font-medium text-slate-900">{TIPO_MARCACION_LABEL[c.tipo]}</span>{' '}
                            · {horaDe(c.registradaEn)}
                            <span className="block text-xs text-slate-600">
                              {c.zona
                                ? c.zona.nombre
                                : c.fueraDeZona
                                  ? `Fuera de zona${c.motivoFuera ? ` · ${c.motivoFuera}` : ''}`
                                  : `Sin ubicación${c.nota ? ` · ${c.nota}` : ''}`}
                            </span>
                            {c.alertas.length > 0 && (
                              <Badge tone="warning">
                                {c.alertas.length === 1 ? '1 alerta' : `${c.alertas.length} alertas`}
                              </Badge>
                            )}
                          </span>
                          {c.foto && (
                            <button
                              type="button"
                              aria-label={`Ver la foto de ${TIPO_MARCACION_LABEL[c.tipo]} de ${sel.nombre}`}
                              onClick={() =>
                                setFoto({
                                  url: c.foto!,
                                  titulo: `${TIPO_MARCACION_LABEL[c.tipo]} · ${sel.nombre}`,
                                })
                              }
                            >
                              <img
                                src={c.foto}
                                alt=""
                                className="size-9 rounded-md object-cover ring-1 ring-slate-200"
                              />
                            </button>
                          )}
                        </li>
                      );
                    });
                  })()}
                </ol>
              )}
            </Card>
          )}

          <Card>
            <h2 className="border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-900">
              Supervisores y administradores
            </h2>
            {personasItems.length === 0 ? (
              <p className="px-3 py-4 text-sm text-slate-500">No hay personas con esos filtros.</p>
            ) : (
              <ul className="divide-y divide-slate-100">{personasItems.map(renglon)}</ul>
            )}
          </Card>
          {oficinaItems.length > 0 && (
            <Card>
              <h2 className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-900">
                <Building2 className="size-4" aria-hidden style={{ color: COLOR_OFICINA }} /> Guardias en
                oficinas
              </h2>
              <ul className="divide-y divide-slate-100">{oficinaItems.map(renglon)}</ul>
            </Card>
          )}
        </div>

        <div className="order-1 h-[55vh] min-h-72 lg:order-2 lg:h-[calc(100vh-14rem)] lg:min-h-96">
          <ErrorDelMapa className="h-full w-full">
            <MapaChecadas
              items={items}
              oficina={oficina}
              zonas={fondo.data?.zonas ?? []}
              sitios={fondo.data?.sitios ?? []}
              mostrarZonas={puedeVerZonas && mostrarZonas}
              mostrarSitios={puedeVerZonas && mostrarSitios}
              elegido={sel?.key ?? null}
              onElegir={setElegido}
              className="h-full w-full overflow-hidden rounded-xl border border-slate-200"
            />
          </ErrorDelMapa>
        </div>
      </div>

      <VisorFotos fotos={foto ? [foto] : []} indice={foto ? 0 : null} onClose={() => setFoto(null)} espejo />
    </div>
  );
}
