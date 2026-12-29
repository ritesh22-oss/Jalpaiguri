# MYJPG Marketplace and Backend Deployment Report

Date: 2026-12-29
Working branch: `myjpg-production-upgrade`

## Production findings

- `GET /api/health` returned HTTP 200, but reported backend `1.1.11`, commit `4f68690f3612`, and only marketplace/Earn modules. The commerce module and update handlers are absent from that deployed version.
- `GET /api/marketplace/listings?type=shop&q=&category=&facets=1` returned HTTP 200 with `count: 0`, `launched: false`, and no listings. The food endpoint returned the same result.
- The installed update client requests `/api/app/version`. Production returned HTTP 404 with `API_ROUTE_NOT_FOUND`. `/api/updates/latest` also returned HTTP 404.
- Production commit `4f68690f3612` is `origin/main`. The latest source on `myjpg-production-upgrade` is `0fecafc`, a separate branch. The local `vercel.json` disables Git deployments. This explains why pushing the feature branch did not update production. The linked Vercel project is `jalpaiguri`; the Vercel CLI/dashboard branch setting was not available to inspect here.
- The registered-business listing query reads `publicBusinessListings`. The commerce seed and customer store subscription use `commerceDemos/catalog`. Before this follow-up, the listing API did not include published demo catalog records, so seeding that catalog alone could leave the API response empty.
- Direct local Admin SDK reads failed with gRPC `16 UNAUTHENTICATED` (“Request had invalid authentication credentials”). The configured project ID matches the app, but the local Admin client email/private-key pair is not accepted. The read-only public listing API worked, so this does not establish that Vercel’s server credentials are invalid.

## Source changes prepared on the feature branch

- Added a projection from eligible, explicitly marked demo stores into the existing public marketplace listing response. It only includes records when the server-controlled `demoListingsEnabled` setting is true and each store is approved, published, demo-marked, and public. Registered listings remain supported.
- Kept the customer app’s existing catalog subscription and avoided duplicate demo cards when both listing sources return the same store. API-projected demo cards carry the test-only label and open the virtual store.
- Expanded the idempotent demo catalog to 105 products: Fresh Mart 35, Stationery Hub 25, Bakehouse 20, and Café & Kitchen 25.
- Added Firestore composite indexes for the published demo store and product queries.
- Added packaged-backend assertions for both update route aliases and their release metadata. The existing route is mounted before the API 404 handler; the normal build generates `dist/web-release-manifest.json`.

The branch source is prepared; it is not deployed. No Firebase records or production rules were changed. The seed was not run because the local Admin SDK credentials fail authentication, and production publication requires approval.

## Verification

| Check | Status | Evidence |
|---|---|---|
| Production health | PASS | HTTP 200; deployed version/commit reported above |
| Production shop/food listing endpoints | FAIL | HTTP 200, zero eligible records in both responses |
| Production `/api/app/version` | FAIL | HTTP 404 `API_ROUTE_NOT_FOUND` |
| Production `/api/updates/latest` | FAIL | HTTP 404 `API_ROUTE_NOT_FOUND` |
| Local TypeScript check | PASS | `npm run lint` |
| Local demo catalog/pricing/projection tests | PASS | `npm run test:commerce` — 12 passed |
| Local update-manager tests | PASS | 5 passed |
| Production web/backend build | PASS | `npm run build`; generated the release asset manifest and bundled `build/server.cjs` |
| Packaged backend route test | PASS | `npm run test:packaged-backend`; update route aliases returned valid metadata locally |
| Local Admin SDK Firestore read | BLOCKED | gRPC 16 UNAUTHENTICATED; no database counts verified |
| Demo seed and production rules deployment | BLOCKED | No writes made; Admin credentials need repair and production publishing needs your approval |
| APK rebuild | NOT BUILT | Explicitly held until the backend and listing acceptance checks pass |
| Physical Android end-to-end | NOT TESTED | No device test performed |

## Deployment boundary

The feature branch already contains the update endpoint and commerce backend source, but production runs a different commit on `main`. Git-based Vercel deployments are disabled in the repository configuration. A production deployment therefore needs an authorized deployment path for the existing linked Vercel project and your approval before replacing the public release.

The APK was not rebuilt in this follow-up. The existing APK file has local modifications and was left untouched.
