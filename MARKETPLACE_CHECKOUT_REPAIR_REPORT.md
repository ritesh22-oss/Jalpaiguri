# Marketplace Checkout Repair Report

Date: 2026-12-29. Branch: `myjpg-production-upgrade`. This repair is source-only and has not been deployed.

## Root causes found

- **Basket on civic screens — fixed (PASS).** `BasketLauncher` was rendered unconditionally beside the global navigation in `App.tsx`; its own exclusions only hid it on a few commerce routes. It is now rendered only for explicit marketplace list/detail routes. Store, cart, checkout and tracking screens have their own controls and do not mount this launcher.
- **Guest redirected during shopping — fixed in source (PASS, unit).** The route guard allowed guests to read merchant listings but did not allow `virtual-store`, `commerce-cart` or `commerce-checkout`. Commerce browsing and saved-cart routes are now public; tracking and order history still require authentication. Firebase initialization errors are represented as `isAuthUnavailable` and no longer get treated as confirmed sign-out by the route guard.
- **Guest sign-in lost checkout intent — fixed in source (PASS, unit for cart policy).** Checkout now stores an allowlisted return route before requesting sign-in. After Firebase restores a complete account, App returns to checkout. The guest basket is moved into an empty account basket only after this explicit checkout sign-in. If that account already has a basket, it remains active and the guest basket stays separately saved; neither is overwritten.
- **Payment callback could clear the cart too early — fixed in source (PASS, typecheck).** The prior frontend treated any successful signature-verification response as completed payment, including `{ pendingCapture: true }`. It now clears the cart and opens tracking only for a backend order whose payment state is `paid`. Pending/uncertain payment order IDs are saved per UID and the next action checks backend order status before offering another payment attempt.
- **No customer order-history surface — fixed in source (not integration-tested).** Added an authenticated, owner-scoped demo-order list endpoint and an Orders entry in Profile.

## Files changed

- Routing and auth: `src/App.tsx`, `src/context/AuthContext.tsx`, `src/utils/guestAccess.ts`.
- Basket and checkout: `src/context/cartStorage.ts`, `src/context/CartContext.tsx`, `src/components/commerce/BasketLauncher.tsx`, `src/components/commerce/MarketplaceBottomNav.tsx`, `src/components/commerce/CommerceCartView.tsx`, `src/components/commerce/CommerceOrdersView.tsx`, `src/components/commerce/CheckoutView.tsx`, `src/components/marketplace/MarketplaceView.tsx`, `src/components/views/ProfileView.tsx`.
- Order/backend model and API: `server/commerce.ts`, `src/types/commerce.ts`, `src/types/index.ts`.
- Tests: `tests/cart-storage.test.ts`, `tests/guest-access.test.ts`, `package.json`.

## Basket and navigation architecture

- Basket data remains UID-scoped and persists independently of whether a visible basket control is mounted.
- The floating basket exists only on the explicit shop/food list and merchant-detail routes. Home, profile, jobs, blood, services and other non-marketplace screens do not mount it.
- Shop and food listings have compact marketplace navigation with Shops/Food, Categories, Search and Basket. Categories scrolls to the actual category chips. The immersive store, basket, checkout and tracking hide the civic bottom navigation; the store retains its own basket control.
- Account and guest baskets never merge across an existing account cart. Both remain stored when a collision occurs.

## Checkout and authentication status

