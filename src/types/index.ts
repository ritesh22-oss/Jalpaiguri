export type ViewType =
  | 'splash'
  | 'onboarding'
  | 'auth'
  | 'phone-auth'
  | 'whatsapp-auth'
  | 'otp'
  | 'profile-onboarding'
  | 'profile-setup'
  | 'location-permission'
  | 'home'
  | 'nearby'
  | 'discover'
  | 'workers'
  | 'worker-detail'
  | 'worker-request'
  | 'worker-request-tracking'
  | 'offer-services'
  | 'emergency'
  | 'connect'
  | 'connect-post-detail'
  | 'blood'
  | 'blood-request'
  | 'blood-donors'
  | 'blood-camp-detail'
  | 'emergency-blood-finder'
  | 'donor-details'
  | 'donor-settings'
  | 'create-blood-request'
  | 'medical'
  | 'doctor-detail'
  | 'hospital-detail'
  | 'pharmacy'
  | 'jobs'
  | 'job-detail'
  | 'job-apply'
  | 'post-job'
  | 'my-applications'
  | 'employer-dashboard'
  | 'job-seeker-profile'
  | 'saved-jobs'
  | 'vehicle'
  | 'vehicle-services'
  | 'vehicle-request'
  | 'animal'
  | 'animal-care'
  | 'rentals'
  | 'rental-detail'
  | 'list-property'
  | 'transport'
  | 'transport-detail'
  | 'courier'
  | 'courier-detail'
  | 'add-courier'
  | 'education'
  | 'education-detail'
  | 'add-education'
  | 'government'
  | 'banks-atms'
  | 'businesses'
  | 'business-detail'
  | 'lost-found'
  | 'report-problem'
  | 'report-tracking'
  | 'alerts'
  | 'volunteer'
  | 'messages'
  | 'chat'
  | 'notifications'
  | 'saved'
  | 'profile'
  | 'edit-profile'
  | 'settings'
  | 'software-update'
  | 'admin-dashboard'
  | 'admin-notifications'
  | 'maps-explorer'
  | 'safety-sos'
  | 'sexual-violence-support'
  | 'outside-area'
  | 'location-verification'
  | 'location-permission-required'
  | 'faq'
  | 'city-pulse'
  | 'city-pulse-detail'

  | 'dining'
  | 'dining-marketplace'
  | 'restaurant-detail'
  | 'dining-detail'
  | 'add-restaurant'
  | 'restaurant-dashboard'
  | 'restaurantOwner-dashboard'
  | 'smart-dining-search'
  | 'shop-marketplace'
  | 'add-shop'
  | 'merchant-dashboard'
  | 'shop-detail'
  | 'smart-shopping-search'
  | 'virtual-store'
  | 'commerce-cart'
  | 'commerce-checkout'
  | 'commerce-orders'
  | 'delivery-tracking'
  | 'earn-dashboard'
  | 'earn-register'
  | 'puja-pandals'
  | 'pandal-detail'
  | 'krishi-connect';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | "I don't know";

export type LocationStatus =
  | 'idle'
  | 'detecting'
  | 'permission_request'
  | 'found'
  | 'permission_denied'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'error'
  | 'manual';

export interface UserLocation {
  name: string;
  locality: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  pincode?: string;
  road?: string;
  lat: number;
  lng: number;
  isApproximate?: boolean;
  accuracy?: number;
  altitude?: number | null;
  speed?: number | null;
  heading?: number | null;
  locationSource?: 'gps' | 'manual' | 'simulated';
  updatedAt?: string;
}

export interface ServiceRegion {
  name: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  radiusKm: number;
}

export type NearbyCategoryType =
  | 'All'
  | 'Workers'
  | 'Medical'
  | 'Blood'
  | 'Jobs'
  | 'Shops'
  | 'Dining'
  | 'Vehicle'
  | 'Animal'
  | 'Rentals'
  | 'Services';

export type DistanceFilterType = 'Within 1 km' | 'Within 3 km' | 'Within 5 km' | 'Within 10 km' | 'Any distance';

