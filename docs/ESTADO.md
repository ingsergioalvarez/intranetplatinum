# Estado actual — ¿Dónde nos quedamos?

> Se sobrescribe al final de cada sesión. El historial completo está en [CHANGELOG.md](../CHANGELOG.md).

**Última actualización:** 2026-11-30 (a mitad de sesión; la sesión sigue abierta, no es un cierre).
**Fase actual:** Platinum corre en el servidor de la oficina (Docker, `platinum.grupocomunicalo.mx`). **Ya se está registrando el personal**: se repartió la Guía de inicio en PDF y la gente empezó a instalar la app, entrar y registrar su rostro. Estado: en producción y en mantenimiento.

**Última tarea terminada:** A-154 (Guía de inicio en PDF: `docs/guia-inicio/Guia-de-inicio-Platinum.pdf`, con capturas y HTML fuente; el usuario ya la compartió).

**Esta racha (rama `Alexis-Cambios`, solo Platinum):**

- **A-140 a A-150:** carga de clientes, sitios y usuarios desde Excel; sin cartera para el administrador (todo les llega a todos los administradores); "Mis administradores" escondido; turno y horas extra del personal (A-135 en adelante según el PLAN).
- **A-151:** jornada abierta sin turno (aviso al guardia y botón de salida). **A-152:** fotos de la campanita (refresco al abrir y ícono si falla). **A-153:** recordatorios de incidencias sin acumular (un aviso por persona que se actualiza). **Hechas en local; el usuario no ha confirmado que estén subidas** (sin migración).
- **A-154:** guía de inicio en PDF (hecha y repartida).
- 995 pruebas pasando, tipado y lint limpios.

## Siguiente paso

1. **Seguir el registro del personal** y corregir lo que salga (rostros rechazados, gente que no entra, permisos bloqueados).
2. **Confirmar que A-151, A-152 y A-153 estén subidas.**
3. **Aviso de privacidad (A-68):** sigue como «Borrador» (`AVISO_PRIVACIDAD_ES_BORRADOR = true` en `packages/shared/src/constants/avisoPrivacidad.ts`) y el personal lo ve así. Falta el texto final del abogado.
4. Pendientes del PLAN: rutas A-131 a A-134, roles flexibles A-135, avisos y responsables A-136, capa de guardias en el mapa A-138, vista RH A-139, A-129. Extras: pregunta «¿sigues en turno?» en Checar y aprobar horas extra «sin salida».
5. **Despliegue desde fuera de la oficina (A-149):** hoy solo se puede desde la LAN; falta el arreglo de una sola vez en la oficina (DNS, Access, clon, cloudflared).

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
