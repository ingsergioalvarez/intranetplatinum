import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { ROLES, pinSchema } from '@platinum/shared';
import { Button, FormField, Input, Modal, PasswordInput, toast } from '../../components/ui';
import { ApiError, mensajeDeError } from '../../core/api';
import { authService } from '../../core/auth/AuthService';
import { useAuthStore } from '../../core/auth/authStore';
import { alCambiarPerfiles, actualizarPerfil, guardarVerificador, perfilDeUsuario } from '../../core/auth/perfiles';
import { puedeVerificarPin } from '../../core/auth/pinLocal';
import { dispositivosService } from './dispositivos.service';

const soloDigitos = (v: string) => v.replace(/\D/g, '').slice(0, 4);

/**
 * PIN obligatorio (A-157). Todos menos el cliente tienen su perfil guardado en el celular y un PIN de 4 dígitos, para entrar
 * con su nombre y también sin internet. Si falta, esta ventana no se puede cerrar:
 * - sin PIN: lo crea (sin pedir la contraseña, porque acaba de entrar);
 * - con PIN pero sin la copia para usarlo sin internet (lo creó antes de este cambio): lo escribe una vez;
 * - si lo olvidó: crea uno nuevo con su contraseña.
 */
export function ExigirPin() {
  const user = useAuthStore((s) => s.user);
  const conSesion = useAuthStore((s) => !!s.accessToken);
  const [, setVersion] = useState(0);
  useEffect(() => alCambiarPerfiles(() => setVersion((v) => v + 1)), []);

  const elegible = !!user && conSesion && user.rol !== ROLES.CLIENTE && !user.debeCambiarPassword;
  const perfil = user ? perfilDeUsuario(user.id) : undefined;

  // Quien tenía la sesión abierta de antes y nunca guardó su perfil en este celular: se guarda solo.
  const intentado = useRef(false);
  useEffect(() => {
    if (!elegible || perfil || intentado.current) return;
    intentado.current = true;
    void authService.asegurarPerfil().then(() => {
      // Sin red o con error, se vuelve a intentar en un rato.
      if (user && !perfilDeUsuario(user.id)) {
        setTimeout(() => {
          intentado.current = false;
          setVersion((v) => v + 1);
        }, 20_000);
      }
    });
  }, [elegible, perfil, user]);

  if (!elegible || !user || !perfil) return null;
  if (!perfil.tienePin) return <PinNuevo usuarioId={user.id} dispositivoId={perfil.dispositivoId} primera />;
  // Sin copia local no hay entrada sin internet; si este navegador no puede calcularla, no se bloquea a nadie.
  if (!perfil.verificador && puedeVerificarPin()) return <PinExistente usuarioId={user.id} />;
  return null;
}

/** Crear el PIN: la primera vez sin contraseña; si lo olvidó, uno nuevo con su contraseña. */
function PinNuevo({ usuarioId, dispositivoId, primera }: { usuarioId: number; dispositivoId: number; primera?: boolean }) {
  const [pin, setPin] = useState('');
  const [repetir, setRepetir] = useState('');
  const [password, setPassword] = useState('');
  const [errores, setErrores] = useState<Partial<Record<'pin' | 'repetir' | 'password', string>>>({});

  const guardar = useMutation({
    mutationFn: () => dispositivosService.definirPin(dispositivoId, primera ? { pin } : { pin, password }),
    onSuccess: async () => {
      // Primero la copia para entrar sin internet; después el PIN queda "activo" y esta ventana se va.
      await guardarVerificador(usuarioId, pin);
      actualizarPerfil(usuarioId, { tienePin: true, bloqueado: false });
      toast.success('PIN creado: ya puedes entrar con él, también sin internet');
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length) setErrores(e.fieldErrors);
      else toast.error(mensajeDeError(e));
    },
  });

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const nuevos: typeof errores = {};
    const p = pinSchema.safeParse(pin);
    if (!p.success) nuevos.pin = p.error.issues[0].message;
    else if (repetir !== pin) nuevos.repetir = 'Los PIN no coinciden';
    if (!primera && !password) nuevos.password = 'Escribe tu contraseña';
    setErrores(nuevos);
    if (Object.values(nuevos).some(Boolean)) return;
    guardar.mutate();
  };

  return (
    <Modal
      open
      onClose={() => undefined}
      title={primera ? 'Crea tu PIN' : 'Crea un PIN nuevo'}
      size="sm"
      cerrable={false}
      dismissible={false}
      footer={
        <>
          <Button variant="secondary" onClick={() => void authService.logout()} disabled={guardar.isPending}>
            Cerrar sesión
          </Button>
          <Button type="submit" form="form-pin-obligatorio" loading={guardar.isPending}>
            Guardar PIN
          </Button>
        </>
      }
    >
      <form id="form-pin-obligatorio" onSubmit={enviar} className="space-y-4">
        <p className="flex gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          <span>
            Con tu PIN de 4 dígitos entras tocando tu nombre y <strong>también cuando no tengas internet</strong>. Tu perfil se
            guardará en este celular para eso. Puedes quitarlo en <strong>Acceso rápido, Celulares guardados</strong>.
          </span>
        </p>
        <FormField label="PIN nuevo" required error={errores.pin}>
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(soloDigitos(e.target.value))}
            autoFocus
          />
        </FormField>
        <FormField label="Repite el PIN" required error={errores.repetir}>
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={repetir}
            onChange={(e) => setRepetir(soloDigitos(e.target.value))}
          />
        </FormField>
        {!primera && (
          <FormField label="Tu contraseña" required error={errores.password} hint="Para confirmar que eres tú.">
            <PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
        )}
      </form>
    </Modal>
  );
}

/** Ya tiene PIN, pero este celular aún no guardó su copia para usarlo sin internet: lo escribe una vez. */
function PinExistente({ usuarioId }: { usuarioId: number }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [olvido, setOlvido] = useState(false);
  const perfil = perfilDeUsuario(usuarioId);

  const confirmar = useMutation({
    mutationFn: () => authService.loginConPin(perfil!, pin),
    onSuccess: () => toast.success('Listo: ya puedes entrar sin internet con tu PIN'),
    onError: (e) => {
      setPin('');
      if (e instanceof ApiError && e.code === 'PIN_BLOCKED') setOlvido(true);
      else setError(mensajeDeError(e));
    },
  });

  if (!perfil) return null;
  if (olvido) return <PinNuevo usuarioId={usuarioId} dispositivoId={perfil.dispositivoId} />;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!pinSchema.safeParse(pin).success) return setError('El PIN son 4 dígitos');
    setError(null);
    confirmar.mutate();
  };

  return (
    <Modal
      open
      onClose={() => undefined}
      title="Escribe tu PIN"
      size="sm"
      cerrable={false}
      dismissible={false}
      footer={
        <>
          <Button variant="secondary" onClick={() => setOlvido(true)} disabled={confirmar.isPending}>
            Olvidé mi PIN
          </Button>
          <Button type="submit" form="form-pin-confirmar" loading={confirmar.isPending}>
            Continuar
          </Button>
        </>
      }
    >
      <form id="form-pin-confirmar" onSubmit={enviar} className="space-y-4">
        <p className="text-sm text-slate-700">
          Escríbelo una vez para que este celular pueda dejarte entrar <strong>sin internet</strong>.
        </p>
        <FormField label="Tu PIN" required error={error ?? undefined}>
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(soloDigitos(e.target.value))}
            autoFocus
          />
        </FormField>
      </form>
    </Modal>
  );
}
