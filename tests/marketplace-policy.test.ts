import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eligibleBusiness, projectBusiness } from '../server/marketplacePolicy';
import { normalizeBusiness, type BusinessApplication } from '../src/types/marketplace';

const details = {
  type: 'shop', name: 'Fixture Shop', category: 'Grocery', representative: 'Fixture Owner', phone: '9876543210',
  address: 'Fixture address', locality: 'Kadamtala', pin: '735101', delivery: false,
};

test('normalization omits absent properties, preserves false and validates nested schedule/position', () => {
  assert.deepEqual(normalizeBusiness(details), {
    ...details, photos: [], publicEmail: false, publicPhone: false, publicWhatsapp: false,
  });
  const withName = normalizeBusiness({ ...details, nameBengali: 'পরীক্ষা', photos: [],
    hours: { days: ['Sat'], open: '22:00', close: '05:00' },
  });
  assert.equal(withName.nameBengali, 'পরীক্ষা');
  assert.equal(withName.hours?.close, '05:00');
  assert.throws(() => normalizeBusiness({ ...details, coordinates: { lat: 0, lng: 0 } }));
  assert.throws(() => normalizeBusiness({ ...details, hours: { days: ['wrong'], open: '10:00', close: '18:00' } }));
  assert.throws(() => normalizeBusiness({ ...details, photos: [undefined] }));
});

test('public eligibility requires source, approval, publication, verified payment or waiver, and validity', () => {
  const now = 1000;
  const active: BusinessApplication = {
    id: 'fixture-business-policy', ownerId: 'fixture-owner', source: 'owner_registration', details: normalizeBusiness(details),
    status: 'approved', publication: 'published', verified: true, termsVersion: 1,
    pricing: { mode: 'manual', amountPaise: 12500, validityDays: null, instructions: 'test' }, payment: { status: 'verified' },
    entitlement: { kind: 'paid', expiresAt: 2000 },
  };
  assert.ok(eligibleBusiness(active, now));
  assert.equal(projectBusiness(active, now)?.phone, undefined);
  assert.equal(projectBusiness(active, now)?.delivery, false);
  assert.equal(projectBusiness(active, now)?.name, details.name);
  assert.equal(eligibleBusiness(active, 2000), false);
  for (const patch of [
    { source: 'google_places' }, { status: 'submitted' }, { verified: false }, { publication: 'suspended' },
    { publication: 'unpublished' }, { payment: { status: 'reported' } }, { entitlement: null },
    { entitlement: { kind: 'complimentary', expiresAt: null }, payment: { status: 'waived' } },
    { entitlement: { kind: 'free', expiresAt: null } },
  ]) {
    assert.equal(projectBusiness({ ...active, ...patch } as BusinessApplication, now), null);
  }
  assert.ok(projectBusiness({ ...active, entitlement: { kind: 'complimentary', reason: 'Verified waiver', expiresAt: null }, payment: { status: 'waived' } }, now));
});
