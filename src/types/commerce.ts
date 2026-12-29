export type CommerceModule = 'shop' | 'food' | 'services' | 'earn';

export type StoreEnvironmentType =
  | 'grocery'
  | 'bakery'
  | 'pharmacy'
  | 'clothing'
  | 'electronics'
  | 'stationery'
  | 'cosmetics'
  | 'restaurant';

export type ProductPackagingType =
  | 'box'
  | 'pouch'
  | 'bottle'
  | 'carton'
  | 'jar'
  | 'cake'
  | 'pastry'
  | 'bread'
  | 'device'
  | 'garment'
  | 'notebook';

export type ProductVisualFamily =
  | 'flexible_bag' | 'standup_pouch' | 'transparent_pulse_bag' | 'spice_sachet'
  | 'carton' | 'milk_carton' | 'oil_bottle' | 'bottle' | 'jar' | 'can'
  | 'snack_bag' | 'chocolate_bar' | 'egg_tray' | 'fruit' | 'vegetable'
  | 'pen' | 'pencil' | 'notebook' | 'spiral_notebook' | 'eraser' | 'sharpener'
  | 'geometry_box' | 'ruler' | 'pencil_case' | 'calculator' | 'soap_bar'
  | 'toothpaste_tube' | 'cleaning_bottle' | 'electronics_accessory'
  | 'plate_meal' | 'bowl_meal' | 'coffee_cup' | 'drinking_glass' | 'food_tray'
  | 'cake' | 'pastry' | 'bread' | 'sandwich' | 'burger' | 'generic_pack';

export interface ProductDimensions {
  widthCm: number;
  heightCm: number;
  depthCm: number;
}

export interface ProductCustomizationOption {
  id: string;
  label: string;
  labelBn?: string;
  priceDeltaPaise: number;
}

export interface ProductCustomizationGroup {
  id: string;
  label: string;
  labelBn?: string;
  required: boolean;
  type: 'single' | 'text';
  maxLength?: number;
  options?: ProductCustomizationOption[];
}

export interface CommerceProduct {
  id: string;
  storeId: string;
  sku?: string;
  barcode?: string;
  name: string;
  nameBengali?: string;
  categoryId?: string;
  subcategoryId?: string;
  productType?: string;
  brand?: string;
  category: string;
  shelfId: string;
  shelfSlot: number; // 0-indexed position on shelf
  shelfLevel: number; // 0 bottom, 1 mid, 2 top
  description: string;
  weightOrUnit: string;
  packagingType: ProductPackagingType;
  dimensions: ProductDimensions;
  primaryColor: string;
  accentColor: string;
  photoUrl?: string;
  modelUrl?: string; // Optional approved GLB/glTF asset
  modelFamily?: ProductVisualFamily;
  thumbnailUrl?: string;
  primaryImageUrl?: string;
  imageUrls?: string[];
  assetSource?: 'merchant' | 'approved_catalogue' | 'generated_representative' | 'none';
  assetLicense?: string;
  isRepresentativeImage?: boolean;
  pricePaise: number; // Authoritative price in integer paise
  mrpPaise?: number;
  gstRateBps: number; // Basis points (e.g. 500 = 5%, 1200 = 12%, 1800 = 18%, 0 = exempt)
  taxInclusive: boolean;
  stock: number;
  maxQtyPerOrder: number;
  available: boolean;
  isVeg?: boolean;
  isRegulated?: boolean; // Pharmacy/prescription-only items cannot be purchased without licensed workflow
  requiresPrescription?: boolean;
  allergens?: string[];
  prepTimeMinutes?: number;
  customizations?: ProductCustomizationGroup[];
  isDemo?: boolean;
  publicListing?: boolean;
  updatedAt: string;
}

export interface StoreShelf {
  id: string;
  storeId: string;
  label: string;
  labelBn: string;
  order: number;
  color: string;
  description?: string;
}

