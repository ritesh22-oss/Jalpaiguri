import type { Restaurant, Shop } from '../types';
import type { PublicBusiness } from '../types/marketplace';

export function marketplaceAdapters(entries: PublicBusiness[], mediaUrl: (id: string, media: string) => string) {
  const shops: Shop[] = [];
  const restaurants: Restaurant[] = [];
  for (const entry of entries) {
    const common = {
      id: entry.id, name: entry.name, nameBn: entry.nameBengali, nameBengali: entry.nameBengali,
      category: entry.category, locality: entry.locality, address: entry.address, pincode: entry.pin,
      description: entry.description || '', ownerId: '', ownerName: '', ownerPhone: '', phone: entry.phone,
      lat: entry.coordinates?.lat ?? Number.NaN, lng: entry.coordinates?.lng ?? Number.NaN,
      photoUrl: entry.photos[0] ? mediaUrl(entry.id, entry.photos[0]) : undefined,
      ...(entry.hours && { openingHours: { open: entry.hours.open, close: entry.hours.close } }),
      ...(entry.delivery !== undefined && { deliveryAvailable: entry.delivery }),
      rating: 0, reviewCount: 0, isVerified: true, status: 'verified' as const, paymentMethods: [],
      subscriptionPlan: 'free' as const, createdAt: '', updatedAt: '', source: 'myjpg' as const,
    };
    if (entry.type === 'shop') shops.push(common);
    else restaurants.push({ ...common, cuisineTypes: entry.products ? [entry.products] : [] });
  }
  return { shops, restaurants };
}
