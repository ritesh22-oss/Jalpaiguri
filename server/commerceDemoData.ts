import type { CommerceProduct, CommerceStore, PartnerProfile } from '../src/types/commerce';

export const DEMO_GROCERY_STORE_ID = 'demo_grocery_kadamtala';
export const DEMO_BAKERY_STORE_ID = 'demo_bakery_kadamtala';

export const DEMO_STORES: CommerceStore[] = [
  {
    id: DEMO_GROCERY_STORE_ID,
    name: 'MYJPG SuperMart',
    nameBengali: 'মাইজেপিজি ডেমো গ্রোসারি',
    module: 'shop',
    category: 'Grocery and supermarket',
    environmentType: 'grocery',
    locality: 'Kadamtala',
    address: 'Staging Reference, Kadamtala, Jalpaiguri',
    pin: '735101',
    coordinates: { lat: 26.5218, lng: 88.7242 },
    hoursLabel: '7:30 AM – 10:00 PM (Staging Demo)',
    isOpen: true,
    isApproved: true,
    isDemo: true,
    supports3D: true,
    deliveryEnabled: true,
    freeDeliveryThresholdPaise: 29900,
    estimatedDeliveryMinutes: '20–30 min',
    description: 'Isolated staging demonstration grocery store showcasing interactive 3D shelf browsing. Not a live commercial merchant.',
    shelves: [
      { id: 'rice-atta', storeId: DEMO_GROCERY_STORE_ID, label: 'Rice & Atta', labelBn: 'চাল ও আটা', order: 0, color: '#0284C7' },
      { id: 'dal-pulses', storeId: DEMO_GROCERY_STORE_ID, label: 'Dal & Pulses', labelBn: 'ডাল', order: 1, color: '#D97706' },
      { id: 'oils-ghee', storeId: DEMO_GROCERY_STORE_ID, label: 'Cooking Oil', labelBn: 'তেল ও ঘি', order: 2, color: '#CA8A04' },
      { id: 'spices', storeId: DEMO_GROCERY_STORE_ID, label: 'Spices & Essentials', labelBn: 'মশলা', order: 3, color: '#DC2626' },
      { id: 'snacks', storeId: DEMO_GROCERY_STORE_ID, label: 'Biscuits & Snacks', labelBn: 'বিস্কুট ও স্ন্যাকস', order: 4, color: '#EA580C' },
      { id: 'beverages', storeId: DEMO_GROCERY_STORE_ID, label: 'Beverages & Dairy', labelBn: 'পানীয়', order: 5, color: '#0D9488' },
      { id: 'household', storeId: DEMO_GROCERY_STORE_ID, label: 'Household', labelBn: 'ঘরোয়া সামগ্রী', order: 6, color: '#4F46E5' },
    ],
  },
  {
    id: DEMO_BAKERY_STORE_ID,
    name: 'MYJPG Café & Bakery',
    nameBengali: 'মাইজেপিজি ডেমো বেকারি',
    module: 'food',
    category: 'Café and bakery',
    environmentType: 'bakery',
    locality: 'Kadamtala',
    address: 'Staging Reference, Kadamtala, Jalpaiguri',
    pin: '735101',
    coordinates: { lat: 26.5205, lng: 88.7261 },
    hoursLabel: '8:30 AM – 9:30 PM (Staging Demo)',
    isOpen: true,
    isApproved: true,
    isDemo: true,
    supports3D: true,
    supportsGlassCounter: true,
    deliveryEnabled: true,
    freeDeliveryThresholdPaise: 29900,
    estimatedDeliveryMinutes: '25–35 min',
    description: 'Isolated staging demonstration bakery showcasing an interactive 3D glass display counter and cake customization.',
    shelves: [
      { id: 'cakes', storeId: DEMO_BAKERY_STORE_ID, label: 'Celebration Cakes', labelBn: 'কেক', order: 0, color: '#B45309' },
      { id: 'pastries', storeId: DEMO_BAKERY_STORE_ID, label: 'Pastries & Tarts', labelBn: 'পেস্ট্রি', order: 1, color: '#9D174D' },
      { id: 'bread-sweets', storeId: DEMO_BAKERY_STORE_ID, label: 'Café Menu', labelBn: 'ক্যাফে মেনু', order: 2, color: '#C2410C' },
    ],
  },
];

type ProductSeed = [id: string, name: string, unit: string, rupees: number, stock: number, packaging: CommerceProduct['packagingType'], color: string];

const grocery: Record<string, ProductSeed[]> = {
  'rice-atta': [
    ['rice-1kg', 'Rice', '1 kg', 65, 50, 'pouch', '#2563EB'],
    ['rice-5kg', 'Rice', '5 kg', 310, 20, 'pouch', '#1D4ED8'],
    ['atta-1kg', 'Atta', '1 kg', 48, 40, 'pouch', '#B45309'],
    ['atta-5kg', 'Atta', '5 kg', 225, 20, 'pouch', '#92400E'],
  ],
  'dal-pulses': [
    ['masoor', 'Masoor Dal', '500 g', 65, 30, 'pouch', '#C2410C'],
    ['moong', 'Moong Dal', '500 g', 75, 30, 'pouch', '#3F6212'],
    ['toor', 'Toor Dal', '1 kg', 150, 25, 'pouch', '#A16207'],
  ],
  'oils-ghee': [
    ['mustard-oil', 'Mustard Oil', '1 L', 155, 25, 'bottle', '#92400E'],
    ['sunflower-oil', 'Sunflower Oil', '1 L', 140, 25, 'bottle', '#CA8A04'],
  ],
  spices: [
    ['sugar', 'Sugar', '1 kg', 48, 40, 'pouch', '#475569'],
    ['salt', 'Salt', '1 kg', 25, 40, 'pouch', '#0369A1'],
    ['turmeric', 'Turmeric Powder', '100 g', 35, 30, 'box', '#D97706'],
  ],
  snacks: [
    ['biscuits', 'Biscuits', '1 pack', 20, 60, 'box', '#BE123C'],
    ['chips', 'Potato Chips', '1 pack', 20, 50, 'pouch', '#CA8A04'],
    ['chocolate', 'Chocolate', '1 pack', 40, 35, 'box', '#581C87'],
  ],
  beverages: [
    ['milk', 'Milk', '500 ml', 30, 20, 'carton', '#0369A1'],
    ['bread', 'Bread', '1 pack', 40, 20, 'bread', '#B45309'],
    ['tea', 'Tea', '250 g', 120, 25, 'box', '#166534'],
  ],
  household: [
    ['detergent', 'Detergent', '1 kg', 110, 20, 'pouch', '#C2410C'],
    ['soap', 'Soap', '1 piece', 35, 40, 'box', '#0F766E'],
  ],
};

