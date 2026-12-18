#!/usr/bin/env bash
# Let's Encrypt certificates for the compose stack (compose.yml + compose.tls.yml). Walkthrough: docs/deploy.md.
#
#   deploy/tls.sh dummy            1. before the first `up`: write a throw-away self-signed certificate so Nginx can start
#   deploy/tls.sh issue [--staging] 2. after `up`: replace it with a real certificate (--staging uses Let's Encrypt's test CA)
#   deploy/tls.sh renew            3. from cron, every day: renew certificates that expire within 30 days, reload Nginx
#
# Reads DOMAIN and ACME_EMAIL from .env in the repository root. Run it from anywhere; it changes into the repo first.
# Certificates are kept in ./data/certbot/conf (back this directory up, or just issue again after a restore).
set -euo pipefail

cd "$(dirname "$0")/.."

[ -f .env ] || { echo ".env not found in $(pwd). Copy .env.example to .env first (docs/deploy.md, step 6)." >&2; exit 1; }
# Read only the two values we need, so a stray character elsewhere in .env cannot break this script.
env_value() { sed -n "s/^$1=//p" .env | tail -n 1 | tr -d '\r"'"'"; }
DOMAIN="$(env_value DOMAIN)"
ACME_EMAIL="$(env_value ACME_EMAIL)"
[ -n "$DOMAIN" ] || { echo "DOMAIN is not set in .env" >&2; exit 1; }
case "$DOMAIN" in *[!a-zA-Z0-9.-]*|.*|*.) echo "DOMAIN must be a bare host name such as taskhub.example.com, got: $DOMAIN" >&2; exit 1 ;; esac

# The certbot service lives in compose.tls.yml. If .env does not choose the compose files, use the two this script needs.
grep -q '^COMPOSE_FILE=' .env || export COMPOSE_FILE="${COMPOSE_FILE:-compose.yml:compose.tls.yml}"

mkdir -p data/certbot/conf data/certbot/www
LIVE="data/certbot/conf/live/$DOMAIN"
# Everything certbot does runs inside its container; the host needs no certbot and no openssl.
certbot_sh() { docker compose run --rm --no-deps --entrypoint sh certbot -c "$1"; }

cmd="${1:-}"
case "$cmd" in
  dummy)
    if [ -e "$LIVE/fullchain.pem" ]; then
      echo "A certificate for $DOMAIN already exists in $LIVE. Nothing to do."
      exit 0
    fi
    certbot_sh "mkdir -p /etc/letsencrypt/live/$DOMAIN && openssl req -x509 -nodes -newkey rsa:2048 -days 7 \
      -subj '/CN=$DOMAIN' -addext 'subjectAltName=DNS:$DOMAIN' \
      -keyout /etc/letsencrypt/live/$DOMAIN/privkey.pem -out /etc/letsencrypt/live/$DOMAIN/fullchain.pem \
      && touch /etc/letsencrypt/live/$DOMAIN/.taskhub-dummy" >/dev/null 2>&1
    echo "Wrote a self-signed certificate for $DOMAIN (valid 7 days). Next: docker compose up -d --build --wait, then deploy/tls.sh issue."
    ;;

  issue)
    staging=()
    [ "${2:-}" = "--staging" ] && staging=(--staging)
    [ -n "$ACME_EMAIL" ] || { echo "ACME_EMAIL is not set in .env (Let's Encrypt sends expiry warnings there)." >&2; exit 1; }
    force=()
    restore_dummy=""
    if [ -e "$LIVE/.taskhub-dummy" ]; then
      # Put the throw-away files aside, or certbot would create "$DOMAIN-0001" next to them. If certbot fails
      # (DNS not ready, rate limit), they are put back, so Nginx can still start.
      certbot_sh "mkdir -p /etc/letsencrypt/dummy && rm -rf /etc/letsencrypt/dummy/$DOMAIN && mv /etc/letsencrypt/live/$DOMAIN /etc/letsencrypt/dummy/$DOMAIN"
      restore_dummy="rm -rf /etc/letsencrypt/live/$DOMAIN /etc/letsencrypt/archive/$DOMAIN /etc/letsencrypt/renewal/$DOMAIN.conf && mv /etc/letsencrypt/dummy/$DOMAIN /etc/letsencrypt/live/$DOMAIN"
    elif [ -e "$LIVE/fullchain.pem" ]; then
      # A real certificate (often a --staging one) is there. Replace it only on request.
      if [ "${REPLACE:-}" != "yes" ]; then
        echo "A certificate issued by certbot already exists for $DOMAIN." >&2
        echo "To replace it (for example a staging one with a real one): REPLACE=yes deploy/tls.sh issue" >&2
        exit 1
      fi
      force=(--force-renewal)
    else
      echo "No certificate files yet. Run deploy/tls.sh dummy, then docker compose up -d --build --wait, then this." >&2
      exit 1
    fi
    if ! docker compose run --rm --no-deps certbot certonly --webroot -w /var/www/certbot \
      --cert-name "$DOMAIN" -d "$DOMAIN" --email "$ACME_EMAIL" --agree-tos --no-eff-email --non-interactive \
      "${staging[@]}" "${force[@]}"; then
      [ -z "$restore_dummy" ] || { certbot_sh "$restore_dummy" >/dev/null 2>&1; echo "certbot failed; the throw-away certificate is back in place." >&2; }
      exit 1
    fi
    docker compose exec -T nginx nginx -s reload
    echo "Certificate installed and Nginx reloaded. Check it: curl -sI https://$DOMAIN/ | head -1"
    ;;

  renew)
    [ -e "$LIVE/.taskhub-dummy" ] && { echo "Only the throw-away certificate exists: run deploy/tls.sh issue first." >&2; exit 1; }
    docker compose run --rm --no-deps certbot renew --webroot -w /var/www/certbot --non-interactive
    # Nginx reads certificate files only when it starts or reloads. A reload is cheap and does not drop connections.
    docker compose exec -T nginx nginx -s reload
    echo "[$(date -u +%FT%TZ)] renew check finished, Nginx reloaded"
    ;;

  *)
    sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'
    exit 2
    ;;
esac
