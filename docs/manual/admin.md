# Manual del Administrador

> Antes de leer esto, revisa la **parte común** (instalar la app, entrar, PIN, campanita y aviso de privacidad) y el **manual del Supervisor**. Todo lo que hace un supervisor (asistencia, retardos y faltas, cobertura, horas extra, reportes, clientes y sitios, turnos, grupos) **tú también lo haces, de la misma forma**. Aquí está lo que **solo tú** haces o lo que ves distinto.

## 1. Tu papel como administrador

Lo que puedes hacer depende de tus **permisos**: el administrador trae de partida casi todo lo de la operación (el super administrador los ajusta por rol o por persona en **Roles y permisos**), así que si algo de este manual no te aparece, pídele al super administrador que lo revise. Lo que se ve es lo que trae tu rol de partida. En el celular, la barra de abajo trae **Inicio, Asistencia, Reportes y Clientes** (y **Escáner PDR**, si lo tienes); lo demás está en **"Más"**, con títulos: **Mi jornada** (Checador), **Operación del sitio** (Grupos, Turnos, Zonas), **Seguimiento** (C2, Quejas, Documentos) y **Administración** (Usuarios, Catálogos y, si eres super administrador, Roles y permisos, Cargar datos y Correo). Privacidad, Rostros y Alertas de rostro están dentro de **Asistencia** (botones del grupo **Personal**). En tu Inicio, la tarjeta **"Hoy en el C2"** cuenta lo que hizo el C2 hoy y te lleva a su bitácora. Lo que te distingue del supervisor:

| Solo tú puedes… | Dónde |
|---|---|
| **Dar de alta, editar, dar de baja y reactivar usuarios**, y restablecer contraseñas | **Usuarios** |
| **Quitar los celulares guardados** de una persona | **Usuarios → "Celulares"** |
| **Eliminar definitivamente** usuarios, clientes y sitios (**solo con el permiso de eliminar**, que tiene el super administrador y se puede conceder al administrador; si no lo tienes, das de baja) | Usuarios y ficha del cliente |
| **Eliminar una asignación** de guardia en un sitio | Ficha del cliente → "Cobertura" |
| **Eliminar el rostro** de un guardia | Usuarios → "Rostro" |
| **Crear el acceso del cliente** a la app | Ficha del cliente |
| **Cambiar a quién se avisa** de los reportes del cliente | Ficha del cliente → "Avisos de reportes" |
| **Aprobar o rechazar ausencias**, o registrarlas directo | **Asistencia → "Ausencias"** |
| **Elegir quién cubre** una solicitud de cobertura | **Asistencia → "Solicitudes de cobertura"** |
| **Revertir una decisión** (justificar, confirmar falta, aceptar retardo) | Bitácora del guardia |

**Los administradores ven lo mismo (A-150), salvo lo que el super administrador les ajuste.** Ya no hay carteras que limiten lo que ves: todos los administradores ven y administran **todos** los usuarios, clientes, sitios, grupos, reportes, quejas, ausencias y solicitudes de la empresa. A cada cosa se le sigue guardando su **dueño** (quien la creó), pero solo sirve para decidir **a quién le llega primero un aviso**, por ejemplo las horas extra de un supervisor. Tus **supervisores** siguen viendo lo de su administrador y lo de sus sitios.

En **Asistencia, Inicio, Calendario, Casos, Cambios, Incidencias y Rostros** ves **todos los sitios de tus clientes**, de cualquier supervisor, y a tus guardias aunque todavía no tengan sitio. El supervisor, en cambio, ve solo los sitios donde él es el supervisor.

> **NOTA:** el **super administrador** sigue teniendo lo que solo él hace (roles y permisos, cargar datos, correo, pasar carteras y dar de baja a otros administradores). Está en la sección 20.

## 2. Usuarios: la lista

Entra a **Usuarios**. Ves a todas las personas de la empresa.

- **Buscar:** por **nombre, correo o teléfono**.
- **Filtros:** **"Rol"** (*Administrador, Supervisor, Guardia, Cliente, Operador C2, Recursos Humanos*) y el estado: **"Activos"** (por omisión), **"De baja"** o **"Todos"**.
- **Columnas:** **Nombre** (con "(tú)" en tu fila), **Correo**, **Rol**, **Estado** y **Último acceso**. En el celular cada persona es una tarjeta.
- Un guardia o supervisor **sin teléfono** lleva la insignia amarilla **"Sin teléfono"**. Conviene corregirlo: el teléfono se usa en las emergencias.

**Estados:**

| Estado | Qué significa |
|---|---|
| **Activo** | Puede entrar normalmente. |
| **Contraseña temporal** | Aún no ha cambiado la contraseña que le diste. |
| **Bloqueado** | Falló demasiadas veces al escribir su contraseña. |
| **De baja** | Ya no puede entrar. Conserva su historial. |

{{captura:A01-usuarios|Lista de Usuarios con los filtros y los estados}}

## 3. Dar de alta a una persona

1. En **Usuarios** toca **"Nuevo usuario"**.
2. Llena:
   - **"Nombre completo"** (obligatorio).
   - **"Correo"** (obligatorio). Con ese correo entrará. **El personal de la empresa** (guardias, supervisores, administradores y operadores C2) **lleva correo de la empresa**: el dominio `@platinumagency.com.mx` queda fijo y la parte de antes de la arroba **se llena sola** con el nombre (primer nombre y apellido paterno, sin acentos: *Juan Pérez López* → `juan.perez`). Puedes **editar esa parte** si el nombre es compuesto o si ya existe. Si ya existe, la app avisa *"Ya existe un usuario con este correo"* (aunque esa persona esté de baja) y **propone el siguiente libre** (`juan.perez2`). Un correo de otro dominio se rechaza.
   - **"Teléfono de contacto"**: es **obligatorio para guardias y supervisores**. Puede ser el de la empresa.
   - **"Rol"**: *Supervisor, Guardia, Cliente* u *Operador C2*. (*Administrador* solo lo ofrece el super administrador.)
   - **"Teléfono personal (opcional)"**: si lo tiene, es el que se marca primero en una emergencia.
   - **"Turno de checadas (opcional)"** (si el rol es *Supervisor*, *Administrador* o *Recursos Humanos*): elige un turno del catálogo de **Turnos**, el mismo que usan los guardias. Con él, **Checadas de zonas** evalúa a la persona con su hora de entrada, su duración y sus días de trabajo; sirve para los turnos que cruzan la medianoche. Sin turno se usa el horario base. Quien lo recibe hoy se evalúa con su turno desde hoy; los días anteriores siguen con el horario base.
   - **Si el rol es *Guardia*:** elige **"Guardia fijo"** o **"Guardia comodín"**.
     - **Guardia fijo:** **"Sitio"** (obligatorio): el sitio al que pertenece. Todavía **no necesita turno**: su supervisor se lo pone después desde el sitio (sección *Pendientes de turno*, abajo).
     - **Guardia comodín:** **"Supervisor"** (obligatorio). No tiene sitio fijo: se mueve entre los sitios de la cartera de su supervisor.
   - **"Zonas donde checa"** (solo si el rol es *Supervisor*, **obligatoria**): marca **al menos una**. Es para saber dónde checa; **no le da acceso a clientes**. Si todavía no hay zonas, la ventana lo dice y trae **"Crear una zona"** (abre Zonas en otra pestaña, así no pierdes lo que llevas) y **"Ya la creé, actualizar la lista"**.
3. Toca **"Crear usuario"**.
4. Se abre **"Usuario creado"** con la **"Contraseña temporal"**. Toca **"Copiar mensaje para enviar"**: te deja el texto listo para pegarlo en WhatsApp, con la página, el correo y la contraseña temporal.

> **IMPORTANTE:** la contraseña temporal **se muestra solo esta vez**. Al cerrar la ventana ya no se puede volver a ver. Si se pierde, usa **"Restablecer contraseña"** (sección 5). Al entrar por primera vez, la persona **debe crear una contraseña nueva**.

Quien tú das de alta **queda a tu nombre** (tú eres su dueño: los avisos de esa persona te llegan primero). Todos los administradores lo ven.

{{captura:A02-nuevo-usuario|Ventana "Nuevo usuario" con sus campos}}
{{captura:A03-contrasena-temporal|Ventana "Usuario creado" con la contraseña temporal y "Copiar mensaje para enviar"}}

> **Operador C2:** es la cuenta del centro de monitoreo. Entra directo a la pantalla **C2** (que tú también ves en el menú), donde atiende los SOS y ve quién está en cada sitio. No necesita teléfono. Ve todos los sitios de todos los clientes, así que dale esta cuenta solo a quien opera el C2. Su manual está en la pestaña **C2** de Ayuda. Tú ves en **C2 → Bitácora** todo lo que pasó con los sitios y lo que hizo el C2; sus **reportes son internos** (los ven tú y el supervisor, no el cliente ni los guardias).

## 4. Editar a una persona

Toca la fila de la persona. Se abre su ventana con los mismos campos del alta y una sección **"Cuenta"** (estado, último acceso y fecha de baja si aplica).

- **Correo:** quien ya existía **conserva el suyo** y no se le exige el dominio de la empresa mientras no lo cambies. Para pasarlo al correo de la empresa, abre su ventana y toca **"Usar el correo de la empresa"** (debajo del correo): se llena con su nombre y puedes editar la parte de antes de la arroba. Si lo cambias a mano, debe ser `@platinumagency.com.mx`. La ventana avisa que **entrará con el correo nuevo**. Los clientes y sus contactos siguen con su correo propio.
- Cambia lo que necesites y toca **"Guardar cambios"** (se activa cuando algo cambió). Verás **"Cambios guardados"**.
- **No puedes cambiar tu propio rol.**
- Un guardia o supervisor **no puede quedarse sin teléfono de contacto**.
- **Debe quedar siempre al menos un administrador activo.** Si intentas quitarle el rol o dar de baja al único, la app no lo permite.
- Una persona **de baja** se ve en solo lectura.

