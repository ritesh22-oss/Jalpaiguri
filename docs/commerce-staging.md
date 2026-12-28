# MYJPG commerce staging

Nearby Shops and Food & Cafés read the existing publication API and its Firestore signal. The screens show Coming Soon only after a successful response confirms that no listings are eligible. In Commerce Test Mode, the storefronts also subscribe to the isolated demo catalog. A listing outage gets an error and retry control.

## Configure staging

1. Use an isolated Firebase project with the existing MYJPG Auth and Firestore setup. Deploy `firestore.rules` and the existing `firestore.indexes.json` to that project's database. Set both `FIREBASE_PROJECT_ID` and `MYJPG_COMMERCE_STAGING_PROJECT_ID` to the staging project. Match the Android/web Firebase client settings and API origin to that same project and its HTTPS backend.
2. Set `MYJPG_ENABLE_COMMERCE_DEMO=true` on the staging backend. Supply Firebase Admin credentials and a unique `COMMERCE_PIN_SECRET` of at least 32 characters.
3. Create separate Firebase Auth accounts for merchant administration, shopping, and delivery. Set the Firebase custom claim `commerceRole` to `admin`, `customer`, or `partner` using trusted Firebase Admin tooling. An existing Firebase platform administrator can also administer the demo on staging. Set `MYJPG_COMMERCE_TEST_PARTNER_UID` to the rider's Auth UID.
4. In **Profile → Developer testing tools → Developer Test Mode → Commerce Testing**, enable Commerce Test Mode and select **Seed demo businesses**. Accounts with a commerce-only role can open **Commerce Testing** directly from Profile.
5. For online payment, configure Razorpay Test Mode keys and a webhook for `payment.captured` at `/api/commerce/payments/razorpay/webhook`. For bank withdrawals, configure separate RazorpayX Test Mode credentials, a test account number and an existing test fund account ID, and the payout webhook at `/api/earn/webhooks/razorpayx`. The required variable names are in [.env.example](../.env.example). Check the provider's payout account and test environment setup before using the endpoint. [RazorpayX Test Mode](https://razorpay.com/docs/x/dashboard/test-mode)

## Data and workflow

- Both demo merchants and their 35 products live under `commerceDemos/staging`. Seeding adds missing records. Reset restores seeded prices, stock and availability in that catalog. Orders, earnings and withdrawals remain available for inspection after a reset.
- Firestore listeners update the catalog and inventory directly. Private order, job and wallet updates use lightweight Firestore signals and authenticated API reads. Every registration and notification created for the demo belongs to the separate staging project.
- Checkout uses the recorded product price and options and reserves stock in the same transaction that creates the order. COD is available with the staging Firebase and PIN setup. The coupon `MYJPG20` applies a fictional ₹20 discount. The fee is ₹10 and delivery costs ₹30 until eligible merchandise after discounts reaches ₹299.
- The test merchant accepts the order and assigns a rider who requested the job. The rider verifies the merchant PIN at pickup and the shopper PIN at delivery. The rider can turn live GPS sharing on and off from Earn during delivery. Delivery creates one ledger entry, eligible to clear after 15 minutes.
- The wallet uses provider-confirmed test payout states. Test fund accounts incur no real transfer. An online checkout awaiting Razorpay confirmation keeps its reserved stock. Complete the existing payment attempt when retrying. The demo currently has no automated cleanup for abandoned payment holds.
- Available riders receive staging in-app delivery notifications. Physical-device background push delivery requires separate verification. The 3D scenes use original procedural packaging and food models. Prices and appearance are for demonstration.

## Source files changed for this task

- Backend and configuration — `.env.example`, `firestore.rules`, `server.ts`, `server/testSessionGuard.ts`, `server/commerceAccess.ts`, `server/commerce.ts`, `server/commerceDemoData.ts`, `server/earn.ts`.
- Navigation, state and listings — `src/App.tsx`, `src/context/NavigationContext.tsx`, `src/context/CommerceContext.tsx`, `src/context/CartContext.tsx`, `src/types/commerce.ts`, `src/utils/commercePricing.ts`, `src/components/marketplace/MarketplaceView.tsx`.
- Screens — `src/components/common/DeveloperAccess.tsx`, `src/components/views/ProfileView.tsx`, `src/components/commerce/CommerceTestingPanel.tsx`, `src/components/commerce/StoreExperienceView.tsx`, `src/components/commerce/VirtualStore3D.tsx`, `src/components/commerce/CheckoutView.tsx`, `src/components/commerce/LiveDeliveryTrackingView.tsx`, `src/components/earn/EarnDashboardView.tsx`.
- Verification and Android — `tests/commerce-live.test.ts`, `tests/commerce-pricing.test.ts`, `tests/commerce-preview.html`, `tests/commerce-preview.tsx`, `MYJPG/androidApp/build.gradle.kts`.

## Local verification

Run the Auth and Firestore emulators with `firebase.emulator.json` for project `demo-myjpg-commerce`. Set `FIREBASE_AUTH_EMULATOR_HOST` and `FIRESTORE_EMULATOR_HOST` to the local emulator addresses, and `PLAYWRIGHT_CORE_PATH` to the installed Playwright Core entry point, then run:

```sh
npm run lint
npm run build
npm run test:production
node --import tsx --test tests/commerce-pricing.test.ts tests/commerce-live.test.ts
```

The integration test uses real Firebase emulator accounts and Firestore rules. Razorpay and RazorpayX responses come from test fixtures. Screenshots default to `/tmp/myjpg-commerce-preview`.

## Verification results

- Android debug APK 1.1.10, version code 120. The APK signature and SHA-256 checksum passed verification.
- The production web and server build, TypeScript lint, 64 production regression tests, nine commerce pricing and marketplace policy tests, and the packaged server smoke test passed.
- The browser integration passed with separate merchant, customer, rider and ordinary Firebase emulator accounts. It exercised the demo session, store eligibility, touch selection in the grocery scene, COD checkout, stock changes, merchant acceptance, notification and rider assignment, incorrect and correct PIN handling, rider GPS updates, order completion and ledger idempotency. It also verified the bakery order, captured payment fixture, payout clearance and provider-confirmed payout fixture. A public listing appeared after its Firestore publication signal, and failed reads showed an error while the demo stores stayed hidden with Commerce Test Mode disabled.
- The cloud staging Firebase configuration, Razorpay and RazorpayX test credentials, and physical Android device verification remain outstanding. The Android build uses the project's existing backend configuration. All commerce test writes used the local emulators, and the payment and withdrawal fixtures did not transfer funds.
