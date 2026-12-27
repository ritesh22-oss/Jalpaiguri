import type { BusinessApplication, PublicBusiness } from '../src/types/marketplace';

export const PERPETUAL = 253402300799000;
export const merchantSources = ['owner_registration', 'authorized_admin'] as const;

export function eligibleBusiness(application: BusinessApplication, now = Date.now()): boolean {
  const entitlement = application.entitlement;
  return merchantSources.includes(application.source) &&
    application.termsVersion > 0 && application.verified === true && application.status === 'approved' &&
    application.publication === 'published' && Boolean(entitlement &&
      (entitlement.expiresAt === null || entitlement.expiresAt > now) &&
      ((entitlement.kind === 'free' && application.pricing.mode === 'configured_free') ||
        (entitlement.kind === 'complimentary' && application.payment.status === 'waived' && entitlement.reason) ||
        (entitlement.kind === 'paid' && application.payment.status === 'verified')));
}

export function projectBusiness(application: BusinessApplication, now = Date.now()): PublicBusiness | null {
  if (!eligibleBusiness(application, now)) return null;
  const { id, details: d } = application;
  return {
    id, type: d.type, name: d.name, category: d.category, address: d.address, locality: d.locality, pin: d.pin,
    photos: d.photos, expiresAt: application.entitlement!.expiresAt,
    ...(d.nameBengali && { nameBengali: d.nameBengali }),
    ...(d.coordinates && { coordinates: d.coordinates }),
    ...(d.hours && { hours: d.hours }),
    ...(typeof d.delivery === 'boolean' && { delivery: d.delivery }),
    ...(d.products && { products: d.products }),
    ...(d.description && { description: d.description }),
    ...(d.menu && { menu: d.menu }),
    ...(d.publicPhone && d.phone && { phone: d.phone }),
    ...(d.publicWhatsapp && d.whatsapp && { whatsapp: d.whatsapp }),
    ...(d.publicEmail && d.email && { email: d.email }),
  };
}

export function searchWords(value: string): string[] {
  return value.normalize('NFC').toLocaleLowerCase('en-IN').match(/[\p{L}\p{M}\p{N}]+/gu) || [];
}
export function businessSearchIndex(listing: PublicBusiness): string[] {
  const terms = searchWords([listing.name, listing.nameBengali, listing.locality, listing.category, listing.products].join(' '));
  return [...new Set(terms.flatMap(term => Array.from({ length: Math.min(term.length, 24) }, (_, i) => term.slice(0, i + 1))))];
}
