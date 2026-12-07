# Estado actual — ¿Dónde nos quedamos?

> Se sobrescribe al final de cada sesión. El historial completo está en [CHANGELOG.md](../CHANGELOG.md).

**Última actualización:** 2026-12-07 (SOS y sala del C2: A-223 a A-225).
**Fase actual:** Platinum corre en el **servidor A** (`72.60.175.105`, `/opt/apps/platinum`, usuario `platinum` con llave; Docker: MySQL, API, web y túnel de Cloudflare, en `platinum.grupocomunicalo.mx`). Rama de trabajo: `Alexis-Cambios` (chat de Platinum). Ya se usa en serio desde el 2026-11-23 (todavía en pruebas).

**En producción y funcionando (comprobado por el usuario):** A-187 a A-219: textos por rol, avisos de rostro a RH, pantalla de RH, Asistencia ordenada por quién decide, el supervisor resuelve las ausencias, tabla **Todo el personal**, aviso de privacidad para todo el personal (A-189), checador por fases (A-188 a A-193, probado con cámara real), horas extra con anexo de jornada extraordinaria (A-202 a A-205), **Roles y permisos** (A-206 a A-213: roles en lo recomendado, Zamora administrador, avisos por permiso), bitácora sin horas extra para quien no las ve (A-214), manuales incluido el de RH (A-215), SOS (A-216), barra del celular y visita extra (A-217), módulo **Rostros** e Inicio de RH (A-218) y mapas con los sitios (A-219). 1208 pruebas pasan.

**Guías de inicio por rol (A-221), hechas y entregadas por el usuario:** PDF cortos de RH, supervisor, guardia y administrador (jefe de supervisores), distintos del manual de la app. Textos en `docs/manual/guias/`; se generan con `node scripts/manual/build.mjs --solo=guia-rh|guia-supervisor|guia-guardia|guia-admin-zamora` y salen en `docs/manual/pdf/` (solo local). Sin capturas. Descartados (D-032): el reporte de adopción (A-220, el código queda) y la hoja de la jefa.

**Permiso «Cobertura de todos los sitios» (A-222), hecho y probado, falta subirlo:** un supervisor con ese permiso (por persona, en Roles y permisos) ve todos los clientes y sitios y coordina la cobertura de todos; lo demás sigue limitado a sus sitios. Al subirlo: `docker compose exec -T api npm run db:seed` (permiso nuevo en el catálogo) y luego prender el permiso a la persona que coordina la cobertura. 1216 pruebas pasan.

**SOS y sala del C2 (A-223 a A-225), hechos y probados, faltan subirlos:** el sonido del C2 se calla con cualquier respuesta y el rojo se queda; la respuesta del C2 ya no cuenta como «recibida» (a supervisor y admin les sigue sonando); el guardia cierra su alerta con «Ya pasó», «Era una prueba» o «Fue sin querer»; la tarjeta muestra «Abierto hace» y «Sin contacto hace N min». No hay migración ni seed. 1220 pruebas pasan. Al subir, probar con la cuenta de pruebas del C2 y un guardia: lanzar SOS, responder desde el C2 y ver que se calla en el C2 pero no en el supervisor.

**Datos de prueba en producción (a propósito):** el guardia «PRUEBA Guardia Jornada Extra» (`prueba_jornada@prueba.local`) con su cliente y sitio «PRUEBA …». Se quita con `npx tsx prisma/prueba-jornada-extra.ts --borrar` dentro del contenedor de la API solo cuando el usuario lo pida.

## Siguiente paso

0. **Subir A-223 a A-225** (SOS y C2) y probarlos con el C2 de pruebas. A-222 ya está subido (falta confirmar que el supervisor que coordina vea todos los clientes y reciba los avisos de cobertura).
1. **A-201:** definir bien los **horarios de todo el personal** (hoy: guardias por turno de sitio; oficina con horario base 9:00 a 18:00, lunes a viernes, tolerancia 10 min, o su turno del catálogo): supervisores, administradores, RH, descansos, retardo y falta. Se ve en detalle.
2. **A-178** (secuencia de fotos del registro más suave): el usuario lo prueba la semana del 2026-12-07; se descarta o se ajusta según cuántas «Verificación baja» salgan.
3. **Calibrar el detector de pantalla** con los puntajes de la auditoría (`asistencia.posible_pantalla`) cuando haya casos.
4. Opcional: capturas para las guías y el manual (hoy no hay ninguna).

**Pendiente de subir al repositorio:** los cambios de esta sesión (guías, `scripts/manual/build.mjs`, `scripts/reporte/`, `apps/api/prisma/reporte-adopcion.ts`, docs). El comando de commit debe incluir `scripts`: `git add CHANGELOG.md apps packages docs scripts`.

## Cómo se sube a producción

`git archive` + `scp` + `docker compose` hacia A (ver `docs/DESPLIEGUE.md`, «Actualizar a una versión nueva en A»). La extracción en el servidor se corre **una sola vez** (borra `apps packages docs` antes de descomprimir). Si la subida trae permisos nuevos de roles, se corre también `docker compose exec -T api npm run db:seed`. Después de subir, cerrar la app del celular por completo y abrirla de nuevo: la PWA guarda una copia y puede mostrar el menú anterior. Copias de los roles anteriores en el servidor A: `~/respaldo-roles-2026-12-06.json` y `~/respaldo-acomodo-2026-12-06.json`.

## Otros pendientes

- **Aviso de privacidad (A-68):** sigue como «Borrador» (`borrador-0`); falta el texto final del abogado. Al entregarlo se sube la versión y a todos les vuelve a salir.
- Copia de los respaldos del servidor A a la PC; borrar el servidor viejo de la oficina cuando pasen unos días.
- Correo SMTP (A-41), probar la cámara de rutas (A-162) en celular real.
- Escáner PDR (proyecto aparte, solo desde la oficina): texto de ejemplo `/escaner/entrar` y correo cortado en la barra lateral.
- Quien use reconocimiento de rostro sin internet debe haber abierto Checar una vez con señal (los modelos pesan 32 MB).
- Por confirmar: el manual del supervisor aún dice «cartera de tu administrador» en tres lugares, aunque el concepto de cartera ya no existe para el usuario (el código aún acota Clientes y Reportes del supervisor por propietario).

## Decisiones vigentes

Ver [DECISIONES.md](DECISIONES.md).
