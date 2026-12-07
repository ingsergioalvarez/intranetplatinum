# Changelog — Intranet Platinum Agency

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).
Cada entrada referencia las tareas (`Fx-yy`), alcances (`A-xx`) y decisiones (`D-xxx`) del [PLAN](docs/PLAN.md).

## [Sin publicar]

### Sesión 2026-12-07 (tarde) — SOS y sala del C2: sonido por respuesta y más motivos al cerrar (A-223 a A-225)

- **Sonido del C2 por respuesta (A-223):** el sonido de la sala del C2 se calla con **cualquier respuesta** (supervisor o admin tocan «Voy en camino», o el C2 toca «Estamos atendiendo» o registra cualquiera de sus respuestas), igual en todas las pantallas del C2. El SOS **sigue en rojo** hasta cerrarse y solo vuelve a sonar con un SOS nuevo. Antes solo callaba «Estamos atendiendo» y las respuestas registradas no lo apagaban. Regla compartida `emergenciaSuena` (shared).
- **Lo que hace el C2 ya no calla a supervisor y admin (A-223):** «Estamos atendiendo» del C2 antes quedaba como «quién la recibió»: callaba la sirena de supervisor y admin y detenía la repetición de la alerta. Ahora queda en la bitácora y avisa igual, pero **no cuenta como recibida**; supervisor y admin siguen con su sirena y la alerta se sigue repitiendo hasta que uno toque «Voy en camino». El C2 sigue sin cerrar SOS.
- **Más motivos al cerrar (A-224):** quien lanzó el SOS lo cierra con «Ya pasó, estoy bien», «Era una prueba» o «Fue sin querer» (el botón ahora dice «Cerrar la alerta» y abre esa lista; no hay botones nuevos en la pantalla principal). Supervisor y admin cierran además con esos motivos. Las pruebas y las falsas alarmas no cuentan como emergencias reales (`esEmergenciaReal`). Cada motivo avisa a quienes la recibieron con su texto. Sin migración: el resultado ya era texto.
- **Tarjeta del SOS en el C2 (A-225):** «Abierto hace m:ss»; «Sin contacto con X hace N min» en rojo cuando el C2 anotó «Llamamos: no contesta» y pasaron 3 minutos sin otro contacto; y «Ya respondieron: sin sonido» cuando el sonido ya se calló. El botón «Estamos atendiendo» del C2 desaparece una vez que respondió.
- **Textos:** manuales del C2, del guardia y del supervisor, ayuda del C2 y tips.
- **Pruebas:** 1220 pasan (nuevas: motivos del guardia, motivos de supervisor y admin, lo del C2 no calla a los demás, suena sin respuestas).

### Sesión 2026-12-07 — Guías de inicio por rol en PDF (A-221; A-220 descartado)

- **Guías de inicio (A-221):** cuatro documentos cortos para repartir, distintos del manual de la app: **Recursos Humanos** (primer día, primera semana, rutina y cómo lograr que todos puedan checar), **Supervisor** (sitios, puestos y turno de cada guardia, guardias pendientes de turno, rutina, qué exigir y mensaje listo para sus guardias), **Guardia** (primer día y checada paso a paso, si algo sale mal) y **Administrador / jefe de supervisores** (qué exigir a sus supervisores, rutas y zonas, y lo que solo él decide). Textos en `docs/manual/guias/`; salen en `docs/manual/pdf/manual-guia-*.pdf` con `node scripts/manual/build.mjs --solo=guia-rh|guia-supervisor|guia-guardia|guia-admin-zamora` (solo local, igual que los manuales). Sin capturas por ahora.
- **Descartado (D-032):** el reporte de adopción (A-220: `apps/api/prisma/reporte-adopcion.ts` y `scripts/reporte/adopcion.mjs`, solo lectura, probado únicamente con datos de ejemplo; el código se conserva) y la hoja de la jefa de la guía del administrador.
- **Hecho por el usuario:** quitó `quejas.ver` del rol de RH en producción.
- **Permiso «Cobertura de todos los sitios» (A-222):** nuevo `coberturas.todos_los_sitios`, que ningún rol trae (se da por persona en Roles y permisos). Un supervisor que lo tiene ve **todos los clientes y sus sitios**, el calendario y la cobertura de cualquier sitio, arma los puestos y asigna o quita guardias, cubre huecos, atiende casos y solicitudes de cobertura (ve todas y elige quién cubre) y recibe los **avisos de cobertura** de todos los sitios (turno sin cubrir, relevo que no llega, solicitudes). Lo demás (incidencias, ausencias, horas extra, reportes, privacidad) sigue limitado a sus sitios, y de un cliente o sitio ajeno **no cambia los datos ni el supervisor** (responde que solo lo cambia su supervisor o un administrador). Antes el límite era por rol y no había permiso que lo abriera. Código: `supervisorDeCobertura` en `core/cartera.ts`, `alcanceCobertura` en `sitios/alcance.ts`, `coordinadoresDeCobertura` en `avisos/duenos.ts`; clientes, sitios, puestos, cobertura, coberturas, casos y solicitudes. 1216 pruebas pasan. Manuales del supervisor (sección 24 bis) y del administrador, y matriz de permisos. Para subirlo hace falta el seed (permiso nuevo).
- **Lint:** se quitó una variable sin uso de `reporte-adopcion.ts`.

### Sesión 2026-12-06 — Roles y permisos: matriz y puertas por permiso (A-206, A-207)

- **Matriz de permisos (A-206):** `docs/MATRIZ_PERMISOS.md` con cada permiso por rol (de partida y opcional), generada del código y aprobada por el usuario como «lo recomendado». Detectados sin uso: `reportes.notificar`, `auditoria.ver` y el permiso viejo de horas extra del personal (se ocultarán en A-208).
- **Permiso nuevo `asistencia.revisar_rostros` (A-207):** revisar rostros (aprobar, rechazar, pendientes, incidencias de rostro, pantalla Rostros) se separa de registrarlos (`asistencia.rostros`). Lo traen administradores y RH, no los supervisores. Antes la regla era «solo si el rol es administrador o RH» en la pantalla, y el servidor dejaba pasar a quien tuviera `asistencia.rostros`; ahora lo manda el permiso en los dos lados. Los avisos de «rostro por revisar» van a quien tenga este permiso y el de perfiles.
- **Otras puertas por permiso (A-207):** «Cerrar jornada» y las acciones del guardia dependen de `asistencia.gestionar`; «Enviar a cubrir», de `coberturas.gestionar`; revertir una decisión de la bitácora, de `bitacora.revertir`; borrar un rostro, de `asistencia.eliminar_rostros`; la lista de Incidencias abre con revisar rostros o con la bitácora; el botón de Privacidad en Asistencia sale a quien tenga el permiso (salvo RH, que la trae en su menú).
- **Servidor y seed (A-208):** el servidor ya acepta dejar a un rol con cualquier conjunto de permisos disponibles (antes rechazaba tocar la base); solo `asistencia.marcar`, `portal.cliente` y `quejas.crear` siguen siendo exclusivos de guardia y cliente. El **seed ya no repone la base** en cada despliegue: solo agrega los permisos nuevos del catálogo a los roles que los traen de partida (y todos los de partida a un rol que no tenga ninguno). Los tres permisos sin uso (`reportes.notificar`, `auditoria.ver` y el viejo de horas extra del personal) dejan de mostrarse en Roles y permisos, por rol y por persona; no se borran. Corregido el texto de `asistencia.gestionar` (ya no dice «revisar horas extra»). La pantalla sigue con candados hasta A-209 y manda la base completa al guardar, así que se ve y se comporta igual.
- **Pantalla de Roles y permisos sin candados (A-209):** todos los permisos disponibles de un rol son casillas. Los que el rol trae de partida llevan la marca «Recomendado»; los que se apartan de eso se señalan («Extra: no es recomendado» si está encendido sin serlo, «Apagado: es recomendado» si falta), y arriba de cada rol un resumen: «N permisos distintos a lo recomendado» o «Está como se recomienda». Al guardar, si se apaga un recomendado o se enciende uno delicado, pide confirmar con la lista. «Restablecer a lo recomendado» sigue igual. Verificado a 360 px y 1440 px con datos simulados (casillas, marcas, resumen y confirmación; el guardado manda el rol completo). «Por persona» no cambió.
- **Lo recomendado de cada rol (A-212):** RH trae además crear y dar de baja usuarios y los documentos (ver, crear y emitir; aparece en su menú «Personal»); el **supervisor** deja de traer `c2.bitacora` (pierde «Bitácora C2», la nota del C2 en Asistencia y el indicador; los reportes que levanta el C2 siguen en Reportes) y trae `escaner.inspeccionar`; el **administrador** trae `escaner.administrar`. C2 y cliente no checan. Matriz actualizada en `docs/MATRIZ_PERMISOS.md`.
- **Script de reinicio (A-212, A-211):** `apps/api/prisma/reiniciar-roles.ts`. Sin cambios por defecto («solo mirar»: super administradores, lo que se agregaría y quitaría en cada rol, y los ajustes por persona); con `--aplicar` deja los seis roles en lo recomendado, limpia los ajustes por persona de todos menos de `--conservar` y, con `--bajar`, quita el super administrador a otro; todo en una transacción, con auditoría y una copia por stdout; `--restaurar` vuelve atrás con esa copia. No se probó contra una base real (compila y pasa el lint; la primera corrida en producción es la de «solo mirar»).
- **Hecho en producción (2026-12-06, 21:04):** corrido `reiniciar-roles.ts --conservar=1 --bajar=19 --aplicar`. Los seis roles quedaron en lo recomendado (administrador: +Escáner administrar, −permiso viejo; supervisor: +rostros, horarios, reportes oficiales y Escáner inspector, −bitácora del C2; RH: +crear y dar de baja usuarios y documentos, −permiso viejo; guardia, cliente y C2 sin cambios). Se limpiaron los ajustes por persona de Rocío Sánchez (id 24, tenía 18 permisos agregados) y de Erika Velázquez (id 26, tenía 6 quitados) por decisión del usuario, que los volverá a ajustar con calma. **Zamora (id 19) pasó de super administrador a administrador.** Quedó solo el super administrador del usuario (id 1), con sus 2 ajustes intactos. Copia para volver atrás en el servidor: `~/respaldo-roles-2026-12-06.json` (`--restaurar < archivo`).
- **Avisos de jornada extraordinaria por permiso (A-213):** antes los avisos de la jornada extraordinaria del personal iban a todos los que tenían el rol Administrador (aunque no pudieran decidir) y las decisiones, a todo RH por rol. Ahora el primer aviso va a quien tenga `horas_extra.decidir` (y, si no hay nadie, a quien tenga `horas_extra.desatorar`); a las 12 horas sin respuesta, a ambos; y la copia informativa de cada decisión, a quien tenga `informes.tiempo_extra`. Lo mismo en las horas extra de guardias para el aviso a RH. Así quien no tiene el permiso no recibe avisos que no puede atender.
- **Script de acomodo (A-213):** `apps/api/prisma/acomodar-permisos.ts` deja a Zamora (id 19, jefe de supervisores), a Erika (id 26, jefa) y al rol RH como se acordó; parte de lo recomendado de cada rol y guarda solo la diferencia por persona; sin cambios por defecto, `--aplicar` con copia por stdout y `--restaurar`.
- **Hecho en producción (2026-12-06, 22:53):** corrido `acomodar-permisos.ts --aplicar`. **Zamora** (id 19): 31 permisos, centrado en supervisores y rutas (se le agregó `rutas.gestionar`; sin usuarios, rostros, privacidad, documentos, catálogos, C2, zonas ni crear/baja/accesos de clientes). **Erika** (id 26): 30 permisos, administración sin lo operativo ni las emergencias (se le agregó `informes.tiempo_extra` y `documentos.eliminar`; recupera `asistencia.ver`). **Rol RH:** +Turnos, horario en PDF, ver quejas y ver clientes. Copia para volver atrás en el servidor: `~/respaldo-acomodo-2026-12-06.json` (`--restaurar < archivo`).
- **Bitácora sin líneas de jornada extraordinaria para quien decide (A-214):** en la bitácora del guardia y en la bitácora del perfil, las líneas de horas extra solo salen a quien tiene `informes.tiempo_extra` (RH); supervisor y administrador ven el resto sin ellas, igual que no ven historial en «Por decidir». El filtro está en el servidor (no solo en la pantalla) y no borra nada. Pruebas: 1195 pasan.
- **Manuales al día (A-215):** nuevo `docs/manual/rh.md` (14 secciones: menú, Inicio, Asistencia en solo lectura, incidencias, Rostros y Alertas, Privacidad, Usuarios, jornada extraordinaria, reportes y anexo, Checador, Documentos, avisos) registrado en la pantalla de Ayuda (RH y administrador); actualizados `supervisor.md` (sin Bitácora C2 ni Usuarios, con Escáner, rostros que revisan RH y administradores), `guardia.md`, `comun.md` (aviso de privacidad de todo el personal, avisos «Para tu información», cerrar la app si el menú se ve viejo), `c2.md` y `admin.md` (Roles y permisos sin candados, avisos por permiso, anexo, Escáner, bajar a un super administrador).
- **RH trae de partida lo que se le sumó en producción (A-213):** turnos y catálogos, horario en PDF, ver clientes y quejas, borrar rostros, celulares de un guardia, zonas y lanzar SOS; sus menús «Operación» (Clientes, Zonas, Turnos) y «Administración» (Catálogos). Así «Recomendado» coincide con lo que RH tiene en producción y «Restablecer» no se lo quita.
- **Corregido:** el supervisor recibe el aviso de pantalla o cara de otro con un enlace al detalle de la incidencia, y desde que revisar rostros pasó a ser un permiso aparte ese detalle le daba error (403); ahora el supervisor puede **abrir** el detalle (ver la foto y actuar al momento), pero no listar ni marcar revisadas (eso es de RH y administradores).
- **Avisos solo a quien corresponde (A-216):** (1) las **emergencias (SOS)** solo le llegan a quien tiene `emergencias.atender`: antes, el administrador dueño del supervisor, el de un supervisor que lanza, todos los administradores cuando lanza el super administrador y los super administradores en la escalada recibían el SOS por cartera o por rol aunque se les hubiera quitado el permiso; si nadie de la cadena puede atenderla, le llega al super administrador para que no se pierda, y el C2 la sigue recibiendo siempre; (2) el aviso de **horas extra de guardias** va a quien tiene `horas_extra.decidir` (antes `asistencia.gestionar`, que no abre la pantalla); (3) el **super administrador ya no recibe los avisos por permiso mientras haya alguien más con ese permiso**, solo cuando nadie más puede atenderlos. Pruebas nuevas: SOS sin permiso, y el orden de la búsqueda del super administrador. 1197 pasan.
- **Barra del celular y visita extra (A-217):** el Escáner PDR del administrador y del supervisor desaparecía de la barra de abajo y de «Más» cuando había más de cinco opciones; ahora lo que sobra sale en «Más», en un grupo sin título (lógica en `barraMovil.ts`, con pruebas). La **visita extra** muestra todos los sitios (por cercanía con GPS, por nombre sin él, con buscador) y ya no depende de «sitios cercanos»; si no se está en el radio o no hay GPS, la visita se envía y queda por revisar, y el servidor **ya no la rechaza por distancia** (antes respondía 422 con internet); la llegada normal no cambia.
- **Un solo módulo «Rostros» (A-218):** `/rostros` con las pestañas **Registros**, **Incidencias** y **Alertas**, cada una con sus pendientes y un solo número que suma los tres (barra, menú y botón de Asistencia). Los avisos abren directo en su pestaña (`?pestana=` y `&id=`); las rutas viejas (`/asistencia/rostros`, `/alertas-rostro`, `/asistencia/incidencias?clase=rostro`) redirigen, y el supervisor sigue abriendo el detalle de su aviso. La barra de RH queda Inicio, Asistencia, Rostros, Checador. **Inicio de RH:** resumen «Hoy, todo el personal» (checaron de N, tarde, falta, sin checar; campo nuevo `resumen` en `/checadas/personal`), tarjeta «Rostros», «Sin aviso de privacidad», «Jornada extraordinaria sin respuesta» y atajos; sin el bloque de últimas alertas.
- **Los mapas muestran los sitios (A-219):** `GET /api/sitios/mapa` (RH, administrador y super administrador, todos; supervisor, solo los suyos; guardia, cliente y C2, 403) y una capa con interruptor «Mostrar sitios» (encendido de partida y recordado) en los mapas de rutas y de revisión de llegada; en Checadas el interruptor arranca encendido; Zonas y el editor ya los tenían.
- Pruebas: 1208 pasan; `tsc` y `eslint` limpios. Manuales de RH, supervisor y administrador al día. Sin verificar a ojo con datos reales: abrir el detalle de una incidencia desde un aviso, «Marcar revisadas» dentro del módulo, la vista del administrador y del supervisor, y los mapas de Zonas y Checadas.
- **RH ya no trae `quejas.ver` (decisión del usuario):** no tenía puerta en el menú (la pantalla de Quejas pide `quejas.gestionar`) y no hace falta. Se quita de lo recomendado de RH; en producción se apaga en Roles y permisos → Recursos Humanos.
- Se dejan por rol a propósito: la distribución del menú de cada rol y lo de solicitudes de cobertura y cobertura del sitio (el administrador es el jefe de los supervisores).
- Con los permisos de partida todo se ve igual que hoy. Pruebas: 1192 pasan (un supervisor al que se le da «Revisar rostros» sí entra; sin él, 403). `tsc` y `eslint` limpios. No se revisó a ojo en pantalla.

### Sesión 2026-12-06 — Horas extra: quién decide, quién ve y el anexo del reporte (A-202 a A-205)

- **Cadena de decisión (A-202, opción C):** guardia → su supervisor; supervisor → los administradores (jefe de supervisores); administrador o RH con turno → los demás administradores (si no hay otro, RH). **RH ya no decide de primera línea ni las suyas:** solo puede decidir lo que lleva 12 horas sin respuesta.
- **Permisos nuevos:** `horas_extra.decidir` (supervisor y administrador: solo aprueban o rechazan lo que les toca), `horas_extra.desatorar` (RH: las de 12 h sin respuesta) e `informes.tiempo_extra` (RH: el anexo del reporte; el administrador y el supervisor pueden recibirlo en Roles y permisos). `asistencia.horas_extra_personal` queda sin uso (no se borra; solo se puede conceder al administrador). El seed los agrega a los roles ya guardados.
- **Quien decide ya no ve historial ni reportes (A-202, A-203):** las pantallas de horas extra de guardias y del personal son solo «Por decidir» (sin pestañas «Todas» ni «Reporte»); el servidor devuelve solo lo pendiente que le toca aunque pida otra cosa, y el reporte exige `informes.tiempo_extra`. El botón de Asistencia aparece solo si hay algo pendiente. Un administrador ve de los guardias lo de sitios sin supervisor y lo que ya subió por falta de respuesta. El supervisor no puede decidir las del personal. Las rutas no se borran.
- **Avisos (A-205):** cada decisión le llega a RH como «Para tu información» (quién decidió y el motivo, sin enlace); a las 12 h sin respuesta el aviso sube a los administradores **y a RH**; en el Inicio de RH, dos tarjetas: «Horas extra sin respuesta» (personal) y «de guardias sin respuesta».
- **Reporte normal con tope (A-204):** cada día cuenta como máximo lo que dura el turno; lo que pasa de la hora de salida ya no se suma como trabajado. Los días sin turno programado cuentan completos. **Las cifras del reporte normal bajan en los días con tiempo extra** (los reportes ya emitidos no cambian).
- **Anexo de jornada extraordinaria (A-204):** casilla «Agregar el anexo de jornada extraordinaria» en «Nuevo reporte», solo con `informes.tiempo_extra`: todo el tiempo extra del periodo (guardias y personal) con persona, rol, día, horas, origen, estado (aprobada, rechazada, por decidir, sin respuesta), quién decidió y el motivo; en pantalla, Excel y PDF, de uso interno. El servidor no manda el anexo a quien no tiene el permiso. El personal de oficina solo entra en el reporte general.
- **Sección propia en Roles y permisos (A-204):** los tres permisos nuevos salen en «Jornada extraordinaria» (antes quedaban en «Asistencia»), con la palabra «jornada extraordinaria» en su descripción.
- **Datos de prueba del anexo:** `apps/api/prisma/prueba-jornada-extra.ts` crea un solo guardia ficticio («PRUEBA Guardia Jornada Extra», `prueba_jornada@prueba.local`) con su cliente, sitio y turno, cinco jornadas con checadas y tiempo extra aprobado, rechazado, por decidir y sin respuesta, más una captura. `--borrar` lo quita (si ya hay reportes emitidos de él, lo da de baja).
- Pruebas: 1192 pasan (nuevas: cadena, vista solo de lo pendiente, RH solo de lo escalado, aviso informativo a RH, tope, anexo y su permiso). Verificado: `tsc` y `eslint` limpios.
- **No se hizo (queda claro):** las líneas de «Horas extra» de la bitácora del guardia siguen visibles para quien ve esa bitácora; la pantalla, el Excel y el PDF del anexo no se revisaron a ojo (solo que se generan sin error).

### Sesión 2026-12-05 — Cierre

- **En producción y funcionando** (comprobado por el usuario): A-187 a A-201, salvo la prueba del checador: textos por rol, avisos de rostro a RH, pantalla de RH (Inicio, Alertas de rostro), Asistencia ordenada por quién decide, el supervisor resuelve las ausencias de sus guardias con escalamiento a las 24 h, contador de Incidencias solo pendiente, tabla **Todo el personal** y aviso de privacidad para todo el personal. Ya no quedan como pendientes de prueba.
- **Checador probado con la cámara real y aprobado por el usuario (registro muy bien):** el checador (A-188, A-191, A-192 y A-193: gestos, fases y ritmo, guía de posición, cuenta 3-2-1, repetir foto, detector de pantalla con duda).
- Nota: si la barra de abajo del celular salía con el menú viejo de RH (Checador, Horas extra del personal, Usuarios y Privacidad), era la copia guardada de la app: al cerrarla por completo y abrirla de nuevo sale la nueva.
- Hecho en producción: `privacidad.ver` quitado al rol Supervisor desde Roles y permisos (A-189).
- **Siguiente:** A-201 (horarios de todo el personal), calibrar el detector de pantalla con los puntajes de la auditoría cuando haya casos, y A-178 (secuencia de fotos del registro).

### Sesión 2026-12-05 — Aviso de privacidad para todo el personal (A-189)

- Cambiado (A-189): la lista de **Privacidad** y su conteo (la tarjeta de RH «Sin aviso de privacidad» y el botón de Asistencia) cubren a **guardias, supervisores, administradores y RH**, cada uno con su rol (antes solo guardias). API nueva `GET /api/privacidad/personal`; `/guardias` sigue respondiendo lo mismo por si alguien tiene abierta la versión anterior de la app.
- Cambiado: el aviso de campanita a quien no ha aceptado lleva a **Checador** (`/checar`) si no es guardia, y el que le llega a RH y a los administradores dice «**Persona** sin aceptar el aviso de privacidad» con su nombre y rol.
- Cambiado: el **supervisor ya no tiene `privacidad.ver`** de partida (es de RH y administradores). En producción el rol Supervisor ya creado lo conserva hasta que un super administrador lo quite en «Roles y permisos» (el seed agrega permisos, no los quita); quien lo conserve ve solo a los guardias de sus sitios.
- El candado no cambia: supervisores, administradores y RH ya no podían checar sin aceptar; ahora además se ve quién les falta.
- Pruebas: 1185 pasan (la lista con el rol, RH la ve, el supervisor sin permiso no entra y con permiso ve solo a sus guardias, el aviso lleva a Checador a quien no es guardia).
- Aclaración: lo que se cambió antes en esta jornada fue el **texto** del aviso (ya no menciona al supervisor); a quién cubre la lista se resolvió aquí.

### Sesión 2026-12-05 — Asistencia de todo el personal en una sola tabla, Fase 2 (A-197)

- Añadido (A-197): en **Asistencia**, un selector **Todo el personal / Guardias / Oficina** para RH y administradores (abren en **Todo el personal**). Una fila por persona, ordenadas por nombre, con su **rol**, su **lugar** (el sitio, o la zona donde checó), entrada, comidas, salida, horas y estado. Los **guardias** se ven con las mismas celdas de siempre (foto de la checada, alertas, turno) y los botones «Enviar a cubrir» y «Cerrar jornada» para quien opera; la **oficina** (supervisores, administradores y RH) con las de Checadas de zonas. Al tocar a un guardia se abre su ficha; a alguien de oficina, su detalle del día (solo lectura). Búsqueda por nombre (y correo o sitio), «Solo con alerta» (en la oficina: tarde, falta, sin salida, comida larga o alerta en alguna checada), paginación y el aviso «Día sin trabajo» cuando toca.
- Añadido: API `GET /api/checadas/personal` (permiso `asistencia.ver_checadas_zona`: RH y administradores). No calcula nada propio: junta la asistencia de los guardias con el tablero de oficina, así que una persona no aparece con un estado distinto aquí y allá. Sin migraciones.
- Sin cambio: el supervisor sigue viendo solo a sus guardias, sin selector. «Falta» y «Sin checar aún» de la oficina se quedan como estaban. **Checadas de zonas** sigue como botón de Asistencia, con sus ajustes.
- Pruebas: 1183 pasan (junta guardias y oficina con el estado de cada pantalla, por grupo, búsqueda y alertas, paginación, día sin trabajo, permisos). Verificado en pantalla a 360 px y 1440 px con RH, administrador y supervisor.
- **Pendiente nuevo (A-201):** definir bien los horarios de todo el personal (hoy los guardias llevan turno por sitio y la oficina un horario base de 9:00 a 18:00 o su turno del catálogo); se ve en detalle después.

### Sesión 2026-12-05 — Escalamiento de ausencias y contador de Incidencias (A-199, A-200)

- Añadido (A-199): si una **solicitud de ausencia** lleva **24 horas** sin que el supervisor la resuelva, se le avisa **una sola vez** al administrador («Solicitud de ausencia sin atender», con aviso ligado). Se marca atendido solo cuando alguien la resuelve o la cancela. Corre cada minuto junto con las demás revisiones de turnos (`EscalamientoAusencias`). Un guardia sin supervisor ya manda su aviso al administrador desde el principio; en ese caso el aviso a las 24 h funciona como recordatorio.
- Corregido (A-200): el número rojo de las pestañas **Asistencia** y **Rostro** de Incidencias contaba **todas** las del mes (la de Rostro decía 11 con todo ya revisado). Ahora cuenta solo las **pendientes**, por clase, y desaparece cuando no hay; la columna «Sin atender» y la tarjeta «Incidencias de rostro» del Inicio de RH cuentan igual (la API suma `pendientesAsistencia` y `pendientesRostro`).
- Pruebas: 1177 pasan (escalamiento: a las 24 h, una sola vez, no si ya se resolvió; pendientes por clase).

### Sesión 2026-12-05 — El supervisor resuelve las ausencias de sus guardias (A-198)

- Cambiado (A-198): el **supervisor aprueba o rechaza las ausencias de sus guardias** (recibe `ausencias.resolver`, con el límite de sus guardias); el administrador resuelve cualquiera. Antes solo el administrador las resolvía y el supervisor las pedía.
- Cambiado: la ausencia que el supervisor **registra** para un guardia suyo queda **aprobada al guardarla** (como la del administrador).
- Cambiado: la solicitud de un guardia le avisa **a su supervisor** («Solicitud de ausencia», con aviso ligado); **al administrador solo si el guardia no tiene supervisor**. Una **incapacidad aprobada** avisa a RH («Incapacidad aprobada», para nómina y seguro).
- Cambiado: quien resuelve puede **cancelar** una pendiente o una aprobada que no ha empezado (de sus guardias); una que ya empezó no se cancela.
- Sin cambio: RH las ve resueltas, solo lectura.
- Pruebas: 1173 pasan (el supervisor resuelve solo a sus guardias; el guardia no; incapacidad aprobada avisa a RH; el supervisor cancela solo las suyas). Al subir hay que correr `db:seed` para que el rol Supervisor reciba el permiso.
- Pendiente: el escalamiento al administrador se hizo enseguida (A-199, abajo).

### Sesión 2026-12-05 — Asistencia ordenada por quién decide, Fase 1 (A-196)

- Cambiado (A-196): los botones de **Asistencia** van en dos grupos: **Operación** (cambios de turno, horas extra de guardias, calendario y casos de cobertura, emergencias, horarios PDF; supervisor y admin) y **Personal** (incidencias, ausencias, **reportes oficiales**, horas extra del personal, checadas de zonas, rostros, alertas de rostro y, solo para el admin, privacidad; RH y admin). Cada quien ve solo los de sus permisos (RH ya no pide cobertura, cambios de turno ni emergencias). En el celular siguen en el botón «Secciones», con los dos grupos.
- Cambiado: **Incidencias** con pestañas **Asistencia** y **Rostro** (con su cuenta cada una). El supervisor solo ve la de asistencia.
- Cambiado: **menús por rol**: admin con cuatro grupos (Mi jornada, Operación del sitio, Seguimiento, Administración); Checadas de zonas, Horas extra del personal, Privacidad y Alertas salen de su menú y son botones de Asistencia; el **supervisor ya no tiene Privacidad**; **RH**: Inicio, Asistencia, Alertas y Checador abajo y Rostros, Usuarios y Privacidad en «Más».
- Añadido: **RH ve la asistencia en solo lectura**: la tabla del día y la ficha del guardia, las incidencias de asistencia (sin los botones de justificar, confirmar falta, decidir ni comentar), las **ausencias ya resueltas** y los **reportes oficiales** (los genera y descarga). Permisos de RH: `asistencia.ver`, `informes.administrar` y los nuevos `bitacora.ver` y `ausencias.ver` (solo lectura). La API lo hace cumplir: la bitácora y las ausencias se leen con el permiso de ver y se decide con el de gestionar.
- Cambiado: «Horas extra» pasa a llamarse **«Horas extra de guardias»**; Checadas de zonas y Horas extra del personal tienen su «volver a Asistencia».
- Pruebas: 1172 pasan (RH lee la bitácora pero no decide, ve las ausencias solo resueltas y no puede pedir ni resolver; menús de cada rol). Verificado en pantalla a 360 px y 1440 px con RH, administrador y supervisor.
- Nota: hasta aquí solo el administrador resolvía ausencias; A-198 (más arriba) lo cambia: el supervisor resuelve las de sus guardias.
- Pendiente (Fase 2, A-197): la tabla **«Todo el personal»** (guardias y oficina juntos). Hasta entonces RH ve en Asistencia solo los guardias y al personal de oficina en «Checadas de zonas». Al subir hay que correr `db:seed` (permisos nuevos de RH).

### Sesión 2026-12-05 — Pantalla de Recursos Humanos (A-195)

- Añadido (A-195): **Inicio de RH** como primera pantalla (en vez de mandarlo directo al Checador): botón de checar según lo que sigue en su día y tarjetas de lo que hay que atender (rostros por revisar, incidencias de rostro, alertas de rostro, sin aviso de privacidad, horas extra por aprobar) más las últimas alertas.
- Añadido: **Alertas de rostro** (`/alertas-rostro`, API `/api/alertas-rostro`): las personas con checadas que pasaron con «Verificación baja» o «Posible pantalla» sin revisar en los últimos 30 días, con filtros de tipo, rol y nombre; al elegir a una persona, la foto de cada checada (sitio o zona) junto a las fotos de su registro y el puntaje del detector; **Marcar revisadas** (guarda quién y cuándo en la auditoría; desde entonces solo cuentan las alertas nuevas de esa persona) y **Actualizar su registro** (abre el registro de rostro). Lista y persona lado a lado en escritorio y en dos pantallas en celular.
- Cambiado: **menú de RH**: Inicio, Rostros, Alertas y Checador abajo; Incidencias de rostro y Privacidad (Atención) y Horas extra, Checadas de zonas y Usuarios (Personal) en «Más». Al administrador se le suma Alertas en «Consulta». Los enlaces «volver» de Rostros e Incidencias regresan al Inicio a quien no puede abrir Asistencia.
- Cambiado: a **RH** se le agregan los permisos `inicio.ver` y `asistencia.ver_checadas_zona` (con éste también puede cambiar los ajustes de Checadas de zonas: días sin trabajo y quién no checa). Hay que correr `db:seed` al subir para que los roles ya creados los reciban.
- Cambiado: el **supervisor ya no ve** «Verificación baja» ni «Posible pantalla» en la lista del día ni en la ficha del guardia (se esconden en el servidor, como al cliente); lo operativo no cambia.
- Sin permiso nuevo: se usa `usuarios.perfil` (RH y administradores) para las alertas de rostro y el menú de RH usa rol y permiso, como ya hacía la ruta de Rostros.
- Pruebas: 1170 pasan (módulo nuevo, menú de RH, alertas escondidas al supervisor). Verificado en pantalla a 360 px y 1440 px con datos de prueba.
- Cambiado: el **aviso de privacidad** (borrador) dice cómo funciona hoy: el resumen, los intentos rechazados, la alternativa si no acepta y la sección «Quién puede ver tus datos» hablan de **Recursos Humanos y la administración** (rostro, fotos de registro y alertas) y de que el supervisor ve la foto y la ubicación de las checadas; y avisa que una verificación dudosa se registra con una alerta que revisa RH. No se subió la versión del texto (`borrador-0`): a quien ya aceptó no se le vuelve a pedir; se sube cuando el abogado entregue el texto final.
- Pendiente: probarlo con una cuenta de RH real; A-189 (aviso de privacidad para todo el personal; la tarjeta «Sin aviso de privacidad» cuenta hoy solo guardias).

### Sesión 2026-12-05 — Los avisos de rostro pasan a RH (A-194)

- Cambiado (A-194): lo de identidad, biometría y privacidad es de **Recursos Humanos**, no del supervisor del sitio. Van **solo a RH** (con administradores; sin ellos, a los super administradores): «Verificación baja» y «Posible pantalla» (el aviso por racha de 3), «Dice que no es esa persona» y el rostro que ya estaba registrado en otra cuenta.
- Cambiado: los **casos fuertes de engaño** (pantalla con seguridad, cara casi idéntica a otro usuario) van a **RH y también al supervisor del sitio**, que está ahí y puede actuar al momento.
- Sin cambio: lo operativo (retardos, faltas, fuera del sitio, comidas, cobertura, SOS) sigue con el supervisor; la revisión de rostros ya era de RH y administradores.
- Nota: RH ya puede abrir Rostros e Incidencias (tiene `asistencia.rostros`). Pendiente (A-195): su pantalla propia y esconder las alertas biométricas al supervisor en las listas de checadas.
- Pruebas: 1160 pasan (destinatarios comprobados en 4 casos).

