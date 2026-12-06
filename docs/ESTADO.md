# Estado actual — ¿Dónde nos quedamos?

> Se sobrescribe al final de cada sesión. El historial completo está en [CHANGELOG.md](../CHANGELOG.md).

**Última actualización:** 2026-12-06 (horas extra).
**Fase actual:** Platinum corre en el **servidor A** (`72.60.175.105`, `/opt/apps/platinum`, usuario `platinum` con llave; Docker: MySQL, API, web y túnel de Cloudflare, en `platinum.grupocomunicalo.mx`). Rama de trabajo: `Alexis-Cambios` (chat de Platinum).

**En producción y funcionando (comprobado por el usuario):** A-187 a A-201: textos por rol, avisos de rostro a RH, pantalla de RH (Inicio, Alertas de rostro), Asistencia ordenada por quién decide, el supervisor resuelve las ausencias de sus guardias (con escalamiento a las 24 h), el número de Incidencias cuenta solo lo pendiente, la tabla **Todo el personal** de Asistencia y el aviso de privacidad para todo el personal que checa (A-189). 1185 pruebas pasan.

**Checador (A-188, A-191, A-192, A-193):** probado por el usuario con la cámara real, funciona bien; el registro quedó muy bien.

**Horas extra (A-202 a A-205), en producción y aprobado por el usuario:** supervisor y administrador solo aprueban o rechazan lo que les toca (sin historial ni reporte); RH ve cada decisión como aviso informativo, decide solo lo que lleva 12 h sin respuesta y baja el reporte con el **anexo de jornada extraordinaria** (permiso `informes.tiempo_extra`, sección «Jornada extraordinaria» en Roles y permisos). El reporte normal ya no cuenta lo que pasa de la hora de salida del turno.

**Datos de prueba en producción (a propósito, para mostrar el anexo):** el guardia «PRUEBA Guardia Jornada Extra» (`prueba_jornada@prueba.local`) con su cliente y sitio «PRUEBA …». El usuario lo deja por ahora; se quita con `npx tsx prisma/prueba-jornada-extra.ts --borrar` dentro del contenedor de la API cuando él lo pida.

## Siguiente paso

00. **Acomodo de Zamora, Erika y RH (A-213):** subir, correr `acomodar-permisos.ts` en modo «solo mirar», revisar con el usuario y recién entonces `--aplicar` (guardando la copia).
0. **Roles y permisos (A-206 a A-212): hecho y en producción.** Los roles quedaron en lo recomendado y Zamora es administrador; el usuario es el único super administrador. Falta que el usuario encienda, con calma, lo que necesite cada rol y cada persona (Rocío Sánchez y Erika Velázquez perdieron sus ajustes por persona). Copia de lo anterior: `~/respaldo-roles-2026-12-06.json` en el servidor A.
1. **A-201:** definir bien los **horarios de todo el personal** (hoy: guardias por turno de sitio; oficina con horario base 9:00 a 18:00, lunes a viernes, tolerancia 10 min, o su turno del catálogo). Se ve en detalle.
2. **Calibrar el detector de pantalla** con los puntajes que quedan en la auditoría (`asistencia.posible_pantalla`) cuando haya casos.
3. A-178 (secuencia de fotos del registro más suave) tras las pruebas del usuario.
4. Documentar en el manual del guardia el flujo de revisión de fotos del registro.
5. Decidir si las líneas de «Horas extra» de la bitácora del guardia se ocultan al supervisor y al administrador (hoy se ven).

## Cómo se sube a producción

`git archive` + `scp` + `docker compose` hacia A (ver `docs/DESPLIEGUE.md`, «Actualizar a una versión nueva en A»). La extracción en el servidor se corre **una sola vez** (borra `apps packages docs` antes de descomprimir). Si la subida trae permisos nuevos de roles, se corre también `docker compose exec -T api npm run db:seed`. Después de subir, cerrar la app del celular por completo y abrirla de nuevo: la PWA guarda una copia y puede mostrar el menú anterior.

## Otros pendientes

- **Aviso de privacidad (A-68):** sigue como «Borrador» (`borrador-0`); falta el texto final del abogado. Al entregarlo se sube la versión y a todos les vuelve a salir.
- Copia de respaldos fuera del servidor A; borrar el servidor viejo de la oficina cuando pasen unos días.
- Correo SMTP (A-41), probar la cámara de rutas (A-162) en celular real, manual (A-44) al final.
- Escáner PDR (proyecto aparte, solo desde la oficina): texto de ejemplo `/escaner/entrar` y correo cortado en la barra lateral.
- Quien use reconocimiento de rostro sin internet debe haber abierto Checar una vez con señal (los modelos pesan 32 MB).
- Si una solicitud de ausencia no se atiende en 24 h, el administrador recibe un aviso (A-199); si el supervisor de un guardia cambia a menudo, conviene revisar quién recibe el primer aviso.

## Decisiones vigentes

Ver [DECISIONES.md](DECISIONES.md).
