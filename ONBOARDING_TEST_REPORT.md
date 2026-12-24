# MYJPG Onboarding Test Report

Updated: 2026-12-24
Project: `MYJPG` (`/Users/ritesh/jpg/Jalpaiguri`, Android package `com.myjpg.app`)
Tour Version: `CURRENT_TOUR_VERSION = 2`

## 1. Root Cause of Broken First Welcome Phase

1. `AppTour.tsx` rendered inside the main React container (`#app-root-scroll`) instead of via `createPortal(..., document.body)`, exposing it to parent stacking contexts and `overflow` clipping.
2. Step 0 (`welcome`) rendered the semi-transparent SVG spotlight mask with a cutout over the underlying Home header/icons, allowing dashboard icons and chrome to leak around the welcome card.

## 2. Fixes Applied

- [AppTour.tsx](file:///Users/ritesh/jpg/Jalpaiguri/src/components/common/AppTour.tsx)
  - Portaled both the welcome phase and the spotlight walkthrough directly into `document.body` at `z-[1000]`.
  - Built a dedicated, opaque, full-screen (`h-[100dvh] w-screen`) dark-blue/cyan welcome screen for step 0 (`welcome`) with safe-area inset padding, `JPGLogo`, smooth entrance animation, `Welcome to MYJPG` heading, intro text, **Start Tour**, **Skip Tour**, and language toggle (`EN` / `বাংলা`).
  - Zero spotlight cutouts and zero background UI leakage during the welcome phase.
  - Clicking **Start Tour** transitions directly to the spotlight walkthrough (`locality`, `search`, `smart-discover`, `city-pulse`, `city-services`, `map`, `connect`, `blood`, `discover`, `notifications`, `profile`).
  - Preserved per-UID + versioned resume/completion state, bounded `requestAnimationFrame` target polling, centered-card fallback if a target is missing, reduced-motion support, and Replay Tour support.

## 3. Verification Matrix

| Check | Status | Notes |
|---|---|---|
| TypeScript lint (`npm run lint`) | PASS | `tsc --noEmit` exited with code 0 |
| Tour config & target IDs (`tests/onboarding-tour.test.ts`) | PASS | 2/2 passed (all target IDs exist in `HomeView.tsx` or `BottomNav.tsx`) |
| Production regression suite (`npm run test:production`) | PASS | 56/56 passed (prior run on same backend/config) |
| Portal & opaque welcome phase review | PASS | Code verified; `createPortal(..., document.body)` with `z-[1000]` and no spotlight on step 0 |
| Debug APK build (`:androidApp:assembleDebug`) | IN PROGRESS / VERIFYING | Rebuilding with synced web assets |
| Physical Android device testing (new Google account, small/large screen, rotation) | NOT TESTED | `adb devices` reported zero connected Android devices |
| Signed Release APK / AAB | BLOCKED | `MYJPG_RELEASE_*` signing variables are unset |
