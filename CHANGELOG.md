# Changelog

All notable changes to **MYJPG — Jalpaiguri Connected** (`com.myjpg.app`).

## [1.1.4] — 2026-12-25

Release commit line: `2666723` → `74e373a` (plus `1.1.4` version bump and release reports).

### Homepage, Recommendations & Visual Illustrations
- Updated [HomeView.tsx](src/components/views/HomeView.tsx) layout and accessibility, with dedicated sections for **Explore Jalpaiguri**, **All Services Directory** ([AllServicesDirectoryModal.tsx](src/components/home/AllServicesDirectoryModal.tsx)), **Government Services** ([HomeGovernmentSection.tsx](src/components/home/HomeGovernmentSection.tsx)), and **Travel & Safety 2×2 grid** ([HomeTravelSafetySection.tsx](src/components/home/HomeTravelSafetySection.tsx)).
- Enhanced **Especially for You** / Smart Discover carousel ([SmartDiscoverCarousel.tsx](src/components/home/SmartDiscoverCarousel.tsx), [smartDiscoverEngine.ts](src/utils/smartDiscoverEngine.ts), [smartDiscoverCopy.ts](server/smartDiscoverCopy.ts), [smartDiscoverImages.ts](server/smartDiscoverImages.ts)) with Bengali-English recommendation copy and food-first ordering.
- Added Jalpaiguri-themed vector illustrations across [FoodIllustrations.tsx](src/components/home/illustrations/FoodIllustrations.tsx), [EducationIllustrations.tsx](src/components/home/illustrations/EducationIllustrations.tsx), [CategoryIllustrations.tsx](src/components/home/illustrations/CategoryIllustrations.tsx), [SmartDiscoverIllustrations.tsx](src/components/home/SmartDiscoverIllustrations.tsx), and [HealthHeroAnimatedIllustration.tsx](src/components/health/HealthHeroAnimatedIllustration.tsx).
- Updated [CityPulseCard.tsx](src/components/common/CityPulseCard.tsx) local news carousel and [sachetFeed.ts](server/services/sachetFeed.ts) handling.

### Emergency Services & Verified Directory
- Added verified emergency directory backend and frontend integrations: [emergencyDirectory.ts](server/emergencyDirectory.ts), [emergencyDirectoryData.ts](src/data/emergencyDirectoryData.ts), [emergencyDirectoryService.ts](src/services/emergencyDirectoryService.ts), [emergencyContactUtils.ts](src/utils/emergencyContactUtils.ts), and types in [emergencyDirectory.ts](src/types/emergencyDirectory.ts).
- Updated [EmergencyView.tsx](src/components/views/EmergencyView.tsx) with [EmergencyContactCard.tsx](src/components/emergency/EmergencyContactCard.tsx), [EmergencyIssueModal.tsx](src/components/emergency/EmergencyIssueModal.tsx), and admin management via [AdminEmergencyDirectoryPanel.tsx](src/components/admin/AdminEmergencyDirectoryPanel.tsx).
- Added corresponding Firestore security rules in [firestore.rules](firestore.rules) and test coverage in [emergency-directory.test.ts](tests/emergency-directory.test.ts).

### Government Services, Navigation & Language Switching
- Updated [SchemeDetailModal.tsx](src/components/government/SchemeDetailModal.tsx) and [HomeGovernmentSection.tsx](src/components/home/HomeGovernmentSection.tsx).
- Updated [Header.tsx](src/components/common/Header.tsx), [BottomNav.tsx](src/components/common/BottomNav.tsx), [NotificationBell.tsx](src/components/common/NotificationBell.tsx), [ProfileAvatarButton.tsx](src/components/common/ProfileAvatarButton.tsx), and [BrandLogo.tsx](src/components/common/BrandLogo.tsx).
- Added one-tap language switching via [LanguageToggleButton.tsx](src/components/common/LanguageToggleButton.tsx) and updates in [LanguageContext.tsx](src/context/LanguageContext.tsx).
- Updated [UniversalSearchOverlay.tsx](src/components/search/UniversalSearchOverlay.tsx) and added [voiceUtils.ts](src/utils/voiceUtils.ts).