const bakery: Record<string, ProductSeed[]> = {
  cakes: [
    ['chocolate-cake', 'Chocolate Cake', '500 g', 350, 12, 'cake', '#542A1D'],
    ['black-forest-cake', 'Black Forest Cake', '500 g', 400, 12, 'cake', '#3E1E18'],
    ['butterscotch-cake', 'Butterscotch Cake', '500 g', 380, 12, 'cake', '#B77942'],
    ['vanilla-cake', 'Vanilla Cake', '500 g', 300, 12, 'cake', '#F0D6A7'],
  ],
  pastries: [
    ['chocolate-pastry', 'Chocolate Pastry', '1 piece', 65, 24, 'pastry', '#78350F'],
    ['black-forest-pastry', 'Black Forest Pastry', '1 piece', 75, 24, 'pastry', '#4D211D'],
    ['brownie', 'Brownie', '1 piece', 80, 24, 'pastry', '#522718'],
    ['cupcake', 'Cupcake', '1 piece', 50, 24, 'pastry', '#E894A5'],
    ['veg-puff', 'Veg Puff', '1 piece', 35, 24, 'pastry', '#C89152'],
  ],
  'bread-sweets': [
    ['paneer-sandwich', 'Paneer Sandwich', '1 serving', 90, 24, 'box', '#C39852'],
    ['veg-burger', 'Veg Burger', '1 serving', 99, 24, 'box', '#A57239'],
    ['french-fries', 'French Fries', '1 serving', 79, 24, 'carton', '#A82C26'],
    ['hot-coffee', 'Hot Coffee', '1 cup', 70, 24, 'bottle', '#824C2D'],
    ['cold-coffee', 'Cold Coffee', '1 glass', 110, 24, 'bottle', '#9D6241'],
    ['chocolate-shake', 'Chocolate Shake', '1 glass', 130, 24, 'bottle', '#6F3523'],
  ],
};

export const DEMO_PRODUCTS: CommerceProduct[] = DEMO_STORES.flatMap(store =>
  store.shelves.flatMap(shelf => (store.module === 'shop' ? grocery : bakery)[shelf.id].map(
    ([id, name, weightOrUnit, rupees, stock, packagingType, primaryColor], index): CommerceProduct => ({
      id: `${store.module === 'shop' ? 'dg' : 'db'}-${id}`,
      storeId: store.id, name, brand: store.name, category: shelf.label,
      shelfId: shelf.id, shelfSlot: index % 3, shelfLevel: Math.floor(index / 3),
      description: `${name} · ${weightOrUnit} · Fictional demo inventory`,
      weightOrUnit, packagingType, primaryColor, accentColor: '#FDE9C4',
      dimensions: packagingType === 'cake' ? { widthCm: 20, heightCm: 12, depthCm: 20 } :
        packagingType === 'bottle' ? { widthCm: 8, heightCm: 24, depthCm: 8 } :
          { widthCm: 16, heightCm: shelf.id === 'pastries' ? 10 : 22, depthCm: 10 },
      pricePaise: rupees * 100, stock, maxQtyPerOrder: packagingType === 'cake' ? 4 : 10,
      gstRateBps: 500, taxInclusive: true, available: true, isDemo: true, updatedAt: '',
      ...(packagingType === 'cake' ? { customizations: [
        { id: 'size', label: 'Cake size', type: 'single', required: true, options: [
          { id: '500g', label: '500 g', priceDeltaPaise: 0 },
          { id: '1kg', label: '1 kg', priceDeltaPaise: rupees * 85 },
        ] },
        { id: 'filling', label: 'Filling', type: 'single', required: true, options: [
          { id: 'classic', label: 'Classic', priceDeltaPaise: 0 },
          { id: 'chocolate', label: 'Chocolate ganache', priceDeltaPaise: 4000 },
        ] },
        { id: 'message', label: 'Message on cake', type: 'text', required: false, maxLength: 32 },
      ] } : {}),
    })
  ))
);

export const DEMO_PARTNER_PROFILE: Omit<PartnerProfile, 'userId' | 'updatedAt'> = {
  fullName: 'MYJPG Test Rider', dob: '1999-05-14', locality: 'Kadamtala', address: 'Staging only',
  mobileVerified: false, emailVerified: true, identityMethod: 'in_person_admin',
  identityStatus: 'verified', kinds: ['delivery'], vehicleType: 'scooter',
  payoutAccountVerified: false, availableForWork: true,
  approvalStatus: 'verified', completedJobs: 0, todayJobs: 0, isDemo: true,
};
