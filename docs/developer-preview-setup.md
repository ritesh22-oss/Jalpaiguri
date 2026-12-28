# Private Developer Preview setup

## Current failure

The onboarding action used to render a disabled “Preview setup pending” control when
`VITE_MYJPG_PREVIEW_URL` was empty or invalid. The repository has no configured staging
origin or separate staging Firebase/Admin credentials, so there is currently no safe
destination for developer sign-in. The production app must not be used as that destination.

The onboarding control now gives an actionable setup message when the staging origin is
missing. With a valid HTTPS staging origin, it opens that site, where the staging app runs
the Firebase Google sign-in and server-side developer authorization flow.

## Provision isolated services first

Create a separate Firebase project and a separate Vercel project for staging. Do not reuse
the production Firebase project, production service account, or production Vercel project.
Enable Google Authentication and create the default Firestore database in staging. Create
the matching Storage bucket. Deploy the repository's Firestore and Storage rules to staging.
Seed demo commerce only after the staging backend is using this project.

Add the staging HTTPS hostname to Firebase Authentication's authorized domains and to the
Google OAuth consent/client configuration. Create the authorized developer's Google user
in staging, then bind its Firebase UID and Google provider subject through the staging
backend environment. Do not derive authority from a profile document or email-only client
check.

## Staging Vercel environment

Set these **server-only** Production environment variables on the separate staging Vercel
project (Production here means that project's stable deployment environment):

| Variable | Value |
| --- | --- |
| `MYJPG_APP_ENV` | `staging` |
| `MYJPG_STAGING_ORIGIN` | Exact HTTPS origin of the staging deployment, without a path |
| `FIREBASE_PROJECT_ID` | Staging Firebase project ID |
| `MYJPG_COMMERCE_STAGING_PROJECT_ID` | Same staging Firebase project ID |
| `FIREBASE_DATABASE_ID` | `(default)` |
| `FIREBASE_STORAGE_BUCKET` | Staging project's bucket (`<project>.firebasestorage.app` or `<project>.appspot.com`) |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | Staging-only Admin service account email |
| `FIREBASE_ADMIN_PRIVATE_KEY` | Staging-only Admin private key stored as a Vercel secret |
| `MYJPG_DEVELOPER_UID` | UID of the authorized Google account in staging Firebase Auth |
| `MYJPG_DEVELOPER_GOOGLE_SUB` | `google.com` provider subject for that same staging account |
| `MYJPG_ENABLE_COMMERCE_DEMO` | `true` |
| `COMMERCE_PIN_SECRET` | New random staging-only secret, at least 32 characters |

The Vercel project must also receive the public Firebase web settings as `VITE_FIREBASE_API_KEY`,
`VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`,
`VITE_FIREBASE_STORAGE_BUCKET`, and `VITE_FIREBASE_DATABASE_ID=(default)`. Every value must
belong to the same staging Firebase project. Leave `VITE_API_BASE_URL` and `VITE_API_URL`
unset on staging; the staging frontend uses its own same-origin backend.

Do not set production promotion variables or live payment credentials on staging. Razorpay
and RazorpayX keys, if supplied, must be test-mode keys. Keep identity-provider integration
disabled until its authorized sandbox credentials and callback domains are provisioned.

## Android onboarding link

For a local APK build, set the following in an untracked `.env.production.local` file or in
the build environment:

```dotenv
VITE_MYJPG_PREVIEW_URL=https://<staging-host>
```

This is only a public origin, not a credential. It must exactly match the deployed staging
site. The APK opens that origin in the system browser; Google tokens are not forwarded from
the production app origin. The staging web app performs sign-in against its own Firebase
project and creates the restricted server session there.

For the staging deployment workflow, configure the GitHub `staging` environment with:

| GitHub item | Required name |
| --- | --- |
| Variable | `STAGING_VERCEL_ORG_ID` |
| Variable | `STAGING_VERCEL_PROJECT_ID` |
| Variable | `PRODUCTION_VERCEL_PROJECT_ID` |
| Variable | `STAGING_ORIGIN` |
| Secret | `STAGING_VERCEL_TOKEN` |
| Secret | `RELEASE_CALLBACK_SECRET` |
| Secret (only when Vercel Deployment Protection is enabled) | `STAGING_PROTECTION_HEADER` |

The workflow verifies that staging and production Vercel project IDs differ. Configure the
matching `VITE_MYJPG_PREVIEW_URL` locally before rebuilding the Android APK:

```sh
cd MYJPG
ANDROID_HOME="$HOME/Library/Android/sdk" ./gradlew :androidApp:assembleDebug
```

## What can be verified before cloud provisioning

The backend authorization code verifies Firebase ID/session tokens, Google provider,
verified exact email, pinned UID and pinned Google subject. `npm run lint`, `npm run build`,
and the private-preview unit tests can validate source behavior. They cannot prove a cloud
login, staging isolation, demo records, or Android OAuth without the separate project,
deployment configuration, and a connected device.
