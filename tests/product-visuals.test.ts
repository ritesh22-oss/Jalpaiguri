import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRODUCT_TAXONOMY, PRODUCT_TAXONOMY_TYPE_COUNT } from '../src/data/productTaxonomy';
import { resolveProductVisualFamily, normalizedProductDimensions, resolveProductAsset } from '../src/services/productVisuals';
import { DEMO_PRODUCTS } from '../server/commerceDemoData';
import { pageOrderedRecords } from '../src/services/catalogPagination';

test('product taxonomy uses stable unique ids and covers retail and food groups', () => {
  assert.equal(new Set(PRODUCT_TAXONOMY.map(item => item.id)).size, PRODUCT_TAXONOMY_TYPE_COUNT);
  for (const category of ['grocery', 'stationery', 'personal-care', 'household', 'electronics', 'food']) {
    assert.ok(PRODUCT_TAXONOMY.some(item => item.categoryId === category), `missing ${category}`);
  }
  assert.ok(PRODUCT_TAXONOMY_TYPE_COUNT >= 500);
});

test('product visual resolution separates stationery, produce, packaged items and prepared food', () => {
  const familyFor = (name: string, category: string) => resolveProductVisualFamily({
    ...DEMO_PRODUCTS[0], id: name.toLowerCase().replaceAll(' ', '-'), name, category,
  });
  assert.equal(familyFor('Gel Pen', 'Writing'), 'pen');
  assert.equal(familyFor('Spiral Notebook', 'Books'), 'notebook');
  assert.equal(familyFor('Apple', 'Fresh produce'), 'fruit');
  assert.equal(familyFor('Masoor Dal', 'Pulses'), 'transparent_pulse_bag');
  assert.equal(familyFor('Cappuccino', 'Hot drinks'), 'coffee_cup');
});

test('normalized family dimensions remain bounded for mobile shelf layout', () => {
  for (const product of DEMO_PRODUCTS) {
    const dimensions = normalizedProductDimensions(product);
    assert.ok(dimensions.width >= 0.08 && dimensions.width <= 0.7);
    assert.ok(dimensions.height >= 0.18 && dimensions.height <= 0.9);
    assert.ok(dimensions.depth >= 0.08 && dimensions.depth <= 0.46);
  }
});

test('product asset resolution prefers licensed models and never calls procedural art an exact product photo', () => {
  const product = { ...DEMO_PRODUCTS[0], modelUrl: 'https://assets.example.test/item.glb', assetSource: 'approved_catalogue' as const, assetLicense: 'CC0-1.0' };
  assert.equal(resolveProductAsset(product).kind, 'model');
  const representative = resolveProductAsset({ ...product, modelUrl: undefined, photoUrl: 'https://assets.example.test/representative.jpg', isRepresentativeImage: true });
  assert.equal(representative.kind, 'photo');
  assert.equal(representative.representative, true);
  const generated = resolveProductAsset({ ...product, modelUrl: undefined, photoUrl: undefined });
  assert.equal(generated.kind, 'procedural');
  assert.equal(generated.representative, true);
});

test('catalog pagination bounds generated 100, 500, 1,000 and 10,000 product fixtures', () => {
  for (const total of [100, 500, 1_000, 10_000]) {
    const records = Array.from({ length: total }, (_, index) => ({ id: `product-${String(index).padStart(5, '0')}` }));
    let cursor: string | null = null;
    const seen = new Set<string>();
    do {
      const start = cursor ? records.findIndex(record => record.id === cursor) + 1 : 0;
      const page = pageOrderedRecords(records.slice(start, start + 101), 100);
      for (const record of page.items) {
        assert.equal(seen.has(record.id), false);
        seen.add(record.id);
      }
      cursor = page.nextCursor;
    } while (cursor);
    assert.equal(seen.size, total);
  }
});