### Sesión 2026-12-05 — El detector de pantalla ya no acusa con duda (A-193)

- Cambiado (A-193): el detector de pantalla o foto **solo bloquea y avisa cuando está muy seguro** (puntaje < 0.1) **y de forma sostenida** (5 lecturas seguidas en vivo, 3 al tomar la foto). Con duda (puntaje < 0.2) la checada **pasa** con la alerta nueva **«Posible pantalla o foto»** y su foto; ya no sale el rojo ni se avisa al supervisor. El puntaje queda en la auditoría (`asistencia.posible_pantalla`) para calibrar el detector con casos reales.
- Cambiado: **un solo aviso a RH por racha** de 3 checadas seguidas con «Posible pantalla» o con «Verificación baja» (antes la de verificación baja repetía cada 3): una checada sin esa alerta corta la racha. Así a quien el detector falle cada día no se le llena a RH de avisos.
- Quitado: el **segundo gesto** por duda del detector, el mensaje «No se ven bien tus ojos» en el checador (nunca frena la foto) y la franja blanca vacía de abajo (el panel solo sale con las alertas rojas).
- Añadido: la alerta `posible_pantalla` (escondida al cliente) y los campos `posiblePantalla` y `vidaPantalla` en las checadas (guardias y zonas, también las hechas sin conexión).
- Caso: al probar A-192 el detector dijo «Parece una pantalla o foto» dos veces con una cara real de frente (lentes, poca luz y celular en la mano) y avisó al supervisor.
- Pruebas: 4 nuevas (alerta, auditoría con el puntaje, una sola vez por racha, zonas). **Falta probar con la cámara real** y, con los puntajes de la auditoría, calibrar los umbrales.

### Sesión 2026-12-05 — Checador por fases, con calma y con revisión (A-192)

- Cambiado (A-192): el checador ya no hace todo a la vez. Va **una fase a la vez y solo avanza**: 1) colocarse (guía de posición; cada mensaje dura al menos 2 s y no parpadea aunque la mano tiemble; 1.5 s bien puesto para pasar), 2) «Perfecto, no te muevas» (≥ 2 s) mientras se la reconoce; si el reconocimiento tarda 5 s sigue igual y la checada queda con «Verificación baja», 3) saludo «Hola, Luis» 2 s, 4) un gesto sencillo al azar con su flecha, sin tiempo límite y sin regaños por la posición, 5) «¡Bien!» 2 s y «Ahora regresa al frente con calma», 6) cuenta **3, 2, 1** con la cara de verdad en posición (si se sale 0.8 s vuelve a «regresa al frente»), 7) foto y revisión con **Registrar / Repetir foto** (ya existía; ahora repetir no vuelve a reconocer ni a saludar).
- Cambiado: óvalo, puntos y mensaje se ponen **verdes a la vez**; el mensaje sale **una sola vez**, arriba (se quitan los indicadores y el texto repetido de abajo en el checador). El saludo ya no es una etiqueta aparte (tapaba la flecha); solo quedan las alertas rojas de pantalla o de otra persona.
- Cambiado: salirse un poco del óvalo solo pausa la fase; solo se reinicia si la cámara no ve la cara 5 s (antes 0.6 s). Quien checa ya no necesita estar «confirmado» para avanzar: lo frena una pantalla o la cara de otro usuario.
- Caso: al probar A-191 los mensajes parpadeaban, el gesto arrancaba a media corrección (el reconocimiento terminaba de pronto) y la flecha tapaba el mensaje.
- Pendiente: probarlo con la cámara real; los tiempos (`BIEN_MS`, `PERFECTO_MS`, `SALUDO_MS`, `BIEN_GESTO_MS`, `REGRESO_MS`, `CUENTA_MS`, `MENSAJE_MIN_MS` en `EscanerRostro.tsx`) se ajustan según la prueba.

### Sesión 2026-12-05 — El checador usa la misma guía del registro (A-191)

- Cambiado (A-191): al checar, la cámara usa la **misma zona fija de mensajes del registro**, una corrección a la vez y en orden (óvalo, luz, obstrucción, ojos, teléfono, postura): «Acércate», «Aléjate», «Busca más luz», «Pon tu cara dentro del óvalo». Antes el checador tenía su propia lista y por eso no decía nada de distancia.
- Cambiado: el gesto va en esa zona con su flecha. **Sin límite de tiempo ni barra**: si se atora 10 s sale una ayuda suave («Gira un poco más hacia la flecha»), sin incidencia. El giro necesario es menor (0.25 → 0.17; arriba/abajo 0.8/1.2 → 0.86/1.14) para que la flecha se quite pronto.
- Cambiado: tras el gesto, «¡Bien! Ahora regresa al frente», luego la cuenta **«No te muevas… 2, 1»** y la foto sola (sin esperar los ojos). Antes del gesto basta 1 s con la cara bien puesta y sin cuenta («Perfecto, así»).
- Cambiado: «Tomando foto… No te muevas» es una etiqueta arriba y ya no oscurece toda la cámara.
- Corregido: con lentes ya no sale «Algo tapa tu cara» sin motivo (se compensa la confianza del detector); «No se ven bien tus ojos» sigue sin salir con lentes ni después de 12 s y nunca bloquea la foto.
- Quitado: las tarjetas propias del checador (gesto con barra de tiempo, «No veo tu cara», «No te muevas», teléfono).
- Pruebas: 4 nuevas de gestos (`camaraRegistro.test.ts`). **Falta probarlo con la cámara real** (fue lo que falló en la prueba de A-188: esto lo corrige).

### Sesión 2026-12-05 — Ubicación del sitio con su precisión (A-190)

- Añadido (A-190): en el formulario del sitio, «Usar mi ubicación» muestra la precisión de la ubicación tomada. Con más de 50 m avisa que es aproximada (computadora o Wi-Fi) y sugiere hacerlo desde el celular parado en el sitio o pegar las coordenadas de Google Maps; con buena precisión lo confirma. Escribir o pegar coordenadas quita el aviso.
- Cambiado: en Checador, «Estás a X m del sitio» muestra también la precisión del GPS del celular (±N m).
- Caso: un sitio creado con «Usar mi ubicación» desde la PC quedó a 659 m del celular estando en el mismo lugar.

### Sesión 2026-12-05 — Checador natural y sin falsas acusaciones (A-188)

- Cambiado (A-188): los gestos al checar son solo **girar a un lado u otro, mirar arriba o bajar la cabeza** (al azar, sin repetir el anterior); se quitan sonreír, parpadear y abrir la boca. Si no lo hace a tiempo se vuelve a pedir el mismo, sin incidencia.
- Cambiado: **un parecido bajo con su propio rostro ya no bloquea ni acusa.** La checada se registra (guardias y zonas) con la alerta **«Verificación baja»** (antes «Rostro no confirmado») y su foto. La verificación en vivo ya no frena: «dudoso» deja seguir.
- Cambiado: **«rostro de otra persona» solo con evidencia fuerte**: la cara es casi idéntica a la de otro usuario (distancia < 0.35) y más cercana a esa persona que a la propia, con o sin rostro propio. Antes bastaba 0.5 (caso Luis Adrián → Samir con 0.49 y ojos cerrados).
- Añadido: si la persona lleva **3 checadas seguidas con verificación baja** (y de 3 en 3) se manda **un solo aviso** a quien revisa, con el nombre y su rol.
- Quitado: fallar el gesto ya no crea incidencia (el servidor ignora `reto_fallido` de clientes viejos). El único bloqueo que queda es el detector de pantalla o foto y la cara casi idéntica a otro usuario.
- Docs: `docs/manual/guardia.md` con el nuevo flujo. Las filas viejas de `docs/ASISTENCIA.md` (DA-22 a DA-29) quedan como historia.
- Pruebas: 1153 pasan. **Falta probarlo con la cámara real** (gestos, flecha, «regresa al frente», foto sola).

### Sesión 2026-12-05 — Textos por rol (A-187)

- Cambiado (A-187): los textos que hablan de cualquier persona que checa o tiene rostro dicen «persona» y llevan el **rol junto al nombre** («Luis Adrián (Administrador)»), con la función compartida `nombreConRol` (sale del nombre del rol, así un rol nuevo aparece solo). Incidencias de rostro (motivo «Rostro de otra persona», bitácora, avisos, «Persona:», «Ver perfil»), intentos del perfil, avisos de checada en oficinas, registro y revisión de rostros, lista de incidencias y mensajes de error de rostro. El aviso de rostro lleva a `/checar` si la persona no es guardia. Lo propio de guardias (turnos, sitios, cobertura, comidas, ausencias) no se tocó.
- API: las incidencias y los intentos traen el rol de las dos personas (sin migración).
- Pruebas: 1150 pasan (textos con rol actualizados en `asistencia.test.ts`).

### Sesión 2026-11-30 #102 — Platinum se muda al servidor A (A-155)

- Cambiado (A-155): Platinum corre ahora en el servidor **A** (`/opt/apps/platinum`, usuario `platinum` con llave, proyecto Docker `platinum`). Se movió el mismo túnel de Cloudflare, así que `platinum.grupocomunicalo.mx` y las apps instaladas siguen igual. Se hizo con respaldo (base: 103 usuarios y 57 tablas; 25 fotos), ensayo sin túnel ni notificaciones y corte con la app detenida. El servidor viejo quedó apagado, sin borrar.
- Cambiado: `deploy/cloudflared.yml` y `docker-compose.yml` sin la ruta de SSH por el túnel (A-149 en esa parte se descartó, D-029); comentarios de `actualizar.sh` y `subir-produccion.cmd`; `docs/DESPLIEGUE.md` con el servidor nuevo.
- Se mantiene el flujo de subir de siempre (`git archive` + `scp` + `docker compose`), ahora hacia A; el flujo por GitHub no se usa.
- Comprobado: las notificaciones push llegan al celular desde A. Secretos de la mudanza limpiados en la PC y en A.
- Añadido (A-155): `deploy/respaldar.sh`, respaldo diario de la base y las fotos en A (3:00 a.m. de México, cron del usuario `platinum`, 14 días, verificado). Prueba manual: 57 tablas y 25 archivos.
- Añadido (A-157): **funcionar sin internet para todos los roles (menos Cliente) con PIN obligatorio.** El perfil se guarda solo en el celular al entrar (con aviso claro). Con la sesión abierta se entra directo sin internet; si cerró sesión, toca su nombre y escribe su **PIN**, que ahora también se **comprueba en el celular** (copia codificada PBKDF2 con sal, `core/auth/pinLocal.ts`; 5 errores bloquean y piden la contraseña con internet). Sin internet solo se ve **Checar** (y Mi ruta cuando exista): lo demás dice «Sin conexión» (`SoloChecarSinConexion`). Al volver la red la sesión se abre sola con el PIN que escribió y se envía lo pendiente. El estado de Checar se guarda en el celular desde que entran con señal.
- Cambiado (A-157): el **PIN es obligatorio**: se crea en la misma pantalla de «Crea tu contraseña» del primer ingreso; quien ya entró lo crea en una ventana que no se puede cerrar (sin pedir contraseña); quien ya tenía PIN lo escribe una vez para que el celular guarde su copia («Olvidé mi PIN» crea uno nuevo con contraseña). **El primer PIN de un celular ya no pide la contraseña** (API); cambiarlo sí. «Quitar PIN» se oculta; quitar **este** celular cierra la sesión y avisa que se pedirá el PIN otra vez. El reseteo del administrador ya revocaba los celulares guardados (y con ellos el PIN).
- Quitado (A-157, a petición del usuario): la ventana «¿Guardar tu perfil en este celular?» (`OfertaPerfil`), el aviso «Crea un PIN» (`AvisoPin`) y `ofertaPerfil.ts`.
- Pruebas: una nueva del primer PIN sin contraseña y otra ajustada (41 en `auth.test.ts`); prueba en navegador simulado de punta a punta (crear contraseña y PIN, entrar sin internet con sesión abierta, con PIN y con PIN incorrecto, «Sin conexión» en otras secciones, regreso de la señal). Falta probarlo en un celular real.
- Subido a A el 2026-12-01 y probado en un celular real con una cuenta de guardia. **Condición:** la persona entra con internet una vez después de la actualización (así el celular guarda su estado de Checar y la copia de su PIN); desde entonces entra sin internet.
- Corregido (despliegue): al descomprimir sobre lo que ya hay en A, los archivos borrados del código se quedaban y rompían la construcción de la web; `DESPLIEGUE.md` ahora borra `apps packages docs` antes de descomprimir.
- Manual: secciones de PIN y entrar sin internet reescritas (`comun.md`) y nota en `guardia.md`.
- Añadido (A-131, rehecha el 2026-12-02): **planeación de rutas con semana tipo.** Pantallas nuevas: **Rutas** (panel general: una tarjeta por persona con ruta ese día y su avance «4 de 7»; el día se cambia con flechas), **detalle** de una persona (lista y mapa; verde visitado, azul pendiente) y **Planear rutas** (cuadrícula lunes–domingo: agregar, quitar, subir y bajar, nota corta opcional, **copiar la ruta de otro supervisor** sin borrar lo que ya tenga y **pasar un día a otro supervisor** solo esa fecha). El orden es orientativo. Permiso nuevo `rutas.hacer` (el rol Supervisor lo trae; a un administrador, como el director, se le da por persona); `rutas.gestionar` sigue por persona. Migración `20261203000000_rutas_semana_tipo` (reemplaza `ruta_reglas` por `ruta_sitios`) y **seed**. Todo se audita (`rutas.plan_agregar`, `plan_quitar`, `plan_nota`, `plan_mover`, `plan_copiar`, `pasar_dia`).
- Añadido (A-160): **marcar sin internet de forma confiable y revisión del jefe (entrega 1).** Con internet «Llegué» sigue estricto (el GPS debe validar). **Sin internet** el botón siempre se puede usar: si el GPS confirma, se marca normal; si no, dice **«Llegué (sin verificar)»**, pregunta **«¿Ya llegaste?»** y, con «Sí», pide la foto (obligatoria) y guarda la mejor ubicación (lectura nueva, o la última conocida con su hora, o ninguna) y desde cuándo no hablaba con el servidor. La **visita extra funciona sin internet**: se elige el sitio de la **lista guardada en el celular** (con buscador y por cercanía) y queda guardada para enviarse sola. Al llegar al servidor la llegada queda **verificada** o **sin verificar** (fuera del radio, sin ubicación, GPS impreciso, sitio sin ubicación o última ubicación conocida) y, si no está verificada, **por revisar**.
- Añadido (A-160): **revisión del jefe.** En Rutas sale **«Llegadas por revisar»** (de cualquier día) y en la ruta de cada persona, «Lo que lleva hoy» marca cada una con su estado y un botón **Revisar**: se ve **dónde marcó** (punto en el mapa con el círculo de la precisión del GPS, línea al sitio, distancia, hora), **desde cuándo estaba sin conexión** y la foto, y se **acepta** o se **rechaza** (motivo: lista más «otro»). Una llegada sin verificar **solo cuenta si el jefe la acepta**; al supervisor le llega un aviso con la decisión y, si le rechazan una de hoy, **puede volver a marcarla**. Los administradores reciben un aviso por cada llegada o visita extra sin verificar. Las tarjetas del panel muestran «N por revisar».
- Añadido (A-160): API `GET /api/rutas/sitios-visita`, `GET /api/rutas/por-revisar` y `POST /api/rutas/llegadas/:id/revision`. Migración `20261205000000_rutas_verificacion` (la ubicación de la llegada pasa a ser opcional y se agregan verificación, motivo, origen de la ubicación, desde cuándo sin conexión y la revisión). La parte de A-161 (advertencias automáticas y cámara dentro de la app) queda para la entrega 2.
- Pruebas (A-160): 14 nuevas en `rutas.test.ts` (sin conexión: sin ubicación, lejos, impreciso, última conocida, dentro del radio; revisión: aceptar, rechazar, volver a marcar, motivo «otro»; por revisar; visita extra sin conexión); pantallas revisadas en navegador simulado (celular sin internet y vista del jefe).
- Añadido (A-161): **advertencias automáticas en las llegadas** (solo avisan al jefe, no frenan a nadie): **imposible llegar a tiempo** (más de 3 km y más de 130 km/h respecto a otra llegada del mismo día), **coordenadas repetidas** al metro en otra llegada de la misma persona, **misma foto** usada en otra llegada (huella de la foto) y **muchas sin verificar** (5 o más en 30 días). Se ven en «Llegadas por revisar», en el modal Revisar y en «Lo que lleva hoy»; la tarjeta del panel dice «N sin verificar en 30 días» (desde 3). Si una llegada nueva trae advertencias, los administradores reciben aviso (en el mismo aviso de sin verificar, o «Llegada con advertencia»). El supervisor no las ve. Migración `20261206000000_rutas_advertencias` (columna `foto_hash`). Pruebas: 6 nuevas. La cámara dentro de la app queda por decidir.
- Añadido (A-162): **cámara dentro de la app para las fotos de rutas.** La foto de la llegada y de la visita extra se toma **solo en vivo** (ya no se puede elegir de la galería) y se le **imprime en la imagen el sitio, la fecha y hora y las coordenadas**; la vista previa muestra lo mismo que se imprimirá. Funciona sin internet (usa la hora estimada del celular). Si el navegador no deja abrir la cámara (sin permiso o no compatible), se ofrece la cámara del celular como **respaldo** y la llegada queda con la advertencia **«Foto sin cámara de la app»**. En visita extra hay que elegir primero el sitio. Migración `20261207000000_rutas_foto_origen` (columna `foto_origen`). Pruebas: 1 nueva; cámara revisada en navegador con cámara simulada.
- Añadido (A-133): **cumplimiento de las rutas** (pestaña «Cumplimiento» en Rutas, para quien tiene `rutas.gestionar`). Por periodo (esta semana, semana pasada, últimos 30 días u otro, hasta 62 días) y por supervisor: «14 de 16 · 88 %», con un recuadro por día (verde cumplió todo, ámbar faltó algo, rojo nada, morado solo visitas extra). Al tocar un día: mapa (verde visitado, ámbar por revisar, **rojo no se visitó**, morado visita extra) y la lista con hora, estado, advertencias y foto de cada visita, con el botón Revisar para las pendientes. **Solo cuenta lo verificado o aceptado por el jefe**; lo pendiente y lo rechazado se muestran aparte y los días futuros no se cuentan. API `GET /api/rutas/cumplimiento`. Sin migración. Pruebas: 4 nuevas; pantallas revisadas a 1440 y 360 px.
- Cambiado (A-163, primera parte): **se quita lo visible de la cartera.** Usuarios y Clientes ya no muestran la columna ni el filtro «Administrador», la ficha de un usuario ya no dice quién es su administrador y dar de baja a un administrador ya no pide transferir su cartera. El dueño se sigue guardando por dentro (nada se borra) para los avisos hasta A-168. Solo web, sin migración ni seed. Se agregan al PLAN A-163 a A-168 (cartera, incidencias de rostro, perfil con pestañas, bitácora, pantalla de Rostros, avisos por permiso).
- Cambiado (A-163, segunda parte): **los supervisores ven por sus sitios, no por «dueño».** Clientes: los de sus sitios y los nuevos que aún no tienen sitios (un supervisor que da de alta un sitio queda como su supervisor, así sigue viendo al cliente). Reportes: los de sus sitios y los que él levantó o en los que dio seguimiento, aunque ya no tenga el sitio; solo puede reportar en sus sitios. Sitios: solo maneja los que supervisa y al dar de alta un guardia elige entre ellos. Privacidad: los guardias de sus sitios y sus comodines. Grupos de guardias: los mismos para administradores y supervisores. Antes, un supervisor sin «dueño» no veía nada. Usuarios, zonas, tablero, horas extra y solicitudes siguen como estaban hasta A-165 y A-168. Sin migración ni seed. Pruebas ajustadas (1078 pasan).
- Cambiado (A-164): **incidencias de «rostro ya registrado» y «rostro de otro».** La alerta ahora muestra a la derecha el **rostro de la persona con quien coincidió** (antes salía gris porque leía el de la cuenta que intentó), con el pie «Rostro registrado de X», una frase sin acusar de lo que pasó («la cámara vio una cara que ya está registrada en la cuenta de X… pudo ser X frente a la cámara, o un parecido»), el **parecido** en palabras con su distancia, los **intentos seguidos** y, si la persona dijo «no soy esa persona», una nota para revisarlo en persona. Se guarda la distancia de cada incidencia.
- Añadido (A-164): **aviso a la persona cuya cara apareció en otra cuenta** («Tu rostro apareció en otra cuenta… si fuiste tú ayudando, esa persona debe registrarse con su propia cara; si no, avisa a tu administrador»). **Ventana para quien intenta** (al registrar su rostro o al checar con la cuenta de otro): dice a quién reconoció la cámara (con su nombre), qué hacer, y trae **«Cerrar sesión e iniciar con mi cuenta»** y **«No soy X, avisar a RH»** (anota la incidencia y avisa a quien revisa). **Registrar en persona:** si la cara coincide con otra cuenta, el administrador ve la foto de esa persona y puede **registrar de todos modos** («son personas distintas»); queda aprobado y en la bitácora y la auditoría con quién se parecía. Los textos de bitácora y avisos quedan claros y en tercera persona. Migración `20261208000000_incidencias_rostro_parecido` (distancia y «no soy esa persona»); sin seed. Pruebas: 4 nuevas (1082 pasan); incidencia revisada en el navegador simulado.
- Cambiado (A-165): **perfil de la persona en Usuarios, con encabezado y pestañas.** Al tocar a alguien en Usuarios, el modal abre con un **encabezado fijo** (la foto de su rostro registrado o un círculo gris, su rol, su sitio, el estado de la cuenta y el del rostro: aprobado, pendiente, rechazado o sin rostro) y pestañas **Datos / Rostro / Celulares** (la Bitácora llega con A-166). Los botones **Rostro** y **Celulares** de la fila desaparecen: viven en sus pestañas. La pestaña Rostro trae el rostro y su revisión, registrar en persona (solo guardias), eliminar y los **intentos recientes** en su cuenta o con su cara, en tercera persona («La cámara reconoció su cara al registrar la cuenta de X. No se guardó nada»). El encabezado sale para guardias, supervisores, administradores y RH (C2 y clientes no checan). Lo no guardado en Datos se conserva al cambiar de pestaña.
- Cambiado (A-165): **quién entra.** Nuevo permiso `usuarios.perfil` (abrir el perfil y la pantalla de Usuarios): lo traen administradores y **RH**; los **supervisores salen** de la pantalla de Usuarios (el menú y el servidor lo exigen; crear, editar, baja, reiniciar contraseña y super administrador piden también ese permiso). Un supervisor sigue recibiendo la lista de **guardias** para elegirlos en un grupo o un filtro, pero no abre perfiles ni ve administradores, RH ni otros supervisores. RH recibe, de partida, Ver usuarios, Editar usuarios, Revisar rostros y el nuevo permiso, y revisa y aprueba rostros igual que un administrador. Se quitan del servicio de usuarios los límites por «dueño». Endpoint nuevo `GET /api/asistencia/rostros/:id/intentos`. Sin migración; **con seed** (da `usuarios.perfil` a administradores y RH). En producción, a RH hay que prenderle a mano en Roles y permisos: Ver usuarios, Editar usuarios y Revisar rostros (el seed solo reparte permisos nuevos). Pruebas: 2 nuevas y 3 ajustadas (1083 pasan).
- Cambiado (A-169): **registro de rostro, menos falsos bloqueos.** Una prueba mostró que dos personas distintas podían quedar como la misma (distancia 0.49, con límite 0.5), porque bastaba que una de las 25 combinaciones de fotos quedara cerca. Ahora se compara **foto por foto** y se **bloquea solo si la mayoría de las fotos coincide** con una persona ya registrada (4 de 5; con 3 o 4 fotos, todas): ventana, avisos e incidencia como en A-164. Si **solo coinciden algunas**, el registro **sigue como pendiente** y RH recibe «se parece algo a X (N de 5 fotos): compara las fotos antes de aprobar»; en **Rostros por revisar** y en la pestaña Rostro del perfil sale un recuadro con la foto de esa persona junto a las del registro, con la nota de qué hacer. La distancia que se muestra es el promedio de la mejor coincidencia de cada foto. En persona, un parecido parcial queda aprobado con la nota en bitácora y auditoría. Migración `20261209000000_rostro_parecido` (columna `parecido`); sin seed. Pruebas: 3 nuevas (1086 pasan); recuadro revisado en el navegador simulado. Pendiente aparte (A-170): lo mismo al checar para quien no tiene rostro propio.
- Añadido (A-166): **pestaña Bitácora en el perfil de Usuarios** (solo administradores y RH). Junta en una sola línea de tiempo, del más nuevo al más viejo y sin límite de tiempo, lo que ya se guardaba en tres lugares: la bitácora del guardia (asistencia, rostro, sitio y grupos), la auditoría (alta y cambios de datos, cambio de sitio, baja y reactivación, contraseña temporal, aviso de privacidad, entradas y salidas, PIN y celulares, intentos fuera de rango) y **los intentos en los que la cámara reconoció su cara en la cuenta de otra persona** (antes solo los veía quien intentó). Textos en tercera persona, con quién lo hizo y la foto cuando es un intento de rostro; filtros Todo / Cuenta / Rostro / Accesos / Asistencia / Sitio y «Ver más». Lo que ya es un evento no sale repetido. Nada se borra ni se guarda de nuevo: es solo lectura. API `GET /api/usuarios/:id/bitacora` (permisos `usuarios.perfil` y `usuarios.ver`). Sin migración ni seed. Pruebas: 4 nuevas (`usuariosBitacora.test.ts`); pantalla revisada a 390 px.
- Añadido (A-167): **pantalla Rostros** (antes «Rostros por revisar», en Asistencia; solo administradores y RH). Pestañas **Por revisar / Aprobado / Rechazado / Sin rostro**, cada una con su conteo, y una cuadrícula de fotos (2 columnas en celular) con nombre, rol, sitio y un dato según la pestaña (fecha de registro y, si la cámara lo vio parecido a otra persona, «Se parece a X (1/5)»; quién aprobó; motivo del rechazo; «Aún no se registra»). Buscador por nombre o correo y filtros de rol y sitio; los conteos siguen esos filtros. **Al tocar a una persona se abre su perfil encima, en la pestaña Rostro** (donde se aprueba, rechaza, registra o elimina); al cerrarlo sigues en la cuadrícula. Cubre a quienes checan: guardia, supervisor, administrador y RH. API `GET /api/asistencia/rostros` (permisos `asistencia.rostros` y `usuarios.perfil`). Lista de **Usuarios**: columna y filtro **Rostro** (por revisar, aprobado, rechazado, sin rostro). La ruta y el aviso «Rostro por revisar» siguen llevando a la misma pantalla. Sin migración ni seed. Pruebas: 3 nuevas en `asistencia.test.ts`; pantallas revisadas a 1440 y 390 px (el filtro de Usuarios se probó solo por compilación, no con base de datos).
- Añadido (A-167, ajuste): **vista de lista en Rostros** (foto redonda a la izquierda, nombre completo, rol y sitio, y a la derecha el dato de la pestaña) además de la cuadrícula; un interruptor junto a los filtros y el sistema recuerda la última vista (sin elegir: lista en celular, cuadrícula en escritorio). Corregido: las **flechas ▲▼ junto a las pestañas** (una barra de scroll vertical que el navegador de escritorio dibujaba por la fila con scroll horizontal) en Rostros, el perfil de Usuarios, los filtros de la Bitácora, Roles y permisos y los días de Planear rutas.
- Cambiado (A-168): **los avisos de oficina llegan por permiso, no por «dueño».** Antes, lo que tocaba a «los administradores» le llegaba a todos los administradores. Ahora le llega a **quien tenga el permiso de esa función**, sea del rol que sea (administradores, RH o un rol nuevo): cuenta lo del rol más lo concedido a la persona, menos lo quitado; el super administrador lo tiene siempre. Rostro por revisar: revisar rostros y abrir perfiles (**ahora también llega a RH**); asistencia, cambios de turno y horas extra: gestionar asistencia; ausencias: resolver ausencias; solicitudes de cobertura: gestionar coberturas; emergencias: recibir emergencias; aviso de privacidad pendiente: ver privacidad (**también RH**); quejas de clientes: atender quejas; seguimiento de reportes: ver todos los reportes; notas del C2: gestionar asistencia; llegadas sin verificar y con advertencia de rutas: gestionar rutas; cliente o acceso nuevo: accesos de clientes; guardia o supervisor bloqueado al entrar: editar usuarios. **Los supervisores y los guardias no entran en este aviso** (les llega por su sitio, como antes). Se quita el permiso en Roles y permisos para dejar de recibirlo. Los respaldos por «super administrador» cuando nadie lo recibe se conservan. Queda igual por jerarquía y no por permiso: las horas extra del propio personal (de un supervisor las decide un administrador; de un administrador o de RH, RH). El campo «dueño» sigue guardado sin usarse. Sin migración ni seed. Pruebas: 14 nuevas (`avisosPorPermiso.test.ts`) que revisan, aviso por aviso, qué permiso se pide; falta verlo con una base real.
- Corregido (A-165/A-168): **a RH le faltaban en la base de datos los permisos que la pantalla Roles y permisos mostraba como «Base» (candado)**: Ver usuarios, Editar usuarios y Revisar rostros. El seed solo repartía los permisos NUEVOS del catálogo, así que RH recibió únicamente `usuarios.perfil`; quien tenía esos permisos los traía agregados por persona (se vio en «Por persona»). El seed ahora **también agrega a cada rol los permisos de su base que le falten** (la base no se puede quitar en la pantalla, así que nunca puede faltar); no toca los opcionales. **Requiere correr el seed** al subir. Sustituye la indicación anterior de «prenderlos en Roles y permisos», que no era posible porque salen bloqueados.
- Cambiado (A-170): **al checar, quien aún no tiene rostro propio ya no se bloquea por un simple parecido.** Si su cara queda a menos de 0.35 de la de otra persona (casi igual) se bloquea como siempre; entre 0.35 y 0.5 (parecido «alto» o «en el límite») se le deja marcar y la marca sale con la alerta «Sin rostro registrado». **Con rostro propio no cambia nada** (mismo criterio de antes), tampoco el registro del rostro (A-169). Es una sola función (`identificar`), así que vale igual para guardias y para las checadas en zonas. Sin migración ni seed. Pruebas: 2 nuevas; 1109 pasan.
- Añadido (A-171): **entrar al Escáner PDR con la sesión de Platinum, sin otra contraseña** (parte Platinum; la de Escáner es A-172). Dos permisos nuevos, **apagados para todos** y que se asignan en Roles y permisos, por rol o por persona (módulo «Escáner PDR»; ofrecidos a administrador, supervisor, guardia, C2 y RH): «Escáner: inspeccionar» (entra como inspector, solo la app) y «Escáner: administrar» (entra como administrador del cliente Platinum, panel y app; con los dos, administrador). Botón suelto **«Escáner PDR»** en la barra (después de las opciones de siempre; en celular, en «Más») solo para quien tenga alguno. Al tocarlo, la API (`GET /api/escaner/pase`) firma con la **llave privada** (Ed25519, solo en el servidor A) un **pase de 60 segundos y de un solo uso** con su nombre completo, correo y nivel, y el navegador abre Escáner con él. La misma pantalla (`/escaner?destino=app|panel`) atiende el botón «Entrar con Platinum» del login de Escáner (sin sesión, pide entrar y regresa). Quien no tenga el permiso ve «No tienes acceso»; si falta la llave, «aún no está configurado». El super administrador de Platinum entra como administrador del cliente, nunca como superadmin de Escáner. Queda en auditoría (`escaner.entrar`). Variables nuevas: `ESCANER_SSO_PRIVATE_KEY`, `ESCANER_ISSUER` (platinum) y `ESCANER_URL`; `deploy/generar-llave-escaner.mjs` genera el par de llaves. **Con seed** (para que existan los permisos). Pruebas: 11 nuevas (`escaner.test.ts`, menú, permisos); además se comprobó que el pase firmado aquí lo verifica el verificador real de Escáner (Python).
- Puesto en producción y probado (A-171, A-172, A-173; 2026-12-04): **entrar al Escáner PDR con la sesión de Platinum funciona** de punta a punta como administrador y como inspector, con el botón de la barra de Platinum y con «Entrar con Platinum» del login de Escáner; el cierre de sesión en Escáner regresa solo a Platinum. Escáner quedó con el cliente Platinum configurado (identificador `platinum`, dominio `platinumagency.com.mx`, sucursal Principal). Pendientes menores de Escáner (proyecto aparte): el texto de ejemplo de «Dirección que abre» dice `/escaner/entrar` y debe decir `/escaner`, y el correo se corta en la barra lateral. Aprendido al subir: pegar dos veces el comando de descomprimir borra `apps`, `packages` y `docs` sin dejar de dónde extraer (se corre una sola vez); y `git push` abre un selector de cuenta de GitHub (la correcta es `almartinez12`).
- Cambiado (A-174): **alerta de parecido con menos ruido y con las fotos marcadas.** Caso de Samir: 1 de 5 fotos «en el límite» con Gabriel avisaba a RH sin razón. Ahora la alerta ámbar solo sale si **coinciden 3 o más de las 5 fotos** (con 4 fotos, 3; con 3 fotos, 2); con 1 o 2 el registro queda pendiente como cualquier otro, sin alerta ni mención en el aviso ni en la bitácora. El **bloqueo** sigue en 4 de 5. En el perfil (pestaña Rostro) las fotos que coincidieron salen con **borde ámbar y la etiqueta «Foto 3, lado»** y el recuadro dice «las fotos marcadas en ámbar son las que coincidieron»; el dato se guarda dentro del mismo campo de parecido (no hay migración). Los registros anteriores conservan su alerta sin fotos marcadas. En persona, un solo parecido ya no deja nota. Pruebas: reescritas las de A-169 y 4 nuevas (1 o 2 de 5 sin alerta; 3 de 5 con fotos [1,3,4]; el mínimo con 3 fotos; en persona).
- Cambiado (A-175): **guía de la cámara en el registro de rostro** (solo web). Lo que se veía en las capturas: el mensaje de abajo decía «mira al frente» incluso al pedir girar o inclinar; el aviso grande de «no te muevas» solo salía en la foto 1; las correcciones tardaban 3 s y mientras tanto decían solo «Centra tu cara»; al inclinar la cabeza salía un «Acércate un poco más» falso (la cara se ve más baja al inclinarla) que además tapaba el «inclina menos». Ahora: (1) **todos los pasos** muestran, al quedar bien puesta la pose, el aviso verde «¡Así! No te muevas» (en la foto de frente, «No te muevas, mira al frente») con una **cuenta regresiva 2, 1** antes de la foto; (2) la **corrección concreta** sale a los 0.6 s en un aviso ámbar grande junto al óvalo («Gira un poco más hacia la flecha», «No tanto: inclina menos», «Aléjate un poco», «Endereza la cabeza»…), y en los pasos de giro o inclinación manda la postura sobre el encuadre; (3) «Pon tu cara aquí» pasa a «No veo tu cara: ponla en el óvalo» y solo sale si no se ve la cara; (4) al inclinar se tolera una cara más baja en el óvalo (mínimo 0.38 en lugar de 0.55), así que ya no dice «Acércate» sin razón; (5) el indicador «Mirada» se llama «Mira al frente» o «Postura» según el paso; (6) una **vibración corta** avisa que la foto ya se tomó. Pruebas: 7 nuevas (`camaraRegistro.test.ts`: encuadre al inclinar, qué corrección manda, textos y cuenta regresiva). **No se vio con una cara real** (el navegador de pruebas no carga una cara): falta probarlo en el celular.
- Cambiado (A-177): **los lentes son recomendados, no obligatorios** en los consejos antes de la cámara y en la pantalla de bienvenida del registro (antes decían «Quítate los lentes (obligatorio)», en contra de D-025 y A-50). Ahora: «Lentes: es mejor sin ellos, pero no es obligatorio. Si los dejas, tómate las 5 fotos igual», y la gorra y el cubrebocas pasan a su propio renglón. Manual del guardia actualizado (registro, consejos y la nota «Sobre los lentes»).
- Añadido (A-176): **las 5 fotos del registro deben salir parecidas entre sí** (solo web). Al ir tomándolas (y también cuando las toma un supervisor en persona), la pantalla revisa que sean consistentes: si se mezclan **con y sin lentes**, avisa de la minoría («La foto 1 salió con lentes y las demás sin ellos. Todas deben salir igual») y, si una foto **no se parece a ninguna de las otras** (otra luz o postura), avisa «La foto N salió distinta a las demás»; en los dos casos aparece el botón **«Repetir foto N»**, que retoma **solo esa foto** (con su postura) y deja las demás. Se revisa de una en una y vuelve a revisar al repetir. **No bloquea**: se puede guardar igual, para que nadie se quede atascado por un falso aviso. La foto señalada sale con borde ámbar. Pruebas: 8 nuevas (`camaraRegistro.test.ts`: lentes mezclados, empate, foto lejana, cadena de ángulos, menos de 3 fotos, vectores faltantes). **No se probó con caras reales**: el umbral de «foto distinta» (distancia 0.62 a todas las demás) hay que ajustarlo con pruebas en celular.
- Cambiado (A-179): **mensajes de la cámara del registro en una zona fija arriba** (solo web). En las pruebas el aviso verde «¡Así! No te muevas» quedaba tapado por la flecha y el aviso ámbar cortado por el panel de abajo. Ahora todos los mensajes del registro salen **uno a la vez** en una zona justo debajo de «Foto N de 5» (sin cara: «No veo tu cara: ponla en el óvalo»; teléfono bajo o alto; corrección concreta en ámbar; «¡Así! No te muevas» con la cuenta 2, 1 en verde; «¡Listo! Tomando foto…»), sin tapar la cara ni chocar con la flecha ni con el panel; la **flecha se esconde** cuando la postura ya está bien; el renglón repetido del panel se quita en el registro (al checar sigue igual). El aviso de obstrucción pasa a algo **general**: «Algo tapa tu cara: despéjala» (ya no habla de gorra o mano). Falta (A-180 a A-182): revisar en orden empezando por el óvalo, quitar «Tomar foto» y la pantalla de revisión. **No se vio con una cara real** (el navegador de pruebas no tiene una cara que detectar): falta probarlo en el celular.
- Añadido (A-182): **pantalla de revisión de las fotos antes de enviar el rostro** (solo web). En las pruebas, al terminar la foto 5 la cámara se quedaba viva y borrosa con la malla y el borde de la última lectura pegados encima, y las miniaturas de 44 px no se podían revisar. Ahora, con las 5 fotos (o al tocar «Revisar y enviar» con 3 o 4), **la cámara se apaga** y se abre «Revisa tus fotos»: las fotos **grandes** (2 columnas), cada una con su nombre (frente, arriba, lado, otro lado, abajo), **ampliables con un toque** (con zoom), cada una con **«Repetir esta foto»** (retoma solo esa y regresa a la revisión), las que salieron distintas a las demás marcadas en ámbar con el motivo (con o sin lentes, luz o postura), y abajo **«Enviar»**, «Seguir tomando» (si faltan fotos) y «Tomarlas todas de nuevo». Vale también para el supervisor que registra a su guardia en persona (RH valida después). Se vio con fotos de ejemplo; no con la cámara real. Pruebas: 1 nueva (el texto de por qué salió distinta).
- Cambiado (A-183): **lentes foto por foto y confirmados por la persona** (solo web). La prueba con 2 fotos con lentes y 3 sin ellos no avisó: la marca «con lentes» llegaba atrasada 3 a 4 s (la histéresis que evita que el aviso parpadee) y la detección falla con armazones delgados o transparentes. Ahora cada foto lleva su propia lectura (**mayoría de las últimas 3 lecturas**, ≈ 1.5 s, sin el retraso) y en la pantalla de revisión cada foto muestra **«Con lentes / Sin lentes»** ya marcado y la persona lo corrige con un toque; el aviso de fotos distintas y lo que se manda al servidor usan lo confirmado. Lo del aviso de la cámara al checar y el margen del servidor con lentes **no cambian**. Pruebas: 2 nuevas (la regla de votos). La pantalla se vio con fotos de ejemplo; **falta probar la detección con la cámara real y con tus lentes**. Idea para después, solo si hace falta: guardar dos juegos de fotos (con y sin lentes) para quien alterna.
- Corregido (A-184): **una sola regla de «misma persona» en la pantalla y en el servidor.** Caso: la pantalla tomó las 5 fotos (todas de la misma persona, con lentes) y al enviar el servidor las rechazó con «Las fotos no parecen de la misma persona», sin decir cuál. La causa: el servidor exigía que **cada par** de fotos quedara a menos de 0.6, y la foto girada a un lado contra la girada al otro, o arriba contra abajo, podía pasar del límite aunque fueran de la misma persona; la pantalla (A-176) medía otra cosa y no avisó. Ahora los dos usan **la misma función y el mismo límite**, que viven en `@platinum/shared` (`fotosFueraDelGrupo`, `DISTANCIA_MISMA_PERSONA` = 0.6): las fotos deben quedar **enlazadas en cadena por fotos cercanas** (la de frente une a las de los lados), así los ángulos extremos pasan y una foto de otra persona o un segundo grupo de fotos se rechaza. La pantalla de revisión lo marca antes de enviar («Repetir esta foto») y **bloquea «Enviar» mientras haya una foto que el servidor rechazaría**; si aun así el servidor rechaza, el mensaje dice **cuáles fotos repetir** («Repite la foto 4»). **Cada intento fallido queda en la bitácora del perfil** («Intentó registrar su rostro, pero las fotos no parecían de la misma persona (la foto 3). No se guardó») y en la auditoría (`asistencia.registro_fallido`) con la distancia a la foto más cercana de cada foto señalada, para ver quién falla y afinar el límite. Antes estos rechazos no dejaban rastro: puede que parte de las personas «Sin rostro» lo hayan intentado y se rindieran. Pruebas: 8 nuevas (servidor: cadena aceptada, otra persona y dos grupos rechazados con cuáles repetir y queda en bitácora; regla compartida y que pantalla y servidor coinciden; texto del perfil).
- Cambiado (A-180): **el óvalo manda en el registro de rostro** (solo web). Antes la revisión de la cámara juntaba todo y, con la cara muy cerca, salía «Quítate la gorra o retira la mano» (la cara pegada se confundía con una cara tapada) y nunca llegaba el «Aléjate». Ahora se corrige **una cosa a la vez y en este orden**: 1) la cara dentro del óvalo y a buen tamaño («Aléjate un poco», «Acércate un poco más» y **hacia dónde moverse**: «Muévete un poco a la izquierda» o «a la derecha», «Mueve tu cara un poco hacia arriba» o «hacia abajo»), 2) luz, 3) que nada tape la cara (mensaje general: «Algo tapa tu cara: despéjala»), 4) que se vean los ojos, 5) altura del teléfono, 6) la postura del paso, 7) «¡Así! No te muevas» con la cuenta regresiva. Cada una solo se dice si las anteriores ya están bien, y solo se revisa si algo tapa la cara cuando la cara ya está bien en el óvalo. El **borde del óvalo** cambia: blanco sin cara, **ámbar** si la cara está pero algo falta, verde si todo está bien (rojo al checar si no es el titular o es una pantalla). Al checar el orden de los mensajes no cambia. Pruebas: 6 nuevas (direcciones, el orden de las correcciones y el caso de «muy cerca»). **No se vio con una cara real**: falta probarlo en celular.
- Cambiado (A-185): **un rostro rechazado se ve rechazado en el perfil.** Con el rostro rechazado, el perfil del administrador mostraba la foto redonda normal y «Eliminar rostro», como si estuviera aprobado. Ahora la foto sale en grises con **borde rojo y la etiqueta «Rechazado»**, aparece el aviso «Mientras esté rechazado, no vale para checar: se le pedirá registrar su rostro de nuevo», **«Registrar en persona»** pasa a botón principal y «Eliminar rostro» se llama **«Borrar este registro»**. Solo web; visto con datos de ejemplo.
- Cambiado (A-181): **se quitó el botón «Tomar foto» del registro de rostro** (solo web; también al registrar a otra persona en persona). Aparecía a los 10 s sin lograr una foto, y aun así la cámara exigía la cara bien puesta (rechazaba con «Mantén la cara de frente y dentro del óvalo»): solo servía para no esperar los 2 s, que ya cubre la cuenta regresiva. Ahora la foto siempre la toma la cámara con la cara bien en el óvalo. A los **30 s sin lograr una foto** sale una ayuda: a quien se registra a sí mismo, «¿Problemas con la cámara? Pide a tu supervisor o a RH que te registren en persona.»; a quien registra a otra persona, «¿Problemas con esta cámara? Prueba con más luz o registra desde otro celular.». Al checar no cambia nada (ahí nunca hubo botón manual).
- Cambiado (A-186): **se quitó «Con lentes / Sin lentes» de la revisión del registro de rostro** (solo web). Se vio muy complicado: la persona solo debe revisar sus fotos y repetir la que quiera, sin preguntas de lentes ni de gorra. Se quitan los botones por foto, la frase «Marca si cada foto salió con o sin lentes», el aviso de lentes mezclados (la cámara los adivina mal) y lo que lo sostenía de A-183 (lecturas por foto y `conLentesFoto`; A-183 queda sustituida). **Queda:** las fotos grandes con su nombre, el toque para ampliar, **«Repetir esta foto»** en cada una, el aviso ámbar de «foto distinta» (la misma regla que el servidor, A-184: otra luz, postura o persona) y el bloqueo de «Enviar» mientras haya una foto así («Repite las fotos marcadas para enviar»). Lo que se manda al servidor sobre lentes vuelve a ser como antes. Pruebas: ajustadas las de A-176 y A-183 (una de ellas ahora comprueba que mezclar lentes ya no da aviso). Se vio con fotos de ejemplo.
- Descartado (A-134, a petición del usuario, D-031): no se cargarán las 5 rutas del documento «Rutas supervisión»; las rutas se arman desde la pantalla Rutas.
- Añadido (A-159): **avisos en la campanita de los cambios de ruta.** A quien recorre sitios le avisan: «Te asignaron una ruta» (su primer sitio, o una ruta copiada), «Te agregaron un sitio», «Te quitaron un sitio» y «Te quitaron tu ruta»; y con «Pasar un día», «Cubres un día» a quien lo cubre y «Tu ruta la cubre otro» a quien lo deja. Los cambios seguidos se **juntan en un solo aviso** (ventana de 60 s, para no llenar la campanita al armar una ruta sitio por sitio) y quien planea su propia ruta no se avisa a sí mismo. Llevan a «Mi ruta» y mandan push como los demás avisos.
- Cambiado (A-159): **«Lo que lleva hoy»** pasó debajo del mapa en la ruta de cada persona (es solo informativo).
- Añadido (A-159): botón **«Cómo llegar»** junto a «Llegué» en Mi ruta: abre Google Maps con la ruta al sitio (solo si el sitio tiene ubicación). 7 pruebas nuevas en `rutas.test.ts`.
- Añadido (A-132): **Mi ruta y marcar llegada.** Pantalla nueva **Mi ruta** (menú «Mi jornada», permiso `rutas.hacer`): los sitios de hoy (con los que cubre de otro, «Cubres a …»), cada uno con su botón **Llegué** en gris que se habilita solo **dentro del radio del sitio** (ubicación leída cada 15 s; con GPS impreciso o sin GPS dice qué hacer y deja reintentar). Al marcar se toma la **foto del sitio** (cámara trasera, sin rostros), se confirma («Enviar» o «Repetir») y el sitio queda en verde. **Una llegada por sitio al día**; reenviar la misma no la duplica. **Funciona sin internet:** la llegada queda en el celular («por enviar») y se envía sola (cola `platinum-offline-ruta`); Mi ruta de hoy se guarda para abrirla sin señal. **Visita extra** (necesita internet): sitio cercano, motivo de la lista más «otro» con texto, nota y foto; no cuenta para el avance. Tabla `ruta_llegadas` y tipo de aviso `ruta` (migración `20261204000000_rutas_llegadas`, sin seed).
- Añadido (A-132): el **panel** y la **ruta de cada persona** muestran el avance real («4 de 6»), lo visitado en verde con foto y hora, y las visitas extra; el mapa pinta en verde lo visitado. Avisos en la campanita: «Ruta completa» al supervisor y «Visita extra» a los administradores. API: `GET /api/rutas/mi-ruta`, `GET /api/rutas/cercanos`, `POST /api/rutas/llegadas` y `POST /api/rutas/visitas-extra` (permiso `rutas.hacer`). Fuera del radio el servidor rechaza (422 `FUERA_DE_RADIO`); la hora de una marca sin conexión se acota (no futura, no más de 72 h).
- Pruebas (A-132): 18 nuevas en `rutas.test.ts` (radio, GPS impreciso, foto, duplicados, sin conexión, cubrir a otro, visita extra, avisos, panel); `menu.test.ts` ajustado; pantalla revisada en navegador simulado (celular).
- Corregido (A-131): los **super administradores** no aparecían en Planear rutas aunque su pantalla de permisos mostrara «Recorrer una ruta de sitios» encendido; ahora salen solos mientras no se les apague ese permiso (`recorreSitios`, 4 pruebas nuevas). A un administrador común se le da por persona.
- Cambiado (A-131, 2026-12-02, tras probarla el usuario): **la ruta de una persona es una sola pantalla** que muestra y edita su semana completa (lunes a domingo) con el mapa debajo (el día elegido o toda la semana), selector de persona y avance de hoy; en celular, los días son pestañas. El panel gana la pestaña **«Semana»** (tabla de personas por día con total y aviso de quien no tiene sitios), las tarjetas llevan **«Ver y editar ruta»** y «sin ruta» se pliega. Se unen las pantallas «Planear rutas» y «ruta del día» (rutas `/rutas/persona/:id`). API: `GET /api/rutas/semana`; el plan trae coordenadas.
- Cambiado (A-131): se quitan las reglas por frecuencia (semanal, cada 15 días, mensual), el calendario y los ajustes de un día sueltos de la primera versión (subida el 2026-12-02), por decisión del usuario. Pruebas: `rutas.test.ts` reescrito (semana tipo, orden, copiar, panel, pasar día); tipos y lint limpios; pantallas revisadas en navegador simulado (escritorio y celular).
- Añadido (A-156): **permisos por persona.** En **Roles y permisos** hay una pestaña nueva **«Por persona»** (solo el super administrador): lista de usuarios con buscador, filtro por rol y marca de «N personalizados»; al elegir a alguien se ven sus permisos con 3 estados (del rol, agregado, quitado) y «Volver a los del rol». Se le puede **agregar** cualquier permiso que su rol no traiga (menos los de los puestos de guardia y cliente) y **apagar cualquiera** de los que su rol trae (sin candados: decidido al probarlo en producción). Lo personal manda sobre el rol aunque el rol cambie después. Todo cambio se audita (`roles.permisos_persona`) y aplica al renovar la sesión (máx. 15 min). **Al cambiarle el rol a alguien se borran sus ajustes**, con aviso antes de guardar y entrada en la auditoría. Migración `20261201000000_permisos_por_persona` (tabla `usuario_permiso`, escrita a mano como otras sin base local).
- Cambiado (A-156): los permisos de quien entra se calculan en un solo lugar (`auth.repository`): los del rol más los agregados menos los quitados (`permisosEfectivos` en `@platinum/shared`). API nueva `GET /api/roles/personas`, `GET` y `PUT /api/roles/personas/:id`. Usuarios expone `permisosPersonalizados`.
- Pruebas: 7 nuevas en `roles.test.ts` y 1 en `usuarios.test.ts`; 1003 pasando, tipado y lint limpios. Probado en navegador simulado (escritorio y celular).
- Añadido (A-158): **permisos de los super administradores editables.** En «Por persona» ahora aparecen también los super administradores, con todo encendido; se les puede **apagar** cualquier permiso (nada que agregar) y «Prender todo» los deja como antes. Lo apagado se respeta aunque sean super: viaja en el token (`qui`) y lo leen `tienePermiso` (API) y `hasPermission` (web). Roles y permisos, cargas, carteras y correo siguen dependiendo de «ser super», así que no hay forma de quedarse sin acceso. Sin migración (usa `usuario_permiso`). Pruebas: 1 nueva en `roles.test.ts` y `super-permisos.test.ts` (3); tipos y lint limpios.
- Pendiente de A-155: copia de los respaldos fuera de A (servidor por definir) y borrar el servidor viejo cuando todo siga bien.
- Tareas: A-131, A-132, A-155, A-156, A-157, A-158, A-159.

