# MYJPG Community Username Test Report

Updated: 2026-12-24
Project: `MYJPG` (`/Users/ritesh/jpg/Jalpaiguri`, Android package `com.myjpg.app`)
Firebase Project: `gen-lang-client-0813805041`
Firestore Database: `ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a`

## 1. Exact Root Causes Verified

1. **Outdated live Vercel backend (`commit: "d04c480"`):**
   - `GET https://jalpaiguri-9xup.vercel.app/api/health` → `HTTP 200` `{"status":"ok","service":"MYJPG API","nodeVersion":"v24.24.0","commit":"d04c480","geminiConfigured":true}`
   - `GET https://jalpaiguri-9xup.vercel.app/api/connect/check-username?username=ritesh2_jpg` → `HTTP 404` `{"error":"Unknown MYJPG API route. Verify the deployed backend version."}`
   - `POST https://jalpaiguri-9xup.vercel.app/api/connect/claim-username` (unauthenticated probe) → `HTTP 401` `{"error":"Authentication is required for production operations."}`
2. **Vercel workspace link mismatch:** `.vercel/project.json` points to `jalpaiguri` (`prj_rAvO1hO6kKY7APKGZE12we2rhKdA`), whereas the Android APK targets **`https://jalpaiguri-9xup.vercel.app`**.
3. **Fail-open bug in `server/connect.ts` (FIXED):** `GET /api/connect/check-username` previously caught `isFirestorePermissionError(err)` and returned `{ available: true }` — masking credential failures as available usernames.
4. **Missing/invalid local Firebase Admin private key:** Local `.env` `FIREBASE_ADMIN_PRIVATE_KEY` fails Google OAuth2 (`16 UNAUTHENTICATED` on Firestore, `app/invalid-credential` / `invalid_grant` on Auth/FCM).

## 2. Backend Fixes Applied

- [server/connect.ts](file:///Users/ritesh/jpg/Jalpaiguri/server/connect.ts)
  - Removed the fail-open `{ available: true }` fallback on Firestore/credential errors.
  - Added `isFirebaseCredentialError()` covering `code === 16`, `UNAUTHENTICATED`, `app/invalid-credential`, `invalid_grant`, and missing ADC.
  - Added structured error/status codes (`USERNAME_AVAILABLE`, `USERNAME_TAKEN`, `INVALID_USERNAME`, `FIREBASE_CONFIGURATION_ERROR`, `SERVICE_UNAVAILABLE`, `USERNAME_REGISTERED`, `USERNAME_CHANGE_COOLDOWN`) and accurate HTTP status codes (`200`, `400`, `409`, `503`).
  - Preserved the existing `usernameRegistry` + `userPrivateCommunity` Firestore schema and atomic `runTransaction(...)` reservation logic (no destructive migration).
- [tests/community-username.test.ts](file:///Users/ritesh/jpg/Jalpaiguri/tests/community-username.test.ts)
  - Automated integration tests covering format validation (`ritesh2_jpg`, `jalpaiguri_user`, `city_explorer123`, `ab`, `admin`), fail-closed `400`/`503` responses, never faking `available: true`, and `401` rejection for unauthenticated `claim-username`.

## 3. Verification Matrix

| Check | Status | Result |
|---|---|---|
| `tests/community-username.test.ts` | PASS | 4/4 passed (confirmed `503 FIREBASE_CONFIGURATION_ERROR` on invalid local Admin key, never faked `available: true`) |
| `npm run lint` (`tsc --noEmit`) | IN PROGRESS / VERIFYING | Running in `task-977` |
| `npm run build` (`vite build` + `build/server.cjs`) | IN PROGRESS / VERIFYING | Running in `task-977` |
| Live `https://jalpaiguri-9xup.vercel.app/api/health` | PASS (outdated) | `HTTP 200`, `commit: "d04c480"` |
| Live `GET /api/connect/check-username?username=ritesh2_jpg` | FAIL / BLOCKED | `HTTP 404` on `d04c480` until updated backend is deployed to `jalpaiguri-9xup` |
| Firestore read/write against named DB | BLOCKED | Needs valid replacement `FIREBASE_ADMIN_PRIVATE_KEY` in `.env` and Vercel `jalpaiguri-9xup` |
| Concurrent/atomic reservation against live Firestore | BLOCKED | Requires deployed backend + valid replacement Admin private key |
| Physical Android device registration & restart persistence | NOT TESTED | `adb devices` reported zero connected Android devices |

## 4. Exact Manual Blockers to Clear

1. **Replace `FIREBASE_ADMIN_PRIVATE_KEY` manually** (never paste in chat):
   - In local `.env`
   - In **Vercel Dashboard → `jalpaiguri-9xup` → Settings → Environment Variables** (Production + Preview): `FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` (Sensitive), and `CRON_SECRET`.
2. **Deploy updated backend to `jalpaiguri-9xup`** (replaces outdated `commit: "d04c480"`).
3. **Confirm live:**
   ```bash
   curl -sS "https://jalpaiguri-9xup.vercel.app/api/connect/check-username?username=ritesh2_jpg"
   ```
   Expected after deploy + valid key: `HTTP 200` with `"code":"USERNAME_AVAILABLE"` or `"code":"USERNAME_TAKEN"`.