### Cambiar de sitio a un guardia

En la ficha del guardia cambia el campo **"Sitio"** y guarda.

- **Si todavía no tenía turno** (sale con la insignia **"Pendiente de turno"** en la lista), cambia de sitio sin más.
- **Si ya tenía turno en su sitio**, la ventana avisa: *"Tiene turno vigente en X: se cerrará hoy y quedará pendiente de turno en el sitio nuevo"*, y te pide el **"Motivo del cambio"** (*Reasignación operativa, Solicitud del cliente, Cambio de supervisor* u *Otro*, que se escribe). El turno anterior **termina hoy**, el guardia queda **pendiente de turno** en el sitio nuevo y el turno nuevo empieza limpio.
- Al guardia y a los supervisores les llega un aviso en la campanita, y todo queda en auditoría con el motivo.
- Los guardias que ya existían sin sitio se pueden editar sin obligarlos a tener uno hasta que les toques el sitio.

### Guardias pendientes de turno

Un guardia con sitio pero sin turno **no ve el sitio, no puede checar y no genera retardos ni faltas** hasta que su supervisor le asigne turno. En **Usuarios** sale con **"Pendiente de turno"** junto a su sitio, y en la ventana **Cobertura** de ese sitio aparece el bloque **"Pendientes de turno"** con el botón **"Asignar turno"** (mira el manual del supervisor, sección 19).

## 5. Contraseñas olvidadas y cuentas bloqueadas

**No existe "recuperar contraseña por correo".** Cuando alguien olvida su contraseña, tú le generas una temporal:

1. En **Usuarios**, toca a la persona.
2. En **"Cuenta"** toca **"Restablecer contraseña"**.
3. Confirma con **"Generar contraseña"**.
4. Se abre **"Contraseña restablecida"**. Toca **"Copiar mensaje para enviar"** y mándaselo.

Al restablecer, **se cierran todas sus sesiones** y **se desbloquea su cuenta** si estaba bloqueada. Al entrar con la temporal, la app le pide crear una nueva.

**Guardias bloqueados.** Si un guardia escribe mal su contraseña **5 veces**, su cuenta se **bloquea y no se desbloquea sola**: él ve *"Tu cuenta está bloqueada. Habla con tu supervisor o con el administrador"*. A ti y al supervisor de su sitio les llega el aviso **"Cuenta bloqueada"**. En **Usuarios** sale con la etiqueta **"Bloqueado"**; para liberarla, **restablece su contraseña** (los pasos de arriba). Los supervisores, administradores y clientes siguen con el bloqueo de 15 minutos.

- **Bloqueo por intentos:** por omisión, **5 intentos fallidos seguidos** bloquean la cuenta durante **15 minutos**. Se desbloquea sola al pasar ese tiempo, o antes con "Restablecer contraseña". No hay un botón de "Desbloquear" aparte.
- **No puedes restablecer tu propia contraseña** aquí: usa **"Cambiar contraseña"** en tu menú de usuario (sección 19).
- No puedes restablecer a alguien que esté **de baja**: primero reactívalo.

## 6. Dar de baja y reactivar a una persona

**Dar de baja** (para personal que ya no trabaja, **conserva el historial**):

1. Abre a la persona y toca **"Dar de baja"**.
2. Confirma. Verás **"Usuario dado de baja"**.

La persona **ya no puede entrar y se cierran sus sesiones abiertas al instante**. Si intenta entrar verá *"Tu usuario está dado de baja. Contacta al administrador."* Sus marcas, reportes y bitácora se conservan.

**Reactivar:** abre a la persona (filtra por **"De baja"**) y toca **"Reactivar"**. Podrá entrar con su contraseña de antes.

> **NOTA:** no puedes darte de baja a ti mismo, ni dar de baja al **único administrador activo**.

## 7. Celulares guardados

Cada persona puede guardar su perfil en un celular para entrar con un PIN. Si alguien **perdió su celular**, o ya no debe entrar así, tú puedes quitárselo:

1. En **Usuarios**, toca **"Celulares"** en la fila de la persona (este botón es solo tuyo).
2. Ves cada celular con su nombre (*Android, iPhone, Windows…*), si tiene **"Con PIN"** o **"Sin PIN"**, su último uso y una etiqueta roja **"PIN bloqueado"** si lo está.
3. Toca **"Quitar"** en un celular, o **"Quitar todos"**. Confirma.

Verás *"Listo: el celular ya no puede entrar con perfil rápido"*. La persona tendrá que entrar con su **correo y contraseña** en ese celular.

> **NOTA:** tú **no puedes ver ni cambiar el PIN** de nadie. Cada persona lo crea en su celular.

## 8. Eliminar definitivamente

Hay dos formas de quitar algo, y no son lo mismo:

| | **Dar de baja** | **Eliminar definitivamente** |
|---|---|---|
| ¿Se puede deshacer? | **Sí**, con "Reactivar". | **No.** |
| ¿Qué pasa con el historial? | Se **conserva**. | Se **borra todo**, con sus fotos. |
| ¿Cuándo usarlo? | Personal o clientes **reales** que ya no están. | **Limpiar pruebas** o errores de captura. |

> **IMPORTANTE:** "Eliminar definitivamente" **no se puede deshacer** y borra el historial. Para personal o clientes reales usa siempre **"Dar de baja"**.

> **NOTA:** **Solo quien tiene el permiso de eliminar** puede eliminar definitivamente: el super administrador siempre, y el administrador solo si el super administrador se lo concedió en **Roles y permisos**. Si esa opción no te aparece, usa **"Dar de baja"** (se puede revertir con "Reactivar"). Si algo debe borrarse de verdad, pídeselo al super administrador.

**Cómo se hace** (es igual para usuarios, clientes y sitios):

1. Abre la persona (**Usuarios**), el cliente (ficha del cliente, botón **"Eliminar"** rojo) o el sitio (ventana del sitio, botón **"Eliminar"**).
2. Se abre **"Eliminar definitivamente"**. Lee la lista **"También se borrará:"**, que te dice cuánto historial se va (marcas, rostros, reportes, asignaciones, sitios, contactos…).
3. Escribe **ELIMINAR** en el campo **"Escribe ELIMINAR para confirmar"** (no importa si es mayúscula o minúscula).
4. Toca **"Eliminar"** (se activa solo cuando escribes la palabra). Verás *"… se eliminó definitivamente"*.

**Qué se borra:**

- **Usuario:** sus marcas de asistencia, rostros, reportes, seguimientos y asignaciones.
- **Cliente:** el cliente, **todos sus sitios** con asignaciones, checadas con fotos, coberturas y reportes, las quejas del cliente y sus contactos.
- **Sitio:** el sitio con sus asignaciones, checadas con fotos, reportes, coberturas y quejas.

**Qué no se borra:** al eliminar un cliente, **los usuarios de su portal no se borran**: quedan **sin cliente** y no ven nada. Dalos de baja si ya no deben entrar.

**Reglas:** no puedes eliminar tu propia cuenta ni al único administrador activo.

{{captura:A04-eliminar-definitivo|Ventana "Eliminar definitivamente" con la lista de lo que se borra}}

## 9. Quitar o eliminar una asignación

En la ficha del cliente, **"Cobertura"** del sitio, cada guardia asignado tiene estos botones:

| Botón | Qué hace |
|---|---|
| **"Quitar"** | Si la asignación **ya empezó**, la **termina hoy** (el guardia deja de ver el sitio desde mañana). Si **aún no empieza**, la cancela. Se le avisa. Es lo que también hace el supervisor. |
| **"Eliminar"** (solo tú) | **Borra el renglón por completo**, aunque ya haya empezado o terminado. Las **marcas de asistencia del guardia no se pierden**. |

Al eliminar una asignación **vigente o futura**, se le avisa al guardia (**"Ya no estás asignado a un sitio"** o **"Se canceló una asignación"**) y al cliente. Si ya había terminado, no se avisa a nadie.

## 10. Rostros: eliminar y registrar en persona

**Todo el personal en la misma tabla (A-197).** Arriba de la tabla del día eliges **Todo el personal** (se abre así), **Guardias** u **Oficina**. Cada fila trae el **rol** y el **lugar** donde checó; los guardias se ven como siempre y la oficina (supervisores, administradores y RH) como en **Checadas de zonas**. Al tocar a un guardia ves su ficha; a una persona de oficina, el detalle de su día. El horario base y quién no checa se siguen ajustando en **Checadas de zonas**.

**Asistencia en dos grupos (A-196).** Arriba de la tabla del día los botones van en **Operación** (Cambios de turno, Horas extra por decidir —solo aparece si hay algo pendiente—, Calendario y cobertura, Emergencias, Horarios PDF) y **Personal** (Incidencias, Ausencias, Reportes oficiales, Horas extra del personal por decidir —también solo si hay algo—, Checadas de zonas, Rostros y Privacidad). **Incidencias** es solo de asistencia (retardos, faltas, salidas antes, comida fuera); su número rojo cuenta solo lo que falta por atender y desaparece cuando todo está atendido. Lo de rostro está en **Rostros** (abajo). **Recursos Humanos** ve esta misma pantalla **en solo lectura** (no decide, no confirma faltas ni manda a cubrir), ve las **ausencias ya resueltas** y genera los **reportes oficiales**; las ausencias las resuelven el supervisor (las de sus guardias) y el administrador.

