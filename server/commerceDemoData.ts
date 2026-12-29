import type { CommerceProduct, CommerceStore, PartnerProfile } from '../src/types/commerce';

export const DEMO_GROCERY_STORE_ID = 'demo_grocery_kadamtala';
export const DEMO_STATIONERY_STORE_ID = 'demo_stationery_kadamtala';
export const DEMO_BAKERY_STORE_ID = 'demo_bakery_kadamtala';
export const DEMO_CAFE_STORE_ID = 'demo_cafe_kadamtala';

export const DEMO_STORES: CommerceStore[] = [
  {
    id: DEMO_GROCERY_STORE_ID,
    name: 'MYJPG Fresh Mart',
    nameBengali: 'মাইজেপিজি ফ্রেশ মার্ট',
    module: 'shop',
    category: 'Grocery and supermarket',
    environmentType: 'grocery',
    locality: 'Kadamtala',
    address: 'Demo location, Kadamtala, Jalpaiguri',
    pin: '735101',
    coordinates: { lat: 26.5218, lng: 88.7242 },
    hoursLabel: '7:30 AM – 10:00 PM (Demo)',
    isOpen: true,
    isApproved: true,
    isDemo: true,
    publicListing: true,
    merchantType: 'demo',
    publicationStatus: 'published',
    operationalStatus: 'open',
    catalogVersion: 1,
    supports3D: true,
    deliveryEnabled: true,
    freeDeliveryThresholdPaise: 29900,
    estimatedDeliveryMinutes: '20–30 min',
    description: 'Demo Store — Test Orders Only. Sample catalog and stock for MYJPG marketplace testing; this is not a registered merchant.',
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
    name: 'MYJPG Bakehouse',
    nameBengali: 'মাইজেপিজি ডেমো বেকারি',
    module: 'food',
    category: 'Café and bakery',
    environmentType: 'bakery',
    locality: 'Kadamtala',
    address: 'Demo location, Kadamtala, Jalpaiguri',
    pin: '735101',
    coordinates: { lat: 26.5205, lng: 88.7261 },
    hoursLabel: '8:30 AM – 9:30 PM (Demo)',
    isOpen: true,
    isApproved: true,
    isDemo: true,
    publicListing: true,
    merchantType: 'demo',
    publicationStatus: 'published',
    operationalStatus: 'open',
    catalogVersion: 1,
    supports3D: true,
    supportsGlassCounter: true,
    deliveryEnabled: true,
    freeDeliveryThresholdPaise: 29900,
    estimatedDeliveryMinutes: '25–35 min',
    description: 'Demo Store — Test Orders Only. Sample bakery items for marketplace testing; this is not a registered merchant.',
    shelves: [
      { id: 'cakes', storeId: DEMO_BAKERY_STORE_ID, label: 'Celebration Cakes', labelBn: 'কেক', order: 0, color: '#B45309' },
      { id: 'pastries', storeId: DEMO_BAKERY_STORE_ID, label: 'Pastries & Tarts', labelBn: 'পেস্ট্রি', order: 1, color: '#9D174D' },
      { id: 'bread-sweets', storeId: DEMO_BAKERY_STORE_ID, label: 'Café Menu', labelBn: 'ক্যাফে মেনু', order: 2, color: '#C2410C' },
    ],
  },
  {
    id: DEMO_STATIONERY_STORE_ID,
    name: 'MYJPG Stationery Hub',
    nameBengali: 'মাইজেপিজি স্টেশনারি হাব',
    module: 'shop',
    category: 'Books and stationery',
    environmentType: 'stationery',
    locality: 'Kadamtala',
    address: 'Demo location, Kadamtala, Jalpaiguri',
    pin: '735101',
    coordinates: { lat: 26.5231, lng: 88.7302 },
    hoursLabel: '9:00 AM – 8:00 PM (Demo)',
    isOpen: true, isApproved: true, isDemo: true, publicListing: true,
    merchantType: 'demo', publicationStatus: 'published', operationalStatus: 'open', catalogVersion: 1,
    supports3D: true, deliveryEnabled: true, freeDeliveryThresholdPaise: 29900,
    estimatedDeliveryMinutes: '25–35 min',
    description: 'Demo Store — Test Orders Only. Sample school and art supplies; this is not a registered merchant.',
    shelves: [
      { id: 'notebooks', storeId: DEMO_STATIONERY_STORE_ID, label: 'Notebooks & Paper', labelBn: 'খাতা ও কাগজ', order: 0, color: '#2563EB' },
      { id: 'writing', storeId: DEMO_STATIONERY_STORE_ID, label: 'Pens & Pencils', labelBn: 'কলম ও পেন্সিল', order: 1, color: '#7C3AED' },
      { id: 'school', storeId: DEMO_STATIONERY_STORE_ID, label: 'School Supplies', labelBn: 'স্কুল সামগ্রী', order: 2, color: '#059669' },
      { id: 'art', storeId: DEMO_STATIONERY_STORE_ID, label: 'Art Supplies', labelBn: 'শিল্প সামগ্রী', order: 3, color: '#DB2777' },
    ],
  },
  {
    id: DEMO_CAFE_STORE_ID,
    name: 'MYJPG Café & Kitchen',
    nameBengali: 'মাইজেপিজি ক্যাফে ও কিচেন',
    module: 'food',
    category: 'Café and restaurant',
    environmentType: 'restaurant',
    locality: 'Kadamtala',
    address: 'Demo location, Kadamtala, Jalpaiguri',
    pin: '735101',
    coordinates: { lat: 26.5189, lng: 88.7217 },
    hoursLabel: '10:00 AM – 10:00 PM (Demo)',
    isOpen: true, isApproved: true, isDemo: true, publicListing: true,
    merchantType: 'demo', publicationStatus: 'published', operationalStatus: 'open', catalogVersion: 1,
    supports3D: true, deliveryEnabled: true, freeDeliveryThresholdPaise: 29900,
    estimatedDeliveryMinutes: '30–40 min',
    description: 'Demo Store — Test Orders Only. Sample café menu for marketplace testing; this is not a registered merchant.',
    shelves: [
      { id: 'coffee', storeId: DEMO_CAFE_STORE_ID, label: 'Coffee & Cold Drinks', labelBn: 'কফি ও ঠান্ডা পানীয়', order: 0, color: '#78350F' },
      { id: 'tea', storeId: DEMO_CAFE_STORE_ID, label: 'Tea & Snacks', labelBn: 'চা ও স্ন্যাকস', order: 1, color: '#B45309' },
      { id: 'meals', storeId: DEMO_CAFE_STORE_ID, label: 'Meals & Combos', labelBn: 'খাবার ও কম্বো', order: 2, color: '#DC2626' },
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
    ['basmati-rice', 'Basmati Rice', '1 kg', 145, 18, 'pouch', '#0F766E'],
    ['flattened-rice', 'Flattened Rice', '500 g', 48, 25, 'pouch', '#B45309'],
    ['maida', 'Maida', '500 g', 30, 24, 'pouch', '#D6D3D1'],
    ['besan', 'Besan', '500 g', 65, 22, 'pouch', '#EAB308'],
    ['suji', 'Suji', '500 g', 35, 24, 'pouch', '#FDE68A'],
  ],
  'dal-pulses': [
    ['masoor', 'Masoor Dal', '500 g', 65, 30, 'pouch', '#C2410C'],
    ['moong', 'Moong Dal', '500 g', 75, 30, 'pouch', '#3F6212'],
    ['toor', 'Toor Dal', '1 kg', 150, 25, 'pouch', '#A16207'],
    ['chana-dal', 'Chana Dal', '500 g', 58, 30, 'pouch', '#CA8A04'],
    ['rajma', 'Rajma', '500 g', 85, 20, 'pouch', '#7F1D1D'],
  ],
  'oils-ghee': [
    ['mustard-oil', 'Mustard Oil', '1 L', 155, 25, 'bottle', '#92400E'],
    ['sunflower-oil', 'Sunflower Oil', '1 L', 140, 25, 'bottle', '#CA8A04'],
    ['rice-bran-oil', 'Rice Bran Oil', '1 L', 165, 20, 'bottle', '#65A30D'],
    ['ghee', 'Ghee', '500 ml', 310, 12, 'jar', '#F59E0B'],
  ],
  spices: [
    ['sugar', 'Sugar', '1 kg', 48, 40, 'pouch', '#475569'],
    ['salt', 'Salt', '1 kg', 25, 40, 'pouch', '#0369A1'],
    ['turmeric', 'Turmeric Powder', '100 g', 35, 30, 'box', '#D97706'],
    ['red-chilli', 'Red Chilli Powder', '100 g', 42, 25, 'box', '#B91C1C'],
  ],
  snacks: [
    ['biscuits', 'Biscuits', '1 pack', 20, 60, 'box', '#BE123C'],
    ['chips', 'Potato Chips', '1 pack', 20, 50, 'pouch', '#CA8A04'],
    ['chocolate', 'Chocolate', '1 pack', 40, 35, 'box', '#581C87'],
    ['salted-biscuits', 'Salted Biscuits', '1 pack', 25, 40, 'box', '#0F766E'],
  ],
  beverages: [
    ['milk', 'Milk', '500 ml', 30, 20, 'carton', '#0369A1'],
    ['bread', 'Bread', '1 pack', 40, 20, 'bread', '#B45309'],
    ['tea', 'Tea', '250 g', 120, 25, 'box', '#166534'],
    ['coffee', 'Coffee', '100 g', 95, 20, 'jar', '#713F12'],
  ],
  household: [
    ['detergent', 'Detergent', '1 kg', 110, 20, 'pouch', '#C2410C'],
    ['soap', 'Soap', '1 piece', 35, 40, 'box', '#0F766E'],
    ['dishwash', 'Dishwash Bar', '1 piece', 25, 30, 'box', '#0284C7'],
    ['tissue', 'Tissue Pack', '1 pack', 45, 25, 'box', '#7C3AED'],
    ['honey', 'Wildflower Honey', '250 g', 145, 18, 'jar', '#B45309'],
  ],
};

const stationery: Record<string, ProductSeed[]> = {
  notebooks: [
    ['exercise-book', 'Exercise Book', '1 book', 45, 30, 'notebook', '#2563EB'],
    ['long-notebook', 'Long Notebook', '1 book', 65, 25, 'notebook', '#7C3AED'],
    ['drawing-book', 'Drawing Book', '1 book', 85, 20, 'notebook', '#DB2777'],
    ['graph-book', 'Graph Notebook', '1 book', 55, 20, 'notebook', '#059669'],
    ['loose-sheets', 'Ruled Paper', '100 sheets', 40, 35, 'box', '#475569'],
    ['a4-notebook', 'A4 Notebook', '1 book', 85, 24, 'notebook', '#0EA5E9'],
    ['practical-record', 'Practical Record Book', '1 book', 95, 18, 'notebook', '#4F46E5'],
  ],
  writing: [
    ['blue-pen', 'Blue Ball Pen', '1 piece', 10, 100, 'box', '#1D4ED8'],
    ['black-pen', 'Black Ball Pen', '1 piece', 10, 80, 'box', '#111827'],
    ['pencil-set', 'Pencil Set', '5 pieces', 35, 35, 'box', '#CA8A04'],
    ['eraser', 'Eraser', '1 piece', 8, 50, 'box', '#F472B6'],
    ['sharpener', 'Sharpener', '1 piece', 12, 45, 'box', '#0F766E'],
    ['gel-pen', 'Gel Pen', '1 piece', 15, 60, 'box', '#2563EB'],
  ],
  school: [
    ['geometry-box', 'Geometry Box', '1 set', 120, 20, 'box', '#0284C7'],
    ['file-folder', 'File Folder', '1 piece', 35, 25, 'box', '#7C3AED'],
    ['school-notebook-set', 'Notebook Set', '4 books', 160, 15, 'notebook', '#059669'],
    ['pencil-box', 'Pencil Box', '1 piece', 90, 18, 'box', '#DB2777'],
    ['school-stationery-kit', 'School Stationery Kit', '1 kit', 220, 16, 'box', '#0891B2'],
  ],
  art: [
    ['crayon-set', 'Crayon Set', '12 colours', 95, 20, 'box', '#EA580C'],
    ['colour-pencils', 'Colour Pencils', '12 colours', 145, 18, 'box', '#9333EA'],
    ['watercolours', 'Watercolour Set', '1 set', 110, 16, 'box', '#0D9488'],
    ['paint-brushes', 'Paint Brushes', '3 pieces', 75, 15, 'box', '#B45309'],
    ['sketch-pad', 'Sketch Pad', '1 pad', 90, 15, 'notebook', '#475569'],
    ['chart-paper', 'Chart Paper', '10 sheets', 55, 24, 'box', '#EC4899'],
    ['ruler', 'Ruler', '30 cm', 20, 40, 'box', '#0D9488'],
  ],
};

const bakery: Record<string, ProductSeed[]> = {
  cakes: [
    ['chocolate-cake', 'Chocolate Cake', '500 g', 350, 12, 'cake', '#542A1D'],
    ['black-forest-cake', 'Black Forest Cake', '500 g', 400, 12, 'cake', '#3E1E18'],
    ['butterscotch-cake', 'Butterscotch Cake', '500 g', 380, 12, 'cake', '#B77942'],
    ['vanilla-cake', 'Vanilla Cake', '500 g', 300, 12, 'cake', '#F0D6A7'],
    ['red-velvet-cake', 'Red Velvet Cake', '500 g', 420, 10, 'cake', '#B91C1C'],
    ['pineapple-cake', 'Pineapple Cake', '500 g', 360, 10, 'cake', '#EAB308'],
  ],
  pastries: [
    ['chocolate-pastry', 'Chocolate Pastry', '1 piece', 65, 24, 'pastry', '#78350F'],
    ['black-forest-pastry', 'Black Forest Pastry', '1 piece', 75, 24, 'pastry', '#4D211D'],
    ['brownie', 'Brownie', '1 piece', 80, 24, 'pastry', '#522718'],
    ['cupcake', 'Cupcake', '1 piece', 50, 24, 'pastry', '#E894A5'],
    ['veg-puff', 'Veg Puff', '1 piece', 35, 24, 'pastry', '#C89152'],
    ['vanilla-pastry', 'Vanilla Pastry', '1 piece', 60, 20, 'pastry', '#FDE68A'],
    ['fruit-pastry', 'Fruit Pastry', '1 piece', 85, 18, 'pastry', '#F472B6'],
    ['chocolate-muffin', 'Chocolate Muffin', '1 piece', 55, 20, 'pastry', '#7C2D12'],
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

const cafe: Record<string, ProductSeed[]> = {
  coffee: [
    ['espresso', 'Espresso', '1 cup', 90, 30, 'bottle', '#713F12'],
    ['cappuccino', 'Cappuccino', '1 cup', 130, 25, 'bottle', '#92400E'],
    ['cold-coffee-cafe', 'Cold Coffee', '1 glass', 120, 24, 'bottle', '#78350F'],
    ['lemon-soda', 'Lemon Soda', '1 glass', 65, 25, 'bottle', '#65A30D'],
    ['iced-tea', 'Iced Tea', '1 glass', 80, 20, 'bottle', '#B45309'],
    ['chocolate-shake-cafe', 'Chocolate Shake', '1 glass', 130, 18, 'bottle', '#6F3523'],
    ['mango-shake', 'Mango Shake', '1 glass', 120, 18, 'bottle', '#F59E0B'],
  ],
  tea: [
    ['milk-tea', 'Milk Tea', '1 cup', 35, 40, 'bottle', '#92400E'],
    ['ginger-tea', 'Ginger Tea', '1 cup', 45, 30, 'bottle', '#B45309'],
    ['veg-sandwich', 'Vegetable Sandwich', '1 serving', 95, 18, 'box', '#059669'],
    ['veg-momos', 'Vegetable Momos', '6 pieces', 110, 20, 'box', '#DC2626'],
    ['samosa', 'Samosa', '2 pieces', 35, 30, 'box', '#D97706'],
  ],
  meals: [
    ['veg-burger-cafe', 'Vegetable Burger', '1 serving', 115, 20, 'box', '#A16207'],
    ['margherita-pizza', 'Margherita Pizza', '1 serving', 220, 12, 'box', '#DC2626'],
    ['french-fries-cafe', 'French Fries', '1 serving', 95, 20, 'carton', '#CA8A04'],
    ['paneer-wrap', 'Paneer Wrap', '1 serving', 145, 15, 'box', '#B45309'],
    ['meal-combo', 'Snack Combo', '1 combo', 185, 12, 'box', '#7C3AED'],
    ['paneer-burger', 'Paneer Burger', '1 serving', 145, 18, 'box', '#B45309'],
    ['grilled-sandwich', 'Grilled Sandwich', '1 serving', 125, 18, 'box', '#D97706'],
    ['garlic-bread', 'Garlic Bread', '1 serving', 110, 18, 'box', '#F59E0B'],
    ['peri-peri-fries', 'Peri-peri Fries', '1 serving', 115, 18, 'carton', '#DC2626'],
    ['veg-pizza', 'Vegetable Pizza', '1 serving', 240, 12, 'box', '#EF4444'],
    ['paneer-pizza', 'Paneer Pizza', '1 serving', 280, 12, 'box', '#B91C1C'],
    ['white-sauce-pasta', 'White Sauce Pasta', '1 serving', 195, 15, 'box', '#F5DEB3'],
    ['veg-noodles', 'Vegetable Noodles', '1 serving', 150, 18, 'box', '#CA8A04'],
  ],
};

const catalogByStore: Record<string, Record<string, ProductSeed[]>> = {
  [DEMO_GROCERY_STORE_ID]: grocery,
  [DEMO_STATIONERY_STORE_ID]: stationery,
  [DEMO_BAKERY_STORE_ID]: bakery,
  [DEMO_CAFE_STORE_ID]: cafe,
};

export const DEMO_PRODUCTS: CommerceProduct[] = DEMO_STORES.flatMap(store =>
  store.shelves.flatMap(shelf => catalogByStore[store.id][shelf.id].map(
    ([id, name, weightOrUnit, rupees, stock, packagingType, primaryColor], index): CommerceProduct => ({
      id: `${store.id}-${id}`,
      storeId: store.id, name, brand: store.name, category: shelf.label,
      shelfId: shelf.id, shelfSlot: index % 3, shelfLevel: Math.floor(index / 3),
      description: `${name} · ${weightOrUnit} · Fictional demo inventory`,
      weightOrUnit, packagingType, primaryColor, accentColor: '#FDE9C4',
      dimensions: packagingType === 'cake' ? { widthCm: 20, heightCm: 12, depthCm: 20 } :
        packagingType === 'bottle' ? { widthCm: 8, heightCm: 24, depthCm: 8 } :
          { widthCm: 16, heightCm: shelf.id === 'pastries' ? 10 : 22, depthCm: 10 },
      pricePaise: rupees * 100, stock, maxQtyPerOrder: packagingType === 'cake' ? 4 : 10,
      gstRateBps: 500, taxInclusive: true, available: true, isDemo: true, publicListing: true, updatedAt: '',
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
  fullName: 'MYJPG Test Rider', dob: '1999-05-14', locality: 'Kadamtala', address: 'Demo account only',
  mobileVerified: false, emailVerified: true, identityMethod: 'in_person_admin',
  identityStatus: 'verified', kinds: ['delivery'], vehicleType: 'scooter',
  payoutAccountVerified: false, availableForWork: true,
  approvalStatus: 'verified', completedJobs: 0, todayJobs: 0, isDemo: true,
};
