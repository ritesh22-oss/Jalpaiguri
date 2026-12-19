import type { ViewType } from '../types';
const publicReadViews = new Set<ViewType>(['home', 'nearby', 'discover', 'shop-marketplace', 'shop-detail', 'smart-shopping-search',
  'dining', 'dining-marketplace', 'restaurant-detail', 'dining-detail', 'smart-dining-search', 'workers', 'worker-detail',
  'medical', 'doctor-detail', 'hospital-detail', 'pharmacy', 'blood', 'blood-donors', 'jobs', 'job-detail', 'education', 'education-detail',
  'government', 'banks-atms', 'businesses', 'business-detail', 'maps-explorer', 'faq', 'puja-pandals', 'pandal-detail', 'transport', 'transport-detail']);
export function canExploreSandboxAsGuest(view: ViewType, sandbox: boolean) { return sandbox && publicReadViews.has(view); }
