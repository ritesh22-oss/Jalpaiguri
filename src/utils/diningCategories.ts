export interface DiningCategoryMeta {
  key: string;
  shortEn: string;
  labelEn: string;
  labelBn: string;
  markerColor: string;
  googleTypes: string[];
  keywords: string[];
}

export const DINING_CATEGORIES: DiningCategoryMeta[] = [
  {
    key: 'All Dining',
    shortEn: 'All',
    labelEn: 'All Dining',
    labelBn: 'সব খাবার',
    markerColor: '#0284C7',
    googleTypes: ['restaurant', 'cafe', 'coffee_shop', 'bakery', 'fast_food_restaurant'],
    keywords: []
  },
  {
    key: 'Restaurants',
    shortEn: 'Restaurants',
    labelEn: 'Restaurants',
    labelBn: 'রেস্তোরাঁ',
    markerColor: '#2563EB',
    googleTypes: ['restaurant', 'indian_restaurant', 'family_restaurant'],
    keywords: ['restaurant', 'dining', 'kitchen', 'bhojanalaya', 'pice hotel', 'canteen', 'platter', 'thali', 'eatery', 'food court', 'bistro']
  },
  {
    key: 'Cafés & Coffee Shops',
    shortEn: 'Cafés',
    labelEn: 'Cafés & Coffee Shops',
    labelBn: 'ক্যাফে ও কফি',
    markerColor: '#0EA5E9',
    googleTypes: ['cafe', 'coffee_shop'],
    keywords: ['cafe', 'café', 'coffee', 'espresso', 'brew', 'roast', 'tea lounge', 'bistro', 'barista', 'cappuccino', 'shake']
  },
  {
    key: 'Dhaba',
    shortEn: 'Dhaba',
    labelEn: 'Dhaba',
    labelBn: 'ধাবা',
    markerColor: '#D97706',
    googleTypes: ['indian_restaurant', 'restaurant'],
    keywords: ['dhaba', 'highway', 'punjabi', 'tandoor', 'line hotel']
  },
  {
    key: 'Bakeries',
    shortEn: 'Bakeries',
    labelEn: 'Bakeries',
    labelBn: 'বেকারি',
    markerColor: '#EC4899',
    googleTypes: ['bakery'],
    keywords: ['bakery', 'bake', 'mio amore', 'monginis', 'cake', 'pastry', 'bread', 'confectionery', 'patisserie', 'biscuit', 'cookies']
  },
  {
    key: 'Sweets & Mishti Shops',
    shortEn: 'Sweets',
    labelEn: 'Sweets & Mishti Shops',
    labelBn: 'মিষ্টির দোকান',
    markerColor: '#F59E0B',
    googleTypes: ['dessert_shop', 'bakery'],
    keywords: ['sweet', 'mishti', 'mistanna', 'mithai', 'rossogolla', 'sandesh', 'bhandar', 'halwai', 'sweets', 'laddu', 'doi']
  },
  {
    key: 'Street Food',
    shortEn: 'Street Food',
    labelEn: 'Street Food',
    labelBn: 'স্ট্রিট ফুড',
    markerColor: '#EA580C',
    googleTypes: ['fast_food_restaurant', 'meal_takeaway'],
    keywords: ['street food', 'stall', 'fuchka', 'phuchka', 'chaat', 'chop', 'ghugni', 'telebhaja', 'jhalmuri', 'egg roll', 'corner', 'centre', 'center', 'bazar']
  },
  {
    key: 'Fast Food',
    shortEn: 'Fast Food',
    labelEn: 'Fast Food',
    labelBn: 'ফাস্ট ফুড',
    markerColor: '#EF4444',
    googleTypes: ['fast_food_restaurant', 'hamburger_restaurant', 'pizza_restaurant'],
    keywords: ['fast food', 'burger', 'pizza', 'fries', 'sandwich', 'fried chicken', 'kfc', 'domino', 'wings', 'snack', 'rolls']
  },
  {
    key: 'Hotels & Dining',
    shortEn: 'Hotels',
    labelEn: 'Hotels & Dining',
    labelBn: 'হোটেল ও ডাইনিং',
    markerColor: '#4F46E5',
    googleTypes: ['restaurant', 'hotel'],
    keywords: ['hotel', 'inn', 'residency', 'palace', 'tulip', 'golden', 'ranjit', 'lodge', 'resort', 'plaza', 'grand', 'lounge']
  },
  {
    key: 'Ice Cream & Desserts',
    shortEn: 'Desserts',
    labelEn: 'Ice Cream & Desserts',
    labelBn: 'আইসক্রিম ও ডেজার্ট',
    markerColor: '#06B6D4',
    googleTypes: ['ice_cream_shop', 'dessert_shop'],
    keywords: ['ice cream', 'dessert', 'gelato', 'waffle', 'baskin', 'amul', 'kwality', 'falooda', 'lassi', 'kulfi', 'sundae', 'scoop', 'shake']
  },
  {
    key: 'Tea & Snacks',
    shortEn: 'Tea & Snacks',
    labelEn: 'Tea & Snacks',
    labelBn: 'চা ও স্ন্যাকস',
    markerColor: '#14B8A6',
    googleTypes: ['tea_house', 'cafe'],
    keywords: ['tea', 'chai', 'cha', 'snacks', 'tiffin', 'singara', 'samosa', 'toast', 'adda', 'tea stall']
  },
  {
    key: 'Biryani & Rolls',
    shortEn: 'Biryani',
    labelEn: 'Biryani & Rolls',
    labelBn: 'বিরিয়ানি ও রোল',
    markerColor: '#9333EA',
    googleTypes: ['indian_restaurant', 'meal_takeaway'],
    keywords: ['biryani', 'biriyani', 'roll', 'kathi', 'kebab', 'kebabs', 'mughlai', 'tandoori', 'arsalan', 'dada boudi', 'pulao', 'shawarma']
  },
  {
    key: 'Chinese & Momos',
    shortEn: 'Momos',
    labelEn: 'Chinese & Momos',
    labelBn: 'চাইনিজ ও মোমো',
    markerColor: '#E11D48',
    googleTypes: ['chinese_restaurant', 'asian_restaurant'],
    keywords: ['momo', 'momos', 'chinese', 'chowmein', 'noodles', 'thukpa', 'tibetan', 'darjeeling', 'asian', 'hakka', 'manchurian', 'soup', 'dimsum', 'wok']
  },
  {
    key: 'Home Kitchens',
    shortEn: 'Home Food',
    labelEn: 'Home Kitchens',
    labelBn: 'হোম কিচেন',
    markerColor: '#059669',
    googleTypes: ['meal_delivery', 'meal_takeaway'],
    keywords: ['home kitchen', 'cloud kitchen', 'homemade', 'ghoroya', 'ghorer khabar', 'home food']
  },
  {
    key: 'Tiffin Services',
    shortEn: 'Tiffin',
    labelEn: 'Tiffin Services',
    labelBn: 'টিফিন সার্ভিস',
    markerColor: '#0D9488',
    googleTypes: ['meal_delivery', 'meal_takeaway'],
    keywords: ['tiffin', 'meal box', 'monthly meal', 'lunch box', 'dabba', 'pg meal', 'hostel meal']
  },
  {
    key: 'Home Bakers',
    shortEn: 'Home Bakers',
    labelEn: 'Home Bakers',
    labelBn: 'হোম বেকার',
    markerColor: '#DB2777',
    googleTypes: ['bakery'],
    keywords: ['home baker', 'custom cake', 'birthday cake', 'cupcake', 'brownie', 'homemade cake']
  },
  {
    key: 'Catering Services',
    shortEn: 'Catering',
    labelEn: 'Catering Services',
    labelBn: 'ক্যাটারিং সেবা',
    markerColor: '#7C3AED',
    googleTypes: ['catering_service', 'food_delivery'],
    keywords: ['catering', 'caterer', 'banquet', 'event food', 'wedding food', 'pandal food']
  },
  {
    key: 'Takeaway & Delivery',
    shortEn: 'Takeaway',
    labelEn: 'Takeaway & Delivery',
    labelBn: 'টেকঅ্যাওয়ে ও ডেলিভারি',
    markerColor: '#2563EB',
    googleTypes: ['meal_takeaway', 'meal_delivery'],
    keywords: ['takeaway', 'take away', 'parcel', 'delivery', 'home delivery']
  }
];

