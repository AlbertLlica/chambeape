#!/usr/bin/env bash
# Deja entrar a 80/443 SOLO desde Cloudflare (y SSH desde cualquier lado).
# Así nadie puede saltarse Cloudflare (WAF, anti-DDoS, caché) atacando la IP del droplet,
# ni falsear CF-Connecting-IP para evadir los límites por IP de la app.
#
# Uso (como root, en el droplet):  bash deploy/firewall-cloudflare.sh
# Re-ejecútalo de vez en cuando (Cloudflare publica sus rangos y casi nunca cambian).
# OJO: si tienes otros sitios en el mismo droplet que NO usan Cloudflare, esto también los cierra.
set -euo pipefail

command -v ufw >/dev/null || { echo "Instala ufw: apt install ufw"; exit 1; }

ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH

# Borra reglas previas de 80/443 creadas por este script
while ufw status numbered | grep -q "cloudflare"; do
  n=$(ufw status numbered | grep "cloudflare" | head -1 | sed -E 's/^\[ *([0-9]+)\].*/\1/')
  yes | ufw delete "$n" >/dev/null
done

for v in v4 v6; do
  for rango in $(curl -fsS "https://www.cloudflare.com/ips-$v"); do
    ufw allow proto tcp from "$rango" to any port 80,443 comment "cloudflare"
  done
done

ufw --force enable
ufw status verbose
