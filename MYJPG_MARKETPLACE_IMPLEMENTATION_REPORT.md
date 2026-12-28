# MYJPG Marketplace Implementation Report

Date: 2026-12-28  
Branch: `myjpg-production-upgrade`

## Results

The app no longer requires a developer preview URL and starts directly in the normal application. The separate Developer Access card, sign-in and preview gate were removed. Existing administrator authorization remains required for demo marketplace controls and administrative API operations.

Four fictional demo businesses and 79 test products are defined for an idempotent, database-backed catalog: Fresh Mart (30), Stationery Hub (19), Bakehouse (15), and Café & Kitchen (15). Demo listings and products carry explicit `isDemo` and `publicListing` fields. Their labels identify them as “Demo Store — Test Orders Only.” Grocery, stationery, bakery and restaurant scenes use their existing distinct 3D layouts. Demo orders retain server-calculated pricing and inventory transactions. COD is labelled as a test order, and Razorpay is available only when test credentials are configured.

The seed script and visibility switch target the existing Firebase project and `commerceDemos/catalog` namespace. The production database was **not seeded** and Firestore rules/backend were **not deployed**, because the production host could not be reached. The APK therefore contains the updated client and points at the existing configured backend, but it will not see demo listings until the matching backend and rules are deployed and the seed is run.

## Root cause findings

- The removed preview gate and preview environment configuration made normal app startup depend on private-preview configuration.
- Commerce code referenced the separate `commerceDemos/staging` namespace and a staging project gate. That prevented the normal app and existing Firebase project from sharing a catalog.
- The source tree contains the current commerce and Earn API routes, but the deployed backend version could not be inspected. The prior “Unknown MYJPG API route” may indicate that production is running an older backend; this remains **unverified**.
- A direct request to `https://jalpaiguri-9xup.vercel.app/api/health` failed at DNS resolution (`curl: (6) Could not resolve host`). No HTTP status or response body was available. This report does not claim production route health.

## Implementation map

- Removed private preview workflows, URL guards, routes, components, scripts and tests. The regular verified-admin and Firestore authorization paths remain.
- Updated `CommerceContext` to observe the global demo visibility setting and query published demo stores/products in the existing catalog namespace.
- Restricted customer Firestore reads to published demo records while the global setting is enabled; client writes remain denied.
- Added and updated four demo catalogs, store metadata and category-specific 3D scene details.
- Updated marketplace labels and empty states, admin demo controls, test-only checkout copy and guest checkout sign-in handling.
- Extended `/api/health` to report marketplace, commerce and Earn module availability without exposing project credentials.
- Added `scripts/seed-commerce-demo.ts`, guarded by `MYJPG_DEMO_SEED_CONFIRM=YES`; it checks the existing configured project and uses stable document IDs.
- Added `MYJPG_MARKETPLACE_IMPLEMENTATION_REPORT.md` (this file).

## Configuration and deployment

- The Android build uses `VITE_API_BASE_URL` when set, otherwise its existing production backend default. `.env` does not set `VITE_API_BASE_URL`; it continues to use that existing default.
- Backend deployment still needs the existing Firebase Admin credentials, matching `FIREBASE_PROJECT_ID` and database ID, and a strong `COMMERCE_PIN_SECRET`. Keep these server-only.
- Razorpay Test Mode needs `RAZORPAY_KEY_ID` beginning with `rzp_test_` and `RAZORPAY_KEY_SECRET`. No Razorpay test configuration was present in the inspected environment; online test payment was not exercised. COD remains a test transaction.
- To publish the demo records after the backend/rules deployment is authorized, run `MYJPG_DEMO_SEED_CONFIRM=YES npm run seed:commerce-demo` with the existing project credentials. The seed is idempotent. Do not point it at another Firebase project.
- Firestore rules changed for public reads of enabled published demo catalog records; those rules must be deployed with the backend before normal clients can read the new catalog.

## Verification status

| Check | Status | Evidence / limitation |
|---|---|---|
| TypeScript | PASS | `npm run lint` |
| Demo catalog and pricing tests | PASS | `npm run test:commerce` — 10 tests passed |
| Production web/API build | PASS | `npm run build` |
| Android debug APK | PASS | `:androidApp:assembleDebug` completed |
| APK local artifact | PASS | `MYJPG-updated-debug.apk`, 67,729,346 bytes |
| Commerce Firebase emulator end-to-end | BLOCKED | `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST` and Playwright configuration were not available |
| Live `/api/health` and marketplace/Earn HTTP checks | BLOCKED | Hostname DNS did not resolve; no HTTP status could be collected |
| Firestore production seed/rules deployment | BLOCKED | Production reachability unavailable; no live data or rules were changed |
| Release AAB | BLOCKED | Build reached R8 release minification but stopped producing output; the task was interrupted. The existing older AAB was not refreshed. |
| Physical Android install/upgrade and feature exercise | NOT TESTED | No device session was available |
| Live payments, real dispatch, KYC or bank payout | NOT TESTED | No live provider/account operation was attempted; demo dispatch requires a configured synthetic test partner |

## Known limits

The debug build proves that the Android bundle compiles and packages; it does not prove network connectivity from a physical device or production backend compatibility. The production seed must not be considered complete until the existing Vercel host resolves, the routes/rules are deployed, and the health/catalog/order checks pass. The release signing material was not inspected or used. No demo partner account was created or promoted to a real KYC status.

## Install the debug APK

Copy `MYJPG-updated-debug.apk` to the Android phone and open it, allowing installation from that file source if Android asks. It is a debug-signed APK. Android will only accept it as an upgrade over an install signed with the same debug key; otherwise uninstall the prior debug build first. Keep the existing production-signed app installed separately if its signing key differs.

After install, the regular app should open without Developer Access or a preview URL. Commerce listings will require production backend/rules deployment and the authorized seed described above. Physical-device checkout and order verification remain untested.
