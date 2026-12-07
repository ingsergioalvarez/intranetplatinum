# Matriz de permisos por rol (A-206)

Generada del código el 2026-12-06. «sí» = lo trae de partida; «sí (opc.)» = lo trae pero se puede apagar hoy; «apagado (opc.)» = no lo trae pero se puede encender hoy; «—» = hoy no se puede dar a ese rol.

## Usuarios

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Ver usuarios (`usuarios.ver`) | sí | sí | sí | — | — | — |  |
| Crear usuarios (`usuarios.crear`) | sí | apagado (opc.) | sí | — | — | — |  |
| Editar usuarios y asignar roles (`usuarios.editar`) | sí | apagado (opc.) | sí | — | — | — |  |
| Dar de baja / reactivar usuarios (`usuarios.baja`) | sí | apagado (opc.) | sí | — | — | — |  |
| Ver y quitar los celulares de un guardia (`usuarios.dispositivos`) | sí | — | sí | — | — | — |  |
| Abrir el perfil de una persona (datos, rostro y bitácora) (`usuarios.perfil`) | sí | — | sí | — | — | — |  |

## Clientes y sitios

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Ver clientes (`clientes.ver`) | sí | sí | sí | — | — | — |  |
| Crear clientes (`clientes.crear`) | sí | sí (opc.) | — | — | — | — |  |
| Editar clientes, contactos y sitios (`clientes.editar`) | sí | sí (opc.) | — | — | — | — |  |
| Dar de baja clientes (`clientes.baja`) | sí | sí (opc.) | — | — | — | — |  |
| Dar acceso a la intranet a los contactos de un cliente y definir sus avisos (`clientes.accesos`) | sí | sí (opc.) | — | — | — | — |  |

## Reportes

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Ver todos los reportes (`reportes.ver_todos`) | sí | sí | — | — | — | — |  |
| Ver reportes de sus sitios / cliente (`reportes.ver_propios`) | sí | sí | — | sí | sí | sí |  |
| Crear reportes (`reportes.crear`) | sí | sí | — | sí | sí | — |  |
| Agregar seguimiento a reportes (`reportes.seguimiento`) | sí | sí | — | sí | sí | sí |  |
| Notificar reportes al cliente (`reportes.notificar`) | sí | sí | — | — | — | — | Sin uso: no hay ruta ni pantalla que lo pida. |
| Cambiar el estatus de reportes (`reportes.estatus`) | sí | sí | — | — | — | — |  |

## Quejas de clientes

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Ver los reportes de los clientes (quejas) (`quejas.ver`) | sí | sí | — | — | — | sí |  |
| Levantar un reporte como cliente (`quejas.crear`) | — | — | — | — | — | sí | Solo cliente (herramienta del puesto). |
| Atender los reportes de los clientes (`quejas.gestionar`) | sí | sí | — | — | — | — |  |

## Asistencia

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Marcar entrada, comida y salida (`asistencia.marcar`) | — | — | — | sí | — | — | Solo guardia (herramienta del puesto). |
| Ver las marcas de asistencia de todos los guardias (`asistencia.ver`) | sí | sí | sí | — | — | sí |  |
| Registrar el rostro de los guardias (`asistencia.rostros`) | sí | sí (opc.) | sí | — | — | — |  |
| Revisar rostros: aprobar o rechazar los registros, ver los pendientes y las incidencias de rostro (`asistencia.revisar_rostros`) | sí | — | sí | — | — | — |  |
| Ver el tablero del día, cerrar jornadas, decidir retardos, y vista previa de ausencias (`asistencia.gestionar`) | sí | sí | — | — | — | — |  |
| Borrar el rostro registrado de un guardia (`asistencia.eliminar_rostros`) | sí | — | sí | — | — | — |  |
| Coberturas: calendario, asignar quién cubre, casos y solicitudes de cobertura (`coberturas.gestionar`) | sí | sí | — | — | — | — |  |
| Cobertura de todos los sitios: ver todos los clientes y sitios, armar sus puestos y guardias, cubrir huecos y decidir solicitudes de cobertura (`coberturas.todos_los_sitios`) | — | — | — | — | — | — | Nadie lo trae de partida: se da por persona (A-222). |
| Reportes oficiales de asistencia: generarlos, verlos y descargarlos (`informes.administrar`) | sí | sí (opc.) | sí | — | — | — |  |
| Generar el horario de guardias en PDF (`horarios.administrar`) | sí | sí (opc.) | sí | — | — | — |  |
| Solicitar o gestionar ausencias (el guardia las pide; supervisor y admin las ven y las registran) (`ausencias.usar`) | sí | sí | — | sí | — | — |  |
| Ver las ausencias de los guardias ya resueltas, solo lectura (sin pedir ni resolver) (`ausencias.ver`) | — | — | sí | — | — | — |  |
| Resolver las solicitudes de ausencia (`ausencias.resolver`) | sí | sí | — | — | — | — |  |
| Pedir y resolver cambios de turno (`cambios.usar`) | sí | sí | — | sí | — | — |  |
| Ver quién aceptó el aviso de privacidad (todo el personal que checa; es de RH y administradores) (`privacidad.ver`) | sí | apagado (opc.) | sí | — | — | — |  |
| Checar entrada, comida y salida en zonas (supervisores y administradores), sin sitio ni turno (`asistencia.checar_zona`) | sí | sí | sí | — | — | — |  |
| Ver quién checó dónde (supervisores, administradores y guardias en las oficinas) y ajustar el horario base (`asistencia.ver_checadas_zona`) | sí | — | sí | — | — | — |  |
| Sin uso (la jornada extraordinaria del personal la decide «Decidir la jornada extraordinaria») (`asistencia.horas_extra_personal`) | apagado (opc.) | — | — | — | — | — | Sin uso desde A-202. Se quitará de la pantalla. |

