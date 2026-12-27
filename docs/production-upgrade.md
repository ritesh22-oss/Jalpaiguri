# MYJPG 1.1.9 production-readiness update

The existing MYJPG React app, Express API, Firebase project, and Kotlin WebView wrapper were updated on the local `myjpg-production-upgrade` branch. The working tree also carries earlier map and location work. The APK uses package `com.myjpg.app`, version code 119, and the same debug signer as 1.1.8.

## What changed

- **Health** uses a compact illustrated banner, nine service shortcuts, the current location, nearby provider records, and a small health-camp empty state. The camp feed distinguishes loading, failure, and an empty verified list. The vaccination shortcut opens the vaccination filter.
- **Recommendations** keep swipe navigation and pause for interactions, hidden pages, and reduced motion. The artwork is bundled locally. Certificate cards use a dedicated SVG and government recommendations open the selected source record.
- **Discover** replaces the listed worker counts with shared, live counts of verified public workers. Services without a consistent verified count show descriptive links. Tourism has four featured items, search including Bengali aliases, category filters, a separate detail view, and a gallery. Directions and distances require verified coordinates.
- **Tourism management** uses the existing `tourism_places` collection and admin authorization. Admins can save drafts, review and publish records, archive records, and upload and reorder photos. The API omits drafts and archived records. Eight source-backed attractions supplement the existing directory. Additional research leads are available as drafts with unverified visitor details and geometry.
- **Notifications** use the existing native Firebase Messaging service. The inbox groups records by day and keeps read/delete state per user. Encoded RSS markup is removed before it reaches the UI. Official notices and ordinary news use separate channels. Native taps check the recipient, wait for routing readiness, open a supported destination, and mark the account’s record read. Android settings distinguish permission, channel, registration, and observed receipt. The administrator test targets a registered device and is rate-limited.
- **Android permissions** use a non-prompting startup location permission check, explicit retry and settings actions, and Android’s Photo Picker or document picker. Optional notification setup is offered to new native accounts. The production service-area configuration is preserved.
- **Developer access** requires a server-verified administrator and an acknowledged write lock before activating the predefined test location. Guest access outside the service area is blocked. The panel removes arbitrary location inputs and provides a small indicator and administrator diagnostics.

## Confirmed causes and field verification

- Auth startup called persistence configuration twice. It also deleted the cached profile while Firebase was still hydrating, then used device-wide onboarding flags and a default locality after some profile-read failures. Startup now waits on one persistence path, retains the Firebase identity through a profile fetch failure, and scopes profile and setup cache entries to the Firebase UID. Explicit token-expiry responses can trigger one shared SDK refresh and retry. Repeated Google OAuth on a handset remains unverified.
- Native FCM was already implemented. Confirmed defects included competing foreground banners, misclassification of ordinary RSS as government, absent per-tap read updates, and acknowledgment before recipient verification. The existing Firebase function trigger and scheduled news ingestion are still required for background delivery. FCM acceptance only records successful handoff. No Android handset or emulator was connected for tray, lock-screen, reboot, force-stop, or in-place OAuth testing.
- The configured Firebase **web** key was accepted by Identity Toolkit. A run of the news integration test encountered Firestore Admin authentication failure and passed its fallback assertions. That run does not establish production admin credentials or deployed trigger health.

## Verification

| Check | Result |
| --- | --- |
| `npm run lint` | TypeScript passed. The project’s lint script runs the type checker. |
| `npm run test:production` | 64 passed. |
| `node --import tsx --test tests/location-selector.test.ts tests/location-discovery-upgrade.test.ts tests/discover-cards.test.ts` | 18 passed. |
| Firebase CLI 14.22.0 Firestore emulator, `tests/firestore-notifications.test.ts` and `tests/native-push.test.ts` | 4 passed, including notification ownership, tourism draft protection, deduplication, invalid token handling, and category routing. Firebase CLI 15 required a newer Java runtime than the installed JDK 21. |
| `npm run verify:vercel-crons` and `npm run verify:firebase` | Passed. The Vercel schedules are daily and Hobby-compatible. |
| `npm run test:packaged-backend` | Passed against the compiled API using local HTTP. |
| `npm run test:browser` | Passed outside-area restrictions, permission changes, guest developer-mode denial, and browser geocoder fallback. |
| Chrome UI fixtures | Health, all nine shortcuts, category navigation, empty camps, tourism search and expansion, unavailable directions, Bengali content, and sanitized notification text covered at 320–768 px. |
| `./gradlew :androidApp:assembleDebug :androidApp:testDebugUnitTest` | Web build, native compilation, and APK assembly passed. The Android JVM unit-test task had no source files. Gradle reported existing SDK XML and deprecated Android API warnings. |
| Packaged Android WebView browser smoke test | Passed. The APK assets loaded at the Android HTTPS origin with a simulated native GPS bridge. API routing and guest restrictions passed. |
| Android SDK verification | APK signature, package, version, checksum, and matching debug signer verified. The bundled web assets passed a scan for service-account credential patterns. |

Screenshots use fixture account, location, and notification data. See the [browser captures](./production-upgrade-qa/).

## Installation and rollout

