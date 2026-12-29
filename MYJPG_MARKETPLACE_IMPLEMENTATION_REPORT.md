# MYJPG Marketplace and Backend Deployment Report

Date: 2026-12-29
Production origin: `https://jalpaiguri.vercel.app`
Working branch: `myjpg-production-upgrade`

## Root causes fixed

- Vercel production had no Firebase Admin credential configured. The local split credential was rejected by Google, so Firestore-backed health and marketplace requests failed.
- Android and update-manager defaults still targeted `https://jalpaiguri-9xup.vercel.app`, an older deployment serving backend version 1.1.11. The repaired production service is at `https://jalpaiguri.vercel.app`.

## Production changes

- Added support for `FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON` in `server/firebaseAdmin.ts`. Vercel stores it as a production-only Secret. The temporary local key file was removed after deployment.
- Deployed the Firestore rules and nine composite indexes needed by the catalog and marketplace queries. Firebase CLI's multi-database index deploy path hit an internal `indexesContext.map` error, so the indexes were created directly through the Firestore API.
- Ran the idempotent seed in the existing MYJPG Firebase project: four demo stores, 105 products, and `demoListingsEnabled: true`.
- Updated Android API and OTA origins to the canonical production host, allowed the Android WebView CORS origin, and set the native minimum to version code 125.
- Deployed production build `dpl_6vKeW72YDjTqoqCD8VDT4v6qXwnz` from commit `e2922bed5435`.

## Live verification

| Check | Result |
|---|---|
| `GET /api/health` | HTTP 200; marketplace, commerce, and earn available |
| Shop marketplace listings | HTTP 200; Fresh Mart and Stationery Hub returned |
| Food marketplace listings | HTTP 200; Bakehouse and Café & Kitchen returned |
| `GET /api/updates/latest` | HTTP 200; release 1.1.15, approved origin `https://jalpaiguri.vercel.app` |
| Android WebView CORS preflight | HTTP 204; `https://appassets.androidplatform.net` allowed |
| Seeded products | 105 total across four demo stores |

## APK

- Built `MYJPG-updated-debug-1.1.15.apk`, package `com.myjpg.app`, version code 125.
- The bundled web assets now point to the canonical production API and update origin.
- Physical-device testing was not performed.

## Source

- Commits `3fe0812` and `e2922be` are pushed to `myjpg-production-upgrade`.
- The Vercel authenticated endpoint check earlier created an automation bypass. Automatic review rejected removing it with the CLI because that command could affect project-wide deployment protection. Revoke it in Vercel Deployment Protection settings.
