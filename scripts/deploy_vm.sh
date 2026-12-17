#!/usr/bin/env bash
# One-command deployment of PlaceIQ on a fresh Ubuntu 22.04/24.04 server.
#
#   curl -fsSL https://raw.githubusercontent.com/svm-codes-fs/PlaceIQ/main/scripts/deploy_vm.sh | sudo bash
#   curl -fsSL .../deploy_vm.sh | sudo bash -s -- placeiq.example.com     # with your own domain
#   curl -fsSL .../deploy_vm.sh | sudo bash -s -- placeiq.example.com production
#       a clean install for a college: no demo colleges, no demo sign-in buttons
#
# Installs Docker and Caddy, clones the repo to /opt/placeiq, generates secrets
# in /opt/placeiq/.env (kept on re-runs), starts docker-compose.prod.yml and
# puts Caddy in front with automatic HTTPS. Without a domain it uses
# <your-ip>.sslip.io. Re-run the same command to update to the latest code.
set -euo pipefail

DOMAIN="${1:-}"
MODE="${2:-demo}"   # demo (sample colleges + demo sign-in) or production (clean install)
REPO="https://github.com/svm-codes-fs/PlaceIQ.git"
DIR=/opt/placeiq

if [ "$(id -u)" -ne 0 ]; then echo "Please run with sudo."; exit 1; fi

IP="$(curl -fsS https://api.ipify.org)"
if [ -z "$DOMAIN" ]; then DOMAIN="${IP//./-}.sslip.io"; fi
echo "==> Deploying PlaceIQ to https://$DOMAIN"

# Swap helps small servers build images and load the embedding model
if [ ! -f /swapfile ] && [ "$(free -m | awk '/Mem:/{print $2}')" -lt 3000 ]; then
  echo "==> Adding 2 GB swap"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! command -v docker >/dev/null; then
  echo "==> Installing Docker"
  curl -fsSL https://get.docker.com | sh
fi

if ! command -v caddy >/dev/null; then
  echo "==> Installing Caddy (HTTPS)"
  apt-get update -q
  apt-get install -y -q debian-keyring debian-archive-keyring apt-transport-https gnupg git openssl
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get install -y -q caddy
fi

if [ -d "$DIR/.git" ]; then
  echo "==> Updating code"
  git -C "$DIR" pull --ff-only
else
  echo "==> Cloning code"
  git clone "$REPO" "$DIR"
fi
cd "$DIR"

if [ ! -f .env ]; then
  echo "==> Generating secrets in $DIR/.env"
  DEMO_PASSWORD="$(openssl rand -base64 12 | tr -d '/+=')"
  if [ "$MODE" = production ]; then SEED_DEMO=false; PUBLIC_DEMO=false; else SEED_DEMO=true; PUBLIC_DEMO=true; fi
  cat > .env <<EOF
SECRET_KEY=$(openssl rand -hex 32)
JWT_SECRET_KEY=$(openssl rand -hex 32)
POSTGRES_USER=placeiq
POSTGRES_PASSWORD=$(openssl rand -hex 16)
POSTGRES_DB=placeiq
CORS_ORIGINS=https://$DOMAIN
FRONTEND_URL=https://$DOMAIN
# nginx listens only on localhost; Caddy terminates HTTPS in front of it
WEB_BIND=127.0.0.1
WEB_PORT=8080
# Demo colleges and accounts (all use SEED_PASSWORD). false for a clean install.
SEED_DEMO=$SEED_DEMO
SEED_PASSWORD=$DEMO_PASSWORD
# Show the student and college-admin demo sign-in buttons (only the demo colleges)
PUBLIC_DEMO=$PUBLIC_DEMO
# The super admin is created from this on first start. Keep it private.
SUPERADMIN_PASSWORD=$(openssl rand -base64 18 | tr -d '/+=')
# Shown on the Privacy and Terms pages (required under the DPDP Act). Fill these in, then re-run this script.
OPERATOR_NAME=
OPERATOR_ADDRESS=
GRIEVANCE_OFFICER_NAME=
GRIEVANCE_OFFICER_DESIGNATION=
GRIEVANCE_OFFICER_EMAIL=
GRIEVANCE_OFFICER_PHONE=
# Optional: Claude for resume parsing and interview scoring
# ANTHROPIC_API_KEY=
EOF
  chmod 600 .env
fi

# Older installs: add any settings this version expects, left empty for you to fill in
for key in OPERATOR_NAME OPERATOR_ADDRESS GRIEVANCE_OFFICER_NAME GRIEVANCE_OFFICER_DESIGNATION \
           GRIEVANCE_OFFICER_EMAIL GRIEVANCE_OFFICER_PHONE; do
  grep -q "^$key=" .env || echo "$key=" >> .env
done

# Some network paths silently drop large packets, which breaks TLS handshakes from containers
# (newer OpenSSL sends a bigger first message). Capping the TCP segment size avoids it.
for chain in FORWARD OUTPUT; do
  iptables -t mangle -C "$chain" -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --set-mss 1360 2>/dev/null \
    || iptables -t mangle -A "$chain" -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --set-mss 1360
done

echo "==> Building and starting the stack (first build takes a few minutes)"
docker compose -f docker-compose.prod.yml up -d --build

echo "==> Scheduling nightly backups (/var/backups/placeiq, last 14 days)"
install -m 700 "$DIR/scripts/backup.sh" /usr/local/bin/placeiq-backup
cat > /etc/cron.d/placeiq-backup <<'EOF'
15 2 * * * root /usr/local/bin/placeiq-backup >> /var/log/placeiq-backup.log 2>&1
EOF
chmod 644 /etc/cron.d/placeiq-backup

echo "==> Configuring HTTPS for $DOMAIN"
cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
    encode gzip
    reverse_proxy 127.0.0.1:8080
}
EOF
systemctl reload caddy || systemctl restart caddy

if command -v ufw >/dev/null && ufw status | grep -q active; then
  ufw allow 80/tcp && ufw allow 443/tcp
fi

echo "==> Waiting for the API"
for _ in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8080/api/health >/dev/null 2>&1; then break; fi
  sleep 5
done

echo
echo "PlaceIQ is running:  https://$DOMAIN"
if grep -q '^PUBLIC_DEMO=true' .env; then
  echo "Demo password (demo accounts such as tiet_admin, aarav_tiet):  $(grep '^SEED_PASSWORD=' .env | cut -d= -f2)"
fi
echo "Super admin: sign in as 'superadmin'; the password is SUPERADMIN_PASSWORD in $DIR/.env (sudo cat it on the server)."
if ! grep -q '^OPERATOR_NAME=.\+' .env || ! grep -q '^GRIEVANCE_OFFICER_EMAIL=.\+' .env; then
  echo "Reminder: OPERATOR_* and GRIEVANCE_OFFICER_* in $DIR/.env are empty, so the Privacy and Terms pages show placeholders."
fi
echo "Settings: $DIR/.env   Logs: cd $DIR && docker compose -f docker-compose.prod.yml logs -f"
