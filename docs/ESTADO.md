# Estado actual — ¿Dónde nos quedamos?

> Se sobrescribe al final de cada sesión. El historial completo está en [CHANGELOG.md](../CHANGELOG.md).

**Última actualización:** 2026-12-05.
**Fase actual:** Platinum corre en el **servidor A** (`72.60.175.105`, `/opt/apps/platinum`, usuario `platinum` con llave; Docker: MySQL, API, web y túnel de Cloudflare, en `platinum.grupocomunicalo.mx`). Rama de trabajo: `Alexis-Cambios` (chat de Platinum).

**Última tarea (2026-12-05), lista para subir (sin migraciones):** A-187 textos por rol («persona» y el rol junto al nombre), A-188 checador sin falsas acusaciones (gestos solo de cabeza, parecido bajo no bloquea y queda como «Verificación baja», «rostro de otra persona» solo con parecido casi idéntico < 0.35, un aviso a RH tras 3 seguidas), A-190 precisión de la ubicación del sitio A-191, A-193 (el detector de pantalla ya no acusa con duda: pasa con «Posible pantalla»; un aviso por racha) y **A-192: el checador por fases, con calma** (guía de posición con mensajes que duran 2 s, «Perfecto, no te muevas», reconocimiento y saludo, un gesto sin tiempo límite, «¡Bien!», regresar al frente, cuenta 3-2-1, foto y revisión con Registrar o Repetir). 1157 pruebas pasan.

**Ausencias (A-198, A-199) y contador de Incidencias (A-200):** el supervisor resuelve las de sus guardias, el administrador se entera a las 24 h y las pestañas de Incidencias cuentan solo lo pendiente. Se sube junto con la Fase 1 de Asistencia.

**Asistencia por quién decide (A-196, Fase 1), lista para subir con `db:seed`:** botones en Operación y Personal, Incidencias en pestañas, menús limpios por rol, RH con asistencia en solo lectura y reportes oficiales. **Falta la Fase 2 (A-197): la tabla «Todo el personal».**

**Pantalla de RH (A-195), lista para subir:** Inicio propio, Alertas de rostro (lista, persona, marcar revisadas, actualizar registro), menú de RH y alertas escondidas al supervisor. **Al subirla hay que correr `db:seed`** (permisos nuevos de RH). Por probar con una cuenta de RH real.

**Por probar con la cámara real (celular):** el checador completo de A-192 (fases y ritmo, mensajes que no parpadean, flecha, cuenta 3-2-1, repetir foto, lentes); si los tiempos se sienten lentos o rápidos, se ajustan en `EscanerRostro.tsx`, además de lo anterior del registro (A-175 a A-186).

## Siguiente paso

1. Subir A-187, A-188, A-190, A-191, A-192 y A-193 (`git archive` + `scp` + `docker compose up -d --build api web`; ver `docs/DESPLIEGUE.md`).
2. **A-189:** aviso de privacidad para todo el personal que checa con rostro (hoy solo guardias).
3. A-178 (secuencia de fotos del registro más suave) tras las pruebas del usuario.
4. Documentar en el manual del guardia el flujo de revisión de fotos del registro.

## Cómo se sube a producción

`git archive` + `scp` + `docker compose` hacia A (ver `docs/DESPLIEGUE.md`, «Actualizar a una versión nueva en A»). La extracción en el servidor se corre **una sola vez** (borra `apps packages docs` antes de descomprimir).

## Otros pendientes

- **Aviso de privacidad (A-68):** sigue como «Borrador»; falta el texto final.
- Copia de respaldos fuera del servidor A; borrar el servidor viejo de la oficina cuando pasen unos días.
- Correo SMTP (A-41), probar la cámara de rutas (A-162) en celular real, manual (A-44) al final.
- Escáner PDR (proyecto aparte, solo desde la oficina): texto de ejemplo `/escaner/entrar` y correo cortado en la barra lateral.
- Quien use reconocimiento de rostro sin internet debe haber abierto Checar una vez con señal (los modelos pesan 32 MB).
