import type { CommerceStore } from '../src/types/commerce';
import type { PublicBusiness } from '../src/types/marketplace';
import { businessSearchIndex, PERPETUAL } from './marketplacePolicy';

export type PublishedDemoBusiness = PublicBusiness & { isDemo: true; validUntil: number; search: string[] };

const publicCategory: Record<CommerceStore['id'], string> = {
  demo_grocery_kadamtala: 'Grocery',
  demo_stationery_kadamtala: 'Books & Stationery',
  demo_bakery_kadamtala: 'Bakeries',
  demo_cafe_kadamtala: 'Restaurants',
};

export function projectDemoStore(store: CommerceStore): PublishedDemoBusiness | null {
  if (store.isDemo !== true || store.publicListing !== true || store.isApproved !== true ||
      store.publicationStatus !== 'published' || !publicCategory[store.id]) return null;
  const listing: PublicBusiness & { isDemo: true } = {
    id: store.id,
    type: store.module,
    name: store.name,
    ...(store.nameBengali && { nameBengali: store.nameBengali }),
    category: publicCategory[store.id],
    address: store.address,
    locality: store.locality,
    pin: store.pin,
    coordinates: store.coordinates,
    delivery: store.deliveryEnabled,
    products: store.shelves.map(shelf => shelf.label).join(', '),
    description: store.description,
    photos: [],
    expiresAt: null,
    isDemo: true,
  };
  return { ...listing, validUntil: PERPETUAL, search: businessSearchIndex(listing) };
}