export interface CommerceStore {
  id: string;
  ownerId?: string;
  name: string;
  nameBengali?: string;
  module: 'shop' | 'food';
  category: string;
  environmentType: StoreEnvironmentType;
  locality: string;
  address: string;
  pin: string;
  coordinates: { lat: number; lng: number };
  hoursLabel: string;
  isOpen: boolean;
  isApproved: boolean;
  isDemo?: boolean;
  publicListing?: boolean;
  merchantType?: 'demo' | 'registered';
  publicationStatus?: 'published' | 'hidden';
  operationalStatus?: 'open' | 'closed';
  catalogVersion?: number;
  supports3D: boolean;
  supportsGlassCounter?: boolean;
  deliveryEnabled: boolean;
  freeDeliveryThresholdPaise?: number; // Optional merchant override
  estimatedDeliveryMinutes: string; // e.g. "20–30 min"
  rating?: number; // Only genuine ratings, never fabricated
  reviewCount?: number;
  description: string;
  shelves: StoreShelf[];
  fssaiLicense?: string;
  gstinConfigured?: boolean;
}

export interface SelectedCustomization {
  groupId: string;
  optionId?: string;
  label: string;
  textValue?: string;
  priceDeltaPaise: number;
}

export interface CartItem {
  productId: string;
  storeId: string;
  name: string;
  nameBengali?: string;
  brand?: string;
  weightOrUnit: string;
  unitPricePaise: number;
  gstRateBps: number;
  taxInclusive: boolean;
  quantity: number;
  maxQtyPerOrder: number;
  stock: number;
  photoUrl?: string;
  primaryColor: string;
  accentColor: string;
  packagingType: ProductPackagingType;
  customizations?: SelectedCustomization[];
  customizationKey: string;
}

export interface MerchantCart {
  storeId: string;
  storeName: string;
  storeNameBengali?: string;
  environmentType: StoreEnvironmentType;
  isDemo?: boolean;
  items: CartItem[];
  updatedAt: number;
}

export interface PricingConfig {
  standardDeliveryPaise: number; // default 3000 (₹30)
  platformFeePaise: number; // default 1000 (₹10)
  freeDeliveryThresholdPaise: number; // default 29900 (₹299)
  partnerBasePayoutPaise: number; // Never waived even when customer delivery is free
  discountPaise?: number;
  freeDeliveryFundedBy?: 'none' | 'merchant_promo' | 'myjpg_subsidy';
}

export interface MarketplaceConfig {
  configVersion: number;
  source: 'firestore' | 'defaults' | 'bundled';
  shopsAvailable: boolean;
  foodCafesAvailable: boolean;
  demoBusinessesEnabled: boolean;
  demoOrderingAvailable: boolean;
  realOrderingAvailable: boolean;
  pricing: Pick<PricingConfig, 'platformFeePaise' | 'standardDeliveryPaise' | 'freeDeliveryThresholdPaise'>;
  paymentMethods: {
    cashOnDelivery: boolean;
    razorpayTest: boolean;
  };
  supportedPaymentMethods: Array<'cod' | 'razorpay_test'>;
}

export const DEFAULT_MARKETPLACE_CONFIG: MarketplaceConfig = {
  configVersion: 1,
  source: 'defaults',
  shopsAvailable: true,
  foodCafesAvailable: true,
  demoBusinessesEnabled: false,
  demoOrderingAvailable: false,
  realOrderingAvailable: false,
  pricing: {
    platformFeePaise: 1000,
    standardDeliveryPaise: 3000,
    freeDeliveryThresholdPaise: 29900,
  },
  paymentMethods: { cashOnDelivery: false, razorpayTest: false },
  supportedPaymentMethods: [],
};

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  standardDeliveryPaise: 3000,
  platformFeePaise: 1000,
  freeDeliveryThresholdPaise: 29900,
  partnerBasePayoutPaise: 5000,
  freeDeliveryFundedBy: 'none',
};