### Sesión 2026-11-27 #101 — Rol Recursos Humanos (A-143)

- Añadido: rol **Recursos Humanos** (`rh`). Por ahora **solo checa en zonas** (como supervisores y administradores) y consulta el aviso de privacidad; entra directo a "Checar" y su menú tiene solo eso. Su pantalla propia llegará con los roles flexibles (A-135) y la vista de RH (A-139).
- Aparece en Checadas de zonas junto con supervisores y administradores, en la lista de usuarios, en Roles y permisos, en el manual y con sus cuatro tips de notificación.
- **Cargar datos** reconoce "RH" o "Recursos Humanos" en la columna Rol de la hoja de administradores y supervisores.
- Requiere `db:seed` en el servidor (crea el rol y sus permisos); no hay migración.
- Cambiado (A-146): en **Cargar datos** la **razón social del cliente es opcional**; si no la traen se usa el nombre del cliente (la base de datos la necesita). Se quitó el asterisco en la plantilla v2b y se ajustó su hoja de instrucciones. Grupo Vision se carga como un solo cliente: la fila repetida sale como "Cliente repetido" y se salta.
- Cambiado (A-147): el **correo del contacto del cliente** también es opcional (solo hace falta para darle acceso a la intranet, y se da después); si lo escriben, se valida. Plantilla v2b ajustada.
- Añadido (A-144): **turno de checadas** para supervisores, administradores y RH. Se elige en **Usuarios** (editar o crear) del mismo catálogo de Turnos que usan los guardias; sin turno usa el horario base. **Checadas de zonas** evalúa a quien lleva turno con su hora de entrada, su duración y sus días (diario, ciclo o días de la semana): la falta llega al terminar su jornada, aunque acabe al día siguiente; la jornada que cruza la medianoche es del día de su entrada y sigue "En curso" hasta 30 h; y antes de la fecha en que recibió el turno cuenta el horario base. Bajo su nombre sale el turno con su horario. Nosotros no creamos turnos: los arman ellos.
- **Migración** `20261127000000_usuarios_turno` (columnas `turno_id` y `turno_desde` en `usuarios`). Requiere `db:deploy` y luego `db:seed` (por el rol RH).
- Añadido (A-141): un **administrador puede ser el responsable de un sitio** (Zamora, el director, es el de 12). En el selector de supervisor del sitio salen supervisores y administradores; el sitio le manda sus avisos como a un supervisor. **Cargar datos** también acepta a un administrador en la columna "Supervisor del sitio" (de la hoja o ya existente). Los comodines siguen con supervisores.
- Añadido (A-148): **horas extra del personal** con turno (supervisores, administradores y RH), aparte de las de los guardias. Pasados 15 min de la hora de salida de su turno sin checar salida se abre el registro y se avisa; al checar su salida tarde quedan por aprobar con las horas exactas; a las 30 h sin salida, "sin salida". Decide primero: de un supervisor, el administrador de su cartera; de un administrador o RH, RH; si no hay, RH y al final los administradores. El aviso sube a RH y a los administradores a las 12 h sin respuesta. **RH ve y resuelve todas**, un administrador las de su cartera. Aprobar lleva nota opcional; rechazar, motivo obligatorio; nadie resuelve las propias. Pantalla nueva **Horas extra del personal** (Operación; en el menú de RH).
- Permiso nuevo `asistencia.horas_extra_personal` (administrador y RH). **Migración** `20261128000000_horas_extra_personal`: requiere `db:deploy` y `db:seed`.
- Corregido (A-142): el **correo de la empresa que se arma con el nombre** ya no toma las palabras de enlace (de, del, la, las, los, y, e) como nombre o apellido: "Durán González Flor de María" da `duran.flor` y no `duran.de`. Aplica al alta de usuarios y a Cargar datos cuando no traen correo; los usuarios que ya existen no cambian.
- Cambiado (A-126): el **Excel de credenciales** de Cargar datos ahora trae, además de la hoja con todos (con sitio y supervisor de cada guardia), una hoja **"Personal"** (administradores, supervisores y RH) y **una hoja por supervisor con sus guardias** (los comodines con "Comodín"), para repartir los accesos por cadena sin mandar todas las contraseñas a todos. Sigue entregándose una sola vez.
- Cambiado (A-150): **se quita el concepto de cartera para los administradores**. Al cargar los datos todo quedó a nombre del super administrador y los otros administradores veían 0. Ahora **todos los administradores ven y administran lo mismo** (usuarios, clientes, sitios, grupos, reportes, quejas, ausencias, solicitudes, rostros, zonas y el Excel de zonas). La regla está en `carteraDe`: devuelve "sin límite" para el administrador. El **dueño** de cada cosa se sigue guardando y sirve solo para decidir a quién le llega primero un aviso (por ejemplo las horas extra de un supervisor); los **supervisores no cambian** (ven por sus sitios y por el administrador de su cartera). El super administrador conserva lo suyo (roles, cargar datos, correo, pasar carteras, dar de baja administradores). No lleva migración ni seed. Se actualizaron las pruebas que daban por hecho el aislamiento entre administradores, y el manual del administrador.
- Cambiado (A-148, A-150): las **horas extra de un supervisor** avisan primero a **todos los administradores** (Zamora, Erika y el super administrador) y ya no solo al dueño de su cartera; si no hay administradores, a RH. Las de un administrador o de RH siguen yendo a RH (y, si no hay, a los demás administradores). Sin dueños que configurar: el aviso les llega solo.
- Cambiado (A-150): **todo aviso que era del "administrador dueño" ahora les llega a todos los administradores**: reportes y quejas, ausencias, solicitudes de cobertura, cambios de turno, horas extra, privacidad, emergencias, bloqueos de cuenta, avisos del C2, **rostros por revisar** y **cliente o acceso nuevo**. Se cambió en un solo lugar (`adminsDe`), más la revisión de rostros y el aviso de clientes. Cuándo les llega cada tipo (por ejemplo, un reporte solo si el sitio no tiene supervisor) no cambia. Más adelante se afinará qué le llega a cada quién.
- Cambiado (A-150): la pantalla **"Mis administradores"** se **oculta del menú** (ya no hay carteras que repartir). La pantalla y su ruta siguen existiendo; se decidirá después si se quita.
- Corregido (A-151): si un guardia ya checó su entrada y después le **quitan el turno** (o el sitio), el Checador ya no sigue pidiendo la comida sin explicar: dice **"Tu turno ya no está asignado. Checa tu salida para cerrar tu jornada"** y solo habilita **Checar salida** (si está en su comida, primero la termina); la cierra él con su hora real. Al quitarle la asignación, el guardia recibe un aviso que se lo dice y quien la quitó se entera de que **tenía la jornada abierta**. `GET /asistencia/estado` trae `turnoQuitado`.
- Corregido (A-152): en la campanita, las **fotos de los avisos** (sus ligas caducan a los 60 min) ya no se quedan rotas: se pide la lista otra vez al abrirla y, si una foto no carga, sale un ícono suave en lugar del icono roto del navegador (con un reintento).
- Cambiado (A-153): los recordatorios de **"Incidencias sin atender"** ya no se acumulan. Es **un solo aviso por persona que se actualiza** (con el total de ahora, sube arriba la primera vez de cada hora de recordatorio y queda sin leer), **se resuelve solo** cuando ya no hay pendientes y el de "más de 24 h" para administradores va **dentro del mismo aviso**. El celular suena solo a las 8:00. Los avisos de "más de 24 h" que ya existían se resuelven. Sin migración.
- Añadido (A-154): **Guía de inicio en PDF** (13 páginas, formato celular) en `docs/guia-inicio/` con sus capturas y el HTML fuente: instalar, entrar, contraseña, permisos, privacidad, rostro, checadas de guardias y de zonas, qué hacer si falla y contacto de ayuda.
- Tareas: A-126, A-141, A-142, A-143, A-144, A-146, A-147, A-148, A-150, A-151, A-152, A-153, A-154.

### Sesión 2026-11-26 #100 — Mapa en Checadas de zonas (A-130)

- Añadido: en **Checadas de zonas**, pestañas **Tabla | Mapa**. El mapa muestra **un punto por persona en su última checada** (verde en zona, ámbar fuera de zona), con la lista a un lado (hora de la última checada, rol y zona; en gris quien no checó o no trae ubicación) y los guardias que checaron en oficinas en su propia sección. Respeta el día, la zona y el nombre de los filtros y se refresca cada minuto si es hoy.
- Al tocar a alguien (en la lista o en el mapa) se ve su **recorrido del día**: puntos numerados (entrada, comida, salida) unidos con línea punteada, círculo de precisión, zona o motivo de fuera de zona, alertas y foto; «Volver a todos» regresa.
- Capas opcionales de **zonas** y **sitios** (solo para quien tiene el permiso de zonas). En celular el mapa va arriba y la lista abajo. Si el mapa falla solo se cae el mapa.
- Componente `MapaChecadas` reutilizable para las rutas (A-131). Sin migración ni seed.
- Tareas: A-130.

### Sesión 2026-11-25 #99 — Cargar datos desde el Excel (A-126)

- Añadido: pantalla **"Cargar datos"** (menú Administración; solo el super administrador). Sube el Excel de carga (v2b), lo muestra **como tabla por hojas** (Clientes, Administradores y supervisores, Sitios, Guardias) con el estado de cada fila (**se crea**, **ya existe**, **se omite**, **error**), las celdas con problema en rojo con su motivo y sugerencia («Usar …»), y se **corrige ahí mismo**: se edita cualquier celda (se vuelve a revisar sola) o se quita la fila.
- Al cargar crea solo lo válido, en orden: **clientes** (con su contacto principal, **sin acceso a la intranet**), **administradores y supervisores**, **sitios** (cada uno con su puesto "General" **sin horario**) y **guardias** (fijo con su sitio, comodín con su supervisor, sin turno). El administrador dueño se elige al subir; los administradores quedan a cargo de quien carga.
- Reglas de la revisión: coordenadas obligatorias y dentro de México (avisa si invirtieron latitud y longitud y acepta el enlace largo de Google Maps); cliente y supervisor deben estar en su hoja (sugiere el nombre más parecido); teléfonos de 10 dígitos; correo de la empresa (generado con la regla de A-128, con número si ya existe); RFC válido y no repetido; un sitio o guardia con errores bloquea a lo que depende de él; un guardia repetido en otra fila es aviso (su otro sitio se asigna con turno en la app); la zona del Excel solo se compara con la real y avisa; el sitio de pruebas que ya existe se reconoce aunque su cliente esté sin definir.
- **Solo crea**: lo que ya existe se salta, así que subir el archivo dos veces no duplica nada. Al terminar: **credenciales** (contraseñas temporales) en un Excel que se descarga **una sola vez**, **filas con error** en otro Excel, un **aviso por supervisor** con sus guardias nuevos y auditoría (`carga.cargar`).
- Ajustes tras la primera prueba: las **coordenadas** de Google Maps (hasta 15 decimales) se guardan con **7**; un **guardia fijo** con algo en "Supervisor del comodín" sale con aviso (se usa el supervisor de su sitio); en el Excel, la columna "Supervisor del sitio (se llena solo)" de Guardias dice **por qué está vacía** ("Falta el supervisor en la hoja Sitios" o "Ese sitio no está en la hoja Sitios") y la columna del comodín se pone en gris cuando el guardia no es comodín.
- **Tabla rediseñada:** ahora es una tabla de verdad, con **cuadrícula visible**, filas de una sola altura, el **título fijo** al bajar y todo el ancho de la pantalla. A la izquierda quedan fijos el número de fila, un **ícono de estado** y el **bote de basura**; al final, la columna **"Qué corregir"**, que muestra todos los problemas de la fila completos (la fila crece si hace falta). Los mensajes ya no son filas extra: al seleccionar una celda, una **barra de detalle** debajo (como la barra de fórmulas de Excel) muestra los errores, avisos y sugerencias «Usar …» de esa fila. Se edita como en Excel (**Tab**, **Enter** y las flechas mueven de celda) y los botones **"Siguiente error" / "Error anterior"** saltan entre las celdas en rojo, también de una hoja a otra.
- **Supervisor del sitio obligatorio y sitio para todo guardia:** la hoja Sitios pide el supervisor (error si falta) y la hoja Guardias pide un **Sitio** a todos. El **comodín** pone uno de los sitios de su supervisor y **toma a ese supervisor** (no se queda en el sitio; la tabla lo avisa). Se quitó la columna "Supervisor del comodín" del Excel: una sola columna **"Supervisor (se llena solo)"** muestra siempre al supervisor, o dice por qué falta.
- Interno: módulo `carga` (`POST /api/carga/leer|validar|cargar|errores`, solo super admin), revisión como función pura (`revisarCarga`), `uploadExcel`. Sin migración ni seed. 26 pruebas nuevas (incluida la lectura de la plantilla real).

### Sesión 2026-11-25 #98 — Correo de la empresa (A-128)

- Añadido: **correo de la empresa** `@platinumagency.com.mx` para el personal (guardias, supervisores, administradores y operadores C2). Al crear a alguien en Usuarios, el dominio queda fijo y la parte de antes de la arroba **se llena sola** con el nombre (primer nombre y apellido paterno, sin acentos ni ñ); se puede **editar** para nombres compuestos. **Se exige el dominio** al crear y al cambiar el correo (la API rechaza otro). Un correo repetido **propone el siguiente libre** (`juan.perez2`).
- Las cuentas que ya existen **conservan su correo**: solo se les exige el dominio si se lo cambian (la ventana avisa que entrarán con el correo nuevo). Los clientes y sus contactos siguen con su correo propio.
- **Login:** acepta solo la parte de antes de la arroba (`juan.perez`) y agrega el dominio; el correo completo sigue funcionando.
- Añadido: quien ya existía con un correo anterior tiene el botón **"Usar el correo de la empresa"** en su ventana de edición: llena `nombre.apellido@platinumagency.com.mx` con su nombre (editable) y la ventana avisa que entrará con el correo nuevo. Un correo vacío ahora dice "Escribe el correo (o usa el de la empresa)".
- Cambiado: el Excel de carga (`...-v2b.xlsx`) usa el dominio nuevo en la fórmula del correo, los ejemplos y las instrucciones.
- Interno: constantes y reglas en `@platinum/shared` (`DOMINIO_CORREO_EMPRESA`, `correoLocalDeNombre`, `esCorreoDeEmpresa`, `completarCorreoDeEmpresa`), `CorreoEmpresaInput` en el formulario. Sin migración ni seed. 10 pruebas nuevas; las pruebas que creaban usuarios ahora usan el dominio.
- Pendiente: **A-129**, número de colaborador (en espera). La carga masiva (A-126) generará el correo con la misma regla.

### Sesión 2026-11-25 #97 — Guardia con sitio y comodín (A-127)

