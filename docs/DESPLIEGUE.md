# Despliegue de Platinum (F4-04)

Platinum corre en el **servidor A** (`72.60.175.105`, IP pública) desde el 2026-11-30 (A-155, D-029), como un proyecto de
Docker Compose llamado `platinum` en `/opt/apps/platinum`, con nombres y volúmenes propios. Antes corría en el servidor de la
oficina (`192.168.251.17`, SSH 2255): quedó **apagado, sin borrar**, como plan de regreso.
Archivos en [deploy/](../deploy/). Decisión de la base de datos: D-008b.

## Servidor A: reglas

- Se entra como el usuario `platinum` (solo con llave): `ssh -i "%USERPROFILE%\.ssh\platinum_a" platinum@72.60.175.105`.
  Ese usuario está en el grupo `docker`, así que técnicamente alcanza todos los contenedores de A: **solo se tocan los
  `platinum-*`**.
- En A también viven el ERP de respaldo (`/opt/apps/erpmodular`, contenedores detenidos a propósito: **no se levantan**, chocarían
  con el servidor principal), `learning`, `keycloak`, `evaluacion_cxp` y `npm`. No se tocan, ni `/root/.ssh`, ni el crontab de
  root. **Nunca** `docker system prune`, `docker container prune` ni `docker volume prune`.
- Puertos que el ERP necesita libres: 3306 (local), 3002 y 8082. Platinum solo publica `127.0.0.1:5190`; el público entra por el túnel.
- Carpetas: `/opt/apps/platinum` (código y `deploy/.env`), `secretos/` (credenciales del túnel), `respaldo/` (respaldos de la mudanza).
- El `.env` de producción y las credenciales del túnel son secretos: no van a git ni al chat.
- La zona horaria de A es UTC; Platinum fija `America/Mexico_City` dentro de sus contenedores, no se cambia la del servidor.
- Un reinicio de A tumba unos minutos los demás servicios; no reiniciar sin avisar a quien lo administra.

| Contenedor | Qué es | Se ve desde fuera |
|---|---|---|
| `platinum-mysql-1` | MySQL 8.4, volumen `mysql-data` | No (solo la API lo alcanza) |
| `platinum-api-1` | API Node (tsx), volumen `uploads` con las fotos | No (solo el sitio web) |
| `platinum-web-1` | nginx con el build de la web; reenvía `/api` a la API | `127.0.0.1:5190` en el servidor |
| `platinum-tunnel-1` | `cloudflared` con el túnel propio `platinum` | `https://platinum.grupocomunicalo.mx` |

Túnel: `platinum` (id `fe51bf90-21ae-4768-9202-250300febaf3`, creado el 2026-10-28). El registro DNS
`platinum` debe ser un CNAME con proxy hacia `fe51bf90-21ae-4768-9202-250300febaf3.cfargotunnel.com`.
El archivo de credenciales (`~/.cloudflared/<id>.json`) es secreto: no va a git ni al chat.

Estado: publicado el 2026-10-28; se entró al dominio desde el celular. En la primera construcción faltaba copiar
`tsconfig.base.json` a las imágenes (ya corregido en los Dockerfiles).

## Primera vez

1. **En la PC** (después de hacer commit de lo que se quiere subir), desde la raíz del repositorio:
   `git archive --format=tar.gz -o platinum.tar.gz HEAD` y
   `scp -P 2255 platinum.tar.gz sergio@192.168.251.17:~/`
2. **En el servidor:** `mkdir -p ~/platinum && tar -xzf ~/platinum.tar.gz -C ~/platinum && rm ~/platinum.tar.gz`
3. `cd ~/platinum/deploy && cp .env.example .env`, y llenar `.env` (secretos con `openssl rand -hex 24`;
   `id -u` e `id -g` para `PLATINUM_UID` y `PLATINUM_GID`).
4. `docker compose up -d --build` (la primera vez tarda varios minutos).
5. Tablas y usuario administrador:
   `docker compose exec api npm run db:deploy` y `docker compose exec api npm run db:seed`
