import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveMarketplaceConfig } from '../server/marketplaceConfig';

test('marketplace defaults are safe and do not enable demo checkout', () => {
  const config = resolveMarketplaceConfig();
  assert.equal(config.source, 'defaults');
  assert.equal(config.shopsAvailable, true);
  assert.equal(config.foodCafesAvailable, true);
  assert.equal(config.demoBusinessesEnabled, false);
  assert.equal(config.demoOrderingAvailable, false);
  assert.equal(config.realOrderingAvailable, false);
  assert.deepEqual(config.supportedPaymentMethods, []);
});

test('demo ordering and test payments require explicit catalog and provider configuration', () => {
  const stored = {
    configVersion: 2,
    demoListingsEnabled: true,
    demoOrderingAvailable: true,
    cashOnDeliveryAvailable: true,
    razorpayTestPaymentsAvailable: true,
    platformFeePaise: 1_250,
  };
  const withoutProvider = resolveMarketplaceConfig(stored);
  assert.equal(withoutProvider.demoOrderingAvailable, true);
  assert.deepEqual(withoutProvider.supportedPaymentMethods, ['cod']);
  const withProvider = resolveMarketplaceConfig(stored, true);
  assert.deepEqual(withProvider.supportedPaymentMethods, ['cod', 'razorpay_test']);
  assert.equal(withProvider.pricing.platformFeePaise, 1_250);
  assert.equal(withProvider.realOrderingAvailable, false);
});

test('malformed values fall back to bounded pricing and disabled ordering', () => {
  const config = resolveMarketplaceConfig({
    demoListingsEnabled: 'yes',
    demoOrderingAvailable: true,
    platformFeePaise: -1,
    standardDeliveryPaise: Number.MAX_SAFE_INTEGER,
    freeDeliveryThresholdPaise: 30_000,
  });
  assert.equal(config.demoBusinessesEnabled, false);
  assert.equal(config.demoOrderingAvailable, false);
  assert.equal(config.pricing.platformFeePaise, 1_000);
  assert.equal(config.pricing.standardDeliveryPaise, 3_000);
  assert.equal(config.pricing.freeDeliveryThresholdPaise, 30_000);
});