- Añadido: un **guardia pertenece a su sitio antes de tener turno**. Al registrar un guardia en Usuarios se elige **"Guardia fijo"** (con su **sitio**, obligatorio) o **"Guardia comodín"** (con su **supervisor**, sin sitio fijo). El sitio es el de la cartera de quien lo registra y no puede estar dado de baja.
- **Pendiente de turno:** el guardia con sitio y sin asignación sale con la insignia **"Pendiente de turno"** en Usuarios (columna **Sitio**) y en la ventana **Cobertura** del sitio, en el bloque **"Pendientes de turno"**, con **"Asignar turno"** que abre la asignación con el guardia ya marcado. Mientras tanto no ve sitios, no checa y no genera retardos ni faltas.
- **Cambiar de sitio:** se hace en la ficha del guardia. Si ya tenía turno, la ventana avisa, pide el **motivo** (reasignación operativa, solicitud del cliente, cambio de supervisor u otro con texto), **termina ese turno hoy** (o cancela el programado) y lo deja pendiente de turno en el sitio nuevo, que empieza limpio. Si un guardia sin sitio recibe su primera asignación, su sitio se llena solo. Todo en auditoría (`usuarios.cambiar_sitio`) y con avisos en la campanita al guardia y a los supervisores.
- Cambiado: el supervisor **ve a los guardias de sus sitios y a sus comodines** aunque no tengan turno (`alcance`).
- Un guardia fijo puede seguir teniendo asignaciones en otros sitios; el campo "sitio" es el principal.
- Interno: migración `20261125000000_guardia_sitio_comodin` (escrita a mano, **sin probar contra una base de datos**; llena el sitio de los guardias existentes con su asignación vigente), campos `sitio_id`, `es_comodin` y `supervisor_id` en `usuarios`, `GET /api/sitios/opciones` y `GET /api/sitios/:id/pendientes`. Sin seed. 17 pruebas nuevas; las pruebas de usuarios y teléfonos que creaban guardias ahora llevan sitio.
- Añadido (A-125 v2): **Excel de carga, versión 2** en `docs/plantillas/platinum-carga-clientes-sitios-usuarios-v2b.xlsx` (ajustada: sin administrador dueño, correo y teléfono de la empresa obligatorios con teléfono personal opcional, y las hojas en orden Instrucciones, Clientes, Administradores y supervisores, Sitios, Guardias; el correo de supervisores y guardias se llena solo con `nombre.apellido@platinum.com`): hojas Instrucciones, **Clientes** (una fila por cliente; contacto obligatorio; RFC, giro, dirección fiscal, teléfono y correo opcionales), **Sitios** (una fila por sitio con 24 sitios pre-llenados, supervisor, coordenadas obligatorias y dirección en campos opcionales), **Administradores y supervisores** y **Guardias** (fijo con su sitio, o comodín con su supervisor; sin turno). La v1 se conserva.
- Pendiente (fuera de alcance): cómo se mueve el comodín entre sitios, el Excel de carga (A-125 v2) y la pantalla "Cargar datos" (A-126).

### Sesión 2026-11-25 #96 — Excel de clientes y sitios por zona (A-121)

- Añadido: botón **"Descargar Excel"** en la pestaña Clientes de Zonas. Baja **lo que tengas filtrado** (zona, cliente, texto, fuera de las zonas, sin coordenadas) en un archivo con **dos hojas**: **"Sitios por zona"** (una fila por sitio: zona, cliente, sitio, coordenadas en una sola columna con enlace al mapa, supervisor del sitio, supervisores de la zona, administrador, número de guardias y sus nombres, uno por renglón, sin teléfonos) y **"Sitios dados de baja"** (sitios dados de baja y los de clientes dados de baja o suspendidos, con su situación). Los que no caen en ninguna zona salen al final como "Fuera de las zonas" o "Sin coordenadas". El archivo dice arriba qué filtros se aplicaron y trae el filtro de Excel puesto en el encabezado.
- Alcance: el administrador baja solo su cartera; la jefa, todo. Mismo permiso de Zonas; sin migración ni seed.
- Añadido (A-125): **Excel de carga** de clientes, sitios y usuarios para mandar a supervisores y administradores: `docs/plantillas/platinum-carga-clientes-sitios-usuarios.xlsx` (hoja Instrucciones; hoja Clientes y sitios, pre-llenada con los 24 sitios de la lista de WhatsApp y los clientes sugeridos, con las dudas en amarillo y un enlace "Buscar en Maps" por sitio; hoja Usuarios solo de administradores y supervisores). La pantalla para cargarlo ("Cargar datos", solo super administrador) queda pendiente (A-126), en espera de revisar su diseño.
- Interno: `GET /api/zonas/excel`, `zonas.excel.ts` (cruza sitios, zonas y supervisores con la misma regla de la pestaña Clientes). 6 pruebas nuevas.

### Sesión 2026-11-24 #95 — Quién checó dónde (A-119c) y otros ajustes (A-122, A-123, A-124)

- Añadido (A-119c): pantalla **Checadas de zonas** (menú "Operación"; solo administrador y la jefa, permiso nuevo `asistencia.ver_checadas_zona`). Un día a la vez (con flechas), filtros por zona y por nombre y un resumen (a tiempo, tarde, faltas, con alertas). Cada supervisor y administrador sale con su entrada, comida y salida (hora, zona o "Fuera de zona" con su motivo o "Sin ubicación", y foto chica), las horas trabajadas y su estado: **A tiempo**, **Tarde** (minutos desde la hora de entrada), **Falta**, **Sin checar aún**, **No checa** o **Día sin trabajo**. Al tocar una fila se abre el detalle con las fotos grandes y las alertas. Los guardias que checaron en las oficinas salen en una sección aparte con su motivo.
- Reglas: se calcula al momento (no guarda retardos ni faltas ni manda avisos). Sin entrada hay falta solo cuando ya pasó la hora de salida (o el día ya pasó). El administrador ve a su gente y a sí mismo; la jefa, a todos.
- **Ajustes** (botón arriba): horario base igual para todos (partida 9:00 a 18:00, lunes a viernes, tolerancia 10 min y comida 60 min; más de la comida marca "comida larga"), **días sin trabajo** (festivos: nadie sale con falta) y **"Esta persona no checa"**. Todo queda en auditoría.
- Interno: migración `20261124000000_tablero_checadas_zona` (escrita a mano; tablas `configuracion_checadas` y `dias_sin_trabajo` y la columna `usuarios.no_checa_zona`), módulo `checadas` con `tablero.*`, permiso nuevo (**requiere seed**). 24 pruebas nuevas.
- Añadido (A-122): teléfonos de **10 dígitos** (el campo solo deja escribir números; acepta pegar con espacios, guiones o +52) y correos válidos en Usuarios, Clientes y Contactos; la misma regla en el servidor.
- Corregido (A-123): el Checador ya no se congela al abrir: se quitó la precarga del reconocimiento facial y se carga al abrir la cámara, detrás de una barra de avance por pasos con porcentaje.
- Cambiado (A-124): se quitó el botón "Ver mis checadas" del Checador del guardia.

### Sesión 2026-11-24 #94 — Guardias que checan en las oficinas (A-119b)

- Añadido: botón **"¿Estás en las oficinas de Platinum? Checa aquí"** en el Checador del guardia (ruta `/oficinas`): entrada y salida con foto y rostro, **solo dentro del círculo de la zona base** (fuera se bloquea y dice a cuántos metros está), con **motivo obligatorio** y una sola lista para guardias (Capacitación; Entrega o recepción de uniforme o equipo; Trámite administrativo; Reunión con mi supervisor o administrador; Otro con texto). Sin comida.
- Va **aparte de su turno**: se guarda en la tabla de checadas de zonas con la alerta `checada_oficina`, sin retardo, falta ni cambios en su jornada. Necesita conexión y ubicación (no se guarda sin conexión). Avisa en la campanita al guardia y a quien lo revisa (su supervisor; sin supervisor, su administrador).
- La oficina **es la zona base** de Zonas (círculo de 150 m, "Oficinas Platinum"): **no hace falta crear cliente ni sitio**. Antes de usarlo hay que crear esa zona y marcarla como base (Zona Norte pasa a zona normal). Sin zona base, el guardia ve "Todavía no hay zona de oficinas".
- Interno: `GET /checadas/oficina/estado` y `POST /checadas/oficina` (permiso `asistencia.marcar`), `ChecadasService.checarOficina`, refactor de la verificación de foto y rostro (la comparten zonas y oficinas), cámara de checada con envío configurable. 7 pruebas nuevas. Sin migración ni seed.
- Pendiente: **personal de oficina** (sin definir cómo se maneja).

### Sesión 2026-11-24 #93 — Rostros: los aprueba el administrador dueño (A-119d)

- Cambiado: **solo el administrador dueño de la cartera de la persona (o la jefa, super administrador) puede ver los rostros pendientes, aprobarlos, rechazarlos o registrarlos en persona**; los supervisores ya no, ni los de sus guardias. Para ellos la persona "no existe" (404) y la lista sale vacía. Se hace cumplir en el servidor, así que no hace falta quitar el permiso `asistencia.rostros` a mano en cada rol ya editado (el supervisor lo conserva para ver la foto de referencia y atender las **incidencias** de rostro).
- Cambiado: el aviso **"Rostro por revisar"** de un guardia o supervisor va a su **administrador dueño** (sin dueño, a la jefa), ya no al supervisor del sitio. Al aprobar o rechazar, el aviso lleva al guardia a `/marcar` y a supervisores y administradores a `/checar`.
- Añadido: **el administrador registra su propio rostro desde el Checador y queda aprobado solo**; a la jefa le llega el aviso "Un administrador registró su rostro" con su foto y queda en auditoría (`aprobadoAutomaticamente`). El supervisor lo registra igual, pero queda pendiente para su administrador.
- Cambiado (web): sin "Rostros por revisar" en Asistencia ni botón "Rostro" en Usuarios ni botones de aprobar en la ficha del guardia para el supervisor; la ruta `/asistencia/rostros` es solo de administradores.
- Pruebas: 3 nuevas y 4 ajustadas (la revisión ahora la hace el administrador 1, dueño de los guardias de prueba).
- Sin migración ni seed.

### Sesión 2026-11-24 #92 — Checar sin bloqueo en zonas (A-119a)

- Añadido: **Checador de supervisores y administradores en zonas**, sin sitio ni turno y sin bloquear nunca por la ubicación (menú "Mi jornada" → Checador, ruta `/checar`). Dice dónde estás: **"Estás en: Zona X"**, **"Fuera de las zonas"** o **"Sin ubicación"**. Entrada y salida llevan foto con la misma cámara y el mismo reconocimiento facial de los guardias; la comida es opcional.
- Regla del motivo: **solo se pide si hay señal y está fuera de TODAS las zonas** (lista: Visita a un cliente, En ruta, Reunión externa, Otro con texto), y aun así deja checar. En cualquier zona, aunque no sea la suya, no se pide: solo queda anotado ("otra zona"). Sin zonas registradas no hay de qué estar fuera.
- **Sin GPS o sin internet nunca se bloquea**: sin GPS checa sin motivo, con la alerta "sin ubicación" y una nota opcional; sin internet la checada se guarda en el celular (cola propia, aparte de la de los guardias) y se envía sola al volver la señal, con la alerta "enviada sin conexión". El celular guarda las zonas para saber en cuál está sin conexión.
- Cada checada guarda la zona **con el nombre que tenía en ese momento**, si estaba fuera de zona y el motivo.
- Cambiado: el aviso de privacidad (estado y aceptar) y la verificación y el reporte de incidencias de la cámara también los pueden usar quienes checan en zonas (permiso nuevo `asistencia.checar_zona`, que se reparte solo a supervisor y administrador con el seed).
- Interno: tabla `checadas_zona` (migración `20261123020000_checadas_zona`, escrita a mano y **sin probar contra una base de datos**), módulo `checadas` en la API (`GET /checadas/estado`, `POST /checadas`), `requireAnyPermission` en el núcleo, `clasificarPunto` y `permitidasEnZona` en el paquete compartido. El Checador de los guardias no cambió (sus marcas siguen en `marcaciones`). 26 pruebas nuevas; se ajustaron 4 pruebas (verificación e incidencias de rostro y menú) por el permiso y el grupo "Mi jornada".
- **Rostro obligatorio antes de cualquier checada (sin excepción):** si no tienes rostro registrado (o te lo rechazaron), el Checador muestra "Registrar mi rostro" (5 fotos, `POST /checadas/mi-rostro`) y los botones, comida incluida, quedan apagados; el servidor responde `ROSTRO_REQUERIDO`. Con el rostro en revisión ya se puede checar. Una checada guardada sin conexión no se rechaza al llegar. Se agregaron 3 pruebas nuevas.
- **Aún no (A-119d):** que apruebe el rostro solo el administrador dueño (hoy lo revisa quien revisa a los guardias; la pantalla de revisión aún no lista a supervisores). Tampoco calcula retardos, faltas ni horas (A-119c y A-120) ni incluye el sitio de las oficinas de Platinum (A-119b).

### Sesión 2026-11-23 #91 — Zonas de los supervisores (A-118)

- Añadido: a cada **supervisor** se le asignan **una o varias zonas** (solo para saber dónde checó; no da acceso a clientes, la cartera no cambia). Se asignan **desde la persona** (en Usuarios, al crear o editar un supervisor: sección "Zonas donde checa", **obligatoria al asignar**, con "Crear una zona" y "Ya la creé, actualizar la lista" si todavía no hay zonas) y **desde la zona** (botón "Supervisores": lista, "Agregar" y "Quitar"); las dos editan lo mismo. Los administradores no necesitan zona.
- Añadido: en la lista de Usuarios, la columna **"Zonas"** (o "Sin zona" en ámbar); en Zonas, cada zona dice cuántos supervisores tiene y arriba sale el aviso "N supervisores sin zona activa" con enlace a Usuarios.
- Añadido: **dar de baja una zona avisa las consecuencias** (qué supervisores se quedarían sin zona activa, que sus checadas saldrán "fuera de zona" mientras no tengan otra, que lo anterior no cambia y que al reactivar recuperan la asignación). Quitar a alguien de su única zona también avisa y **no bloquea**.
- Interno: tabla `usuario_zona` (migración `20261123010000_usuario_zona`, escrita a mano igual que el esquema y **sin probar contra una base de datos**); la baja de una zona **no borra** las asignaciones (la zona de baja solo se ignora al decidir si alguien está sin zona); rutas nuevas en `zonas` (`/catalogo`, `/supervisores`, `PUT /supervisores/:id`, `/:id/supervisores`) que también sirven desde Usuarios con permiso de crear o editar usuarios, y respetan la cartera del administrador; auditoría `zonas.asignar`, `zonas.agregar_supervisor`, `zonas.quitar_supervisor`. Sin seed. 11 pruebas nuevas.
- Si guardar a la persona funciona pero asignar sus zonas falla, se avisa y se pueden asignar después desde Usuarios o desde Zonas.
- Aún no: el Checador no usa las zonas (A-119).

### Sesión 2026-11-23 #90 — Rediseño de la pantalla Zonas (A-117c)

- Cambiado: la pantalla Zonas ya no crece hacia abajo. A la izquierda, un **panel con pestañas "Zonas" y "Clientes"** (con su propio scroll) y a la derecha el **mapa**, a la misma altura; en celular, el mapa arriba (40 % de la pantalla) y el panel debajo. Las casillas Zonas/Sitios y el aviso de sitios sin coordenadas **flotan sobre el mapa**.
- Cambiado: la lista de clientes es plana (sin caja dentro de caja), con el resumen del cliente debajo de su nombre y cada sitio como una tarjeta chica con supervisor, coordenadas, zona y botones Copiar, Maps y Ver. Cada zona tiene "Ver clientes", que abre la otra pestaña ya filtrada.
- Cambiado: en el mapa, el nombre del sitio sale solo al pasar el mouse (antes se quedaba abierto), el sitio elegido lleva un anillo del color de su zona (antes, un borde negro grueso) y los nombres de las zonas se ocultan al acercar mucho. Tocar un punto del mapa abre la pestaña Clientes en ese sitio.
- Corregido (al probarlo en producción): tocar una zona (o "Ver clientes") rompía la pantalla con `layerPointToLatLng`, porque el área de un círculo se pedía a un círculo que no estaba dibujado en el mapa; ahora se calcula desde su centro y su diámetro.
- Corregido (al probarlo en producción): en la pestaña Clientes un cliente no se podía cerrar mientras hubiera un sitio elegido o un filtro de zona (el que pone "Ver clientes"), y la selección no se podía quitar. Ahora tocar el nombre del cliente lo abre y lo cierra siempre; tocar el sitio elegido, tocar el mapa vacío o tocar otra vez la zona elegida quita la selección; al poner un filtro se abren los clientes que salen y se pueden cerrar.
- Añadido: si el mapa falla, solo se cae el mapa (aviso con "Reintentar") y el resto de la pantalla sigue funcionando.
- Sin cambios de datos, API, migración ni seed. Manual del administrador actualizado.

### Sesión 2026-11-23 #89 — Clientes y sitios dentro de las zonas (A-117b)

- Añadido: en Zonas, debajo del mapa, la lista **"Clientes y sitios"**: cada cliente (nombre comercial en grande y razón social debajo) se abre para ver sus sitios con coordenadas, la zona donde cae cada uno (o "Fuera de las zonas") y su supervisor. Los sitios **sin coordenadas** también se listan. Filtros por zona, cliente y texto, "Solo fuera de las zonas" y "Solo sin coordenadas", y "Quitar filtros". Botones por sitio: Copiar coordenadas, Google Maps y Ver en el mapa. Tocar un punto del mapa resalta su sitio en la lista y abre su cliente; tocar una zona filtra la lista a esa zona.
- Añadido: cada zona dice cuántos sitios **y cuántos clientes** caen dentro.
- Interno: `GET /zonas` ahora manda el cliente (comercial y razón social) y el supervisor de cada sitio, la lista de sitios sin coordenadas (`sitiosSinCoordenadas`; `sinCoordenadas` sigue como número) y `clientes: boolean`; sin el permiso de ver clientes solo se mandan las zonas, sin sitios ni clientes. Respeta la cartera del administrador. La zona de un sitio se calcula con `puntoEnZona`, no se guarda. Sin migración ni seed. 2 pruebas nuevas.
- Aún no: descargar la lista en Excel (A-121, en espera).

### Sesión 2026-11-23 #88 — Zonas con mapa (A-117)

- Añadido: pantalla **Zonas** (solo quien tiene el permiso nuevo `zonas.gestionar`; de partida, el administrador): lista con color automático, radio y **cuántos sitios caen dentro** (dato calculado), y **mapa** (Leaflet con OpenStreetMap) con las zonas y los sitios con coordenadas como puntos del color de su zona. Casillas para prender o apagar zonas y sitios, y aviso de los sitios sin coordenadas. Un administrador de cartera ve en el mapa solo los sitios de sus clientes.
- Añadido: alta y edición de una zona como **círculo** (centro y radio de 100 m a 50 km: se pone tocando el mapa, pegando coordenadas, con "Usar mi ubicación" o con los campos; se mueve arrastrando el centro y se agranda o achica arrastrando el borde) o **dibujada** (de 3 a 100 esquinas: se tocan en el mapa, se arrastran y con clic derecho se quitan). Una sola **base principal** (la nueva reemplaza a la anterior). Las zonas **no se borran**: baja y reactivar, con auditoría (`zonas.crear`, `zonas.editar`, `zonas.baja`, `zonas.reactivar`).
- Interno: tabla `zonas` (migración `20261123000000_zonas`, escrita a mano igual que el esquema de Prisma y **sin probar contra una base de datos**); permiso nuevo con **seed** (se reparte solo al administrador); módulo `zonas` en la API; `puntoEnZona`, `centroDePuntos` y `textoRadio` en el paquete compartido (sirven después para saber en qué zona checó alguien); dependencia nueva `leaflet`. 19 pruebas nuevas.
- Aún no: asignar zonas a personas (A-118) ni cambiar el Checador (A-119). Manual del administrador: sección 21 (las siguientes se recorrieron).
- Límite: el mapa necesita internet para bajar las calles.

- Corregido (misma sesión, al probarlo): el mapa de la página se pintaba encima del modal "Nueva zona"; ahora las capas de Leaflet quedan contenidas en su mapa. Manual del administrador: se quitó de "Lo que la app todavía no tiene" la fila vieja que decía que los permisos de los roles son fijos (ya se editan en Roles y permisos).

### Sesión 2026-11-20 #87 — Revisión final del manual del supervisor

- Cambiado: manual del supervisor revisado de punta a punta contra las pantallas nuevas: palabras "a la vez" y "personas", aviso "Hoy está en este sitio con otro horario", "A medias" por guardias a la vez, nota sobre turnos creados solos y un ejemplo paso a paso de un puesto de 24 h con dos guardias (24x24). Los PDF y las capturas del manual no se regeneraron.

### Sesión 2026-11-20 #86 — El calendario cuenta los guardias a la vez (A-116)

- Corregido: en el calendario de cobertura, un turno que pide 2 guardias a la vez y tiene solo 1 sale **"A medias"** (amarillo, "1 de 2") y no "Cubierto"; igual en el detalle del día (dice "hay 1 de los 2 que pide el puesto: falta 1"), en "Todos los sitios" y en el filtro "Solo huecos". El detalle de ese día también ofrece "Asignar quién cubre".
- Interno: nuevo estado `a_medias` y el dato `pide` en cada turno del día; el puesto envía sus guardias a la vez (`presentes`). Los avisos y el globo rojo siguen contando solo los turnos **sin nadie**: no genera avisos nuevos.
- Límite: la comparación es por franja (misma hora de entrada y duración); no mide traslapes parciales de horas entre guardias de horarios distintos.
- Sin migración ni seed. 2 pruebas nuevas.

### Sesión 2026-11-20 #85 — Cuántos guardias hacen falta y por qué (A-115)

- Añadido: **"Personas que necesita este sitio"** arriba de Cobertura: lo que pide el cliente (a la vez), las personas necesarias según cómo trabaja cada una, las asignadas y las que faltan.
- Añadido: en cada puesto, "Pide N a la vez · con este horario necesitas M personas" y, si rotan un día sí y uno no, el desglose **Día A / Día B** con los días, quién lo cubre y cuántos faltan.
- Añadido: el detalle de un día dice cuántos trabajan ese día de los que pide el puesto, quiénes y cuántos faltan (según su turno; no cuenta ausencias).
- Cambiado: en "Asignar guardia", **"Otro horario…" se reemplaza** por preguntas simples: "Trabaja unos días y descansa otros" (N y M) y "Solo ciertos días de la semana"; ya no lista turnos del catálogo. Una línea explica cuántas personas hacen falta con el horario elegido.
- Cambiado: palabras. Los requerimientos dicen "N a la vez" (lo que pide el cliente) y "Guardias en el sitio a la vez, según la hora"; "personas" queda para las que hay que tener.
- Sin cambios en la API ni migración. Manual del supervisor actualizado.

### Sesión 2026-11-20 #84 — A medias por guardias a la vez y vista previa al asignar (A-114)

- Corregido: en "Esta semana" y en el detalle del día, un puesto que pide 2 o más guardias a la vez y tiene a alguien pero no a todos sale **amarillo (a medias)**, no rojo "sin cubrir". El rojo queda para cuando no hay nadie. La causa del hueco dice **"Faltan guardias a la vez"**.
- Añadido: la ventana **"Asignar guardia"** de un puesto trae una **vista previa de la semana**: "Ahora" y "Con tu selección" (cambia al marcar guardias, grupos, primer día o "Cómo trabaja") y un resumen de cuántos guardias faltan con ese horario. No cuenta ausencias ni suplencias: es una referencia de los turnos.
- Cambiado: el aviso al asignar "Tiene otro horario en este sitio" dice ahora "Hoy está en este sitio con otro horario (…): pasaría a este".
- Interno: cada hueco de un puesto trae `sinNadie` (true = ni un guardia en todo el horario) y el nuevo motivo `guardias`. Sin migración ni seed. 2 pruebas nuevas.
- Pendiente (aviso): el calendario mensual (A-113) todavía no cuenta los guardias a la vez.

### Sesión 2026-11-20 #83 — Asignar guardia en una sola ventana (A-110)

- Cambiado: **"Asignar guardia"** de un puesto ya no pide elegir un turno del catálogo. Se abre una sola ventana con el horario del puesto, **"Cómo trabaja"** (los días del puesto / Un día sí y uno no / Otro horario…), los guardias o grupos, el primer día y "Hasta". En puestos de 24 h viene marcado "Un día sí y uno no".
- Cambiado: el turno del catálogo se **busca o se crea solo** al asignar (mismas horas, hora y días; si el nombre ya existe con otro horario, se le añade el sitio). "Otro horario…" deja elegir uno del catálogo o crear uno con descansos a la medida.
- Cambiado: "Asignar guardia" desde el detalle de un día también abre esta ventana.
- Sin cambios en la API ni en el cálculo de cobertura ("Faltan N" sigue saliendo de los guardias que pide el turno). Sin migración ni seed. Manual del supervisor actualizado.

### Sesión 2026-11-20 #82 — Calendario de cobertura con puestos (A-113)

- Cambiado: en el calendario de cobertura (Por sitio) cada línea de un día lleva el **punto de color del puesto** y su **nombre** en vez de la hora suelta; si dos puestos piden el mismo horario salen juntos ("Día / Refuerzo"). En celular se ve el punto y el símbolo. El detalle del día muestra el color junto al puesto y su horario.
- Cambiado: "Todos los sitios" nombra los puestos de cada sitio en vez de listar horas.
- Interno: cada franja del calendario trae ahora los puestos que la piden (`puestos`: id, nombre y posición, que da el color); la franja que solo viene de asignaciones anteriores a los puestos sigue con su hora y sin punto.
- Pendiente (aviso): el calendario todavía no cuenta cuántos guardias a la vez pide el puesto, así que un puesto de 2 con 1 guardia sale "Cubierto" aquí y "A medias" en Cobertura.
- Sin migración ni seed. 2 pruebas nuevas. Manual del supervisor actualizado.

### Sesión 2026-11-20 #81 — Bitácora del sitio (A-112)

- Añadido: tercera pestaña del sitio, **"Bitácora"** (solo lectura): **"Quién está y quién estuvo"** (guardia o grupo, puesto, turno, desde y hasta, con Vigente / Programada / Terminada) y **"Cambios"**, la línea de lo que ha pasado en el sitio (alta, edición, baja, supervisor, puestos creados, cambiados con antes y después o eliminados, guardias asignados, terminados, cancelados o eliminados, suplencias creadas o canceladas), con filtros por tipo y "Ver más".
- Añadido: `GET /sitios/:id/bitacora` (permiso de ver clientes; el supervisor solo ve los de su cartera; 404 si el sitio no existe). Se arma con la tabla de auditoría, sin tabla nueva.
- Cambiado: la auditoría de suplencias guarda ahora el sitio (`sitioId`) y la de editar una asignación guarda a quién pertenece (`destinatario`), para que la bitácora los pueda mostrar. Las suplencias y terminaciones **anteriores a este cambio no aparecen** en "Cambios" (siguen en la tabla de guardias, con sus fechas).
- Nombre: "Bitácora" a petición del usuario. Ya existe la bitácora de cada guardia (otro lugar); esta es la del sitio.
- Sin migración ni seed. 7 pruebas nuevas. Manual del supervisor actualizado.

### Sesión 2026-11-20 #80 — Suplencias desde el día (A-111)

- Cambiado: el detalle de un día con hueco (en "Esta semana") tiene **"Cubrir este hueco"**, que abre "Enviar a cubrir" con el puesto, el día y el horario del hueco ya puestos; solo falta elegir quién cubre y el motivo.
- Cambiado: bajo "Esta semana" aparece **"Suplencias próximas"** (solo si hay) con "Cancelar". "Enviar a cubrir" de Asistencia e Inicio no cambia.
- Quitado del modal Cobertura: la pestaña **"Coberturas"** y la casilla **"Ver terminadas"** (la información histórica irá en el Historial del sitio, A-112).
- Registradas en el PLAN: A-110 (asignar guardia en una ventana, en espera), A-112 (Historial del sitio) y A-113 (calendario con puestos).
- Solo pantalla: sin migración ni seed. Manual del supervisor actualizado.

### Sesión 2026-11-20 #79 — Cobertura del sitio, acomodo (A-109)

- Cambiado: la semana de Cobertura ocupa **todo el ancho** (antes los días quedaban pegados a la derecha) y suma la columna **"Guardias"** con cuántos guardias pide cada puesto; las tarjetas de puesto son más cortas (color, nombre, horario y estado arriba; "N de M guardias asignados", "Sin cubrir N días" y "Faltan N" abajo).
- Quitado: **"Editar lo que necesita"** en Cobertura; el requerimiento se cambia solo en la pestaña Vigilancia del sitio.
- Pendiente aparte: que "Asignar guardia" no obligue a crear un turno en el catálogo.
- Solo pantalla: sin migración ni seed.

### Sesión 2026-11-20 #78 — Cobertura del sitio reorganizada (A-108)

- Cambiado: el modal **Cobertura** se usa para **asignar guardias a lo que el sitio necesita** (los puestos se definen en la pestaña Vigilancia). Arriba, **"Esta semana"**: una fila por puesto y un cuadro por día (cubierto / a medias / sin cubrir / no aplica); al tocar un día se abre su detalle (asignados, horas que faltan y causa) con **"Asignar guardia"**. Se conserva **"Ver calendario"**.
- Cambiado: cada puesto dice cuántos guardias a la vez pide, cuántos tiene asignados y **cuántos faltan** (rojo); queda "A medias" hasta completarlos, sin cambiar las reglas de asignación. "Editar puesto" pasa a "Editar lo que necesita".
- Quitado del modal: "Agregar puesto" (ahora en Vigilancia), "Administrar turnos", el aviso amarillo de huecos y la lista de "Próximos 7 días".
- Cambiado: en el **calendario de cobertura** cada franja lleva el nombre de los puestos que la piden ("Día · 8:00 a.m. · 12 h"; si dos puestos coinciden, "Día / Refuerzo · …").
- Pendiente de esta línea: filas individuales por lugar y "cubrir hueco" directo desde el día (hoy se cubre desde la pestaña Coberturas).
- Sin migración ni seed. Prueba nueva (nombre de puestos en la franja). Manual del supervisor actualizado.

### Sesión 2026-11-20 #77 — Barra del día por puesto (A-107)

- Cambiado: la barra de guardias del sitio (paso 2 del alta y pestaña Vigilancia) muestra **una fila por puesto**, con su número de guardias y **su propio color**, que es el mismo de la barrita en su tarjeta de la lista. Debajo queda el **total** por hora (los días con la misma suma se juntan), así se ve qué parte del día pone cada puesto y no solo la suma.
- Solo pantalla: sin migración, sin seed, sin cambios de API. Manual del supervisor actualizado.

### Sesión 2026-11-20 #76 — Paso 2 del alta como lista de puestos y pestaña Vigilancia (A-106)

- Cambiado: el paso 2 del alta (y la edición del sitio) es una **lista de puestos**: atajos (24 horas, Día, Noche, Día y noche, 3 turnos, En blanco) que la llenan; cada puesto con su nombre, horario, días y guardias a la vez, así se pueden combinar (por ejemplo, 2 guardias las 24 horas y 2 de refuerzo de día). **Hasta 10 puestos** por sitio (la API ya aceptaba la lista; el tope pasó de 3 a 10). Sustituye las tarjetas de A-105 (se retiraron `VigilanciaCampos` y `useVigilanciaForm`).
- Añadido: **barra de guardias presentes por hora**, sumando todos los puestos y juntando los días con la misma suma ("Lun a Vie", "Sáb, Dom"); sirve para comparar con lo que pidió el cliente.
- Añadido: al abrir un sitio, **pestañas "Datos del sitio" y "Vigilancia"**; la segunda lista los puestos existentes con editar y agregar (usa el modal del puesto y el cálculo de Cobertura sin cambios).
- Cambiado: el formulario del puesto no pide hora con "24 horas" (se guarda desde las 00:00); al pasar a 12 u 8 horas sugiere las 8:00 a.m.
- Sin migración ni seed. Manual del supervisor actualizado.

### Sesión 2026-11-19 #75 — Alta del sitio: «¿Cómo se vigila este sitio?» con tarjetas (A-105)

- Cambiado: el paso 2 del alta ofrece **tarjetas con barra de 24 h** (Las 24 horas, Solo de día, Solo de noche, Día y noche, 3 turnos de 8 h, Otro horario). Una hora de arranque mueve todo el esquema; **guardias a la vez por cada horario**; días iguales para todos; resumen con lo que se crea y lo que hará el sistema. "Las 24 horas" no pide hora (se guarda desde las 00:00).
- Cambiado: **el alta crea de 1 a 3 puestos** (nombres distintos); la API recibe `puestos[]` en vez de `puesto` (`POST /clientes/:id/sitios`). Los días distintos por puesto se ajustan en Cobertura (su revisión sigue pendiente).
- Sin migración ni seed. Prueba nueva (varios puestos, vacío, repetidos, más de tres). Manual del supervisor actualizado.

### Sesión 2026-11-19 #74 — Formulario de qué necesita el sitio, más claro (A-104)

- Cambiado: el paso 2 del alta y el modal del puesto **hacen preguntas** sobre el sitio: "¿En qué horario necesita vigilancia?" (atajos "24 / 12 / 8 horas" y "Otro horario"; **Empieza / Termina** en un menú de horas enteras, con "Horas en total" de apoyo), "¿Qué días?" y "¿Cuántos guardias a la vez?", con un **resumen en una línea**.
- Quitado del alta: el nombre del puesto (el primero se guarda como "General"); solo se pide al agregar otros ("¿Qué parte del sitio es?").
- Sin migración ni cambios de API: el dato guardado es el mismo (horas + hora de entrada). Manual del supervisor actualizado.

### Sesión 2026-11-19 #73 — Alta de sitio en dos pasos, dirección en campos y sin Eventos (A-103)

- Cambiado: **"Agregar sitio" es un asistente de dos pasos** en un formulario ancho y bajo (dos columnas): 1) dónde está (nombre, supervisor, ubicación con **coordenadas obligatorias**, radio, referencias y dirección opcional) y 2) **qué necesita el sitio**: su primer puesto, obligatorio (ningún sitio nace sin requerimiento). Todo se guarda al final. Al editar, un solo formulario con los datos del paso 1 y las coordenadas también obligatorias.
- Añadido: **"Pegar coordenadas"**: se pegan tal cual de Google Maps ("19.4326, -99.1332") y la latitud y la longitud se llenan solas; "Usar mi ubicación" queda junto a ellas.
- Añadido: **dirección en campos** (calle, número exterior e interior, colonia, C.P., alcaldía o municipio, estado), todos opcionales; el servidor arma la dirección completa y se conserva la columna `direccion`, así la tarjeta del sitio y el mapa siguen igual.
- Cambiado: el modal del puesto se llama **"Qué necesita este puesto"**; "Asignar guardia" se bloquea mientras el puesto no tenga horario.
- Quitado: la **pestaña Eventos** y el alta de eventos (la API responde 400 al crearlos; el cálculo de asistencia conserva los registros viejos).
- Migración `20261119020000_direccion_del_sitio` (siete columnas nuevas en `sitios`); sin seed. Pruebas: 8 nuevas (785 pasan). Manual del supervisor actualizado.
- Los sitios de prueba que ya existían (sin coordenadas o sin puesto) se borran, no se migran.

