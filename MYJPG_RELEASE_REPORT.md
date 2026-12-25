# MYJPG Production Release Report — v1.1.4 (2026-12-25)

- **Repository:** `https://github.com/ritesh22-oss/Jalpaiguri.git` (`main`)
- **Production Vercel URL:** `https://jalpaiguri-9xup.vercel.app` (Hobby plan, daily crons + free GitHub Actions sync)
- **Live Backend Commit Verified:** `74e373a` (Node `v24.24.0`, `geminiConfigured: true`)
- **Firebase Project:** `gen-lang-client-0813805041` (Project Number `705043772769`)
- **Firestore Database:** `ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a`
- **Android Application ID:** `com.myjpg.app` (`versionCode = 114`, `versionName = "1.1.4"`)

## 1. Changelog Summary

See [CHANGELOG.md](CHANGELOG.md) for the full release entry covering commits `2666723` → `74e373a` (Homepage layout & accessibility, Especially for You food-first recommendations, Jalpaiguri vector illustrations, City Pulse local news, Explore Jalpaiguri, Travel & Safety 2×2 grid, verified Emergency Directory, Government Services, Navigation & one-tap language switching, Onboarding tour v2 portal/logo fix, JPG Connect username/post/edit/delete/sandbox fixes, Android Google Sign-In fallback, and Vercel Hobby cron fix).

**Google Maps configuration:** Preserved unchanged per release instruction (existing API key, billing, and quota configuration were not modified, and no fake map/business data was introduced).

## 2. Automated Verification Results

| Check | Status | Result |
|---|---|---|
| Secret scan (tracked files) | PASS | No `.env`, service account JSON, or keystore files tracked |
| `npm run verify:vercel-crons` | PASS | All 3 cron schedules in `vercel.json` are daily Hobby-compatible |
| `npm run verify:firebase` | PASS | Firebase accepts `VITE_FIREBASE_API_KEY` for project `705043772769` |
| `npm run lint` (`tsc --noEmit`) | PASS | 0 TypeScript errors |
| `npm run test:production` | PASS | 56/56 tests passed |
| Feature & community test suites (`community-username`, `connect-post-deletion`, `discover-cards`, `emergency-directory`, `navigation-shell`, `onboarding-tour`, `safety-data`) | PASS | 45/45 tests passed |
| `npm run build` (`vite build` + `build/server.cjs`) | PASS | Clean web bundle + `build/server.cjs` (`981.7kb`) |
| `VERCEL=1 NODE_ENV=production node --no-experimental-require-module tests/packaged-backend.mjs` | PASS | Compiled CommonJS backend boots under strict Node 24 CJS |

## 3. Live Vercel Production Endpoint Checks (`https://jalpaiguri-9xup.vercel.app`)

| Endpoint | Status | Result |
|---|---|---|
| `GET /api/health` | PASS | `HTTP 200` — `commit: "74e373a"`, `nodeVersion: "v24.24.0"`, `geminiConfigured: true` |
| `GET /api/connect/check-username?username=ritesh2_jpg` | PASS | `HTTP 200` — `{"available":true,"code":"USERNAME_AVAILABLE","formatted":"@ritesh2_jpg"}` |
| `POST /api/connect/posts` (`Cookie: myjpg_sandbox=1`, unauth) | PASS | `HTTP 401` (requires valid Firebase ID token, no longer blocked with `409`) |
| `PATCH /api/connect/posts/test` (`Cookie: myjpg_sandbox=1`, unauth) | PASS | `HTTP 401` |
| `DELETE /api/connect/posts/test` (`Cookie: myjpg_sandbox=1`, unauth) | PASS | `HTTP 401` |
| `POST /api/emergency/sos` (`Cookie: myjpg_sandbox=1`) | PASS | `HTTP 409` (`Public sandbox: production operations are disabled.`) |

## 4. Android Artifacts

| Artifact | Status | Details |
|---|---|---|
| Debug APK (`:androidApp:assembleDebug`) | PASS | `/Users/ritesh/jpg/Jalpaiguri/MYJPG/FINAL_APK/MYJPG-1.1.4-debug.apk` (`62M`) |
| Debug APK metadata | PASS | `applicationId: "com.myjpg.app"`, `versionCode: 114`, `versionName: "1.1.4"`, `minSdk: 24` |
| Debug APK SHA-256 | PASS | `8a898b33fe57d6cf5e0a91571eea9f6ac137f687b5bce913014142432963d398` |
| Signed Release APK | BLOCKED | `MYJPG_RELEASE_STORE_FILE`, `MYJPG_RELEASE_STORE_PASSWORD`, `MYJPG_RELEASE_KEY_ALIAS`, `MYJPG_RELEASE_KEY_PASSWORD` are not configured in `MYJPG/local.properties` or environment |
| Signed Release AAB | BLOCKED | Same missing `MYJPG_RELEASE_*` release signing credentials |
| Physical Android device testing | NOT TESTED | No physical Android device connected via `adb` in this environment |

## 5. Remaining Prerequisites / Next Steps

1. **Release signing:** Configure `MYJPG_RELEASE_STORE_FILE`, `MYJPG_RELEASE_STORE_PASSWORD`, `MYJPG_RELEASE_KEY_ALIAS`, and `MYJPG_RELEASE_KEY_PASSWORD` in `MYJPG/local.properties` (never commit the keystore) to generate signed release APK and AAB artifacts, and register the release/Play App Signing SHA-1 & SHA-256 fingerprints in Firebase Console.
2. **Physical device QA:** Install `MYJPG-1.1.4-debug.apk` on an authorized Android device and verify Google Sign-In, onboarding tour v2, emergency directory, JPG Connect username/post/edit/delete, and FCM push delivery.
3. **Google Maps billing/quota:** Intentionally deferred for a later task per release instruction.
4. **GitHub Actions sync secret (optional):** Add `CRON_SECRET` in GitHub repository Secrets matching Vercel to enable the free-tier 30-minute scheduled sync workflow.
