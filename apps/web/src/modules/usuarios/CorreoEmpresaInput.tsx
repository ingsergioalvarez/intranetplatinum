import { forwardRef, type InputHTMLAttributes } from 'react';
import { DOMINIO_CORREO_EMPRESA } from '@platinum/shared';
import { cn } from '../../components/ui';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  /** Correo completo (`juan.perez@platinumagency.com.mx`), o vacío. */
  value: string;
  onChange: (correo: string) => void;
  invalid?: boolean;
}

/**
 * Correo de la empresa (A-128): se escribe solo la parte de antes de la arroba y el dominio queda fijo al lado. Si pegan un
 * correo completo, se queda con la parte de antes de la arroba.
 */
export const CorreoEmpresaInput = forwardRef<HTMLInputElement, Props>(function CorreoEmpresaInput(
  { value, onChange, invalid, className, ...rest },
  ref,
) {
  const local = value.split('@')[0];
  return (
    <div className="flex items-stretch">
      <input
        ref={ref}
        type="text"
        inputMode="email"
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={invalid || undefined}
        value={local}
        onChange={(e) => {
          const v = e.target.value.toLowerCase().replace(/\s/g, '').split('@')[0];
          onChange(v ? `${v}@${DOMINIO_CORREO_EMPRESA}` : '');
        }}
        className={cn(
          'block h-11 w-full min-w-0 rounded-l-lg border bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-brand-500/40 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500',
          invalid ? 'border-red-500 focus:border-red-500' : 'border-slate-300 focus:border-brand-500',
          className,
        )}
        placeholder="nombre.apellido"
        {...rest}
      />
      <span className="inline-flex items-center rounded-r-lg border border-l-0 border-slate-300 bg-slate-50 px-3 text-sm whitespace-nowrap text-slate-600">
        @{DOMINIO_CORREO_EMPRESA}
      </span>
    </div>
  );
});