**Rostros (A-217):** es un solo módulo con tres pestañas y el número de pendientes de cada una: **Registros** (el rostro de cada persona, por revisar), **Incidencias** (los intentos que el sistema rechazó al checar: pantalla o foto, cara de otra persona, rostro repetido) y **Alertas**. Se abre con el botón **Rostros** de Asistencia (RH lo tiene en la barra de abajo) y los avisos de rostro abren directo en su pestaña.

**Alertas de rostro (pestaña «Alertas»; RH y administradores):** ves a las personas con checadas que pasaron con **"Verificación baja"** o **"Posible pantalla"** y nadie ha revisado (últimos 30 días). Al tocar a una persona ves la foto de cada checada junto a las de su registro. Si es ella, toca **"Marcar revisadas"** (queda quién y cuándo; solo vuelve a aparecer si hay una alerta nueva) o **"Actualizar su registro"** si su cara cambió. Estas alertas no las ve el supervisor.

**Los rostros los aprueban los administradores y RH** (guardias, supervisores y RH) con el permiso **«Revisar rostros»**; los supervisores registran el rostro de sus guardias pero no lo aprueban (a menos que el super administrador les dé ese permiso). El aviso **"Rostro por revisar"** te llega a ti y en **Rostros → Registros** (pestañas Por revisar, Aprobado, Rechazado y Sin rostro, con fotos, buscador y filtros de rol y sitio) apruebas o rechazas (con motivo); al tocar a alguien se abre su perfil en la pestaña Rostro. **Tu propio rostro** lo registras tú (Más → Mi jornada → Checador) y **queda aprobado solo**: a la jefa le llega un aviso con tu foto y queda en auditoría.

En **Usuarios**, al tocar a una persona se abre su perfil; la pestaña **"Bitácora"** cuenta, en orden, todo lo que le ha pasado (cuenta, rostro, accesos, asistencia y sitio) y quién lo hizo, con filtros por categoría. En la pestaña **"Rostro"** de un guardia (antes, el botón **"Rostro"**) está su ventana. Ahí revisas el rostro (aprobar o rechazar) y además puedes:

- **"Registrar en persona"** (solo tú o la jefa; ya no el supervisor): para casos raros. Te muestra primero los consejos y luego abre la cámara. El rostro **queda aprobado y reemplaza al actual**.
- **"Eliminar rostro"** (solo tú, si ya hay rostro): confirma con **"Eliminar rostro"**. Se borran el rostro y sus fotos de registro. **Sus marcas pasadas conservan su foto.** Al guardia se le pedirá registrarse de nuevo la próxima vez que cheque.

## 11. Contactos de un cliente y su acceso a la app

Un cliente puede entrar a la app para ver **sus sitios, sus guardias y sus reportes**, y reportar algo del servicio. El acceso ya no se crea aparte: **va con un contacto del cliente**, en una sola tarjeta, **"Contactos y acceso a la intranet"**.

**Al crear un cliente** (Clientes → **"Nuevo cliente"**), al final del formulario llenas el **"Contacto principal"**: **nombre, puesto, teléfono de la empresa y correo** (obligatorios) y teléfono personal (opcional). Al tocar **"Crear cliente"** se crean juntos el cliente, ese contacto y su usuario de la intranet, y se abre **"Cliente creado"** con la **contraseña temporal**. Usa **"Copiar mensaje para enviar"** y mándaselo.

**Agregar más contactos:** en la ficha del cliente, **"Agregar contacto"**. Puesto, teléfono de la empresa y correo son obligatorios. Puedes marcar **"Darle acceso a la intranet"** para que también entre, o dejarlo como **respaldo** (solo es un contacto). También puedes marcar si **recibe los avisos de reportes por correo**.

**Cada contacto muestra su estado:** **"Acceso · Principal"** (el primero), **"Acceso"**, **"Respaldo"** o **"Acceso quitado"**. Al abrir un contacto, en **"Acceso a la intranet"** puedes **"Dar acceso a la intranet"**, **"Quitar acceso"** o **"Volver a dar acceso"** (reactiva su misma cuenta con una contraseña temporal nueva).

**Reglas:**

- **Máximo 2 contactos con acceso por cliente.** Los dos ven lo mismo. Los demás son de respaldo.
- **El cliente siempre debe tener al menos un contacto con acceso.** Si intentas quitar o eliminar el último, la app te avisa y no lo deja: da acceso a otro primero.
- El correo del contacto es **con el que entra**. Si lo cambias, también cambia el de entrada. Un correo que ya pertenece a otra cuenta de la plataforma no se puede usar para dar acceso.
- Eliminar un contacto con acceso **también le quita el acceso**.
- **El supervisor también puede** crear clientes y dar acceso (es un permiso que se puede apagar en Roles y permisos). Cuando un supervisor crea un cliente o un acceso, **a ti te llega un aviso**.
- En **Usuarios** el rol *Cliente* **no se ofrece al crear**: los usuarios de un cliente nacen desde sus contactos. Al abrir uno ahí ves **"Se administra desde el cliente…"**: su nombre, correo y acceso se cambian en el contacto. En Usuarios solo puedes **restablecer su contraseña** (sección 5). Tampoco se puede dar de baja ni eliminar a su **único acceso** (da acceso a otro contacto primero).

> **IMPORTANTE:** hoy **no sale ningún correo** al crear el acceso. La contraseña se la entregas tú, por WhatsApp o en persona.

{{captura:A05-acceso-cliente|Tarjeta "Contactos y acceso a la intranet" y ventana de un contacto}}

## 12. A quién se avisa de los reportes del cliente

En la ficha del cliente, la tarjeta **"Avisos de reportes"** decide **a quién se avisa cuando un guardia levanta un reporte** en los sitios de ese cliente. Tú tocas **"Configurar"**; el supervisor solo puede verla.

1. Toca **"Configurar"**.
2. En **"Por defecto, avisar a"** elige una opción:
   - **"Solo supervisor"**: avisa al supervisor del sitio **y a ti, como administrador dueño del cliente**. El cliente no se entera.
   - **"Solo cliente"**: avisa a los usuarios de su acceso a la app. Tú y el supervisor **no** reciben el aviso del reporte nuevo.
   - **"Supervisor y cliente"**: avisa a ambos.
3. Si lo necesitas, en **"Excepciones por prioridad"** elige otra regla solo para **Baja, Media, Alta o Crítica**. **"Usar por defecto"** deja la regla general.
4. Toca **"Guardar"**. Verás **"Avisos actualizados"**.

**Lo que no depende de la regla:**

- Los **guardias asignados o que cubren el sitio ese día** siempre reciben el aviso del reporte nuevo.
- Cuando el **estatus de un reporte cambia**, **siempre** se avisa a quien lo reportó y al cliente.

**Contactos:** en la tarjeta **"Contactos"** puedes marcar **"Recibe notificaciones de reportes"** (necesita correo) y **"Responsable del servicio"**.

> **IMPORTANTE:** **hoy no sale ningún correo.** Los correos al cliente solo quedan "en cola" y no se envían hasta que se configure el servidor de correo (tarea pendiente). El cliente **se entera por la campanita de la app** (y por las notificaciones del celular, si las activó). No le prometas avisos por correo.

La tarjeta te muestra una advertencia amarilla si avisas al cliente pero **ningún contacto tiene correo** con "Recibe notificaciones".

{{captura:A06-avisos-reportes|Ventana "Avisos de reportes" con la regla por defecto y las excepciones}}

## 13. Ausencias

Las ausencias de los guardias (vacaciones, incapacidades, permisos) las **resuelve su supervisor** (A-198): le llega el aviso de la solicitud y las aprueba o rechaza. A ti te llega el aviso solo si el guardia **no tiene supervisor**, o si pasan **24 horas** sin que su supervisor la resuelva («Solicitud de ausencia sin atender», una sola vez). Tú puedes resolver **cualquiera** y registrarlas directo. Una **incapacidad aprobada** le avisa a RH.

Entra a **Asistencia → "Ausencias"**. Ves las ausencias de **todos los guardias**. Por omisión salen las **"Por aprobar"**; el filtro **"Todas"** muestra el resto.

### Aprobar o rechazar

Cada solicitud muestra el guardia, el tipo, las fechas, el motivo, quién la pidió y el **comprobante** (**"Ver comprobante"**).

1. Toca **"Aprobar"** (o **"Rechazar"**).
2. Al aprobar, la app te recuerda: *esos días no se le contarán como falta y las faltas que ya hubiera en ellos se justifican solas*. Confirma con **"Aprobar"**. Verás **"Ausencia aprobada"**, o **"Ausencia aprobada: se justificaron N falta(s)"**.
3. Al rechazar, elige el **"Motivo"**: *Falta el comprobante o no es válido, Las fechas no son correctas, No procede* u *Otro* (con **"Explica el motivo"** obligatorio). Confirma con **"Rechazar"**. Verás **"Solicitud rechazada"**.

El guardia y quien la pidió reciben el aviso. Al aprobar, **los supervisores de los sitios del guardia** reciben **"Ausencia justificada de un guardia"**, porque **su sitio puede quedar sin cubrir**: conviene revisar el calendario.

### Registrar una ausencia directo

1. Toca **"Registrar ausencia"** (el supervisor ve "Pedir ausencia").
2. Elige el **"Guardia"** y el **"Tipo de ausencia"**: *Vacaciones, Incapacidad médica, Cita o consulta médica, Permiso* u *Otro*.
3. Pon **"Desde"** y **"Hasta"** (máximo 180 días).
4. **"Motivo"**: obligatorio en *Permiso* y *Otro*.
5. **"Foto del comprobante"**: obligatoria en *Incapacidad médica* y *Cita o consulta médica*; opcional en *Permiso* y *Otro*; *Vacaciones* no la pide. Es una sola foto.
6. Si el guardia ya tiene faltas en esas fechas, la app te avisa en ámbar que **se justificarán solas**.
7. Toca **"Registrar"**. Verás **"Ausencia registrada y aprobada"**: **queda aprobada al guardarla**.

