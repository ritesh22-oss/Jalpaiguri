# Product Taxonomy

Status: implemented local taxonomy foundation. It is extensible and is not a claim that the named products were individually researched or validated against a commercial catalogue.

`src/data/productTaxonomy.ts` currently defines **851 named product types** across grocery (256), stationery (129), personal care (72), household (94), electronics (82), general merchandise (75), and food service (143). Entries have stable IDs, parent category and subcategory IDs, display labels and one of 26 reusable visual-family mappings. Future merchant-provided categories remain possible; these IDs are a local seed vocabulary, not a closed enum for merchant writes.

The taxonomy covers grains, pulses, oils, spices, snacks, dairy, beverages, fresh produce, stationery, personal care, cleaning, kitchen goods, electronics accessories, hardware, garden and pet supplies, café drinks, meals, desserts and bakery items. Some categories are intentionally broad. Regulated item constraints remain separate from taxonomy membership; catalogue support does not grant sales permission.

## Data and research boundaries

- The current 851 entries are authored local labels, not 851 sourced product records and not 851 verified research findings.
- No external product database was imported. SKU count and taxonomy type count are distinct.
- Open Food Facts offers a multilingual category taxonomy and API; its database is ODbL while contributed product images have separate CC BY-SA terms and can include third-party rights. See [API docs](https://openfoodfacts.github.io/openfoodfacts-server/api/) and [license guidance](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/).
- The taxonomy editor describes Open Food Facts taxonomies as a DAG and exposes taxonomy APIs: [Open Food Facts taxonomy editor](https://github.com/openfoodfacts/taxonomy-editor).
- No Open Products Facts data has been imported or individually licensed in this change.
- A 10,000-entry generated fixture is used only to validate pagination logic. It is synthetic test data, not a researched catalogue.

## Schema

`CommerceProduct` accepts optional `sku`, `barcode`, `categoryId`, `subcategoryId`, `productType`, `imageUrls`, `primaryImageUrl`, `thumbnailUrl`, `modelFamily`, `assetSource`, `assetLicense` and `isRepresentativeImage` fields. The existing `id`, `storeId`, `name`, price, stock, availability and `dimensions` remain the existing identifiers and commerce authority. No parallel product collection was introduced.
