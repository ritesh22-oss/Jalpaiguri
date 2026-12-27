// Shared domain types for MYJPG Research-Based Hyperlocal Super App Upgrade

export type VerificationStatus = 'verified' | 'pending' | 'needs_review' | 'outdated';

export interface SourceRecordMetadata {
  id: string;
  title: string;
  category: string;
  subcategory?: string;
  locality: string;
  geoCoverage: 'Jalpaiguri City' | 'Jalpaiguri District' | 'North Bengal' | 'West Bengal' | 'National';
  sourceUrl: string;
  publisher: string;
  publishedAt?: string;
  lastCheckedAt: string;
  updatedAt?: string;
  verificationStatus: VerificationStatus;
  expiryDate?: string;
  createdBy?: string;
  notes?: string;
}

export type KrishiCropCategory =
  | 'Tea'
  | 'Paddy'
  | 'Potato'
  | 'Jute'
  | 'Vegetables'
  | 'Fruits'
  | 'Livestock'
  | 'Fisheries';

export interface KrishiAdvisory {
  id: string;
  crop: KrishiCropCategory;
  area: string;
  season: string;
  title: string;
  titleBn?: string;
  summary: string;
  summaryBn?: string;
  guidanceSteps: string[];
  guidanceStepsBn?: string[];
  weatherNote?: string;
  publisher: string;
  sourceUrl: string;
  issuedAt: string;
  lastUpdated: string;
  verificationStatus: VerificationStatus;
  expiryDate?: string;
}

export interface KrishiMarketPriceRecord {
  id: string;
  commodity: string;
  commodityBn?: string;
  variety?: string;
  marketName: string;
  district: string;
  minPrice: number | null;
  maxPrice: number | null;
  modalPrice: number | null;
  unit: string;
  marketDate: string;
  source: string;
  sourceUrl?: string;
  verificationStatus: VerificationStatus;
}

export type KrishiServiceType =
  | 'Agricultural Input Shop'
  | 'Seed Supplier'
  | 'Soil Testing Centre'
  | 'Equipment Rental'
  | 'Veterinary Facility'
  | 'Paddy Procurement Centre'
  | 'Farming Training Centre';

export interface KrishiServiceCenter {
  id: string;
  name: string;
  nameBn?: string;
  serviceType: KrishiServiceType;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
  openingHours?: string;
  servicesOffered: string[];
  publisher: string;
  sourceUrl?: string;
  lastCheckedAt: string;
  verificationStatus: VerificationStatus;
}

export interface KrishiWeatherForecast {
  available: boolean;
  district: string;
  stationName: string;
  lat: number;
  lng: number;
  issuedAt: string;
  updatedAt: string;
  source: string;
  sourceUrl: string;
  current?: {
    temperatureC: number;
    humidityPercent?: number;
    windKmh?: number;
    weatherLabel: string;
    weatherLabelBn: string;
  };
  daily: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    precipitationMm: number;
    precipitationProbPercent: number;
    weatherLabel: string;
    weatherLabelBn: string;
  }>;
  cropAlerts: string[];
  error?: string;
}

export type BloodComponentType = 'Whole Blood' | 'PRBC' | 'Platelets' | 'Plasma';

export interface BloodBankRecord {
  id: string;
  name: string;
  nameBn?: string;
  type: 'Government' | 'Voluntary / Charitable' | 'Hospital Attached';
  district: string;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  openingHours: string;
  is24x7: boolean;
  eraktkoshUrl: string;
  componentsAvailable: BloodComponentType[];
  publishedStock?: Partial<Record<'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-', number>>;
  stockUpdatedAt?: string;
  sourceName: string;
  sourceUrl: string;
  lastVerifiedAt: string;
  verificationStatus: VerificationStatus;
}

export interface BloodCampRecord {
  id: string;
  title: string;
  titleBn?: string;
  organizer: string;
  venue: string;
  locality: string;
  district: string;
  lat: number;
  lng: number;
  date: string;
  startTime: string;
  endTime: string;
  contactPhone?: string;
  sourceType: 'Admin-listed' | 'Public source';
  sourceUrl?: string;
  expiryDate: string;
  verificationStatus: VerificationStatus;
}

export type DisasterAlertType =
  | 'Heavy Rainfall'
  | 'Flood Warning'
  | 'Severe Weather'
  | 'Lightning Warning'
  | 'Official Road Closure'
  | 'Electricity Disruption'
  | 'District Emergency Notice';