### Sesión 2026-11-19 #72 — Puestos del sitio: el sitio declara lo que necesita cubrir (A-102, parte 1)

- Añadido: **puestos del sitio**. Cada puesto dice qué necesita el sitio: horas que se cubren, hora de entrada, días (todos, lunes a viernes o los que se elijan) y guardias presentes a la vez. Todo sitio nace con un puesto "General" sin horario; los sitios que ya existían reciben el suyo con la migración.
- Cambiado: la pestaña "Turnos" de la ventana de Cobertura pasa a **"Puestos"**. Dentro de cada puesto se asignan guardias con el turno del catálogo (los que coinciden con el puesto salen primero); el catálogo de turnos y la vista del guardia no cambian. Las asignaciones anteriores quedan aparte, sin puesto, y no cuentan para la cobertura.
- Añadido: **estado de cobertura por puesto** (Cubierto / Cubierto a medias / Sin asignar / Sin horario) para los próximos 14 días, cruzando lo que el puesto pide con los turnos de quienes lo cubren **día por día y hora por hora**: dice qué días y horas quedan sin cubrir y por qué (nadie asignado, descansan, ausencia o cobertura en otro sitio, faltan horas) y cuántos guardias hacen falta con ese turno. La tarjeta del sitio en la ficha del cliente muestra ese estado.
- Cambiado: el **calendario de cobertura** exige la franja del puesto aunque nadie esté asignado (antes el sitio no aparecía) y el **aviso de turnos sin cubrir** mira **14 días** (antes 7).
- Rutas nuevas: `GET/POST /sitios/:id/puestos`, `PUT/DELETE /sitios/:id/puestos/:puestoId`, `GET /sitios/estado-cobertura?clienteId=`. Asignar turno acepta `puestoId` (sin él, el primer puesto del sitio).
- Migración `20261119010000_puestos_del_sitio` (tabla `puestos`, `sitio_guardia.puesto_id` y un puesto General por sitio); sin seed. Pruebas: 33 nuevas (777 pasan; el PDF de horarios solo se pasa de tiempo cuando corre toda la suite junta). Manual del supervisor actualizado.
- Pendiente (partes 2 y 3 de A-102): más causas en el calendario, tablero de huecos, avisos nuevos, corregir a mano los elementos necesarios y vista del cliente.

### Sesión 2026-11-18 #71 — Contactos y acceso a la intranet del cliente, en una sola tarjeta (A-101)

- Cambiado: las tarjetas "Contactos" y "Acceso a la intranet" del cliente son **una sola**, "Contactos y acceso a la intranet". Cada contacto lleva **puesto, teléfono de la empresa y correo obligatorios** y teléfono personal opcional; se quitaron "Responsable", "Prioridad" y el alta de acceso por separado.
- Añadido: un contacto puede tener **acceso a la intranet** (hasta **2 por cliente**; el primero es el principal, los demás de respaldo). Se da al agregar el contacto o desde su ficha, y se puede quitar o volver a dar (reactiva la misma cuenta con contraseña temporal nueva). **El cliente siempre conserva al menos un contacto con acceso**: no se deja quitar ni eliminar el último. Si cambia el correo de un contacto con acceso, cambia también el de entrada (no puede ser el de otra cuenta). Eliminar un contacto con acceso le quita el acceso.
- Añadido: **todo cliente nace con su contacto principal** ("Nuevo cliente" pide nombre, puesto, teléfono de la empresa y correo). Cliente, contacto y usuario se crean juntos y se muestra la contraseña temporal una sola vez.
- Cambiado: el **supervisor también da acceso** y define a quién se avisa (`clientes.accesos` es opcional del supervisor, encendido por defecto; se apaga en Roles y permisos). Cuando un supervisor crea un cliente o un acceso, al **administrador dueño le llega un aviso**.
- Cambiado: **Usuarios y Contactos quedan sincronizados**. No se crean usuarios con rol Cliente desde Usuarios (nacen desde el contacto del cliente); el nombre, el correo y el rol de un usuario de cliente se cambian en su contacto (en Usuarios se ve "Se administra desde el cliente X" con enlace y solo se restablece su contraseña); no se da de baja ni se elimina al **único acceso** de un cliente, y no se reactiva un acceso si el cliente ya tiene 2.
- La opción de ligar un usuario cliente que ya existía sale de la pantalla (la API se conserva). Los datos viejos incompletos no se tocan.
- Migración `20261118020000_contactos_con_acceso` (liga contacto-usuario y da `clientes.accesos` al supervisor); sin seed. Pruebas: 12 nuevas (747 pasan). Manuales de admin y supervisor actualizados.

### Sesión 2026-11-18 #70 — El super administrador sin herramientas de otros puestos (A-88)

- Corregido: el super administrador pasa por encima de todos los permisos **menos** los de los puestos de guardia y cliente (marcar asistencia, portal del cliente y levantar quejas). Su menú ya no muestra Checador, Mis sitios, Ausencias propias ni Guardias, y el servidor también rechaza esas rutas, como antes de A-88. Conserva todo lo demás, incluido eliminar y asignar el super admin. Sin migración ni seed.

### Sesión 2026-11-18 #69 — Limpieza de pendientes (D-027)

- Quitado: el filtro "Sitios" de la Bitácora del C2 (ya no se registran cambios de estado de sitios desde A-97). Los eventos viejos siguen visibles en "Todo"; no se borra nada y la tabla de la sala del C2 no cambia.
- Descartados por el usuario: A-42 Respaldos, ligar sitios a cámaras en el C2 y el PDF regenerado de los manuales (D-027), y de la Fase 5 los avisos por WhatsApp (F5-02) y exportar un reporte a PDF (F5-04) (D-028). Sin migración ni seed.

### Sesión 2026-11-18 #68 — Roles y permisos (A-88)

- Cambiado (etapa 1): las 34 rutas del servidor que dependían del **rol** (`requireRoles`) ahora piden un **permiso**; los menús y las pantallas también. Se agregaron 24 permisos (asistencia.gestionar, coberturas.gestionar, bitacora.gestionar/revertir, informes.administrar, horarios.administrar, ausencias.usar/resolver, cambios.usar, emergencias.lanzar/atender/cerrar, quejas.ver/crear/gestionar, privacidad.ver, clientes.accesos, usuarios.dispositivos, portal.cliente, inicio.ver, datos.eliminar_definitivo, documentos.eliminar, asistencia.eliminar_rostros). El comportamiento de cada rol es el mismo de antes; una prueba vigila que no vuelva a haber rutas por rol.
- Cambiado: **el administrador ya no "tiene todo"**: trae una lista explícita y solo el **super administrador** pasa por encima de los permisos. El admin pierde `asistencia.marcar` (es del guardia; lo quita la migración) y `eliminar definitivo` / `eliminar documentos` pasan a ser opcionales apagados.
- Añadido (etapa 2): el seed **ya no reescribe la matriz rol-permiso**: solo reparte los permisos nuevos del catálogo a los roles que los traen de partida.
- Añadido (etapa 3): pantalla **Roles y permisos** (solo super administrador): un rol por pestaña, permisos por módulo, **base con candado** que no se quita y **opcionales** con casilla, aviso de permisos delicados, restablecer a lo recomendado y auditoría de cada cambio (`roles.permisos_editar`). La API rechaza conceder lo que un rol no puede tener.
- Añadido (etapa 4): en Usuarios, un super administrador puede **dar o quitar el super administrador** a un administrador activo (`PATCH /usuarios/:id/super-admin`); siempre queda al menos uno y queda auditado. Así se entrega el control a Platinum y el programador queda como soporte.
- Cambiado: eliminar definitivamente (usuarios, sitios, clientes) y eliminar documentos se deciden por permiso (el super admin siempre; el admin si se le concede), con el mismo alcance por cartera de antes.
- Subida: migración `20261118010000_permisos_a88` **y seed** (en ese orden, seguidos); las personas con sesión abierta pueden ver un 403 hasta renovar la sesión (hasta 15 min). Pruebas: 727 pasan.

### Sesión 2026-11-18 #67 — "Nuevo reporte" del C2 con cliente y sitio (A-100)

- Cambiado: en Reportes, el botón "Nuevo reporte" de la cuenta del C2 abre una ventana (el mismo formulario del icono de la sala) en vez del asistente del guardia: se elige el **cliente**, luego el **sitio** (solo los de ese cliente; con uno solo queda elegido), y el resto con las categorías del C2, prioridad, título, descripción y fotos, sin GPS. Los demás roles conservan su flujo.
- Sin migración ni seed.

### Sesión 2026-11-18 #66 — Sala del C2 con sonido siempre armado (A-99)

- Cambiado: para la cuenta del Operador C2 se quitan "Activar sonido" y "Silenciar". El sonido está siempre armado: suena con cada SOS en cualquier pantalla del C2 y se calla solo cuando alguien (C2, supervisor o admin) toca "Estamos atendiendo" (el SOS sigue en rojo hasta cerrarse). El admin conserva su botón en la pantalla del C2.
- Añadido: al iniciar sesión el C2 ve el aviso "Esta pantalla sonará con cada SOS" (una vez por inicio de sesión). Si la página se recarga y el navegador bloquea el sonido, una pantalla completa pide tocar "Activar la sala" (suena un tono corto de prueba).
- Añadido: franja "Sala activa" con la hora de la última actualización; si pasan 45 s sin respuesta del servidor se pone roja y grande ("Sin conexión con el servidor: no se recibirán SOS"), solo visual. La consulta de SOS sigue aunque la pestaña esté en segundo plano y la pantalla se mantiene encendida.
- No se hace (a petición): alarma sonora de desconexión, límite de sesión y aviso al admin de "nadie conectado".
- Sin migración ni seed. Textos del manual del C2, ayuda y tips ajustados. Por probar en el navegador de la computadora del C2; se recomienda además permitir el sonido automático del sitio en ese navegador.

### Sesión 2026-11-18 #65 — C2 como sala de emergencias y categorías propias (A-97, A-98)

- Cambiado (A-97): el C2 ya no muestra estados de asistencia. Salen los colores (Solo, Parcial, Por llegar, Cubierto, Sin turno), la leyenda, los contadores de solos y parciales, la columna "Hace", el sonido por sitio solo y los avisos "Sitio sin guardia / con guardia". La pantalla ahora es **C2 · Sala de emergencias**: SOS arriba (rojo, con sonido) y la lista de sitios con la columna **"En el sitio"** (foto, nombre y hora de entrada de quien está; "Sin guardia registrado" en gris si nadie ha checado) y la última nota. "Con problema" pasa a "Con SOS". El admin ve lo mismo dentro de C2.
- Cambiado (A-97): el proceso de cada minuto ya no abre episodios, no avisa ni escribe en la bitácora; solo cierra en silencio los episodios que hubieran quedado abiertos. Lo ya guardado (episodios y eventos "sitio solo/parcial/cubierto") se conserva y la bitácora lo sigue mostrando. El aviso "Avisar al supervisor" dice "necesita atención". La asistencia y lo que ve el supervisor no cambian.
- Cambiado (A-97): ayuda de la pantalla, tips del C2 y manual del C2 reescritos; manuales de supervisor y admin ajustados.
- Añadido (A-98): campo "Para quién es" en las categorías principales (guardias/supervisores/administradores, solo C2 o todos) y 9 categorías del C2: Actos inseguros, Actividad sospechosa, Posibles riesgos y lo que derive, Desastres naturales, Alguien durmiendo, Movimiento inusual, Personal no identificado, Falta de equipo de protección y Riesgos operativos. El C2 solo ve las suyas; guardias y clientes nunca las ven; supervisor y admin ven todas en Catálogos.
- Añadido (A-98): los reportes en una categoría solo del C2 son internos aunque los levante un admin (no los ven el cliente ni los guardias y los avisos solo llegan a supervisor y admin). La prioridad la elige quien levanta el reporte.
- Migración `20261118000000_categorias_c2` (columna `ambito` + las 9 categorías), sin seed. Pruebas: c2 reescritas, 6 nuevas de categorías y notificador (713 pasan).

### Sesión 2026-11-18 #64 — Barra en contenedores y nombre "Mis administradores" (A-95, A-96)

- Cambiado (A-96): la barra de escritorio agrupa el menú en contenedores (Seguimiento, Operación, Administración, Consulta) que se abren y cierran; Inicio, Asistencia, Reportes y Clientes quedan siempre a la vista. Cerrado, el grupo muestra cuántas opciones guarda o la burbuja roja con sus pendientes. El grupo de la pantalla actual se abre solo y se recuerda cuáles dejaste abiertos en ese equipo. Con la barra reducida, cada grupo es un icono que abre un cuadro flotante. En el celular, "Más" usa los mismos contenedores (abre el de la pantalla actual).
- Cambiado: el menú "Carteras" ahora es **Mis administradores** (pantalla y manual del admin).
- Cambiado (A-95): `logo.svg` ya no dice "AGENCY": escudo con "Grupo Platinum · Seguridad Privada".
- Sin migración ni seed. Los grupos salen de `MENU_POR_ROL`, así que escritorio y celular siguen igual.

### Sesión 2026-11-17 #63 — Documentos: categoría dentro de su tarjeta y eliminar (A-94)

- Cambiado: al elegir "Informe de incidencia", el selector de categoría aparece dentro de esa misma tarjeta.
- Añadido: el super admin ve un bote de basura en cada documento de la lista; con confirmación lo elimina (borrador o emitido) y queda `documentos.eliminar` en la auditoría. Otros roles reciben 403. Prueba nueva. Sin migración ni seed.

### Sesión 2026-11-17 #62 — Reporte de asistencia anexo al informe de incidencia (A-91 B3)

- Añadido: en un informe de incidencia en borrador, el panel "Reporte de asistencia anexo" con **Anexar / Cambiar / Quitar**. Se elige guardia o sitio y periodo (mismo formulario de "Nuevo reporte", solo PDF); si ya existe un reporte idéntico se reutiliza, si no se emite al anexar y queda también en Asistencia → Reportes emitidos.
- Añadido: el PDF del informe emitido lleva al final el reporte oficial tal cual (su diseño, folio ASIS y QR), unido con `pdf-lib`; cada parte conserva su numeración y sus QR.
- Añadido: el código de verificación del informe incluye el folio y el hash del anexo (los documentos sin anexo conservan su código). Corregir un informe arranca con el mismo anexo. Anexar y quitar se auditan (`documentos.anexo_poner/quitar`). El supervisor solo anexa reportes dentro de su alcance.
- Añadido: columna `documentos.anexo_informe_id` (migración `20261117010000_documento_anexo`, **sin seed**), dependencia `pdf-lib` en el API, 6 pruebas nuevas (710 pasan).
- Pendiente de la etapa B: borrador desde SOS o bitácora, bloques "datos del sistema" y "Ver cambios", tablas en el editor.

### Sesión 2026-11-17 #61 — Documentos: reporte de asistencia y borradores de incidencia (A-91 B1 y B2)

- Añadido (B1): "Reporte de asistencia" en Documentos → Nuevo documento (guardia o sitio + periodo): mismo motor, mismo PDF oficial, folio `ASIS-…` y QR; sin Excel. Los reportes salen mezclados con los documentos en la lista (etiqueta "Reporte de asistencia", filtro propio) y también siguen en Asistencia → Reportes emitidos: es el mismo reporte en ambos lados. La mezcla trae hasta 100 por origen (páginas 1 a 6 completas por fecha).
- Añadido (B2): categorías del informe de incidencia (Agresión o riña, Guardia en estado inconveniente, Robo o faltante, Abandono de servicio o falta, Acceso no autorizado, Daño a instalaciones, Accidente o lesión, Retardos y faltas reiteradas, Otra). Cada una abre la hoja con texto genérico y huecos `[ASÍ]` resaltados en amarillo; al emitir, el aviso dice cuántos faltan por llenar (no bloquea). Sin migración ni seed.
- Pruebas: 3 nuevas (categorías, huecos, esquema). Pendiente B3: anexar el reporte de asistencia al informe (PDF unido, requiere `pdf-lib` y una migración).

### Sesión 2026-11-17 #60 — Documentos membretados, etapa A (A-91)

- Añadido: módulo **Documentos** en la barra (admin y supervisor; el supervisor solo ve los suyos). Se elige tipo (informe de incidencia, carta libre o documento interno), se escribe directo sobre la hoja con membrete y marca de agua y se guarda solo.
- Añadido: barra de formato (estilo de párrafo, fuente, tamaño, negrita, cursiva, subrayado, alineación, listas, línea). El contenido se guarda como estructura, no como HTML libre.
- Añadido: oficina del pie (las dos, una u "otra dirección" por documento) y firmas a elegir (hasta 6).
- Añadido: al emitir recibe folio `DOC-AAAA-NNNNNN` y código, se bloquea y se baja en PDF con membrete, QR y pie. Corregir = borrador nuevo con motivo que sustituye al folio anterior. La verificación pública del QR (`/verificar/DOC-…`) no muestra el contenido.
- Añadido: tabla `documentos` (migración `20261117000000_documentos`), permisos `documentos.ver/crear/emitir` (requiere **seed**), auditoría de crear, emitir, corregir y descargar, 9 pruebas nuevas y TipTap en la web.
- Cambiado: las oficinas de la empresa viven en `@platinum/shared` (`OFICINAS_EMPRESA`) y las usan la pantalla y todos los PDF.
- Pendiente (etapas B–D): borrador desde asistencia/reporte/SOS/bitácora con bloques "datos del sistema" y "Ver cambios", tablas, vista y aviso al cliente, texto del documento interno (abogado), guardar dirección como oficina, borrar borradores.

### Sesión 2026-11-17 #59 — Membrete en todas las hojas y resumen 3×3 (A-93)

- Cambiado: las hojas 2 en adelante del informe personal y del horario llevan la franja azul de pie con las dos oficinas y una curva azul baja arriba, con el folio en blanco encima y el escudo con el nombre a la izquierda.
- Cambiado: las tarjetas del resumen del informe personal van en 3×3 cuando son 9 (con 8 siguen 4×2).
- Si no gusta: revertir `dibujarCabeceraLigera` en `core/marca/marca.ts` y las líneas de pie en `informes/pdf.ts` y `horarios.pdf.ts`.

### Sesión 2026-11-15 #58 — Membrete y marca de agua en los PDF (A-90)

#### Añadido

- **Membrete oficial en los PDF (A-90)**, con las imágenes de la hoja membretada de la empresa (`apps/api/assets/marca/`). **Informe de asistencia personal y horario de guardias (verticales):** la primera hoja lleva el encabezado oficial (logo y curva azul), una franja con el folio, el periodo, el código y el QR con la leyenda "Escanea para verificar", y el pie oficial (franja azul) con las **dos oficinas** (Naucalpan y Tlalnepantla, con dirección y teléfono); desde la segunda hoja, un encabezado ligero (escudo, "GRUPO Platinum", folio y periodo) para que las tablas conserven su espacio. **Informe general (horizontal):** la curva del membrete no cabe en una hoja ancha, así que conserva la barra azul con el escudo, y las dos oficinas van sobre el pie. **Marca de agua oficial (escudo con "GRUPO Platinum / Seguridad Privada") en todas las hojas**, detrás del contenido (se dibuja al crearse cada hoja y la imagen se guarda una sola vez, así el archivo no crece).
- **Módulo de marca (`core/marca/marca.ts`)**: nombre, lema, oficinas, azul y dibujo del escudo, la marca de agua, el encabezado oficial, el pie oficial y el encabezado ligero, en un solo lugar para que A-91 (documentos membretados) los reutilice y cambiar una dirección o un teléfono sea editar un archivo.
- Pruebas (5 nuevas, `marcaPdf.test.ts`): las imágenes existen, el informe personal, el general con anexos y reemplazo y el horario se generan completos y sin inflar el tamaño.

#### Cambiado

- El pie del informe lleva ahora folio y código arriba del pie oficial; la distribución de cada hoja (dónde empieza el contenido y cuánto se reserva abajo) se calcula por hoja (`Disposicion` en el generador). En el horario, un guardia no empieza al pie de la hoja: se reservan su título, su resumen y unas filas.

#### Notas

- **Icono del membrete (ajuste, A-90)**: en la primera hoja el icono (escudo y letras grises) iba pegado al borde izquierdo y la leyenda "Seguridad Privada" casi tocaba el título. La imagen original del encabezado se separó en el icono y la curva azul (`membrete-icono.png` y `membrete-curva.png`; la original `membrete-encabezado.png` se conserva): el icono se dibuja 12 % más pequeño, alineado con el margen del texto (40 pt) y un poco más arriba; la **curva azul y el contenido no se movieron**. Aplica al informe personal y al horario.

- Un informe muy corto puede pasar a dos hojas porque el membrete de la primera ocupa más espacio; el corte cae entre secciones, nunca a mitad de una tabla pequeña.
- Pendiente de A-91: elegir/editar la dirección al armar cada documento (hoy van las dos fijas).

### Sesión 2026-11-15 #57 — Nombre correcto de la empresa: Grupo Platinum (A-92)

#### Cambiado

- **Nombre (A-92)**: "Platinum Agency" era un nombre que pusimos nosotros; se usa el de la hoja membretada de la empresa, **Grupo Platinum · Seguridad Privada**. **Login:** "Grupo **Platinum**" y debajo "Seguridad Privada" (sustituye a "Seguridad intramuros"). **Menú lateral y barra del celular:** "Grupo **Platinum**". **App instalada y pestaña:** se quedan cortas, "Platinum Intranet" (y "Platinum" bajo el icono); cambia solo su descripción. **PDF de asistencia y de horario, Excel y página pública de verificación:** encabezado "GRUPO Platinum" y "SEGURIDAD PRIVADA", autor y "Elaboró" = Grupo Platinum. **Correo:** remitente de ejemplo y texto de la prueba. Manuales (con PDF regenerados), README, CLAUDE.md y `package.json`. El escudo no cambió.

#### Notas

- Sin tocar: el historial (CHANGELOG, DECISIONES, PLAN) y el **aviso de privacidad** (A-68), que sigue llamando "Platinum Agency" al responsable entre corchetes para que el abogado ponga la razón social. `logo.svg` (el logo completo con la palabra AGENCY) quedó sin uso en la app; se rehace con el membrete en A-90/A-91.

### Sesión 2026-11-15 #56 — Logo oficial como icono de la app (A-89)

#### Cambiado

- **Logo oficial de Platinum (A-89)**: el escudo con el candado y la P, redibujado en **vector** a partir del único JPG que existe (183x193, fondo gris claro), con fondo transparente y los colores del original (azul `#143251`, gris `#9aa0a6`); las letras "Platinum AGENCY" del logo completo están convertidas a trazos, así que no dependen de ninguna fuente. Se aplicó en: icono de la app instalada (192, 512 y versión Android "maskable" con margen para el recorte circular), icono de Apple (180), pestaña del navegador (`favicon.svg`), insignia de las notificaciones (96x96, escudo blanco sobre transparente) y, con una pastilla blanca para que se vea con sus colores sobre el azul, en el **login**, el **menú lateral** (expandido y reducido) y la **barra del celular** (componente `components/layout/Escudo.tsx`). Sin etiqueta de "provisional". Archivos: `public/logo.svg` (completo, para los PDF de A-90), `public/escudo.svg`, `favicon.svg`, `icon-*.png`, `apple-touch-icon.png`, `push-badge.png`.

#### Notas

- El celular que ya tiene la app instalada puede tardar en mostrar el icono nuevo; al reinstalarla se ve de inmediato. Los avisos push usan el icono nuevo desde el siguiente envío.
- A-90 (membrete en los PDF) y A-91 (documentos membretados con editor) quedan registrados en el PLAN.

### Sesión 2026-11-15 #55 — Pantalla de correo SMTP (A-87)

#### Añadido

- **Pantalla "Correo (SMTP)" (A-87)**, solo super admin (menú "Correo"; en el celular, "Más › Administración"): servidor, puerto, cifrado (STARTTLS / SSL-TLS / ninguno, sugiere el puerto habitual), usuario, contraseña, nombre y correo del remitente, **"Enviar prueba"** (usa lo que hay en pantalla aunque no esté guardado y explica el fallo en palabras claras) y **"Activar correo"**. La contraseña se guarda **cifrada** (AES-256-GCM, clave de `CONFIG_SECRET` o, si falta, derivada de `JWT_REFRESH_SECRET`), nunca se devuelve ni se audita (solo "passwordCambiada"); vacía = conservar la guardada; no se activa con usuario sin contraseña. Guardar y probar quedan en auditoría (`correo.configurar`, `correo.prueba`); la prueba tiene límite de uso. Sin configurar o apagado la app no envía nada y sigue igual.
- Tabla `configuracion_correo` (una fila; migración `20261115000000_configuracion_correo`, escrita a mano) y paquete `nodemailer`.
- `correoService.enviarCorreo({ para, asunto, texto })` (módulo `correo`): envío listo para que lo use cualquier función con la configuración guardada; sin activar devuelve `enviado: false` sin error.
- Pruebas (12 nuevas): cifrado, solo super admin, no devuelve ni audita la contraseña, conservarla, validaciones, prueba con datos sin guardar, errores explicados, envío apagado/activo. Manual del administrador (sección "Correo (SMTP)").

#### Pendiente

- Probar el envío real cuando haya datos del servidor de correo. Conectar el correo a "Olvidé mi contraseña" y al envío de lo encolado en `notificaciones` sigue en A-41.

### Sesión 2026-11-13 #54 — Seguridad: bloqueo de guardias y eliminar solo el super admin (A-86)

#### Cambiado

- **Bloqueo permanente de guardias (A-86)**: al 5.º intento fallido de contraseña, la cuenta de un **guardia** se queda bloqueada **hasta que el administrador restablezca su contraseña** (antes se desbloqueaba sola a los 15 minutos). El guardia ve *"Tu cuenta está bloqueada… Habla con tu supervisor o con el administrador"* (también al entrar con PIN). Al supervisor de su sitio y a su admin les llega el aviso **"Cuenta bloqueada"** (una sola vez), y la auditoría marca el bloqueo como permanente. El bloqueo se guarda con una fecha lejana (2999) en la misma columna, así que no hay migración; restablecer la contraseña lo limpia, como siempre. En **Usuarios**, la ventana de una cuenta bloqueada explica que restablecer la contraseña la desbloquea. **Supervisor, admin, C2 y cliente** siguen con el bloqueo de 15 minutos y sin aviso; el PIN del celular, con su propio bloqueo.
- **Eliminar definitivamente, solo el super admin (A-86)**: las rutas de `/admin` (eliminar usuarios, sitios y clientes y ver lo que se perdería) ahora piden ser super admin: un administrador normal recibe 403 aunque sea de su propia cartera, y los botones **Eliminar** de Usuarios, ficha del cliente y ventana del sitio solo salen para el super admin (el admin normal conserva **Dar de baja**). La limitación por cartera del servicio queda lista para cuando el permiso se conceda a alguien más (A-88).
- Manuales de administrador, supervisor y parte común actualizados.

### Sesión 2026-11-13 #53 — Menú por rol, acceso rápido al C2 y ajustes de uso (A-83, A-84, A-85)

#### Cambiado

- **Orden del menú por rol (A-83)**: la barra de abajo del celular lleva lo de uso diario de cada rol (supervisor: Inicio, Asistencia, Reportes y Quejas; admin: Inicio, Asistencia, Reportes y Clientes; C2: C2 y Reportes; guardia y cliente, como antes) y **"Más"** se ordena de más a menos frecuente, con títulos: Seguimiento, Operación, Administración y Consulta (los que no tengan opciones para ese rol no salen). La barra de escritorio sigue el mismo orden. El plan de cada rol vive en `MENU_POR_ROL` (compartido); una opción nueva que no esté ahí va al final de "Más", y una prueba avisa si alguna opción no tiene lugar.

#### Cambiado

- **Accesos de Asistencia (A-84)**: los botones sueltos y desiguales pasan a una lista única con el número de pendientes de cada sección. En computadora, una fila de tarjetas iguales (con icono, nombre y globo, y más filas si la ventana es angosta); en el celular, un solo botón **"Secciones"** con el total de pendientes que abre una hoja con todas, en **Por atender** y **Consultar**. Usa las mismas consultas y refrescos de antes; "Casos" y "Solicitudes de cobertura" solo salen si hay alguno. Manual del supervisor actualizado.

- **Modales sin deslizar el fondo (A-84)**: al deslizar sobre un modal, un visor de fotos o la cámara, la pantalla de atrás ya no se mueve. El cuerpo de la página se fija (`position: fixed`) mientras hay una ventana abierta y, al cerrarla, la página vuelve al mismo punto; además el contenido del modal no pasa el desplazamiento al fondo. Cuenta las ventanas abiertas a la vez. Antes solo se ponía `overflow: hidden`, que en el celular no basta.
- **Barra superior del celular más grande (A-84)**: más alta (64 px), con logo y nombre más grandes y los iconos de avisos, ayuda y cuenta de 24 px con áreas de toque de 44 px. La barra "Contenido" de Ayuda se ajustó a la nueva altura.

#### Corregido

- **Pestaña de la barra lateral**: iba montada sobre el borde y, a media altura, tapaba las burbujas de las opciones (el "1" de Usuarios). Sigue en medio, pero ahora sale **toda por fuera** de la barra, del mismo azul oscuro, como un asa que se asoma; ya no toca ninguna opción ni burbuja, con la barra abierta ni reducida.

#### Añadido

- **"Nuevo en esta sección" (A-85)**: al entrar a la pantalla principal de una sección con burbuja roja (Asistencia, Usuarios, Reportes, Mis sitios, C2…), una franja arriba dice **qué avisos son** (título, mensaje y hora; hasta 3 y "y N más"). **"Entendido"** marca el aviso como leído (bajan la burbuja y el contador de la campanita); **"Ver"** abre el lugar del aviso (la ficha del guardia, el reporte…) y lo marca como leído, y solo se ofrece si el destino es otra pantalla; **"Marcar todos como leídos"** limpia los de la sección. Abrir la sección no marca nada como leído por sí solo. Es una sola pieza en el armazón de la app (sirve a todos los roles), con la misma consulta de la campanita. Las piezas puras (qué sección es, qué avisos explican la burbuja, a dónde lleva "Ver") tienen pruebas. Manual común y un tip nuevo. Pendiente, opcional: resaltar con "Nuevo" la fila exacta (A-85b).
- **Tarjeta "Hoy en el C2" en el Inicio de supervisor y admin (A-83)**: arriba, junto a los otros números, con cuántas cosas registró el C2 hoy en sus sitios y acceso directo a la bitácora (el admin, a C2 → Bitácora; el supervisor, a su Bitácora C2). Usa la misma consulta que la lista de abajo (sin cálculo nuevo en el servidor). En el celular, la lista "Lo que hizo el C2 hoy" sube justo después de "Requiere tu atención".
- La actividad del C2 trae el **total** del día (`total`), aparte de las últimas entradas.
- Manuales de supervisor y administrador con el nuevo menú y la tarjeta.

### Sesión 2026-11-13 #52 — Respuestas del C2 al SOS, manual y barra de contenido (A-81, A-82)

#### Añadido

- **Respuestas del C2 al SOS (A-81)**: mientras un SOS sigue activo, el C2 (o el admin) toca **Registrar respuesta** y elige qué hizo: *llamamos al guardia (contesta y está bien)*, *llamamos al guardia (no contesta)*, *avisamos al supervisor*, *pedimos apoyo externo* (institución obligatoria y número opcional, como evidencia) u *otro* (con texto). Se pueden registrar varias, **no cierran** la emergencia. Quedan en la bitácora (tipo `sos_respuesta`, con quién y la hora) y se ven debajo del SOS en "Lo que ya se hizo" (pantalla del C2 y Emergencias). Les llega aviso a supervisor, admin y a quienes recibieron el SOS; a quien lo lanzó solo "Estamos atendiendo" y el apoyo externo. Ruta `POST /emergencias/:id/respuesta` con el permiso `c2.actuar`; sin migración (usa `c2_eventos`).
- **PDF del manual del Operador C2** (`npm run manual`) y los otros cuatro regenerados con la parte común actualizada. La captura pendiente del C2 pasa a `O01-pantalla` (el sistema de capturas confundía `C2-…` con la parte común).

- **Lo que hace el C2 se ve en los demás roles (A-82)**: permiso nuevo `c2.bitacora` (supervisor, C2 y admin; solo lectura). El supervisor tiene la opción **Bitácora C2** en su menú, con lo que pasó en **sus** sitios. En el **Inicio** de supervisor y admin, la tarjeta **"Lo que hizo el C2 hoy"** (notas, avisos, reportes y respuestas a SOS, con enlace a la bitácora). En la **asistencia del día**, bajo el sitio, la **última nota del C2** de hoy. Rutas `GET /c2/actividad` y `GET /c2/notas`; `GET /c2/bitacora` pasa a pedir `c2.bitacora` (el filtro por cartera o por sitios del supervisor ya existía).

#### Cambiado

- **Tablas del manual del C2**- **El "Aviso del C2" al supervisor** lleva el ícono propio del C2 y abre el Inicio (donde se ve la actividad), en vez del ícono genérico de alerta de marca.
- **Alerta de SOS a pantalla completa** y lista de Reportes: la alerta muestra "Lo que ya se hizo" y los reportes que levantó el C2 llevan la etiqueta **C2**.
- **Manuales** de supervisor y administrador (sección "Lo que hace el C2") y dos tips nuevos (supervisor y admin); PDF regenerados.
: sin emojis. Dos columnas, con el mismo punto de color de la pantalla y los mismos iconos (marcas `{{punto:rojo}}` y `{{icono:llamar}}`), también en el PDF. Así no rompen el estilo de los demás manuales y ocupan menos en el celular.
- **Barra "Contenido" de Ayuda**: queda fija debajo de la barra superior mientras se lee, el índice flota sobre el texto (con scroll propio) y la barra dice en qué sección vas; el título de la sección ya no queda tapado al saltar.
- La generación de PDF ya no se cae si Edge tarda en soltar su carpeta temporal.