6. Revisar: `docker compose ps`; `curl -s http://127.0.0.1:5190/api`;
   `docker compose logs tunnel --tail 20` (debe decir que registró conexiones).
7. Quien administra Cloudflare apunta el CNAME `platinum` al target del túnel.

## Actualizar a una versión nueva

Repetir 1 y 2 (en la misma carpeta; el `.env` y los volúmenes se conservan: extraer encima), y
`cd ~/platinum/deploy && docker compose up -d --build`. Si hay migraciones nuevas:
`docker compose exec api npm run db:deploy`.

## Actualizar a una versión nueva en A (el flujo que se usa)

**EN LA PC** (`...\intranetplatinum-platinum>`, ya con el commit hecho):

1. `git archive --format=tar.gz -o "%USERPROFILE%\platinum-codigo.tar.gz" HEAD apps packages deploy docs/manual package.json package-lock.json tsconfig.base.json .dockerignore`
2. `scp -i "%USERPROFILE%\.ssh\platinum_a" "%USERPROFILE%\platinum-codigo.tar.gz" platinum@72.60.175.105:/opt/apps/platinum/`
3. `ssh -i "%USERPROFILE%\.ssh\platinum_a" platinum@72.60.175.105` (abre la sesión en A)

**EN A, como `platinum`:**

4. `cd /opt/apps/platinum && rm -rf apps packages docs && tar xzf platinum-codigo.tar.gz && rm platinum-codigo.tar.gz && cd deploy` (el `rm -rf apps packages docs` es necesario: si no, los archivos que se borraron del código se quedan en A y pueden romper la construcción; `deploy/.env`, `secretos/`, `respaldo/` y `respaldos-auto/` no se tocan)
5. `docker compose up -d --build api web` (solo si cambió el túnel o el compose: `docker compose up -d --build`)
6. Si hay migraciones nuevas: `docker compose exec -T api npm run db:deploy` y `docker compose exec -T api npm run db:seed`
7. `docker compose ps`; `curl -s http://127.0.0.1:5190/api/` (debe contestar `en línea`).

El `.env`, `secretos/`, `respaldo/` y los volúmenes no están en el paquete: no se tocan. Pegar los comandos de uno en uno en CMD.
Solo se tocan los contenedores `platinum-*`.

## Actualizar desde GitHub (SIN USO desde 2026-11-30)

> No se usa: en A se sigue subiendo con el flujo de «Actualizar a una versión nueva en A». Se conserva por si algún día se retoma.

Reemplaza al `tar.gz` y al `scp`: la PC sube a GitHub y el servidor se actualiza solo con un comando.

**Una sola vez, en el servidor** (el `.env` y los volúmenes no se tocan; los archivos extraídos antes coinciden con el repositorio):

1. Si el repositorio es privado, una llave de solo lectura para ese servidor:
   `ssh-keygen -t ed25519 -f ~/.ssh/id_platinum_deploy -N ""` y `cat ~/.ssh/id_platinum_deploy.pub`; esa línea se agrega en GitHub,
   repositorio `intranetplatinum`, Settings, Deploy keys (sin permiso de escritura). En `~/.ssh/config`:
   `Host github-platinum` / `HostName github.com` / `User git` / `IdentityFile ~/.ssh/id_platinum_deploy`.
2. Convertir la carpeta en un clon:
   `cd ~/platinum && git init -q && git remote add origin git@github-platinum:ingsergioalvarez/intranetplatinum.git`
   (si el repositorio es público, la URL `https://github.com/ingsergioalvarez/intranetplatinum.git`),
   luego `git fetch origin Alexis-Cambios && git checkout -f -B Alexis-Cambios origin/Alexis-Cambios`.

**Cada vez que se sube algo:**

1. En la PC: `git push origin Alexis-Cambios`.
2. En el servidor: `bash ~/platinum/deploy/actualizar.sh` (trae la rama, reconstruye, aplica migraciones y seed, y muestra el estado).

