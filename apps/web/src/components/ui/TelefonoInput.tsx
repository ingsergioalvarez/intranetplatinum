import { forwardRef, type ChangeEvent, type ComponentProps } from 'react';
import { Input } from './Input';

/**
 * Campo de teléfono de México: solo deja escribir dígitos (máximo 10). Si pegan "55 1234-5678" o "+52 55…",
 * se queda con los 10 dígitos.
 */
export const TelefonoInput = forwardRef<HTMLInputElement, ComponentProps<typeof Input>>(function TelefonoInput(
  { onChange, ...rest },
  ref,
) {
  const alCambiar = (e: ChangeEvent<HTMLInputElement>) => {
    let d = e.target.value.replace(/\D/g, '');
    if (d.length === 12 && d.startsWith('52')) d = d.slice(2);
    e.target.value = d.slice(0, 10);
    onChange?.(e);
  };
  return (
    <Input
      ref={ref}
      type="tel"
      inputMode="numeric"
      autoComplete="off"
      maxLength={14}
      placeholder="10 dígitos"
      {...rest}
      onChange={alCambiar}
    />
  );
});
