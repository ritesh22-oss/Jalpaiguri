# OpenWA Setup Guide for MYJPG WhatsApp OTP

MYJPG integrates with [`rmyndharis/OpenWA`](https://github.com/rmyndharis/OpenWA) (MIT License) as an isolated, self-hosted WhatsApp REST gateway. **Do not deploy OpenWA inside Vercel serverless functions**, because WhatsApp Web requires persistent session storage and a long-running process.

## 1. Repository Audit Summary

- **Repository:** `https://github.com/rmyndharis/OpenWA`
- **License:** MIT (commercial/private use permitted; provided "as is")
- **Auth header:** `X-API-Key` (header-only; query-string keys are rejected)
- **Endpoints used by MYJPG:**
  - `POST /api/sessions` — create session
  - `POST /api/sessions/{sessionId}/start` — start session
  - `GET /api/sessions/{sessionId}/qr` — retrieve base64 QR code for administrator pairing
  - `POST /api/sessions/{sessionId}/messages/send-text` — body `{ "chatId": "91<10digits>@c.us", "text": "..." }`
- **Risk notice:** OpenWA is an **unofficial WhatsApp client**. Use a dedicated sender number, keep `WHATSAPP_OTP_ENABLED=false` until thoroughly tested, and consider migrating to the Official WhatsApp Cloud API (`WHATSAPP_OTP_PROVIDER=cloud_api`) for high-volume production.

## 2. Hardened Deployment (Persistent Host)

Files provided in this repo:
- [infra/openwa/docker-compose.yml](infra/openwa/docker-compose.yml)
- [infra/openwa/.env.example](infra/openwa/.env.example)

1. Provision a small persistent Linux host (do **not** enable paid infrastructure without approval).
2. Pin `OPENWA_IMAGE` to a reviewed release tag or digest (avoid unreviewed `:latest`).
3. Copy `infra/openwa/.env.example` to `infra/openwa/.env`, generate a strong `API_MASTER_KEY` (`openssl rand -hex 32`), keep `ALLOW_DEV_API_KEY=false` and `ENABLE_SWAGGER=false`.
4. Start the container (bound strictly to `127.0.0.1:2785`):
   ```bash
   cd infra/openwa
   docker compose up -d
   ```
5. Front `127.0.0.1:2785` with an authenticated HTTPS reverse proxy (Caddy/Nginx) and restrict access to the MYJPG backend egress / admin IP allowlist.

## 3. Administrator-Only QR Pairing

Run from the private host (never expose publicly):

```bash
curl -X POST http://127.0.0.1:2785/api/sessions \
  -H "X-API-Key: $API_MASTER_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"myjpg-otp"}'

curl -X POST http://127.0.0.1:2785/api/sessions/myjpg-otp/start \
  -H "X-API-Key: $API_MASTER_KEY"

curl http://127.0.0.1:2785/api/sessions/myjpg-otp/qr \
  -H "X-API-Key: $API_MASTER_KEY"
```

Scan the QR code using a **dedicated WhatsApp sender number**.

## 4. MYJPG Server-Only Environment Variables

Set these on Vercel (`jalpaiguri-9xup` → Settings → Environment Variables, **never** prefixed with `VITE_`):

- `WHATSAPP_OTP_ENABLED=false` (set to `true` only after live pairing and review)
- `WHATSAPP_OTP_PROVIDER=openwa`
- `OPENWA_BASE_URL=https://<your-private-openwa-https-origin>`
- `OPENWA_API_KEY=<restricted OpenWA API key>`
- `OPENWA_SESSION_ID=myjpg-otp`
- `OTP_HMAC_SECRET=<openssl rand -hex 32>`
- `AUTH_RATE_LIMIT_SECRET=<openssl rand -hex 32>` (already used by auth rate limiter)

## 5. Rollback / Emergency Disable

Set `WHATSAPP_OTP_ENABLED=false` in Vercel and redeploy. Google Sign-In and existing Firebase Phone SMS remain unaffected.
