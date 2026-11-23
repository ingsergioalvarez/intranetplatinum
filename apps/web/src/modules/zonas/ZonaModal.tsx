import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Crosshair, Eraser, Undo2 } from 'lucide-react';
import {
  FORMA_ZONA_LABEL,
  FORMAS_ZONA,
  ZONA_PUNTOS_MIN,
  ZONA_RADIO_MAX_M,
  ZONA_RADIO_MIN_M,
  parseCoordenadas,
  textoRadio,
  zonaSchema,
  type FormaZona,
  type PuntoZona,
  type SitioEnMapa,
  type Zona,
  type ZonaInput,
} from '@platinum/shared';
import { ApiError, mensajeDeError } from '../../core/api';
import { erroresDeCampos } from '../../core/forms/fieldErrors';
import { Button, Checkbox, ConfirmDialog, FormField, FormModal, Input, Textarea, cn, toast } from '../../components/ui';
import { EditorZonaMapa } from './EditorZonaMapa';
import { colorZona } from './colores';
import { zonasService } from './zonas.service';

const RADIO_INICIAL = '5000';

const numero = (v: string) => (v.trim() === '' ? NaN : Number(v));

/**
 * Alta y edición de una zona (A-117): nombre, si es la base principal y su forma. Círculo: centro (en el mapa o con
 * coordenadas) y radio de 100 m a 50 km. Dibujada: las esquinas que se toquen en el mapa. De baja no se edita: se
 * reactiva. Las zonas no se borran.
 */