export type DisasterSeverity = 'Advisory' | 'Watch' | 'Warning' | 'Critical';

export interface DisasterAlertRecord {
  id: string;
  title: string;
  titleBn?: string;
  alertType: DisasterAlertType;
  severity: DisasterSeverity;
  affectedLocality: string;
  district: string;
  description: string;
  descriptionBn?: string;
  officialInstructions?: string;
  sourceName: string;
  sourceUrl: string;
  issuedAt: string;
  expiresAt: string;
  isOfficial: boolean;
  isUnverifiedCommunity?: boolean;
  verificationStatus: VerificationStatus;
  lat?: number;
  lng?: number;
  capDetails?: {
    identifier?: string;
    category?: string;
    officialSeverity?: string;
    polygons?: string[];
    msgType?: string;
    status?: string;
    urgency?: string;
    certainty?: string;
    effective?: string;
    polygon?: string;
    references?: string;
  };
}

export interface BskCentreRecord {
  id: string;
  name: string;
  nameBn?: string;
  blockOrMunicipality: string;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
  openingHours?: string;
  servicesAvailable: string[];
  sourceUrl: string;
  lastVerifiedAt: string;
}

export interface ElectricityOfficeRecord {
  id: string;
  name: string;
  officeType: 'Customer Care Centre' | 'Divisional Office' | 'Sub-Station';
  locality: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  helpline: string;
  openingHours: string;
  portalUrl: string;
  lastVerifiedAt: string;
}

export interface WaterSupplierRecord {
  id: string;
  name: string;
  nameBn?: string;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  whatsapp?: string;
  products: Array<{ label: string; unit: string; verifiedPriceInr?: number }>;
  deliveryAreas: string[];
  openingHours: string;
  isVerified: boolean;
  lastVerifiedAt: string;
}

export interface LocalHaatRecord {
  id: string;
  name: string;
  nameBn?: string;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  operatingDays: string[];
  openingHours: string;
  specialties: string[];
  sourceUrl?: string;
  lastVerifiedAt: string;
}

export interface PublicTransportHubRecord {
  id: string;
  name: string;
  nameBn?: string;
  hubType: 'Bus Stand' | 'Railway Station' | 'Taxi & Auto Stand' | 'NBSTC Counter';
  locality: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
  publishedTimingsNote?: string;
  officialScheduleUrl?: string;
  bookingOrTrackingUrl?: string;
  operator: string;
  lastVerifiedAt: string;
}

export type TourismCategory =
  | 'Nature & Tourism'
  | 'Local Heritage'
  | 'Parks & Recreation'
  | 'Weekend Destinations'
  | 'Family-friendly'
  | 'Upcoming Events'
  | 'Religious Places'
  | 'Nature & Wildlife'
  | 'Rivers & Bridges'
  | 'Photography Spots'
  | 'Wellness & Spa';

export interface TourismPlaceRecord {
  id: string;
  name: string;
  nameBn?: string;
  category: TourismCategory;
  locality: string;
  district: string;
  address: string;
  lat: number | null;
  lng: number | null;
  distanceFromCityNote: string;
  description: string;
  descriptionBn?: string;
  visitingHours: string;
  seasonalRestrictions?: string;
  entryFeeNote?: string;
  photoUrl?: string;
  officialBookingUrl?: string;
  sourceName: string;
  sourceUrl: string;
  lastVerifiedAt: string;
  aliases?: string[];
  coordinatesVerified?: boolean;
  visitorDetailsVerified?: boolean;
  scope?: 'town' | 'district' | 'regional';
  state?: string;
  status?: 'draft' | 'published' | 'archived';
  featured?: boolean;
  fullDescription?: string;
  visitorRestrictions?: string;
  sourceUrls?: string[];
  photos?: { url: string; path: string }[];
  coverPhotoPath?: string;
  approvedBy?: string;
  approvedAt?: unknown;
}

export interface DiningUpdateRequestRecord {
  id: string;
  restaurantId: string;
  restaurantName: string;
  requesterUid: string;
  requesterName: string;
  requestedFields: {
    phone?: string;
    openingHoursText?: string;
    description?: string;
    dineIn?: boolean;
    takeaway?: boolean;
    delivery?: boolean;
    priceRangeText?: string;
  };
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
}

export interface PoliceStationRecord {
  id: string;
  name: string;
  nameBn?: string;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  email?: string;
  emergencyDial: string;
  jurisdiction: string;
  sourceUrl: string;
}