### Sesión 2026-11-12 #51 — Monitoreo del C2 (A-61)

#### Añadido

- **Rol Operador C2 y pantalla de monitoreo (A-61, D-023)**: permiso `c2.ver`, rol `c2` (el admin también la ve, con los sitios de su cartera) y pantalla **C2 · Monitoreo de sitios** de solo lectura: una fila por sitio (cliente, sitio, estado, hace cuánto y **Qué pasa**: quién falta y a qué hora debía entrar, y quién está con su foto y hora de entrada), lo peor arriba, contadores, buscador por cliente, sitio o guardia, filtro Todos / Con problema, franja de colores que al tocarla filtra, interruptor "Agrupar por cliente" (el cliente cerrado resume lo que pasa dentro y los cubiertos de un cliente grande se esconden tras "Ver los N") y 25/50/100 por hoja (sitios; clientes si se agrupa). Se actualiza sola cada 15 s; en celular se ve como tarjetas. El C2 entra directo a ella y no tiene botón SOS. Botón **Ayuda** con "¿Cómo leer esta pantalla?" (colores y puntos clave), que se abre sola la primera vez.
- **Estado de cada sitio**: SOS, solo (pasados 15 min de la hora del turno sin checar: la regla de asistencia), parcial, por llegar, cubierto y sin turno. Cuenta los turnos de noche que empezaron ayer y no toma como presente a quien se le olvidó checar salida mucho después de su turno.
- **Episodios de "sitio solo" e historial**: un proceso cada minuto abre y cierra los episodios (tabla `sitio_solo_episodios`, migración `20261113000000_monitoreo_c2`, que también agrega el tipo de aviso `c2_sitio`) y avisa solo al C2 ("Sitio sin guardia" urgente / "Sitio con guardia"). La pestaña Historial muestra por día cuánto estuvo solo cada sitio.
- **Sonido**: botón "Activar sonido" (los navegadores lo exigen); la sirena suena mientras haya un sitio solo o un SOS y "Silenciar" apaga lo de ahora (algo nuevo vuelve a sonar). Además llega notificación al celular.
- **SOS con el C2**: el C2 recibe toda emergencia en paralelo con la cadena de supervisor y admin y responde "Estamos atendiendo" (queda como "Nombre (C2)"); eso le avisa a quien la lanzó y a los demás que la recibieron, y lo mismo cuando la atiende un supervisor o admin. La emergencia sigue en rojo hasta cerrarse. Cerrar sigue siendo de admin y supervisor.
- **Todos los teléfonos en el SOS**: quien recibe una emergencia ve a quién llamar con todos sus números (personal y de la empresa), un botón por número: el guardia y el supervisor del sitio, y el C2 también los admin. En la alerta a pantalla completa, la pantalla Emergencias y la del C2.
- **Manual del C2** (`docs/manual/c2.md`, con pestaña en Ayuda), cuatro tips para el C2 y el aviso de privacidad (sección 6) dice qué ve el C2.

- **Barra lateral de escritorio (A-79)**: se puede ocultar con la pestaña de su borde (queda una columna de iconos con tooltip y las burbujas de avisos); la elección se recuerda por equipo y, sin elección, arranca oculta en pantallas menores de 1280 px. Nombre y rol del usuario son una sola tarjeta con un menú (Ayuda, Acceso rápido, Cambiar contraseña, Cerrar sesión): la lista del menú recupera unos 120 px de alto. Scroll fino dentro de la lista. Manual común actualizado. El celular no cambia.

- **Bitácora del C2 (A-80)**: la pestaña Historial se sustituye por **Bitácora** (solo C2 y admin; el admin de cartera, solo sus sitios): una línea por cada cosa que pasa, con la hora, el sitio y quién la hizo. Se guarda en el momento (tabla `c2_eventos`, migración `20261114000000_c2_bitacora`) y no se edita: sitio solo o parcial (con la hora del turno), cubierto (quién llegó y cuánto duró), SOS (lanzado, cada persona que lo atiende, cerrado con resultado y nota, y cuando se repite sin respuesta) y las acciones del C2. Se consulta por día con filtros Todo / Sitios / SOS / Acciones del C2 y buscador. Sustituye al Historial y a la consulta de episodios.
- **Acciones del C2 (A-80)**: columna **Acciones** con cuatro iconos en cada sitio (más tenues si no hay problema): **Llamar** (todos los números del supervisor), **Avisar al supervisor** (pide confirmar; llega al supervisor y al admin dueño, con la situación del sitio y un mensaje opcional), **Nota** (texto libre; la última del día se ve bajo "Qué pasa") y **Reporte**. Permiso nuevo `c2.actuar`.
- **Reportes del C2 (A-80)**: el C2 levanta reportes sobre cualquier sitio desde su icono (sitio fijo, sin GPS ni ubicación, al menos una foto) y ve solo los que levantó. Son **internos**: los ven supervisor y admin, y **no** el cliente ni los guardias del sitio; los avisos (nuevo, estatus, comentarios) tampoco les llegan a ellos ni se manda correo al cliente. Cada reporte queda en la bitácora.
- **Manual y tips del C2** actualizados con la bitácora y los iconos.

#### Pendiente

- Otras respuestas del C2 a un SOS; ligar sitios con cámaras; revisión del abogado (A-68) sobre el C2.

### Sesión 2026-11-11 #50 — Detalles de la app (A-73) y fotos en Asistencia (A-75)

#### Cambiado

- **Asistencia, lista del día (A-75)**: la foto de cada fila es siempre la de referencia del guardia (quién debe estar); ya no se cambia por la de la checada cuando el guardia checa. La foto de la checada aparece como miniatura junto a la hora de entrada y se amplía al tocarla (sin abrir el detalle). Sin foto de referencia se usa la de la checada. Aplica a todos los roles.
- **Notificaciones obligatorias (A-73e)**: al cliente le dice "avisos de tus reportes y novedades" en vez de "avisos de tu turno".
- **Manuales**: Cliente y Supervisor explican las dos fotos de la lista; el Cliente ya no dice que no ve la foto de registro (la ve si está aprobada; lo oculto es el resultado del reconocimiento); la parte común distingue el aviso por rol.
- **Aviso de privacidad (A-68/A-75)**: la sección 6 del texto que ven los guardias en la app (`avisoPrivacidad.ts`) decía que los clientes nunca ven ubicación, retardos ni faltas; ahora dice lo que realmente ven (nombre y correo, foto de referencia, horario, horas de checada con retardos y faltas confirmadas, foto y ubicación de cada checada; no teléfono ni reconocimiento facial). La versión sigue en `borrador-0` (no se pide aceptar de nuevo); el borrador .md y el .docx se regeneraron de ese texto.

#### Añadido

- **Fotos en los reportes del cliente (A-67)**: el cliente puede adjuntar hasta 5 fotos (solo imágenes) al levantar su reporte; las ven él, el supervisor del sitio y el administrador dueño, en miniaturas que se abren en grande. Tabla nueva `reporte_cliente_fotos` (migración `20261111000000_reportes_cliente_fotos`); los reportes anteriores quedan sin fotos. El servidor revisa que sean imágenes de verdad, limita a 5, guarda las fotos en `reportes-cliente/` y las borra si la base falla; al eliminar un cliente, sitio o usuario también se borran sus archivos. El "urgente" ya se entiende cuando el reporte viaja como formulario.
- **Comentarios del cliente en un reporte (A-67)**: también con tope de 5 fotos por comentario (antes 10), en la pantalla y en el servidor; guardia, supervisor y administrador siguen con 10.
- **Manuales**: Cliente (cómo adjuntar fotos y que no se agregan después; comentarios con hasta 5), Supervisor y Administrador (ven las fotos).
- **PLAN**: A-76 pantalla de auditoría (solo lectura; sin fecha).

- **Notificaciones por cuenta en un celular compartido (A-77, D-020)**: el celular recibe los avisos de todas las cuentas que tiene guardadas (acceso rápido), no solo de la última que entró. Si lo usan varias cuentas, la notificación dice "Platinum · para NOMBRE" y "Tienes un aviso nuevo" (no enseña el contenido; las emergencias conservan su título y dicen "para NOMBRE"); al tocarla, si la sesión abierta es de otra cuenta, se cierra y la entrada pide el PIN de la cuenta del aviso (sin PIN, su contraseña) y después abre el aviso. Con una sola cuenta nada cambia. Quitar el perfil del celular, o cerrar sesión sin tenerlo guardado, deja de mandarle avisos ahí; una cuenta sin perfil guardado se suelta sola cuando otra entra en ese celular. Migración `20261112000000_notificaciones_por_cuenta_y_tips`: una fila por celular y cuenta (antes una por celular) y el perfil rápido de cada liga.
- **Tips por notificación (A-78)**: dos a la semana (martes y viernes desde las 10:30, hora del negocio), uno por celular aunque tenga varias cuentas, de una lista fija por rol (guardia, supervisor, administrador, cliente) más tres para todos (`packages/shared/src/constants/tips.ts`). Al tocar la notificación se abre una ventana emergente con la explicación y "Entendido", esté o no abierta la sesión. El envío se reserva en la tabla `tips_enviados` para que un reinicio no lo repita. Sin pantalla para editar los tips.
- **Manual (parte común)**: notificaciones en un celular compartido y tips; cerrar sesión y los avisos.
- **Instalación obligatoria de la app en celular y tableta (A-70)**: al abrir la página en el navegador de un celular o tableta (cualquier rol, nunca en computadora ni con la app ya abierta como instalada) sale una ventana que no se puede cerrar. Android: botón "Instalar" con la instalación nativa; iPhone (Safari): los pasos de "Compartir → Agregar a pantalla de inicio"; si ya está instalada, "ábrela desde su icono" (con "Ya no la tengo instalada" por si la borró); si el navegador no puede instalar (Chrome en iPhone, Firefox, navegador de WhatsApp, o Android sin el aviso de instalación), instrucciones y "Continuar", que se activa a los 5 segundos y deja la ventana de vuelta cada vez que se abre la página. Va antes de la ventana de notificaciones (una a la vez). Probada con navegadores simulados; falta probar la instalación real en Android e iPhone.
- **Manual (parte común)**: sección "Instalar la app" reescrita con los casos.

#### Corregido

- **Cambios de turno (A-73c)**: la lista "Quién lo cubrirá" solo trae guardias del alcance del supervisor o administrador.
- **Ausencias (A-73b)**, **reportes del cliente (A-73a)** y **rol en la línea del tiempo (A-73)**: ya subidos en la sesión anterior.

Pruebas: nueva "la foto de la fila es la de referencia..." (falla sin el arreglo) y 7 de fotos en reportes del cliente (A-67).

### Sesión 2026-11-10 #49 — Menú de la cuenta en el celular (A-71)

#### Cambiado

- **Barra de arriba del celular (A-71)**: el candado (PIN), la llave (cambiar contraseña) y la flecha de salir pasan a un menú que sale del icono de usuario: nombre y rol, "Acceso rápido (PIN)", "Cambiar contraseña" y, aparte y en rojo, "Cerrar sesión". Se cierra al tocar fuera, con Escape o al cambiar de pantalla. Campanita y "?" siguen afuera; escritorio no cambia.
- **Manual**: la parte común y la de Guardia describen el nuevo menú.
- **Manual del Supervisor (A-44)**: 24 secciones por tarea (tablero, asistencia del día, enviar a cubrir, retardo y falta, ficha del guardia, rostros e incidencias, cambios de turno, casos de cobertura, calendario y solicitudes, horas extra, ausencias, emergencias, reportes, quejas, reportes de asistencia y horarios, clientes y sitios, turnos, grupos, usuarios y privacidad, qué no puede hacer y a quién pedirlo). Los textos salen de leer el código, no de suposiciones. El PDF `npm run manual` ahora genera también el del Supervisor. 6 capturas nuevas pendientes (S01-S06).

- **Menú de la cuenta (A-72)**: el encabezado ahora es un perfil: círculo con las iniciales a la izquierda; nombre, rol y estado alineados a la derecha; punto verde y "En línea" (gris y "Sin conexión" sin internet, con el aviso del navegador). Fondo suave de la marca.
- **Índice de Ayuda (A-72)**: tocar una sección dejaba la pantalla más abajo del título porque el índice se cerraba mientras se calculaba el desplazamiento. Ahora se cierra primero y luego se desplaza. Comprobado con 111 secciones de los manuales (guardia y supervisor en celular, administrador en escritorio).

- **Manual del Administrador (A-44)**: 22 secciones con lo que solo hace el administrador (usuarios, contraseñas y bloqueos, celulares guardados, eliminar definitivamente vs dar de baja, eliminar asignación, rostros, acceso del cliente, avisos de reportes, ausencias, solicitudes de cobertura, revertir decisiones, avisos y emergencias que le llegan, super administrador y carteras, y lo que la app todavía no tiene). Textos sacados del código por tres lecturas. 8 capturas nuevas pendientes (A01-A08).
- **Manual del Cliente (A-44)**: 12 secciones (primer acceso, las cinco pestañas, Inicio, Guardias, Asistencia, Reportes y cómo comentar, Reportar algo del servicio, avisos, dos accesos por empresa, mi cuenta y qué hacer si algo sale mal). Con esto **los cinco manuales tienen su texto**; faltan las 47 capturas (A-74). El PDF `npm run manual` genera también el del Cliente. Al leer el código aparecieron varios detalles de la app que quedaron anotados en **A-73** (entre ellos, la lista de Reportes del cliente sale vacía).
- **Capturas por carpeta (A-74)**: las imágenes del manual van en `docs/manual/capturas/<manual>/` (la letra del ID dice la carpeta). Nuevo `npm run manual:capturas`: muestra hechas, faltantes, pesadas, mal nombradas o en carpeta equivocada. En Ayuda, el administrador ve el nombre del archivo en cada recuadro pendiente. Probado con imágenes de prueba (ya borradas) en la app y en el PDF. Plan completo en el PLAN (A-74); **A-73** guarda los detalles de la app que el usuario irá pasando.
- **Recuadros del manual**: una etiqueta en negritas al inicio (`> **IMPORTANTE:** texto`) ahora decide el tipo y se quita del texto, así no sale repetida. Igual en la pantalla de Ayuda y en el PDF.

#### Cambiado

- **Línea del tiempo del reporte (A-73a2)**: cada entrada dice el rol de quien la escribió, "Nombre (Cliente)", "(Supervisor)", "(Guardia)" o "(Administrador)". Antes el primer evento decía siempre "(Guardia)", aunque lo hubiera levantado un supervisor. El servidor ahora manda el rol de quien levantó el reporte y de cada seguimiento. Al **cliente** el formulario le sale como comentario ("Agregar un comentario", "Escribe tu comentario o un dato adicional", "Agregar fotos como evidencia (opcional)", "Enviar comentario", "Comentario enviado"); guardia, supervisor y administrador siguen con "Agregar seguimiento". Manuales de Cliente, Supervisor y Guardia al día. Prueba nueva en `reportes.test.ts`.

#### Corregido

- **Cambios de turno: "quién lo cubrirá" solo con guardias del alcance (A-73c)**: la lista traía a todos los guardias activos del sistema (el servidor ya rechazaba al elegir uno ajeno, pero la lista mostraba sus nombres y daba error). Ahora supervisor y administrador eligen al guardia y a quien lo cubre solo entre los de su alcance; el super administrador ve a todos. Para un guardia de otro supervisor, se manda una solicitud de cobertura. Prueba nueva en `cambios.test.ts` (comprobado que falla sin el arreglo).
- **Ausencias: cada administrador solo ve y toca lo de su cartera (A-73b, A-66)**: la lista del administrador traía las ausencias de todo el sistema (con motivo y comprobante médico) y registrar, aprobar, rechazar o cancelar no validaban de quién era el guardia. Ahora la lista, registrar, la vista previa, aprobar, rechazar y cancelar se limitan a los guardias de su cartera; fuera de ella responden "no encontrada". El super administrador sigue viendo todo. Prueba nueva en `ausencias.test.ts` (comprobado que falla sin el arreglo).
- **Lista "Reportes" del cliente (A-73a)**: salía vacía porque la pantalla le pedía al servidor "solo los que yo creé" y el cliente no crea reportes de guardia. Ahora ese filtro es solo de la pestaña "Mis reportes" del guardia; al cliente el servidor ya lo limita a su empresa. Prueba nueva en `reportes.test.ts`.

#### Plan

- **A-71** hecha, en el servidor. **A-72** hecha en local. **A-44** en progreso: falta Cliente.

### Sesión 2026-11-10 #48 — Manual de usuario (A-44) y tareas nuevas

#### Añadido

- **Manual del Guardia (A-44)**: parte común (instalar, notificaciones, entrar, PIN, campanita, aviso de privacidad) y todo lo del guardia por tareas (checador, comida, salida, horas extra, sin señal, SOS, sitios, reportes, ausencias, cambios de turno), con los textos exactos de la app. El texto vive en `docs/manual/*.md` (fuente única). Las capturas faltantes aparecen como recuadros de "Captura pendiente"; lista en `docs/manual/capturas/PENDIENTES.md` (27).
- **Ayuda dentro de la app (A-69)**: icono "?" junto a la campanita en el celular (y enlace "Ayuda" en la barra lateral en escritorio) que abre el manual del rol: Parte común y el suyo; el administrador ve todos. Índice plegable, tablas como tarjetas en el celular, recuadros de color. Se empaqueta con la app (se lee sin conexión) y se carga solo al abrirla (83 KB). Si el manual del rol aún no existe, lo avisa y muestra la parte común.
- **PDF solo en local**: `npm run manual` genera `docs/manual/pdf/manual-guardia.pdf` con el estilo de los reportes (portada, índice, encabezado y pie) usando Edge sin ventana. No se sube a git ni se publica en el dominio.
- `marked` (convierte el texto del manual a página) como dependencia de la web.

#### Corregido

- **Ayuda salía vacía en el servidor (A-69)**: la imagen Docker de la web ignoraba `docs/` y no copiaba `docs/manual`, así que la compilación no encontraba el manual. `.dockerignore` deja pasar `docs/manual` (y excluye `docs/manual/pdf`) y `deploy/Dockerfile.web` lo copia. Commit `64cfa08`.

#### Plan

- **A-69** hecha, en el servidor y probada por el usuario; nueva tarea pendiente **A-70** (instalación obligatoria de la app en celular, con ventana de instalación en Android y pasos en iPhone). A-44 en progreso: faltan Supervisor, Administrador y Cliente.

### Sesión 2026-11-09 #47 — Barra lateral estable y ordenar pendientes

#### Añadido

- **Aviso de privacidad por el uso del rostro (A-68, D-026)**: a todo guardia que checa le sale una ventana con un resumen y el aviso completo; marca una casilla y acepta. Sin aceptar, el Checador queda bloqueado y el servidor rechaza checar, verificar el rostro y registrarlo. Se guarda la versión, la fecha del servidor, la IP y el dispositivo, y queda en auditoría. Si el texto cambia, se le muestra de nuevo sin bloquearle el checador. Al guardia y a su admin les llega un aviso mientras falte (se marca atendido al aceptar). Admin y supervisor tienen la pantalla **Privacidad** con quién aceptó y quién falta (por cartera), y el texto vigente. Texto en borrador, con los datos pendientes entre corchetes, en `docs/AVISO_PRIVACIDAD_BORRADOR.md` para el abogado. Migración 20261109000000 (tabla `aceptaciones_aviso_privacidad`). 20 pruebas nuevas (568 en total).

#### Corregido

- **Aviso "Entra más rápido" (A-40)**: desaparece en cuanto se crea el PIN (antes se quedaba hasta recargar). "Ahora no" ahora solo dura hasta cerrar sesión (antes se recordaba para siempre): quien siga sin PIN lo vuelve a ver al entrar.
- **Botón SOS (A-60)**: la ventana "Alerta enviada" ya se puede cerrar, con una X o tocando fuera; cerrar no cancela la alerta. Mientras siga activa queda una franja roja "Alerta activa · Ver estado" para volver a abrirla. La ventana se abre sola al enviar y cuando alguien recibe la alerta; al recargar con una alerta activa no se abre a pantalla completa.
- **Checador sin aceptar el aviso de privacidad (A-68)**: el botón "Registrar mi rostro" sale deshabilitado hasta que acepte (antes no hacía nada) y el aviso dice "Lo necesitas para poder registrarte o checar".
- **Barra lateral de escritorio**: al abrir un modal con la página bajada, la barra se despegaba y dejaba un hueco en blanco abajo. Ahora va fija a la pantalla (`fixed`) y el contenido deja su espacio; en celular no cambia nada.

#### Cambiado

- Decisiones y pendientes ordenados: A-42 pospuesta, A-61 pasa a pantalla de monitoreo del C2 (por definir), D-020 reabierta, D-022 cerrada, D-001, D-024 y D-025 aceptadas; nuevas A-67 (fotos en reportes del cliente) y A-68 (aviso de privacidad del rostro), pendientes.

### Sesión 2026-11-05 #46 — Reportes del cliente (A-59)

#### Añadido

- **El cliente ya puede reportar**: en su menú, **Reportar**, levanta un reporte **sobre el servicio** o **sobre un guardia concreto** (elige el sitio y, si es sobre un guardia, a quién de los de ese sitio). Puede marcarlo **urgente**. Ve en su pantalla el estado (Abierto, En revisión, Resuelto) y la respuesta de quien lo resolvió.
- **Quién lo recibe**: el supervisor del sitio; si el sitio no tiene supervisor, el administrador dueño del cliente. Si es **urgente**, ambos al momento y con alerta urgente en el celular. Si no hay nadie asignado, el super admin. **El guardia nunca se entera**: no tiene acceso a la pantalla ni recibe avisos, aunque el reporte sea sobre él.
- **Quién los ve**: el cliente, los de su empresa; el supervisor, los de sus sitios; el admin, los de sus clientes (cartera, A-65); el super admin, todos. Los demás no existen para él.
- **Atenderlos** (menú **Quejas** de supervisor y admin): **Tomar a revisión** o **Resolver**; resolver exige escribir qué se hizo, que es lo que lee el cliente y le llega como aviso. El aviso del equipo se pone verde con "Atendido por X" (A-54) y viaja con la cartera (A-65). Queda en la auditoría.
- Tabla `reportes_cliente` (migración `20261105000000_reportes_cliente`); el borrado definitivo de un usuario, sitio o cliente también borra sus reportes del cliente.

#### Corregido

- `npm run lint` fallaba por variables propias de k6 en el script de la prueba de carga (A-62).

#### Pendiente

- Probar con un usuario cliente real en pantalla (celular y escritorio) y con supervisor y admin del mismo cliente; no se verificó visualmente.
- Sin fotos en el reporte del cliente (v1 solo texto). Si hacen falta, se agregan igual que en los reportes de guardias.

### Sesión 2026-11-04 #45 — Super admin y carteras, fase 2 (A-66)

#### Añadido

- **Todo lo demás filtra por cartera**: un admin (que no es super admin) ve en **asistencia, tablero, calendario de cobertura, bitácora, medidas, informes y reportes de asistencia, horarios en PDF, horas extra, ausencias, cambios de turno, casos y coberturas** solo los sitios de sus clientes y sus guardias (más quienes estén asignados a esos sitios). Se hizo ampliando el alcance que ya usaban los supervisores, así que todas esas pantallas lo respetan igual, también al capturar, aprobar o cancelar.
- **Reportes de servicio**: un admin ve y crea reportes solo en los sitios de sus clientes; un supervisor, los de los clientes de su admin. El super admin ve todos.
- **Solicitudes de cobertura**: un admin ve y cancela solo las de los sitios de sus clientes.
- **Avisos de reportes nuevos y comentarios**: llegan al supervisor del sitio y al admin dueño del cliente (antes llegaban a todos los admin y supervisores).
- Sin migración nueva.

#### Pendiente

- Probar con dos admin en pantalla: que el admin B no vea asistencia, reportes ni informes de los guardias del admin A.
- Un guardia de otro admin no se puede mandar a cubrir un sitio si no está asignado a un sitio de ese admin (limitación a propósito: cada quien opera con lo suyo; el super admin sí puede).

### Sesión 2026-11-04 #44 — Super admin y carteras, fase 1 (A-64, A-65)

#### Añadido

- **Super admin**: una marca en la cuenta (no un rol que se pueda asignar) que se pone solo con un comando en el servidor (`npm run db:superadmin -w @platinum/api -- correo`; en Docker `docker compose exec api npx tsx prisma/superadmin.ts correo`). Controla todo y a todos; nadie más puede editar, reiniciar, dar de baja ni eliminar su cuenta. En una instalación nueva, el primer admin del seed lo es.
- **Carteras**: cada usuario, cliente (con sus sitios) y grupo guarda qué admin lo creó. Un admin ve y administra solo lo suyo, **no ve a otros admin**, y un supervisor ve la cartera de su admin. Solo el super admin crea o cambia administradores. Aplica a usuarios, clientes, sitios (asignar guardias, turnos y supervisor), grupos, listas para elegir guardias y supervisores, celulares de acceso rápido y borrado definitivo. Lo que no tiene dueño queda **"Sin asignar"** y solo lo ve el super admin; los sitios siguen funcionando igual.
- **Carteras (super admin)**: pantalla con lo que tiene cada admin y lo sin asignar; **pasar la cartera** de un admin (activo, de baja o sin asignar) a un admin activo, completa o eligiendo elementos, con la cadena (al pasar un supervisor, sus guardias y los clientes con sus sitios que supervisa; al pasar un cliente, sus accesos). Se hace completo o no se hace, queda en la auditoría y se avisa a ambos admin. Al dar de baja a un admin, antes se abre este asistente; lo que no se pase queda sin asignar. Filtros "Administrador" y columna en Usuarios y Clientes.
- **Avisos pendientes viajan con la cartera**: los avisos que seguían sin atender de lo que se pasa (rostros, incidencias, bitácora, checadas, cambios de turno, horas extra, casos, solicitudes de cobertura y ausencias) pasan al admin nuevo.
- **Avisos a admin solo al dueño**: lo que antes llegaba a "todos los admin" (sitio sin supervisor, ausencias, cambios, horas extra, solicitudes, recordatorios de más de 24 h) ahora llega al dueño del guardia o del cliente del sitio.
- **Emergencias**: la alerta llega al supervisor del sitio, a su admin y a los admin dueños del guardia y del cliente; de un supervisor, a su admin; de un admin, a sus supervisores y al super admin. Sin nadie asignado, al super admin. Solo quienes la recibieron la ven y la atienden (el super admin las ve todas); si pasan 60 s sin respuesta se repite a los mismos y también al super admin. Se guarda a quiénes se avisó.
- Migraciones `20261104000000_super_admin_carteras` y `20261104010000_emergencias_destinatarios`.

#### Cambiado

- Los avisos de **"Retardos seguidos" y "Salidas anticipadas seguidas"** ahora van ligados a su checada (A-64): se ponen verdes con "Atendido por X" al atenderse y viajan con la cartera.

#### Pendiente

- **Al desplegar hay que correr el comando del super admin** justo después de `db:deploy`: mientras no exista, todo está "sin asignar" y ningún admin normal verá datos.
- Fase 2 (A-66): asistencia, tablero, calendario, bitácora, reportes, informes, horas extra, ausencias, cambios de turno, solicitudes y casos de cobertura todavía no filtran por cartera; los avisos de reportes nuevos siguen llegando a todos los admin y supervisores.
- No probado con dos admin reales en pantalla ni con una base grande.

### Sesión 2026-11-04 #44 — Prueba de carga preparada (A-62)

#### Añadido

- **Copia aparte para la prueba** (`deploy/carga/docker-compose.yml`, proyecto `platinum-carga`): su propio MySQL, red y volúmenes, con tope de 4 núcleos por contenedor; no toca producción y se borra con `down -v`.
- **Datos ficticios** (`apps/api/prisma/carga.ts`): 5 admin, 30 supervisores, 240 guardias, 25 usuarios de cliente, 5 clientes y 30 sitios; se niega a correr si la base no se llama `platinum_carga`.
- **Guion k6** (`deploy/carga/k6/escenario.js`): hasta 300 usuarios simultáneos por escalones (25 a 300), se detiene sola con más de 10 % de fallos, y mide inicio de sesión y las consultas principales por separado. Guía y límites de lo que no simula en [docs/PRUEBA_CARGA.md](docs/PRUEBA_CARGA.md).

#### Pendiente

- Correrla en el servidor y entregar el reporte (dónde se satura y qué lo limita).

### Sesión 2026-11-03 #43 — Teléfonos, marcador y sirena de la alerta (A-63, completa A-60)

#### Añadido

- **Teléfono de contacto obligatorio** al crear o editar guardias y supervisores (puede ser el compartido de la empresa; el admin no lo necesita) y **teléfono personal opcional**. En la lista de usuarios, los guardias y supervisores sin teléfono salen con "Sin teléfono" para completarlos. Los que ya existían no se bloquean hasta que se editen.
- **"Llamar a Juan (personal / empresa)"** en la alerta del supervisor y admin y en Emergencias: marca el número personal si lo tiene y si no el de contacto, y dice cuál es.
- **Pantalla del guardia**: "Abrir marcador (911)" y "Llamar a (su supervisor del sitio)", con la nota "Se abrirá tu teléfono: presiona el botón verde para llamar". Solo se muestran en celulares.
- **Sirena** para quien recibe la alerta (admin y supervisor): suena mientras nadie la reciba y se repite si se escala; el guardia que la lanza no escucha nada. El primer toque en la app desbloquea el audio; si el navegador lo bloquea, la alerta lo avisa. Botón **"Probar sonido"** en Asistencia → Emergencias.
- Migración `20261103040000_telefono_personal` (columna `telefono_personal` en `usuarios`).

#### Pendiente

- Con la app cerrada o el celular bloqueado el sonido lo decide el celular (tono de notificación): pedir a supervisores y admin que dejen las notificaciones de Platinum con sonido alto y fuera de "No molestar".
- Modo simulacro (A-60) y prueba de rendimiento (A-62, mañana).

### Sesión 2026-11-03 #42 — Botón de pánico (A-60)

#### Añadido

- **Botón SOS** flotante rojo en todas las pantallas de guardia, supervisor y admin (el cliente no lo tiene). **Se mantiene presionado 2 segundos** (anillo que se llena) para evitar toques accidentales; al completarse la alerta sale **al instante, sin preguntar nada**, con ubicación (si el GPS responde en 1.5 s), hora del servidor, sitio y batería. Un doble toque no duplica la alerta; si no hay internet se ofrece reintentar y llamar al 911.
- **A quién le llega**: si la lanza un guardia, a su supervisor del sitio y a los admin; si la lanza un supervisor o admin, a los demás supervisores y admin. Aviso de campanita (tipo nuevo "Emergencia") y **push urgente** (vibra largo, no se descarta solo y vuelve a sonar).
- **Alerta a pantalla completa** para supervisor y admin sobre cualquier pantalla (se consulta cada 8 s) mientras nadie la haya recibido: "Voy en camino", Llamar, Ver mapa. Quien la recibe queda registrado y al guardia se le avisa.
- **Escalado**: si en 60 s nadie la recibe, la alerta se repite a todos los supervisores y admin, y se sigue repitiendo cada minuto hasta que alguien la reciba. Queda en la auditoría.
- **Lo que ve el guardia**: pantalla de estado ("Alerta enviada" / "X recibió tu alerta y va en camino"), tipo opcional (Agresión o robo, Intruso, Emergencia médica, Incendio, Otro), "Llamar al 911" y **"Fue sin querer"** (cierra como falsa alarma y avisa a quienes la recibieron).
- **Asistencia → Emergencias**: activas y todas, con ver mapa, llamar, "Voy en camino" y "Atender y cerrar" con resultado (atendida, falsa alarma, otro con texto). Los avisos se actualizan al atenderse (A-54).
- API: `POST /api/emergencias`, `GET /api/emergencias/mia`, `POST /api/emergencias/:id/tipo` y `/cancelar` (guardia, supervisor y admin, solo la suya), `GET /api/emergencias`, `POST /api/emergencias/:id/acusar` y `/cerrar` (supervisor y admin). Migración `20261103030000_emergencias` (tabla `emergencias` y tipo de aviso `emergencia`).

#### Pendiente

- "Llamar a mi supervisor" en la pantalla del guardia (hoy llama al 911; falta mostrar el teléfono del supervisor) y modo simulacro.
- Probarlo en el celular con push real. Necesita internet: no sustituye al radio ni al 911. Conexión con el C2: A-61, esperando los datos del jefe.

### Sesión 2026-11-03 #41 — Ausencias justificadas por adelantado (A-43, AS4-03)

#### Añadido

- **Ausencias justificadas**: vacaciones, incapacidad médica, cita o consulta médica, permiso u otro, con rango de fechas (máximo 180 días, también pasadas). **El admin las registra** (quedan aprobadas) **o las aprueba**; **el guardia pide la suya** ("Mis ausencias", nuevo botón del menú del guardia) y **el supervisor la de un guardia suyo** (Asistencia → Ausencias); ambas esperan al admin, que aprueba o rechaza con motivo de lista. Se puede cancelar: una pendiente, quien la pidió o el admin; una aprobada que aún no empieza, solo el admin.
- **Comprobante**: foto obligatoria en incapacidad y cita médica; opcional en permiso y otro; vacaciones no la pide. Permiso y otro piden motivo. Se ve desde la solicitud.
- **Efectos al aprobar**: durante la ausencia no se generan "No se presentó" ni "Falta" ni avisos a los supervisores; las faltas y "No se presentó" ya marcados en esos días **se justifican solos** (el admin lo ve antes de guardar); el guardia, quien la pidió y los supervisores del guardia reciben aviso (el sitio puede quedar sin cubrir y sigue viéndose como hueco en el calendario); queda en la bitácora del guardia (tipo "Ausencia justificada") y en la auditoría.
- **Reporte de asistencia**: los días de ausencia salen como "Ausencia justificada" (con su tipo), separados de las faltas; no cuentan como falta ni como días programados y el resumen suma "Días de ausencia justificada".
- API: `GET/POST /api/ausencias`, `GET /api/ausencias/vista-previa`, `POST /api/ausencias/:id/resolver` (solo admin) y `/:id/cancelar`. Los avisos se actualizan al resolverse (A-54). Migración `20261103020000_ausencias` (tabla `ausencias` y tipo de bitácora `ausencia`).

