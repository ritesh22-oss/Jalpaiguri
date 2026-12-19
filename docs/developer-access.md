# Developer access and location testing

Developer access is available on onboarding, Service Area Restricted, and GPS permission screens before location verification. Use **Sign in as Developer**. The existing Firebase Google sign-in handles popup, redirect fallback and Android's native bridge. The backend verifies the Firebase ID token with revocation checking; only the `developer: true` custom claim or an exact server-side Firebase UID allowlist authorizes location simulation. A normal admin claim, an email, localStorage and a button click do not authorize it.

The persistent **Developer Mode** panel contains Jalpaiguri, Chennai, Kolkata, Siliguri, validated custom coordinates, city/district coverage, an application screen selector and Reset to Real Device GPS. Selecting a preset routes to the normal home/restricted flow; account setup and existing administrator permissions still apply. The screen selector permits inspecting authentication/onboarding while signed in. It does not grant administrator or merchant privileges.

Simulation takes priority over GPS and invalidates pending GPS/geocoding callbacks. It does not require reverse geocoding. Coverage is recalculated from coordinates immediately. Ordinary eligibility uses a current verified GPS reading, not stored/manual coordinates. GPS errors no longer silently admit users at the Jalpaiguri center. The previous 15/45 km radius fallback was removed because it admitted outside locations, including Siliguri in district mode; the existing configured polygons now determine eligibility.

## Required deployment setup

1. Configure the server variables below on the approved Vercel production project.
2. Enable Google sign-in in the existing Firebase project's Authentication settings and add the exact deployed hostname to Authorized domains. Keep the existing Firebase project and users. See [Firebase Google authentication](https://firebase.google.com/docs/auth/web/google-signin).
3. Approve your Firebase Authentication UID with one of the methods below. No UID is automatically enrolled from an email.
4. Deploy the updated Firestore rules **before enabling production simulation**:

   ```sh
   npx firebase-tools deploy --only firestore:rules --project gen-lang-client-0813805041
   ```

   `firebase.json` already selects the existing named Firestore database. Do not create a replacement database. These rules retain production reads and permissions, adding a write lock for server-managed developer test sessions.

5. Deploy/redeploy the Vercel application so build-time Firebase variables and the API rewrite take effect. The single `api/index.ts` Express function receives nested API paths through the explicit rewrite in `vercel.json`; the rewrite carries the original path independently of Vercel's request-URL behavior. Existing standalone API handlers remain present. See [Vercel rewrites](https://vercel.com/docs/routing/rewrites).
6. Sign out and back in after changing custom claims to obtain a fresh ID token.

### Approve a developer

Set a server-only allowlist on Vercel (Firebase Authentication → Users → copy UID):

```dotenv
DEV_TESTER_UIDS=YOUR_FIREBASE_UID
ALLOW_DEV_LOCATION_SIMULATION=true
```

Alternatively, from this project directory, with authorized Firebase Admin credentials loaded through `.env` or Application Default Credentials:

```sh
node scripts/set-developer-claim.mjs YOUR_FIREBASE_UID grant
node scripts/set-developer-claim.mjs YOUR_FIREBASE_UID revoke
```

The script preserves unrelated existing custom claims. A UID still on `DEV_TESTER_UIDS` remains authorized after claim revocation. Remove it from the allowlist as well when revoking access. `ALLOW_DEV_LOCATION_SIMULATION=false` disables developer authorization for everyone.

### Vercel variables

| Variable | Value / purpose |
| --- | --- |
| `FIREBASE_PROJECT_ID` | `gen-lang-client-0813805041` |
| `FIREBASE_DATABASE_ID` | `ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a` |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | Existing project's authorized Firebase Admin service account email; server only |
| `FIREBASE_ADMIN_PRIVATE_KEY` | That service account's private key; server only; literal `\n` escapes are supported |
| `DEV_TESTER_UIDS` | Comma-separated approved Firebase UIDs, optional when using custom claims |
| `ALLOW_DEV_LOCATION_SIMULATION` | `true`; `false` disables developer simulation |
| `AUTH_ALLOWED_ORIGINS` | Exact approved origins including `https://YOUR-PRODUCTION-HOST`; retain Android and local origins that are used; no wildcard |
| `AUTH_RATE_LIMIT_SECRET` | Existing stable random secret of at least 32 characters, for phone/auth abuse limiting |
| `VITE_FIREBASE_API_KEY` | Optional; use the current public web key from `firebase-applet-config.json`, or leave unset to use that file |
| `VITE_FIREBASE_AUTH_DOMAIN` | Optional; keep the existing Firebase auth domain |
| `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_DATABASE_ID` | Optional; keep values consistent with the existing JSON configuration |
| `VITE_API_BASE_URL` | Empty on same-origin Vercel web; existing approved HTTPS backend origin for Android builds; no `/api` suffix |

