import { env } from './config/env';
import { createApp } from './app';
import { iniciarVigilanciaTurnos } from './modules/asistencia';
import { iniciarVigilanciaC2 } from './modules/c2';
import { iniciarVigilanciaHorasExtraPersonal } from './modules/horas-extra-personal';
import { iniciarTips } from './modules/push/enviar';

createApp().listen(env.PORT, () => {
  console.log(`[api] escuchando en http://localhost:${env.PORT} (${env.NODE_ENV})`);
  // Turnos sin entrada: avisos y faltas (DA-45).
  iniciarVigilanciaTurnos();
  // Sitios sin guardia para el C2: episodios y avisos (A-61).
  iniciarVigilanciaC2();
  // Horas extra del personal con turno: quién sigue en turno pasada su hora de salida (A-148).
  iniciarVigilanciaHorasExtraPersonal();
  // Tips por notificación, dos a la semana (A-78).
  iniciarTips();
});