| Area | Status | Evidence / limitation |
|---|---|---|
| Guest browse and add-to-basket routing | PASS (unit/source) | `tests/guest-access.test.ts`; no browser/device navigation test. |
| Basket storage and account isolation | PASS (unit) | `tests/cart-storage.test.ts`; in-memory storage tests. |
| Checkout return after sign-in | PASS (source) | Internal checkout return marker and App restoration effect; Firebase sign-in end-to-end not run. |
| Address flow | BLOCKED / incomplete | Checkout still has one manual text field plus current location context. Saved address CRUD, map pin, reverse geocoding, recipient/contact fields and backend service-area verification are not implemented. Backend order input currently validates address text and coordinate ranges, not real delivery coverage. |
| Delivery options and authoritative fees | BLOCKED for genuine orders | Current quote/order path is for isolated demo commerce. There is no deployed, merchant-configured production delivery service. |
| COD | BLOCKED for real commerce | Source supports demo test orders with `cod_pending`; it does not fulfill a real merchant order. The current demo order path also needs `COMMERCE_PIN_SECRET`, which is absent from checked local env files. |
| Razorpay backend | BLOCKED for live/test execution | Source has test-key gated order creation, HMAC signature verification and amount/currency checks. `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are not configured in checked local env files, and no live request was made. |
| Razorpay webhook | BLOCKED / incomplete | Raw-body capture is wired before the commerce router and captured events are idempotently reconciled by payment/order state. Current handler processes `payment.captured` only; failed/refund events and a complete event ledger/reconciliation flow are absent. No webhook was exercised. |
| Android payment compatibility | NOT TESTED / blocked | Android uses the WebView with web Razorpay Checkout JS; there is no Razorpay native SDK bridge. Main-frame external web URLs launch an external activity. UPI return/deep-link and payment-state recovery were not tested on emulator or device. |
| Order history | PASS in source, integration NOT TESTED | `GET /api/commerce/orders` returns only the authenticated UID’s demo orders; Profile links to the Orders view. No deployed Firestore/API verification. |
| Order confirmation/tracking | BLOCKED for real orders | Existing tracking is backend-backed for demo orders; production merchant acceptance and delivery assignment are not connected. No simulated GPS or delivery claims were added. |
| Firebase rules | No rules changed | Client writes remain governed by existing Firestore rules; commerce routes use server Firebase Admin authorization. Rules emulator was unavailable, so this change’s rules behavior was not verified. |
| Vercel routing | PASS by source inspection only | `vercel.json` rewrites `/api/:path*` to `api/index`, which loads the Express bundle; `/api/commerce` mounts in `server.ts`. Deployed behavior could not be checked. |

## Environment requirements

Server-side demo/test order creation needs `COMMERCE_PIN_SECRET` (at least 32 characters). Razorpay test mode needs `RAZORPAY_KEY_ID` using an `rzp_test_` key, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`; configure the webhook URL at the provider only after deployment. Firebase Admin access and deployed marketplace settings/catalog are also required. No credential values are recorded here.

## Verification

| Check | Status | Result |
|---|---|---|
| `npm run lint` | PASS | `tsc --noEmit` completed. |
| `npm run test:commerce` | PASS | 26 passed, 0 failed, including guest access and safe basket adoption. |
| `node --import tsx --test tests/update-manager.test.ts` | PASS | 6 passed, 0 failed. |
| `npm run build` | PASS | Vite, release manifest and server bundle built. Large existing chunks remain (3D store ~576 kB, local map ~1.1 MB minified). |
| `git diff --check` | PASS | No whitespace errors at verification time. |
| `npm run test:commerce:e2e` | BLOCKED | `FIRESTORE_EMULATOR_HOST` was empty; test failed before making an API request at `tests/commerce-live.test.ts:18`. |
| Packaged backend local-server harness | BLOCKED | Sandbox previously denied bind to `127.0.0.1` with `EPERM`. |
| Public production HTTP checks | BLOCKED | `curl` failed DNS resolution (`curl: (6) Could not resolve host: jalpaiguri.vercel.app`); no HTTP status was observed. Browser web access also reported the API URLs inaccessible. |
| Razorpay test checkout/webhook | NOT TESTED | Test credentials and deployed webhook configuration are unavailable. |
| Android emulator/physical device | NOT TESTED | No Android device/emulator test was run for this repair. |

## Delivery

An APK was generated after the user explicitly requested it: `MYJPG-updated-debug-1.1.18.apk` (versionCode 128, 64 MB). `aapt` confirmed the package/version and `apksigner verify` passed. SHA-256: `4efb1174925d47035ff46d236e1492db6dbb31d81a1f7b175b2367297db399d9`. The required Firebase emulator, reachable production backend and Razorpay test credentials remain unavailable, and Android payment return behavior has not been validated. This APK packages the current client source but does not make the production order-history endpoint or real/test payment system available until backend configuration and deployment are completed. Production deploy, live payments and signing configuration were not changed.
