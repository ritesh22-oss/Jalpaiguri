# Public Developer Test Mode and real GPS

This update supersedes the developer-only access requirements. No Google developer sign-in, approved UID, email allowlist, custom developer claim, localhost check or developer-approval endpoint is needed to enter the public sandbox.

## Public flow

The existing restriction-screen branding and layout are preserved. A collapsible **Developer Test Mode** panel now appears on the restricted, location verification, permission and onboarding screens for every visitor. It includes:

- Jalpaiguri (Inside), Chennai (Outside), Kolkata (Outside), Siliguri (Outside).
- Custom latitude/longitude with range validation.
- City and District test coverage modes, selectable before or after choosing a location.
- Continue to Onboarding, enabled for an inside simulated location.
- Reset to Real Device GPS.

Choosing Jalpaiguri immediately activates the sandbox, validates the simulated coordinates and opens normal onboarding. Google/phone sign-in remain normal authentication choices. The existing guest exploration button now opens the supported public home/directory/shop/healthcare/map views instead of redirecting back to onboarding. Private profile, merchant and administrator views still require their existing account permissions. Public test mode never grants administrator access.

A persistent in-app public sandbox indicator shows the test locality and coordinates. Its panel allows further switches without signing out. The versioned `myjpg_public_sandbox_v1` localStorage record restores the simulated point and test coverage mode before authentication hydration on refresh. Storage is a **sandbox selector**, never an authorization source. Browsers that disable storage can still use an in-memory session but cannot guarantee refresh persistence.

Reset removes the stored simulation, requests fresh actual GPS, restores configured production coverage and releases the server write lock. If backend synchronization is unavailable, actual GPS verification still resumes while production writes stay locked; retry reset after recovery. Signing out preserves public simulation. A previously bound account's server lock can only be cleared by that authenticated account; if reset was performed after signing out, sign back in and reset again before production writes.

## Real, simulated and active locations

`LocationContext` now maintains separate real device and simulated records. Simulation never overwrites the actual GPS record.

| State | Meaning |
| --- | --- |
| `realDeviceLocation` | Actual browser/native WebView GPS coordinates, reported accuracy and provider-resolved address. |
| `verifiedGpsLocation` | Actual GPS record only while the real reading is valid; used for real emergency dispatch. Never simulated. |
| `simulatedLocation` | Explicit test coordinates and preset/custom test label; separate from actual GPS. |
| `activeMapLocation` | Simulated point during a sandbox session; real GPS otherwise. |
| `sandboxMode` / `isSimulating` | Whether the public sandbox selector is active. No account role is changed. |
| `serviceAreaStatus` | Coordinate validation under test coverage during simulation, configured production coverage otherwise. |
| `addressStatus` / `addressError` | Independent address lookup progress and retryable failure; cannot admit or reject a location. |

The verification/restricted screen shows **Real GPS**: locality/city, available district/state/country, actual coordinates, measured accuracy, distance to Jalpaiguri and real coverage. Simulated locations are explicitly labeled **Test location** elsewhere. If address providers fail, the real coordinates remain visible with **Retry address lookup**; no city is inferred from a radius or filled in as Jalpaiguri/Chennai. Failed fresh GPS verification fails closed rather than admitting a stale inside reading.

Real GPS is requested once on startup, not on each authentication change or simulation switch. Background GPS/geocoder results update only the real record. An active simulated point stays the active map/coverage source. Address updates merge into the latest real coordinates; old address responses cannot roll back GPS. Stationary watchers reuse recent resolved address information and throttle lookups instead of continuously making provider requests.

The existing map camera logic still centers the active point at zoom 17, recenters after simulation changes, and allows manual panning/zooming afterward. My GPS uses the active simulated point while in the sandbox. Standard, Satellite, 3D, directions, fullscreen and Street View controls remain present.

## Address pipeline and Vercel

Real GPS eligibility resolves immediately without waiting for geocoding. Address resolution tries the existing `/api/location/reverse-geocode` proxy first. If it fails, the existing public browser Maps key loads/reuses the Google Maps JavaScript Geocoder and requests the address for the actual coordinates. Only actual provider address components are displayed. If both paths fail, there is a coordinate-only retry state.

