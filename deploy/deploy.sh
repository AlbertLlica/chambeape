#!/usr/bin/env bash
# Despliegue en el droplet: bash deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env; set +a

git pull --ff-only
# Construir Next.js usa ~1-1.5 GB de RAM: asegúrate de tener swap (ver README).
docker compose build
docker compose up -d postgres
docker compose run --rm migrate
docker compose run --rm migrate node --import tsx ../../packages/core/src/scripts/semilla.ts
docker compose up -d web worker

echo "Esperando a la web…"
for i in $(seq 1 30); do
  curl -fsS "http://127.0.0.1:${WEB_PORT:-3010}/robots.txt" >/dev/null 2>&1 && break
  sleep 2
done
# La portada se construyó sin BD: se regenera ya con datos reales.
curl -fsS -X POST -H "Authorization: Bearer ${REVALIDATE_TOKEN}" "http://127.0.0.1:${WEB_PORT:-3010}/api/revalidar" && echo
docker image prune -f >/dev/null
docker compose ps