export interface NearbyItem {
  id: string;
  name: string;
  category: NearbyCategoryType;
  subcategory: string;
  area: string;
  lat: number;
  lng: number;
  distanceKm?: number;
  distanceText?: string;
  verified?: boolean;
  availability?: string;
  openStatus?: string;
  rating?: number;
  reviewCount?: number;
  startingPrice?: string;
  salary?: string;
  rent?: string;
  phone?: string;
  whatsapp?: string;
  imageUrl?: string;
  description?: string;
  primaryActionLabel: string;
  targetView: ViewType;
  targetParams?: Record<string, any>;
  recipientUserId?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  email?: string;
  age?: number;
  gender?: 'Male' | 'Female' | 'Other' | 'Prefer not to say';
  bloodGroup?: BloodGroup;
  location: string;
  coordinates?: { lat: number; lng: number };
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  locationSource?: 'gps' | 'manual';
  locationUpdatedAt?: string;
  serviceAreaStatus?: 'inside' | 'outside';
  avatarUrl?: string;
  isVolunteer?: boolean;
  isBloodDonor?: boolean;
  language: 'English' | 'বাংলা' | 'हिन्दी';
  tourCompleted?: boolean;
  tourLanguage?: 'English' | 'বাংলা';
  tourVersion?: number;
  role?: 'citizen' | 'admin' | 'worker' | 'shop_owner';
  emailVerified?: boolean;
  authMethod?: 'google' | 'phone' | 'email';
  cityPulseNotifications?: boolean;
  themePreference?: 'light' | 'dark' | 'system';
  createdAt: string;
}

export type EmergencyEventType = 'SAFETY_SOS' | 'MEDICAL_EMERGENCY' | 'ACCIDENT' | 'TEST_SIMULATION';

export interface EmergencyEvent {
  id: string;
  user_id: string;
  userName?: string;
  event_type: EmergencyEventType;
  created_at: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  city: string;
  district?: string;
  state: string;
  status: 'ACTIVE' | 'CANCELLED' | 'RESOLVED' | 'TEST_SIMULATION';
  isTestMode?: boolean;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  resolved_at?: string | null;
  device_status?: string;
  alerts_sent_trusted?: boolean;
  alerts_sent_nearby?: boolean;
  nearby_recipients_count?: number;
  delivery_mode?: 'development_recorded' | 'recorded';
}

export interface EmergencyAlertRecipient {
  id: string;
  event_id: string;
  recipient_user_id: string;
  recipient_type: 'TRUSTED_CONTACT' | 'NEARBY_COMMUNITY';
  sent_at: string;
  delivered_at?: string | null;
  read_at?: string | null;
}

export interface TrustedContact {
  id: string;
  name: string;
  phone: string;
  relationship: 'Parent' | 'Sibling' | 'Spouse' | 'Child' | 'Friend' | 'Guardian' | 'Other';
  isEmergencyAlertContact: boolean;
  addedAt: string;
}

export interface SafetySettings {
  shakeToSosEnabled: boolean;
  instantSosEnabled: boolean;
  nearbyAlertsEnabled: boolean;
  nearbyAlertRadiusKm: 0.5 | 1 | 2 | 5;
  locationSharingEnabled: boolean;
  emergencyNotificationSound: boolean;
  hasSeenSafetyDisclaimer: boolean;
}

export interface PrivateIncidentNote {
  id: string;
  referenceNumber: string;
  date: string;
  time: string;
  approximateLocation: string;
  category: 'Immediate Danger' | 'Harassment' | 'Assault' | 'Stalking' | 'Domestic Violence' | 'Other';
  notes: string;
  createdAt: string;
  isEncryptedLocally: boolean;
}

// Internal municipal administrator access verification (strictly private)
export const PREDEFINED_ADMIN_EMAIL = 'riteshganguly0911@gmail.com';

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return normalized === PREDEFINED_ADMIN_EMAIL.toLowerCase();
}

