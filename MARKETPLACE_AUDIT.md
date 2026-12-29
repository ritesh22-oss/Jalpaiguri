# MYJPG Marketplace Audit

Audit date: 2026-12-29
Scope: checked-in customer marketplace, demo store, cart, checkout, 3D renderer, update feed and backend paths. This is a source audit; it does not imply production deployment or physical-device validation.

## Customer path traced

1. `MarketplaceView` loads approved public listings through `services/marketplace.ts` and demo cards through `CommerceContext`.
2. Demo card navigation opens `StoreExperienceView` with a stable `storeId`.
3. `StoreExperienceView` passes the selected `CommerceProduct` to `CartContext.addToCart`. The 3D canvas raycasts product meshes and opens the same product sheet used by list mode.
4. `CartContext` updates an in-memory single-merchant `MerchantCart`, stores it in `localStorage`, and derives the item badge and estimate using integer-paise pricing.
5. A fixed `View Cart` bar is rendered only inside `StoreExperienceView` after the cart is nonempty. It routes directly to `commerce-checkout`; there is no dedicated cart route or app-wide basket control.
6. `CheckoutView` permits quantity edits/removals, requests `/api/commerce/pricing/quote`, and only submits `/api/commerce/orders` after a server quote. Demo checkout is blocked when config or backend access is unavailable. Razorpay order/signature handling is server-side plus a client checkout callback.
7. Existing delivery tracking reads authorized order state from commerce routes. The source does not establish production physical delivery or genuine merchant fulfilment for demo orders.

## Confirmed issues

### Basket access and state

- Add-to-cart state changes are wired, but the only basket entry point is the store-scoped fixed bar. It is absent from marketplace cards, other app sections, and the empty-cart state. This explains why a successful add can feel like it did nothing or leave the basket hard to find.
- The product detail dialog overlays the store bar while open; the bar appears after the dialog closes. There is no product-to-basket motion or explicit failure feedback for `addToCart === false`.
- Cart persistence uses one global `myjpg_commerce_cart_v1` local-storage key, without an authenticated UID namespace, schema version migration, cross-tab synchronization, or server synchronization. A different signed-in user on the same device can inherit the prior local cart.
- Multi-merchant checkout is intentionally unsupported. Adding another store prompts to replace the existing merchant cart; checkout currently has one merchant and one order.
- `CheckoutView` functions as both cart and checkout. There is no separate review/cart page or clear-cart confirmation.

### Marketplace and catalogue

- `MarketplaceView` uses public business cards that can be large and image-led; demo stores currently fall back to category illustration art when there is no approved photo. Cards do not include dynamic product previews or a compact store-specific Shop Now action.
- Existing demo catalogue contains 4 explicitly labelled stores and 105 products. Store records and product inventory are returned by the new commerce APIs; the demo catalogue is not genuine merchant inventory.
- There is no scalable taxonomy or product visual family resolver. The product type is mostly `packagingType`; unknown types use a generic box. Product visuals use procedurally generated labels rather than product-specific photos.
- 3D mode still renders a duplicate product card grid below the scene. Product name/price are baked into 256px canvas textures instead of being accessible, screen-space shelf labels.
- Shelves are seeded as a fixed store array. The renderer creates meshes for every supplied product and calculates placement by category level rather than dimensions or shelf bounds. Large catalogues are not paginated or virtualized.

### Rendering and accessibility

- The renderer creates a new WebGL renderer, scene, product geometries and materials for the mounted store. It disposes resources on unmount and falls back to List mode on WebGL creation failure or context loss.
- The render loop runs continuously with `requestAnimationFrame`; it does not pause on document visibility or when a covering overlay is open. Device pixel ratio is capped at 2 and shadow maps are enabled at 1024px.
- Store and checkout views use a dark navy visual surface; this conflicts with the requested neutral, warm retail interior direction and can reduce product separation.
- A product's mesh is selectable, but the visible shelf label is not an independently focusable control. List mode has accessible Add and quantity buttons.

### Backend, payment, and updates

- Commerce endpoints include session, quote, order, payment, order tracking, merchant/admin and earn paths. The current source adds public `/api/marketplace/config`, `/api/commerce/stores`, store detail and store product routes. These source changes are on the feature branch and are not yet confirmed deployed.
- Checkout is demo-only and the config response hard-disables real ordering. Razorpay is allowed only when test-mode server secrets are present. No live payment was initiated.
- The update client reads `/api/app/version`; it compares monotonic release sequence and native version code. A 1.1.15 APK with active web sequence 115 could not see a new web release while the backend still advertised sequence 115. Source metadata is now 1.1.17 / sequence 117; production deployment is still pending.
- Production API behavior and Android upgrade/install behavior have not been validated in this audit session. The emulator/browser suite is blocked by absent Firebase emulator environment variables and Playwright configuration; no physical Android device was available.

## Initial implementation order

1. Make basket access persistent and obvious, namespace stored carts by account, and provide visible add failure feedback.
2. Add a compact standalone cart/review route while keeping the backend's explicit single-merchant order boundary.
3. Replace duplicated 3D product cards with accessible compact product controls and add product-aware model-family selection / data-driven shelf placement.
4. Add taxonomy and asset provenance foundations without claiming unsupported research coverage or importing unverified assets.
5. Reduce renderer work on mobile and validate the API contract in emulator/browser tests when those dependencies are available.

## Work applied after the audit

- The basket now has a store bar that remains visible when empty, plus an app-wide launcher whenever it contains items.
- A dedicated cart review route was added with quantity/remove controls, clear confirmation, estimated bill and checkout continuation.
- Stored carts use UID-scoped v2 keys and a legacy global cart is migrated only to guest scope. Same-origin storage events are observed. There is still no server cart synchronization.
- Demo marketplace cards now show compact inventory-derived previews and use Shop Now / View menu actions. Registered business cards still depend on the business-listing schema and do not yet expose structured live product previews.
- A local 851-label taxonomy, 26 assigned model families, product asset fallback metadata, bounded catalogue API pagination and generated 10,000-record pagination fixture test were added.
- The 3D renderer now uses light neutral materials, bounded per-shelf meshes and demand-based rendering. It still uses procedural visuals and is not photorealistic. No Android performance measurement has been made.

## Boundaries

- No live deployment, production Firestore mutation, real payment, or production merchant publication is included.
- Demo fixtures remain clearly labelled and isolated from real merchant inventory and payout balances.
- This audit makes no claims of 500 researched product types, 10,000-SKU performance, asset licensing clearance, or physical Android acceptance.