#### Pendiente

- Probarlo con un guardia, un supervisor y el admin. El cliente ve a ese guardia como "Descansa hoy" (no se le dice el motivo).

### Sesión 2026-11-03 #40 — Solicitudes de cobertura (A-39, completa A-26)

#### Añadido

- **Solicitudes de cobertura**: al mandar a casa a un guardia, quedar el sitio solo y elegir "Necesito un guardia de otro supervisor", se crea una **solicitud guardada** (sitio, quién la pidió, guardia, día, motivo y estado) y se avisa a los admin. Pantalla **Asistencia → Solicitudes de cobertura**: el admin ve todas (con "Elegir quién cubre", que abre el calendario del sitio en ese día); el supervisor, solo las suyas. Las pendientes salen primero.
- **Se cierran solas** al asignar una cobertura en ese sitio (de ese día o del anterior, por si quedó solo la noche antes), con "Ana cubre el 4 nov", y se avisa a quien la pidió. También funciona cuando la cobertura sale de un plan de caso de cobertura o de un cambio de turno.
- **Cancelar**: quien la pidió (o el admin) la cancela con motivo de lista ("Ya no se necesita", "Lo resolví con uno de mis guardias", "Se pidió por error", otro con texto); se avisa a la otra parte. Queda en la auditoría.
- **Recordatorios**: si una solicitud lleva 2 h sin atenderse se le recuerda a los admin, y cada 4 h mientras siga pendiente. Los avisos se actualizan al atenderse o cancelarse (A-54).
- API: `GET /api/solicitudes-cobertura`, `POST /api/solicitudes-cobertura/:id/cancelar`. Migración `20261103010000_solicitudes_cobertura`.

#### Cambiado

- Pedir un guardia de otro supervisor ya no manda solo un aviso: crea la solicitud, y esa es la que avisa al admin.

### Sesión 2026-11-03 #39 — Avisos que se actualizan al atenderse, completo (A-54)

#### Añadido

- Los avisos que faltaban ahora también se actualizan al atenderse (verde, "por X · resultado", leído para todos): **cambios de turno** (Aprobado, Rechazado o Cancelado), **horas extra** (Aprobadas o Rechazadas), **casos de cobertura** (Plan definido; si el supervisor cancela el plan vuelve a quedar por atender) y **retardos, salidas anticipadas y comida fuera** (al justificarlos, aceptar el retardo o mandar al guardia a casa). Si el admin revierte una decisión, esos avisos se reabren. Sin migración nueva (usa la de A-54).

#### Pendiente

- Los avisos de "Retardos seguidos" (patrón) no se amarran a una decisión y se quedan como están.

### Sesión 2026-11-03 #38 — Portal del cliente: sus guardias (A-38)

#### Añadido

- **"Guardias"** en el menú del cliente: los guardias asignados a los sitios de su empresa (vigentes, próximos y los que cubren desde otro sitio), con foto aprobada, nombre, horario y cómo están hoy: En servicio, Por llegar, Aún sin entrada, Turno cumplido o Descansa hoy. Etiquetas "Nuevo" (asignado en los últimos 14 días) y "Cobertura". Sin correo, teléfono, retardos, faltas ni datos de rostro. Se actualiza cada minuto. `GET /api/sitios/del-cliente` (solo rol cliente).
- **Avisos al cliente** cuando asignan un guardia o grupo a uno de sus sitios, cambia su horario o fecha de término, o lo quitan o cancelan la asignación; llevan a la pantalla de Guardias y suman en su burbuja del menú. Sin migración.

- **Aviso al cliente cuando alguien cubre en su sitio** (A-38): "Ana cubrirá en POETAS el 23 oct. Si tienes dudas, consulta con tu supervisor." y, si se cancela, "Cambió quién cubre". En neutro: sin motivo ni a quién sustituye. No se avisa cuando el guardia asignado no llega y aún no hay quien cubra (solo cuando hay solución). Aplica también a los casos de cobertura resueltos con un plan, porque usan la misma cobertura.

#### Pendiente

- Probar con una cuenta de cliente.

### Sesión 2026-11-03 #37 — Decisión definitiva y fotos del guardia (A-52, A-53)

#### Cambiado

- Tras confirmar o justificar una falta (o decidir un retardo) ya **no salen "Justificar" ni "Confirmar falta"** (A-52). El servidor también lo rechaza (409). Solo el **admin** ve "Revertir decisión", con motivo de lista (se decidió por error, hay información nueva, otro con texto): quita la decisión y el evento vuelve a quedar sin atender; queda una nota en el evento y el registro en la auditoría. No se revierte lo que cerró el sistema ("No se presentó" superado) ni mandar a casa (la jornada ya se cerró). Una medida disciplinaria ya aplicada se queda en el historial. `POST /api/bitacora/eventos/:id/revertir`.
- **Fotos del guardia** (A-53): la ficha y la lista del día traen la foto de su registro vigente; el **portal del cliente** muestra solo la foto **aprobada** de sus guardias (sin datos biométricos). Cuando una foto no carga porque su enlace firmado caducó (60 min), la app vuelve a pedir los datos para traer enlaces nuevos; si el archivo ya no existe (p. ej. la miniatura rota de un aviso) se muestra una silueta neutra en lugar de la imagen rota.

- **Avisos que se actualizan al atenderse** (A-54): cuando alguien aprueba o rechaza un rostro, revisa una incidencia de rostro, o justifica / confirma / decide una falta (o un "No se presentó"), los avisos de esa cosa se marcan **leídos para todos** (baja el contador de la campanita) y se ven en verde con "Aprobado · por Luis · hace 2 h" en lugar de "pendiente de revisión". Si el admin revierte la decisión, el aviso vuelve a quedar por atender. Un "No se presentó" que se cierra solo queda como "Cerrado solo". Migración `20261103000000_avisos_atendidos` (el aviso guarda a qué cosa pertenece y quién, cuándo y con qué resultado se atendió).

- **Burbujas rojas con número** (A-57): cada botón del menú (celular y escritorio) muestra cuántos avisos sin leer tiene su sección, según la pantalla a la que lleva cada aviso (Reportes, Asistencia, Checador…); "Más" suma lo que queda escondido y cada opción dentro de "Más" lleva su número. Usan la misma consulta de la campanita, así que coinciden y bajan cuando algo se atiende.
- **Burbuja en las tarjetas de acceso rápido** (A-58): en la pantalla de entrada cada tarjeta muestra, sobre sus iniciales, cuántos avisos sin leer tiene esa cuenta, aunque no haya sesión. Se consulta con la clave del celular (no con el correo) y solo devuelve el número; se actualiza cada minuto. Una tarjeta que el servidor ya no reconoce (la quitó el admin) se limpia sola. `POST /api/auth/perfiles/pendientes`. Sin migración.

- **Horario de guardias en PDF** (A-55): botón "Horarios (PDF)" en Asistencia y "Horario" en la ficha de cada guardia, solo para supervisor y admin (el guardia no lo baja: el horario válido es el de la app). Se elige el rango (atajos "Esta semana", "Próxima semana", "Este mes"; máximo 62 días) y de quién: todos sus guardias, un sitio o guardias concretos (el supervisor, solo los suyos). Una tabla por guardia con fecha, sitio, horario, descansos y coberturas, tomada de los mismos turnos del calendario. Lleva la fecha y hora de generación y la leyenda "Horario vigente al… El horario válido siempre es el de la app"; en celular se puede compartir (por ejemplo, por WhatsApp). Queda en la auditoría. `GET /api/horarios/pdf`. Sin migración.

#### Pendiente

- A-54 todavía no cubre cambios de turno, horas extra, casos de cobertura ni los avisos de retardo.

### Sesión 2026-11-02 #36 — Perfiles rápidos para todos los roles (A-40)

#### Cambiado

- El perfil rápido y el PIN de 4 dígitos ya no son solo de guardias: aplican a **todos los roles**. El guardia se guarda solo al entrar con contraseña, como antes.
- **Admin, supervisor y cliente deciden**: al entrar con contraseña sale "¿Guardar tu perfil en este celular?" con el aviso de hacerlo solo en un celular personal (quien tenga el teléfono y el PIN podría entrar a la cuenta). "Sí" lo guarda; "No, solo esta vez" no guarda nada y se les vuelve a preguntar la próxima vez que entren con contraseña. También pueden guardarlo desde Acceso rápido, con la misma advertencia.
- Las tarjetas de la pantalla de entrada muestran el rol debajo del nombre (salvo guardias), por si el celular se comparte.
- Acceso rápido, el aviso "Entra más rápido" y el candado del menú están disponibles para todos. En Usuarios, el admin ve el botón "Celulares" en cualquier usuario (el supervisor sigue sin verlo).
- API: `POST /api/auth/dispositivos` (guardar este celular, con sesión); `POST /api/auth/login` devuelve `ofrecerPerfil: true` cuando la app debe preguntar. Sin migración nueva.

### Sesión 2026-10-30 #35 — Perfiles rápidos y PIN para guardias (A-40)

#### Añadido

- **Perfiles rápidos**: al entrar con correo y contraseña, un guardia queda guardado en ese celular sin preguntarle. La pantalla de entrada muestra tarjetas con sus iniciales y nombre completo; tocar una pide el PIN de 4 dígitos (teclado numérico), o la contraseña si no tiene PIN. "Usar otro perfil" abre el formulario de siempre. Cerrar sesión no borra la tarjeta; el menú `⋮` de la tarjeta la quita ("Quitar de este dispositivo", también en el servidor).
- **PIN** de 4 dígitos por celular, opcional: se crea o cambia en "Acceso rápido" (pide la contraseña) y un aviso en pantalla lo ofrece una vez ("Ahora no" lo oculta). 5 PIN incorrectos bloquean la tarjeta hasta entrar con la contraseña. El PIN solo sirve con la clave propia de ese celular (el servidor guarda solo su hash).
- Solo guardias. Admin, supervisor y cliente entran siempre con contraseña.
- **Admin**: en Usuarios, el botón "Celulares" de cada guardia lista sus celulares y permite quitar uno o todos (queda en la auditoría). El supervisor no lo ve.
- Se quitan solos todos los perfiles rápidos cuando el usuario se da de baja o el admin le genera una contraseña temporal.
- API: `POST /api/auth/perfil-rapido`, `POST /api/auth/perfil-rapido/quitar`, `GET/DELETE /api/auth/dispositivos`, `PUT/DELETE /api/auth/dispositivos/:id/pin`, y para el admin `GET/DELETE /api/auth/usuarios/:id/dispositivos`. `POST /api/auth/login` devuelve `dispositivo` en el login de un guardia. Migración `20261030040000_dispositivos_usuario`.

#### Pendiente

- Probar en el celular (no se vieron las pantallas en un navegador). El PIN usa 4 dígitos por decisión del usuario: la protección es la clave del celular y el bloqueo a los 5 intentos.

### Sesión 2026-10-30 #34 — Faltas por revisar y lentes menos estrictos (A-50, A-51)

#### Añadido

- **Recordatorios de incidencias sin atender** (A-51): a las 8:00 y a las 14:00 (zona del negocio) cada supervisor recibe un solo aviso con el total de incidencias de asistencia que nadie ha justificado ni decidido, hasta que las atienda. Con más de 24 h sin atender también se avisa a los admin (una vez al día). Al generarse la falta, el supervisor recibe "Falta por revisar".

#### Cambiado

- Una falta sin revisar **ya no cuenta** como falta (A-51): ni en el resumen del guardia ni en el reporte, donde el día sale como "Por revisar" (con su cifra aparte). Solo cuenta al confirmarla; si se justifica, no cuenta. "No se presentó" es un aviso y no suma por sí mismo.
- **Lentes** (A-50): detectarlos ya no bloquea el checador ni el registro de rostro. Se recomienda quitárselos, pero se deja continuar; no se pide parpadear (se sortean giros u otros gestos) y el servidor acepta un margen un poco más amplio (0.56 en lugar de 0.50 para el titular, 0.66 en lugar de 0.60 para descartarlo). Otro guardia bloquea si queda más cerca o a menos de 0.06 del propio, así el margen extra no deja pasar a un compañero. Se quitó el botón "No traigo lentes". Sin marca visible para el supervisor; la distancia se sigue guardando.

#### Corregido

- Confirmar un "No se presentó" cuyo turno ya tenía su falta creaba una segunda falta: ahora confirma la existente y cierra el aviso. Migración `20261030030000_cerrar_no_se_presento_viejos`: cierra los "No se presentó" anteriores que ya pasaron a falta o cuyo guardia llegó (A-48).

#### Pendiente

- Probar con guardias que usan lentes y ajustar los márgenes con datos reales.
- Seguir con A-38 (portal del cliente con guardias).

### Sesión 2026-10-30 #33 — Óvalo punteado, confirmar falta y salida sin marcar con medida (A-47, A-48, A-49)

#### Añadido

- **Confirmar falta** (A-48): en una falta sin atender, además de "Justificar", el supervisor puede "Confirmar falta" con motivo de lista (no se presentó y no avisó, abandonó el servicio, otro con texto) y una medida disciplinaria opcional. `POST /api/bitacora/eventos/:id/confirmar-falta`. "Dejar la falta" (cuando el guardia llegó tarde) usa la misma ventana, así también queda el motivo. Migración `20261030020000_medidas_disciplinarias` (`bitacora_eventos.decision_motivo`).
- **Historial formal de medidas disciplinarias** (A-48, A-49): tabla `medidas_disciplinarias` (llamada de atención verbal o amonestación por escrito, con origen, motivo y quién la aplicó). Cada medida también queda en la bitácora (tipo `medida_disciplinaria`) y se avisa al guardia. `GET /api/bitacora/guardias/:id/medidas` y tarjeta "Medidas disciplinarias" en el perfil del guardia.
- **Salida sin marcar** (A-49): al cerrar una jornada el motivo es de lista (se le olvidó, falla del teléfono, no pudo marcar, otro con texto) y se puede aplicar una medida. Cuenta como salida sin marcar del guardia; al llegar a 3 en el mes el sistema sugiere una amonestación (aviso al cerrar). La respuesta de `POST /api/asistencia/jornadas/:id/cerrar` ahora trae `salidasSinMarcarMes`.

#### Cambiado

- Óvalo de la cámara **punteado** (verde al centrar) en el checador y en el registro de rostro (A-47). Las dos pantallas usan el mismo componente: si el registro se vio con el estilo viejo (sin fondo oscuro), era la versión anterior guardada en el celular; basta cerrar y abrir la app.
- "No se presentó" también tiene **Confirmar falta**: crea la falta en ese momento (sin esperar las 2 h), la liga al turno para que no se genere otra y cierra el aviso. Es definitiva: si el guardia llega después, la falta confirmada se queda.
- Justificar ahora pide el motivo de una lista (permiso, enfermedad, avisó antes, transporte, otro con texto) en lugar de texto libre (A-48). El cuerpo de `justificar` cambió de `{ motivo }` a `{ categoria, nota }`.
- El aviso "No se presentó" se cierra solo cuando el turno pasa a falta o el guardia llega, y deja de contar aparte (A-48).

#### Pendiente

- Probar en el celular el óvalo punteado y, en escritorio, confirmar falta y cerrar jornada con medida.
- Preguntar si los guardias que usan lentes deben seguir quitándoselos para el checador.

### Sesión 2026-10-30 #32 — Cámara de asistencia: centrado, óvalo y gesto de 15 s (A-36, A-37)

#### Cambiado

- Óvalo más alto y angosto (78 % del alto, proporción 0.72), con borde sólido y grueso, y el exterior en negro semitransparente para que resalte dónde poner la cara. La revisión del encuadre usa el mismo óvalo, así que pide estar un poco más cerca (A-36).
- Proceso de centrado (A-37): el borde del óvalo se pone **verde** cuando la cara queda dentro; con todo bien se pide quedarse quieto 2 s ("No te muevas, mira al frente") y solo entonces aparece el gesto. Antes eran 1 s y arrancaba directo.
- El gesto dura **15 s** (antes 6 s); la barra de tiempo usa el mismo valor.
- Menos mensajes: mientras el encuadre está mal solo sale "Centra tu cara y mira al frente"; el detalle ("Acércate", "Aléjate", "Mira de frente"…) aparece si el problema dura 3 s. Se agrega "Pon tu cara aquí" dentro del óvalo hasta que la cara esté ubicada. El aviso de subir o bajar el teléfono se mantiene.
- Instrucciones un poco más grandes: texto del panel de `text-sm` a `text-base`, tarjeta del gesto más ancha con `text-2xl`, avisos del teléfono y "¡Listo!" en `text-lg` (A-36).

#### Pendiente

- Probar con guardias reales, sobre todo los que batallan: si el encuadre resulta estricto, se ajustan los topes de `evaluarEncuadre` (0.55 a 1.05 de la altura del óvalo) y `ESTABLE_MS`.
- No se verificó visualmente (la cámara necesita un celular real).

### Sesión 2026-10-30 #31 — Etiqueta de Asistencia, fines de semana, motivo obligatorio y cambiar o cancelar el plan (A-33 a A-35, A-45, A-46)

#### Añadido

- Motivo obligatorio (A-35). El guardia que toca "No puedo quedarme" elige un motivo de una lista (otro compromiso, salud, cansancio, no tengo cómo regresar, urgencia familiar u otro) y con "otro" debe explicarlo; el supervisor, al dejar el plan de un caso de cobertura, elige el suyo (relevo no llegó, falta de personal, necesidad del cliente, emergencia u otro). Sin motivo el servidor responde 400. El motivo queda en el caso, en la bitácora del guardia, en la auditoría (`casos_cobertura.no_puede_quedarse`) y en los avisos a ambos.
- Cuando el guardia dice que no puede quedarse, el supervisor recibe "No puede quedarse: elige quién cubre" con el motivo; en Casos de cobertura el caso muestra el motivo y el plan se abre ya en "Mando a otro guardia". Solo se puede avisar una vez y no si el plan ya está dejado (409).
- Migración `20261030000000_motivos_cobertura`: `casos_cobertura.motivo` y `horas_extra.no_puede_en / no_puede_motivo / no_puede_nota`.

- Cancelar o cambiar un plan de cobertura ya confirmado (A-45), solo mientras el guardia sigue con sus horas extra abiertas. `POST /api/casos-cobertura/:entradaId/cancelar` (motivo obligatorio: el relevo ya llegó, me equivoqué, cambió la situación u otro) y `POST /api/casos-cobertura/:entradaId/cambiar` (mismo cuerpo que resolver, con el motivo del cambio). Se deshace lo que creó el plan: se cancelan sus coberturas (avisando a quienes las tenían), se quitan los descansos en pausa y el caso vuelve a "Sin decidir"; el guardia recibe "Plan cancelado: quédate en tu puesto". Queda en la bitácora y la auditoría (`casos_cobertura.cancelar` / `.cambiar`). En Casos de cobertura, los casos confirmados muestran "Cambiar plan" y "Cancelar plan". Migración `20261030010000_plan_coberturas` (`casos_cobertura.coberturas_ids`); los planes anteriores a ella solo deshacen la primera cobertura y los descansos.
- Nota opcional al quedarse (A-46): en "¿Sigues en turno?" el guardia puede escribir algo para su supervisor (p. ej. "no puedo quedarme mucho tiempo"). Queda como motivo de las horas extra, en la bitácora y en el aviso "Pidió extender su horario".

#### Cambiado

- Calendario de cobertura (A-34): en un sitio con turnos de lunes a viernes (días de la semana), sábado y domingo salen "Sin turno" y no "Sin cubrir". Los ciclos (24x24, 12x12) y los turnos diarios siguen exigiendo cobertura todos los días.
- La etiqueta azul del horario del guardia en Asistencia (`HoraMarca`) baja de línea en el celular en vez de cortarse (A-33).
- El botón "No puedo quedarme" se queda: se descartó quitarlo.

#### Pendiente

- Probar en el celular la etiqueta de A-33, la ventana de motivo de A-35 y cancelar/cambiar plan de A-45.
- Sigue el plan de [docs/PLAN.md](docs/PLAN.md), "Orden de ejecución": A-36 en adelante.
- Subir al servidor: requiere `docker compose exec api npm run db:deploy` tras el build.

### Sesión 2026-10-29 #30 — Observaciones del primer guardia: rostro, calendario, acceso del cliente, avisos y rutas (A-26 a A-32)

#### Añadido

- Acceso del cliente: en la ficha, "Acceso a la intranet" (solo admin). `POST /api/clientes/:id/accesos` crea el usuario con rol cliente ligado al cliente, con contraseña temporal y mensaje para copiar; si el correo ya es de un usuario cliente sin cliente, lo liga. Máximo 2 usuarios activos por cliente (`MAX_ACCESOS_CLIENTE`). Su correo queda como contacto que recibe notificaciones. `ClienteDetalle.accesos` (A-29).

#### Cambiado

- Avisos de reportes: `PUT /api/clientes/:id/avisos` es solo para admin; el supervisor ve la pantalla con los campos bloqueados ("Ver") (A-30).
- Incidencia de rostro: el botón "Revisar y atender" es visible y aclara que una nota no la cierra; el aviso de arriba detalla qué falta por atender (A-27).
- Calendario de cobertura: en turnos largos la ventana para ligar la entrada al turno crece a la mitad del turno, así un guardia de 24 h que llega 9 h tarde ya no sale "Sin registro" (A-28).

- Al marcar una incidencia de rostro como falsa alarma o confirmada, una ventana explica qué significa y qué pasará (se cierra, queda en verde o rojo en el historial, no se deshace), y al terminar el aviso lo dice (A-31).

- Recordatorio a los 30 min (A-26): si mandaron a casa a un guardia y el sitio sigue sin ningún guardia, se avisa una sola vez al supervisor y a los admin ("El sitio sigue sin guardia", con ruta al calendario del sitio) y queda en la bitácora. Corre dentro de la vigilancia de cada minuto (`RecordatorioSitioSolo`).
- Cada aviso lleva a donde está lo que indica (A-32): "Te mandaron a casa", "Cerraron tu jornada" y "Retardo aceptado" van al historial de marcas del guardia; los avisos de sitios, grupos, horarios y coberturas del guardia van a Mis sitios (antes al inicio o al checador). La push usa la misma ruta. Una incidencia que ya no existe muestra un mensaje en vez de una pantalla vacía.

- Acceso del cliente, ajuste tras probarlo en el servidor: el modal permite elegir de una lista solo a usuarios con rol Cliente sin cliente asignado (`GET /api/clientes/:id/accesos/disponibles`) o crear uno nuevo; un correo que ya existe ya no se liga escribiéndolo, y antes de crear o ligar sale una ventana que explica a qué cliente quedará ligado ese correo (A-29).

#### Pendiente

- A-26: falta la lista formal de solicitudes de cobertura para que el admin las resuelva (necesita tabla y migración).
- Sin migración nueva (`Usuario.clienteId` ya existía). Siguen pendientes A-26 (recordatorio y lista formal), subir A-21 a A-30 al servidor y la migración de A-22.

### Sesión 2026-10-29 #29 — Celular sin zoom, retardo justificado y decisiones ante un retardo (A-23 a A-26)

#### Añadido

- Ante un retardo sin atender, el supervisor elige: **Justificar**, **Aceptar con retardo** (el guardia se queda y el retardo sigue contando, ya atendido) o **Mandar a casa** (solo si el guardia sigue en el sitio: cierra su jornada, cuenta como falta y sus horas no cuentan). `POST /api/asistencia/retardos/:id/decidir`, bloque `DecisionRetardo` en la bitácora y las incidencias (A-25).
- Mandar a casa pide motivo, explica las consecuencias y avisa al guardia ("Te mandaron a casa"). Si el sitio quedaría sin otro guardia, el servidor responde `SITIO_QUEDARIA_SOLO` y la ventana pide elegir: se queda solo bajo su responsabilidad, mandará a alguien de sus guardias, o necesita un guardia de otro supervisor. En los tres casos se avisa a los admin ("Sitio sin guardia" / "Solicitud de cobertura", con ruta al calendario) y queda en la bitácora del sitio (A-25, A-26 parcial).
- El reporte trata un retardo "mandado a casa" como falta sin horas; la alerta nueva `enviada_a_casa` muestra "Mandado a casa" en la lista del día.

#### Cambiado

- Un retardo o salida anticipada justificado ya no aparece como pendiente: `Jornada.justificadas`; la lista del día, la tarjeta de jornada y las horas muestran "justificado" (A-24).
- La etiqueta de hora programada en Asistencia se acomoda en varias líneas y dice "9 h 19 min tarde" en vez de "+549 min", para que no ensanche la pantalla del celular (A-23).
- Sin zoom de pellizco ni de doble toque en la app (viewport bloqueado y `touch-action`); las fotos siguen con su visor y su zoom. El cuerpo de los modales no crece a lo ancho (A-23).

#### Pendiente

- A-26: recordatorio a los 30 min si nadie llega y lista formal de solicitudes para que el admin las resuelva (hoy la solicitud es un aviso al admin; la cobertura se crea con el calendario de siempre).
- Sin migración nueva en esta sesión (la de A-22 sigue pendiente de `db:deploy` en el servidor).

### Sesión 2026-10-28 #28 — Título propio en cada aviso (A-22)

#### Cambiado

- Cada aviso de la campanita y cada notificación push lleva un título propio y coherente con su mensaje, en vez de uno genérico por tipo (antes un supervisor nuevo recibía "Tu sitio y horario"). Columna nueva `avisos.titulo` (migración `20261028020000_avisos_titulo`); los avisos anteriores, sin título propio, siguen mostrando el genérico de su tipo.
- Títulos asignados en todos los puntos que crean avisos: asignaciones y supervisión de sitios, turnos, grupos, cambios de turno, coberturas, casos de cobertura, horas extra, asistencia (retardos, marcas, comidas, rostros) y reportes. Se distingue lo que recibe el guardia de lo que recibe el supervisor.
- `tituloDeAviso(tipo, titulo)` en `@platinum/shared`; `Aviso.titulo` siempre viene lleno.

### Sesión 2026-10-28 #27 — Push obligatorio (A-21)

#### Cambiado

- Las notificaciones push ya no se pueden desactivar desde la app: se quitó el interruptor de la campanita. Si el celular no las tiene activas, la app muestra un aviso que no se puede cerrar (`ExigirPush`) con "Activar notificaciones" o, si el navegador las bloqueó, los pasos para permitirlas; al volver de los permisos se revisa solo. Queda "Cerrar sesión" para celulares compartidos. Si el navegador o el servidor no admiten push (iPhone sin instalar, servidor sin claves) no se pide nada.
- `Modal` acepta `cerrable={false}` (sin botón de cerrar ni Escape).
- La notificación lleva ícono monocromático para la barra de estado (`public/push-badge.png`), vibración y botón "Ver".
- Sin cambios en la API: la ruta para quitar una suscripción sigue existiendo, pero la app ya no la usa.

### Sesión 2026-10-28 #26 — Notificaciones push (A-20, DA-59)

#### Añadido

- Notificaciones push: cada aviso de la campanita llega también al celular aunque la app esté cerrada o el teléfono bloqueado. Módulo `push` (tabla `suscripciones_push`, `GET /api/push/clave`, `POST` y `DELETE /api/push/suscripciones`), enviado con Web Push (VAPID, librería `web-push`) desde los tres lugares donde se crean avisos.
- Interruptor "Activar / Desactivar" en la campanita; al tocar la notificación se abre la pantalla del aviso (`public/push-sw.js`, cargado por el service worker sin cambiar su caché ni el modo sin conexión).
- Variables `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`; sin ellas el push queda apagado. Pasos en `docs/DESPLIEGUE.md`.

### Sesión 2026-10-28 #25 — Preparación del despliegue (F4-04, D-008b)

#### Añadido

- Carpeta `deploy/`: Docker Compose con MySQL 8.4, API, sitio web (nginx) y túnel propio de Cloudflare (`platinum`); `Dockerfile.api`, `Dockerfile.web`, `nginx.conf`, `cloudflared.yml` y `.env.example`. La IP real del visitante pasa a la API para que el límite de intentos de login no cuente a todos como una sola IP.
- `docs/DESPLIEGUE.md`: pasos de primera vez y de actualización.

#### Corregido

- Los Dockerfiles de la web y la API no copiaban `tsconfig.base.json`, y la construcción de la web fallaba.

#### Cambiado

- D-008b: en producción MySQL va en un contenedor del servidor de la oficina (no en otra máquina).

### Sesión 2026-10-28 #24 — Foco en las ventanas (experiencia de uso)

#### Corregido

- Al escribir en una ventana (p. ej. "Rechazar horas extra" y "Hora en que terminaron"), el campo perdía el foco con cada letra y había que volver a tocarlo. La ventana (`Modal`) devolvía el foco al botón de atrás cada vez que la pantalla se redibujaba; ahora no reacciona a eso. Corrige a la vez las ~49 ventanas que usan `Modal`/`FormModal`.
- Al cerrar una ventana el foco vuelve al botón que la abrió, aunque un campo con `autoFocus` lo hubiera tomado al abrir.

### Sesión 2026-10-28 #23 — Hora límite en el plan de cobertura (A-19, DA-58)

#### Añadido

- El plan "No llegará" pide **hasta qué hora se queda** el guardia (propone el fin del turno del relevo; si ya pasó, hay que elegir otra, y el servidor no deja guardar una hora pasada).
- Pasada esa hora sin salida: aviso en la campanita al guardia y al supervisor (una sola vez) y aviso rojo en el Checador ("Marca tu salida y retírate").

#### Cambiado

- Las horas extra del plan se aprueban solas **solo hasta esa hora**; lo que se pase (más de 10 min) se registra aparte como horas extra por aprobar. No se marca la salida por el guardia.
- Textos del plan del guardia: "Te quedas hasta las X; a esa hora marca tu salida y retírate".

### Sesión 2026-10-27 #22 — Un solo cálculo de huecos (A-17)

#### Cambiado

- Bitácora del guardia: "Comentar" ahora es "Agregar nota" (con aviso de que la nota no cambia el evento y de que Justificar sí). Una nota ya no saca una incidencia de "Sin atender" si se puede justificar; solo justificar la saca. Las que no se pueden justificar (rachas) siguen saliendo con una nota.
- Etiqueta de entrada con retardo: muestra el total y los minutos fuera de tolerancia ("+13 min (+3 fuera de tolerancia)").

#### Corregido

- El cuadro "Próximos 7 días" de la ventana de turnos del sitio medía contra las 24 h del día y marcaba "Sin cubrir" aunque el turno (p. ej. 1 h) estuviera cubierto. Ahora usa el mismo cálculo que el calendario de cobertura (estado por turno, guardias y enlace "Ver calendario"), así que ambas pantallas coinciden.

### Sesión 2026-10-27 #21 — Turnos en el menú y borrado con reemplazo (A-18, DA-57)

#### Añadido

- **Turnos** como entrada del menú para admin y supervisor (`/catalogos/turnos`); se quita la pestaña de Catálogos y el subtítulo dice que ahí se crean y editan los horarios y que en cada sitio solo se elige cuál usa. Enlace "Administrar turnos" en la ventana de turnos de cada sitio.
- **Borrar un turno** (admin y supervisor): `GET /api/turnos/:id/uso` dice a qué sitios está asignado; `DELETE /api/turnos/:id` con `reemplazos` por sitio. Sin asignaciones se borra directo; si está asignado hay que elegir el turno nuevo de cada sitio activo (los guardias pasan a él y se les avisa); los sitios de baja no lo necesitan. El supervisor solo cambia sus sitios (si lo usa un sitio activo de otro supervisor, lo borra el admin).
- 6 pruebas nuevas (351 en total).

#### Cambiado

- Antes solo el admin borraba un turno (aunque estuviera asignado, dejando a los guardias con su copia del horario); ahora todos piden turno nuevo para los sitios activos.

### Sesión 2026-10-27 #20 — Caso de cobertura, descanso por patrón y sin falta en horas extra (DA-56, AS6-05..AS6-08)

#### Añadido

- **Caso de cobertura** (módulo `casos-cobertura`, `/api/casos-cobertura`, tabla `casos_cobertura`, migración `20261027030000_casos_cobertura`): cuando un guardia sigue en el sitio porque su relevo no llegó (o dijo que sigue en turno), el supervisor (o el admin) deja el plan completo desde el inicio en Asistencia → **Casos de cobertura**: (1) el relevo viene en camino (se vuelve a preguntar a las 2 h), no llegará (el guardia cubre ese turno) o se manda a otro guardia; (2) si el guardia cubre, su siguiente turno lo trabaja normal o descansa; (3) quién cubre el hueco (sin elegir a nadie el sitio queda en rojo en el calendario). Con "no llegará" sus horas extra se aprueban solas al marcar su salida (hasta donde empieza su turno normal) y el plan queda en auditoría, bitácora y avisos (campanita) a supervisor y guardia.
- **Descanso por patrón** (`plan.ts`): regresa = fin de lo que cubre + el descanso del patrón (24 h en 24x24, 12 h en 12x12…) + lo que agregue el supervisor (solo agregar); si regresa a la mitad de un turno entra tarde y termina a la hora original (no se recorre); sus turnos saltados quedan en pausa y el hueco se cubre con una cobertura. Aviso de cansancio al supervisor (más de 16 h seguidas).
- **Sin falta ni retardo en horas extra (AS6-07)**: la vigilancia no marca "no se presentó" ni falta a quien seguía en su jornada cuando empezó su turno siguiente; el tablero muestra una sola tarjeta por guardia ("Sigue en turno… horas extra") con "Plan de cobertura" y "Cerrar jornada"; su entrada al venir de horas extra no cuenta como retardo (alerta `viene_de_horas_extra`); el calendario lo cuenta como presente.
- **Plan de hoy (AS6-08)**: el guardia ve en el Checador hasta cuándo cubre, qué pasa con su siguiente turno y cuándo se presenta; botón "No puedo quedarme" (avisa al supervisor).
- 34 pruebas nuevas (345 en total).

#### Límites conocidos

- El relevo ausente se detecta por la vigilancia de turnos (turno sin entrada con "no se presentó"); si el guardia solo dice que sigue en turno y no hay relevo registrado, el caso aparece en la lista sin relevo y el supervisor decide.
- "Descansa" solo lo ve la vigilancia y el calendario a partir de las pausas del plan; el reporte oficial no cambia.
- El plan no se puede editar una vez confirmado (hay que cancelar las coberturas desde Coberturas).

