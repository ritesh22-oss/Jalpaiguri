# Cart and Checkout Architecture

## Current data and route flow

`CommerceProduct` and `CommerceStore` flow from `CommerceContext` into the 3D/List product controls. `CartContext` owns one in-memory `MerchantCart`; prices are integer paise. The cart persists under `myjpg_commerce_cart_v2:<uid>` (or `:guest`). A legacy global cart migrates only to guest scope and is not assigned to an authenticated user. Storage events synchronize same-origin tabs.

`BasketLauncher` is an app-wide basket route entry when a cart has items, and the store view retains a basket bar even while empty. `CommerceCartView` is the basket/review page with quantity changes, removal, clear confirmation, estimates and single-store continuation. Checkout remains a separate screen and requests an authoritative pricing quote before order creation. Server order checks and inventory transactions remain authoritative.

## Merchant boundary

The backend currently accepts one merchant per cart/order. Adding another merchant offers an explicit replace-or-keep decision; the app does not combine merchants in one payment or delivery. Multi-merchant settlement, tax allocation and fulfilment are not implemented.

## Persistence and account changes

Cart state is local-device scoped to Firebase UID but is not server-synchronized. It does not store payment credentials. Sign-in changes load that UID's own cart rather than carrying a guest cart into the account. The guest cart can be recovered after sign-out. Server synchronization, conflict resolution across devices and cart migration consent remain future work.

## Amounts

The cart page labels its total an estimate. Checkout blocks order placement until a backend quote succeeds; the backend recalculates product price, stock and pricing in integer paise. GST-inclusive product pricing is handled by the shared pricing function. The demo fee/threshold policy comes from marketplace settings with bounded defaults.
