export type LocalServiceVertical = 'vehicle' | 'animal' | 'rentals';

export type VerificationStatus =
  | 'admin_verified'
  | 'owner_verified'
  | 'official_source'
  | 'pending_verification'
  | 'rejected';

export type DiscoveryLoadState =
  | 'loading'
  | 'ready'
  | 'empty'
  | 'api_unavailable'
  | 'permission_denied'
  | 'offline';

export interface ServiceSourceMeta {
  sourceType: 'admin' | 'owner' | 'user' | 'google_places' | 'gemini_search' | 'official';
  sourceName: string;
  sourceUrl?: string;
  placeId?: string;
  retrievedAt: string;
  verifiedAt?: string;
  sourcePriority: 1 | 2 | 3 | 4; // 1=admin > 2=owner > 3=official > 4=pending
}

export interface ServiceDiscoverySyncState {
  vertical: LocalServiceVertical;
  lastSyncedAt?: string;
  totalDiscovered: number;
  status: 'idle' | 'syncing' | 'ready' | 'degraded' | 'missing_api_key' | 'error';
  message?: string;
}

// ============================
// SECTION A — VEHICLE SERVICES
// ============================

export const VEHICLE_CATEGORIES = [
  'All Vehicle Services',
  'Nearby Mechanics',
  'Motorcycle Repair',
  'Scooty Repair',
  'Car Repair',
  'Auto Rickshaw Repair',
  'Bicycle Repair',
  'Garages',
  'Tyre & Puncture Shops',
  'Wheel Alignment',
  'Battery Shops',
  'Automobile Spare Parts',
  'Car & Bike Washing',
  'Petrol Pumps',
  'EV Charging Stations',
  'Vehicle Showrooms',
  'Towing Services',
  'Roadside Assistance',
  'PUC Testing Centres',
  'Driving Schools'
] as const;

export type VehicleCategory = (typeof VEHICLE_CATEGORIES)[number];

export const VEHICLE_TYPES = [
  'Motorcycle',
  'Scooty',
  'Car',
  'Commercial Vehicle',
  'Bicycle'
] as const;

export type SupportedVehicleType = (typeof VEHICLE_TYPES)[number];

export const BREAKDOWN_TYPES = [
  'Flat tyre',
  'Battery problem',
  'Engine problem',
  'Vehicle not starting',
  'Fuel assistance',
  'Towing required',
  'Other breakdown'
] as const;

export type BreakdownType = (typeof BREAKDOWN_TYPES)[number];

