# Production location, Maps and notification update

> The developer-only access instructions in this historical report are superseded by [Public Developer Test Mode](public-sandbox-update.md). Public sandbox entry no longer needs developer approval.

Implemented in the existing Firebase project and application. No live database records, registered users, cloud API settings, billing configuration or Vercel deployment were modified during this work.

## Behavior and fixes

- **Location first:** launch shows location verification before ordinary onboarding, authentication, profiles or home. A current GPS fix and the configured boundary determine access. Outside users see the existing restricted screen; unavailable/denied GPS shows the explanation and retry screen. National emergency resources remain reachable without location or completed authentication. There is no remote-citizen home bypass.
- **Secure developer testing:** the existing Developer Access Google sign-in works on the verification/restricted screens. Claims/UID approval remains server verified. Simulation presets, custom coordinates, reset and the persistent panel remain available in production. Coverage-mode test buttons require an active simulation. Read-only Maps/search POSTs are now allowed during test sessions; emergency dispatch, resident mutations and actual-contact operations remain protected. Unknown authorization state never disables national telephone resources. Existing developer setup: [developer-access.md](developer-access.md).
- **GPS truth:** unknown locations no longer initialize at Jalpaiguri. GPS eligibility resolves immediately, independently of address lookup. Late reverse-geocoding or watcher results cannot overwrite simulation. Emergency dispatch requires a real verified GPS reading, and uses that reading rather than a selected map view. The fabricated default family emergency contact was removed; genuine saved contacts are preserved.
- **Google lookups:** exact named map clicks resolve the actual Google place ID through Places API (New). Coordinate clicks make one classic Geocoding request, replacing the previous four-request v4/Destinations/Nearby fan-out and its incorrect fallback labels. Returned names, addresses and coordinates come from the provider. No city is guessed. Missing configuration, invalid selections, no results, rejected keys/billing, quota limits and network failures have explicit errors. Fetches time out after eight seconds. The inspector has loading and retry states, and ignores aborted/stale selections.
- **Camera:** a valid active GPS fix centers the home map at zoom 17 once. Each simulation-location change centers again; ordinary GPS updates do not continually undo manual panning. My GPS recenters at zoom 17, Jalpaiguri uses city zoom, the user marker is blue, and the accuracy circle uses actual reported GPS accuracy. Simulation is visibly labeled and does not invent an accuracy circle. Standard/Satellite/3D, directions, Street View, saved places and view-area controls remain present.
- **Keys and routing:** Vite and the public Maps-key endpoint use only `VITE_GOOGLE_MAPS_API_KEY`. Server REST calls use only `GOOGLE_MAPS_API_KEY`. Neither side falls back to the other's key. The existing Vercel nested-path rewrite remains covered by production-mode integration tests. Dynamic APIs use `no-store`, unknown API paths return JSON errors, and waterlogging telemetry returns an honest unavailable state with no incidents when no verified integration exists.
- **No sample notices:** the automatic eight-category notification seeder and its misleading “Load Official Notices & Alerts” button were removed, along with the fabricated waterlogging demo push. Existing exact seeder payloads are hidden from notification streams and removed by a one-time per-user server migration after sign-in. `legacyNotificationFingerprints.json` is an exact-match removal manifest, never a notification source; unrelated genuine records are preserved. Fake analytics were replaced by actual Firestore counts, and notification dispatch/broadcast now require administrator authorization and persist real records instead of returning fabricated delivery confirmations. Push delivery is not claimed when FCM is not configured.
- **Welcome:** an authenticated server endpoint reads the genuine Firebase account creation time and a stable rollout cutoff. It creates one fixed-ID welcome record and a private `_registrationEvents/{uid}` marker in the same Firestore transaction, with server timestamps. The marker survives deletion, refresh, reinstall, login and redeployment. Accounts created before rollout receive no welcome. The wording matches the requested title/message exactly. A delayed login or backend outage does not impose a short expiry on new-user eligibility. Genuine new registrations also retain the administrator registration event.
- **Notification controls:** the page and bell share a realtime subscription implementation that normalizes server timestamps and uses the **actual Firestore document ID**, overriding stale payload IDs. Individual deletion, Clear All with confirmation, individual read and Mark All as Read await Firestore writes and report failures. Bulk operations use batches of at most 400. Mark All also handles genuine legacy documents missing a `read` field. The owner can update only `read` or delete their own notifications; client-forged user/admin notices and registration-marker changes are denied. Empty text is “You're all caught up!” / “You have no new notifications.”
- **PWA:** the static-cache version was bumped, HTML stays network first with revalidation/no-store fetching, dynamic/auth/API requests are excluded, and registration uses root scope so nested routes do not request an HTML page as a worker. Android keeps its existing no-service-worker path.

## Required deployment configuration

The local configuration audit found that both Maps variables currently contain the **same key**, and the Firebase Admin service-account variables are unset. The code separates the key paths, but cloud settings cannot be corrected by substituting an invented key.