Install [MYJPG 1.1.9 debug](../MYJPG/FINAL_APK/MYJPG-1.1.9-debug.apk) over the 1.1.8 debug build signed with the same key. On an authorized device, use `adb install -r MYJPG-1.1.9-debug.apk`. If the installed app has a different signer, Android rejects the update. Use a build signed with the installed release key to preserve its app data and session.

The project, package name, signing configuration, and existing Firestore collection names were preserved. No packages or plugins were added in this upgrade. The RSS parser uses the installed `fast-xml-parser`. The existing Firebase and AndroidX SDKs provide FCM and the system file pickers.

Backend and Firebase changes are local. Release the Express API, Firestore and Storage rules, and the existing Firebase Functions dispatcher together after environment verification. The Android bundle points to the configured HTTPS backend. No bulk migration or new composite index is required by these changes. The inbox hides old sample notices at read time and the startup deletion routine is removed. Tourism drafts and legacy records remain in the existing collection. New status and verification fields are backward compatible. Review gallery changes against the production Storage bucket and send a test FCM event to an authorized device before release. The existing cron cadence and Firebase billing configuration were untouched.

The pasted brief was available. The 14 referenced screenshots were absent. Several tourism leads lack verified locality, coordinates, or visitor information, and no wellness business was added from an unverified source.

## Files changed for this upgrade

- **Android** `MYJPG/androidApp/build.gradle.kts`, `MainActivity.kt`, `notifications/MYJPGMessagingService.kt`, `notifications/NotificationChannels.kt`
- **API and deployment configuration** `.env.example`, `server.ts`, `server/cityUpgrade.ts`, `server/notifications.ts`, `server/phoneAuth.ts`, `server/publicSandbox.ts`, `server/testSessionGuard.ts`, `server/services/articleMetadataService.ts`, `server/services/cityPulseService.ts`, `functions/notification-dispatch.cjs`, `firestore.rules`, `storage.rules`, `public/service-worker.js`, `tsconfig.json`
- **Frontend foundation** `src/App.tsx`, `src/context/AppContext.tsx`, `src/context/AuthContext.tsx`, `src/context/ExpoContext.tsx`, `src/context/LocationContext.tsx`, `src/context/NavigationContext.tsx`, `src/lib/firebase.ts`, `src/lib/developerTestMode.ts`, `src/services/apiClient.ts`, `src/services/pushNotificationService.ts`, `src/hooks/useUserNotifications.ts`, `src/types/index.ts`, `src/utils/notifications.ts`, `src/utils/notificationText.ts`
- **Health, Home, and location UI** `src/components/views/MedicalView.tsx`, `HomeView.tsx`, `LocationPermissionRequiredView.tsx`, `LocationVerificationView.tsx`, `OutsideAreaView.tsx`, `ProfileSetupView.tsx`, `NearbyView.tsx`, `src/components/health/HealthHeroAndActions.tsx`, `HealthServiceIllustration.tsx`, `HealthCampsFeedSection.tsx`, `src/components/home/SmartDiscoverCarousel.tsx`, `SmartDiscoverIllustrations.tsx`, `illustrations/CategoryIllustrations.tsx`, `src/utils/smartDiscoverEngine.ts`
- **Tourism, workers, inbox, and administration** `src/components/views/DiscoverView.tsx`, `WorkersView.tsx`, `NotificationsView.tsx`, `src/components/tourism/TourismDirectory.tsx`, `src/components/admin/AdminTourismManagement.tsx`, `AdminCityUpgradePanels.tsx`, `CMSManager.tsx`, `src/components/common/DeveloperAccess.tsx`, `ExpoDevMenuModal.tsx`, `ExpoDeviceShell.tsx`, `LocationVerificationPanel.tsx`, `NativePermissionsSetup.tsx`, `PushSettings.tsx`, `src/data/tourismDirectory.ts`, `src/types/cityUpgrade.ts`, `src/utils/workerLocation.ts`
- **Tests** `tests/developer-access.test.ts`, `discover-cards.test.ts`, `firestore-notifications.test.ts`, `location-context.test.ts`, `location-selector.test.ts`, `native-bundle-browser.mjs`, `native-push.test.ts`, `packaged-backend.mjs`, `public-sandbox-browser.mjs`, `public-sandbox.test.ts`

## Tourism references

- [Jalpaiguri District tourist directory](https://jalpaiguri.gov.in/tourist-places/)
- [Jalpaiguri District proposed heritage circuit](https://jalpaiguri.gov.in/nptcujt-bn/)
- [West Bengal Tourism North Bengal booklet](https://www.wbtourism.gov.in/assets/pdf/brochure/PackageTourBooklet.pdf#page=16)
- [Kalimpong District Forest Division](https://kalimpong.gov.in/forest/)
- [Botanical Survey of India Chapramari report](https://bsi.gov.in/uploads/documents/publications/e-publications/english/Flora_of_Chapramari_WLS.pdf)
- [West Bengal Tourism Murti guide](https://www.wbtourism.gov.in/topDestination/details1?id=63f727b026aa768e5903e7e8&template_id=1)
- [Cooch Behar District visitor directory](https://coochbeharpolice.wb.gov.in/PlacesofInterest)