export interface BillBreakdown {
  subtotalPaise: number;
  discountPaise: number;
  deliveryChargePaise: number;
  deliveryWaived: boolean;
  deliveryWaivedReason: 'none' | 'merchant_promo' | 'myjpg_subsidy';
  amountToFreeDeliveryPaise: number;
  freeDeliveryThresholdPaise: number;
  freeDeliveryProgressPct: number;
  platformFeePaise: number;
  includedGstPaise: number;
  additionalGstPaise: number;
  totalGstPaise: number;
  totalPayablePaise: number;
  partnerPayoutPaise: number;
  allTaxInclusive: boolean;
}

export type OrderPaymentMethod = 'pay_now' | 'cod';
export type OrderPaymentStatus = 'pending' | 'paid' | 'cod_pending' | 'cod_collected' | 'failed' | 'refunded';

export type OrderStatus =
  | 'order_placed'
  | 'merchant_accepted'
  | 'preparing_order'
  | 'searching_for_partner'
  | 'partner_assigned'
  | 'partner_arrived_at_shop'
  | 'pickup_verified'
  | 'out_for_delivery'
  | 'delivery_verification'
  | 'delivered'
  | 'cancelled'
  | 'exception';

export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  order_placed: ['merchant_accepted', 'cancelled', 'exception'],
  merchant_accepted: ['preparing_order', 'searching_for_partner', 'cancelled', 'exception'],
  preparing_order: ['searching_for_partner', 'cancelled', 'exception'],
  searching_for_partner: ['partner_assigned', 'cancelled', 'exception'],
  partner_assigned: ['partner_arrived_at_shop', 'cancelled', 'exception'],
  partner_arrived_at_shop: ['pickup_verified', 'cancelled', 'exception'],
  pickup_verified: ['out_for_delivery', 'exception'],
  out_for_delivery: ['delivery_verification', 'exception'],
  delivery_verification: ['delivered', 'exception'],
  delivered: [],
  cancelled: [],
  exception: ['cancelled', 'delivered'],
};

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  storeId: string;
  storeName: string;
  storeLocality: string;
  storeCoordinates: { lat: number; lng: number };
  deliveryAddress: {
    label: string;
    fullAddress: string;
    locality: string;
    lat?: number;
    lng?: number;
  };
  items: CartItem[];
  bill: BillBreakdown;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: OrderStatus;
  statusHistory: Array<{ status: OrderStatus; at: string; note?: string }>;
  pickupPin?: string; // Visible to the authorized demo merchant during handoff.
  pickupPinHash?: string;
  deliveryPin?: string; // Visible ONLY to owning customer, never to unassigned applicants
  deliveryPinHash?: string;
  deliveryPinAttempts: number;
  assignedPartner?: {
    partnerId: string;
    name: string;
    photoUrl?: string;
    vehicleType: DeliveryVehicleType;
    phoneMasked?: string;
    lastLat?: number;
    lastLng?: number;
    lastLocationAt?: string;
  };
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DeliveryVehicleType = 'walking' | 'bicycle' | 'scooter' | 'motorcycle' | 'other';
export type PartnerKind = 'delivery' | 'service';
export type VerificationMethod = 'digilocker' | 'aadhaar_authorized' | 'pan_authorized' | 'in_person_admin';
export type PartnerVerificationStatus = 'not_started' | 'pending_review' | 'pending_provider' | 'verified' | 'rejected' | 'suspended' | 'deactivated';