## Jornada extraordinaria

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Decidir la jornada extraordinaria: aprobar o rechazar la que le toca (la de sus guardias o de sus supervisores), sin ver historial ni reportes (`horas_extra.decidir`) | sí | sí | — | — | — | — |  |
| Decidir la jornada extraordinaria que lleva más de 12 horas sin respuesta (RH) (`horas_extra.desatorar`) | apagado (opc.) | — | sí | — | — | — |  |
| Reporte de jornada extraordinaria: agregar el anexo a los reportes de asistencia y bajarlo (RH) (`informes.tiempo_extra`) | apagado (opc.) | apagado (opc.) | sí | — | — | — |  |

## Bitácora de incidencias

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Bitácora de incidencias de asistencia: ver, decidir, confirmar faltas y comentar (`bitacora.gestionar`) | sí | sí | — | — | — | — |  |
| Ver la bitácora de incidencias de asistencia, solo lectura (sin decidir ni confirmar) (`bitacora.ver`) | — | — | sí | — | — | — |  |
| Revertir una decisión ya tomada en la bitácora (`bitacora.revertir`) | sí | — | — | — | — | — |  |

## Emergencias (SOS)

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Lanzar el botón SOS (`emergencias.lanzar`) | sí | sí | sí | sí | — | — |  |
| Recibir las emergencias y responder "estamos atendiendo" (`emergencias.atender`) | sí | sí | — | — | sí | — |  |
| Cerrar una emergencia y ver todas (`emergencias.cerrar`) | sí | sí | — | — | — | — |  |

## C2

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Ver la pantalla de monitoreo del C2 (`c2.ver`) | sí | — | — | — | sí | — |  |
| Anotar, avisar al supervisor y reportar desde la pantalla del C2 (`c2.actuar`) | sí | — | — | — | sí | — |  |
| Ver la bitácora y la actividad del C2 (de sus sitios) (`c2.bitacora`) | sí | — | — | — | sí | — |  |

## Documentos

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Ver los documentos membretados (`documentos.ver`) | sí | sí | sí | — | — | — |  |
| Crear y editar borradores de documentos (`documentos.crear`) | sí | sí (opc.) | sí | — | — | — |  |
| Emitir documentos (folio y PDF) y corregirlos (`documentos.emitir`) | sí | sí (opc.) | sí | — | — | — |  |
| Eliminar documentos membretados (`documentos.eliminar`) | apagado (opc.) | — | — | — | — | — |  |

## Catálogos y grupos

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Administrar categorías y catálogos (`catalogos.administrar`) | sí | sí (opc.) | sí | — | — | — |  |
| Administrar grupos de guardias (`grupos.administrar`) | sí | sí | — | — | — | — |  |

## Zonas

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Crear y editar las zonas donde checan supervisores y administradores, y verlas en el mapa (`zonas.gestionar`) | sí | — | sí | — | — | — |  |

## Rutas

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Planear las rutas: a qué sitios va cada persona cada día de la semana, ver el avance del día en el mapa y pasar un día a otro supervisor (`rutas.gestionar`) | — | — | — | — | — | — | Nadie lo trae de partida: se da por persona. |
| Recorrer una ruta de sitios: aparecer en la planeación de rutas, ver sus sitios del día y marcar su llegada (`rutas.hacer`) | — | sí | — | — | — | — | Solo el supervisor; a un administrador se le da por persona. |

## Escáner PDR

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Entrar al Escáner PDR como inspector (solo la app de inspección) (`escaner.inspeccionar`) | apagado (opc.) | sí (opc.) | apagado (opc.) | apagado (opc.) | apagado (opc.) | — |  |
| Entrar al Escáner PDR como administrador del cliente Platinum (panel y app) (`escaner.administrar`) | sí (opc.) | apagado (opc.) | apagado (opc.) | apagado (opc.) | apagado (opc.) | — |  |

## Sistema

| Permiso | Admin | Supervisor | RH | Guardia | C2 | Cliente | Nota |
|---|---|---|---|---|---|---|---|
| Ver bitácora de auditoría (`auditoria.ver`) | sí | apagado (opc.) | — | — | — | — | Sin uso: no hay pantalla de auditoría todavía. |
| Entrar al portal del cliente (ver sus guardias y sitios) (`portal.cliente`) | — | — | — | — | — | sí | Solo cliente (herramienta del puesto). |
| Eliminar definitivamente usuarios, sitios y clientes (no se puede deshacer) (`datos.eliminar_definitivo`) | apagado (opc.) | — | — | — | — | — |  |
| Ver la pantalla de Inicio (tablero) (`inicio.ver`) | sí | sí | sí | — | — | sí |  |

