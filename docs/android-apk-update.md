# Android 1.1.2 (112)

The Android build packages the current Vite frontend, keeps navigation under
`https://appassets.androidplatform.net/assets/www/index.html#/...`, resolves API
calls to the configured HTTPS backend, and serves public images from bundled assets.
Generated server code is excluded from the APK and public Vite output. Android
uses a native/public Maps key; the server-only Maps REST key is never selected.

The supplied `MYJPG/androidApp/google-services.json` matches the existing Firebase
project and `com.myjpg.app`. It is ignored by Git, along with environment files and
signing material. Its native API key was accepted by Firebase, and the configured
Google web client matches `GoogleAuthManager`. The existing debug signing SHA-1
is registered in the supplied Android OAuth configuration.

## Rebuild

```sh
cd MYJPG
ANDROID_HOME="$HOME/Library/Android/sdk" ./gradlew --no-daemon :androidApp:assembleDebug :androidApp:lintDebug
```

The installable debug APK uses the existing local Android debug certificate.
A Play Store/release update requires the original production signing key configured
through `MYJPG_RELEASE_STORE_FILE`, `MYJPG_RELEASE_STORE_PASSWORD`,
`MYJPG_RELEASE_KEY_ALIAS`, and `MYJPG_RELEASE_KEY_PASSWORD`. Do not generate a new
production certificate for an existing installed app.

Bundled Android builds inject `VITE_API_BASE_URL` from environment/root env or
`ROUTES_PROXY_BASE_URL` (default `https://jalpaiguri-zxml.vercel.app`). Hosted web
builds can leave this empty. `ANDROID_MAPS_API_KEY` is an optional native SDK key
restricted to the Android package and signing certificate. Existing `MAPS_API_KEY`
in `MYJPG/local.properties` is also supported.

## Backend packaging

The Vercel entry point now loads `build/server.cjs`, created by `npm run build`,
with explicit `includeFiles` configuration and Node 24 (Firebase Admin 14 requires
Node 22 or newer). The standalone health endpoint reports runtime/commit metadata. This avoids loading extensionless
TypeScript source imports at function startup. `npm start` uses the same artifact.
The compiled-backend check runs without a TypeScript loader and verifies rewritten
sandbox/realtime/geocoding routes and simulated emergency dispatch rejection.
The previous live deployment returned `FUNCTION_INVOCATION_FAILED`; the new
production deployment still needs an end-to-end live check.

## APK artifact

`MYJPG/FINAL_APK/MYJPG-1.1.2-debug.apk` (42.5 MB, version code 112).

SHA-256: `2bd9bd136be0a839bdd91a76ab49e4e7b325c30013b47745e65c27a7c7803355`.

Android `assembleDebug` and `lintDebug` passed. APK Signature Scheme v2 verification
passed. ZIP integrity and all HTML-referenced bundled assets passed. Five Android
lint errors were fixed with version-qualified theme resources, a notification
permission declaration, and remembered Compose marker state. Android lint retains
non-fatal warnings; web TypeScript status is recorded below.

## Verification

- `npm run test:production`: all 44 tests passed.
- `npm run test:packaged-backend`: passed after production build.
- `PLAYWRIGHT_CORE_PATH=/tmp/myjpg-browser-validation/node_modules/playwright-core/index.mjs npm run test:android-bundle`: passed against the production bundle under the Android asset origin. Tests use provider fixtures, load actual generated HTML/JS/CSS/images, enter sandbox, navigate home, reload, and assert no JavaScript page errors/missing assets and remote API URLs.
- Live Firebase native API-key acceptance: HTTP 200 for the existing project.
- Web `npm run lint` still reports five existing assistant-component type errors; this is separate from production bundling and Android lint.
- No physical Android device/emulator test has been performed. Actual Google login, phone OTP, GPS, Maps restrictions and resident-facing realtime delivery require device/live-backend verification. Sandbox mode intentionally prevents resident-facing dispatch.