export const JALPAIGURI_DISCOVERY_CENTERS = [
  { name: 'Kadamtala', lat: 26.5228, lng: 88.7245, radiusMeters: 1600 },
  { name: 'Dinbazar', lat: 26.5194, lng: 88.7295, radiusMeters: 1500 },
  { name: 'DBC Road & Merchant Road', lat: 26.5262, lng: 88.7218, radiusMeters: 1500 },
  { name: 'Nutan Para & Raikatpara', lat: 26.5295, lng: 88.7318, radiusMeters: 1600 },
  { name: 'Station Road', lat: 26.5138, lng: 88.7224, radiusMeters: 1600 },
  { name: 'Rajbari Para & Hospital Para', lat: 26.5186, lng: 88.7165, radiusMeters: 1600 },
  { name: 'Mohitnagar', lat: 26.5446, lng: 88.6989, radiusMeters: 2200 },
  { name: 'Shanti Para & College Para', lat: 26.5285, lng: 88.7145, radiusMeters: 1500 }
];

export function classifyDiningCategories(input: {
  name?: string;
  category?: string;
  categories?: string[];
  primaryType?: string;
  types?: string[];
  cuisineTypes?: string[];
  description?: string;
}): string[] {
  const result = new Set<string>();

  const explicit = [input.category, ...(input.categories || [])].filter(Boolean) as string[];
  for (const raw of explicit) {
    const lower = raw.toLowerCase().trim();
    if (lower === 'cafe' || lower === 'café' || lower.includes('coffee') || lower.includes('café') || lower.includes('cafe')) {
      result.add('Cafés & Coffee Shops');
    } else if (lower === 'restaurant' || lower === 'restaurants') {
      result.add('Restaurants');
    } else if (lower === 'bakery' || lower === 'bakeries') {
      result.add('Bakeries');
    } else if (lower === 'bakery & sweets') {
      result.add('Bakeries');
      result.add('Sweets & Mishti Shops');
    } else if (lower.includes('sweet') || lower.includes('mishti')) {
      result.add('Sweets & Mishti Shops');
    } else if (lower.includes('dhaba')) {
      result.add('Dhaba');
    } else if (lower.includes('street food')) {
      result.add('Street Food');
    } else if (lower.includes('fast food')) {
      result.add('Fast Food');
    } else if (lower.includes('hotel')) {
      result.add('Hotels & Dining');
    } else if (lower.includes('ice cream') || lower.includes('dessert')) {
      result.add('Ice Cream & Desserts');
    } else if (lower.includes('tea') || lower.includes('snack')) {
      result.add('Tea & Snacks');
    } else if (lower.includes('biryani') || lower.includes('roll')) {
      result.add('Biryani & Rolls');
    } else if (lower.includes('chinese') || lower.includes('momo')) {
      result.add('Chinese & Momos');
    } else if (lower.includes('home kitchen') || lower.includes('cloud kitchen')) {
      result.add('Home Kitchens');
    } else if (lower.includes('tiffin')) {
      result.add('Tiffin Services');
    } else if (lower.includes('home baker')) {
      result.add('Home Bakers');
    } else if (lower.includes('catering')) {
      result.add('Catering Services');
    } else if (lower.includes('takeaway') || lower.includes('delivery')) {
      result.add('Takeaway & Delivery');
    }
  }

  const types = [input.primaryType || '', ...(input.types || [])].map((t) => t.toLowerCase());
  const text = `${input.name || ''} ${input.description || ''} ${(input.cuisineTypes || []).join(' ')}`.toLowerCase();

  if (types.includes('cafe') || types.includes('coffee_shop')) result.add('Cafés & Coffee Shops');
  if (types.includes('bakery')) result.add('Bakeries');
  if (types.includes('ice_cream_shop') || types.includes('dessert_shop')) result.add('Ice Cream & Desserts');
  if (types.includes('chinese_restaurant') || types.includes('asian_restaurant')) result.add('Chinese & Momos');
  if (types.includes('fast_food_restaurant') || types.includes('hamburger_restaurant') || types.includes('pizza_restaurant')) {
    result.add('Fast Food');
  }
  if (types.includes('hotel') || types.includes('lodging')) result.add('Hotels & Dining');
  if (types.includes('tea_house')) result.add('Tea & Snacks');
  if (types.includes('restaurant') || types.includes('indian_restaurant') || types.includes('family_restaurant')) {
    result.add('Restaurants');
  }

  for (const cat of DINING_CATEGORIES) {
    if (cat.key === 'All Dining') continue;
    if (cat.keywords.some((kw) => text.includes(kw))) {
      result.add(cat.key);
    }
  }

  // Refine overly broad auto-tags: dedicated bakeries/sweets/cafés should only stay Restaurants if explicitly named
  if (result.size > 1 && result.has('Restaurants')) {
    const looksPureCafe = (text.includes('cafe') || text.includes('café') || text.includes('coffee')) && !text.includes('restaurant');
    const looksPureBakery = (text.includes('mio amore') || text.includes('monginis') || text.includes('bakery') || text.includes('cake shop')) && !text.includes('restaurant');
    const looksPureSweets = (text.includes('mistanna') || text.includes('sweet') || text.includes('mishti') || text.includes('bhandar')) && !text.includes('restaurant');
    const looksPureDessert = (text.includes('ice cream') || text.includes('baskin') || text.includes('kulfi')) && !text.includes('restaurant');
    if (looksPureCafe || looksPureBakery || looksPureSweets || looksPureDessert) {
      result.delete('Restaurants');
    }
  }

  if (result.size === 0) {
    result.add('Restaurants');
  }

  return Array.from(result);
}

