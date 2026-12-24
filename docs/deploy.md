# Deploying TaskHub to one Ubuntu VPS (Docker Compose, Nginx, Let's Encrypt)

A step-by-step runbook for a beginner. It runs the stack defined in `compose.yml` (Nginx, two web, two realtime, one worker, MongoDB, Redis) on one Ubuntu server, behind your own domain, with a free Let's Encrypt certificate.

> **Status: written and checked locally, never run on a real server or a real domain.**
> What was actually run, in a sandbox with Docker 29.10 and no internet access to Let's Encrypt:
> `docker compose config` on `compose.yml` + `compose.tls.yml` (and with `compose.monitoring.yml`); the full stack started from prebuilt images with a self-signed certificate for `localhost`; `nginx -t` on the rendered HTTPS config (Nginx 1.30.9); `scripts/compose-smoke.sh` against `https://localhost` (all five checks passed); the HTTP to HTTPS redirect; the ACME challenge path serving a file over port 80; a `/socket.io/` request reaching the realtime server through HTTPS; `deploy/tls.sh dummy`, `renew` and the failure path of `issue` (the throw-away certificate is put back when certbot fails); registering a user and promoting it to admin with `mongosh`; a `mongodump` and `mongorestore` through the MongoDB container.
> **Not run, so treat as unverified:** a real certificate request (the sandbox cannot reach Let's Encrypt, so the success path of `deploy/tls.sh issue` and `renew` has never completed), DNS, the firewall, the Docker and MongoDB-tools install commands on a fresh server, a build on a small VPS, the cron jobs, Atlas, Sentry, payments, the backup scripts against a real bucket, and a rollback. Do your first run on a throw-away server and a test subdomain, and expect to fix small things.

There is an older runbook, [deploy/README.md](../deploy/README.md), for a different layout: prebuilt Docker Hub images, Nginx installed on the host, MongoDB Atlas, and GitHub Actions deploying over SSH. This document is the self-contained layout instead: everything including MongoDB runs in containers on the server, you build the images on the server, and you update by hand. Pick one; do not mix them (both want ports 80 and 443). Do not run `deploy/vps-setup.sh` here: it installs a second Nginx on the host.

## What you end up with

```
Internet --80/443--> nginx (container, TLS)
                       |-- /socket.io/ ---> realtime1, realtime2   (Socket.io, chat)
                       |-- everything else -> web1, web2           (Next.js)
worker  (background jobs: auto-approve, emails, embeddings, nightly ledger check)
mongo   (MongoDB, no password, only reachable inside Docker and on 127.0.0.1)
redis   (queues, shared realtime state)
```

Only Nginx is published to the internet (ports 80 and 443). MongoDB is also published on `127.0.0.1:27017` (this server only) for the backup scripts. The files this runbook adds on top of the repository:

| File | Purpose |
|---|---|
| `compose.tls.yml` | Layered on `compose.yml`: HTTPS ports, your domain in every public URL, restart after reboot, log rotation, optional Atlas, the certbot tool container. |
| `docker/nginx/tls.conf.template` | The HTTPS version of `docker/nginx/default.conf` (same upstreams, timeouts and locations). `${DOMAIN}` is filled in by the Nginx image at start. |
| `deploy/tls.sh` | `dummy`, `issue` and `renew` for the certificate. |
| `.env.example` | Gained `DOMAIN`, `ACME_EMAIL`, `COMPOSE_FILE` and `ATLAS_MONGODB_URI`. |

## 1. What you need before you start

- A VPS running **Ubuntu 22.04 or 24.04** with a public IPv4 address and root (or sudo) SSH access.
- A **domain name** you control and can edit DNS for. Examples below use `taskhub.example.com`; replace it everywhere.
- A real email address for Let's Encrypt expiry warnings.
- This repository on GitHub: `https://github.com/masumislambadsha/taskhub.git` (public, so no credentials are needed to clone it).

## 2. Server size

| Resource | Measured | Guessed |
|---|---|---|
| **Memory at rest** | All eight containers of this stack idle with a nearly empty database: about **1.2 GB** in total (MongoDB 613 MiB, web1 129 MiB, web2 167 MiB, worker 111 MiB, realtime 61 and 74 MiB, Redis 10 MiB, Nginx 9 MiB; `docker stats`, one reading a few minutes after start, images from an older branch). | |
| **Memory under load** | In the k6 load test ([local-measurements.md](local-measurements.md)): web containers 175 to 210 MB each, MongoDB about 720 MB with 10,000 tasks; "memory is not a limit". | How MongoDB grows with real data. |
| **CPU** | On a shared 4-vCPU sandbox with the load generator on the same machine, two web containers (1 CPU each) passed 589 requests/s on the task list at p95 32 ms and failed the 300 ms threshold at 637 requests/s ([performance.md](performance.md)). The web containers were the limit. | What a real VPS's vCPUs deliver, and your real traffic. |
| **Disk** | The images are about **5 GB** (`docker images`: worker 1.8 GB, MongoDB 2.1 GB, web 0.5 GB, realtime 0.5 GB, Nginx 0.1 GB, Redis 0.06 GB; web1 and web2 share layers). The 353,702-document test database was 187 MB and its compressed dump 17.8 MB. | Build cache size on your server; real data growth; Docker logs (capped at 3 x 10 MB per container). |
| **Building the images on the server** | Not measured. | Building the Next.js app is the heaviest step. |

**Recommendation (a guess built on the numbers above):**

- **Minimum to try it:** 2 vCPU, 4 GB RAM, 40 GB disk, plus the 2 GB swap file in step 4. It should run; the first build will be slow.
- **Comfortable for a small launch:** 4 vCPU, 8 GB RAM, 80 GB SSD.
- Nothing here has been run on a real VPS, and there is no measurement of how many users that supports. Watch `docker stats` and Grafana (section 15) during your first real traffic and resize if memory or CPU stays high. Running MongoDB on the same machine as everything else is the main cost of this layout: if the server gets busy, MongoDB Atlas (section 8) is the first thing to move.

## 3. DNS

At your DNS provider (where you bought or manage the domain), add one record:

| Type | Name | Value |
|---|---|---|
| A | `taskhub` (for `taskhub.example.com`; use `@` for the bare domain) | your VPS's public IPv4 address |

**Do not add an AAAA (IPv6) record.** The Nginx config listens on IPv4 only. Let's Encrypt prefers IPv6 when a record exists, so an AAAA record pointing at a server that does not answer on it makes certificate issue fail. Remove one if the provider added it automatically.

Check from your own computer before going on (it can take from a minute to a few hours to appear):

```bash
dig +short taskhub.example.com        # must print your VPS IP and nothing else
```

## 4. Prepare the server

Log in as root the first time, then work as a normal user.

```bash
ssh root@YOUR_SERVER_IP

# a normal user with sudo; Docker access is added in step 5
adduser deploy                         # choose a strong password, press Enter through the other questions
usermod -aG sudo deploy
# let that user log in with your SSH key (copies root's authorised key)
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
cp /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
```

Open a **second** terminal and check `ssh deploy@YOUR_SERVER_IP` works before you close the root one. From here on, use `deploy`. (Turning off root and password SSH login is good practice: set `PermitRootLogin no` and `PasswordAuthentication no` in `/etc/ssh/sshd_config`, then `sudo systemctl reload ssh`. Do it only after you have confirmed the key login works, or you lock yourself out.)

Update the system, add swap for the build, and set up the firewall:

```bash
sudo apt-get update && sudo apt-get -y upgrade
sudo apt-get install -y git ufw curl

# 2 GB swap so a build on a small server is not killed for lack of memory (a guess, not measured)
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# firewall: SSH, HTTP (certificate checks and the redirect), HTTPS
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status
```

Two notes. (1) Docker opens published ports by editing the firewall itself and **bypasses ufw**, so ufw does not protect a container port by itself. That is why this stack publishes only Nginx (80 and 443) and MongoDB on `127.0.0.1`: never change `127.0.0.1:27017:27017` in `compose.tls.yml` to `27017:27017`, because MongoDB has no password. (2) If your provider has its own firewall (a "security group"), allow the same three ports there.

## 5. Install Docker

These are Docker's own instructions for Ubuntu (apt repository), copied from the Docker documentation, not run for this runbook:

```bash
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

sudo usermod -aG docker deploy
```

Log out and back in (so the group applies), then check:

```bash
docker --version
docker compose version        # must be 2.24 or newer: compose.tls.yml uses the !override tag
docker run --rm hello-world
```

## 6. Get the code and create `.env`

```bash
sudo mkdir -p /opt/taskhub && sudo chown deploy:deploy /opt/taskhub
git clone https://github.com/masumislambadsha/taskhub.git /opt/taskhub
cd /opt/taskhub
cp .env.example .env
chmod 600 .env
```

`.env` is read twice: Docker Compose uses it to fill in `${...}` values in the compose files, and every app container receives it as its environment (`env_file: .env`). It is never committed (it is in `.gitignore`).

### 6.1 Required values

These must be set, or the stack does not work. Paste this block; it sets each value in `.env` (replacing the placeholder line when there is one, adding a line when there is not). Change the first two lines first.

```bash
cd /opt/taskhub
set_var() { if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else printf '%s=%s\n' "$1" "$2" >> .env; fi; }

set_var DOMAIN taskhub.example.com           # your host name: no https://, no slash
set_var ACME_EMAIL you@example.com           # Let's Encrypt sends expiry warnings here

set_var NEXTAUTH_SECRET     "$(openssl rand -base64 32)"
set_var SOCKET_JWT_SECRET   "$(openssl rand -base64 48)"
set_var MFA_ENCRYPTION_KEY  "$(openssl rand -base64 32)"
set_var METRICS_TOKEN       "$(openssl rand -hex 16)"
set_var SENTRY_ENVIRONMENT  production
set_var COMPOSE_FILE        compose.yml:compose.tls.yml
```

(The same lines were run against a copy of `.env.example`; they replace the placeholders.)

| Variable | What it is | How to get it |
|---|---|---|
| `DOMAIN` | Public host name. Used for every public URL, the Nginx `server_name` and the certificate. | Your domain from section 3. |
| `ACME_EMAIL` | Let's Encrypt contact address. | Your email. |
| `COMPOSE_FILE` | Makes plain `docker compose ...` include `compose.tls.yml`. All commands below assume it is set. | `compose.yml:compose.tls.yml` (add `:compose.monitoring.yml` in section 15). |
| `NEXTAUTH_SECRET` | Signs session tokens. If it leaks, anyone can forge a login; changing it logs everyone out. The app also uses it as the fallback for `IP_HASH_SECRET` and `DOC_SIGNING_SECRET`. | `openssl rand -base64 32` |
| `SOCKET_JWT_SECRET` | Signs the short-lived chat token. With no valid value (at least 32 characters) the token route returns 500 and the realtime server rejects every connection. Web and realtime read it from the same `.env`, so they always match. | `openssl rand -base64 48` |
| `MFA_ENCRYPTION_KEY` | Encrypts admins' authenticator secrets (AES-256-GCM): 32 bytes as base64 or 64 hex characters. **Losing or changing it makes every admin enroll again.** Keep a copy in a password manager. | `openssl rand -base64 32` |
| `METRICS_TOKEN` | Bearer token for `/api/metrics` (Prometheus). Without it the route answers 404. Needed for section 15. | `openssl rand -hex 16` |
| `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SOCKET_URL`, `MONGODB_URI`, `REDIS_URL`, `AUTH_TRUST_HOST` | **Leave as they are.** `compose.yml` and `compose.tls.yml` set them for the containers (`https://$DOMAIN`, the `mongo` and `redis` containers, `AUTH_TRUST_HOST=true`) and override whatever is in `.env`. | Nothing to do. |

### 6.2 Optional values (a feature is off, or degraded, without them)

| Variable(s) | Feature | Notes |
|---|---|---|
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | Error reporting. Both off when empty. | In Sentry: Project Settings, Client Keys (DSN). Use the same DSN for both. `NEXT_PUBLIC_SENTRY_DSN` is **baked into the browser bundle at build time**, so set it before the first build (or rebuild after changing it). `SENTRY_ENVIRONMENT` is set above; `SENTRY_TRACES_SAMPLE_RATE` (default 0.1). `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` (source-map upload) are not passed into the image build by `compose.yml`; leave them unset. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | "Sign in with Google". | Google Cloud console, OAuth client. Authorised redirect URI: `https://taskhub.example.com/api/auth/callback/google`; authorised origin: `https://taskhub.example.com`. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Card payments. | Stripe dashboard, webhook endpoint `https://taskhub.example.com/api/v1/payments/stripe/webhook`; its signing secret is `STRIPE_WEBHOOK_SECRET`. Start with test keys. |
| `BKASH_BASE_URL`, `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD` | bKash payments. | Sandbox base URL is in `.env.example`. Callback: `/api/bkash/callback`. If the portal whitelists URLs, add your host. |
| `SSLCOMMERZ_BASE_URL`, `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD` | SSLCommerz payments. | Callbacks: `/api/sslcommerz/success`, `fail`, `cancel`, `ipn` (built from `NEXTAUTH_URL`). |
| `RESEND_API_KEY` | Email (sign-up verification link, password reset, withdrawal confirmation, support replies). New accounts cannot earn, withdraw or top up until they open the verification link, so a sender that cannot reach them locks new sign-ups out. | resend.com API key and a verified sending domain. Without it, email sending fails. |
| `EMAIL_FROM` | Sender of every email, e.g. `TaskHub <noreply@taskhub.masumislambadsha.com>`. Must be an address on a domain verified in Resend. | Unset = the shared `onboarding@resend.dev` test sender, which only reaches the Resend account owner. |
| `SUPPORT_EMAIL_FROM` | A sender of its own for replies from support, e.g. `TaskHub Support <support@taskhub.masumislambadsha.com>`, on the same verified domain. | Unset = `EMAIL_FROM`. |
| `IMGBB_API_KEY` | Pictures: proof screenshots, task pictures, profile photos. | imgbb key. Only the server uses it: every picture goes through `/api/v1/uploads/imgbb`. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web push notifications. Off when empty. | `npx web-push generate-vapid-keys` (on any computer with Node); `VAPID_SUBJECT=mailto:you@example.com`. |
| `AI_DAILY_BUDGET_USD`, `AI_PROVIDER`, `ANTHROPIC_API_KEY` or `GROQ_API_KEY`, `AI_MODEL` | AI checks. **Off while `AI_DAILY_BUDGET_USD` is 0 or unset** (the safe default). `AI_PROVIDER=groq` uses Groq and `GROQ_API_KEY`; anything else uses Anthropic and `ANTHROPIC_API_KEY`. | See `src/lib/ai/` and [ai-evaluation-groq.md](ai-evaluation-groq.md). |
| `ATLAS_VECTOR_SEARCH`, `VOYAGE_API_KEY`, `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS` | Semantic search. | Section 8 and [vector-search.md](vector-search.md). |
| `IP_HASH_SECRET`, `DOC_SIGNING_SECRET` | Separate secrets for IP hashing and signed worker-document links. | Default to `NEXTAUTH_SECRET`. If you set them, use `openssl rand -base64 32`. |
| `CORS_ALLOWED_ORIGINS` | Extra browser origins allowed to call the cookie routes (comma separated). | Only if another site or app calls your API. This site's own origin is always allowed. |
| `PROOF_IMAGE_HOSTS` | Extra hosts a proof screenshot may come from (comma separated). | Default is imgbb only. |
| `AUTO_APPROVE_AFTER_MS`, `DISPUTE_WINDOW_MS`, `TASK_LIST_CACHE_SECONDS` | Timing: auto-approval (default 72 h), rejection window (default 3 days), task-list cache (default 15 s). | Leave empty for the defaults. |
| `RATE_LIMIT_STORE` | Where rate limits are counted when there is no Redis: `database` or `memory` ([ADR 0004](adr/0004-rate-limits.md)). | Leave empty: with `REDIS_URL` set, Redis counts. On Vercel the database counts by itself. |
| `CRON_SECRET`, `INLINE_JOBS` | Background jobs of a deployment without Redis, such as the hosted demo ([background-jobs.md](background-jobs.md)). | Leave empty: this stack has a worker, and with `REDIS_URL` set they do nothing. |
| `LOG_LEVEL` | `debug`, `info`, `warn`, `error` (default `info`). | |
| `QUEUE_BOARD_USER`, `QUEUE_BOARD_PASSWORD`, `QUEUE_BOARD_PORT` | Read-only queue board in the worker. Off while the password is empty. | `compose.yml`'s Nginx does not proxy it and the port is not published; leave the password empty here. |
| `MFA_ENFORCED` | Admins must use two-factor unless this is exactly `false`. | **Never set `false` on a server.** Development only. |
| `SEED_*`, `DEMO_*`, `SEED_ALLOW_REMOTE` | Development seed and demo scripts. | Not for production; see section 10. |
| `GIT_SHA` | Shown as `version` by the health endpoints and used as the Sentry release. | Set per build in section 14. |

Secrets in `.env` stay on the server. Do not paste them into chat, tickets or screenshots; if one leaks, replace it and rebuild.

## 7. HTTPS certificate

The Nginx container cannot start without a certificate file, and Let's Encrypt cannot issue one until Nginx answers on port 80. `deploy/tls.sh` breaks the loop in three steps: write a throw-away self-signed certificate, start the stack, then swap in the real one. It runs certbot and openssl inside the certbot container, so nothing needs installing on the host. Certificates are kept in `data/certbot/` (ignored by git).

```bash
cd /opt/taskhub

# 1. a throw-away certificate, so Nginx can start
deploy/tls.sh dummy
```

### 7.1 Build and start the stack

```bash
export GIT_SHA=$(git rev-parse --short HEAD)
docker compose up -d --build --wait --wait-timeout 900
```

This builds the web, worker and realtime images (the first time takes a while; the build was not timed) and waits until every container is healthy. If you changed `.env` after a first start, run the same command again.

Check it (the browser will warn about the certificate for now; `-k` tells curl to ignore that):

```bash
docker compose ps
curl -sk https://taskhub.example.com/api/health/ready
```

### 7.2 Get the real certificate

Do a rehearsal with Let's Encrypt's test service first. It has generous limits, and the real service blocks you for an hour after five failures in a row.

```bash
deploy/tls.sh issue --staging
```

If it ends with `Certificate installed and Nginx reloaded`, the setup works (the certificate is from a test authority, so browsers still warn). Then get the real one:

```bash
REPLACE=yes deploy/tls.sh issue
```

If `issue` fails, the script puts the throw-away certificate back and Nginx keeps serving. The usual causes: the DNS record is not visible yet (`dig +short taskhub.example.com`), port 80 is blocked (firewall or provider), or an AAAA record exists (section 3). Read certbot's message; the full log is in `data/certbot/conf/` under `letsencrypt` logs inside the container (`docker compose run --rm certbot` prints it on failure).

Check the result:

```bash
curl -sI https://taskhub.example.com/ | head -3                       # HTTP/2 200
curl -sI http://taskhub.example.com/ | head -3                        # 301 to https
echo | openssl s_client -connect taskhub.example.com:443 -servername taskhub.example.com 2>/dev/null | openssl x509 -noout -issuer -dates
```

The app itself sends `Strict-Transport-Security: max-age=63072000; includeSubDomains` in production (`src/lib/security-headers.ts`), so after your first visit browsers refuse plain HTTP for this domain **and its subdomains** for two years. Do not point other subdomains of the same domain at HTTP-only services.

### 7.3 Renewal

Certificates last 90 days. Renew daily from cron (certbot only renews when fewer than 30 days remain, and Nginx is reloaded either way):

```bash
crontab -e        # choose an editor if asked, then add this line at the end:
23 3 * * * /opt/taskhub/deploy/tls.sh renew >> /home/deploy/taskhub-tls.log 2>&1
```

Test it once by hand: `deploy/tls.sh renew` should finish with `renew check finished, Nginx reloaded` (certbot reports that no certificate is due). Look at `~/taskhub-tls.log` after the first night. Let's Encrypt emails `ACME_EMAIL` when a certificate is close to expiring without renewal.

## 8. MongoDB: the bundled container, or Atlas (needed for real vector search)

By default MongoDB is the `mongo` container (`mongodb/mongodb-atlas-local`, a one-node replica set, data in the `taskhub_mongo-data` volume, no password). That is fine for a small start, and it is what everything above was checked with.

**Atlas option.** [docs/vector-search.md](vector-search.md) says `$vectorSearch` runs only against MongoDB Atlas (it was not verified against Atlas, and `mongodb-atlas-local` was not tried for it here). To use Atlas:

1. In Atlas, create a cluster and a database user. Under Security, Network Access, add the VPS's IP address.
2. Add to `.env` (the part before `?` must contain the database name, `taskhub`):

   ```bash
   set_var ATLAS_MONGODB_URI 'mongodb+srv://USER:PASSWORD@YOURCLUSTER.mongodb.net/taskhub?retryWrites=true&w=majority'
   set_var ATLAS_VECTOR_SEARCH 1
   set_var VOYAGE_API_KEY your-voyage-key            # without it the local hash embedder is used
   set_var EMBEDDING_MODEL your-model                # see src/lib/search/embeddings.ts
   set_var EMBEDDING_DIMENSIONS 1024                 # must equal the index's numDimensions
   ```

   (If the password contains `@`, `:`, `/`, `?` or `#`, URL-encode it.)
3. Create the Atlas vector index named `task_embedding` on the `tasks` collection with the JSON from [vector-search.md](vector-search.md) (Atlas, your cluster, Atlas Search, Create Search Index, JSON editor).
4. `docker compose up -d --wait` to apply.

The web, realtime and worker containers then use Atlas. The bundled `mongo` container still starts (the compose file makes web wait for it) but holds nothing the app uses; ignore it. Use Atlas's own backups, or the backup script in section 11 with the Atlas URI.

## 9. Smoke test

`scripts/compose-smoke.sh` is the same check CI runs against the stack. Point it at your domain:

```bash
cd /opt/taskhub
BASE_URL=https://taskhub.example.com scripts/compose-smoke.sh
```

It waits up to 180 s for `/api/health/ready` (web instances, MongoDB and Redis), then checks `/api/health`, the landing page, `GET /api/v1/categories` (a MongoDB read) and that `/api/metrics` returns 404 through Nginx. It ends with `Smoke test passed`.

## 10. First admin account

A fresh database has no users. The seed script (`npm run seed`) is for development: it refuses to run in production and creates accounts with known passwords, and the demo admin `admin@taskhub.com` (password on the login page) is read-only demo data. **Do not run the seed or demo scripts on a real server.** There is also no first-admin command in the repository, so the first admin is an ordinary account that you promote:

1. Open `https://taskhub.example.com`, choose Sign up, and register with your real email and a strong password (as a buyer).
2. Promote that user. Use the email **in lower case, exactly as you typed it**:

   ```bash
   cd /opt/taskhub
   docker compose exec -T mongo mongosh --quiet taskhub --eval \
     'printjson(db.users.updateOne({email: "you@example.com"}, {$set: {role: "admin"}}))'
   ```

   It must print `matchedCount: 1, modifiedCount: 1`. (With Atlas, run the same through `docker compose exec -T mongo mongosh "$ATLAS_URI" --quiet --eval ...` or use Atlas's data explorer.) The register request, the promotion and the lookup were run against the stack; signing in as the new admin was not.
3. Sign out and in again. Admins are required to use two-factor: the app asks you to enroll an authenticator app on first admin use (`MFA_ENFORCED` is on unless set to `false`; the enrollment flow itself was not exercised). Save the recovery codes it shows.
4. If you ever lose your phone and recovery codes and no other admin can reset you, run `npm run mfa:reset -- you@example.com` from a checkout with Node 22 and `npm ci`, with `MONGODB_URI` pointing at the database (for the bundled container: `mongodb://127.0.0.1:27017/taskhub?directConnection=true`).

Create a second admin the same way (or from `/admin/users` once you are in) so one lost phone does not lock you out.

The task categories start empty, so the public category list is empty and buyers cannot pick one. The first time an admin opens **Categories** (`/admin/categories`), the app creates the seven defaults when the collection is empty (`seedDefaultCategories` in `src/app/api/v1/admin/categories/route.ts`); edit them there. Do this before inviting users. (Read from the code, not tried on a fresh database.)

## 11. Backups and the restore drill

Nothing backs up the database by itself. The Docker volumes live on the same disk as the server: a dead disk loses the data and the "backup". Keep copies **off the server**. Redis data (`redis-data`, queued background jobs) is not covered by any script here.

**A quick manual copy** (verified against the stack: it produced an archive; this stays on the server, so it is not a backup by itself). Do this before every update:

```bash
mkdir -p ~/backups
docker compose exec -T mongo mongodump --archive --gzip --db taskhub > ~/backups/taskhub-$(date -u +%Y%m%dT%H%M%SZ).archive.gz
ls -lh ~/backups | tail -3
```

**The nightly off-site backup** is `scripts/backup-mongo.sh`, a `mongodump` uploaded to S3-compatible storage (Cloudflare R2, Backblaze B2, AWS S3) that keeps `BACKUP_KEEP_DAYS` days. It is documented in [deploy/README.md](../deploy/README.md#backups-and-restore-roadmap-44) and was exercised locally with a stand-in for `aws`, not with a real bucket. It needs two tools on the host:

```bash
# MongoDB Database Tools (Ubuntu 24.04 shown; for 22.04 use "jammy" instead of "noble"; from MongoDB's install guide, not run here)
curl -fsSL https://pgp.mongodb.com/server-8.0.asc | sudo gpg -o /usr/share/keyrings/mongodb-server-8.0.gpg --dearmor
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg ] https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/8.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-8.0.list
sudo apt-get update && sudo apt-get install -y mongodb-database-tools unzip

# AWS CLI v2 (used for any S3-compatible storage; use aarch64 in the URL on an ARM server; from AWS's install guide, not run here)
curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o /tmp/awscliv2.zip
unzip -q /tmp/awscliv2.zip -d /tmp && sudo /tmp/aws/install
```

Create a bucket and an access key limited to it, then put the values in a separate file (never in the repo):

```bash
cat > ~/backup.env <<'EOF'
MONGODB_URI=mongodb://127.0.0.1:27017/taskhub?directConnection=true
BACKUP_BUCKET=s3://your-bucket/taskhub
BACKUP_S3_ENDPOINT=https://YOUR-ACCOUNT.r2.cloudflarestorage.com
BACKUP_KEEP_DAYS=14
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
EOF
chmod 600 ~/backup.env
set -a; . ~/backup.env; set +a; /opt/taskhub/scripts/backup-mongo.sh     # run once by hand and watch it
crontab -e        # add:
17 2 * * * set -a && . /home/deploy/backup.env && set +a && /opt/taskhub/scripts/backup-mongo.sh >> /home/deploy/taskhub-backup.log 2>&1
```

(For Atlas, `MONGODB_URI` is the Atlas string. Leave `BACKUP_S3_ENDPOINT` out for AWS S3.) Then watch the log file's age and the newest object's date from your uptime monitor.

**Restore drill.** A backup you never restored is a hope, not a backup. Do this once now and then every quarter, **on your own computer or a throw-away server, never against production**: it needs `mongorestore`, the `aws` CLI, Docker, and a checkout with Node 22 and `npm ci` (for `npm run ledger:reconcile`). Follow "Restore drill" in [deploy/README.md](../deploy/README.md#backups-and-restore-roadmap-44): start a scratch MongoDB (`docker run -d --name scratch -p 27018:27017 mongodb/mongodb-atlas-local`), run `RESTORE_URI="mongodb://127.0.0.1:27018/taskhub_restore_test?directConnection=true" ./scripts/restore-mongo.sh latest`, then `MONGODB_URI="mongodb://127.0.0.1:27018/taskhub_restore_test?directConnection=true" npm run ledger:reconcile`. The restore counts only when the reconcile says `Ledger OK`. The drill was run locally on 2026-12-09 ([local-measurements.md](local-measurements.md)); **the drill against your real bucket and your real data has not been done and is yours to do**.

To restore a quick manual copy into a scratch database on the server (also verified: it restored the archive's documents):

```bash
docker compose exec -T mongo mongorestore --archive --gzip --nsFrom 'taskhub.*' --nsTo 'taskhub_restore_test.*' < ~/backups/FILE.archive.gz
docker compose exec -T mongo mongosh --quiet taskhub_restore_test --eval 'db.getCollectionNames()'
docker compose exec -T mongo mongosh --quiet taskhub_restore_test --eval 'db.dropDatabase()'   # clean up
```

To restore over production after a disaster, stop the app first (`docker compose stop web1 web2 realtime1 realtime2 worker`), restore with the `--drop` flag and without the `--nsTo` rename, then start it again and run the reconcile. Do not improvise this for the first time during an outage: rehearse it on the scratch database.

## 12. Payments and sign-in: switch to the new address

If the sites already exist elsewhere (the Vercel and Render demo), follow section 16 of [deploy/README.md](../deploy/README.md#16-switch-over-checklist-vercel--render-to-the-vps) for Google OAuth redirect URIs, the Stripe webhook endpoint (`https://taskhub.example.com/api/v1/payments/stripe/webhook`, its own signing secret), bKash and SSLCommerz callbacks, and the mobile app's URLs. Two settings in this layout differ from that document: `NEXTAUTH_URL` is set for you from `DOMAIN`, and the `NEXT_PUBLIC_*` values are build arguments in `compose.tls.yml`, so a change of domain needs `docker compose up -d --build`.

## 13. Everyday commands

Run in `/opt/taskhub`:

```bash
docker compose ps                                  # status and health
docker compose logs -f --tail=100 web1 web2        # follow web logs (Ctrl+C to stop)
docker compose logs --tail=200 worker realtime1 realtime2 nginx mongo redis
docker compose restart web1                        # restart one service
docker stats --no-stream                           # memory and CPU per container
df -h /; docker system df                          # disk
sudo ufw status
```

Containers restart after a crash or a reboot (`restart: unless-stopped`). Logs rotate on their own (3 files of 10 MB per container).

## 14. Updating and rolling back

**Email verification and existing accounts.** Since PR #160, accounts made through sign-up must click an emailed link before they can earn, submit work, withdraw or top up. A fresh database needs nothing. If you restore or migrate a database that already has users (for example from the old Vercel and Render setup), run the backfill once so those users count as verified and are not locked out:

```bash
npm run users:backfill-email-verified -- --dry-run   # report only, writes nothing
npm run users:backfill-email-verified                # do it
```

It is idempotent, safe before or after the deploy, and never touches accounts made through the new sign-up. It refuses to run against a production database unless `ALLOW_PRODUCTION_MIGRATION=1` is set. Like the other scripts it needs a checkout with Node 22 and `npm ci`, with `MONGODB_URI` pointing at the database. It was not run against a real server. Verification emails go out through Resend; the shared `onboarding@resend.dev` sender only reaches the Resend account owner, so verify a sending domain in Resend before real users sign up.

**Update:**

```bash
cd /opt/taskhub
git fetch origin && git log --oneline HEAD..origin/main     # what is coming
# take the quick manual copy from section 11 first (the mongodump line)

git pull --ff-only
export GIT_SHA=$(git rev-parse --short HEAD)
docker compose build                                        # builds first; the running site is untouched
# replace instances one at a time, waiting for each to be healthy, so the other keeps serving
for s in web1 web2 realtime1 realtime2 worker; do docker compose up -d --no-deps --wait "$s"; done
docker compose up -d --wait                                 # picks up anything else that changed (Nginx, Redis)
BASE_URL=https://taskhub.example.com scripts/compose-smoke.sh
```

This is not zero downtime. In the local rolling-restart test ([chaos.md](chaos.md)) 0.3 to 0.8% of requests failed (all writes), measured before the graceful-shutdown wrapper was added and not measured again since. Update at a quiet time. If `.env` changed, `up -d` recreates the affected containers. If the Nginx template or `compose.tls.yml` changed, run `docker compose up -d --wait` once more.

**Roll back** to the previous version:

```bash
git log --oneline -5                        # find the last good commit
git checkout <good-commit>                  # detached HEAD is fine; `git checkout main` to go forward again
export GIT_SHA=$(git rev-parse --short HEAD)
docker compose build
for s in web1 web2 realtime1 realtime2 worker; do docker compose up -d --no-deps --wait "$s"; done
```

Rebuilding takes as long as the original build (Docker's layer cache helps when only a little changed). The database is **not** rolled back: a release that changed stored data needs a backup restore (section 11), so take the manual copy before every update.

**Clean up** old images now and then: `docker image prune -f` (safe) or `docker system prune -af --volumes` only if you are certain, because `--volumes` deletes the MongoDB and Redis data volumes of anything not running.

## 15. Monitoring

The repository already has Prometheus, Alertmanager and a provisioned Grafana dashboard (`compose.monitoring.yml`, `monitoring/`). Prometheus scrapes web, realtime and worker inside Docker; Nginx hides `/api/metrics` from the internet. Alerts (`monitoring/alerts.yml`): error rate above 2%, p95 above 1 s, queue and outbox backlog older than 5 minutes, a scrape target down, ledger reconciliation mismatch or not run for 36 hours, and the AI budget at 80%. It was run locally during the load tests ([local-measurements.md](local-measurements.md)), not on a server.

```bash
cd /opt/taskhub
# 1. the files compose.monitoring.yml mounts
mkdir -p monitoring/secrets
grep '^METRICS_TOKEN=' .env | cut -d= -f2- | tr -d '\n' > monitoring/secrets/metrics-token
printf '%s' 'YOUR-SMTP-PASSWORD' > monitoring/secrets/smtp-password
chmod 600 monitoring/secrets/*
# 2. who gets alert emails: edit `to`, `from`, `smarthost` and `auth_username` for your mail provider
nano monitoring/alertmanager.yml
# 3. a Grafana admin password, and turn the monitoring files and profile on
set_var GRAFANA_ADMIN_PASSWORD "$(openssl rand -base64 18)"
set_var COMPOSE_FILE compose.yml:compose.tls.yml:compose.monitoring.yml
set_var COMPOSE_PROFILES monitoring
docker compose up -d --wait
```

(`set_var` is the function from section 6.1; paste its definition again in a new shell.) Grafana listens on `127.0.0.1:3030` only. From your own computer open a tunnel and browse to `http://localhost:3030` (user `admin`, the password you set; read it with `grep GRAFANA_ADMIN_PASSWORD /opt/taskhub/.env`):

```bash
ssh -L 3030:127.0.0.1:3030 deploy@YOUR_SERVER_IP
```

Also set up, outside this server: an uptime monitor on `https://taskhub.example.com/api/health/ready` (it fails when MongoDB or Redis is unreachable), and Sentry (section 6.2) for application errors. Alertmanager's e-mail path was not tested with a real SMTP server.

## 16. Final checklist

Tick each one after your first deploy, from your own computer unless it says "server":

- [ ] `dig +short taskhub.example.com` prints the server IP (and no IPv6 record exists).
- [ ] `https://taskhub.example.com` opens with a padlock and a certificate from Let's Encrypt (not "(STAGING)").
- [ ] `http://taskhub.example.com` redirects to `https://`.
- [ ] `curl -s https://taskhub.example.com/api/health` shows `"status":"ok"`.
- [ ] Server: `BASE_URL=https://taskhub.example.com scripts/compose-smoke.sh` ends with `Smoke test passed`.
- [ ] `curl -s -o /dev/null -w '%{http_code}\n' https://taskhub.example.com/api/metrics` prints `404`.
- [ ] Server: `docker compose ps` shows every service `healthy` or `running`.
- [ ] Server: `sudo ss -tlnp | grep -E ':(80|443|27017|6379|3000|3001) '` shows only 80 and 443 on all addresses, and 27017 on `127.0.0.1`. From your computer `nc -zv YOUR_SERVER_IP 27017` must fail.
- [ ] You can register a worker and a buyer, sign in and out, and your admin account gets the two-factor prompt.
- [ ] Chat connects: in the browser developer tools, Network, WS, `/socket.io/` stays open while you send a message between two accounts.
- [ ] A test image upload works (needs the imgbb key), a password-reset email arrives (needs `RESEND_API_KEY`), and one test payment works with test keys (Stripe test mode first).
- [ ] The Sentry project shows an event (trigger a harmless error) with environment `production`.
- [ ] `deploy/tls.sh renew` works by hand, and the cron lines for renewal and backup are in `crontab -l`.
- [ ] One backup is in the bucket, and you did the restore drill with it (section 11).
- [ ] The server reboots cleanly: `sudo reboot`, wait two minutes, then repeat the smoke test.
- [ ] Section 12 is done if you are moving from the Vercel and Render demo.

## 17. When something is wrong

| Symptom | Check |
|---|---|
| `docker compose` says `set DOMAIN in .env` | `DOMAIN` is missing or empty in `.env`, or you are not in `/opt/taskhub`. |
| `docker compose` complains about `!override` or unknown tag | Compose is older than 2.24 (`docker compose version`). Install the Docker apt packages from section 5. |
| `nginx` keeps restarting, log says `cannot load certificate` | Run `deploy/tls.sh dummy`, then `docker compose up -d`. Check `ls data/certbot/conf/live/taskhub.example.com` (files are root-owned; use `sudo ls`). |
| `deploy/tls.sh issue` fails | DNS not pointing at the server, port 80 closed (ufw or provider firewall), an AAAA record exists, or a rate limit (use `--staging` first). Read the message certbot prints. |
| Browser says the certificate is invalid after `issue --staging` | Expected: staging certificates are not trusted. Run `REPLACE=yes deploy/tls.sh issue`. |
| Site shows 502 right after start | The web containers are still starting: `docker compose ps`, `docker compose logs web1`. |
| `/api/health/ready` is 503 | MongoDB or Redis is down or unreachable: `docker compose logs mongo redis`; with Atlas, the server's IP is not in Network Access, or the URI or password is wrong. |
| Sign-in loops or sends you to `localhost` | `docker compose exec web1 printenv NEXTAUTH_URL` must print `https://taskhub.example.com`. If it does not, `COMPOSE_FILE` in `.env` does not include `compose.tls.yml`. |
| Chat does not connect | The browser bundle has the wrong socket URL (a build argument: rebuild after changing `DOMAIN`), or `SOCKET_JWT_SECRET` is empty. Check `docker compose logs realtime1`. |
| Admin sign-in fails with a server error | `MFA_ENCRYPTION_KEY` is missing or invalid (`docker compose logs web1`). |
| Build is killed (`signal: killed`, exit 137) | Out of memory: add swap (section 4) or use a larger server. |
| Disk full | `docker system df`; `docker image prune -f`; `docker builder prune -f`; check `~/backups`. |
| Cannot reach Grafana | It listens on `127.0.0.1:3030` of the server: use the SSH tunnel in section 15. |

## What was not checked, in one place

A real Let's Encrypt issue and renewal; a real DNS name; the firewall; the Docker and MongoDB Tools install commands on a fresh Ubuntu server; building the images on a small VPS and how long it takes or how much memory it needs; the update loop and rollback; the cron jobs; the first-admin sign-in and two-factor enrollment; opening `/admin/categories` on an empty database; Atlas and `$vectorSearch`; Sentry, Stripe, bKash, SSLCommerz, Resend, Google sign-in; the nightly backup against a real bucket and the restore drill against real data; Alertmanager email. Sizing figures are a mix of measurements from other machines and guesses, labelled in section 2.
