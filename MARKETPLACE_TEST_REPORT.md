# Marketplace Test Report

Date: 2026-12-29. Source state: local feature branch after basket/auth/checkout repairs. **Not deployed.**

| Check | Result | Evidence / limit |
|---|---|---|
| TypeScript `npm run lint` | PASS | `tsc --noEmit` completed successfully for current marketplace, auth and checkout source. |
| `npm run test:commerce` | PASS | 26 tests passed, 0 failed on the current tree, including guest access and cart adoption. |
| Update manager `node --import tsx --test tests/update-manager.test.ts` | PASS | 6 tests passed, including 1.1.16 → 1.1.17 classification. |
| `npm run build` | PASS | Vite bundle, release manifest and packaged server bundle built. Existing large-chunk warnings remain; `VirtualStore3D` is about 575 kB minified before gzip. |
| Android `assembleDebug` | PREVIOUS REPAIR ONLY | Version 1.1.17 was built before the checkout/auth repair. No APK for the current source was generated. |
| `git diff --check` | PASS | No whitespace errors. |
| Cart account scoping and legacy migration | PASS (unit) | `tests/cart-storage.test.ts`; in-memory storage fixture, not a browser/account integration test. |
| Taxonomy uniqueness and family selection | PASS (unit) | `tests/product-visuals.test.ts`; currently 851 labels and 26 taxonomy-assigned visual families. |
| Catalogue fixture sizes 100/500/1,000/10,000 | PASS (unit) | Generated synthetic records exercise pagination helper; no claim these are real products or Firestore performance. |
| Packaged backend local-server harness | BLOCKED | The sandbox denied the harness bind to `127.0.0.1` with `EPERM`; no server contract assertion was completed. |
| Firestore/Auth/browser commerce E2E | BLOCKED | Required emulator hosts and `PLAYWRIGHT_CORE_PATH` are not configured in this environment. |
| Live API contract after new routes | BLOCKED | New source endpoints have not been deployed; no production publishing without approval. |
| Public production HTTP check | BLOCKED | Local DNS could not resolve `jalpaiguri.vercel.app`; no HTTP status was received. |
| Physical Android acceptance journey | NOT TESTED | No attached device/ADB integration. |
| 320–430px visual review | NOT TESTED | No current browser screenshot/device session. |
| Performance/FPS/GPU measurement | NOT TESTED | No device profiler or benchmark run. |
| Razorpay payment and order verification | NOT TESTED in this change | No payment run. Existing code supports test-mode-only server configuration; no live payment was initiated. |
| External asset license verification | NOT APPLICABLE / 0 ASSETS | No external product imagery or models were imported. |

Re-run `npm run lint`, `npm run test:commerce`, `npm run build`, and the emulator suite after code freeze. Then test on Android emulator and a physical device before describing mobile acceptance as passed.
