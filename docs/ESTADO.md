# Estado actual — ¿Dónde nos quedamos?

> Se sobrescribe al final de cada sesión. El historial completo está en [CHANGELOG.md](../CHANGELOG.md).

**Última actualización:** 2026-11-20 (cierre de la sesión de Cobertura del sitio: A-104 a A-116).
**Fase actual:** Platinum corre en el servidor de la oficina (Docker: MySQL, API, web y túnel de Cloudflare, en `platinum.grupocomunicalo.mx`) con asistencia completa, reportes, portal del cliente, botón SOS, carteras de admin, reportes del cliente, C2, documentos membretados y roles y permisos. Estado: terminado y en mantenimiento; se hacen mejoras que el usuario pide.

**Última tarea terminada:** A-116 (el calendario mensual cuenta los guardias a la vez: un turno que pide 2 con 1 guardia sale "A medias", "1 de 2"; con estado nuevo `a_medias` y dato `pide`; sin migración ni seed; 800 pruebas pasando, tipado y lint limpios). El usuario dijo que la subió el 2026-11-20; falta que la pruebe en producción.

**Esta sesión (todo en la rama `Alexis-Cambios`, solo Platinum):**

- **A-104 a A-109:** el sitio se arma con **puestos** (lo que pide el cliente: horas, hora de entrada, días, guardias a la vez); paso 2 del alta como lista de puestos con atajos; barra de guardias por puesto con color; Cobertura reorganizada (semana por puesto, detalle del día, columna Guardias, ancho completo).
- **A-110:** "Asignar guardia" en una sola ventana: el puesto manda el horario y se elige "Cómo trabaja"; el turno del catálogo se busca o se crea solo.
- **A-111:** suplencias desde el día ("Cubrir este hueco"); se quitan las pestañas y "Ver terminadas".
- **A-112:** pestaña **Bitácora** del sitio (quién está y quién estuvo + línea de cambios, armada con la auditoría).
- **A-113 y A-116:** calendario con puestos y colores, y que cuente los guardias a la vez.
- **A-114:** "a medias" en vez de rojo cuando hay guardias pero menos de los que pide el puesto; vista previa de la semana al asignar.
- **A-115:** resumen "Personas que necesita este sitio", desglose Día A / Día B, línea de personas necesarias al elegir cómo trabaja y preguntas simples en lugar de "Otro horario…".
- Lo que pide el cliente es "N a la vez"; las **personas** que hacen falta dependen de cómo trabaja cada guardia (2 a la vez con un día sí y uno no son 4 personas).

**Migraciones de esta racha:** A-101 `20261118020000_contactos_con_acceso`, A-102 `20261119010000_puestos_del_sitio`, A-103 `20261119020000_direccion_del_sitio`. Las dos últimas ya están en uso en producción (el sitio ya trabaja con puestos y dirección); **confirmar que A-101 esté aplicada**. A-104 a A-116: sin migración ni seed.

**Por probar en producción (el usuario ya subió todo):** A-114, A-115 y A-116 en el sitio de pruebas (Cobertura, ventana de asignar y calendario).

## Siguiente paso

El usuario traerá cambios pendientes; se registran en el [PLAN](PLAN.md) con ID antes de construirlos. Ya registrados:

1. **Probar A-114 a A-116 en producción** y corregir lo que salga.
2. **A-91 Documentos membretados:** resto de la etapa B (borrador desde asistencia/reporte/SOS/bitácora, bloques de datos del sistema, "Ver cambios", tablas) y etapas C y D. B3 (anexo del reporte de asistencia) lleva migración `20261117010000_documento_anexo` y `pdf-lib`; confirmar que esté subida.
3. **A-88 Roles y permisos:** hecha en local el 2026-11-18 con migración `20261118010000_permisos_a88` y **seed**; confirmar que esté subida y probada.
4. **A-68 Aviso de privacidad:** construido; falta que el abogado apruebe el texto y llenar sus datos entre corchetes (`packages/shared/src/constants/avisoPrivacidad.ts`, subir `AVISO_PRIVACIDAD_VERSION`, quitar `AVISO_PRIVACIDAD_ES_BORRADOR`).
5. **A-76 Pantalla de auditoría** (solo lectura): el usuario la quiere, sin fecha. **A-41 Correos / SMTP:** falta que el usuario dé host, puerto, usuario y remitente.
6. Pendiente menor de Cobertura: filas individuales por lugar y que el calendario mida traslapes parciales de horas entre guardias de horarios distintos (hoy compara por franja).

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
