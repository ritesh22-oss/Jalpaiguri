# MYJPG Hybrid Update System

## Architecture Findings
Previously, `MainActivity.kt` loaded the web bundle **exclusively from APK-bundled assets** (`assets/www/` via `WebViewAssetLoader` on `https://appassets.androidplatform.net`). Calling `window.location.reload()` could never fetch newer deployed web code.

## Selected Update Architecture (Same-Origin OTA Overlay)
To deliver compatible web updates without rebuilding the APK **and without losing Firebase Auth sessions or native bridge access**, MYJPG now uses a **three-tier hybrid architecture**:

1. **Type A — Content & Data Updates**: Synchronized live through Firebase Firestore and backend APIs. Zero reload required.
2. **Type B — Web Application Updates (OTA Overlay)**:
   - Keeps `https://appassets.androidplatform.net` as the **exact same origin** so Firebase Auth (`IndexedDB`/`localStorage`), Shopping Cart, Theme, Language, and all `WebViewCompat` native bridges remain 100% preserved across updates.
   - `WebUpdateManager.kt` downloads `web-release-manifest.json` + changed hashed assets strictly over HTTPS from `https://jalpaiguri.vercel.app`.
   - Verifies **SHA-256 checksum** of every file before atomic activation.
   - Retains at most 1 previous verified release for automatic rollback if a new bundle fails to call `markReady` on boot.
   - Reuses unchanged content-addressed assets to minimize storage & data usage.
   - Disallows `.apk`, `.dex`, and `.so` files completely.
3. **Type C — Native Android Updates**:
   - Triggered when `minimumNativeVersionCode > BuildConfig.VERSION_CODE` or `updateType === 'native'`.
   - Uses official Google Play In-App Updates for Play-distributed builds, or a signed package upgrade for sideloaded testing builds.

## Key Files
- `src/config/appVersion.ts` — Centralized version constants & monotonic `evaluateUpdate()` logic.
- `scripts/generate-web-manifest.mjs` — Generates `dist/web-release-manifest.json` with SHA-256 checksums for every web asset after `vite build`.
- `server/appUpdates.ts` — `GET /api/app/version` (alias `/api/updates/latest`) and admin-only `POST /api/app/version/publish`.
- `src/services/updateManager.ts` — Client update checker, critical-operation lock, dismissal tracking, and safe reload/OTA trigger.
- `src/components/settings/SoftwareUpdateView.tsx` — **Profile → Settings → Software Update** UI.
- `MYJPG/androidApp/src/main/java/com/myjpg/app/WebUpdateManager.kt` — Native OTA asset store, SHA-256 verification, atomic activation, and auto-rollback.
- `MYJPG/androidApp/src/main/java/com/myjpg/app/MainActivity.kt` — Serves OTA overlay first inside `WebViewAssetLoader` and exposes origin-scoped `MYJPGUpdates` bridge.

## Future Release Workflow (Web-Only Changes)
1. Make approved changes in Antigravity.
2. Increment `WEB_RELEASE_SEQUENCE` (and `APP_VERSION` in `src/lib/commerceApiVersion.ts` if desired).
3. Run `npm run lint`, unit tests, and `npm run build` (which automatically emits `dist/web-release-manifest.json`).
4. Push & deploy to Vercel (`https://jalpaiguri.vercel.app`).
5. Publish release metadata via admin-authenticated `POST /api/app/version/publish` (or rely on live `VERCEL_GIT_COMMIT_SHA` fallback).
6. Open MYJPG on mobile → **Profile → Settings → Software Update** → **Update Now**.
7. No new APK required for compatible web-only updates.

## Test Status
- Automated unit tests (`tests/update-manager.test.ts`): verify monotonic comparison, downgrade protection, minimum native version gate, and origin validation.
- Production `/api/app/version` and `/api/updates/latest` return HTTP 200 from `https://jalpaiguri.vercel.app`.
- Old-version-to-new-version physical Android OTA test: **NOT TESTED** (no physical device connected).
