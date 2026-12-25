# MYJPG Production Synchronization Report

## Confirmed production findings

Checked the linked Vercel production API on 25 December 2026 before deploying the fix:

- `GET /api/dining/discover` returned **0 businesses**. Its sync state reported **4 failed requests** and Google Places quota exhaustion (`429`). The API therefore exposed a real upstream failure as an empty directory when no in-memory or discovery-cache records were available.
- `GET /api/news` returned **9 items** (7 news items and 2 events). The newest returned article had `publishedAt` `2026-12-25T10:12:00.000Z`.
- `GET /api/news/status` reported `schedulerMode: vercel_cron` and `status: idle`. The checked-in Vercel cron runs `/api/internal/news/sync` once per day (`0 1 * * *`). Vercel serverless instances do not run the persistent Express interval scheduler.
- Existing news was only refreshed on a Vercel request when the in-memory and Firestore candidate list was empty. A nonempty but stale Firestore feed could therefore remain stale between daily cron executions.
- The Android Gradle configuration defaults to the existing HTTPS production API origin `https://jalpaiguri-9xup.vercel.app`; no localhost URL was found in the Android API base configuration.

## Changes

- The dining discovery response now includes approved/verified records from the existing `restaurants` collection as a fallback. It returns only public listing fields and excludes owner account fields. Google Places failures are retained as errors, do not advance the successful refresh time, and are persisted with a five-minute retry cooldown.
- Dining records without valid coordinates remain browseable without a calculated distance. Distance filtering and ranking use actual coordinates only.
- The dining marketplace displays the source failure when live discovery is degraded while retaining available listings.
- News revalidation now uses the stored successful synchronization timestamp and a five-minute freshness threshold. Stale Firestore data is refreshed on a client request with a bounded wait; if refresh fails, the previously valid feed remains available.
- Android version is now **1.1.5** (`versionCode 115`). No signing configuration was changed.

## Verification

- `npm run lint`: passed.
- `npm run test:production`: **59 passed, 0 failed**. The final run needed permission to bind local test servers; the sandbox-only run produced `listen EPERM` errors.
- `npm run build`: passed.
- Android `:androidApp:syncWebAssets :androidApp:assembleDebug`: passed with the configured Android SDK.
- APK metadata: `com.myjpg.app`, version `1.1.5`.
- No Android device was attached, so install/upgrade behavior was not physically tested.
- A release AAB was not built because release signing material is not configured in this checkout.

## Before/after data counts

| Dataset | Before fix, production | After fix |
| --- | ---: | --- |
| Dining API businesses | 0 (4 Places requests failed with 429) | **0** after deployment; 4 Places requests still failed with 429 and the approved Firestore fallback returned no records |
| News API items | 9 total; latest article at 10:12 UTC | Not re-fetched after deployment because `/api/news` can run synchronization and dispatch notifications; read-only status showed 0 hydrated items on that serverless instance |

Google AI Studio Preview and an installed Android device were not available for equivalent-coordinate comparison. Thumbnail URLs existed on the newest production items inspected, but Android image rendering was not tested; the precise cause of the reported missing thumbnails is therefore unconfirmed.

## Scheduler and remaining limits

The existing Vercel cron remains daily to stay compatible with the linked project’s configured Hobby-compatible schedule. Active clients now trigger revalidation after five minutes of staleness. Closed clients still depend on the daily cron; minute-level background collection would require a scheduler plan/configuration that is not enabled here. No billing or Maps credential changes were made.

The post-deployment dining check confirms the updated backend is live, but the data problem remains: Places is quota-limited and the approved-record fallback returned no records. Restoring live Google results requires the existing Places quota to recover or valid approved MYJPG listings to exist in the configured Firestore database. No source records were invented or copied from preview.

The requested protected developer diagnostics panel was not added. Thumbnail rendering on Android and the equivalent-location Preview/APK comparison also remain unverified.

## Git, deployment, and artifacts

- Implementation commit: [`44630ec`](https://github.com/ritesh22-oss/Jalpaiguri/commit/44630ec)
- Branch: `main` (pushed to the existing `origin`)
- Production project: existing linked Vercel project `jalpaiguri`
- Production deployment: [jalpaiguri.vercel.app](https://jalpaiguri.vercel.app)
- Deployment inspect: [Vercel deployment details](https://vercel.com/ritesh22-oss-projects/jalpaiguri/98qZHdBbWcQBDHsSwvGxYoGkhftJ)
- Debug APK: `MYJPG/androidApp/build/outputs/apk/debug/androidApp-debug.apk`
- Release AAB: not built (release signing credentials unavailable)

## Modified source files

- `server/dining.ts`
- `server/services/diningDiscoveryService.ts`
- `server/services/cityPulseService.ts`
- `src/components/dining/DiningMarketplaceView.tsx`
- `src/utils/diningDiscoveryClient.ts`
- `tests/city-pulse.test.ts`
- `tests/dining-discovery.test.ts`
- `package.json`
- `MYJPG/androidApp/build.gradle.kts`
