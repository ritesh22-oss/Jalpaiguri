# Marketplace 2.0 implementation report

## Status: incomplete

This is a partial implementation, not the requested Marketplace 2.0 implementation. The product-first catalogue and ordering architecture still need substantial work. No production deployment or new Android build was made for the latest changes.

## Findings

- The active marketplace uses a published-business directory alongside a separate demo commerce catalogue. Published business records have free-text product descriptions, not canonical products, variants, inventory or merchant offers.
- Demo records could be included in the public business API when enabled in Firestore, and the customer view separately rendered demo commerce stores. This made demo data capable of activating the public marketplace.
- The view decided whether the marketplace was active from the currently visible results, so a search with no matches could hide the search interface.
- Saved business IDs are stored locally, not synchronized with authenticated accounts. Real ordering is explicitly disabled in the existing server configuration. These are not a production trusted-shop or checkout implementation.

## Changes

- `server/marketplace.ts`: restricts directory demo projections to development and test environments.
- `src/components/marketplace/MarketplaceView.tsx`: excludes demo commerce stores from production builds, restores the existing Coming Soon screen for a successfully confirmed empty market, keeps an active marketplace visible when filtering yields no matches, and removes internal demo/registration counts from the header. Shop and food counts are queried independently. Backend errors continue to show an error rather than Coming Soon.
- The marketplace now has a compact locality/header, category navigation and tiles populated from business categories, a local-discovery banner, and compact saved-business rows. The food view uses separate discovery copy. Category pictures are existing illustrations, not the requested realistic photography.
- `src/components/commerce/MarketplaceBottomNav.tsx`: adds My Shops/Favourites and routes search to the marketplace. `StoreExperienceView.tsx` opens the existing catalogue list before the optional 3D view.
- `src/utils/universalSearchEngine.ts`: selected English, Bengali and romanized shopping queries receive a marketplace search shortcut and exclude unrelated civic results. This is a limited intent rule, not a product index or complete multilingual search.
- `tests/marketplace-search-intent.test.ts` covers the shortcut and a non-shopping query. The preview fixture now supplies the cart context.

## Verification

- PASS: `npm run test:commerce` (26 tests). These are existing tests and do not establish end-to-end coverage of the activation changes.
- PASS: `npm run lint` (TypeScript check).
- PASS: `git diff --check`.
- PASS: local browser fixture at 390 × 844 renders shop and food views and keeps search visible after a no-result query. Listings were intercepted test data; Firestore and sandbox connections were unavailable, so this does not verify live data or real-time updates. Screenshots: `docs/marketplace-v2/shop-fixture-mobile.png` and `docs/marketplace-v2/food-fixture-mobile.png`.
- NOT TESTED: live backend activation, Android emulator, updated APK, AAB, physical device, slow/offline behavior, and live checkout.
- NOT TESTED: performance before and after; no performance claims are made.

## Outstanding work

The requested product taxonomy and catalogue-source/licensing research, image pipeline and licensing review, merchant portal integration contract, indexed multilingual search, universal search repair, account-synchronized preferences, transparent offer ranking, genuine product and menu browsing, product imagery and virtual environments, checkout integration, security review, scalability tests and visual acceptance are not implemented or verified. The existing business directory and demo ordering model should not be represented as those capabilities. Production merchant activation depends on the existing published-business API and its eligibility policy; it does not establish a live product-ordering path.