Si el script dice que hay archivos cambiados a mano en el servidor, no los borra: se revisan primero.

## Entrar desde fuera de la oficina — DESCARTADO (D-029)

> **Descartado el 2026-11-30:** Platinum ya está en A, que tiene IP pública; no hace falta SSH por el túnel ni el DNS `ssh-platinum`
> ni Access (nunca se crearon). Se conserva el texto solo como historia. Ahora: `ssh -i "%USERPROFILE%\.ssh\platinum_a" platinum@72.60.175.105`
> y, cuando esté el clon de GitHub, el atajo `ssh platinum` de la PC apunta ahí (ver abajo).

El servidor está en una red privada (`192.168.251.x`) y ninguna otra máquina de la oficina llega a su puerto 2255, así que el
SSH sale por el mismo túnel de Cloudflare que la web, con el nombre `ssh-platinum.grupocomunicalo.mx`. Ya está en
`deploy/cloudflared.yml` y `docker-compose.yml`; se activa con el siguiente despliegue.

**Una sola vez, en la oficina:**

1. Subir esta versión al servidor (con `scp`, como siempre) y `docker compose up -d --build`.
2. En Cloudflare, DNS: un CNAME `ssh-platinum` hacia `fe51bf90-21ae-4768-9202-250300febaf3.cfargotunnel.com` (con proxy), o
   `cloudflared tunnel route dns platinum ssh-platinum.grupocomunicalo.mx`.
3. En Cloudflare Zero Trust, Access, una aplicación autoalojada para `ssh-platinum.grupocomunicalo.mx` que solo deje entrar a
   los correos autorizados: sin esto, cualquiera en internet vería la puerta del SSH (aunque aún necesite llave).
4. Revisar `docker compose logs tunnel --tail 20` sin errores y probar desde la PC (abajo). Si el firewall del servidor (`ufw`)
   bloquea a los contenedores, permitir el puerto 2255 desde la red de Docker (`172.16.0.0/12`).
5. Hacer el paso único de "Actualizar desde GitHub" (arriba).

**En la PC, una sola vez:** instalar `cloudflared` (`winget install Cloudflare.cloudflared`) y agregar a `C:\Users\<usuario>\.ssh\config`:

```
Host platinum
    HostName ssh-platinum.grupocomunicalo.mx
    User sergio
    IdentityFile ~/.ssh/pdr_deploy_key
    ProxyCommand "C:\Program Files (x86)\cloudflared\cloudflared.exe" access ssh --hostname %h
```

La primera vez abre el navegador para validar el correo (Access). Después: `ssh platinum` entra al servidor, y
`deploy\subir-produccion.cmd` sube la rama y actualiza el servidor en un solo paso.

## Notificaciones push (A-20): claves, una sola vez

Después de construir con el código que trae el push (`docker compose up -d --build`):

1. `docker compose exec -T api npx web-push generate-vapid-keys --json > /tmp/vapid.json`
2. Pasar las dos claves al `.env` sin mostrarlas, y borrar el archivo temporal:
   `python3 -c "import json;d=json.load(open('/tmp/vapid.json'));print('VAPID_PUBLIC_KEY='+d['publicKey']);print('VAPID_PRIVATE_KEY='+d['privateKey']);print('VAPID_SUBJECT=mailto:no-reply@grupocomunicalo.mx')" >> .env; rm /tmp/vapid.json`
3. `docker compose up -d` (recrea la API con las claves) y `docker compose exec api npm run db:deploy` (tabla `suscripciones_push`).

No cambiar las claves después: cada celular tendría que volver a activar las notificaciones.
Cada persona las activa desde la campanita ("Activar").

## Pendiente

- Respaldo de MySQL y de las fotos: **ya hay uno diario en A** (`deploy/respaldar.sh`, 3:00 a.m. de México, 14 días, en `/opt/apps/platinum/respaldos-auto/`). Falta la copia fuera de A (servidor por definir).
- SMTP para correos y recuperación de contraseña.