Keep existing Maps/Gemini/Truecaller configuration if those features use it; this change does not introduce a new service. Firebase Admin secrets must never have a `VITE_` prefix.

`DEV_TESTER_EMAILS` is no longer an authorization mechanism. The existing public Firebase configuration and project were preserved. The effective local web key matches the JSON configuration, and Google's live Identity Toolkit configuration endpoint accepted it on 2026-12-19; its numeric project number matches the existing app's project number. A stale Vercel `VITE_FIREBASE_API_KEY` can override the JSON at build time: update/remove the stale override and redeploy if `API_KEY_INVALID` persists.

Read-only configuration check (does not create an account or send an OTP):

```sh
npm run verify:firebase
FIREBASE_TEST_ORIGIN=https://YOUR-APP.vercel.app npm run verify:firebase
```

The second command supplies the HTTP referrer for restricted web keys and checks whether the hostname is authorized. Keys are not printed.

## Test-mode safety

Before coordinates become simulated, the backend writes `_developerSessions/{uid}.active=true` using Firebase Admin. Clients cannot write these session records. Firestore rules deny that UID's production writes while the session is active. Backend mutation middleware checks the verified Firebase UID and the server session, and rejects active test sessions even if the client omits a simulation marker.

Firestore writes from application features use `src/lib/firestore.ts`: test-mode add/set/update/delete operations are recorded in a bounded, in-memory sandbox log, never persisted to production. Existing screens that update their local React state can preview those changes; Firestore snapshot reads continue to show production data, and sandbox records disappear on reload. Transactions, batched commits, media uploads and production API mutations are disabled in test mode. Emergency dispatch, emergency sharing, SMS, calls and resident-contact links are blocked or recorded as local test actions. The existing offline Safety SOS test action remains available; it never dispatches an emergency.

The panel shows a message when a sandbox operation is recorded. Test sessions deliberately remain locked across reloads or sign-out, preventing an interrupted session from silently resuming production writes. On returning, select a simulation location again or use Reset to Real Device GPS. Reset clears simulated coordinates before releasing the server lock, restores the default coverage mode and requests a fresh GPS fix. If the backend is unavailable, the production lock remains in place; retry reset after backend recovery. If access has been revoked during a locked session, an authorized administrator can clear `_developerSessions/{uid}.active` through Firebase Admin after the developer has ended testing.

## Verification

Run:

```sh
node --import tsx --test tests/developer-access.test.ts tests/location-context.test.ts tests/vercel-routes.test.ts tests/phone-auth.test.ts tests/truecaller-auth.test.ts
npm run build
npm run lint
```

The tests cover server-only authorization, ordinary outside users, rejection of stored/manual location eligibility, all presets in both coverage modes, custom coordinate validation, repeated switching, late GPS/geocoder responses, watcher priority, reset, GPS failure, unavailable simulation backend, local sandbox writes/contact attempts, blocked emergency/notification mutations and production-mode Vercel route rewrites. Existing phone and Truecaller auth regression tests are included.

All 26 automated tests passed, including the production-mode route tests. The production build passes. TypeScript has five pre-existing assistant errors: missing `isAssistantOpen`/`setIsAssistantOpen` in NavigationContext, and missing `geminiChat`/`enhanceCivicReport` methods in ApiClient, referenced by `HomeSearchAssistant.tsx`, `JPGAssistantModal.tsx` and `ReportAiAssistModal.tsx`. These are outside the developer-location changes.

A real Google OAuth login and the updated app on a live Vercel deployment still require the Firebase/Vercel setup and a deployed build; local production-mode integration tests do not establish that those external settings have been applied. No production claims, rules, environment variables or deployment were changed by this implementation session.

After deployment, verify in a browser on the approved hostname:

- Ordinary outside account stays restricted; rejecting GPS never admits it.
- Developer button starts Google authentication before location checks finish.
- An unapproved account cannot activate simulation.
- Approved developer selects Jalpaiguri and enters the normal app/profile flow.
- Change presets/custom coordinates and coverage repeatedly, including from inside the application.
- Inspect home, shops, services, healthcare, profiles and authentication screens; administrator/merchant views retain their existing permission checks.
- Run the offline SOS test and attempt sandbox complaint/notification operations; confirm no resident receives anything.
- Reset to Real Device GPS and confirm outside restriction returns for the real device coordinates, according to the account's existing permissions.
