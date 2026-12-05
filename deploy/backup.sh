#!/usr/bin/env bash
# Respaldo diario. Cron del droplet:  15 3 * * * /ruta/chambeape/deploy/backup.sh >> /var/log/chambea-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p deploy/backups
archivo="deploy/backups/chambea-$(date +%F).sql.gz"
docker compose exec -T postgres pg_dump -U chambea -d chambea --no-owner | gzip > "$archivo"
find deploy/backups -name 'chambea-*.sql.gz' -mtime +14 -delete
echo "$(date -Is) respaldo: $archivo ($(du -h "$archivo" | cut -f1))"
# Copia fuera del droplet (recomendado). Ejemplo con rclone configurado para Cloudflare R2:
# rclone copy "$archivo" r2:chambea-backups/