La ausencia no puede cruzarse con otra del mismo guardia (pendiente o aprobada).

### Cancelar

Puedes cancelar una **"Por aprobar"**, o una **"Aprobada" que todavía no empieza**. Toca **"Cancelar"**, elige el motivo (*Ya no se necesita, Se pidió por error, Otro*) y confirma con **"Cancelar ausencia"**. Una aprobada que **ya empezó no se puede cancelar**, porque sus faltas ya se justificaron.

{{captura:A07-ausencia-aprobar|Solicitud de ausencia con los botones "Aprobar" y "Rechazar" y el comprobante}}

## 14. Solicitudes de cobertura: elegir quién cubre

Cuando un supervisor manda a casa a un guardia, el sitio queda solo y necesita un guardia **de otro supervisor**, se crea una **solicitud** para ti.

1. Te llega **"Solicitud de cobertura"** a la campanita. Si pasan **2 horas** sin atenderla te llega **"Solicitud de cobertura sin atender"**, y se repite **cada 4 horas**.
2. Entra a **Asistencia → "Solicitudes de cobertura"**. Cada solicitud muestra el sitio, el día, quién la pide, por quién y el motivo.
3. Toca **"Elegir quién cubre"**. No abre una ventana: te lleva al **Calendario de cobertura**, ya posicionado en ese sitio y ese día.
4. En el turno **"Sin cubrir"** toca **"Asignar quién cubre"**. Se abre **"Enviar a cubrir"** (igual que en el manual del Supervisor, sección 4).
5. Elige al guardia en **"¿Quién cubre?"**, revisa **"Descansaría N h"** y toca **"Enviar a cubrir"**.

La solicitud se cierra sola como **"Atendida"**. El supervisor que la pidió recibe **"Tu solicitud de cobertura se atendió"**, y el guardia recibe **"Cubrirás un turno"**.

> **NOTA:** si el guardia al que mandaron a casa ya había checado ese día, puede que el calendario no marque el turno como "Sin cubrir" y no veas "Asignar quién cubre". En ese caso usa **"Enviar a cubrir"** de la pantalla Asistencia o de la ficha del sitio.

También puedes **"Cancelar solicitud"** (con motivo). Se avisa a quien la pidió.

## 15. Revertir una decisión

Si un supervisor (o tú) se equivocó al **justificar**, **confirmar una falta** o **aceptar un retardo**, solo **tú** puedes deshacerlo:

1. Abre la **ficha del guardia** y su **"Bitácora"** (Asistencia → toca al guardia).
2. En el evento, toca **"Revertir decisión"**.
3. Elige el **"Motivo"**: *Se decidió por error, Hay información nueva* u *Otro* (con **"Explica el motivo"** obligatorio, mínimo 3 letras).
4. Toca **"Revertir"**. Verás **"Decisión revertida: el evento volvió a quedar sin atender"**.

**Qué pasa:** el evento vuelve a **"Sin atender"** para que se decida de nuevo, queda una **nota** con tu motivo y el registro, y los recordatorios de incidencias lo vuelven a contar. **No se avisa a nadie.** Si se había aplicado una **medida disciplinaria**, **se queda en el historial** del guardia.

> **IMPORTANTE:** hay decisiones que **no se pueden revertir**: las que cerró el sistema solo, y **"Mandar a casa"** (porque la jornada ya se cerró).

{{captura:A08-revertir|Ventana "Revertir decisión" con el motivo}}

## 16. Avisos que te llegan

Los avisos llegan a la **campanita** (y como notificación del celular). Cada aviso le llega a **quien tiene el permiso de esa función** (A-168, A-213): si tu rol o tu cuenta no tiene un permiso, tampoco te llegan sus avisos, y así el super administrador puede dejar a alguien sin ruido. Ya no importa quién creó al guardia o al cliente. **El super administrador no recibe esos avisos mientras haya alguien más con el permiso**: solo le llegan cuando nadie más puede atenderlos (así no le llega todo lo de la empresa). Las **emergencias** solo llegan a quien tiene **«Recibir las emergencias»**, sea por su cartera o por su rol. **Lo que llega al supervisor del sitio, a los administradores solo les llega cuando el sitio no tiene supervisor.** Pero hay avisos que **siempre** les llegan:

| Aviso | Cuándo |
|---|---|
| **"Solicitud de ausencia"** | Cuando un guardia o un supervisor pide una ausencia. |
| **"Solicitud de cobertura"** y **"sin atender"** | Sección 14. |
| **"Horas extra por aprobar"** y **"Horas extra sin respuesta"** | Si tienes **«Decidir la jornada extraordinaria»**: las de un supervisor (o de un administrador o RH con turno) llegan **a ti, no a RH**, y las de un guardia solo si su sitio no tiene supervisor o ya pasaron **12 horas** sin respuesta. |
| **"Para tu información: horas extra aprobadas / rechazadas"** | Si tienes **«Reporte de jornada extraordinaria»**: quién decidió y el motivo, sin botón. |
| **"Incidencias sin atender"** | Un **solo aviso** que se actualiza (no se acumulan): a las 8:00 y a las 14:00 trae el total de retardos y faltas que nadie ha decidido y, si alguna lleva **más de 24 h**, también cuántas. Se resuelve solo cuando ya no hay pendientes. El celular suena una vez al día, a las 8:00. |
| **"Sitio sin guardia"** | Un supervisor mandó a casa a un guardia y dejó el sitio solo. |
| **"Persona sin aceptar el aviso de privacidad"** | Alguien (guardia, supervisor, administrador o RH) abrió la app sin haber aceptado el aviso y no puede checar. Dice quién es y su rol. |
| **"Reporte URGENTE de un cliente"** | Una queja urgente (y las demás, si el sitio no tiene supervisor). |
| **"Reporte nuevo"** y comentarios | De cualquier sitio, según la regla de avisos del cliente (sección 12). |
| **"Te pasaron una cartera"** | El super administrador te pasó clientes o usuarios. |

**Si un sitio no tiene supervisor,** te llegan además los avisos de asistencia (no se presentó, retardos, rostros por revisar…), de cambios de turno, de horas extra y de cobertura. Por eso conviene que **todos los sitios tengan supervisor** (**"Sin supervisor: los avisos le llegan al admin"** se ve en la tarjeta del sitio).

> **NOTA:** como todos los administradores reciben todo, ya no hay casos en que un aviso se quede sin administrador por no tener dueño. El "dueño" de cada cosa se sigue guardando, pero ya no decide a quién llegan los avisos.

## 17. Emergencias

> **EMERGENCIA:** cuando un guardia presiona su botón SOS, **a ti siempre te llega la alerta**, aunque el sitio tenga supervisor: a pantalla completa, con sirena y vibración, y como notificación urgente aunque la app esté cerrada. **No se quita hasta que toques "Voy en camino".**

Lo que haces es lo mismo que en el manual del Supervisor, sección 14: **"Voy en camino"**, llamar o ir al sitio, y al terminar **Asistencia → "Emergencias" → "Atender y cerrar"** con el resultado (*Atendida, Falsa alarma* u *Otro*).

**A quién le toca cada alerta:**

| Quién la lanza | Quién la recibe |
|---|---|
| Un **guardia** | Su supervisor del sitio y **todos los administradores**. |
| Un **supervisor** | **Todos los administradores**. |
| Un **administrador** | Los supervisores y los super administradores. |
| Un **super administrador** | Todos los administradores. |

Si **nadie la recibe en 60 segundos**, la alerta se repite cada minuto con el aviso **"SIN RESPUESTA"**, y se suma a los super administradores. También tienes tu propio botón **SOS** (mantenlo presionado 2 segundos).

### Lo que hace el C2

Ves lo mismo que el supervisor, pero de **toda la empresa**: la tarjeta **"Lo que hizo el C2 hoy"** en Inicio, la **bitácora** completa dentro de **C2 → Bitácora**, la **última nota** bajo cada sitio en Asistencia, la **campanita** ("Aviso del C2", "Respuesta del C2", "Reporte del C2") y, en cada SOS, **"Lo que ya se hizo"**. Los reportes del C2 llevan la etiqueta **C2** y son **internos**: los ven tú y el supervisor, no el cliente ni los guardias. Los avisos no se mandan a quien hizo la acción: si pruebas con tu propia cuenta, no te llegarán a ti.

## 18. Quejas, reportes y privacidad: lo que ves distinto

- **Quejas** (reportes de clientes): ves **todas**, no solo las de un sitio. Puedes **"Tomar a revisión"** y **"Resolver"** cualquiera, igual que el supervisor. Ves también las **fotos** que el cliente adjuntó (hasta 5). Si eliminas un cliente, un sitio o un usuario, también se borran las fotos de sus quejas. Te llega el aviso de las **urgentes** siempre, y el de las demás **solo si el sitio no tiene supervisor**.
- **Reportes** (de los guardias): ves todos. No hay diferencia con el supervisor.
- **Privacidad (A-189):** la lista cubre a **todo el personal que checa con rostro**: guardias, supervisores, administradores y RH, cada uno con su rol. El aviso de que alguien no aceptó llega a **RH y a los administradores**, no al supervisor (el supervisor ya no tiene esta pantalla). Quien no es guardia acepta el aviso al abrir su Checador.
- **Catálogos y Turnos:** son los mismos para todos. Para **borrar un turno** que usan sitios de otro supervisor hace falta que lo borre quien tenga ese alcance.
- **Reportes de asistencia y horarios PDF:** incluyen **todos los sitios y guardias**.

## 19. Mi cuenta