export interface Worker {
  id: string;
  userId?: string;
  status?: string;
  name: string;
  profession: string;
  category:
    | 'Electrician'
    | 'Plumber'
    | 'Carpenter'
    | 'Painter'
    | 'Mason'
    | 'Cook'
    | 'Cleaner'
    | 'AC Technician'
    | 'Mechanic'
    | 'Masi / Household Helper'
    | 'Maid / Domestic Helper'
    | 'Elderly Care / Patient Attendant'
    | 'Cook / Maharaj'
    | 'Home Tutors & Coaching'
    | 'Computer & Mobile Repair'
    | 'Drivers & Mechanics'
    | 'Beauticians & Photographers'
    | 'Cleaning & Pest Control'
    | 'Packers & Movers'
    | 'Event Services'
    | 'Other';
  avatarUrl: string;
  verified: boolean;
  rating: number;
  reviewCount: number;
  distance: string;
  availability: 'Available Now' | 'Available Today' | 'Available Morning' | 'Available Evening' | 'Full Day' | 'Busy';
  startingPrice: string;
  monthlyRate?: string;
  phone: string;
  experienceYears?: number;
  experience?: string;
  location?: string;
  locality?: string;
  lat?: number;
  lng?: number;
  whatsapp?: string;
  isEmergencyAvailable?: boolean;
  createdAt?: string;
  bio?: string;
  serviceArea: string;
  skills: string[];
  description: string;
  completedJobs: number;
  portfolioPhotos?: string[];
  contactPreference?: 'call' | 'whatsapp' | 'in_app';
  tutorProfile?: {
    subjects: string[];
    classes: string[];
    board: string;
    mode: 'Online' | 'Offline' | 'Both';
    homeTuition: boolean;
    locality: string;
    feeRange?: string;
    selfDeclared: boolean;
  };
  reviews?: { author: string; rating: number; date: string; comment: string }[];
}

export interface ServiceRequest {
  id: string;
  workerId?: string;
  workerOwnerUid?: string;
  workerName?: string;
  requesterUid?: string;
  requesterName?: string;
  serviceCategory: string;
  description: string;
  photoUrl?: string;
  location: string;
  approximateLocality?: string;
  preciseAddress?: string;
  preciseAddressConsented?: boolean;
  preferredDate: string;
  preferredTime: string;
  budget?: string;
  status: 'Pending' | 'Accepted' | 'In progress' | 'Completed' | 'Cancelled' | 'Submitted' | 'Provider Reviewing' | 'On The Way' | 'In Progress';
  createdAt: string;
  updatedAt?: string;
}

export type CivicCategory =
  | 'Road'
  | 'Streetlight'
  | 'Garbage'
  | 'Water'
  | 'Flooding'
  | 'Electricity'
  | 'Drainage'
  | 'Sewage'
  | 'Footpath'
  | 'Traffic Signal'
  | 'Public Toilet'
  | 'Illegal Dumping'
  | 'Park / Public Space'
  | 'Tree / Fallen Tree'
  | 'Stray Animal'
  | 'Other';

export type CivicReportStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Closed'
  | 'Action Taken';

export type CivicSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export interface CivicReport {
  id: string;
  userId?: string;
  category: CivicCategory | string;
  location: string;
  locality?: string;
  city?: string;
  district?: string;
  state?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  description: string;
  photoUrl?: string;
  videoUrl?: string;
  mediaType?: 'image' | 'video';
  severity?: CivicSeverity;
  landmark?: string;
  nearbyArea?: string;
  noticedWhen?: string;
  aiAssisted?: boolean;
  status: CivicReportStatus;
  reportedAt: string;
  date?: string;
  createdAt?: string;
  updatedAt?: string;
  upvotes: number;
  hasUpvoted?: boolean;
  officialResponse?: string;
  timeline: { title: string; time: string; done: boolean; desc?: string }[];
}

export interface LocalAlert {
  id: string;
  title: string;
  category: 'Waterlogging' | 'Road Closure' | 'Flood' | 'Emergency' | 'Electricity' | 'Community';
  area: string;
  timeAgo: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  confirmedCount: number;
  userConfirmed?: boolean;
  lat: number;
  lng: number;
  isOfficial?: boolean;
}

export interface BloodDonor {
  id: string;
  userId: string;
  name: string;
  bloodGroup: BloodGroup;
  age?: number;
  gender?: string;
  phone: string;
  availability: 'Available Now' | 'Available Today' | 'Unavailable';
  lastUpdated: string;
  agreedToSearch: boolean;
  approximateArea: string;
  lat: number;
  lng: number;
  lastDonation?: string;
  verified: boolean;
  donationsCount: number;
  note?: string;
  isVisible: boolean;
  distanceKm?: number;
  isDemo?: boolean;
}

