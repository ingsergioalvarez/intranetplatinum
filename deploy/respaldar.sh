#!/usr/bin/env bash
# Respaldo diario de Platinum en el servidor A (A-155): base de datos (mysqldump) y fotos (volumen uploads).
# Se instala en /opt/apps/platinum/respaldar.sh y corre con el cron del usuario `platinum` (no el de root).
# Guarda en /opt/apps/platinum/respaldos-auto, verifica cada archivo y borra solo los de esa carpeta con más de 14 días.
# No detiene la app: mysqldump usa --single-transaction. OJO: queda en el mismo servidor; falta la copia fuera de A.
set -euo pipefail
umask 077

DIR=/opt/apps/platinum/respaldos-auto
DIAS=14
F=$(date +%Y%m%d-%H%M)
mkdir -p "$DIR"
cd "$DIR"

echo "== $(date '+%F %T') inicio del respaldo $F"

docker exec platinum-mysql-1 sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --default-character-set=utf8mb4 platinum_intranet' 2>/dev/null | gzip > "base-$F.sql.gz.tmp"
docker cp platinum-api-1:/data/uploads - | gzip > "uploads-$F.tar.gz.tmp"

# Verificar antes de dar por bueno el respaldo.
gzip -t "base-$F.sql.gz.tmp"
gzip -t "uploads-$F.tar.gz.tmp"
tablas=$(zcat "base-$F.sql.gz.tmp" | grep -c '^CREATE TABLE')
if [ "$tablas" -lt 20 ]; then
  echo "ERROR: el respaldo trae solo $tablas tablas; se descarta" >&2
  rm -f "base-$F.sql.gz.tmp" "uploads-$F.tar.gz.tmp"
  exit 1
fi
archivos=$(zcat "uploads-$F.tar.gz.tmp" | tar -t | grep -vc '/$' || true)

mv "base-$F.sql.gz.tmp" "base-$F.sql.gz"
mv "uploads-$F.tar.gz.tmp" "uploads-$F.tar.gz"
sha256sum "base-$F.sql.gz" "uploads-$F.tar.gz" > "SHA256-$F.txt"

# Limpieza: solo archivos de respaldo de esta carpeta, más viejos que $DIAS días.
find "$DIR" -maxdepth 1 -type f \( -name 'base-*.sql.gz' -o -name 'uploads-*.tar.gz' -o -name 'SHA256-*.txt' \) -mtime +"$DIAS" -delete

echo "== listo: $tablas tablas, $archivos archivos de fotos"
ls -la "base-$F.sql.gz" "uploads-$F.tar.gz"
