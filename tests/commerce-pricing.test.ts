import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBill,
  formatPaise,
  isEarningEligibleForClearance,
  isEligiblePartnerAge,
  stripUndefinedDeep,
} from '../src/utils/commercePricing';

test('formatPaise renders Indian Rupees cleanly', () => {
  assert.equal(formatPaise(25000), '₹250');
  assert.equal(formatPaise(25000, true), '₹250.00');
  assert.equal(formatPaise(4950), '₹49.50');
  assert.equal(formatPaise(-5000), '-₹50');
});

test('calculateBill computes free-delivery threshold, GST-inclusive extraction, and preserves partner payout', () => {
  const below = calculateBill([
    { unitPricePaise: 25000, quantity: 1, gstRateBps: 500, taxInclusive: true },
  ]);
  assert.equal(below.subtotalPaise, 25000);
  assert.equal(below.deliveryChargePaise, 3000);
  assert.equal(below.platformFeePaise, 1000);
  assert.equal(below.deliveryWaived, false);
  assert.equal(below.amountToFreeDeliveryPaise, 4900);
  assert.equal(below.totalPayablePaise, 29000); // ₹250 + ₹30 + ₹10 (no double GST!)
  assert.equal(below.includedGstPaise, Math.round((25000 * 500) / 10500));
  assert.equal(below.additionalGstPaise, 0);
  assert.equal(below.partnerPayoutPaise, 5000);

  const above = calculateBill([
    { unitPricePaise: 30000, quantity: 1, gstRateBps: 500, taxInclusive: true },
  ]);
  assert.equal(above.deliveryWaived, true);
  assert.equal(above.deliveryChargePaise, 0);
  assert.equal(above.amountToFreeDeliveryPaise, 0);
  assert.equal(above.freeDeliveryProgressPct, 100);
  assert.equal(above.totalPayablePaise, 31000); // ₹300 + ₹0 + ₹10
  // Partner payout MUST NEVER be waived when customer delivery is free.
  assert.equal(above.partnerPayoutPaise, 5000);
});

test('calculateBill adds GST for tax-exclusive items only', () => {
  const bill = calculateBill([
    { unitPricePaise: 10000, quantity: 2, gstRateBps: 1800, taxInclusive: false },
  ]);
  assert.equal(bill.subtotalPaise, 20000);
  assert.equal(bill.additionalGstPaise, 3600);
  assert.equal(bill.includedGstPaise, 0);
  assert.equal(bill.totalPayablePaise, 20000 + 3000 + 1000 + 3600);
  assert.equal(bill.allTaxInclusive, false);
});

test('isEligiblePartnerAge enforces 18+ requirement accurately', () => {
  const ref = new Date('2026-12-28T00:00:00Z');
  assert.equal(isEligiblePartnerAge('2008-12-28', 18, ref), true);
  assert.equal(isEligiblePartnerAge('2008-12-29', 18, ref), false);
  assert.equal(isEligiblePartnerAge('2012-01-01', 18, ref), false);
  assert.equal(isEligiblePartnerAge('invalid', 18, ref), false);
});

test('isEarningEligibleForClearance respects 15-minute clearance window', () => {
  const now = Date.now();
  assert.equal(isEarningEligibleForClearance(new Date(now - 1000).toISOString(), now), true);
  assert.equal(isEarningEligibleForClearance(new Date(now + 10 * 60_000).toISOString(), now), false);
  assert.equal(isEarningEligibleForClearance(undefined, now), false);
});

test('stripUndefinedDeep omits absent optional fields such as nameBengali', () => {
  const input = {
    name: 'Demo Store',
    nameBengali: undefined,
    nested: { a: 1, b: undefined },
    list: [1, undefined, { x: undefined, y: 'ok' }],
  };
  const cleaned = stripUndefinedDeep(input) as Record<string, unknown>;
  assert.equal('nameBengali' in cleaned, false);
  assert.deepEqual(cleaned.nested, { a: 1 });
  assert.deepEqual(cleaned.list, [1, { y: 'ok' }]);
});

test('a coupon covering all merchandise preserves the fees and rider payout', () => {
  const bill = calculateBill([{ unitPricePaise: 2000, quantity: 1, gstRateBps: 500, taxInclusive: true }], { discountPaise: 2000 });
  assert.equal(bill.totalPayablePaise, 4000);
  assert.equal(bill.partnerPayoutPaise, 5000);
});
