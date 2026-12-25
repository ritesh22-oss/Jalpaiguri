# MYJPG News Reliability Report

Updated: 2026-12-25
Production URL: `https://jalpaiguri-9xup.vercel.app`
Firebase Project: `gen-lang-client-0813805041`
Firestore Database: `ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a`

## 1. Confirmed Root Causes

1. **`GET /api/news` returned `0` items on cold Vercel instances**
   - Live probe before fix:
     `{"status":"empty","isSyncing":false,"itemCount":0,"eventsCount":0,"sourcesQueried":[],"sourcesSucceeded":[],"schedulerMode":"vercel_cron","firestoreConnected":true}`
   - `cityPulseService.getCachedNews()` only read Firestore when in-memory cache was empty and never triggered an on-demand sync when both memory and Firestore were empty. It also did not reload from Firestore when `isCacheStale()` became true.
2. **`POST /api/news/refresh` blocked by `testSessionGuard` (`HTTP 401` / `409`)**
   - Live probe before fix returned `HTTP 401 {"error":"Authentication is required for production operations."}` because `/api/news/refresh` was not listed in `isReadOnlyApiRequest()` in [src/utils/apiOperations.ts](file:///Users/ritesh/jpg/Jalpaiguri/src/utils/apiOperations.ts).
   - Manual refresh clicks from guest users (and users in Developer Test Mode) were blocked despite the route already having IP rate limiting in `server.ts`.

## 2. Fixes Applied

- **[server/services/cityPulseService.ts](file:///Users/ritesh/jpg/Jalpaiguri/server/services/cityPulseService.ts):**
  - Reloads `city_news` from Firestore both when memory is empty **and** when `isCacheStale()` is true.
  - When both memory and Firestore are empty and `!this.syncStatus.isSyncing`, performs one bounded 12-second on-demand RSS/official sync so cold serverless instances serve genuine Jalpaiguri news rather than `items: []`.
- **[src/utils/apiOperations.ts](file:///Users/ritesh/jpg/Jalpaiguri/src/utils/apiOperations.ts):**
  - Allowlisted `POST /api/news/refresh` (already IP-rate-limited in `server.ts`) so manual refresh works for guests and Developer Test Mode users without granting any resident-write privileges.

## 3. Verification Matrix

| Check | Status | Result |
|---|---|---|
| `npm run lint` (`tsc --noEmit`) | PASS | 0 errors |
| `tests/city-pulse.test.ts` | PASS | 9/9 passed |
| `npm run build` (`vite build` + `build/server.cjs`) | PASS | `build/server.cjs` `983.4kb` |
| `tests/packaged-backend.mjs` | PASS | Node 24 strict CJS boot OK |
| Scheduler architecture (Vercel Hobby) | PASS | Daily fallback cron (`0 1 * * *`) + free GitHub Actions 30-min workflow (`.github/workflows/myjpg-scheduled-sync.yml`, needs `CRON_SECRET` secret in GitHub) + bounded on-demand cold-start sync |
| Physical Android device news & thumbnail QA | NOT TESTED | No Android device connected via `adb` |
| Signed Release APK / AAB | BLOCKED | `MYJPG_RELEASE_*` signing variables are unset |
