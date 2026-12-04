import { z } from 'zod';

try {
  process.loadEnvFile();
} catch {
  // Sin archivo .env: se usan las variables del sistema.
}

const DEV_SECRET = 'dev-secret-cambiar-en-produccion-000000';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  APP_URL: z.string().default('http://localhost:5173'),
  // Zona del negocio: define qué es "hoy" para vigencias (asignaciones, reportes).
  APP_TIMEZONE: z.string().default('America/Mexico_City'),
  // Opcional hasta conectar MySQL en la otra máquina (D-008).
  DATABASE_URL: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().min(32).default(DEV_SECRET),
  JWT_REFRESH_SECRET: z.string().min(32).default(DEV_SECRET),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().default(7),
  LOGIN_MAX_INTENTOS: z.coerce.number().int().min(1).default(5),
  LOGIN_BLOQUEO_MIN: z.coerce.number().int().min(1).default(15),
  // Intentos de login por IP cada 15 min (además del bloqueo por cuenta).
  LOGIN_RATE_LIMIT: z.coerce.number().int().min(1).default(30),
  // Clave para cifrar secretos guardados en la base (contraseña del correo, A-87). Si falta, se usa JWT_REFRESH_SECRET.
  CONFIG_SECRET: z.string().min(32).optional(),
  PASSWORD_RESET_EXPIRES_MIN: z.coerce.number().int().default(30),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('Grupo Platinum <no-reply@platinum.example>'),
  // Notificaciones push (A-20). Sin las dos claves el push queda apagado y todo lo demás funciona igual.
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default('mailto:no-reply@grupocomunicalo.mx'),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  UPLOADS_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_MB: z.coerce.number().default(10),
  // Entrar al Escáner PDR con la sesión de Platinum (A-171). La llave PRIVADA (PEM Ed25519; los saltos de línea pueden ir escritos como barra y n)
  // firma el pase de entrada y solo vive aquí; Escáner guarda la pública. Sin ella el botón avisa que aún no está configurado.
  ESCANER_SSO_PRIVATE_KEY: z.string().optional(),
  // Identificador que Platinum manda en el pase; debe ser el mismo que se configuró en la pestaña Acceso del cliente en Escáner.
  ESCANER_ISSUER: z.string().regex(/^[a-z0-9_-]{2,30}$/).default('platinum'),
  // Dirección de Escáner PDR (se le agrega /entrar?pase=...).
  ESCANER_URL: z.string().url().default('https://scardetection.grupocomunicalo.mx'),
  // Vigencia de los enlaces firmados a fotos de evidencia.
  ARCHIVOS_URL_TTL_MIN: z.coerce.number().int().min(1).default(60),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('[env] Variables de entorno inválidas:\n' + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';

if (isProduction && (env.JWT_ACCESS_SECRET === DEV_SECRET || env.JWT_REFRESH_SECRET === DEV_SECRET)) {
  console.error('[env] Define JWT_ACCESS_SECRET y JWT_REFRESH_SECRET en producción.');
  process.exit(1);
}
