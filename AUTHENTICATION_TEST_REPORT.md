# MYJPG Authentication Test Report

Generated: 2026-12-24
Project: `MYJPG` (`/Users/ritesh/jpg/Jalpaiguri`, Android package `com.myjpg.app`)
Firebase Project: `gen-lang-client-0813805041` (Project Number `705043772769`)

## 1. Root Cause of `"No credentials available"`

- **Native exception:** `androidx.credentials.exceptions.NoCredentialException` thrown by Android `CredentialManager.getCredential(...)`.
- **Why it happened:** `GoogleAuthManager.kt` previously used `GetGoogleIdOption.Builder().setFilterByAuthorizedAccounts(false)` directly without using `GetSignInWithGoogleOption` or falling back to Play Services `GoogleSignInClient`. On several Android devices / OEM builds / Play Services configurations, `GetGoogleIdOption` throws `NoCredentialException` even when Google accounts exist on the device (and `MainActivity.kt` forwarded `err.message` verbatim to the WebView UI, displaying `"No credentials available"`).
- **Web OAuth & SHA-1 check:** `google-services.json` already contains:
  - Package: `com.myjpg.app`
  - Android OAuth client (`client_type: 1`): `705043772769-7ancbigijmi271pntt2v0csrq88s7nd1.apps.googleusercontent.com`
  - Registered debug SHA-1 hash: `f04ac21cbb56d6f8c69571eb6b1051e786ba6ee4` (matches `./gradlew :androidApp:signingReport` exactly)
  - Web OAuth client (`client_type: 3`): `705043772769-j0dvjet1fffgmk55c7kv15deokh7ro03.apps.googleusercontent.com` (matches `GoogleAuthManager.WEB_CLIENT_ID` exactly)

## 2. Signing Report Fingerprints

| Variant | Store | SHA-1 | SHA-256 | In `google-services.json` |
|---|---|---|---|---|
| `debug` | `/Users/ritesh/.android/debug.keystore` (`AndroidDebugKey`) | `F0:4A:C2:1C:BB:56:D6:F8:C6:95:71:EB:6B:10:51:E7:86:BA:6E:E4` | `18:11:A8:A7:4C:0D:34:F8:DB:0A:B4:58:31:B9:4D:1D:85:CB:A2:E1:77:0A:DF:91:7B:A9:A1:7B:4F:A6:12:BB` | YES (SHA-1 matches) |
| `release` | Not configured (`MYJPG_RELEASE_*` unset) | N/A | N/A | BLOCKED |

## 3. Code Changes Applied