export interface BloodRequest {
  id: string;
  userId: string;
  patientName: string;
  bloodGroup: BloodGroup;
  component?: 'Whole Blood' | 'PRBC' | 'Platelets' | 'Plasma';
  units: number;
  urgency: 'Emergency' | 'Urgent' | 'Normal';
  hospitalName: string;
  hospitalAddress: string;
  district?: string;
  lat: number;
  lng: number;
  contactName: string;
  contactPhone: string;
  requiredDate?: string;
  expiresAt?: string;
  note?: string;
  status: 'Open' | 'Searching' | 'Fulfilled' | 'Cancelled' | 'Expired';
  createdAt: string;
}

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  qualifications: string;
  medicalCentre: string;
  clinic?: string;
  distance: string;
  visitingHours: string;
  timing?: string;
  fee?: string;
  experience?: string;
  avatarUrl?: string;
  verified: boolean;
  rating: number;
  phone: string;
  address: string;
  languages: string[];
}

export interface Hospital {
  id: string;
  name: string;
  distance: string;
  openHours: string;
  is24x7: boolean;
  hasEmergency: boolean;
  hasICU: boolean;
  hasBloodBank: boolean;
  hasAmbulance: boolean;
  departments: string[];
  govtSchemesEmpaneled?: string[];
  lastVerifiedAt?: string;
  phone: string;
  address: string;
}

export * from './jobs';

export interface Job {
  id: string;
  title: string;
  employer: string;
  company?: string;
  companyName?: string;
  employerUid?: string;
  employerVerified?: boolean;
  location: string;
  locality?: string;
  workplaceAddress?: string;
  salary: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryPeriod?: string;
  jobType: string;
  employmentType?: string;
  workMode?: string;
  category?: string;
  type?: string;
  distance: string;
  postedTime: string;
  postedAt?: string;
  publishedAt?: string;
  createdAt?: string;
  description: string;
  requirements: string[];
  skills?: string[];
  phone: string;
  hrPhone?: string;
  hrEmail?: string;
  lat?: number;
  lng?: number;
  geohash?: string;
  status?: string;
  moderationStatus?: string;
  deadline?: string;
  vacancies?: number;
  applicationCount?: number;
}

export interface RentalProperty {
  id: string;
  title: string;
  type: 'Room' | 'Flat' | 'PG' | 'Hostel' | 'Shop';
  rent: string;
  deposit: string;
  area: string;
  distance: string;
  amenities: string[];
  imageUrl: string;
  contact: string;
  description: string;
}

export type LostFoundCategoryName =
  | 'Wallet'
  | 'Mobile Phone'
  | 'Phone'
  | 'Keys'
  | 'Documents'
  | 'Bag'
  | 'Pet'
  | 'Jewellery'
  | 'Electronics'
  | 'Vehicle'
  | 'Other';

export interface LostFoundStatusHistoryEntry {
  status: string;
  note?: string;
  at: string;
  by?: string;
}

export interface LostFoundItem {
  id: string;
  type: 'Lost' | 'Found';
  category: LostFoundCategoryName;
  title: string;
  location: string;
  locality?: string;
  approximateLocation?: string;
  lat?: number;
  lng?: number;
  hideExactLocation?: boolean;
  date: string;
  incidentDate?: string;
  incidentTime?: string;
  description: string;
  imageUrl?: string;
  photos?: string[];
  contactPreference: string;
  contactMethod?: 'call' | 'whatsapp' | 'sms' | 'in_app';
  reward?: string;
  status: 'Open' | 'Resolved' | 'Recovered' | 'Pending' | 'Rejected';
  moderationStatus?: 'approved' | 'pending' | 'rejected' | 'flagged';
  ownerUid?: string;
  ownerName?: string;
  ownerEmail?: string;
  createdAt?: string;
  updatedAt?: string;
  recoveredAt?: string;
  statusHistory?: LostFoundStatusHistoryEntry[];
  scamReportsCount?: number;
  isFlaggedScam?: boolean;
  potentialMatchIds?: string[];
}

