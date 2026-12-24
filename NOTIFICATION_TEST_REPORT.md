# MYJPG Notification Test Report

Updated: 2026-12-24
Project: `MYJPG` (`/Users/ritesh/jpg/Jalpaiguri`, Android package `com.myjpg.app`)
Firebase Project: `gen-lang-client-0813805041`
Firestore Database: `ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a`

## Root cause

- Native FCM service and Android token retrieval already existed, but several flows created Firestore inbox records without native dispatch.
- Local `.env` has `FIREBASE_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_DATABASE_ID`, and `FIREBASE_ADMIN_PRIVATE_KEY` set (PEM begins/ends valid, literal newlines). However, **live verification against Google OAuth2 failed with `invalid_grant: Invalid grant: account not found / invalid credentials` (`app/invalid-credential` for FCM and Auth, `16 UNAUTHENTICATED` for Firestore)**. The replacement service account private key has not yet been updated in `.env` or Vercel.
- Workspace `.vercel/project.json` is linked to `jalpaiguri` (`prj_rAvO1hO6kKY7APKGZE12we2rhKdA`), whereas the Android APK (`ROUTES_PROXY_BASE_URL` / `WEB_APP_URL`) and production domain target **`https://jalpaiguri-9xup.vercel.app`** (`jalpaiguri-9xup`).
- `src/main.tsx` previously mapped all four Google Maps errors (`OverQuotaMapError`, `RefererNotAllowedMapError`, `InvalidKeyMapError`, `BillingNotEnabledMapError`) to a single generic `"Maps Limit Reached"` banner.

## Changes in this pass

- [firebaseAdmin.ts](file:///Users/ritesh/jpg/Jalpaiguri/server/firebaseAdmin.ts): Added `normalizePrivateKey()` (strips surrounding quotes, normalizes `\r\n`, `\\r\\n`, and `\\n` to `\n`), requires both `clientEmail` and `privateKey` before calling `cert(...)`, and exports `app` and `messaging`.
- [src/main.tsx](file:///Users/ritesh/jpg/Jalpaiguri/src/main.tsx) & [src/App.tsx](file:///Users/ritesh/jpg/Jalpaiguri/src/App.tsx): Preserved the specific Maps error reason (`referer`, `key`, `auth`, `billing`, `quota`) so HTTP referrer or key-auth failures are no longer mislabeled as quota limits.
- Previously applied and verified: [AlertsMapView.tsx](file:///Users/ritesh/jpg/Jalpaiguri/src/components/views/AlertsMapView.tsx) guards non-array `/api/city/safety/monitor` responses so City Safety no longer crashes on backend 404.
- See [AUTHENTICATION_TEST_REPORT.md](file:///Users/ritesh/jpg/Jalpaiguri/AUTHENTICATION_TEST_REPORT.md) for the P0 Android Google Sign-In fix.

## Results

| Check | Status | Result |
|---|---|---|
| TypeScript lint (`npm run lint`) | PASS | `tsc --noEmit` exited with code 0 |
| Production regression suite (`npm run test:production`) | PASS | 56/56 tests passed |
| Onboarding tour test (`tests/onboarding-tour.test.ts`) | PASS | 2/2 tests passed |
| Local Firebase Admin Firestore read | FAIL / BLOCKED | `16 UNAUTHENTICATED` — local `.env` private key/service account rejected by Google OAuth2 |
| Local Firebase Admin FCM dry-run | FAIL / BLOCKED | `app/invalid-credential` (`invalid_grant`) — needs replacement service account key |
| Local Firebase Admin Auth `listUsers` | FAIL / BLOCKED | `app/invalid-credential` (`invalid_grant`) — needs replacement service account key |
| `firebase` / `vercel` CLIs in environment | BLOCKED | Neither `firebase` nor `vercel` CLI is installed on this machine |
| Vercel deployment (`jalpaiguri-9xup`) | NOT DEPLOYED | Workspace `.vercel/project.json` points to `jalpaiguri`; target APK domain is `https://jalpaiguri-9xup.vercel.app` |
| Targeted FCM diagnostic send to physical device | BLOCKED | Requires valid Admin key + connected device (`adb devices` is empty) |
| Signed Release APK / AAB | BLOCKED | `MYJPG_RELEASE_*` signing variables are unset |
| Physical Android device delivery | NOT TESTED | No Android device connected via `adb` |

## Required manual configuration (never paste keys in chat)

1. **Local `.env`:** Update `FIREBASE_ADMIN_PRIVATE_KEY` (with the new key from your downloaded JSON; `\n` escaped on one line or wrapped in quotes both work now) and set `CRON_SECRET=<random hex>`. Keep `FIREBASE_PROJECT_ID=gen-lang-client-0813805041`, `FIREBASE_ADMIN_CLIENT_EMAIL=firebase-adminsdk-fbsvc@gen-lang-client-0813805041.iam.gserviceaccount.com`, and `FIREBASE_DATABASE_ID=ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a`.
2. **Vercel Dashboard → Project `jalpaiguri-9xup` → Settings → Environment Variables (Production + Preview):**
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_DATABASE_ID`
   - `FIREBASE_ADMIN_CLIENT_EMAIL`
   - `FIREBASE_ADMIN_PRIVATE_KEY` (mark **Sensitive**)
   - `CRON_SECRET` (for `/api/internal/news/sync`, `/api/city/safety/sync`, `/api/discover/internal/evaluate-notifications`)
3. **Google Cloud Console → IAM:** Ensure `firebase-adminsdk-fbsvc@gen-lang-client-0813805041.iam.gserviceaccount.com` has Firestore access and Firebase Cloud Messaging Admin (`roles/firebasecloudmessaging.admin`) on `gen-lang-client-0813805041`.
4. **Google Cloud Console → APIs & Services → Credentials (Maps browser key):** Confirm HTTP referrers include `https://jalpaiguri-9xup.vercel.app/*`, `https://appassets.androidplatform.net/*`, `http://localhost:3000/*`, and `http://localhost:5173/*`.
5. **Firebase CLI deploy (once logged in):** `npx firebase-tools login` then `npx firebase-tools deploy --only functions,firestore:rules,firestore:indexes --project gen-lang-client-0813805041`.
