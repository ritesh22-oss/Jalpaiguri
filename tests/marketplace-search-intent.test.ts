import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchUniversalIndex } from '../src/utils/universalSearchEngine';
import type { UniversalSearchItem } from '../src/types/universalSearch';

const items: UniversalSearchItem[] = [
  { id: 'farm', title: 'Rice farming advice', subtitle: '', entityType: 'krishi', group: 'government', icon: 'sprout', route: { view: 'krishi-connect' }, keywords: ['rice'], source: 'registry' },
  { id: 'shop', title: 'Rice shop', subtitle: '', entityType: 'shop', group: 'businesses', icon: 'store', route: { view: 'shop-marketplace' }, keywords: [], source: 'registry' },
  { id: 'doctor', title: 'Doctor', subtitle: '', entityType: 'doctor', group: 'healthcare', icon: 'stethoscope', route: { view: 'medical' }, keywords: [], source: 'registry' },
];

test('shopping intent provides a truthful marketplace shortcut and suppresses unrelated civic results', () => {
  for (const query of ['rice', 'chal', 'চাল', 'গোবিন্দভোগ', 'সরিষার তেল', 'khata']) {
    const result = searchUniversalIndex(items, query);
    assert.equal(result.flat[0]?.item.id, 'marketplace-query');
    assert.equal(result.flat[0]?.item.route.params?.query, query);
    assert.ok(!result.flat.some(entry => entry.item.id === 'farm'));
  }
});

test('non-shopping queries continue to find relevant services', () => {
  assert.equal(searchUniversalIndex(items, 'doctor').flat[0]?.item.id, 'doctor');
});
