import type { ViewType } from '../types';
const publicReadViews = new Set<ViewType>(['home', 'nearby', 'discover', 'shop-marketplace', 'shop-detail', 'smart-shopping-search',
  'dining', 'dining-marketplace', 'restaurant-detail', 'dining-detail', 'smart-dining-search', 'workers', 'worker-detail',
  'medical', 'doctor-detail', 'hospital-detail', 'pharmacy', 'blood', 'blood-donors', 'jobs', 'job-detail', 'education', 'education-detail',
  'government', 'banks-atms', 'businesses', 'business-detail', 'maps-explorer', 'faq', 'puja-pandals', 'pandal-detail', 'transport', 'transport-detail',
  'city-pulse', 'city-pulse-detail', 'krishi-connect', 'alerts', 'vehicle-services', 'animal-care', 'rentals', 'rental-detail', 'courier', 'emergency']);
for (const view of ['virtual-store', 'commerce-cart', 'commerce-checkout'] as const) publicReadViews.add(view);
const commerceGuestViews = new Set<ViewType>(['shop-marketplace', 'businesses', 'business-detail', 'shop-detail', 'smart-shopping-search',
  'dining', 'dining-marketplace', 'smart-dining-search', 'restaurant-detail', 'dining-detail', 'virtual-store', 'commerce-cart', 'commerce-checkout']);
export function canExploreCommerceAsGuest(view: ViewType) { return commerceGuestViews.has(view); }
export function canExploreAsGuest(view: ViewType, eligible: boolean) { return eligible && publicReadViews.has(view); }
