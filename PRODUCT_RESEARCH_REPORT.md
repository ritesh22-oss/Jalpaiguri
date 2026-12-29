# Product Research Report

Status: **PARTIAL / NOT A 500-ITEM RESEARCH STUDY**

The implementation has an 851-label product taxonomy, but these labels were authored as product-coverage scaffolding. No claim is made that 500 product types, brands, package dimensions, Indian catalogue entries or product images were individually researched. No product photographs or meshes were downloaded from the suggested resources.

## Sources checked

- [Open Food Facts API documentation](https://openfoodfacts.github.io/openfoodfacts-server/api/): recommends its current v3 API and documents limits/retry behavior. Useful for future food metadata and category integration, subject to attribution and API rules.
- [Open Food Facts license guidance](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/): database is ODbL; product images are CC BY-SA and may have additional rights. Do not treat image assets as uniformly clear for redistribution.
- [Open Food Facts taxonomy editor](https://github.com/openfoodfacts/taxonomy-editor): describes taxonomies as a directed acyclic graph and a source for future normalized labels.
- [Poly Haven asset license](https://polyhaven.com/en/license): its asset library states CC0 for models, textures and HDRIs. Individual asset IDs and downloaded files still need to be recorded before use.
- [ambientCG license](https://docs.ambientcg.com/license/): downloadable assets are CC0. No ambientCG asset was used here.
- [Khronos glTF sample assets](https://github.khronos.org/glTF-Assets/): each model has its own license information. The repository must be reviewed per model; a repository-level assumption is insufficient.
- [Wikimedia Commons reuse guide](https://commons.wikimedia.org/wiki/Commons:How_to): each file page carries its own license and attribution requirements. No Wikimedia image was used.

Research coverage from those sources: licensing and API documentation reviewed; no 500-product structured sample was imported, and no 500-entry provenance audit was completed. The 851 taxonomy labels are coverage scaffolding only.

## Next data work

Before adding third-party product data, select a compatible source and export subset, retain its source IDs, license, attribution, retrieval timestamp and transformations, and avoid copying contributed images into the app until image terms are individually resolved. Merchant-provided photos and models need uploader rights confirmation and file validation.
