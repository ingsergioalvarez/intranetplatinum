# Estado actual — ¿Dónde nos quedamos?

> Se sobrescribe al final de cada sesión. El historial completo está en [CHANGELOG.md](../CHANGELOG.md).

**Última actualización:** 2026-12-05.
**Fase actual:** Platinum corre en el **servidor A** (`72.60.175.105`, `/opt/apps/platinum`, usuario `platinum` con llave; Docker: MySQL, API, web y túnel de Cloudflare, en `platinum.grupocomunicalo.mx`). Rama de trabajo: `Alexis-Cambios` (chat de Platinum).

**Última tarea (2026-12-05), lista para subir (sin migraciones):** A-187 textos por rol («persona» y el rol junto al nombre), A-188 checador sin falsas acusaciones (gestos solo de cabeza, parecido bajo no bloquea y queda como «Verificación baja», «rostro de otra persona» solo con parecido casi idéntico < 0.35, un aviso a RH tras 3 seguidas), A-190 precisión de la ubicación del sitio y A-191 **el checador usa la guía del registro** (mensajes de distancia y luz, gesto sin tiempo límite, «No te muevas… 2, 1», sin pantalla oscura). 1153+ pruebas pasan.

**Por probar con la cámara real (celular):** el checador completo de A-191 (mensajes, flecha que se quita, cuenta y foto sola, lentes), además de lo anterior del registro (A-175 a A-186).

## Siguiente paso

1. Subir A-187, A-188, A-190 y A-191 (`git archive` + `scp` + `docker compose up -d --build api web`; ver `docs/DESPLIEGUE.md`).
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