### Sesión 2026-10-27 #19 — Calendario de cobertura (DA-56, AS6-01..AS6-04)

#### Añadido

- Módulo `cobertura` (`GET /api/cobertura` por sitio y `GET /api/cobertura/resumen` de todos, máx. 62 días; admin y supervisor, este solo en sus sitios): por día y turno del sitio (misma hora y duración) indica quién cubre y el estado: cubierto, cobertura, con horas extra, sin cubrir (sin asignar, no se presentó o falta), sin registro o sin turno. Días pasados con lo que realmente pasó (entradas, faltas, horas extra); futuros con lo planeado (patrón, descansos movidos, coberturas). Un turno que terminó ya no se exige.
- Web: **Asistencia → Calendario** (`/asistencia/calendario`): mes por sitio con una línea por turno, "Solo huecos" y detalle del día (bottom-sheet en celular); vista **Todos los sitios** (próximos 14 días, un renglón por sitio). El botón Calendario muestra los turnos sin cubrir. Desde un hueco, "Asignar quién cubre" abre el flujo de cubrir existente con el día, la hora y el guardia que faltó ya puestos, y el calendario se actualiza.
- Aviso al supervisor (campanita, tipo nuevo `cobertura`, migración `20261027020000_aviso_cobertura`) con los turnos sin cubrir de los próximos 7 días: una vez al día por sitio, con enlace al día en el calendario; sin supervisor, al admin.
- Esquemas compartidos `cobertura.ts` y `duracionPatronMin`. 25 pruebas nuevas (306 en total tras AS6-01, 311 ahora).

#### Notas

- Con datos reales (solo lectura) ya muestra la contradicción de "falta" en el turno siguiente de un guardia con turno de 24 h y horas extra; se resuelve en AS6-05 a AS6-07.
- Un sitio con turno parcial (p. ej. solo lunes a viernes) marca "sin cubrir" los demás días, igual que el calendario de 7 días del sitio.

### Sesión 2026-10-27 #18 — Horas extra (DA-55, AS5-01..AS5-05)

#### Añadido

- Tabla `horas_extra` (misma BD; no toca las jornadas ni el reporte oficial) y marca `salida_extra` (salida final). Módulo `horas-extra` (`/api/horas-extra`): lista con contador de pendientes, aprobar, rechazar con motivo, fijar la hora de salida, captura manual del supervisor y reporte por guardia y periodo.
- Qué cuenta: salida más de 15 min tarde, jornada sin salida, el guardia que dice que sigue en turno (botón "Extender mi horario", con salida final si ya había marcado) y trabajo en día de descanso (un descanso movido con cambio de turno aprobado no cuenta). Solo horas, sin tarifas. Nada cuenta sin aprobación.
- Vigilancia cada minuto: abre el registro a la hora de salida + 15 min, lo marca "sin salida" pasado el límite de la jornada y sube el aviso a los admins si el supervisor no responde en 12 h.
- Todo en auditoría, en la bitácora del guardia (solo admin y supervisor) y con avisos en la campanita a ambos lados.
- Web: pregunta "¿Sigues en turno?" y botón "Extender mi horario" en Checador; sección Horas extra (Por aprobar, Todas, Reporte) con contador en Asistencia.
- Migración `20261027010000_horas_extra`. 24 pruebas nuevas.

#### Límites conocidos

- Si el guardia marca su salida normal, se queda y nunca abre la app, el sistema no se entera: el respaldo es la captura manual del supervisor.
- Extender el horario requiere conexión. Sin exportación a Excel del reporte de horas extra todavía.

### Sesión 2026-10-26 #17 — Cambios de turno (DA-54, TC-22)

#### Añadido

- Módulo `cambios` (`/api/cambios-turno`): el guardia pide, el supervisor aprueba (o hace el cambio directo); tipos cubrir y mover descanso, con motivo; cancelar y deshacer; avisos y bitácora. Tablas `cambios_turno` y `pausas_turno`.
- Las pausas por cambio de turno las respetan vigilancia (faltas), tablero, reporte oficial, candidatos de cobertura y el próximo turno del guardia.
- Web: "Cambios de turno" (por aprobar / todos) en Asistencia, con contador; sección y botón "Solicitar" en Mis sitios del guardia.

### Sesión 2026-10-26 #16 — Checar sin señal y app instalable (DA-53, AS2-01..AS2-04, F4-01)

#### Añadido

- PWA con `vite-plugin-pwa`: manifest, iconos, service worker; los modelos de reconocimiento se guardan al abrir el Checador.
- Cola de checadas sin conexión en IndexedDB (`core/offline`), envío automático en orden y sin duplicados, aviso "Sin conexión" y "Pendiente de enviar", y qué sigue calculado en el celular.
- Reloj corregido con la hora del servidor; la marca guarda hora del celular, de recepción y desfase (`recibida_en`, `hora_celular`, `desfase_seg`) y alertas `enviada_sin_conexion` / `hora_desfasada`.
- Sin conexión, lo no corregible (lejos, GPS débil, rostro dudoso) se registra con alerta; el servidor verifica el rostro al recibir.
- El guardia abre la app sin señal con su perfil guardado.

### Sesión 2026-10-26 #15 — Reporte oficial de asistencia (DA-52, TC-42)

#### Añadido

- Reporte de asistencia personal y general (periodo libre ≤ 31 días), congelado con folio `ASIS-AAAA-NNNNNN`, huella SHA-256, QR y verificación pública `/verificar/:folio`; reemplazo por folio nuevo e idempotencia por huella (`apps/api/src/modules/informes`, tabla `informes_asistencia`).
- PDF oficial corporativo (pdfkit) y Excel de trabajo no oficial (exceljs); dependencias `pdfkit`, `qrcode`, `exceljs`.
- Web: "Reportes emitidos" (tabla de solo lectura con columna Acciones: Ver · PDF · Excel), "Nuevo reporte", vista del reporte congelado, página pública de verificación, botón "Reporte" y sección en la ficha del guardia. `DataTable` acepta `actionsHeader`; `ApiClient.blob` para descargas con sesión.

#### Notas

- `npm audit`: `uuid@8.3.2` (moderado) llega por exceljs; solo afecta a `v3/v5/v6` con búfer, que no se usan.

### Sesión 2026-10-23 / 2026-10-26 #14 — Reportes, Relevo de Consignas y Portal de Clientes (REP-01..REP-09, P-05, DA-47, DA-48)

Detalle en [REPORTES.md](docs/REPORTES.md) y [DECISIONES.md](docs/DECISIONES.md).

#### Añadido

- **Fase 1 (REP-01):** Claridad en horario programado de asistencia: etiquetas "Entra a las <hora>" y "Sale a las <hora>" en `HoraMarca.tsx`.
- **Fase 2 (REP-02..REP-05):**
  - Comprobante visual oficial tras enviar reporte con folio, primera foto, sitio, prioridad y hora de servidor (`NuevoReportePage.tsx`).
  - Rediseño de ficha oficial de reporte en 2 columnas (7/12 ficha/evidencias y 5/12 seguimiento), semáforo de prioridad y visor modal de alta resolución (`ReporteDetallePage.tsx`, `Galeria.tsx`).
  - Hilo de seguimiento bidireccional con invalidación en tiempo real y campanita de avisos.
  - Pestañas del guardia ("Mis reportes" vs "Del sitio: [Nombre]"), banner de sitio con enlace directo y píldoras rápidas de estatus en `ReportesPage.tsx`.
  - Supervisor / Admin: columna "Reportó" y filtro por usuario creador en `/reportes`.
- **Fase 3 (REP-06 / DA-46):** Coberturas en selector de sitios y visibilidad: guardias con cobertura activa hoy pueden reportar en el sitio cubierto sin fallas de autorización.
- **Fase 4 (REP-07, REP-08):**
  - Verificación interactiva de relevo de 3 activos críticos (**Celular del sitio**, **Llaves** y **Teléfono fijo**) al checar entrada y salida con `RelevoTurnoModal.tsx`.
  - Detección de novedades: descripción obligatoria y uploader de evidencias fotográficas, levantando reporte automático de alta prioridad.
  - Resumen visual en entrada con novedades del turno saliente y exclusión de auto-reportes.
  - Apertura ágil directa de la cámara biométrica tras verificación conforme.
- **Fase 5 (REP-09 / P-05 / DA-48 Portal de Clientes):**
  - Rol `cliente` dotado con permisos granulares `[reportes.ver_propios, reportes.seguimiento, asistencia.ver]`.
  - Alcance multi-inquilino en backend filtrado por `clienteId` en reportes y asistencia de sus sitios y guardias asignados.
  - Hilo de comentarios y subida de fotografías de seguimiento para clientes en sus reportes.
  - Monitoreo ejecutivo de asistencia (`/asistencia`) para clientes: avatar/foto oficial del guardia, hora programada vs real, retardo en píldora (`+X min`), desglose compacto de comidas (`1ª`, `2ª` y `en curso`), salida y horas trabajadas.
  - Blindaje y privacidad: ocultamiento de incidencias de fraude biométrico, bitácora disciplinaria y modal de registro facial de 5 fotos.
  - Notificaciones en tiempo real en la campanita (`🔔`) y contador numérico en badge rojo.
- **Control de comidas (DA-47):** Contador de comidas adaptado a turnos de 24 h (hasta 2 comidas), validación de jornada activa y nomenclatura compacta `[1ª]` / `[2ª]`.
- **Registro facial ágil (DA-44):** Captura automática de las 5 tomas de autoregistro al mantener la pose estable durante 1 s (`calidad.armado`), sin requerir parpadeo forzado.

#### Añadido (2026-10-26)

- **Inicio por rol y "Mis sitios"** (DA-51): el guardia entra directo al Checador (con saludo) y tiene la pestaña "Mis sitios"; admin y supervisor, un tablero del día con lo que necesita atención (sin llegar, sin salida, comidas sin cierre, incidencias y reportes abiertos); el cliente, un resumen de sus reportes y guardias. Se quitan la pantalla de componentes (`/ui`) y "Estado del sistema".
- **Cerrar la jornada de un guardia** (DA-49): admin o supervisor registran su salida con motivo y hora cuando no pudo checarla; queda marcada, en auditoría y bitácora, y se le avisa al guardia.
- **Borrar definitivamente sitios y clientes** (DA-50, solo admin): con el historial que se perdería y confirmación escrita; el diálogo de usuarios usa ahora el mismo componente. Verificado contra MySQL real con una transacción revertida.

#### Corregido (revisión de Claude, 2026-10-26)

- **Seguridad del portal de clientes:** la bitácora disciplinaria quedó solo para admin y supervisor (el cliente podía leerla y justificar faltas); la asistencia del día y la ficha del guardia ya no entregan al cliente alertas biométricas, resultado del reconocimiento ni el rostro registrado, ni jornadas o sitios de otros clientes (antes solo se escondían en la pantalla).
- **Salida y comidas (DA-47):** para checar salida hay que iniciar y terminar la comida (dos en turnos de 24 h); antes se podía salir sin haber comido o con la comida abierta.
- Recordatorios de comida (DA-47): aviso al guardia a la mitad del turno y al vencer su hora con ventana "Regresar de comer", aviso al supervisor a los 90 min y si no registró comida.

#### Corregido

- Base de datos: sincronización de matriz de permisos para el rol `cliente` (`npm run db:seed`) para habilitar acceso a `/asistencia` y `/reportes`.
- Consejos de cámara: se respeta la preferencia "No volver a mostrar en este dispositivo" para `ConsejosCamara.tsx`.

#### Verificado

- `npm test`: 219 de 219 pruebas pasando en Vitest.
- `npm run typecheck`: 0 errores de TypeScript en todos los paquetes.
- `npm run lint`: 0 advertencias o errores.

### Sesión 2026-10-22 #13 — Control de asistencia (A-17), fases 1 y 1B

Detalle de decisiones en [ASISTENCIA.md](docs/ASISTENCIA.md) (DA-28 a DA-46).

#### Añadido

- **Cámara y rostro** (AS1-08..AS1-15, DA-28..DA-31, DA-43, DA-44): verificación en vivo del titular, gestos al azar, detector de pantalla o foto, registro de 5 fotos guiado con flechas, cámara compacta para teléfonos de gama baja, guía "Cómo sostener el teléfono", teléfono abajo/arriba (sensor de inclinación y respaldo por la cara), lentes obligatorio con "No traigo lentes" (alerta en la checada), cara oscura u ojos que no se distinguen, bienvenida para registrar el rostro la primera vez. "Marcar" pasa a **Checador**.
- **Incidencias de rostro** con foto, revisión y conclusión (falsa alarma / confirmada).
- **GPS obligatorio** para entrada y salida con radio por sitio (DA-36).
- **Catálogo de turnos** con horarios libres (horas y días), cobertura del sitio con asignación en lote, grupos y calendario (DA-37).
- **Avisos lógicos** de retardo, salida anticipada, comida fuera y patrones de 3 seguidos (DA-33).
- **Bitácora del guardia** (DA-41, DA-42): todo lo que le pasa; comentar y justificar; incidencias = asistencia + rostro; pantalla "Incidencias" por guardia y general; ficha del guardia de escritorio con resumen del mes; el Estado de cada jornada abre sus incidencias.
- **Supervisor por sitio** (DA-45, TC-38, TC-39): recibe los avisos de su sitio y solo ve sus sitios y guardias.
- **Turnos sin entrada** (TC-11..TC-14, TC-40, TC-41): aviso al guardia a los 5 min, "no se presentó" al supervisor a los 15 min, falta a las 2 h; si llega después el supervisor acepta la asistencia o deja la falta; la asistencia del día muestra solo a quien le tocaba; la entrada se registra en el sitio del turno que le toca.
- **Cubrir otro sitio** (DA-39, DA-46, TC-15..TC-18): "Enviar a cubrir" desde una falta o desde el sitio, motivo obligatorio, quién descansa primero, advertencia si descansa menos de 12 h; su sitio queda en pausa; etiqueta "Cobertura".
- **Para el guardia** (DA-40, TC-19, TC-20): ventana "Tu turno empieza a las…" con distancia GPS en vivo y tarjeta "En turno" / "Descansas hoy, tu próximo turno…".

#### Verificado

- `npm test` 208/208; capturas a 360 px y 1440 px.

### Sesión 2026-10-20 #12

#### Añadido

- Página de inicio de la API (`GET /` y `GET /api`): confirma que está en línea y lista los módulos (antes respondía "Ruta no encontrada" y parecía caída).
- Opción `allowPublicKeyRetrieval=true` en `DATABASE_URL` (MySQL 8 local sin SSL); documentada en `.env.example`.

#### Corregido

- Login fallaba con "No se pudo iniciar sesión" tras reiniciar la PC: MySQL 8 (`caching_sha2_password`) exige la llave pública en la primera conexión sin SSL y el pool no podía conectarse.

#### Verificado

- `npm test` 94/94; login de admin a través de la web contra MySQL.

### Sesión 2026-10-20 #12

#### Añadido

- **F0-10** Constructor de BD local `npm run db:setup` (`apps/api/prisma/setup.ts`): crea `apps/api/.env` (secretos JWT aleatorios, `--url` como `DATABASE_URL`, contraseña de admin generada si falta) y `apps/web/.env`, crea la base utf8mb4 si no existe, aplica migraciones y seed. `--reset` borra y recrea la base (solo MySQL local). Mensajes de ayuda para MySQL apagado, credenciales y `allowPublicKeyRetrieval`. Probado en PC "nueva" (sin `.env`), con `--reset` y en re-ejecución.

#### Cambiado

- README: "Arranque rápido" usa `npm run db:setup` para que otro desarrollador monte el proyecto en su PC.

### Sesión 2026-10-14 #11

#### Añadido

- **F2-06** Grupos de guardias: tablas `grupos_guardias` y `grupo_integrantes`, API `/api/grupos` (lista, alta con integrantes, edición, integrantes, baja que termina sus asignaciones, reactivación) y pantalla `/grupos` (menú "Grupos"). Permiso nuevo `grupos.administrar` (supervisor y admin).
- **F2-07** Asignaciones a grupo o a guardia, tipo fija / temporal / eventual (con horario): columnas `grupo_id`, `tipo`, `hora_inicio`, `hora_fin`, `vigente_hasta` en `sitio_guardia` (migración escrita a mano; datos existentes convertidos). Nuevo formulario de asignación en la ficha del cliente; "Mis sitios" muestra tipo, horario y grupo.
- `LOGIN_RATE_LIMIT` configurable (30 por defecto; más alto solo en desarrollo).

#### Cambiado

- La visibilidad del guardia (Mis sitios, sitios para reportar y reportes) incluye las asignaciones de sus grupos (`asignadaA`).
- La tarjeta del sitio cuenta "asignaciones" vigentes en lugar de guardias.

#### Verificado

- `npm test` 94/94, `lint`, `typecheck`, `format:check`, `build`.
- API contra MySQL: grupos y asignaciones (26), reportes (37).
- Edge headless: grupos (14), avisos (11), reportes (17), clientes (17), usuarios (22), login (11).

#### Decisiones

- D-017 grupos y tipos de asignación.

#### Tareas

- F2-06, F2-07 terminadas.

### Sesión 2026-10-13 #10

#### Añadido

- **F3-09** Reglas de aviso por cliente y prioridad (solo supervisor / solo cliente / ambos): columna `clientes.aviso_por_defecto`, tabla `cliente_reglas_aviso`, `PUT /api/clientes/:id/avisos`, tarjeta "Avisos de reportes" en la ficha con advertencia si ningún contacto puede recibir correo.
- **F3-10** Avisos en la app: tabla `avisos`, `/api/avisos` (bandeja, marcar leído, marcar todo) y campanita con contador en escritorio y celular. Al crear un reporte se avisa según la regla; el guardia recibe avisos de cambios de estatus y comentarios; los correos al cliente se encolan en `notificaciones` (pendiente).
- `NotificadorReportes` inyectable en `ReportesService`; `resolverDestino` compartido.

#### Decisiones

- D-003 resuelta (sin aprobación manual) y D-016 (a quién se avisa). P-06 descartada.

#### Verificado

- `npm test` 91/91, `lint`, `typecheck`, `format:check`, `build`.
- Edge headless contra MySQL: avisos (11), reportes (17), clientes (17), usuarios (22), login (11). En BD solo el reporte crítico encoló correo al cliente.

#### Tareas

- F3-09, F3-10 terminadas.

### Sesión 2026-10-13 #9

#### Añadido

- **F3-01** Categorías de reporte jerárquicas (2 niveles) con catálogo inicial en el seed (7 principales, 19 subcategorías), API `/api/categorias` y pantalla `/catalogos/categorias` (menú "Catálogos").
- **F3-02** Tablas `reportes`, `reporte_seguimientos`, `reporte_evidencias`, `notificaciones` y `folios_reporte` (migración `20261013020000_reportes`); folio `PLT-AAAA-NNNNNN` consecutivo y atómico.
- **F3-03** Fotos: compresión en el dispositivo, validación por firma de bytes, `StorageService` (disco local) y descarga con URL firmada en `/api/archivos/*`.
- **F3-04** Wizard móvil `/reportes/nuevo` (sitio → categoría → prioridad → fotos → detalle, GPS opcional) y botón "Nuevo reporte" en el inicio del guardia.
- **F3-05** Detalle `/reportes/:id` con galería, línea de tiempo y seguimiento (comentario, fotos, cambio de estatus con transiciones válidas).
- **F3-06** Listado `/reportes` con búsqueda por folio/título y filtros por estatus, prioridad, categoría, cliente, fechas (zona CDMX) y "solo míos".
- Permiso `reportes.estatus` (admin y supervisor). Núcleo: `tienePermiso`, `inicioDelDia`, `detectarImagen`, `firmarArchivo`/`verificarFirma`, `ARCHIVOS_URL_TTL_MIN`. Web: `formularioConFotos`, `Galeria`, badges de estatus/prioridad.
- README: sección "Cómo arrancar la app (día a día)".

#### Cambiado

- Helpers de esquemas compartidos (`textoOpcional`, `coordenada`, `fechaSchema`) movidos a `schemas/comunes.ts`.

#### Corregido

- Errores del wizard que seguían visibles tras corregir el campo; botón "Filtros" sin nombre accesible en celular.

#### Verificado

- `npm test` 81/81, `lint`, `typecheck`, `format:check`, `build`.
- API contra MySQL: 37 verificaciones (categorías, folio, fotos, URL firmada, visibilidad, transiciones, filtros).
- Edge headless: reportes (17), clientes (17), usuarios (22) y login (11); sin scroll horizontal a 360px.

#### Decisiones

- D-015 reportes y evidencias.

#### Tareas

- F3-01..F3-06 terminadas. F3-07/F3-08 bloqueadas (SMTP, D-003).

### Sesión 2026-10-13 #8

#### Añadido

- **F2-01** Tablas `clientes`, `cliente_contactos`, `sitios`, `sitio_guardia` y relación `usuarios.cliente_id` (migración `20261013010000_clientes_sitios`).
- **F2-02** API `/api/clientes` (lista con búsqueda, estatus y vigencia; ficha; alta, edición, baja y reactivación; RFC validado y único) y pantallas `/clientes` y `/clientes/:id`.
- **F2-03** Contactos 1..N por cliente con responsable, notificaciones (exigen correo) y prioridad.
- **F2-04** Sitios por cliente con dirección, referencias y coordenadas ("usar mi ubicación"); la baja termina las asignaciones vigentes.
- **F2-05** Asignación de guardias a sitios con turno y vigencia, sin cruces; `GET /api/sitios/mios` y tarjeta "Mis sitios" en el inicio del guardia.
- Núcleo API: `AccionCtx` + `audit.registrarAccion`, `BaseController.accionCtx(req)`, `calcularCambios`, `hoyISO`/`fechaADate`/`dateAFecha`, `APP_TIMEZONE`.
- Web: `useForm`, `FormModal`, `Checkbox`, `useDebounced`, `formatFecha`/`hoyLocal`, `mapsUrl`, `mensajeDeError`.

#### Cambiado

- Avisos (toasts) abajo a la derecha en escritorio para no tapar las acciones del encabezado.

#### Corregido

- `clienteUpdateSchema` ya no aplica el estatus por defecto en un PATCH parcial (reactivaba clientes suspendidos).
- Scroll horizontal a 360px en la ficha del cliente (`grid-cols-1` explícito).

#### Verificado

- `npm test` 68/68, `lint`, `typecheck`, `format:check`, `build`.
- API contra MySQL: 27 verificaciones de clientes, contactos, sitios y asignaciones.
- Edge headless contra MySQL: clientes (17), usuarios (22) y login (11) verificaciones; sin scroll horizontal a 360px en páginas y modales.

#### Decisiones

- D-014 modelo de clientes, sitios y asignaciones.

#### Tareas

- F2-01..F2-05 terminadas. **Fase 2 completa.**

### Sesión 2026-10-12 #7

#### Añadido

- **F0-09** MySQL 8 local de pruebas: BD `platinum_intranet`, migraciones y seed aplicados.
- **F1-01** Tablas `refresh_tokens`, `password_resets`, `auditoria` (migración `20261012230000_sesiones_auditoria`).
- **F1-02** API `/api/auth`: login, refresh rotativo (cookie httpOnly `platinum_rt`, token guardado como SHA-256, detección de reuso), logout; bloqueo tras 5 intentos (`LOGIN_MAX_INTENTOS`/`LOGIN_BLOQUEO_MIN`), límite por IP (`express-rate-limit`).
- Núcleo API: `AuditLogger`/`PrismaAuditLogger`, `requestContext`, `rateLimit`, `generateOpaqueToken`/`hashToken`, `hashPassword`/`verifyPassword`/`generateTemporaryPassword`, `authenticateAllowingTemporaryPassword`.
- **F1-03** Pantalla `/login` mobile-first (validación compartida, mostrar contraseña, mensajes por código de error) con `AuthLayout`.
- **F1-04** `AuthService` en la web: restaura la sesión al abrir, refresh automático ante 401, logout en servidor; `ProtectedRoute` acepta `roles`.
- **F1-07** API `/api/usuarios`: lista con búsqueda/rol/estado y paginación, alta, edición, protegida por permisos y auditada.
- **F1-08** Pantalla `/usuarios` (tabla/tarjetas, filtros) con modal de alta/edición y modal de contraseña temporal (copiar / mensaje para WhatsApp).
- **F1-09** Baja lógica y reactivación; la baja revoca las sesiones.
- **F1-10** Restablecer contraseña desde el modal: contraseña temporal, desbloqueo y cierre de sesiones (D-012).
- **F1-11** `/cambiar-password`: cambio propio y obligatorio con contraseña temporal; la API responde 403 `PASSWORD_CHANGE_REQUIRED` hasta cambiarla (columna `debe_cambiar_password`).
- Web: `PasswordInput`, `ConfirmDialog`, `erroresDeCampos`, `formatFechaHora`; tipos compartidos `SessionUser`, `AuthSession`, `Usuario`, esquemas de login, contraseña y usuarios.

#### Cambiado

- Se quitaron las sesiones demo por rol del login.
- `ApiError.fieldErrors` también lee errores por campo de respuestas 409.
- Migraciones con `--from-config-datasource` (Prisma 7 pide BD shadow para `--from-migrations`), D-011 actualizada.

#### Corregido

- La prueba de `getPrisma` sin `DATABASE_URL` ya no depende del `.env` de la máquina.

#### Verificado

- `npm test` 54/54, `lint`, `typecheck`, `format:check` y `build` sin errores.
- Pruebas en Edge headless (360px y 1440px) contra MySQL: login/refresh/logout (11 verificaciones) y gestión de usuarios con cambio obligatorio, reset, baja y reactivación (22 verificaciones).

#### Decisiones

- D-012 contraseña temporal sin SMTP; D-013 el access token vigente (máx. 15 min) no se revalida contra BD.

#### Tareas

- F0-09, F1-01, F1-02, F1-03, F1-04, F1-07, F1-08, F1-09, F1-10, F1-11 terminadas. Pendientes de Fase 1: F1-05/F1-06 (requieren SMTP).

### Sesión 2026-10-12 #6

#### Añadido

- **F0-05 Frontend core:** `ApiClient` (token Bearer, cookies, desenvuelve `{ ok, data }`, refresh único compartido ante 401), `ApiError` (`fieldErrors`), `CrudService` genérico con claves de TanStack Query, `queryClient`, `useAuthStore` (Zustand) con `hasPermission`, `ProtectedRoute` por permiso, router (React Router 7).
- **F0-06 Librería UI** (`components/ui`): Button, Input, Select, Textarea, FormField, Card, Badge, Spinner, EmptyState, Modal (bottom-sheet en celular), DataTable (tabla/tarjetas), Pagination, Toast, PhotoUploader (cámara trasera + galería). Catálogo en `/ui`.
- **F0-07 Layout responsive:** AppShell con Sidebar (escritorio), Topbar y BottomNav (celular), menú filtrado por permisos, páginas "en construcción" que indican las tareas del plan.
- Tailwind CSS 4 con tema Platinum (`brand-*`, `platinum-*`), utilidades `pb-safe`/`pt-safe`, favicon.
- Pantalla de login provisional con sesiones demo por rol (solo desarrollo; se reemplaza en F1-03).
- **F0-08** `README.md` de arranque.

#### Corregido

- Al cerrar sesión, el siguiente usuario ya no aterriza en la última página del anterior (`logout()` vs `clear()`).
- Pie del modal sin margen inferior en escritorio; recuadros de fotos demasiado grandes en pantallas anchas.

#### Verificado

- Capturas reales en Edge headless a 360px y 1440px: login, inicio (API en línea vía proxy), catálogo UI, modal; sin scroll horizontal; guardia solo ve Inicio/Reportes; sin errores de consola.
- `npm test` 14/14, `typecheck`, `lint` y `build` sin errores.

#### Tareas

- F0-05, F0-06, F0-07, F0-08 terminadas. **Fase 0 completa** salvo F0-09 (bloqueada por acceso a MySQL).

### Sesión 2026-10-12 #5

#### Añadido

- Prisma 7.10 con adaptador `@prisma/adapter-mariadb` para MySQL (F0-04, D-004, D-010).
- `apps/api/prisma.config.ts` y `prisma/schema.prisma` con modelos `Rol`, `Permiso`, `RolPermiso`, `Usuario` (tablas `roles`, `permisos`, `rol_permiso`, `usuarios`; baja lógica, bloqueo por intentos).
- Migración inicial `20261012000000_init_seguridad` generada sin BD (D-011).
- `prisma/seed.ts` idempotente: permisos, roles, matriz rol-permiso y administrador inicial (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`, bcrypt 12).
- `core/data/prisma.ts`: cliente compartido perezoso (`getPrisma`), error claro si falta `DATABASE_URL`.
- `@platinum/shared`: catálogo `PERMISOS`, descripciones y `PERMISOS_POR_ROL` (matriz del PLAN §5).
- Scripts `db:generate`, `db:migrate`, `db:deploy`, `db:seed`, `db:status`, `db:studio`; `postinstall` genera el cliente.
- Pruebas de capa de datos y catálogo de permisos (`test/prisma.test.ts`).
- Tarea nueva **F0-09** (bloqueada): aplicar migración y seed en el servidor MySQL.

#### Seguridad

- Override de `mariadb` a 3.5.4 (vulnerabilidades altas en 3.4.5); `lodash` actualizado con `npm audit fix`.

#### Decisiones

- D-004 aceptada (Prisma), D-010 (versiones Prisma/mariadb), D-011 (migraciones sin BD).

#### Verificado

- `prisma validate` OK; `npm test` 14/14; `typecheck` y `lint` sin errores.

#### Tareas

- F0-04 terminada; F0-09 creada como bloqueada (D-008).

### Sesión 2026-10-12 #4

#### Añadido

- Núcleo del backend `apps/api/src/core/` (F0-03, A-02, A-03):
  - `HttpError` con fábricas por código HTTP.
  - `BaseController`, `BaseService`, `CrudService` genérico y `BaseRepository` abstracto (independiente del ORM, con baja lógica).
  - Middlewares: `errorHandler` + `notFoundHandler` (formato de error estándar; maneja zod, multer y JSON inválido), `validate` (zod → `req.validated`), `authenticate` (JWT Bearer), `requireRoles`, `requirePermission`, `uploadImages` (jpeg/png/webp/heic, límite por `MAX_UPLOAD_MB`).
  - `security/jwt.ts`: `signAccessToken` / `verifyAccessToken`.
  - Contrato `AppModule` y registro de módulos en `src/modules/index.ts`.
- `config/env.ts`: variables de entorno validadas con zod; carga `.env` nativa de Node; exige secretos JWT reales en producción.
- `app.ts` con helmet, CORS (con credenciales hacia `APP_URL`), cookie-parser, límite JSON 1 MB.
- Módulo `health` reescrito con las clases base: `GET /api/health` y `GET /api/health/me` (protegida).
- `@platinum/shared`: `paginationQuerySchema`, `idParamSchema`, tipo `ApiError`; `HealthStatus` con versión y uptime.
- Pruebas Vitest + supertest (`apps/api/test/core.test.ts`, 9 casos): health, 404, 401/403, validación, CRUD genérico con baja lógica, upload, JSON inválido. Script `npm test`.

#### Verificado

- `npm test` 9/9, `typecheck` y `lint` sin errores; servidor real responde health y 401 en `/me`; cabeceras helmet presentes.

#### Tareas

- F0-03 terminada.

### Sesión 2026-10-12 #3

#### Añadido

- ESLint 10 (flat config) con `typescript-eslint`, reglas de React Hooks / React Refresh y `eslint-config-prettier` (F0-02).
- Prettier 3 (`.prettierrc.json`, `.prettierignore`), `.editorconfig` y `.gitattributes` (LF).
- `apps/api/.env.example` (servidor, `DATABASE_URL`, JWT, SMTP, almacenamiento) y `apps/web/.env.example`.
- Scripts raíz `lint`, `lint:fix`, `format`, `format:check`; `package.json` raíz como `type: module`.
- Repositorio git inicializado en rama `main` (sin commits todavía).

#### Cambiado

- TypeScript fijado a `~5.9` (antes 7.0) por compatibilidad con `typescript-eslint` (D-009).
- Documentos `.md` reformateados con Prettier.

#### Decisiones

- D-008: MySQL correrá en otra máquina; la conexión se configura después vía `DATABASE_URL`.
- D-009: TypeScript `~5.9`.

#### Verificado

- `npm run lint`, `npm run format:check` y `npm run typecheck` sin errores.

#### Tareas

- F0-02 terminada.

### Sesión 2026-10-12 #2

#### Añadido

- Monorepo con npm workspaces: `apps/api`, `apps/web`, `packages/shared` (F0-01, A-01, A-03).
- `tsconfig.base.json` compartido, `.gitignore` y scripts raíz `dev`, `build`, `typecheck`.
- `@platinum/shared`: constantes de roles, estatus/prioridad de reportes y tipos `ApiResponse`, `Paginated`, `HealthStatus`.
- `@platinum/api`: Express 5 + tsx, endpoint `GET /api/health` (puerto 4000).
- `@platinum/web`: React 18.3 + Vite 8, proxy `/api` → 4000, pantalla mínima que consulta health.

#### Versiones

- Node 24.13, npm 11.6, TypeScript 7.0, Express 5.3, Vite 8.3, React 18.3, concurrently 10.

#### Verificado

- `npm install`, `npm run typecheck` y build de web OK; `/api/health` responde `ok`.

#### Notas

- No se encontró cliente `mysql` en PATH: confirmar instalación de MySQL 8 (o Docker) antes de F0-04.

#### Tareas

- F0-01 terminada.

### Sesión 2026-10-12 #1

#### Añadido

- Plan general de la intranet: stack, arquitectura modular OOP, modelo de datos, permisos y fases (D-005).
- `docs/PLAN.md` con matriz de alcances A-01..A-16 y tareas trazables F0..F5.
- `docs/DECISIONES.md` con decisiones aceptadas (D-005..D-007) y pendientes (D-001..D-004).
- `docs/ESTADO.md` para retomar la sesión.
- `CLAUDE.md` y carpeta `.claude/` (settings, comandos `/retomar` y `/cerrar-sesion`).

#### Tareas

- F0-00 terminada.