Tu menú de usuario (arriba a la derecha en el celular) trae **"Acceso rápido (PIN)"**, **"Cambiar contraseña"** y **"Cerrar sesión"**, como el de todos (parte común).

- **Cambiar contraseña:** pide la **actual**, la **nueva** y su confirmación. Mínimo **10 caracteres, una letra y un número**. Al guardarla **se cierran tus sesiones en los demás dispositivos**.
- **PIN:** 4 números, solo funciona en ese celular. Con 5 PIN incorrectos se bloquea el PIN de ese celular y hay que entrar con la contraseña.
- Tu aviso **"¿Guardar tu perfil en este celular?"** sale al entrar la primera vez. Si el celular es de uso compartido, elige **"No, solo esta vez"**.

## 20. Si eres super administrador

El super administrador es un administrador con más poderes: además de lo que ven todos los administradores, administra los roles, carga datos, configura el correo y mueve carteras. Además:

- **Eliminas definitivamente** usuarios, clientes y sitios siempre; los administradores normales solo dan de baja, a menos que les concedas ese permiso en **Roles y permisos**.
- **Solo tú creas o cambias administradores.** En **Usuarios**, el rol *Administrador* solo aparece para ti.
- **Nadie más puede modificar tu cuenta.** Un administrador normal ni siquiera te ve en la lista.
- En **Usuarios** y **Clientes** tienes una columna **"Administrador"** (de quién es cada uno, o **"Sin asignar"** en ámbar) y un filtro por administrador.
- Tienes el menú **"Mis administradores"**.
- Tienes el menú **"Roles y permisos"** (ver abajo).
- **No ves** Checador, Mis sitios, Ausencias propias ni Guardias del cliente: son herramientas del puesto de guardia o de cliente, no un nivel de acceso. Si algún día las necesitas, entra con una cuenta de guardia o de cliente.
- Tienes el menú **"Correo"** (en **"Más › Administración"** en el celular).

### Mis administradores (carteras)

> **NOTA:** desde A-150 esta pantalla está **oculta del menú**: ya no hay carteras que repartir porque todos los administradores ven todo. Se deja la explicación por si se vuelve a mostrar.

Entra a **Mis administradores**: *"Lo que ve y administra cada administrador. Tú ves todo."* Cada administrador es una tarjeta con **"N usuarios · N clientes · N grupos"**.

**Sin asignar:** si hay cosas que no tienen administrador, aparece una tarjeta ámbar. Dice cuántos usuarios, clientes y grupos son. **Solo tú los ves y siguen funcionando**, pero nadie los atiende. Toca **"Ver usuarios"** o **"Asignar"**.

**Pasar una cartera** (por ejemplo, cuando un administrador se va):

1. En la tarjeta del administrador, toca **"Pasar cartera"** (se desactiva si está vacía).
2. En **"Pasarla a"** elige un **administrador activo** (o **"Dejar sin asignar"**).
3. Deja marcada **"Pasar toda la cartera"** (usuarios, clientes con sus sitios, grupos y avisos pendientes). Si prefieres elegir piezas, desmárcala y elige de las listas: **Supervisores, Clientes, Guardias que no son de un supervisor, Otros usuarios y Grupos**. La casilla **"Llevar también lo que tiene detrás"** hace que al pasar un supervisor se vayan también sus guardias y los clientes que supervisa, y al pasar un cliente, sus accesos.
4. Toca **"Pasar todo"** (o **"Pasar lo elegido (n)"**).

Verás cuántos pasaron. **Es todo o nada.** El administrador que recibe tiene el aviso **"Te pasaron una cartera"**, y el de origen **"Cambió tu cartera"**.

**Al dar de baja a un administrador,** la app primero te pide qué pasa con su cartera (**"Antes de dar de baja a (nombre)"**). Si no la pasas, queda **sin asignar** y solo tú la ves.

> **NOTA:** no existe un selector para asignar a una persona a un administrador. La cartera de cada quien se fija **al crearlo** (quien lo crea es su dueño) y solo cambia con **"Pasar cartera"**.

### Correo (SMTP)

Entra a **Correo** para escribir los datos del servidor de correo de la empresa. Mientras no lo actives, **la app no envía correos y todo lo demás funciona igual**.

1. En **"Servidor de correo"** escribe el **Servidor (host)**, el **Puerto** y el **Cifrado** (al cambiar el cifrado, la app sugiere el puerto habitual: 587 con STARTTLS, 465 con SSL/TLS). Si el servidor pide usuario, escribe el **Usuario** y la **Contraseña**; si no, deja el usuario vacío.
2. En **"Remitente"** escribe el **nombre que se verá** y el **correo del remitente** (debe ser de un dominio que el servidor permita).
3. En **"Probar"** escribe tu correo y toca **"Enviar prueba"**. Usa lo que ves en pantalla aunque todavía no lo hayas guardado, y te dice con claridad si algo falla (*usuario o contraseña incorrectos*, *servidor no encontrado*, *no respondió a tiempo*…).
4. Marca **"Activar correo"** y toca **"Guardar"**.

La **contraseña se guarda cifrada y no se vuelve a mostrar**: después solo dice *"Hay una guardada"*; déjala vacía para no cambiarla. No puedes activar el correo si el servidor pide usuario y aún no hay contraseña. Cada guardado y cada prueba quedan en la auditoría.

> **NOTA:** esta pantalla solo deja listo el servidor de correo. Los correos concretos (por ejemplo, recuperar contraseña) se irán conectando después; hoy las contraseñas olvidadas se siguen resolviendo con **"Restablecer contraseña"**.

### Roles y permisos

Entra a **Roles y permisos** (en **"Administración"**). Arriba eliges el rol: **Administrador, Supervisor, Guardia, Operador C2, Cliente o Recursos Humanos**, con cuántas personas lo tienen. Cada rol muestra sus permisos agrupados por módulo (Usuarios, Clientes y sitios, Reportes, Asistencia, **Jornada extraordinaria**, Bitácora, Emergencias, C2, Documentos…):

- **Todos los permisos son casillas.** Ya no hay candados (A-209): se pueden encender y apagar. Un permiso que el rol **no puede tener** no aparece (los de los puestos de guardia y cliente —marcar asistencia, portal del cliente y levantar quejas— solo los tiene su rol).
- **«Recomendado»:** marca lo que el rol trae de partida. Lo recomendado es el punto de referencia, no una obligación.
- **«Extra: no es recomendado»** y **«Apagado: es recomendado»** señalan lo que se aparta de lo recomendado. Arriba del rol, un resumen dice **«Está como se recomienda»** o **«N permisos distintos a lo recomendado»**.
- Los marcados **«Delicado»** (eliminar, dar de baja, revertir) piden confirmar al encenderlos. Si **apagas un permiso recomendado**, también te muestra la lista y pide confirmar antes de guardar.
- **"Restablecer a lo recomendado"** deja el rol exactamente como viene de partida.
- Los permisos que ninguna pantalla pide hoy no se muestran.
- **«Cobertura de todos los sitios»** (módulo Asistencia) no lo trae ningún rol: se da **por persona** a quien coordina la cobertura de todos los sitios, normalmente un supervisor. Con él esa persona ve todos los clientes y sitios, arma sus puestos y guardias, cubre huecos, atiende casos y solicitudes de cobertura y recibe sus avisos; no ve las incidencias, ausencias ni horas extra de otros sitios, ni cambia los datos de clientes ajenos.

Pulsa **"Guardar cambios"**. Se aplica a las personas de ese rol **cuando renueven su sesión (hasta 15 minutos)** y queda en la auditoría con lo que cambió. Un despliegue o actualización del sistema **no vuelve a encender** lo que apagaste. Esta pantalla **solo la ve el super administrador**; el super administrador tiene todos los permisos y no se edita.

**Permisos de una sola persona (pestaña "Por persona").** Arriba de la pantalla hay dos pestañas: **"Por rol"** (lo de arriba) y **"Por persona"**. Ahí ves la lista de personas (con buscador y filtro por rol; los super administradores también aparecen). Al tocar a alguien ves sus permisos y puedes **agregarle** permisos que su rol no trae, o **apagarle** cualquiera de los que su rol sí trae (todos salen encendidos y se pueden apagar y volver a prender), **sin tocar a los demás de su rol**. Cuidado: si apagas lo que sostiene su puesto (por ejemplo «marcar asistencia» a un guardia), esa persona ya no podrá hacerlo.

**A un super administrador** también se le pueden apagar permisos. Sale con todo encendido (lo tiene todo por ser super) y solo se le puede **apagar** lo que no deba hacer; el botón **«Prender todo»** lo deja como antes. Esto no lo deja sin acceso: **Roles y permisos, las cargas, las carteras y el correo** dependen de ser super administrador, no de un permiso, así que siempre quedan (y puedes editar tus propios permisos sin riesgo de encerrarte). Aplica cuando esa persona renueve su sesión (hasta 15 minutos).
- Cada casilla dice **"del rol"** (lo trae su rol), **"agregado"** (solo a esa persona) o **"quitado"** (apagado solo a esa persona). Ya no hay candados: todo lo del rol se puede apagar.
- Quien tiene ajustes sale con la marca **"N personalizados"** en la lista. **"Volver a los del rol"** le quita todos sus ajustes.
- Lo personal **manda sobre el rol**: si después cambias el permiso del rol, quien ya tiene su ajuste conserva el suyo.
- Se aplica cuando la persona renueva su sesión (hasta 15 minutos) y queda en la auditoría.
- **Si le cambias el rol a alguien** (en Usuarios), **se borran sus permisos personalizados**: la app lo avisa antes de guardar.
- No se pueden agregar los permisos de los puestos de guardia y cliente (marcar asistencia, portal y quejas): son herramientas de ese puesto, no un nivel de acceso.