export interface VehicleServiceItem {
  id: string;
  placeId?: string;
  name: string;
  nameBengali?: string;
  primaryCategory: VehicleCategory;
  categories: VehicleCategory[];
  vehicleTypesSupported?: SupportedVehicleType[];
  servicesOffered?: string[];
  description?: string;
  address: string;
  locality: string;
  lat: number;
  lng: number;
  phone?: string;
  whatsapp?: string;
  website?: string;
  openingHoursText?: string;
  workingDays?: string;
  isOpenNow?: boolean;
  is24Hours?: boolean;
  hasHomeService?: boolean;
  hasRoadsideAssistance?: boolean;
  publishedCharges?: string;
  rating?: number;
  reviewCount?: number;
  photoUrl?: string;
  photoRef?: string;
  gallery?: string[];
  googleMapsUri?: string;
  isRegisteredProvider?: boolean;
  providerOwnerUid?: string;
  verificationStatus: VerificationStatus;
  source: ServiceSourceMeta;
  published: boolean;
  archived?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface VehicleProviderProfile {
  id: string;
  ownerUid: string;
  businessName: string;
  ownerName: string;
  phone: string;
  whatsapp?: string;
  categories: VehicleCategory[];
  vehicleTypesSupported: SupportedVehicleType[];
  address: string;
  locality: string;
  lat: number;
  lng: number;
  openingHoursText?: string;
  hasRoadsideAssistance: boolean;
  hasHomeService: boolean;
  is24Hours: boolean;
  isAvailableNow: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  photoUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export type AssistanceStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Completed' | 'Cancelled';

export interface VehicleAssistanceRequest {
  id: string;
  requesterUid: string;
  requesterName: string;
  requesterPhone?: string;
  sharePhoneConsent: boolean;
  providerId: string;
  providerOwnerUid?: string;
  providerName: string;
  breakdownType: BreakdownType;
  vehicleType: SupportedVehicleType;
  description: string;
  lat: number;
  lng: number;
  locality: string;
  status: AssistanceStatus;
  providerNote?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================
// SECTION B — ANIMAL & PET CARE
// ============================

export const ANIMAL_CATEGORIES = [
  'All Animal Services',
  'Veterinary Doctors',
  'Veterinary Hospitals',
  'Pet Clinics',
  'Pet Shops',
  'Aquarium Shops',
  'Fish & Aquarium Accessories',
  'Pet Food Shops',
  'Pet Medicine Shops',
  'Pet Grooming',
  'Dog Training',
  'Pet Boarding',
  'Animal Rescue',
  'Animal Shelters',
  'Pet Adoption',
  'Vaccination Centres',
  'Lost & Found Pets',
  'Stray Animal Reports'
] as const;

export type AnimalCategory = (typeof ANIMAL_CATEGORIES)[number];

export const ANIMAL_SPECIES = ['Dogs', 'Cats', 'Birds', 'Fish', 'Other Animals'] as const;
export type AnimalSpecies = (typeof ANIMAL_SPECIES)[number];

export interface AnimalServiceItem {
  id: string;
  placeId?: string;
  name: string;
  nameBengali?: string;
  primaryCategory: AnimalCategory;
  categories: AnimalCategory[];
  animalsSupported?: AnimalSpecies[];
  servicesOffered?: string[];
  description?: string;
  address: string;
  locality: string;
  lat: number;
  lng: number;
  phone?: string;
  whatsapp?: string;
  website?: string;
  openingHoursText?: string;
  workingDays?: string;
  consultationSchedule?: string; // Only verified/admin-entered vet timing; never guessed
  isOpenNow?: boolean;
  hasEmergencyCare?: boolean;
  hasVaccination?: boolean;
  rating?: number;
  reviewCount?: number;
  photoUrl?: string;
  photoRef?: string;
  gallery?: string[];
  googleMapsUri?: string;
  verificationStatus: VerificationStatus;
  source: ServiceSourceMeta;
  published: boolean;
  archived?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type StrayReportType =
  | 'Injured animal'
  | 'Sick stray animal'
  | 'Abandoned animal'
  | 'Animal trapped or in distress'
  | 'Animal requiring rescue'
  | 'Animal requiring food or water'
  | 'Lost pet sighting';

export type StrayReportStatus =
  | 'Report Submitted'
  | 'Under Review'
  | 'Rescue Contacted'
  | 'Assistance Accepted'
  | 'Resolved'
  | 'Expired';

export interface AnimalReport {
  id: string;
  reporterUid: string;
  reporterName: string;
  reporterPhone?: string;
  shareContactConsent: boolean;
  reportType: StrayReportType;
  animalType: AnimalSpecies;
  description: string;
  photoUrl?: string;
  urgency: 'Low' | 'Medium' | 'High' | 'Critical';
  locality: string;
  // Approximate coordinates for public community map (never exposes sensitive exact pin of vulnerable animals)
  approxLat: number;
  approxLng: number;
  // Precise coordinates stored for authorized admin/rescue handling only
  exactLat?: number;
  exactLng?: number;
  status: StrayReportStatus;
  moderatorNote?: string;
  assignedOrgName?: string;
  duplicateFlagCount?: number;
  reportedAt: string;
  expiresAt: string;
  updatedAt: string;
}

export interface PetAdoptionListing {
  id: string;
  ownerUid: string;
  ownerName: string;
  contactPhone?: string;
  shareContactConsent: boolean;
  petName: string;
  animalType: AnimalSpecies;
  approximateAge: string;
  gender?: 'Male' | 'Female' | 'Unknown';
  description: string;
  vaccinationStatus: 'Vaccinated' | 'Partially Vaccinated' | 'Not Vaccinated' | 'Unknown';
  locality: string;
  photoUrl?: string;
  organizationName?: string;
  status: 'pending' | 'approved' | 'adopted' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface LostFoundPetListing {
  id: string;
  ownerUid: string;
  ownerName: string;
  contactPhone?: string;
  shareContactConsent: boolean;
  kind: 'lost' | 'found';
  petName?: string;
  animalType: AnimalSpecies;
  approximateAge?: string;
  description: string;
  vaccinationStatus?: 'Vaccinated' | 'Not Vaccinated' | 'Unknown';
  locality: string;
  approxLat?: number;
  approxLng?: number;
  lastSeenAt: string;
  photoUrl?: string;
  status: 'pending' | 'approved' | 'reunited' | 'rejected' | 'expired';
  createdAt: string;
  updatedAt: string;
}

export interface AnimalRescueOrg {
  id: string;
  name: string;
  description?: string;
  phone?: string;
  whatsapp?: string;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  areasCovered?: string[];
  verificationStatus: VerificationStatus;
  published: boolean;
  createdAt: string;
}

// ============================
// SECTION C — RENTALS MARKETPLACE
// ============================

export type RentalGroup = 'vehicle' | 'property' | 'equipment';

export const RENTAL_SUBCATEGORIES: Record<RentalGroup, readonly string[]> = {
  vehicle: [
    'Scooty Rental',
    'Motorcycle Rental',
    'Car Rental',
    'Bicycle Rental',
    'Commercial Vehicle Rental'
  ],
  property: [
    'House Rental',
    'Flat Rental',
    'Room Rental',
    'PG Accommodation',
    'Hostel Accommodation',
    'Shop Rental',
    'Office Space',
    'Warehouse Rental',
    'Event Hall Rental'
  ],
  equipment: [
    'Camera Rental',
    'Sound System Rental',
    'Event Equipment',
    'Tent & Decoration Equipment',
    'Furniture Rental',
    'Construction Equipment',
    'Tools & Machinery',
    'Other Rentals'
  ]
} as const;

export const ALL_RENTAL_CATEGORIES = [
  'All Rentals',
  ...RENTAL_SUBCATEGORIES.vehicle,
  ...RENTAL_SUBCATEGORIES.property,
  ...RENTAL_SUBCATEGORIES.equipment
] as const;

export type RentalDurationUnit = 'hourly' | 'daily' | 'weekly' | 'monthly';

export type RentalListingStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'archived';

export interface RentalListing {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerVerified?: boolean;
  ownerPhone?: string;
  ownerWhatsapp?: string;
  sharePhoneBeforeBooking: boolean;
  title: string;
  group: RentalGroup;
  category: string; // One of RENTAL_SUBCATEGORIES
  description: string;
  photos: string[];
  price: number;
  priceUnit: RentalDurationUnit;
  deposit?: number;
  availableFrom?: string;
  availableTo?: string;
  isAvailableNow: boolean;
  deliveryAvailable?: boolean;
  conditions?: string;
  cancellationTerms?: string;
  locality: string;
  // Approximate/public address shown before booking acceptance; full residential address protected
  publicAddress: string;
  privateFullAddress?: string;
  lat: number;
  lng: number;
  // Group-specific metadata
  vehicleMeta?: {
    vehicleType?: string;
    driveMode?: 'Self-drive' | 'With driver' | 'Both';
    fuelType?: 'Petrol' | 'Electric' | 'Diesel' | 'CNG' | 'Manual';
    licenceRequired?: boolean;
  };
  propertyMeta?: {
    bedrooms?: number;
    furnished?: 'Furnished' | 'Semi-Furnished' | 'Unfurnished';
    propertyType?: string;
    amenities?: string[];
  };
  equipmentMeta?: {
    equipmentType?: string;
    brandModel?: string;
  };
  // External business directory flag (when sourced from Google Places)
  isExternalBusiness?: boolean;
  placeId?: string;
  photoRef?: string;
  rating?: number;
  reviewCount?: number;
  googleMapsUri?: string;
  source: ServiceSourceMeta;
  status: RentalListingStatus;
  createdAt: string;
  updatedAt: string;
}

export type RentalRequestStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Cancelled' | 'Completed';

export interface RentalRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  listingGroup: RentalGroup;
  listingCategory: string;
  ownerUid: string;
  ownerName: string;
  requesterUid: string;
  requesterName: string;
  requesterPhone?: string;
  shareContactConsent: boolean;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  durationUnit: RentalDurationUnit;
  quotedPrice?: number;
  message?: string;
  status: RentalRequestStatus;
  ownerNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RentalProviderProfile {
  id: string;
  ownerUid: string;
  businessName: string;
  phone: string;
  locality: string;
  groupsOffered: RentalGroup[];
  status: 'pending' | 'approved' | 'suspended';
  createdAt: string;
}

// ============================
// SHARED MODERATION & AUDIT
// ============================

export interface ServiceReport {
  id: string;
  vertical: LocalServiceVertical;
  targetCollection: string;
  targetId: string;
  targetName: string;
  reason: string;
  details: string;
  reporterUid: string;
  reporterName?: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface ServiceAuditLog {
  id: string;
  vertical: LocalServiceVertical;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  actorUid: string;
  actorEmail?: string;
  createdAt: string;
}