The browser key must authorize the current origin and the Google Geocoding service must be enabled in the same existing Maps project. See [Google's Geocoding service documentation](https://developers.google.com/maps/documentation/javascript/geocoding) and [Geocoder API reference](https://developers.google.com/maps/documentation/javascript/reference/geocoder). No billing, quotas, APIs or paid services were enabled or changed during this work. Browser fallback uses the existing Google service and its existing billing/quotas; all automated tests intercepted provider requests or used contract fixtures, so no billable live lookups were made.

Keep these existing environment settings:

- `VITE_GOOGLE_MAPS_API_KEY`: public browser key restricted to approved website/Android origins; allow Maps JavaScript and the Geocoding service used by the browser fallback.
- `GOOGLE_MAPS_API_KEY`: separate server-only key for the existing REST proxies, with appropriate API restrictions. It is never used as a browser fallback key.
- `VITE_API_BASE_URL`: empty on same-origin Vercel web; preserve the approved HTTPS backend origin for Android, without an `/api` suffix.
- Existing Firebase project/database configuration and `FIREBASE_ADMIN_CLIENT_EMAIL` / `FIREBASE_ADMIN_PRIVATE_KEY` on the backend for verified signed-in write isolation. Guest sandbox entry does not need Firebase Admin credentials; signed-in UID locks use the normal backend credentials, not developer approval.
- Existing `AUTH_ALLOWED_ORIGINS` and normal Firebase authorized domains for normal Google/phone authentication. They do not gate public sandbox entry.
- Existing `WELCOME_REGISTRATION_START_AT`: retain the original stable welcome rollout boundary; do not reset it for this deployment.

`DEV_TESTER_UIDS`, `DEV_TESTER_EMAILS`, `ALLOW_DEV_LOCATION_SIMULATION` and developer claims are no longer used for simulation. The old approval routes/policy and developer-claim setup script were removed. Existing actual administrator claims/permissions remain intact.

The existing nested-path Vercel rewrite covers the new `/api/sandbox/*` routes, alongside reverse-geocoding and realtime routes. Dynamic API responses remain uncached. The service-worker cache version is bumped to v6 so existing clients update from the old authorization UI. Android's existing no-service-worker behavior remains unchanged.

## Backend isolation

Public entry changes no Firebase claims or account roles. Safety is enforced in several places:

1. `POST /api/sandbox/session` accepts guests without an approval check and sets an HttpOnly, SameSite sandbox cookie. This cookie only **restricts operations**; it is not a credential or privilege token.
2. When the visitor signs in, the same endpoint verifies the ordinary Firebase ID token, ignores any client-supplied UID/role, and binds a server-only `_developerSessions/{verifiedUid}.active` write lock. Preserving this existing collection avoids any database migration.
3. Backend resident-affecting mutations reject the sandbox cookie, sandbox header, simulated location marker, or active verified-UID lock. Production mutations require normal Firebase authentication. Read-only Maps/search POSTs remain available. Anonymous callers cannot simply omit the marker and issue production mutations.
4. Firestore rules require an authenticated user for production writes and reject a locked sandbox UID, including direct SDK writes. Clients cannot change the server lock or registration markers. Normal administrator permissions are unchanged.
5. The application write facade keeps sandbox add/update/delete actions in its bounded local test log. Blood-request confirmations and general success toasts explicitly say sandbox preview/no resident delivery. Real SOS dispatch, calls, SMS and resident-contact links remain disabled during simulation; the existing offline Test Safety Alert remains available.
6. `/api/sandbox/records` acknowledges only explicitly labeled sandbox actions with `sandbox: true` and `delivered: false`; it has no production dispatch path and writes no resident records.

Entering the UI remains possible if a backend is temporarily unavailable. Test operations stay local and backend resident calls carry the restrictive marker; a signed-in synchronization warning makes the missing UID lock explicit. Configure the existing Firebase Admin backend and deploy the rules before production rollout so the authoritative UID lock is operational.

No fake traffic/waterlogging/incident notifications were reintroduced. Welcome idempotency, actual notification document IDs, batched deletion, read operations, cross-device subscriptions and deleted-welcome tombstones are preserved. Sandbox sessions cannot mutate real personal notifications. A genuine newly registered account can initialize its one-time production welcome after leaving the sandbox; entering/leaving test mode does not duplicate it.

## Verified results

Run:

```sh
npm run test:production
npm run test:rules
npm run build
npm run lint
```

Optional real-browser verification uses the existing Chrome installation plus Playwright's driver. It was installed only under `/tmp`, not added to application dependencies:

```sh
npm install --prefix /tmp/myjpg-browser-validation --no-audit --no-fund playwright-core
PLAYWRIGHT_CORE_PATH=/tmp/myjpg-browser-validation/node_modules/playwright-core/index.mjs npm run test:browser
```

Set `CHROME_EXECUTABLE` when Chrome is installed elsewhere. External Google/Firebase services are blocked in the browser test; geolocation and address responses are test fixtures, not physical/live location claims.

| Verification | Result |
| --- | --- |
| Regression suite | 44 tests passed: public guest entry, no developer approval, real/simulated state separation, presets/custom/modes, refresh persistence, normal sign-in/out state continuity, reset, GPS failures/races, address fallback/throttling, backend cookie/header/UID locks, guest permission boundaries, notification and authentication regressions. |
| Production Chrome flow | Passed: outside GPS fixture → real location card → open public Developer Test Mode → Jalpaiguri → onboarding → guest home → refresh still simulated → reset → real outside restriction → normal Google authentication screen. No developer login button was present. |
| Browser Geocoder fallback | Passed in Chrome: failed REST proxy → actual script-loader/Geocoder callback path with intercepted provider response → resolved locality/state/country. |
| Firestore emulator | Passed with an ordinary non-admin UID: public session endpoint binds the real server lock; production SDK writes are denied, administrator data stays protected, anonymous production writes are denied, and verified reset restores normal owner writes. Existing concurrent welcome, persistent deletion and 1,001-record batch tests also passed. |
| Production build | Frontend and Express backend build passed. Existing bundle-size warning remains. |
| TypeScript lint | Five pre-existing assistant-component errors remain; no new errors from the public sandbox update. |

Not verified: the updated code on a deployed Vercel hostname, real physical GPS/permission dialogs, live Google address/map responses or cloud API/billing/restriction settings, actual Google OAuth/phone OTP completion, or a physical Android build/device. No production Firestore data, registered users, cloud keys or deployment were changed. The current live site will use this update only after the code and rules are deployed.

Deploy the updated existing-project rules before the application:

```sh
npx firebase-tools deploy --only firestore:rules --project gen-lang-client-0813805041
```

Full changed-file list: [public-sandbox-files.md](public-sandbox-files.md).