**Dar o quitar el super administrador:** en **Usuarios**, abre a un administrador activo y toca **"Hacer super administrador"** (o **"Quitar super administrador"**). Es la forma de entregar el control de la plataforma. **Siempre debe quedar al menos un super administrador**, y quien lo quita queda registrado. Quien deja de ser super administrador queda como **administrador** con los permisos de su rol (más los ajustes por persona que le des), y ya no ve **Roles y permisos, Cargar datos, Correo ni Mis administradores**; su sesión abierta conserva el poder hasta 15 minutos, así que conviene que cierre sesión y vuelva a entrar.

### Cargar datos desde el Excel

Solo el super administrador ve **"Cargar datos"** (menú, grupo **Administración**, junto a Roles y permisos). Sirve para dar de alta de una vez los **clientes, sus sitios, los supervisores y los guardias** que los supervisores y administradores llenaron en el **Excel de carga**. No cambia nada hasta que tú confirmas.

1. **Paso 1 · Sube el archivo.** Toca **"Elegir archivo…"**, escoge el Excel y el **administrador dueño** de todo lo que se cargue. Toca **"Revisar archivo"**.
2. **Paso 2 · Revisa y corrige.** El archivo se muestra **como una tabla**, igual que en Excel (con cuadrícula), con una pestaña por hoja (Clientes, Administradores y supervisores, Sitios, Guardias) y su número de errores. La tabla ocupa todo el ancho de la pantalla, el título se queda fijo al bajar y a la izquierda siempre ves el **número de fila**, un **ícono de estado** y el **bote de basura** para quitar la fila. El ícono dice qué pasará:
   - **✔ verde:** se crea.
   - **⊘ gris:** ya existe en el sistema; no se toca ni se duplica.
   - **⚠ ámbar:** se omite (por ejemplo, un guardia repetido en otra fila; su otro sitio se asigna después con su turno).
   - **✖ rojo:** tiene un error y no se carga hasta corregirla.

   **Las celdas con problema salen en rojo.** Al final de cada fila, la columna **"Qué corregir"** dice **todo lo que hay que arreglar** de esa fila, completo (la fila crece si hace falta). Al tocar una celda, la **barra de abajo de la tabla** (como la barra de fórmulas de Excel) muestra todo lo de esa fila: los errores, las observaciones y a qué queda ligado un guardia. Si hay una sugerencia, aparece **«Usar …»** (por ejemplo, el nombre bien escrito de un supervisor o las coordenadas invertidas): tócala y se aplica.
   - **Se corrige ahí mismo:** haz clic en cualquier celda y escribe; se revisa de nuevo sola un momento después. **Tab** pasa a la celda de al lado; **Enter** o la **flecha ↓** bajan a la misma columna de la fila siguiente (**Shift+Enter** o **↑**, a la anterior).
   - **"Siguiente error" y "Error anterior"** saltan de una celda en rojo a la siguiente, aunque esté en otra hoja. **"Solo con error"** deja a la vista únicamente las filas que faltan por arreglar.
   - Las **coordenadas** de cada sitio son obligatorias y deben estar en México. La zona que escribieron es solo de referencia: si no coincide con la real, sale un aviso.
   - Cada **guardia** muestra a qué queda ligado (su sitio y el cliente, o su supervisor si es comodín). Todo guardia lleva un **sitio**: el comodín pone uno de los sitios de su supervisor y toma a ese supervisor (no se queda en el sitio). El supervisor de cada sitio es obligatorio en la hoja Sitios.
   - El **correo** de supervisores y guardias se arma con la regla de la empresa (`nombre.apellido@platinumagency.com.mx`, con número si ya existe); sale en gris dentro de la celda y puedes escribir otro.
3. **Paso 3 · Cargar.** **"Cargar N filas válidas"** crea, en este orden: clientes (con su contacto principal, **sin acceso a la intranet**), administradores y supervisores, sitios (cada uno con su puesto **"General" sin horario**) y guardias (el fijo con su sitio, el comodín con su supervisor; **sin turno**). Lo que tiene error no se carga, y lo que depende de ello tampoco.

**Al terminar:**
- **"Descargar credenciales"**: un Excel con el correo y la **contraseña temporal** de cada persona nueva. **Se descarga una sola vez**: guárdalo en un lugar seguro. Cada quien cambia su contraseña al entrar. El archivo trae una hoja con todos, una hoja **"Personal"** (administradores, supervisores y RH) y **una hoja por supervisor con sus guardias** (con su sitio; los comodines dicen "Comodín"): así le das a cada supervisor solo su hoja, y al director la del personal.
- Si alguna fila no se pudo crear, la pantalla lo dice. Vuelve a subir el archivo: **lo ya creado se salta** y solo se intenta lo que faltó.
- **"Descargar filas con error"** (en el paso 2) baja en un Excel las filas que siguen mal, con el motivo, por si prefieres corregirlas allá.
- A cada supervisor le llega **un solo aviso** con los guardias nuevos a su cargo.

**Lo que sigue después de cargar:** asignar las zonas a los supervisores (en **Usuarios**), que los supervisores asignen turno a sus guardias pendientes (en el sitio, pestaña **Cobertura**), capturar lo que necesita cada sitio (sus puestos con horario) y dar acceso a los clientes, uno por uno.

> **IMPORTANTE:** subir el mismo archivo dos veces **no duplica nada**. Las personas se reconocen por su correo o por su nombre completo, y los clientes y sitios por su nombre.

## 21. Zonas

Una **zona** es un lugar donde pueden checar los **supervisores y administradores**, que se mueven todo el día y no tienen un sitio fijo. Todavía no se asignan a nadie ni cambian el Checador: por ahora solo las **defines y las ves en el mapa**. Entra a **Zonas** en el menú (**"Más"** en el celular). Solo la ve quien tiene el permiso **"Zonas"** (el administrador de partida).

**La pantalla.** A la izquierda hay un **panel con dos pestañas** y, a la derecha, el **mapa**; los dos miden lo mismo de alto y el panel tiene su propio scroll (en el celular, el mapa va arriba y el panel debajo). Sobre el mapa, abajo a la izquierda, flotan las casillas **"Zonas"** y **"Sitios"**, que los prenden o apagan, y el aviso de cuántos sitios no tienen coordenadas.

- **Pestaña "Zonas (n)":** la lista de zonas, cada una con su color, su radio y **cuántos sitios y clientes caen dentro**. Toca una zona para acercar el mapa a ella; **"Ver clientes"** te lleva a la otra pestaña ya filtrada a esa zona. **"Ver también las zonas de baja"** muestra las que se dieron de baja.
- **Pestaña "Clientes (n)":** una lista de **clientes** (el nombre comercial en grande, la razón social debajo y cuántos sitios tiene y en qué zonas caen). Toca un cliente para abrir sus **sitios**: de cada uno ves su **supervisor**, sus **coordenadas** y la **zona** donde cae (o *Fuera de las zonas*). Los sitios sin coordenadas también salen, marcados *Sin coordenadas*, para que sepas cuáles completar. Arriba puedes filtrar por **zona** y por **cliente**, buscar por texto (cliente, sitio o supervisor) y marcar **"Fuera de las zonas"** o **"Sin coordenadas"**; **"Quitar filtros"** los limpia. En cada sitio, **"Copiar"** copia sus coordenadas, **"Maps"** lo abre en Google Maps y **"Ver"** acerca el mapa a ese sitio. Esta pestaña solo aparece si también puedes ver clientes, y un administrador solo ve los de su cartera.

**En el mapa:** las zonas salen como círculos o formas de su color, con su nombre (que se oculta cuando acercas mucho). Los sitios son puntos del color de la zona donde caen (gris si no caen en ninguna); el nombre del sitio aparece al pasar el mouse. Tocar un punto abre la pestaña **"Clientes"** en ese sitio, lo resalta con un anillo y abre a su cliente; tocar una zona la selecciona. La zona de un sitio **sale de dónde está**: no se asigna a mano, y cambia sola si mueves o redibujas una zona.

**Crear una zona.** Toca **"Nueva zona"**:

1. Escribe el **"Nombre"** (por ejemplo, *Zona A* u *Oficinas Platinum*).
2. Marca **"Base principal"** si es la base (normalmente las oficinas de Platinum). **Solo una zona es la base**: si ya hay otra, la nueva la reemplaza y la app te lo dice.
3. Elige la **forma**:
   - **Círculo:** un centro y un radio. Toca el mapa para poner el centro, o pega las coordenadas de Google Maps, o toca **"Usar mi ubicación"**, o escribe la **"Latitud"** y la **"Longitud"**. El **"Radio (metros)"** va de **100 m a 50 km** (50000). En el mapa, **arrastra el punto del centro** para mover la zona y **el cuadrito del borde** para agrandarla o achicarla; el radio se actualiza solo.
   - **Dibujar la zona:** toca el mapa para poner **cada esquina** (mínimo 3, máximo 100). **Arrastra una esquina** para moverla; con **clic derecho** se quita. **"Quitar la última"** y **"Borrar todas"** ayudan a corregir.
4. En **"Notas"** puedes anotar qué clientes o colonias abarca (opcional).

> **Las oficinas de Platinum son la zona base.** Crea una zona **"Oficinas Platinum"**, **círculo de 150 m** con las coordenadas de la oficina, y márcala como **"Base principal"**. Es la única zona donde los **guardias** pueden **"Checar en oficinas"** (solo dentro de ese círculo). Si la base fuera un territorio grande (por ejemplo, 5 km), un guardia podría checar desde cualquier punto de él: **no uses como base una zona de territorio**. Zona Norte y las demás zonas de supervisores déjalas como zonas normales; no necesitas crear un cliente "Platinum".
5. Toca **"Guardar"**. Verás **"Zona creada"**.

