# MYJPG Production Deployment Test Report

Updated: 2026-12-24
Production URL: `https://jalpaiguri-9xup.vercel.app` (Vercel project `jalpaiguri-9xup`)
GitHub Repository: `https://github.com/ritesh22-oss/Jalpaiguri.git` (`main`)
Latest pushed commit: **`d1810ee`**
Live deployed commit observed: **`d04c480`** (pre-fix deployment still active at last probe)

## 1. Confirmed Production Deployment Blocker

Vercel Hobby rejected deployments with:
> `"Hobby accounts are limited to daily cron jobs. This cron expression (*/15 * * * *) would run more than once per day. Upgrade to the Pro plan to unlock all Cron Jobs features on Vercel."`

### Incompatible Crons Removed from `vercel.json`
| Path | Previous (Blocked on Hobby) | Corrected (Daily, Hobby-Compatible) |
|---|---|---|
| `/api/internal/news/sync` | `*/15 * * * *` | `0 1 * * *` |
| `/api/city/safety/sync` | `*/5 * * * *` | `0 3 * * *` |
| `/api/discover/internal/evaluate-notifications` | `15 */4 * * *` | `0 5 * * *` |

## 2. Free-Tier Background Architecture

- **Vercel Hobby (`vercel.json`):** Daily fallback sync jobs (`0 1 * * *`, `0 3 * * *`, `0 5 * * *`).
- **GitHub Actions (`.github/workflows/myjpg-scheduled-sync.yml`):** Optional free-tier `*/30 * * * *` scheduler calling the same `CRON_SECRET`-protected endpoints (best-effort, skips cleanly if `CRON_SECRET` is not set in GitHub Secrets).
- **Preflight guard (`scripts/verify-vercel-hobby-crons.mjs`):** Wired into `npm run vercel-build` so any future sub-daily cron expression fails the build immediately.

## 3. Verification Matrix

| Check | Status | Result |
|---|---|---|
| `npm run verify:vercel-crons` | PASS | All 3 cron schedules are daily Hobby-compatible |
| `npm run build` (`vite build` + `build/server.cjs`) | PASS | Clean production bundle (`build/server.cjs` `865.2kb`) |
| `VERCEL=1 NODE_ENV=production node --no-experimental-require-module tests/packaged-backend.mjs` | PASS | Compiled CommonJS backend boots cleanly under strict Node 24 CJS |
| `tests/community-username.test.ts` | PASS | 4/4 passed (fails closed with `503 FIREBASE_CONFIGURATION_ERROR` when Admin creds rejected) |
| `tests/onboarding-tour.test.ts` | PASS | 2/2 passed |
| `npm run test:production` | PASS | 56/56 passed (prior run on current tree) |
| GitHub push (`origin/main`) | PASS | Pushed **`d1810ee`** cleanly (no `.env`, keys, or APKs) |
| Live Vercel `jalpaiguri-9xup` deployment status | NOT DEPLOYED / PENDING | Last probe of `/api/health` still returned **`commit: "d04c480"`**; check Vercel Dashboard → `jalpaiguri-9xup` → Deployments |
| Live `GET /api/connect/check-username?username=ritesh2_jpg` | BLOCKED | Still `HTTP 404` on old `d04c480` until `d1810ee` finishes deploying |
| Firebase Admin credentials (`FIREBASE_ADMIN_PRIVATE_KEY`) | BLOCKED | Local `.env` key fails Google OAuth2 (`16 UNAUTHENTICATED` / `invalid_grant`); set valid replacement key in `.env` and Vercel `jalpaiguri-9xup` |
| Physical Android device FCM & username QA | NOT TESTED | `adb devices` reported no connected device |
| Signed Release APK / AAB | BLOCKED | `MYJPG_RELEASE_*` signing variables are unset |

## 4. Next Manual Steps in Vercel & GitHub

1. **Vercel Dashboard → `jalpaiguri-9xup` → Deployments:** Check deployment for commit **`d1810ee`** (click **Redeploy** from `main` if not auto-triggered). The Hobby cron blocker is now fixed.
2. **Vercel Dashboard → `jalpaiguri-9xup` → Settings → Environment Variables (Production + Preview):** Confirm `FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` (Sensitive), and `CRON_SECRET`.
3. **(Optional) GitHub Repo → Settings → Secrets and variables → Actions:** Add `CRON_SECRET` matching Vercel so the free-tier 30-minute sync workflow activates.