export function getPrimaryCategoryMeta(categoryKey?: string): DiningCategoryMeta {
  return (
    DINING_CATEGORIES.find((c) => c.key === categoryKey) ||
    DINING_CATEGORIES.find((c) => c.labelEn.toLowerCase() === String(categoryKey || '').toLowerCase()) ||
    DINING_CATEGORIES[1]
  );
}

export function matchesDiningCategory(
  business: { category?: string; categories?: string[]; name?: string; description?: string; cuisineTypes?: string[]; types?: string[] },
  selectedKey: string
): boolean {
  if (!selectedKey || selectedKey === 'All Dining' || selectedKey === 'All') {
    return true;
  }
  const cats =
    Array.isArray(business.categories) && business.categories.length > 0
      ? business.categories
      : classifyDiningCategories(business);
  return cats.includes(selectedKey);
}

export function formatPriceLevel(priceLevel?: number | string): string | null {
  if (priceLevel === undefined || priceLevel === null) return null;
  if (typeof priceLevel === 'string') {
    if (priceLevel === 'PRICE_LEVEL_INEXPENSIVE' || priceLevel === 'PRICE_LEVEL_FREE') return '₹';
    if (priceLevel === 'PRICE_LEVEL_MODERATE') return '₹₹';
    if (priceLevel === 'PRICE_LEVEL_EXPENSIVE') return '₹₹₹';
    if (priceLevel === 'PRICE_LEVEL_VERY_EXPENSIVE') return '₹₹₹₹';
    return null;
  }
  if (priceLevel <= 1) return '₹';
  if (priceLevel === 2) return '₹₹';
  if (priceLevel === 3) return '₹₹₹';
  return '₹₹₹₹';
}

export function priceLevelToNumber(priceLevel?: number | string): number | undefined {
  if (typeof priceLevel === 'number' && Number.isFinite(priceLevel)) return priceLevel;
  if (typeof priceLevel === 'string') {
    if (priceLevel === 'PRICE_LEVEL_FREE' || priceLevel === 'PRICE_LEVEL_INEXPENSIVE') return 1;
    if (priceLevel === 'PRICE_LEVEL_MODERATE') return 2;
    if (priceLevel === 'PRICE_LEVEL_EXPENSIVE') return 3;
    if (priceLevel === 'PRICE_LEVEL_VERY_EXPENSIVE') return 4;
  }
  return undefined;
}