- [GoogleAuthManager.kt](file:///Users/ritesh/jpg/Jalpaiguri/MYJPG/androidApp/src/main/java/com/myjpg/app/auth/GoogleAuthManager.kt)
  - Primary interactive flow switched to `GetSignInWithGoogleOption.Builder(webClientId)` (recommended for explicit **Sign in with Google** buttons).
  - Secondary fallback on `NoCredentialException` retries `GetGoogleIdOption.Builder().setFilterByAuthorizedAccounts(false).setAutoSelectEnabled(false)`.
  - Tertiary fallback emits `LegacyFallbackRequiredException` on `NoCredentialException`, `GetCredentialUnsupportedException`, or `GetCredentialProviderConfigurationException`.
  - User cancellation returns a clean cancellation message; raw exception text is no longer exposed to users.
- [MainActivity.kt](file:///Users/ritesh/jpg/Jalpaiguri/MYJPG/androidApp/src/main/java/com/myjpg/app/MainActivity.kt)
  - Added `googleSignInInFlight` guard to prevent duplicate concurrent sign-in requests.
  - Added `legacyGoogleSignInLauncher` using `GoogleSignIn.getClient(...)` with `requestIdToken(WEB_CLIENT_ID)` and `signOut()` prior to launch so all device Google accounts appear in the picker.
  - Mapped Play Services `ApiException` codes (`12501` cancel, `10` developer config mismatch, `12500` no account/failed, `7` network error) to sanitized user messages.
- [AuthContext.tsx](file:///Users/ritesh/jpg/Jalpaiguri/src/context/AuthContext.tsx)
  - Cleans up `window.onAndroidGoogleSignInSuccess` / `onAndroidGoogleSignInError` callbacks after resolution or rejection.
  - Sanitizes any raw `"no credentials available"` message into a clear recovery message.
- [AuthView.tsx](file:///Users/ritesh/jpg/Jalpaiguri/src/components/views/AuthView.tsx)
  - Prevents duplicate clicks when `loading` is true.
  - Shows a functional **Retry** button on Google Sign-In failure.

## 4. Test Matrix

| Check | Status | Notes |
|---|---|---|
| TypeScript lint (`npm run lint`) | PASS | `tsc --noEmit` exited with code 0 |
| Production regression suite (`npm run test:production`) | PASS | 56/56 passed |
| Onboarding tour target test (`tests/onboarding-tour.test.ts`) | PASS | 2/2 passed |
| Debug SHA-1 vs `google-services.json` | PASS | Exact match (`f04ac21cbb56d6f8c69571eb6b1051e786ba6ee4`) |
| Web OAuth client ID match | PASS | `705043772769-j0dvjet1fffgmk55c7kv15deokh7ro03.apps.googleusercontent.com` |
| Debug APK build (`:androidApp:assembleDebug`) | IN PROGRESS / VERIFYING | Built via Gradle with synced web assets |
| Release signed APK / AAB | BLOCKED | `MYJPG_RELEASE_STORE_FILE`, `MYJPG_RELEASE_STORE_PASSWORD`, `MYJPG_RELEASE_KEY_ALIAS`, `MYJPG_RELEASE_KEY_PASSWORD` are not configured in `MYJPG/local.properties` or environment |
| Physical Android device testing (new/existing/admin/switch/cancel) | NOT TESTED | `adb devices` reported zero connected Android devices |
| Google Cloud OAuth consent screen & test users | NOT VERIFIED | Requires Google Cloud Console verification |
| Firebase Console Google Sign-In provider status | NOT VERIFIED | Firebase CLI is not installed in this environment |

## 5. Manual Steps Still Required

1. **Firebase Console → Project Settings → Your apps (`com.myjpg.app`):**
   - If you ship a signed release APK/AAB or Play Store build, add your **Release SHA-1/SHA-256** and **Google Play App Signing SHA-1/SHA-256**, then re-download `google-services.json` to `MYJPG/androidApp/google-services.json`.
   - Confirm **Authentication → Sign-in method → Google** is enabled and lists Web client ID `705043772769-j0dvjet1fffgmk55c7kv15deokh7ro03.apps.googleusercontent.com`.
2. **Release Signing:** Add `MYJPG_RELEASE_STORE_FILE`, `MYJPG_RELEASE_STORE_PASSWORD`, `MYJPG_RELEASE_KEY_ALIAS`, and `MYJPG_RELEASE_KEY_PASSWORD` to `MYJPG/local.properties` (never commit the keystore) to generate signed release APKs and AABs.
3. **Physical Device QA:** Install the updated debug APK on an Android phone with Google Play Services and test a brand-new Google account, existing account, admin account (`riteshganguly0911@gmail.com`), cancellation, switching, and app restart.

## 6. WhatsApp OTP (OpenWA) Update — 2026-12-27

| Check | Status | Notes |
|---|---|---|
| OpenWA backend endpoints (`/api/auth/whatsapp/status`, `/request-otp`, `/resend-otp`, `/verify-otp`) | PASS (Unit/Integration) | Implemented in `server/whatsappOtp.ts` with `WHATSAPP_OTP_ENABLED=false` safe default |
| Security suite (`tests/whatsapp-otp.test.ts`) | PASS | Verified HMAC binding, no plaintext/leak, single-use, concurrent verify `[200, 400]`, 5-min expiry, 5-attempt lockout, rate limit 429, circuit breaker, no admin claim |
| OpenWA Docker host & QR pairing | BLOCKED | Persistent host not yet provisioned (documented in `OPENWA_SETUP.md`) |
| Real WhatsApp OTP delivery on physical Android device | NOT TESTED | Requires deployed OpenWA gateway + connected device |
