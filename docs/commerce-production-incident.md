# MYJPG production marketplace and Earn incident

## Root cause and release

The installed APK used `https://jalpaiguri-9xup.vercel.app`. That domain was serving commit `9f6c428` from GitHub `main`. That commit predates the Marketplace, Earn and Commerce routers. Vercel forwarded the requests to Express, where its final unknown-route handler returned `{"error":"Unknown MYJPG API route. Verify the deployed backend version."}`. The Marketplace client rendered its 404 state. The source of the separate “Connection interrupted” message was the location verification panel.

The failing responses were received before any Firestore listing lookup. The local Vercel link pointed at a different project named `jalpaiguri`. The production alias is owned by `jalpaiguri-9xup`. Vercel's Git integration blocked the initial release because it could not associate the commit author's local email with a Git account. The exact GitHub source was deployed through the authenticated CLI to the correct project, verified while staged, then promoted. The five temporary automation entries created by the preview checks were revoked.

- GitHub `main` and deployed source commit `4f68690f3612919a6b17b480a8320380bb951804`
- Production deployment `dpl_5nnmGxWajDP4Yz4tx59smqwPpoRF`
- Backend and frontend version `1.1.11`, commerce API version `1`
- Android debug APK version `1.1.11`, version code `121`

## Observed production responses

All paths below use `https://jalpaiguri-9xup.vercel.app`.

| Method and path | Before | After | After response |
| --- | --- | --- | --- |
| `GET /api/health` | 200 | 200 | Health for the serving Express bundle, version `1.1.11`, commit `4f68690f3612`, Marketplace and Earn available |
| `GET /api/marketplace/listings?type=shop&facets=1` | 404 | 200 | `{"listings":[],"count":0,"launched":false,"next":null,"categories":[]}` |
| `GET /api/marketplace/listings?type=food&facets=1` | 404 | 200 | Same empty listing contract |
| `GET /api/earn/dashboard` | 404 | 401 | `{"error":"Valid Firebase authentication required."}` for an unauthenticated request |
| `GET /api/commerce/session` | 404 | 401 | Same Firebase authentication requirement |

A normal authenticated account with no partner profile returned a successful empty Earn dashboard in the isolated Firebase test. Production health checks read the existing `publicBusinessListings`, `marketplaceSignals`, `partner_profiles` and `earnings_ledger` collections using the configured Firebase Admin credentials and database. Both production marketplace queries confirmed zero eligible published listings. Search combined with a category returned JSON 200 for both modules. A missing listing and an unknown API path each returned a structured JSON 404. The Coming Soon signboards remain appropriate in this confirmed pre-launch state.

## Route and staging verification

- The registered marketplace uses `/api/marketplace/listings` and `/api/marketplace/listings/:id`. Catalog inventory uses authenticated Firestore reads in `commerceDemos/staging/products` and `commerceDemos/staging/stores`.
- Checkout uses `POST /api/commerce/pricing/quote` and `POST /api/commerce/orders`. Earn uses the established dashboard, application, delivery request, availability, and withdrawal routes under `/api/earn`. The staging seed runs through `POST /api/commerce/admin/seed`.
- The staged Firebase Auth and Firestore emulator test seeded `demo_grocery_kadamtala` and `demo_bakery_kadamtala` under `commerceDemos/staging/stores`. It verified all 35 product documents across repeat seeding and used separate customer, operator and rider accounts.
- The browser exercised the 3D store, cart, COD, bakery order, stock and price updates, publication signal, both delivery PINs, GPS tracking, rider earnings, and mode-off visibility. Online payment and withdrawal state used fixtures. The commerce tests made zero live provider payments or withdrawals.
- The Android APK was installed on a local Android emulator. Requests from inside the installed WebView returned health `200`, both Marketplace paths `200`, and Earn `401` with a deliberately invalid probe credential. The production emulator test used guest browsing. The two screens made their own listing requests, rendered the confirmed empty states, and were captured from the APK. Authenticated Earn and seeded storefront testing used the isolated Firebase environment.

## Remaining deployment requirements

Production listings reflect genuine approved businesses. An externally hosted demo requires an isolated cloud Firebase project, its authorized test accounts, and a staging backend URL. Production has no commerce staging configuration, and demo merchants were seeded only in the isolated Firebase emulator. A live authenticated production Earn account and physical-device testing remain unverified.

The production application and APK builds, TypeScript lint, packaged routing smoke, commerce browser integration, and nine commerce pricing and marketplace policy checks passed.
