# MYJPG WhatsApp OTP Security Report

Date: 2026-12-27
Implementation: [server/whatsappOtp.ts](server/whatsappOtp.ts)
Frontend client: [src/lib/whatsappOtp.ts](src/lib/whatsappOtp.ts)
UI: [src/components/views/WhatsAppAuthView.tsx](src/components/views/WhatsAppAuthView.tsx)
Tests: [tests/whatsapp-otp.test.ts](tests/whatsapp-otp.test.ts)

## Implemented Security Controls

| Control | Status | Details |
|---|---|---|
| CSPRNG 6-digit OTP | PASS | `crypto.randomInt(0, 1_000_000)` zero-padded to 6 digits |
| Keyed HMAC storage | PASS | HMAC-SHA256 bound to `v1:${challengeId}:${phoneE164}:${otp}` using `OTP_HMAC_SECRET` (min 32 chars) |
| Zero plaintext OTP storage/logging/response | PASS | Verified in automated tests (`reqBody` and stored Firestore doc checked) |
| Constant-time verification | PASS | `crypto.timingSafeEqual` on hex digests |
| Server-side TTL (5 min) | PASS | Checked against server clock (`nowMs > data.expiresAt`) inside Firestore transaction |
| Resend cooldown (60s) & invalidation | PASS | Enforced via Firestore rate limiter; issuing a new challenge atomically invalidates the prior active challenge |
| Brute-force lockout (max 5 attempts) | PASS | Atomic attempt counter; locks & invalidates on 5th incorrect attempt (`HTTP 429`) |
| Single-use & concurrent verify safety | PASS | Firestore transaction marks `consumed: true`; concurrent double-verify yields `[200, 400]` |
| Distributed rate limiting | PASS | Per-IP hourly (20), per-phone hourly (5, 60s cooldown), per-phone daily (10), global daily (500), per-device hourly (10) |
| Explicit consent & strict `+91` validation | PASS | Rejects missing `consent: true` and non-Indian/invalid phone numbers (`HTTP 400`) |
| Account-linking protection | PASS | Linking requires an existing verified, non-revoked Firebase ID token; rejects conflicts (`HTTP 409`) |
| No privilege escalation | PASS | Custom token never includes `admin: true` claim |
| Circuit breaker & kill switch | PASS | Opens after 3 consecutive gateway failures for 2 minutes; `WHATSAPP_OTP_ENABLED=false` disables immediately |
| Secret isolation | PASS | OpenWA API key and HMAC secret are server-only; never placed in `VITE_*` or Android assets |

## Known Limitations & External Blockers

- **OpenWA unofficial client risk:** WhatsApp may rate-limit or restrict unofficial linked-device sessions. Keep `WHATSAPP_OTP_ENABLED=false` until reviewed with a dedicated sender number.
- **Live gateway & physical device verification:** `NOT TESTED` / `BLOCKED` (no OpenWA container host provisioned and no Android device connected via `adb` in this environment).
- **Release signing (`MYJPG_RELEASE_*`):** `BLOCKED` (not configured in this checkout).
