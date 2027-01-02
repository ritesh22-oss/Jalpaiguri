# MYJPG marketplace verification

## Overall: incomplete

The requested full product-first marketplace and verified release have not been completed. See `MARKETPLACE_IMPLEMENTATION_AUDIT.md` for feature-by-feature status. No new APK was built during this work because the requested implementation and device verification are incomplete. No production deployment, payment activation, signing change or release-artifact deletion was performed.

## Findings

- The previous APK was created before the later uncommitted marketplace UI changes. The Android WebView also prefers an activated OTA bundle over packaged assets, so the actual installed bundle cannot be determined without a device.
- Local branch `myjpg-production-upgrade` and the remote branch point at `3320270d47c3c0eb7697bb09843d8ae6cb14f1a2`. Workspace changes are uncommitted.
- On 2027-01-02, production `GET /api/app/version` returned HTTP 200 JSON reporting web 1.1.15, sequence 115 and commit `e2922bed5435`; `/web-release-manifest.json` returned HTTP 200 and reports 1.1.15. `GET /api/marketplace/config` returned HTTP 404 JSON: `Unknown MYJPG API route. Verify the deployed backend version.` Production is behind the local implementation. Deploying the current backend and rules requires a separate approval.
- The published business directory has free-text products, not a production product/variant/offer catalogue. Real ordering is disabled; it would be misleading to claim live product search, comparison or checkout.
- `adb devices` showed no connected device. Android app identity from source is `com.myjpg.app`, version 1.1.18, versionCode 128; this is not a verified new release.

## Changes made in this work

- `src/hooks/useTrustedShops.ts`, `firestore.rules`, `MarketplaceView.tsx`: signed-in saved merchant IDs are separated by account and protected by owner rules; guests use local storage. Preferred merchants by category, full filtering and guest-to-account migration are not implemented. The rules must be deployed to work against production.
- `vite.config.ts`, `scripts/generate-web-manifest.mjs`: local web build ID and manifest now report the actual Git commit with a `-dirty` suffix/flag for a dirty working tree. This does not by itself verify what a device is running.
- `CommerceCartView.tsx`: names the checkout action explicitly and adds bottom safe-area spacing. Live checkout remains unavailable.
- `tests/trusted-shops-rules.test.ts` verifies basic owner isolation and input restrictions in the Firestore emulator.

## Verification

| Check | Status | Evidence |
| --- | --- | --- |
| TypeScript | PASS | `npm run lint` |
| Web build | PASS | `npm run build`; generated manifest reports commit `3320270d47c3`, dirty working tree |
| Preferences security rules | PASS | Firestore emulator: owner access, cross-user rejection and invalid-data rejection |
| Update, cart, search and business policy unit tests | PASS | 15 tests; these are not end-to-end payment or device tests |
| Prior isolated mobile fixture | PASS | `docs/marketplace-v2/` screenshots; test listings only, not the latest saved-shop integration |
| Live backend compatibility | FAIL | Production marketplace config endpoint returns 404 |
| Account preference integration in running app | NOT TESTED | Emulator rules tested independently; production rules not deployed |
| Product search, recommendations, merchant images and real checkout | NOT TESTED | Required production catalogue and merchant integration are not implemented |
| Razorpay payment and webhook | NOT TESTED | Test flow and credentials were not exercised |
| AI Studio, Vercel preview, Android emulator, device, APK and AAB | NOT TESTED | No authorized preview or connected device was available; no new build created |
| Full cross-app regressions and visual acceptance | NOT TESTED | Existing tests and isolated screenshots do not cover all requested flows |

Existing seven `MYJPG-updated-debug*.apk` files total approximately 450 MiB; none was deleted. There is no new APK path, size or checksum to report. Existing debug artifacts are not represented as the requested release.
