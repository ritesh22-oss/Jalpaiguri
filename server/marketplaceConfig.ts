import {
  DEFAULT_MARKETPLACE_CONFIG,
  DEFAULT_PRICING_CONFIG,
  type MarketplaceConfig,
} from '../src/types/commerce';

const safeBool = (value: unknown, fallback: boolean) =>
  typeof value === 'boolean' ? value : fallback;

function safePaise(value: unknown, fallback: number) {
  return Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 10_000_000
    ? Number(value)
    : fallback;
}

function safeVersion(value: unknown) {
  return Number.isSafeInteger(value) && Number(value) >= 1 && Number(value) <= 10_000
    ? Number(value)
    : DEFAULT_MARKETPLACE_CONFIG.configVersion;
}

export function resolveMarketplaceConfig(
  stored?: Record<string, unknown>,
  razorpayTestConfigured = false,
): MarketplaceConfig {
  const demoBusinessesEnabled = safeBool(stored?.demoListingsEnabled, false);
  const demoOrderingAvailable = demoBusinessesEnabled && safeBool(stored?.demoOrderingAvailable, true);
  const cashOnDelivery = demoOrderingAvailable && safeBool(stored?.cashOnDeliveryAvailable, true);
  const razorpayTest = demoOrderingAvailable && razorpayTestConfigured &&
    safeBool(stored?.razorpayTestPaymentsAvailable, true);
  const supportedPaymentMethods: MarketplaceConfig['supportedPaymentMethods'] = [];
  if (cashOnDelivery) supportedPaymentMethods.push('cod');
  if (razorpayTest) supportedPaymentMethods.push('razorpay_test');

  return {
    configVersion: safeVersion(stored?.configVersion),
    source: stored ? 'firestore' : 'defaults',
    shopsAvailable: safeBool(stored?.shopsAvailable, true),
    foodCafesAvailable: safeBool(stored?.foodCafesAvailable, true),
    demoBusinessesEnabled,
    demoOrderingAvailable,
    // Commerce order creation is demo-only; never advertise a live business order path.
    realOrderingAvailable: false,
    pricing: {
      platformFeePaise: safePaise(stored?.platformFeePaise, DEFAULT_PRICING_CONFIG.platformFeePaise),
      standardDeliveryPaise: safePaise(stored?.standardDeliveryPaise, DEFAULT_PRICING_CONFIG.standardDeliveryPaise),
      freeDeliveryThresholdPaise: safePaise(stored?.freeDeliveryThresholdPaise, DEFAULT_PRICING_CONFIG.freeDeliveryThresholdPaise),
    },
    paymentMethods: { cashOnDelivery, razorpayTest },
    supportedPaymentMethods,
  };
}
