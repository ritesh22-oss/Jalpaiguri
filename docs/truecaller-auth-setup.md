# MYJPG Truecaller Phone Authentication Setup

## Architecture Overview

- **Frontend** (`src/lib/truecallerAuth.ts`, `src/context/AuthContext.tsx`, `src/components/views/AuthView.tsx`):
  - Adds **Continue with Truecaller** on `AuthView` while preserving Google Sign-In, Phone OTP, and Admin Sign-In.
  - Detects Android mobile browsers (`truecallersdk://truesdk/web_verify` support). Desktop, iOS, and unsupported WebViews show `"Truecaller is unavailable on this device."` without firing broken deep links.
  - Calls `POST /api/truecaller/start` (with `credentials: 'include'`), opens the Truecaller bottom sheet deep link, checks focus after 750ms to detect whether the Truecaller app is installed, and polls `GET /api/truecaller/status` until verified, cancelled, or expired.
  - Exchanges the one-time Firebase Custom Token via `signInWithCustomToken(auth, customToken)` so Firebase Auth (`browserLocalPersistence`) and Firestore profile sync work identically to all other login methods.
- **Backend** (`server/truecallerAuth.ts`, `server/authUtils.ts`, `server.ts`, `api/[...path].ts`):
  - `POST /api/truecaller/start`: Generates a 32-char `requestNonce` (`requestId`) and an `HttpOnly`, `SameSite=Lax`, `Secure` cookie (`myjpg_tc_tx`) bound to its SHA-256 hash in Firestore `_truecallerTransactions/{requestId}` (3-minute TTL).
  - `POST /api/truecaller/callback`: Receives Truecaller's server-to-server webhook (`{ requestId, accessToken, endpoint }`), validates the `endpoint` host (`https://*.truecaller.com` only, preventing SSRF), atomically claims the `pending` transaction (preventing replay), fetches the verified profile from Truecaller, normalizes the phone number to E.164, links or creates the Firebase Auth user and `users/{uid}` Firestore profile, and marks the transaction `verified`.
  - `GET /api/truecaller/status`: Verifies the `HttpOnly` cookie using constant-time comparison, atomically transitions `verified -> consumed`, and mints the Firebase Custom Token once.
  - `POST /api/truecaller/cancel`: Allows clean cancellation when the user aborts or returns without completing Truecaller verification.

## 1. Truecaller Developers Console Setup

1. Open [Truecaller Developers Console](https://developer.truecaller.com/) and select your registered **Web** application for `jalpaiguri-9xup.vercel.app`.
2. Verify **Domain**: `jalpaiguri-9xup.vercel.app` (and add any staging/custom domain if applicable).
3. Set **Callback URL** (exact HTTPS endpoint):
   ```
   https://jalpaiguri-9xup.vercel.app/api/truecaller/callback
   ```
4. Copy the **App Key (Partner Key)** from the app details page.

## 2. Vercel Environment Variables

Set these in **Vercel Project Settings > Environment Variables** (never prefix server secrets with `VITE_`):

| Variable | Required | Value / Notes |
| --- | --- | --- |
| `TRUECALLER_PARTNER_KEY` | Yes | App Key from Truecaller Developers Console |
| `TRUECALLER_PARTNER_NAME` | No | Defaults to `MYJPG` |
| `TRUECALLER_PRIVACY_URL` | No | Defaults to `https://jalpaiguri-9xup.vercel.app/privacy` |
| `TRUECALLER_TERMS_URL` | No | Defaults to `https://jalpaiguri-9xup.vercel.app/terms` |
| `AUTH_ALLOWED_ORIGINS` | Yes | Must include `https://jalpaiguri-9xup.vercel.app` (plus any custom/dev origins, comma-separated) |
| `AUTH_RATE_LIMIT_SECRET` | Yes | Random 32+ char hex secret (`openssl rand -hex 32`) |
| `FIREBASE_PROJECT_ID` | Yes | `gen-lang-client-0813805041` |
| `FIREBASE_DATABASE_ID` | Yes | `ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a` |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | Yes | Firebase Admin service account email |
| `FIREBASE_ADMIN_PRIVATE_KEY` | Yes | Firebase Admin service account private key |

## 3. Firebase Configuration

1. Deploy `firestore.rules` (includes default-deny for `_truecallerTransactions` and `_authRateLimits`):
   ```bash
   npx -y firebase-tools@latest deploy --only firestore:rules --project gen-lang-client-0813805041
   ```
2. Optionally configure Firestore TTL on `expiresAt` for `_truecallerTransactions` and `_authRateLimits`.
3. Ensure the Firebase Admin service account used on Vercel has permission to read/create/update Auth users, mint custom tokens, and read/write Firestore.

## 4. Deployment & Testing

1. Deploy to Vercel (`git push` or `vercel --prod`).
2. Verify `/api/health` returns `200`.
3. Test on an Android mobile browser (Chrome) with Truecaller installed on `https://jalpaiguri-9xup.vercel.app`:
   - Existing user login (preserves existing Firestore profile).
   - New user registration (routes to `profile-setup` and creates `users/{uid}`).
   - User cancellation, desktop fallback, iOS fallback, Truecaller not installed, and session persistence across reload.
