# Estado actual — ¿Dónde nos quedamos?

> Se sobrescribe al final de cada sesión. El historial completo está en [CHANGELOG.md](../CHANGELOG.md).

**Última actualización:** 2026-11-30 (a mitad de sesión; la sesión sigue abierta, no es un cierre).
**Fase actual:** Platinum corre en el **servidor A** (`72.60.175.105`, `/opt/apps/platinum`, usuario `platinum` con llave; Docker: MySQL, API, web y túnel de Cloudflare, en `platinum.grupocomunicalo.mx`). Se movió el 2026-11-30 (A-155, D-029) desde el servidor de la oficina, que quedó **apagado sin borrar**. El personal ya se está registrando (guía de inicio repartida).

**Última tarea terminada:** A-158 (permisos de los super administradores editables, en local, por subir, sin migración). A-131 (planeación de rutas) se **rehace** según lo hablado el 2026-12-02 (cuadrícula lunes–domingo por supervisor, panel general con mapa; antes hay que mostrar el dibujo al usuario); la primera versión de A-131 (reglas por frecuencia) ya está subida y probada, y se reemplaza (lleva migración y seed: después de subir, `docker compose exec -T api npm run db:deploy` y `npm run db:seed`); antes, A-156 (ya en producción) y A-157 (sin internet para todos con PIN obligatorio), **subida a A y probada** en celular real con un guardia el 2026-12-01; antes, el corte a A (A-155).

**A-157 en uso:** el personal debe **entrar con internet una vez** (y crear su PIN); desde entonces entra sin internet. Quien use reconocimiento de rostro sin internet debe haber abierto Checar una vez con señal (los modelos pesan 32 MB; mejor con wifi). Falta probar con un supervisor real. Ojo: 3 pruebas de «Cargar datos» fallan porque se borró `docs/plantillas/platinum-carga-clientes-sitios-usuarios-v2b.xlsx`; hay que restaurarla o quitar esas pruebas (decisión pendiente del usuario).

## Siguiente paso (A-155)

1. ~~Respaldo diario automático en A~~ **Hecho 2026-11-30:** `deploy/respaldar.sh` (instalado en `/opt/apps/platinum/respaldar.sh`) corre a las 3:00 a.m. de México con el cron del usuario `platinum`; guarda la base y las fotos en `/opt/apps/platinum/respaldos-auto/` y conserva 14 días. **Falta la copia fuera de A** cuando definan el servidor de respaldos (se pensó en el servidor viejo de la oficina, `sergio@192.168.251.17:2255`, que A no alcanza por ser IP privada: tendría que bajarse desde allá o desde la PC). Mientras tanto el respaldo vive en el mismo servidor que la app.
2. ~~Probar las notificaciones push desde A~~ **Hecho 2026-11-30:** llegan al celular (16 suscripciones, claves VAPID presentes).
3. **Borrar el servidor viejo de Platinum** cuando pasen unos días sin problemas (carpeta `/home/sergio/platinum`, volúmenes `platinum_*`, su `respaldos-platinum` con secretos). Antes, para regresar: detener el túnel en A y arrancar el del viejo.
4. Secretos de la mudanza: **limpiados en la PC y en A** (queda el `.env` real, `secretos/tunel.json` y las bases en `respaldo/`); falta la carpeta de respaldos del servidor viejo. Avisar a quien administra A del reinicio pendiente y de los puertos 81, 5000 y 8080 abiertos.

## Cómo se sube a producción

`git archive` + `scp` + `docker compose` hacia A (ver `docs/DESPLIEGUE.md`, «Actualizar a una versión nueva en A»). El flujo por GitHub (`actualizar.sh`) no se usa.

## Otros pendientes

- **Aviso de privacidad (A-68):** sigue como «Borrador» (`AVISO_PRIVACIDAD_ES_BORRADOR = true`); falta el texto final.
- Rutas A-131 a A-134, roles flexibles A-135, avisos y responsables A-136, capa de guardias en el mapa A-138, vista RH A-139, A-129; «¿sigues en turno?» en Checar y aprobar horas extra «sin salida».
- 995 pruebas pasando.

## Decisiones vigentes

- **A-42 Respaldos:** descartada (D-027).
- **D-001 Señal:** prioridad al checador sin señal; después reportes del guardia con la misma cola (F4-02).
- **Lentes (D-025)** se dejan puestos; **Bcrypt (D-024)** se deja como está.
- WhatsApp y PDF de reportes descartados (D-028).
- Pruebas de carga extra (ráfaga de cambio de turno, base con meses de datos): pendientes, sin prioridad.

## Pendientes

- A-41 Correo SMTP y recuperar contraseña (cierra A-06 y A-15).
- A-44 Manual de usuario: al final, con capturas definitivas.
- F4-02 Cola offline de reportes del guardia.
- Opcionales sin hacer: F4-03 (CI y pruebas de flujos críticos) y Fase 5 (dashboard de métricas y SLA).
- Limpieza: el usuario borrará los sitios de prueba viejos sin coordenadas ni puesto.

## Cómo levantar

- `npm install`; `npm run db:deploy -w @platinum/api` y `npm run db:seed -w @platinum/api` (sincroniza roles y permisos).
- `npm run dev:https` para checador biométrico y pruebas en red local.
- Calidad: `npm test` (800 pasando), `npm run lint`, `npm run typecheck`.
- Despliegue: el usuario hace `git commit`, `git archive`, `scp -P 2255` al servidor y `docker compose up -d --build`; Claude nunca hace commit ni sube.

## Notas de contexto

- Rama de trabajo: `Alexis-Cambios`, en su propia carpeta (`C:\Users\DEVOPS\Videos\intranetplatinum-platinum`, git worktree). La carpeta `intranetplatinum` es de la rama `gestion-comunicalo`, que trabaja el otro chat. Ver [RAMAS.md](RAMAS.md).
- Roles activos: `admin`, `supervisor`, `guardia` y `cliente` (más Operador C2); el super admin es una marca en la cuenta (D-021).
- Horas extra: solo las ven admin y supervisor; el guardia recibe avisos de sus solicitudes.
- Platinum se despliega directo a producción, solo cuando el usuario lo pide. El usuario prueba en producción y no quiere datos de prueba creados por Claude.
