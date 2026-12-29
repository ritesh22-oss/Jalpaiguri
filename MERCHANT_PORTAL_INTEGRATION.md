# Merchant Portal Integration

The current commerce schema keeps products in `commerceDemos/catalog/products` for isolated demo data and has separate marketplace-approved public listing records for registered businesses. Demo product APIs remain demo-gated; the public listing cards and registered business detail path remain separate.

Optional product metadata fields were added to `CommerceProduct` for merchant SKU/barcode, category/subcategory/product type, primary and alternate image URLs, thumbnail, model family, asset source/license and representative-image status. Existing IDs, store IDs, stock, availability and price fields remain authoritative. A real merchant catalogue upload flow is not added by this change.

Future portal integration should write merchant products through authenticated server-side handlers into the existing merchant-owned catalogue, verify business approval and ownership, validate price/stock/image/model inputs, and project only approved public fields. Merchants must not set payment state, order state, public approval, payouts or another merchant's records. Public listing APIs should expose only availability and fields needed by customers. Product update synchronization should use a bounded store catalogue query/listener or cache invalidation, not one listener per SKU.

No production database schema migration or write is part of this local source change. Production deployment and data changes require explicit approval.