export interface PartnerProfile {
  userId: string;
  fullName: string;
  dob: string;
  locality: string;
  address: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  selfieUrl?: string;
  mobileVerified: boolean;
  emailVerified: boolean;
  identityMethod: VerificationMethod;
  identityStatus: PartnerVerificationStatus;
  verificationNote?: string;
  kinds: PartnerKind[];
  vehicleType?: DeliveryVehicleType;
  drivingLicenceProvided?: boolean;
  serviceSkills?: string[];
  experienceYears?: number;
  workingHours?: string;
  payoutAccountMasked?: string; // e.g. "XXXX 4821 · IFSC SBIN0001234"
  payoutAccountVerified: boolean;
  availableForWork: boolean;
  approvalStatus: PartnerVerificationStatus;
  rating?: number;
  completedJobs: number;
  todayJobs: number;
  isDemo?: boolean;
  updatedAt: string;
}

export interface DeliveryOpportunity {
  id: string;
  orderId: string;
  storeId: string;
  storeName: string;
  pickupLocality: string;
  pickupDistanceKm: number;
  deliveryDistanceKm: number;
  estimatedPayoutPaise: number;
  packageNote?: string;
  isFragile?: boolean;
  expiresAt: string;
  status: 'open' | 'requested' | 'assigned' | 'expired';
  requestedByCurrentPartner?: boolean;
  isDemo?: boolean;
}

export type LedgerEntryType =
  | 'delivery_earning'
  | 'service_earning'
  | 'withdrawal_debit'
  | 'withdrawal_reversal'
  | 'cod_obligation'
  | 'adjustment';

export type LedgerEntryStatus =
  | 'pending_clearance'
  | 'available'
  | 'processing'
  | 'withdrawn'
  | 'failed'
  | 'reversed'
  | 'disputed';

export interface EarningsLedgerEntry {
  id: string;
  partnerId: string;
  orderId?: string;
  label: string;
  type: LedgerEntryType;
  amountPaise: number;
  status: LedgerEntryStatus;
  clearanceAt?: string; // ISO timestamp (deliveredAt + 15 min)
  referenceId?: string;
  createdAt: string;
}

export interface EarnDashboardSummary {
  partner: PartnerProfile | null;
  pendingPaise: number;
  availablePaise: number;
  processingPaise: number;
  withdrawnPaise: number;
  todayEarningsPaise: number;
  weeklyEarningsPaise: number;
  codObligationPaise: number;
  recentEntries: EarningsLedgerEntry[];
  opportunities: DeliveryOpportunity[];
  activeOrders?: Pick<OrderRecord, 'id' | 'status' | 'storeName' | 'deliveryAddress' | 'orderNumber'>[];
  payoutProviderConfigured: boolean;
  isDemoMode: boolean;
}

export interface ServiceJobQuote {
  id: string;
  jobId: string;
  workerId: string;
  workerName: string;
  inspectionFeePaise: number;
  estimatedTotalPaise: number;
  note: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface DisputeRecord {
  id: string;
  orderId: string;
  userId: string;
  category: 'missing_item' | 'wrong_item' | 'damaged' | 'late_delivery' | 'other';
  description: string;
  evidenceUrls: string[];
  status: 'open' | 'under_review' | 'refund_approved' | 'replacement_approved' | 'closed';
  createdAt: string;
}

export function mapCategoryToEnvironment(module: 'shop' | 'food', category: string): StoreEnvironmentType {
  const c = category.toLowerCase();
  if (module === 'food') {
    if (c.includes('baker') || c.includes('sweet') || c.includes('dessert') || c.includes('cake')) return 'bakery';
    return 'restaurant';
  }
  if (c.includes('grocer') || c.includes('fruit') || c.includes('veg') || c.includes('super')) return 'grocery';
  if (c.includes('med') || c.includes('pharm') || c.includes('health')) return 'pharmacy';
  if (c.includes('cloth') || c.includes('apparel') || c.includes('garment')) return 'clothing';
  if (c.includes('electr') || c.includes('mobile') || c.includes('phone')) return 'electronics';
  if (c.includes('book') || c.includes('station')) return 'stationery';
  if (c.includes('cosmet') || c.includes('beauty') || c.includes('skin')) return 'cosmetics';
  return 'grocery';
}
