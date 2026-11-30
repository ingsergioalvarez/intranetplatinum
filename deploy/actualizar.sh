#!/usr/bin/env bash
# Actualiza Platinum en este servidor (A, desde A-155) desde GitHub. Se corre en el servidor:
#
#   bash ~/platinum/deploy/actualizar.sh            # sigue la rama Alexis-Cambios
#   bash ~/platinum/deploy/actualizar.sh otra-rama  # o la que se indique
#
# Hace: traer la rama de GitHub, dejar el código igual a ella, reconstruir los contenedores y aplicar migraciones y seed
# (los dos son seguros de repetir: sin nada nuevo no cambian nada). Si en el servidor alguien editó archivos a mano, se
# detiene y lo dice, para no borrarlos en silencio. El .env y los volúmenes (base de datos y fotos) no se tocan.
set -euo pipefail

RAMA="${1:-Alexis-Cambios}"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"

if [ ! -d .git ]; then
  echo "Esta carpeta todavía no es un clon de GitHub. Falta el paso único de docs/DESPLIEGUE.md (\"Actualizar desde GitHub\")." >&2
  exit 1
fi

echo "== Trayendo $RAMA de GitHub"
git fetch origin "$RAMA"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Hay archivos cambiados a mano en el servidor; no los borro. Revísalos y vuelve a intentar:" >&2
  git status --short --untracked-files=no >&2
  exit 1
fi

anterior="$(git rev-parse --short HEAD)"
git reset --hard "origin/$RAMA"
nuevo="$(git rev-parse --short HEAD)"
echo "== Versión: $anterior -> $nuevo"
git log --oneline "$anterior..$nuevo" 2>/dev/null | head -20 || true

cd deploy
echo "== Reconstruyendo"
docker compose up -d --build
echo "== Migraciones y seed"
docker compose exec -T api npm run db:deploy
docker compose exec -T api npm run db:seed
echo "== Estado"
docker compose ps
echo "Listo: Platinum está en $nuevo"
