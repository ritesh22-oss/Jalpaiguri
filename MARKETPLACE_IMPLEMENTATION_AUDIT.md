# Marketplace implementation audit

Audit date: 2027-01-02. Statuses apply to the local workspace unless stated otherwise. Existing UI fixture screenshots are not proof of a live merchant or a device installation.

| Requirement | Status | Evidence / limitation |
| --- | --- | --- |
| Active route | IMPLEMENTED BUT NOT VERIFIED | `App.tsx` routes shop and food marketplaces to `MarketplaceView`; current UI changes are uncommitted. Fixture tested previously, not installed APK. |
| Product-first landing and product grids | NOT IMPLEMENTED | Active directory uses business listings; it has no genuine canonical product/offer feed. |
| Category imagery | PARTIALLY IMPLEMENTED | Dynamic business category tiles use existing illustrative storefront artwork, not requested photographic artwork. |
| Merchant product photos | PARTIALLY IMPLEMENTED | Demo commerce product types contain photo fields; no real merchant publishing/upload pipeline was verified. |
| My Trusted Shops | PARTIALLY IMPLEMENTED | Account-scoped Firestore and local guest saved IDs are implemented; owner isolation was tested in the Firestore emulator. Rules are not deployed, UI synchronization not verified end-to-end, and preferred categories and selected-merchant search are absent. |
| Universal search relevance | PARTIALLY IMPLEMENTED | Limited shopping-intent rules and a marketplace shortcut have unit coverage; genuine indexed product results are absent. |
| Multilingual product search / autocomplete | NOT IMPLEMENTED | Business directory indexes tokens from free-text listing fields; this is not a product search engine. |
| Merchant offers and ranking | NOT IMPLEMENTED | Published business records do not model comparable product variants and offers. |
| Food discovery and menus | PARTIALLY IMPLEMENTED | Food-specific banner and business categories exist; real dish catalogue and photography are not implemented. |
| Virtual cabin | PARTIALLY IMPLEMENTED | Lazy-loaded 3D and list view exist for demo commerce; genuine merchant photo rendering not verified. |
| Basket scope and persistence | PARTIALLY IMPLEMENTED | Existing basket is marketplace-scoped, UID-scoped locally and has explicit guest merge logic; installed-device checks remain outstanding. |
| Checkout and payments | PARTIALLY IMPLEMENTED | Existing test checkout and backend payment verification routes exist; registered-merchant live ordering is explicitly disabled. Real payment and end-to-end flows unverified. |
| Coming Soon activation | PARTIALLY IMPLEMENTED | Local UI uses per-type directory counts and error state; deployed backend is older, production behavior not verified end-to-end. |
| Production API | BROKEN | On 2027-01-02, `GET https://jalpaiguri.vercel.app/api/marketplace/config` returned 404 with `Unknown MYJPG API route. Verify the deployed backend version.` Local source has this route. Deployment requires separate approval. |
| Software update | PARTIALLY IMPLEMENTED | Live `/api/app/version` returned HTTP 200 and advertised 1.1.15/sequence 115; deployed asset manifest returned HTTP 200. Local project is 1.1.18/sequence 118. Full native update flow not verified. |
| Release identity | PARTIALLY IMPLEMENTED | Local build now derives Git commit and dirty status for web build ID and asset manifest; no verified installed native build, timestamp display, channel or API compatibility display. |
| Scalability / security / cross-platform regression | NOT IMPLEMENTED | Previous synthetic pagination test is not an end-to-end 10,000-product search test; required device, payment and rules verification remains. |

## Why the previous APK did not show the later changes

The previous APK was built before the subsequent `MarketplaceView` changes and those changes remain uncommitted. The directory is still merchant-oriented, and production intentionally shows Coming Soon when there are no published merchants. Android's `WebUpdateManager.serveAsset` also gives an activated OTA bundle precedence over packaged assets, so the installed device's active release must be inspected before deciding which bundle actually ran. No connected device was found, so OTA state and installed APK identity were not verified. The live server reports commit `e2922bed5435`, while local HEAD and the remotely queried branch are `3320270d47c3`.

The seven existing `MYJPG-updated-debug*.apk` files total approximately 450 MiB. They were left untouched.