export interface LostFoundFlag {
  id: string;
  reportId: string;
  reportTitle?: string;
  reporterUid: string;
  reporterName?: string;
  reason: string;
  status: 'open' | 'reviewed' | 'dismissed' | 'action_taken';
  createdAt: string;
}

export interface LostFoundCategoryConfig {
  id: string;
  name: string;
  label: string;
  labelBn: string;
  sensitiveByDefault?: boolean;
  enabled: boolean;
  order: number;
}

export type NotificationCategory =
  | 'all'
  | 'government'
  | 'emergency'
  | 'services'
  | 'marketplace'
  | 'complaints'
  | 'medical'
  | 'support'
  | 'security'
  | 'system';

export type NotificationPriority = 'critical' | 'high' | 'normal' | 'low';

export interface NotificationTimelineEvent {
  title: string;
  time: string;
  status: string;
  note?: string;
}

export interface NotificationAction {
  label: string;
  actionType: string;
  actionData?: Record<string, any>;
  actionParams?: any;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
}

export interface AppNotification {
  id?: string;
  notificationId: string;
  userId?: string;
  type: string;
  title: string;
  message: string;
  previewMessage?: string;
  detailedMessage?: string;
  category?: NotificationCategory | string;
  subcategory?: string;
  priority?: NotificationPriority;
  senderName?: string;
  department?: string;
  issuingAuthority?: string;
  createdAt: string;
  timestamp?: string;
  expiresAt?: string;
  read: boolean;
  deliveryStatus?: 'sent' | 'delivered' | 'read';
  language?: 'en' | 'bn';
  icon?: string;
  imageUrl?: string;
  attachmentUrl?: string;
  sourceUrl?: string;
  referenceId?: string;
  currentStatus?: string;
  previousStatus?: string;
  actionRequired?: boolean | string;
  primaryAction?: NotificationAction;
  secondaryAction?: NotificationAction;
  deepLink?: string;
  timeline?: NotificationTimelineEvent[];
  contactInfo?: {
    phone?: string;
    email?: string;
    address?: string;
  };
  actionType?: string;
  actionData?: Record<string, any>;
  actionView?: ViewType;
  actionParams?: any;
  actorUid?: string;
  actorName?: string;
  entityId?: string;
  entityType?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderUid?: string;
  senderName: string;
  recipientId?: string;
  recipientUserId?: string;
  text: string;
  timestamp: string;
  createdAt?: string;
  isMe: boolean;
}

export interface WorkerFilterState {
  category: string;
  distance: 'Any' | '< 2 km' | '< 5 km' | '< 10 km';
  availableNowOnly: boolean;
  availableTodayOnly: boolean;
  minRating: number;
}

export type ExplorePlaceCategory =
  | 'All'
  | 'Healthcare'
  | 'Heritage & Tourism'
  | 'Commercial & Markets'
  | 'Transport'
  | 'Education & Civic'
  | 'Fuel & Utilities';

export interface ExplorePlaceItem {
  id: string;
  placeId: string; // Official Google Place ID (e.g., ChIJ...)
  name: string;
  category: ExplorePlaceCategory;
  subcategory: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  rating: number;
  userRatingCount: number;
  googleMapsUri: string;
  photoResourceName?: string;
  photoUrl?: string | null;
  photoAttribution?: string;
  openStatus?: string;
  phone?: string;
  description?: string;
  features?: string[];
  distanceKm?: number;
  distanceText?: string;
  thumbnailPhotos?: string[];
  userUploadedPhotos?: string[];
}

export type ShopCategory =
  | 'All'
  | 'Grocery / Kirana'
  | 'Grocery'
  | 'Grocery & Departmental'
  | 'Pharmacy'
  | 'Pharmacy & Medical'
  | 'Clothing & Fashion'
  | 'Clothing'
  | 'Clothing & Garments'
  | 'Electronics'
  | 'Electronics & Mobile'
  | 'Mobile & Accessories'
  | 'Computer & Accessories'
  | 'Hardware'
  | 'Hardware & Electricals'
  | 'Stationery & Books'
  | 'Books & Stationery'
  | 'Bakery'
  | 'Sweets & Snacks'
  | 'Bakery & Sweets'
  | 'Restaurant / Food'
  | 'Fruits & Vegetables'
  | 'Meat / Fish'
  | 'Fresh Meat & Fish'
  | 'Beauty & Cosmetics'
  | 'Footwear'
  | 'Jewellery & Accessories'
  | 'Home & Kitchen'
  | 'Furniture'
  | 'Automobile / Spare Parts'
  | 'Gifts & Toys'
  | 'Dairy'
  | 'Dairy & Milk'
  | 'Personal Care'
  | 'Personal Care & Salon'
  | 'Drinking Water & Water Jar Suppliers'
  | 'Local Haats & Markets'
  | 'Other';