**Editar, dar de baja y reactivar.** Toca **"Editar"** en la zona. Al guardar verás **"Zona actualizada"**. **"Dar de baja"** pide confirmar y **te dice las consecuencias**: qué supervisores se quedarían **sin zona activa**, que mientras no tengan otra sus checadas saldrán como *fuera de zona*, que los registros anteriores no cambian y que, si reactivas la zona, recuperan su asignación. La zona **no se borra**, solo deja de usarse, y se reactiva con **"Reactivar"** (se ve con la casilla de las zonas de baja). Una zona de baja no se edita hasta reactivarla. Todo queda en la auditoría.

**Supervisores y zonas.** A cada **supervisor** se le asignan **una o varias zonas**: es solo para saber dónde checó; **no le da acceso a clientes** (su cartera sigue igual). Los **administradores no necesitan zona**: el sistema solo registrará si checaron dentro de una zona o fuera de ellas. Se asigna desde dos lugares, que editan lo mismo:

- **Desde la persona:** en **Usuarios**, al crear o editar a un supervisor, la sección **"Zonas donde checa"** (obligatoria al asignar: no se guarda sin al menos una). En la lista de Usuarios, la columna **"Zonas"** dice dónde checa cada supervisor, o **"Sin zona"** si no tiene ninguna activa (así salen los supervisores que ya existían, hasta que les asignes una).
- **Desde la zona:** en la lista de zonas, cada una dice **cuántos supervisores** tiene y trae el botón **"Supervisores"**, que abre la lista de quiénes checan ahí, con **"Quitar"** y **"Agregar"**. Si quitas a alguien cuya única zona es esa, la app lo avisa antes (queda **"Sin zona"**, no se bloquea).

**Tu propio Checador.** Los administradores también checan en zonas (**"Más" → "Mi jornada" → Checador**). Funciona igual que el de los supervisores: sin sitio ni turno, sin bloquear por la ubicación y con el motivo solo si estás fuera de todas las zonas. Mira el manual del Supervisor, sección 23.

**Descargar Excel.** En la pestaña **Clientes**, el botón **"Descargar Excel"** baja la lista **con los filtros que tengas puestos** (zona, cliente, texto, fuera de las zonas, sin coordenadas). El archivo trae dos hojas:

- **"Sitios por zona":** una fila por sitio con **zona, cliente, sitio, coordenadas** (en una sola columna, con enlace al mapa), **supervisor del sitio**, **supervisores de la zona**, **administrador**, **número de guardias** y **sus nombres** (uno por renglón; no lleva teléfonos). Los sitios que no caen en ninguna zona van al final como *Fuera de las zonas* o *Sin coordenadas*. Los guardias son los que tienen asignación vigente hoy, directa o por grupo.
- **"Sitios dados de baja":** los sitios dados de baja y los de clientes dados de baja o suspendidos, con su situación.

Arriba dice qué filtros se aplicaron y el encabezado ya trae el filtro de Excel para que sigas filtrando ahí. Tú bajas solo lo de tu cartera; la jefa baja todo.

Arriba de la pantalla Zonas sale un aviso, **"N supervisores sin zona activa"**, con sus nombres y el enlace **"Ver en Usuarios"**. Un administrador de cartera solo ve y asigna a los supervisores de su cartera.

> **NOTA:** el mapa baja las calles de internet; sin conexión, las zonas se ven pero el fondo no carga. Un administrador que no es super administrador solo ve en el mapa los sitios de **sus clientes**.

## 21 bis. Rutas: a qué sitios va cada supervisor

**Quién la ve:** quien tenga el permiso **"Planear las rutas"**. No viene con ningún rol: el super administrador se lo da a una persona desde **Roles y permisos, Por persona**. Está en el menú como **Rutas**.

**Quién puede tener ruta.** Los **supervisores** aparecen solos (su rol trae el permiso **"Recorrer una ruta de sitios"**), y los **super administradores** también, a menos que les apagues ese permiso en **Roles y permisos, Por persona**. A un **administrador común** que también recorre sitios, dale ese permiso en **Por persona** (casilla encendida, marcada «agregado») y aparecerá en la lista.

**El panel (pantalla Rutas).** Tiene dos pestañas:
- **Hoy:** una **tarjeta por persona** que tiene ruta ese día, con su avance («4 de 6 sitios») y el último sitio donde marcó llegada. Cambia de día con las flechas. «**N personas sin ruta**» se abre al tocarlo y cada nombre lleva a su ruta. El botón **«Ver y editar ruta»** de la tarjeta abre la ruta de esa persona.
- **Semana:** una tabla con cada persona y, de lunes a domingo, **cuántos sitios tiene cada día** (con el día de hoy resaltado y un aviso ⚠ si alguien no tiene sitios en toda la semana). Toca un número para abrir su ruta en ese día.

**La ruta de una persona (botón "Ver y editar ruta", o "Planear rutas" para empezar con alguien nuevo).** En **una sola pantalla** ves y editas su **semana completa**, de lunes a domingo; esa semana **se repite sola**. Arriba cambias de persona con el selector y ves su avance de hoy.
- **Agregar sitio** (en cada día): eliges el sitio y, si quieres, una **nota corta** como «cada 15 días» o «1 vez al mes». La nota es solo un recordatorio: no calcula nada.
- Las **flechas** suben o bajan un sitio en su día. El **orden es solo una guía**: quien recorre marca en el orden que le convenga.
- El **lápiz** cambia la nota y la **X** quita el sitio de ese día.
- **Copiar la ruta de otro supervisor**: trae toda la semana de otra persona. Solo **agrega** lo que le falte: no borra nada de lo que ya tenía.
- **Pasar un día a otro supervisor**: eliges la fecha y quién cubre; los sitios de ese día pasan a esa persona **solo esa fecha** (la semana siguiente sigue con quien los tenía).
- **El mapa** va debajo de la semana. Toca el nombre de un día (o usa **"Día: …"**) para ver solo sus sitios, o **"Toda la semana"** para ver todos; al pasar el cursor por un punto ves en qué días va. **Verde** = ya visitado con evidencia, **azul** = pendiente. Además, en gris y discretos, salen los **demás sitios de la empresa** (con su nombre al pasar el cursor); en la esquina de abajo a la izquierda, **«Mostrar sitios»** los oculta o los muestra (queda como lo dejaste). Los mapas de Rutas, Zonas y Checadas de zonas muestran los sitios de partida; el supervisor ve en sus mapas solo los suyos.
- En el celular los días son **pestañas** y se ve uno a la vez.
- Todo queda en la auditoría.

**Avisos a quien recorre.** Cada cambio que haces a la ruta de alguien le llega a su campanita (y como notificación): **le asignas una ruta**, **le agregas o le quitas un sitio**, **le copias una ruta** o **le pasas un día**. Los cambios seguidos se juntan en un solo aviso para no llenarle la campanita. Si editas tu propia ruta, no te avisas a ti mismo.

**Lo que lleva hoy.** En la ruta de una persona, **debajo del mapa**, aparece **«Lo que lleva hoy»**: cada sitio donde ya marcó su llegada, con la hora y su **foto** (tócala para verla grande), y sus **visitas extra** con el motivo. En el mapa, esos sitios salen en **verde**. Las tarjetas del panel muestran el avance real («4 de 6»).

**Llegadas por revisar.** Si un supervisor marcó **sin internet** y su GPS no pudo confirmar que estaba en el sitio, su llegada queda **«sin verificar»** y aparece arriba del panel en **«Llegadas por revisar»** (de cualquier día; también en «Lo que lleva hoy» de su ruta y con un aviso en la campanita). Toca **Revisar** para ver **dónde marcó** (punto en el mapa con el círculo de la precisión del GPS y una línea al sitio), a cuántos metros estaba, la hora, **desde cuándo estaba sin conexión** y la foto. Luego **Aceptar** o **Rechazar** (con motivo: de la lista, o «Otro» escrito). **Solo cuenta si la aceptas**; al supervisor le llega el aviso con tu decisión y, si rechazas una de hoy, puede volver a marcarla. Lo mismo vale para una **visita extra** hecha sin internet.

**Advertencias automáticas.** Además, el sistema marca en rojo lo sospechoso (solo avisa, tú decides): **imposible llegar a tiempo** (dos sitios lejanos con muy pocos minutos de diferencia), **coordenadas repetidas** (la misma lectura de GPS al metro en otra llegada), **misma foto** (la misma foto en otra llegada) y **muchas sin verificar** (5 o más en 30 días). Salen en «Llegadas por revisar», al abrir Revisar y en «Lo que lleva hoy»; la tarjeta de la persona dice «N sin verificar en 30 días». También llegan por aviso. El supervisor no las ve. También advierte **«Foto sin cámara de la app»** cuando el celular no dejó abrir la cámara de la app y se usó la del celular (podría ser una foto de la galería). Las fotos normales traen impresos el sitio, la fecha y hora y las coordenadas.

**Cumplimiento.** En Rutas, la pestaña **Cumplimiento** muestra cómo le fue a cada supervisor en un periodo (esta semana, la pasada, últimos 30 días u otro de hasta 62 días): sitios visitados contra los que le tocaban y el porcentaje, con un recuadro por día (verde cumplió todo, ámbar faltó algo, rojo no visitó nada, morado solo visitas extra). Toca un día para ver el mapa (**rojo = no se visitó**) y la lista con la foto de cada visita; ahí mismo puedes revisar las llegadas pendientes. **Solo cuenta lo verificado o aceptado por ti**; lo rechazado y lo pendiente se muestran aparte y los días que aún no llegan no se cuentan.