### Onboarding Tour
- Rebuilt [AppTour.tsx](src/components/common/AppTour.tsx) with `createPortal(..., document.body)` at `z-[1000]`, dedicated opaque full-screen welcome phase with safe-area padding, icon-only logo container (`variant="icon-only"`), wordmark/subtitle cleanly beneath, reduced-motion support, and Bengali/English toggle.
- Updated [onboardingTour.ts](src/config/onboardingTour.ts) (`CURRENT_TOUR_VERSION = 2`) and [onboarding-tour.test.ts](tests/onboarding-tour.test.ts).

### JPG Connect (Community)
- Fixed fail-open bug in [server/connect.ts](server/connect.ts) and added structured error codes (`USERNAME_AVAILABLE`, `USERNAME_TAKEN`, `INVALID_USERNAME`, `FIREBASE_CONFIGURATION_ERROR`, `SERVICE_UNAVAILABLE`, `USERNAME_REGISTERED`).
- Fixed `POST /api/connect/posts` crash by omitting `undefined` optional fields and enabling `ignoreUndefinedProperties: true` in [server/firebaseAdmin.ts](server/firebaseAdmin.ts).
- Fixed `Publish to Jalpaiguri` button by lowering minimum title length from 5 to 3 characters with live counter and inline hint in [PostComposerModal.tsx](src/components/connect/PostComposerModal.tsx).
- Added owner-authorized post edit (`PATCH /api/connect/posts/:id`) and delete (`DELETE /api/connect/posts/:id`) endpoints, confirmation dialog, and 3-dot menu in [PostCard.tsx](src/components/connect/PostCard.tsx), [ThreadedCommentsView.tsx](src/components/connect/ThreadedCommentsView.tsx), [ConnectView.tsx](src/components/views/ConnectView.tsx), and [communityService.ts](src/services/communityService.ts).
- Updated [server/testSessionGuard.ts](server/testSessionGuard.ts) so verified Firebase ID token holders can register usernames and create/edit/delete their own community posts during developer location testing while keeping SOS, blood, civic, booking, and broadcast writes blocked (`HTTP 409`).
- Added automated test coverage in [community-username.test.ts](tests/community-username.test.ts) and [connect-post-deletion.test.ts](tests/connect-post-deletion.test.ts).

### Android Google Sign-In, Notifications & Maps Error Reporting
- Fixed Android `"No credentials available"` in [GoogleAuthManager.kt](MYJPG/androidApp/src/main/java/com/myjpg/app/auth/GoogleAuthManager.kt) and [MainActivity.kt](MYJPG/androidApp/src/main/java/com/myjpg/app/MainActivity.kt) by switching to `GetSignInWithGoogleOption` primary, `GetGoogleIdOption(filterByAuthorizedAccounts = false)` secondary, and Play Services `GoogleSignInClient` tertiary fallback with sanitized error mapping.
- Hardened private key normalization (`normalizePrivateKey`) in [server/firebaseAdmin.ts](server/firebaseAdmin.ts).
- Split Google Maps error banner reasons (`referer`, `key`, `auth`, `billing`, `quota`) in [src/main.tsx](src/main.tsx) and [src/App.tsx](src/App.tsx). **Existing Maps API key, billing, and quota configuration are intentionally preserved unchanged for this release.**

### Vercel Hobby Deployment Fix
- Updated [vercel.json](vercel.json) crons to Hobby-compatible daily UTC schedules (`0 1 * * *`, `0 3 * * *`, `0 5 * * *`).
- Added free-tier scheduled sync workflow [.github/workflows/myjpg-scheduled-sync.yml](.github/workflows/myjpg-scheduled-sync.yml) and preflight validator [verify-vercel-hobby-crons.mjs](scripts/verify-vercel-hobby-crons.mjs) wired into `npm run vercel-build`.