export function ZonaModal({
  zona,
  contexto,
  siguienteOrden,
  onClose,
}: {
  zona: Zona | null;
  contexto: { zonas: Zona[]; sitios: SitioEnMapa[] };
  /** Posición que tendrá una zona nueva (da su color). */
  siguienteOrden: number;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const deBaja = !!zona?.deletedAt;
  const [nombre, setNombre] = useState(zona?.nombre ?? '');
  const [esBase, setEsBase] = useState(zona?.esBase ?? false);
  const [forma, setForma] = useState<FormaZona>(zona?.forma ?? 'circulo');
  const [lat, setLat] = useState(zona && zona.forma === 'circulo' ? String(zona.lat) : '');
  const [lng, setLng] = useState(zona && zona.forma === 'circulo' ? String(zona.lng) : '');
  const [radio, setRadio] = useState(zona?.radioM ? String(zona.radioM) : RADIO_INICIAL);
  const [puntos, setPuntos] = useState<PuntoZona[]>(zona?.puntos ?? []);
  const [notas, setNotas] = useState(zona?.notas ?? '');
  const [pegado, setPegado] = useState('');
  const [ubicando, setUbicando] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [confirmarBaja, setConfirmarBaja] = useState(false);

  const color = colorZona(zona?.orden ?? siguienteOrden);
  const otraBase = contexto.zonas.find((z) => z.esBase && !z.deletedAt && z.id !== zona?.id);
  const nLat = numero(lat);
  const nLng = numero(lng);
  const centro = useMemo(
    () => (Number.isFinite(nLat) && Number.isFinite(nLng) && Math.abs(nLat) <= 90 && Math.abs(nLng) <= 180 ? { lat: nLat, lng: nLng } : null),
    [nLat, nLng],
  );
  const nRadio = numero(radio);
  const radioM = Number.isFinite(nRadio) && nRadio > 0 ? Math.min(ZONA_RADIO_MAX_M, nRadio) : null;
  const leidas = pegado.trim() ? parseCoordenadas(pegado) : null;

  const limpiar = <K extends string>(campo: K) => setErrores((e) => ({ ...e, [campo]: '' }));

  const alPegar = (texto: string) => {
    setPegado(texto);
    const c = parseCoordenadas(texto);
    if (c) {
      setLat(String(c.lat));
      setLng(String(c.lng));
    }
  };
  const usarUbicacion = () => {
    if (!navigator.geolocation) return toast.error('Este dispositivo no permite obtener la ubicación');
    setUbicando(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLat(coords.latitude.toFixed(7));
        setLng(coords.longitude.toFixed(7));
        setPegado('');
        setUbicando(false);
      },
      () => {
        setUbicando(false);
        toast.error('No se pudo obtener la ubicación. Revisa los permisos del navegador.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const refrescar = () => void qc.invalidateQueries({ queryKey: zonasService.keys.all });

  // Al dar de baja: qué supervisores se quedarían sin ninguna zona activa (A-118).
  const supervisoresDeLaZona = useQuery({
    queryKey: zonasService.keys.deZona(zona?.id ?? 0),
    queryFn: () => zonasService.deZona(zona!.id),
    enabled: confirmarBaja && !!zona,
  });
  const sinZona = (supervisoresDeLaZona.data?.asignados ?? []).filter((s) => s.otrasZonas === 0);

  const guardar = useMutation({
    mutationFn: (data: ZonaInput) => (zona ? zonasService.actualizar(zona.id, data) : zonasService.crear(data)),
    onSuccess: () => {
      refrescar();
      toast.success(zona ? 'Zona actualizada' : 'Zona creada');
      onClose();
    },
    onError: (e) => {
      const campos = e instanceof ApiError ? e.fieldErrors : {};
      if (Object.keys(campos).length > 0) setErrores(campos as Record<string, string>);
      else toast.error(mensajeDeError(e));
    },
  });

  const baja = useMutation({
    mutationFn: () => (deBaja ? zonasService.reactivar(zona!.id) : zonasService.baja(zona!.id)),
    onSuccess: () => {
      refrescar();
      toast.success(deBaja ? 'Zona reactivada' : 'Zona dada de baja');
      onClose();
    },
    onError: (e) => {
      setConfirmarBaja(false);
      toast.error(mensajeDeError(e));
    },
  });

  const enviar = () => {
    const entrada: ZonaInput =
      forma === 'circulo'
        ? { nombre, esBase, forma, lat, lng, radioM: radio, notas }
        : { nombre, esBase, forma, puntos, notas };
    const r = zonaSchema.safeParse(entrada);
    if (!r.success) {
      setErrores(erroresDeCampos(r.error) as Record<string, string>);
      return;
    }
    setErrores({});
    guardar.mutate(entrada);
  };

  return (
    <>
      <FormModal
        title={zona ? (deBaja ? 'Zona de baja' : 'Editar zona') : 'Nueva zona'}
        description="Dónde pueden checar supervisores y administradores"
        size="lg"
        onClose={onClose}
        onSubmit={enviar}
        submitLabel="Guardar"
        loading={guardar.isPending}
        readOnly={deBaja}
        secondaryAction={
          zona && (
            <Button
              variant={deBaja ? 'secondary' : 'danger'}
              loading={baja.isPending}
              onClick={() => (deBaja ? baja.mutate() : setConfirmarBaja(true))}
            >
              {deBaja ? 'Reactivar' : 'Dar de baja'}
            </Button>
          )
        }
      >
        {deBaja && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Esta zona está de baja: ya no se usa. Reactívala para editarla.</p>}

        <fieldset disabled={deBaja} className="space-y-4">
          <FormField label="Nombre" required error={errores.nombre}>
            <Input
              value={nombre}
              onChange={(e) => {
                setNombre(e.target.value);
                limpiar('nombre');
              }}
              placeholder="Ej. Zona A, Oficinas Platinum"
              autoFocus={!zona}
            />
          </FormField>

          <div>
            <Checkbox
              label="Base principal"
              description={
                otraBase
                  ? `Hoy la base es «${otraBase.nombre}»; si marcas esta, la reemplaza.`
                  : 'Normalmente las oficinas de Platinum. Solo una zona es la base.'
              }
              checked={esBase}
              onChange={(e) => setEsBase(e.target.checked)}
            />
          </div>

          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">Forma de la zona</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Forma de la zona">
              {FORMAS_ZONA.map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={forma === f}
                  onClick={() => setForma(f)}
                  className={cn(
                    'rounded-lg border-2 px-3 py-2 text-sm font-medium',
                    forma === f ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-600',
                  )}
                >
                  {f === 'circulo' ? 'Círculo' : 'Dibujar la zona'}
                  <span className="block text-xs font-normal text-slate-500">{f === 'circulo' ? 'Un centro y un radio' : 'Pones las esquinas en el mapa'}</span>
                </button>
              ))}
            </div>
            <span className="sr-only">{FORMA_ZONA_LABEL[forma]}</span>
          </div>

          {forma === 'circulo' && (
            <div className="space-y-3 rounded-xl border border-slate-200 p-3">
              <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-[1fr_auto]">
                <FormField
                  label="Pegar coordenadas"
                  hint={
                    leidas ? (
                      <span className="text-emerald-700">Coordenadas leídas: ya están en la latitud y la longitud.</span>
                    ) : pegado.trim() ? (
                      <span className="text-red-600">No pude leer las coordenadas. Pégalas así: 19.4326, -99.1332</span>
                    ) : (
                      'Cópialas de Google Maps, o toca el mapa para poner el centro.'
                    )
                  }
                >
                  <Input value={pegado} onChange={(e) => alPegar(e.target.value)} placeholder="19.4326, -99.1332" inputMode="decimal" autoComplete="off" />
                </FormField>
                <Button variant="secondary" loading={ubicando} icon={<Crosshair className="size-4" />} onClick={usarUbicacion} className="md:mt-6">
                  Usar mi ubicación
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <FormField label="Latitud" required error={errores.lat}>
                  <Input
                    value={lat}
                    onChange={(e) => {
                      setLat(e.target.value);
                      limpiar('lat');
                    }}
                    inputMode="decimal"
                    placeholder="19.4326"
                  />
                </FormField>
                <FormField label="Longitud" required error={errores.lng}>
                  <Input
                    value={lng}
                    onChange={(e) => {
                      setLng(e.target.value);
                      limpiar('lng');
                    }}
                    inputMode="decimal"
                    placeholder="-99.1332"
                  />
                </FormField>
                <FormField
                  label="Radio (metros)"
                  required
                  error={errores.radioM}
                  hint={radioM ? `Son ${textoRadio(radioM)}. De ${textoRadio(ZONA_RADIO_MIN_M)} a ${textoRadio(ZONA_RADIO_MAX_M)}.` : undefined}
                >
                  <Input
                    value={radio}
                    onChange={(e) => {
                      setRadio(e.target.value);
                      limpiar('radioM');
                    }}
                    type="number"
                    inputMode="numeric"
                    min={ZONA_RADIO_MIN_M}
                    max={ZONA_RADIO_MAX_M}
                    step={50}
                  />
                </FormField>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm text-slate-600">
              {forma === 'circulo'
                ? 'Toca el mapa para poner el centro. Arrastra el punto del centro para mover la zona y el cuadrito del borde para agrandarla o achicarla.'
                : `Toca el mapa para poner cada esquina (mínimo ${ZONA_PUNTOS_MIN}). Arrastra una esquina para moverla; con clic derecho se quita.`}
            </p>
            <EditorZonaMapa
              className="h-72 w-full overflow-hidden rounded-xl border border-slate-200 md:h-96"
              forma={forma}
              centro={centro}
              radioM={radioM}
              puntos={puntos}
              color={color}
              contexto={{ zonas: contexto.zonas.filter((z) => z.id !== zona?.id), sitios: contexto.sitios }}
              onCentro={(la, lo) => {
                setLat(String(la));
                setLng(String(lo));
                setPegado('');
                limpiar('lat');
                limpiar('lng');
              }}
              onRadio={(m) => {
                setRadio(String(m));
                limpiar('radioM');
              }}
              onPuntos={(p) => {
                setPuntos(p);
                limpiar('puntos');
              }}
            />
            {forma === 'poligono' && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-slate-600">
                  {puntos.length} {puntos.length === 1 ? 'esquina' : 'esquinas'}
                </span>
                <Button size="sm" variant="secondary" icon={<Undo2 className="size-4" />} disabled={puntos.length === 0} onClick={() => setPuntos(puntos.slice(0, -1))}>
                  Quitar la última
                </Button>
                <Button size="sm" variant="ghost" icon={<Eraser className="size-4" />} disabled={puntos.length === 0} onClick={() => setPuntos([])}>
                  Borrar todas
                </Button>
              </div>
            )}
            {errores.puntos && <p className="text-sm text-red-600">{errores.puntos}</p>}
          </div>

          <FormField label="Notas" error={errores.notas} hint="Qué clientes o colonias abarca (opcional).">
            <Textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} maxLength={300} />
          </FormField>
        </fieldset>
      </FormModal>

      <ConfirmDialog
        open={confirmarBaja}
        title="Dar de baja la zona"
        description={
          <div className="space-y-2">
            <p>«{zona?.nombre}» deja de usarse. No se borra: puedes reactivarla cuando quieras.</p>
            {supervisoresDeLaZona.isPending ? (
              <p className="text-slate-500">Revisando a quién afecta…</p>
            ) : sinZona.length > 0 ? (
              <>
                <p className="font-medium text-amber-800">
                  {sinZona.length === 1 ? 'Un supervisor se quedaría sin zona activa' : `${sinZona.length} supervisores se quedarían sin zona activa`}:{' '}
                  {sinZona.map((s) => s.nombre).join(', ')}.
                </p>
                <p>Mientras no tengan otra, cuando chequen el sistema registrará "fuera de zona". Tú puedes asignarles otra desde Usuarios.</p>
                <p>Los registros anteriores no cambian. Si reactivas la zona, recuperan su asignación.</p>
              </>
            ) : (
              <p>Ningún supervisor se queda sin zona por esto.</p>
            )}
          </div>
        }
        confirmLabel="Dar de baja"
        variant="danger"
        loading={baja.isPending}
        onConfirm={() => baja.mutate()}
        onCancel={() => setConfirmarBaja(false)}
      />
    </>
  );
}
