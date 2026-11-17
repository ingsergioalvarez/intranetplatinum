import type { ReactNode } from 'react';
import { oficinasDelDocumento, type OficinasDocumento } from '@platinum/shared';

/**
 * La hoja con membrete tal como saldrá en el PDF: curva azul y escudo arriba, marca de agua detrás y franja con las
 * oficinas abajo. El membrete y el pie no se editan; lo que va en medio sí.
 */
export function HojaMembrete({ oficinas, children, folio }: { oficinas: OficinasDocumento; children: ReactNode; folio?: string | null }) {
  const lista = oficinasDelDocumento(oficinas);
  return (
    <div className="relative mx-auto w-full max-w-[816px] overflow-hidden bg-white shadow-md ring-1 ring-slate-200">
      <img
        src="/escudo.svg"
        alt=""
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 w-3/5 -translate-x-1/2 -translate-y-1/2 opacity-[0.05]"
      />
      <div className="pointer-events-none relative h-24 select-none sm:h-28" aria-hidden>
        <svg viewBox="0 0 400 60" preserveAspectRatio="none" className="absolute top-0 right-0 h-full w-3/5">
          <path d="M0 0 H400 V60 C300 62 150 40 0 0 Z" fill="#143251" />
        </svg>
        <img src="/escudo.svg" alt="" className="absolute top-3 left-8 h-16 w-auto sm:left-10 sm:h-20" />
        <div className="absolute top-5 left-28 text-[#143251] sm:left-32 sm:top-7">
          <p className="text-sm font-bold tracking-wide sm:text-base">GRUPO Platinum</p>
          <p className="text-[9px] tracking-[0.2em] text-slate-500">SEGURIDAD PRIVADA</p>
        </div>
        {folio && <p className="absolute top-3 right-6 font-mono text-xs font-semibold text-white sm:right-10">{folio}</p>}
      </div>
      <div className="relative px-6 pt-2 pb-8 sm:px-10">{children}</div>
      <div
        className="pointer-events-none relative grid select-none gap-x-6 bg-[#143251] px-6 py-4 text-[10px] leading-snug text-white sm:px-10"
        style={{ gridTemplateColumns: `repeat(${Math.max(lista.length, 1) === 1 ? 1 : 2}, minmax(0, 1fr))` }}
        aria-hidden
      >
        {lista.map((o) => (
          <div key={o.lugar}>
            <p className="font-bold tracking-wider">{o.lugar.toUpperCase()}</p>
            <p>{o.direccion[0]}</p>
            {o.direccion[1] && <p>{o.direccion[1]}</p>}
            {o.telefono && <p>Tel. {o.telefono}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