| Variable | Configuration |
| --- | --- |
| `VITE_GOOGLE_MAPS_API_KEY` | Dedicated public browser key; restrict HTTP referrers to approved Vercel/custom domains and the existing Android origin, and restrict API access to Maps JavaScript API and browser APIs actually used. |
| `GOOGLE_MAPS_API_KEY` | A **different, server-only** key for the existing Geocoding API, Places API (New), Routes and Street View endpoints as used. Do not give this key browser-referrer restrictions. Use IP restrictions only when the existing host provides known fixed egress; no paid static-egress service was added. Rotate the server key if it previously served as the public browser key. |
| `VITE_GOOGLE_MAPS_MAP_ID` | Existing configured map ID; existing default behavior is preserved. |
| `FIREBASE_PROJECT_ID` | `gen-lang-client-0813805041` |
| `FIREBASE_DATABASE_ID` | `ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a` |
| `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` | Authorized service-account credentials for the same project. Needed on Vercel for verified developer access and server-managed notifications. Prefer existing Application Default Credentials where supported locally. Never prefix secrets with `VITE_`. |
| `WELCOME_REGISTRATION_START_AT` | **Set once** to the ISO UTC timestamp of the first production rollout of this welcome system. Keep the same value on every later deploy. Accounts created before this boundary are existing users; later accounts remain eligible even if initialization is delayed. Missing/invalid configuration fails explicitly rather than welcoming every existing account. |
| Public sandbox | No developer UID, claim, email or approval variable is required. See the current public sandbox report. |
| `AUTH_ALLOWED_ORIGINS` | Exact approved HTTPS production origin(s), plus Android/local origins actually used. No wildcard. |
| `VITE_API_BASE_URL` | Empty for same-origin Vercel web. Preserve the approved HTTPS backend origin for Android builds. |
| `VITE_FIREBASE_*` | Preserve the existing Firebase project configuration and current valid web key. No Firebase project or account migration is required. |

Choose the initial welcome cutoff immediately before first rollout, for example using `date -u +%Y-%m-%dT%H:%M:%SZ`, then retain that value. Existing-user exclusion depends on using the real rollout boundary, not a later redeployment time.

Deploy the updated rules before the updated application:

```sh
npx firebase-tools deploy --only firestore:rules --project gen-lang-client-0813805041
```

Keep the existing named database selected by `firebase.json`. Set Vercel environment values, then build/redeploy the application. The first authenticated initialization performs exact legacy-sample cleanup for that user; no broad production-data purge was run locally.

Google Maps APIs require an enabled billing account, enabled APIs and available quotas. No APIs, billing accounts, paid services or quotas were enabled/changed, and no billable live Maps requests were made. Check those settings in the existing Google Cloud project before live testing. See [Geocoding billing](https://developers.google.com/maps/documentation/geocoding/usage-and-billing), [Places billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing), [Place Details field masks](https://developers.google.com/maps/documentation/places/web-service/place-details), and [API-key restrictions](https://developers.google.com/maps/documentation/places/web-service/get-api-key).

## Verification and limits

Commands:

```sh
npm run audit:maps
npm run test:production
npm run test:rules
npm run build
npm run lint
```

`audit:maps` prints only configuration booleans, never keys, and makes no billable calls. Its current nonzero result correctly flags the shared browser/server key.

The Firestore rules command uses the free emulator in project `demo-myjpg-notifications`, not production. It pins a Java-21-compatible CLI because the globally cached CLI requires Java 25. No new runtime dependencies were installed in the application.

| Check | Verified result |
| --- | --- |
| Production regression suite | 37 tests passed, including existing phone/Truecaller authentication tests. |
| GPS inside/outside, denial/unavailable, geocoder outage, unauthorized simulation, repeated presets/custom/reset, GPS races | Actual LocationProvider logic exercised with deterministic device/Firebase adapters; passed. These are not physical-device readings. |
| Maps road/named-place lookup, returned names/coordinates, missing keys, no results, rejected key, quota and upstream failure | Actual proxy handlers exercised with provider-contract fixtures; passed without billable requests. |
| Camera centering/no repeated snap and simulation transitions | Camera decision logic at zoom 17 exercised; passed. Actual Google-rendered camera movement/accuracy graphics still need browser/device verification. |
| Notification IDs/timestamps, individual delete/read, Mark All including missing read flags, bulk clear, error propagation | Passed, including batches over 1,001 records and ownership rejection. |
| Real Firestore rules/transactions | Emulator passed: concurrent welcome creation, server timestamps, persistent deletion/tombstone, existing-user exclusion, read/delete of 1,001 records, cross-user denial, forged notice denial and simulation write lock. |
| Vercel route normalization | Production-mode Express integration reached direct/rewritten reverse-geocode and realtime routes; passed. Unknown routes and unconfigured telemetry return honest results. |
| Production build | Vite frontend and bundled Express backend build passed. Existing large-chunk warning remains. |
| TypeScript lint | Five pre-existing assistant errors remain: missing NavigationContext assistant state and ApiClient `geminiChat`/`enhanceCivicReport` methods in three existing assistant components. No new TypeScript errors from this update. |

Not verified here: real physical GPS/permission dialogs, interactive Google maps clicks/directions/Street View, Google Cloud API restrictions/billing/quota state, live OAuth, actual devices receiving notifications, and the updated build on a deployed Vercel hostname. Those require the deployment configuration above and a browser/device. This session did not publish a Vercel deployment or change production Firestore data.

Full changed-file list: [production-update-files.md](production-update-files.md).