**Cómo marca el supervisor.** Ve **"Mi ruta"** en su celular (ver la guía del supervisor). Solo puede marcar su llegada **dentro del sitio** (el radio de cada sitio, 100 m de partida) y con la **foto del sitio**. Si alguien visita un sitio que no le tocaba, lo registra como **visita extra**, eligiendo el sitio entre todos (no hace falta que tenga uno cerca), y a los administradores les llega un aviso en la campanita. Si su GPS no confirma que estaba en ese sitio, o no pudo ubicarse, la visita se envía igual pero queda **«sin verificar»** y aparece en **«Llegadas por revisar»** para que la aceptes o la rechaces.

**Todavía no hace:** el cumplimiento de las rutas (cuántos sitios se cumplieron en el periodo), que viene después.

## 22. Checadas de zonas: quién checó dónde

Entra a **Checadas de zonas** (menú **"Operación"**; en el celular, **"Más"**). La ven **tú y la jefa** (super administrador). Tú ves a tu gente y a ti mismo; la jefa ve a todos.

**La pantalla.** Muestra **un día a la vez**: cambia de día con las flechas o con la fecha, y filtra por **zona** o por **nombre**. Arriba dice el horario base del día y un resumen: **a tiempo, tarde, faltas y con alertas**.

- **Supervisores y administradores.** Cada persona sale con su **entrada, comida y salida** (hora, **dónde estaba**: la zona, *Fuera de zona* con su motivo o *Sin ubicación*, y una foto chica), las **horas trabajadas** (entrada a salida menos la comida) y su **estado**. Toca una fila para ver el detalle con las **fotos grandes** y las alertas.
- **Quien lleva turno.** Bajo su nombre sale el **turno** con su horario (por ejemplo *Nocturno (21:00 a 09:00)*). Se le evalúa con ese horario: la falta le llega hasta que termina su jornada, y la jornada que cruza la medianoche pertenece al **día de su entrada** (la comida y la salida de madrugada se suman a esa entrada). Una entrada sin salida sigue "En curso" hasta 30 horas.
- **Oficinas de Platinum (guardias).** Aparte salen los guardias que checaron en las oficinas, con su motivo y la hora de entrada y salida.

| Estado | Cuándo sale |
|---|---|
| **A tiempo** | Llegó dentro de la tolerancia (de partida, hasta 9:10). |
| **Tarde** | Llegó después; dice **cuántos minutos** desde la hora de entrada (9:22 = "22 min"). |
| **Falta** | Es día de trabajo, no checó entrada y **ya pasó la hora de salida** (o el día ya pasó). |
| **Sin checar aún** | Todavía no llega la hora de salida y no ha checado. |
| **No checa** | Tiene marcado que no checa. |
| **Día sin trabajo** | Fin de semana o festivo: nadie sale con falta. |

También puede salir **"En curso"** (ya entró y no sale todavía), **"Sin salida"** (entró y no checó salida en un día que ya pasó) o **"Comida larga"**.

**Ajustes** (botón arriba a la derecha):

- **Horario base**, el mismo para todos: hora de entrada y de salida, días de trabajo (de partida, lunes a viernes), **tolerancia** de llegada (10 min) y **comida** (60 min; si dura más, sale "comida larga").
- **Días sin trabajo (festivos).** Agrega la fecha y el nombre; ese día nadie sale con falta. Se quitan con el bote de basura.
- **Quién no checa.** Marca a quien no deba checar para que no salga con falta (también está en el detalle de cada persona).

> **IMPORTANTE:** esta pantalla **calcula al momento**: no guarda retardos ni faltas ni manda avisos. Si cambias el horario o agregas un festivo, los días ya pasados se vuelven a calcular. Las vacaciones y los permisos por persona todavía no existen: quien esté de vacaciones saldrá con falta, y puedes apagarlo con **"Esta persona no checa"** mientras tanto.

## 22 bis. Horas extra del personal

Cuando un supervisor, un administrador o alguien de RH **lleva un turno** (campo "Turno de checadas" en Usuarios) y sigue trabajando pasada la hora de salida de su turno, lo que trabaja de más son **horas extra** y alguien debe aprobarlas. Quien **no lleva turno** no genera horas extra: no se sabe cuándo se pasó de su hora.

En Asistencia aparece **"Horas extra del personal por decidir"** (con el número) **solo cuando tienes algo pendiente**. Ves **solo lo pendiente que te toca**: ni historial ni reporte (eso es del **anexo de jornada extraordinaria** de RH).

**Cuándo se generan**
- Pasados **15 minutos** de la hora de salida de su turno sin que haya checado su salida, el sistema abre el registro (**"Abierta"**) y **te avisa** que sigue en turno.
- Al checar su salida, si fue después de esos 15 minutos, quedan **"Por aprobar"** con las horas exactas.
- Si pasan **30 horas** sin checar salida, queda **"Sin salida"**: se revisa con la persona y se puede rechazar.

**A quién le llega (A-202)**

| De quién | Decide |
|---|---|
| Un guardia | Su supervisor (si el sitio no tiene supervisor, los administradores) |
| Un supervisor | **Los administradores** (eres el jefe de los supervisores) |
| Otro administrador o alguien de RH | **Los demás administradores** (si no hay otro, RH) |

**RH nunca decide de primera línea ni las suyas.** Si **pasan 12 horas** sin respuesta, el aviso sube a RH y a quien decide, y **RH ya puede decidirlas**. El aviso llega solo a quien tiene el permiso de **«Decidir la jornada extraordinaria»** (no a todos los administradores).

**Reporte de jornada extraordinaria (anexo).** Si el super administrador te da el permiso **«Reporte de jornada extraordinaria»**, en **Reportes oficiales → Nuevo reporte** aparece la casilla **«Agregar el anexo de jornada extraordinaria»**: todo el tiempo extra del periodo, con su estado, quién decidió y el motivo, de uso interno. El reporte normal cuenta, como máximo, lo que dura el turno de cada día; lo que pasa de la hora de salida va solo al anexo. La bitácora del guardia y la del perfil **no muestran** las líneas de horas extra a quien no tiene ese permiso.

**Qué haces**
- **"Aprobar"** (solo las "Por aprobar"): puedes agregar una nota.
- **"Rechazar"**: **el motivo es obligatorio** (se les muestra a la persona). También se rechazan las abiertas o sin salida.
- Nadie aprueba ni rechaza sus propias horas extra.
- La persona y RH reciben un aviso con tu decisión y todo queda en la auditoría.

## 23. Lo que la app todavía no tiene

Para que no lo busques en vano, hoy **no existen en la app**:

| Cosa | Situación actual |
|---|---|
| **Pantalla de auditoría** | Cada acción administrativa **sí se registra** (altas, bajas, restablecer contraseñas, eliminar, pasar cartera, inicios de sesión…), pero **todavía no hay una pantalla para consultarla**. |
| **Envío de correos** | **No sale ningún correo** (avisos al cliente, contraseñas, etc.). Los avisos llegan por la **campanita** y las **notificaciones del celular**. Es una tarea pendiente. |
| **Recuperar contraseña por correo** | No existe: la contraseña temporal la genera el administrador (sección 5). |
| **Respaldos automáticos** | No hay una pantalla de respaldos. Los respaldos del servidor los gestiona quien lo administra, y **hoy no hay un respaldo automático configurado**. Confírmalo con quien administra el servidor. |

## 24. Si algo sale mal

> **SI ALGO SALE MAL:** estas son las situaciones más comunes y qué hacer.

| Qué pasa | Qué hacer |
|---|---|
| **Alguien olvidó su contraseña** | **Usuarios** → la persona → **"Restablecer contraseña"** → mándale la temporal (sección 5). |
| **Alguien no puede entrar y dice "Cuenta bloqueada"** | Si es un **guardia**, no se desbloquea solo: usa **"Restablecer contraseña"**. Si es otro rol, espera 15 minutos o restablece su contraseña para desbloquearla al momento. |
| **"Tu usuario está dado de baja"** | Reactívalo en **Usuarios** (filtro **"De baja"**) si debe volver. |
| **Perdí la contraseña temporal que generé** | Ya no se puede ver. Usa **"Restablecer contraseña"** y genera otra. |
| **Alguien perdió su celular** | **Usuarios** → **"Celulares"** → **"Quitar todos"** (sección 7). |
| **Eliminé algo por error** | **No se puede deshacer.** Por eso solo se usa para pruebas. Para lo real, **"Dar de baja"**. |
| **Un supervisor justificó o confirmó mal** | Abre la bitácora del guardia y usa **"Revertir decisión"** (sección 15). |
| **No me llegan avisos de un sitio** | Es normal si el sitio **tiene supervisor**: a él le llegan. Revisa la sección 16. |
| **El cliente dice que no le llegan correos** | **Hoy no salen correos.** Se avisa en la campanita de su app. |
| **No veo a una persona o un cliente** | Los administradores ven todo; si eres supervisor, solo ves lo de tus sitios y de tu administrador. Revisa que tengas el rol correcto con el super administrador. |
| **Un cliente ya tiene 2 accesos y necesito otro** | Da de baja uno en **Usuarios** (sección 6) y crea el nuevo. |


## Escáner PDR (entrar con tu sesión de Platinum)

Si tienes el permiso **«Escáner: inspeccionar»** o **«Escáner: administrar»** (el **administrador** trae «administrar» de partida y el **supervisor** «inspeccionar»; los demás roles lo traen apagado y se dan en **Roles y permisos**, por rol o por persona), aparece el botón **Escáner PDR** en la barra (en el celular, en **Más**). Al tocarlo entras a Escáner **sin otra contraseña**: como inspector (solo la app) o como administrador del cliente Platinum (panel y app; si tienes los dos permisos, administrador). Tu nombre y tu correo los manda Platinum. Si te quitan el permiso o te dan de baja, ya no puedes entrar desde ahí. El super administrador de Escáner es aparte y no se hereda de Platinum.