export interface Shop {
  id: string;
  source?: 'myjpg' | 'user_submitted' | 'openstreetmap';
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  phone?: string;
  ownerEmail?: string;
  whatsappNumber?: string;
  name: string;
  nameBn?: string;
  nameBengali?: string;
  category: ShopCategory | string;
  categories?: string[];
  subcategories?: string[];
  description: string;
  locality: string;
  address: string;
  landmark?: string;
  pincode: string;
  lat: number;
  lng: number;
  distanceKm?: number;
  distanceText?: string;
  distance?: string;
  openingTime?: string;
  closingTime?: string;
  openingHours?: { open: string; close: string; weeklyOff?: string };
  weeklyOff?: string;
  homeDelivery?: boolean;
  deliveryAvailable?: boolean;
  minOrderAmount?: number;
  freeDeliveryAbove?: number;
  deliveryRadiusKm?: number;
  paymentMethods: string[];
  upiId?: string;
  photoUrl?: string;
  insidePhotoUrl?: string;
  logoUrl?: string;
  isVerified: boolean;
  status: 'pending' | 'verified' | 'rejected' | 'suspended';
  photos?: string[];
  featured?: boolean;
  isFeatured?: boolean;
  isOpen?: boolean;
  rating: number;
  reviewCount: number;
  subscriptionPlan: 'free' | 'monthly' | 'yearly';
  subscriptionExpiresAt?: string;
  qrCodeDeepLink?: string;
  totalViews?: number;
  inquiryClicks?: number;
  analytics?: { views?: number; callClicks?: number; whatsappClicks?: number; directionsClicks?: number };
  createdAt: string;
  updatedAt: string;
  productCount?: number;
  subscription?: ShopSubscription;
}

export interface ShopSubscription {
  plan: 'free' | 'monthly' | 'yearly';
  status: 'trial' | 'active' | 'expired' | 'cancelled' | 'payment_failed';
  trialStartedAt?: string;
  trialEndsAt?: string;
  subscriptionStartedAt?: string;
  subscriptionEndsAt?: string;
  billingCycle?: 'monthly' | 'yearly';
  paymentStatus?: 'pending' | 'completed' | 'failed';
  razorpayCustomerId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  lastPaymentAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  shopId?: string;
  category: string;
  subject: string;
  description: string;
  status: 'Open' | 'In Review' | 'Resolved' | 'Closed';
  createdAt: string;
  updatedAt: string;
}


export type RestaurantCategory =
  | 'Restaurants'
  | 'Cafés & Coffee Shops'
  | 'Dhaba'
  | 'Bakeries'
  | 'Sweets & Mishti Shops'
  | 'Street Food'
  | 'Fast Food'
  | 'Hotels & Dining'
  | 'Ice Cream & Desserts'
  | 'Tea & Snacks'
  | 'Biryani & Rolls'
  | 'Chinese & Momos'
  | 'Home Kitchens'
  | 'Tiffin Services'
  | 'Home Bakers'
  | 'Catering Services'
  | 'Takeaway & Delivery'
  // Legacy compatibility values
  | 'Cafe'
  | 'Restaurant'
  | 'Bakery & Sweets'
  | 'Cloud Kitchen'
  | 'Other';

export interface RestaurantFacilities {
  dineIn?: boolean;
  takeaway?: boolean;
  delivery?: boolean;
  parking?: boolean;
  ac?: boolean;
  outdoorSeating?: boolean;
  vegOptions?: boolean;
}

