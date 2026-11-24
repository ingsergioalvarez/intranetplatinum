import { useState } from 'react';
import { ROL_DESCRIPCIONES, TIPO_MARCACION_LABEL, type ChecadaZona, type FilaChecadasZona, type FilaOficina, type Rol } from '@platinum/shared';
import { Badge, Modal, VisorFotos, type FotoVisor } from '../../components/ui';
import { DondeChecó, TONO_ESTADO, duracion, horaDe, textoAlertas } from './tableroUtil';
import { ESTADO_DIA_CHECADA_LABEL } from '@platinum/shared';
import { formatFecha } from '../../core/format/fechas';

/** Una checada del día con su hora, dónde estaba, sus alertas y su foto. */
function Paso({ titulo, c, fotos, abrir }: { titulo: string; c: ChecadaZona | null; fotos: FotoVisor[]; abrir: (i: number) => void }) {
  if (!c) {
    return (
      <li className="flex items-center justify-between gap-3 py-2.5 text-sm text-slate-400">
        <span>{titulo}</span>
        <span>—</span>
      </li>
    );
  }
  const alertas = textoAlertas(c);
  const indice = c.foto ? fotos.findIndex((f) => f.url === c.foto) : -1;
  return (
    <li className="flex items-start gap-3 py-2.5">
      {c.foto ? (
        <button type="button" onClick={() => abrir(indice)} aria-label={`Ver la foto de ${titulo.toLowerCase()}`} className="shrink-0">
          <img src={c.foto} alt="" className="size-16 rounded-lg object-cover ring-1 ring-slate-200" />
        </button>
      ) : null}
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-slate-900">
          {titulo} · {horaDe(c.registradaEn)}
        </p>
        <p className="mt-0.5">
          <DondeChecó c={c} />
        </p>
        {alertas.length > 0 && <p className="mt-0.5 text-xs text-amber-700">{alertas.join(' · ')}</p>}
      </div>
    </li>
  );
}

function fotosDe(pasos: (ChecadaZona | null)[]): FotoVisor[] {
  return pasos.flatMap((c) => (c?.foto ? [{ url: c.foto, titulo: `${TIPO_MARCACION_LABEL[c.tipo]} · ${horaDe(c.registradaEn)}` }] : []));
}

/** Detalle de una persona en el día: cada checada con su foto grande, sus alertas y cómo le fue. */
export function DetalleChecadasModal({ fila, fecha, onClose, onNoChecaCambia, puedeEditar }: { fila: FilaChecadasZona; fecha: string; onClose: () => void; onNoChecaCambia: (valor: boolean) => void; puedeEditar: boolean }) {
  const [visor, setVisor] = useState<number | null>(null);
  const pasos = [fila.entrada, fila.inicioComida, fila.finComida, fila.salida];
  const fotos = fotosDe(pasos);
  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="md"
        title={fila.persona.nombre}
        description={`${ROL_DESCRIPCIONES[fila.persona.rol as Rol] ?? fila.persona.rol} · ${formatFecha(fecha)}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={TONO_ESTADO[fila.estado]}>
            {ESTADO_DIA_CHECADA_LABEL[fila.estado]}
            {fila.minutosTarde ? ` · ${fila.minutosTarde} min` : ''}
          </Badge>
          {fila.enCurso && <Badge tone="info">En curso</Badge>}
          {fila.sinSalida && <Badge tone="warning">Sin salida</Badge>}
          {fila.comidaLarga && <Badge tone="warning">Comida larga ({duracion(fila.minutosComida)})</Badge>}
        </div>
        <ul className="mt-3 divide-y divide-slate-100">
          <Paso titulo="Entrada" c={fila.entrada} fotos={fotos} abrir={setVisor} />
          <Paso titulo="Salir a comer" c={fila.inicioComida} fotos={fotos} abrir={setVisor} />
          <Paso titulo="Regresar de comer" c={fila.finComida} fotos={fotos} abrir={setVisor} />
          <Paso titulo="Salida" c={fila.salida} fotos={fotos} abrir={setVisor} />
        </ul>
        <p className="mt-3 text-sm text-slate-600">
          Horas trabajadas: <strong>{duracion(fila.minutosTrabajados)}</strong>
          {fila.minutosComida !== null && <> · Comida: {duracion(fila.minutosComida)}</>}
        </p>
        {puedeEditar && (
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 accent-brand-700" checked={fila.persona.noChecaZona} onChange={(e) => onNoChecaCambia(e.target.checked)} />
            <span>
              <span className="font-medium text-slate-900">Esta persona no checa</span>
              <span className="block text-slate-500">No saldrá con falta en los días que no checó.</span>
            </span>
          </label>
        )}
      </Modal>
      <VisorFotos fotos={fotos} indice={visor} onClose={() => setVisor(null)} espejo />
    </>
  );
}

/** Detalle de un guardia que checó en las oficinas. */
export function DetalleOficinaModal({ fila, onClose }: { fila: FilaOficina; onClose: () => void }) {
  const [visor, setVisor] = useState<number | null>(null);
  const fotos = fotosDe([fila.entrada, fila.salida]);
  return (
    <>
      <Modal open onClose={onClose} size="md" title={fila.guardia.nombre} description={`En las oficinas de Platinum${fila.motivo ? ` · ${fila.motivo}` : ''}`}>
        <ul className="divide-y divide-slate-100">
          <Paso titulo="Entrada" c={fila.entrada} fotos={fotos} abrir={setVisor} />
          <Paso titulo="Salida" c={fila.salida} fotos={fotos} abrir={setVisor} />
        </ul>
        <p className="mt-3 text-sm text-slate-600">
          Tiempo en las oficinas: <strong>{duracion(fila.minutos)}</strong>
        </p>
      </Modal>
      <VisorFotos fotos={fotos} indice={visor} onClose={() => setVisor(null)} espejo />
    </>
  );
}
