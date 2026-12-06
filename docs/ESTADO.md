# Estado actual — ¿Dónde nos quedamos?

> Se sobrescribe al final de cada sesión. El historial completo está en [CHANGELOG.md](../CHANGELOG.md).

**Última actualización:** 2026-12-05.
**Fase actual:** Platinum corre en el **servidor A** (`72.60.175.105`, `/opt/apps/platinum`, usuario `platinum` con llave; Docker: MySQL, API, web y túnel de Cloudflare, en `platinum.grupocomunicalo.mx`). Rama de trabajo: `Alexis-Cambios` (chat de Platinum).

**Ya en producción (subido el 2026-12-05):** A-187 a A-201, salvo A-189: textos por rol, checador por fases y con calma, detector de pantalla sin falsas acusaciones, avisos de rostro a RH, pantalla de RH (Inicio, Alertas de rostro), Asistencia ordenada por quién decide, el supervisor resuelve las ausencias de sus guardias (con escalamiento a las 24 h), el número de Incidencias cuenta solo lo pendiente y la tabla **Todo el personal** de Asistencia (A-197).

**Lista para subir, sin migraciones y sin `db:seed` nuevo (A-189):** el aviso de privacidad y su lista cubren a **todo el personal que checa** (guardias, supervisores, administradores y RH, con su rol); el aviso de campanita dice «persona» y lleva a Checador si no es guardia; el supervisor ya no trae `privacidad.ver` de partida. **En producción el rol Supervisor ya creado lo conserva** hasta que un super administrador lo quite en «Roles y permisos» (el seed agrega permisos, no los quita). 1185 pruebas pasan.

## Siguiente paso

1. Subir A-189 (`git archive` + `scp` + `docker compose up -d --build api web`; ver `docs/DESPLIEGUE.md`).
2. **A-201:** definir bien los **horarios de todo el personal** (hoy: guardias por turno de sitio; oficina con horario base 9:00 a 18:00, lunes a viernes, tolerancia 10 min, o su turno del catálogo). Se ve en detalle.
3. **Probar con cuentas reales:** pantalla de RH, tabla Todo el personal (que los estados de la oficina coincidan con Checadas de zonas), ausencias con el supervisor y el aviso de las 24 h.
4. **Calibrar el detector de pantalla** con los puntajes que quedan en la auditoría (`asistencia.posible_pantalla`) cuando haya casos.
5. A-178 (secuencia de fotos del registro más suave) tras las pruebas del usuario.
6. Documentar en el manual del guardia el flujo de revisión de fotos del registro.

## Cómo se sube a producción

`git archive` + `scp` + `docker compose` hacia A (ver `docs/DESPLIEGUE.md`, «Actualizar a una versión nueva en A»). La extracción en el servidor se corre **una sola vez** (borra `apps packages docs` antes de descomprimir). Si la subida trae permisos nuevos de roles, se corre también `docker compose exec -T api npm run db:seed`.

## Otros pendientes

- **Aviso de privacidad (A-68):** sigue como «Borrador» (`borrador-0`); falta el texto final del abogado. Al entregarlo se sube la versión y a todos les vuelve a salir.
- Copia de respaldos fuera del servidor A; borrar el servidor viejo de la oficina cuando pasen unos días.
- Correo SMTP (A-41), probar la cámara de rutas (A-162) en celular real, manual (A-44) al final.
- Escáner PDR (proyecto aparte, solo desde la oficina): texto de ejemplo `/escaner/entrar` y correo cortado en la barra lateral.
- Quien use reconocimiento de rostro sin internet debe haber abierto Checar una vez con señal (los modelos pesan 32 MB).
- Si una solicitud de ausencia no se atiende en 24 h, el administrador recibe un aviso (A-199); si el supervisor de un guardia cambia a menudo, conviene revisar quién recibe el primer aviso.

## Decisiones vigentes

Ver [DECISIONES.md](DECISIONES.md).