export interface Restaurant {
  types?: string[];
  primaryType?: string;
  businessStatus?: string;
  id: string;
  placeId?: string;
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  phone?: string;
  ownerEmail?: string;
  whatsappNumber?: string;
  website?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  googleMapsUri?: string;
  name: string;
  nameBn?: string;
  nameBengali?: string;
  category: RestaurantCategory | string;
  categories?: string[];
  cuisineTypes: string[];
  subcategories?: string[];
  description: string;
  locality: string;
  address: string;
  landmark?: string;
  pincode: string;
  lat: number;
  lng: number;
  distanceKm?: number;
  distanceText?: string;
  distance?: number;
  openingTime?: string;
  closingTime?: string;
  openingHours?: { open: string; close: string; weeklyOff?: string; weekdayDescriptions?: string[] };
  weeklyOff?: string;
  homeDelivery?: boolean;
  deliveryAvailable?: boolean;
  minOrderAmount?: number;
  freeDeliveryAbove?: number;
  deliveryRadiusKm?: number;
  priceLevel?: number;
  priceRangeText?: string;
  facilities?: RestaurantFacilities;
  paymentMethods: string[];
  upiId?: string;
  photoUrl?: string;
  photoRef?: string;
  insidePhotoUrl?: string;
  logoUrl?: string;
  menuPhotoUrl?: string;
  menuImages?: string[];
  menuPdfUrl?: string;
  specialOffer?: string;
  isVerified: boolean;
  status: 'pending' | 'verified' | 'rejected' | 'suspended' | 'closed';
  verificationStatus?: 'verified' | 'pending' | 'needs_review';
  source?: 'myjpg' | 'google_places' | 'gemini_search' | 'user_submitted' | 'openstreetmap';
  sourceAttribution?: string;
  lastVerifiedAt?: string;
  claimStatus?: 'unclaimed' | 'pending' | 'claimed';
  claimedByUid?: string;
  photos?: string[];
  featured?: boolean;
  isFeatured?: boolean;
  isOpen?: boolean;
  isClosed?: boolean;
  rating: number;
  reviewCount: number;
  subscriptionPlan: 'free' | 'monthly' | 'yearly';
  subscriptionExpiresAt?: string;
  analytics?: { views?: number; callClicks?: number; whatsappClicks?: number; directionsClicks?: number };
  createdAt: string;
  updatedAt: string;
  menuItemCount?: number;
  menuItems?: MenuItem[];
  subscription?: ShopSubscription;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  ownerId: string;
  name: string;
  nameBn?: string;
  nameBengali?: string;
  category: string;
  price: number;
  discountPrice?: number;
  isVeg: boolean;
  isEgg: boolean;
  inStock: boolean;
  unit?: string;
  photoUrl?: string;
  description?: string;
  needsOwnerConfirmation?: boolean;
  source?: 'owner' | 'menu_image' | 'menu_pdf' | 'verified_web';
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  shopId: string;
  ownerId: string;
  name: string;
  nameBn?: string;
  nameBengali?: string;
  category: string;
  price: number;
  discountPrice?: number;
  unit: string; // 'kg', 'g', 'pc', 'packet', 'liter', 'ml', etc.
  inStock: boolean;
  photoUrl?: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingListItem {
  id: string;
  name: string;
  quantity?: string;
  checked: boolean;
}

export interface MatchedShopResult {
  shop: Shop;
  matchedCount: number;
  totalItems: number;
  matchedProducts: Product[];
  missingItems: string[];
  distanceKm: number;
  distanceText: string;
}

export interface MerchantSubscription {
  planId: 'free' | 'monthly' | 'yearly';
  name: string;
  nameBn: string;
  price: number;
  durationMonths: number;
  features: string[];
  isPopular?: boolean;
}


// --- CITY SERVICES: TRANSPORT, COURIER & EDUCATION ---

export type TransportType = 'bus' | 'train' | 'local_auto' | 'toto' | 'toto_pool';

export interface TransportStop {
  id: string;
  name: string;
  nameBn?: string;
  locality: string;
  lat: number;
  lng: number;
}

export interface TransportRoute {
  id: string;
  type: TransportType;
  name: string;
  nameBn?: string;
  operator: string; // e.g., "NBSTC", "Indian Railways", "Local Auto Union"
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  fare?: number;
  daysOfOperation: string[]; // ['Mon', 'Tue', ...]
  intermediateStops: string[];
  source: string; // e.g., "Official NBSTC Timetable 2026"
  lastUpdated: string;
  isDirect: boolean;
}

export interface CourierService {
  id: string;
  ownerId?: string;
  name: string;
  category: string; // 'Courier Office' | 'Parcel Service' | 'Logistics' | 'Express Delivery'
  address: string;
  locality: string;
  pincode: string;
  lat: number;
  lng: number;
  phone: string;
  servicesOffered: string[]; // ['Home Pickup', 'Document Delivery', 'Express', 'Local', 'National']
  openingHours: string;
  isOpenNow?: boolean;
  websiteUrl?: string;
  trackingUrlTemplate?: string;
  photoUrl?: string;
  rating?: number;
  reviewCount?: number;
  isVerified: boolean;
  createdAt: string;
}

export interface Course {
  id: string;
  institutionId: string;
  name: string;
  nameBn?: string;
  category: string; // 'Science', 'Arts', 'Computer', 'Vocational', 'Language', 'Coaching'
  duration: string;
  fees?: string;
  description?: string;
}

export interface AdmissionNotice {
  id: string;
  institutionId: string;
  title: string;
  titleBn?: string;
  deadline?: string;
  description: string;
  officialUrl?: string;
  publishedAt: string;
}

export interface EducationalInstitution {
  id: string;
  ownerId?: string;
  name: string;
  nameBn?: string;
  category: 'School' | 'College' | 'University' | 'Coaching' | 'Tuition' | 'Computer Training' | 'Vocational' | 'Competitive Exams' | 'Library' | 'Language Learning' | 'Skill Development';
  address: string;
  locality: string;
  pincode: string;
  lat: number;
  lng: number;
  phone: string;
  email?: string;
  websiteUrl?: string;
  openingHours: string;
  overview: string;
  facilities: string[];
  photos: string[];
  courses: Course[];
  notices: AdmissionNotice[];
  rating?: number;
  reviewCount?: number;
  isVerified: boolean;
  createdAt: string;
  // New fields
  establishedYear?: number;
  schoolLevel?: 'Primary' | 'Secondary' | 'Higher Secondary' | 'Other';
  board?: 'WB Board' | 'CBSE' | 'ICSE' | 'Other';
  classes?: string;
  medium?: 'Bengali' | 'English' | 'Hindi' | 'Mixed';
  standardTiming?: string;
  subjects?: string[];
}

export interface DurgaPandalItem {
  id: string;
  name: string;
  nameBn?: string;
  committee: string;
  committeeBn?: string;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  season: string;
  isCurrentSeason: boolean;
  category: 'Theme Pandal' | 'Traditional Sabaki' | 'Eco-Friendly' | 'Lighting & Illumination' | 'Heritage';
  themeName?: string;
  description: string;
  photos: string[];
  photoAttributions?: string[];
  primaryPhoto: string;
  pujaDates?: string;
  timings?: string;
  specialAttractions?: string[];
  badge?: 'Top Pick' | 'Popular' | 'Nearby' | 'Featured' | 'Traditional';
  verificationStatus: 'verified' | 'pending' | 'rejected';
  verifiedBy?: string;
  organizerContact?: {
    name?: string;
    phone?: string;
    email?: string;
  };
  submittedByUid?: string;
  popularityScore?: number;
  rating?: number;
  ratingCount?: number;
  createdAt: string;
  updatedAt?: string;
  distanceKm?: number;
  distanceText?: string;
}

export interface PandalReport {
  id: string;
  pandalId: string;
  pandalName: string;
  reportedByUid?: string;
  issueType: 'wrong_location' | 'outdated_info' | 'incorrect_photo' | 'duplicate' | 'other';
  description: string;
  createdAt: string;
  status: 'pending' | 'resolved';
}

export interface PlacePhotoSubmission {
  id: string;
  placeId: string;
  placeName: string;
  category: string;
  imageUrl: string;
  uploaderName: string;
  /** Private auth data is intentionally never copied into public photo submissions. */
  uploaderEmail?: string;
  timestamp: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface PandalReview {
  id: string;
  pandalId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  rating: number; // 1 to 5
  reviewText: string;
  visitDate?: string;
  createdAt: string;
  updatedAt?: string;
  isEdited?: boolean;
}

export * from './community';


