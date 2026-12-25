# MYJPG Community Username Test Report

Updated: 2026-12-24
Project: `MYJPG` (`/Users/ritesh/jpg/Jalpaiguri`, Android package `com.myjpg.app`)
Firebase Project: `gen-lang-client-0813805041`
Firestore Database: `ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a`
Latest Pushed Commit: `f82a424`

## 1. Root Causes Resolved

1. **Outdated Vercel backend (`d04c480`)** — blocked by Hobby-incompatible sub-daily crons. Fixed in `d1810ee` (daily schedules + GitHub Actions sync + `verify:vercel-crons` preflight).
2. **Invalid Firebase Admin private key** — resolved by user in Vercel `jalpaiguri-9xup`. Live `GET /api/connect/check-username?username=ritesh2_jpg` now returns `HTTP 200 {"available":true,"code":"USERNAME_AVAILABLE","formatted":"@ritesh2_jpg"}`.
3. **Undefined Firestore fields in `POST /api/connect/posts`** — fixed in `c085e54` (conditionally omit `imageUrl`/`gifUrl`/`poll` + `ignoreUndefinedProperties: true` in `server/firebaseAdmin.ts`).
4. **`"Public sandbox: production operations are disabled."` blocking `POST /api/connect/claim-username`** — fixed in `f82a424` ([server/testSessionGuard.ts](file:///Users/ritesh/jpg/Jalpaiguri/server/testSessionGuard.ts)).
   - `POST /api/connect/claim-username` is an identity-only route that only reserves the caller's own handle (no SOS, blood, civic, booking, or broadcast side effects).
   - It now allows verified Firebase ID token holders (`auth.verifyIdToken(token, true)`) even during Developer Test Mode / `myjpg_sandbox=1`, while **still returning `401`** for anonymous/invalid tokens and **still returning `409`** for emergency/blood/civic/booking/broadcast writes.

## 2. Verification Matrix

| Check | Status | Result |
|---|---|---|
| `npm run verify:vercel-crons` | PASS | All 3 cron schedules are daily Hobby-compatible |
| `npm run lint` (`tsc --noEmit`) | PASS | 0 errors |
| `tests/community-username.test.ts` | PASS | 5/5 passed (includes `testSessionGuard` allowing verified `claim-username` during test mode while blocking SOS & anonymous) |
| `tests/developer-access.test.ts` | PASS | 4/4 passed |
| `tests/public-sandbox.test.ts` | PASS | 3/3 passed |
| `npm run build` + `tests/packaged-backend.mjs` | PASS | Clean bundle (`build/server.cjs` `866.1kb`), Node 24 CJS boot OK |
| Live `GET /api/connect/check-username?username=ritesh2_jpg` | PASS | `HTTP 200 {"available":true,"code":"USERNAME_AVAILABLE","formatted":"@ritesh2_jpg"}` |
| GitHub push (`origin/main`) | PASS | Pushed `f82a424` |
| Live Vercel rollout of `f82a424` | PENDING | Last probe showed `c085e54` still finishing rollout (`claim-username` with `myjpg_sandbox=1` returned `409` on `c085e54`; expected `401` unauth / `200` verified once `f82a424` activates) |
| Updated Debug APK (`MYJPG-1.1.3-debug.apk`) | PASS | `51M`, SHA-256 `7246642cd6e0fe7318afbda3e4804a822bb3263900bc2690e8d042e19c840f32` |
| Physical Android device registration QA | NOT TESTED | No Android device connected via `adb` |
