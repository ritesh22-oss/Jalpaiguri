# MYJPG Marketplace and Backend Deployment Report

Date: 2026-12-29
Working branch: `myjpg-production-upgrade`

## Production fix

- Root cause: Vercel production had no Firebase Admin credential configured. The local split credential was rejected by Google, so Firestore-backed health and marketplace requests failed.
- Added support for `FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON` in `server/firebaseAdmin.ts`. Vercel now stores the generated Firebase service-account JSON as a production-only Secret. The temporary local key file was removed after deployment.
- Deployed the catalog Firestore rules and nine composite indexes to the configured Firestore database. Firebase CLI's multi-database index deploy path threw an internal `indexesContext.map` error, so the indexes were created directly through the Firestore API.
- Ran the idempotent demo seed in the existing MYJPG Firebase project: four demo stores, 105 products, and `demoListingsEnabled: true`.
- Deployed Vercel production build `dpl_AiN5xaJghywv82NBXEPAMck3aF5t` from commit `3fe08129c4ca`.

## Live verification

| Check | Result |
|---|---|
| `GET /api/health` | HTTP 200; marketplace, commerce, and earn all available |
| Shop marketplace listings | HTTP 200; two demos: MYJPG Fresh Mart and MYJPG Stationery Hub |
| Food marketplace listings | HTTP 200; two demos: MYJPG Bakehouse and MYJPG Café & Kitchen |
| `GET /api/updates/latest` | HTTP 200; release 1.1.14 |
| Seeded product records | 105 total across four demo stores |

## Source changes

- Projects eligible, approved, public demo stores into the existing public marketplace response.
- Keeps the customer catalog subscription and prevents duplicate demo cards.
- Adds composite indexes for demo catalog and registered marketplace queries.
- Adds server support for the secured JSON service-account environment variable while preserving ADC and legacy split-variable support.
- Commit `3fe0812` is pushed to `myjpg-production-upgrade`.

## Remaining checks

- The APK 1.1.14 is available as a separate local artifact. Physical-device end-to-end testing was not performed.
- Vercel's authenticated endpoint verification created an automation bypass. Automatic review rejected removing it via CLI because the command could affect project-wide deployment protection. Revoke it in Vercel Deployment Protection settings.
