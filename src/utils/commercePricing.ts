import {
  DEFAULT_PRICING_CONFIG,
  type BillBreakdown,
  type CartItem,
  type PricingConfig,
} from '../types/commerce';

export const EARNINGS_CLEARANCE_MS = 15 * 60 * 1000; // 15 minutes

/** Format integer paise into Indian Rupee string (e.g. 25000 -> "₹250" or "₹250.00"). */
export function formatPaise(paise: number, alwaysShowDecimals = false): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const rupees = safe / 100;
  const abs = Math.abs(rupees);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: alwaysShowDecimals || safe % 100 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${safe < 0 ? '-' : ''}₹${formatted}`;
}

/**
 * Pure, deterministic integer-paise billing calculator.
 * - Never charges GST twice on tax-inclusive items.
 * - Applies product-specific GST rates in basis points.
 * - Waives customer delivery fee above threshold while keeping partner payout intact.
 */
export function calculateBill(
  items: Pick<CartItem, 'unitPricePaise' | 'quantity' | 'gstRateBps' | 'taxInclusive'>[],
  config: Partial<PricingConfig> = {}
): BillBreakdown {
  const cfg: PricingConfig = {
    ...DEFAULT_PRICING_CONFIG,
    ...config,
  };

  let subtotalPaise = 0;
  let includedGstPaise = 0;
  let additionalGstPaise = 0;
  let allTaxInclusive = true;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    const unit = Math.max(0, Math.round(item.unitPricePaise));
    const linePaise = unit * qty;
    subtotalPaise += linePaise;

    const bps = Math.max(0, Math.round(item.gstRateBps || 0));
    if (bps > 0 && linePaise > 0) {
      if (item.taxInclusive) {
        // Extract GST component already inside price: line * bps / (10000 + bps)
        const extracted = Math.round((linePaise * bps) / (10000 + bps));
        includedGstPaise += extracted;
      } else {
        allTaxInclusive = false;
        const added = Math.round((linePaise * bps) / 10000);
        additionalGstPaise += added;
      }
    } else if (!item.taxInclusive) {
      allTaxInclusive = false;
    }
  }

  const discountPaise = Math.min(subtotalPaise, Math.max(0, Math.round(cfg.discountPaise || 0)));
  const netMerchandisePaise = Math.max(0, subtotalPaise - discountPaise);
  const hasMerchandise = subtotalPaise > 0;

  const threshold = Math.max(0, Math.round(cfg.freeDeliveryThresholdPaise));
  const deliveryWaived = netMerchandisePaise > 0 && threshold > 0 && netMerchandisePaise >= threshold;
  const deliveryChargePaise = !hasMerchandise || deliveryWaived ? 0 : Math.max(0, Math.round(cfg.standardDeliveryPaise));
  const amountToFreeDeliveryPaise =
    threshold > 0 && netMerchandisePaise < threshold ? threshold - netMerchandisePaise : 0;
  const freeDeliveryProgressPct =
    threshold > 0 ? Math.min(100, Math.round((netMerchandisePaise / threshold) * 100)) : 100;

  const platformFeePaise = !hasMerchandise ? 0 : Math.max(0, Math.round(cfg.platformFeePaise));
  const totalGstPaise = includedGstPaise + additionalGstPaise;
  const totalPayablePaise = netMerchandisePaise + deliveryChargePaise + platformFeePaise + additionalGstPaise;

  // Never waive the delivery partner's earnings because customer delivery is free.
  const partnerPayoutPaise = !hasMerchandise ? 0 : Math.max(0, Math.round(cfg.partnerBasePayoutPaise));

  return {
    subtotalPaise,
    discountPaise,
    deliveryChargePaise,
    deliveryWaived,
    deliveryWaivedReason: deliveryWaived
      ? cfg.freeDeliveryFundedBy === 'merchant_promo'
        ? 'merchant_promo'
        : 'myjpg_subsidy'
      : 'none',
    amountToFreeDeliveryPaise,
    freeDeliveryThresholdPaise: threshold,
    freeDeliveryProgressPct,
    platformFeePaise,
    includedGstPaise,
    additionalGstPaise,
    totalGstPaise,
    totalPayablePaise,
    partnerPayoutPaise,
    allTaxInclusive,
  };
}

/** Check whether a date-of-birth string (YYYY-MM-DD) meets the minimum partner age requirement (default 18). */
export function isEligiblePartnerAge(dobIso: string, minAge = 18, now = new Date()): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobIso.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const birth = new Date(Date.UTC(year, month, day));
  if (
    birth.getUTCFullYear() !== year ||
    birth.getUTCMonth() !== month ||
    birth.getUTCDate() !== day
  ) {
    return false;
  }
  let age = now.getUTCFullYear() - year;
  const monthDiff = now.getUTCMonth() - month;
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < day)) age--;
  return age >= minAge && age <= 100;
}

/** Recursively omit undefined properties so Firestore writes never fail on optional fields like nameBengali. */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/** Check if an earnings ledger entry has cleared the 15-minute policy window. */
export function isEarningEligibleForClearance(clearanceAtIso: string | undefined, nowMs = Date.now()): boolean {
  if (!clearanceAtIso) return false;
  const ts = Date.parse(clearanceAtIso);
  return Number.isFinite(ts) && nowMs >= ts;
}
