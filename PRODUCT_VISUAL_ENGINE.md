# Product Visual Engine

Status: reusable product-family mapping and procedural fallback implemented; exact branded visual ingestion and remote GLB rendering remain incomplete.

## Resolution path

`resolveProductAsset()` prefers a model URL only when product metadata includes an asset source and license, then a product image URL, then the current `photoUrl`, then procedural family geometry. The returned `representative` flag distinguishes generic procedural/category imagery from an exact product image. The current demo records use procedural packaging and do not have verified third-party assets.

`resolveProductVisualFamily()` checks explicit `modelFamily`, taxonomy type and conservative name/category hints, then the legacy packaging type, then `generic_pack`. `normalizedProductDimensions()` provides bounded fallback dimensions. The Three.js renderer uses separate geometry cues for pens, pencils, books, produce, bottles, cans, cups, mealware, cakes, bread, snacks and packaging families.

## Placement and mobile bounds

- The 3D renderer displays up to 12 products per shelf at once; accessible HTML labels paginate at 12 and the API returns at most 100 records per request.
- Product mesh placement remains based on shelf-level and slot metadata. Product physical dimensions are not yet fed into a collision-aware shelf packing solver.
- Renderer DPR is capped at 1.5; the requestAnimationFrame loop is demand-based and pauses while the document is hidden.
- Asset loading, KTX2, Draco, texture atlases, model validation and bounded remote cache are not implemented.

## Supported visual families

There are 40 family identifiers in the product type and 26 families currently assigned by taxonomy. Geometry is procedural and deliberately not described as photorealistic. No verified external model family assets are present.
