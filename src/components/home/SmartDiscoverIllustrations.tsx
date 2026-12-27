import React from 'react';
import { DiscoverCategoryId } from '../../types/discover';
import {
  FOOD_ILLUSTRATION_IDS,
  FoodIllustrationId,
  FoodIllustrationSvg
} from './illustrations/FoodIllustrations';
import {
  EDUCATION_ILLUSTRATION_IDS,
  EducationIllustrationId,
  EducationIllustrationSvg
} from './illustrations/EducationIllustrations';
import {
  CategoryIllustrationId,
  CategoryIllustrationSvg
} from './illustrations/CategoryIllustrations';

export type DiscoverIllustrationAssetId =
  | FoodIllustrationId
  | EducationIllustrationId
  | CategoryIllustrationId;

export interface CategoryVisualTheme {
  bodyLight: string;
  bodyDark: string;
  borderLight: string;
  borderDark: string;
  accentLight: string;
  accentDark: string;
  ctaClass: string;
  chipBg: string;
  surfaceFallbackClass: string;
  contextLabelEn: string;
  contextLabelBn: string;
  contextLabelBanglish: string;
}

const FOOD_ID_SET = new Set<string>(FOOD_ILLUSTRATION_IDS);
const EDUCATION_ID_SET = new Set<string>(EDUCATION_ILLUSTRATION_IDS);

export const CATEGORY_ILLUSTRATION_POOLS: Record<DiscoverCategoryId, DiscoverIllustrationAssetId[]> = {
  street_food: [
    'food_morning_coffee_croissant',
    'food_clay_chai_singara',
    'food_bakery_pastries',
    'food_evening_cafe_adda',
    'food_momos_chutney',
    'food_bengali_sweets',
    'food_street_snacks_roll'
  ],
  dining: [
    'food_bengali_breakfast_luchi',
    'food_biryani_handi',
    'food_bengali_lunch_thali',
    'food_dhaba_tandoor',
    'food_night_dinner_lantern',
    'food_morning_coffee_croissant',
    'food_evening_cafe_adda'
  ],
  krishi: ['krishi_paddy_sunrise', 'krishi_tea_garden', 'krishi_harvest_basket'],
  lost_found: ['lost_found_wallet_keys', 'lost_found_bag_phone'],
  jobs: ['jobs_work_desk', 'jobs_briefcase_office'],
  transport: ['transport_bus_highway', 'transport_toto_avenue'],
  medical: ['medical_pharmacy_shelves', 'medical_consultation_desk'],
  government: ['government_service_desk', 'government_civic_hall', 'government_certificate'],
  scholarships: ['scholarships_study_desk'],
  civic_report: ['civic_street_lights', 'civic_road_care'],
  workers: ['workers_workbench', 'workers_toolbox'],
  shops: ['shops_local_storefront', 'shops_market_shelves'],
  vehicle_repair: ['vehicle_repair_garage'],
  rentals: ['rentals_sunny_room'],
  pets_aquarium: ['pets_planted_aquarium'],
  banks_atms: ['banks_portico'],
  education: [
    'education_college_campus',
    'education_college_science_block',
    'education_school_campus',
    'education_coaching_classroom'
  ],
  courier: ['courier_parcels'],
  community: ['community_park_adda'],
  events: ['events_marigold_lanterns']
};

export function getAllLocalIllustrationIds(): DiscoverIllustrationAssetId[] {
  const unique = new Set<DiscoverIllustrationAssetId>();
  for (const list of Object.values(CATEGORY_ILLUSTRATION_POOLS)) {
    for (const id of list) unique.add(id);
  }
  return Array.from(unique);
}

function stableHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Deterministically select a rich local editorial SVG illustration matching
 * category, listing subtype/context (e.g., coffee vs momo, college vs school vs coaching,
 * pharmacy vs clinic, bus vs toto, tea garden vs paddy), and IST hour.
 */
export function selectDiscoverIllustrationId(
  candidate: { id: string; category: DiscoverCategoryId; title?: string; subtitle?: string },
  istHour: number
): DiscoverIllustrationAssetId {
  const text = `${candidate.title || ''} ${candidate.subtitle || ''}`.toLowerCase();
  const isMorning = istHour >= 6 && istHour < 11;
  const isAfternoon = istHour >= 11 && istHour < 16;
  const isEvening = istHour >= 16 && istHour < 21;

  if (candidate.category === 'dining' || candidate.category === 'street_food') {
    if (/sweet|mishti|mistanna|mithai|rosogolla|sandesh|bhandar/.test(text)) {
      return 'food_bengali_sweets';
    }
    if (/momo|chinese|noodle|chowmein|dumpling/.test(text)) {
      return 'food_momos_chutney';
    }
    if (/biryani|biriyani|pulao|mughlai|kebab/.test(text)) {
      return 'food_biryani_handi';
    }
    if (/bakery|bake|cake|pastry|mio amore|monginis|bread|patisserie/.test(text)) {
      return 'food_bakery_pastries';
    }
    if (/roll|fuchka|phuchka|chaat|street food|fast food|burger|pizza/.test(text)) {
      return 'food_street_snacks_roll';
    }
    if (/dhaba|tandoor|punjabi|highway/.test(text)) {
      return 'food_dhaba_tandoor';
    }
    if (/tea|chai|\bcha\b|singara|samosa|tiffin/.test(text)) {
      return 'food_clay_chai_singara';
    }
    if (/cafe|café|coffee|brew|espresso|roast/.test(text)) {
      return isEvening || (!isMorning && !isAfternoon)
        ? 'food_evening_cafe_adda'
        : 'food_morning_coffee_croissant';
    }
    const morningPool: FoodIllustrationId[] = [
      'food_morning_coffee_croissant',
      'food_clay_chai_singara',
      'food_bengali_breakfast_luchi',
      'food_bakery_pastries'
    ];
    const afternoonPool: FoodIllustrationId[] = [
      'food_bengali_lunch_thali',
      'food_biryani_handi',
      'food_dhaba_tandoor'
    ];
    const eveningPool: FoodIllustrationId[] = [
      'food_evening_cafe_adda',
      'food_clay_chai_singara',
      'food_momos_chutney',
      'food_street_snacks_roll',
      'food_bengali_sweets'
    ];
    const nightPool: FoodIllustrationId[] = [
      'food_night_dinner_lantern',
      'food_biryani_handi',
      'food_dhaba_tandoor'
    ];
    const bucket = isMorning ? morningPool : isAfternoon ? afternoonPool : isEvening ? eveningPool : nightPool;
    return bucket[stableHash(candidate.id) % bucket.length];
  }

  if (candidate.category === 'education') {
    if (/(coaching|tuition|tutorial|vocational|training|\biti\b|academy|institute|skill)/.test(text) && !/(engineering|college|university|polytechnic)/.test(text)) {
      return 'education_coaching_classroom';
    }
    if (/(school|vidyalaya|primary|high school|girls' high|public school|institution|collegiate|academy)/.test(text) && !/(college|university|polytechnic|engineering)/.test(text)) {
      return 'education_school_campus';
    }
    if (/(college|university|mahavidyalaya|polytechnic|engineering|law|science)/.test(text)) {
      return /(engineering|polytechnic|jgec|science|technology)/.test(text) || (stableHash(candidate.id) % 2 === 1)
        ? 'education_college_science_block'
        : 'education_college_campus';
    }
    return 'education_college_campus';
  }

  if (candidate.category === 'medical') {
    if (/(pharmacy|store|chemist|medicine|drug|medical hall|medicos)/.test(text)) {
      return 'medical_pharmacy_shelves';
    }
    if (/(clinic|hospital|doctor|health|diagnostic|nursing|dispensary)/.test(text)) {
      return 'medical_consultation_desk';
    }
  }

  if (candidate.category === 'transport') {
    if (/(bus|siliguri|highway|corridor|express|route|nbstc|malbazar|dhupguri|alipurduar|cooch)/.test(text)) {
      return 'transport_bus_highway';
    }
    if (/(toto|auto|rickshaw|local|e-rickshaw|stand)/.test(text)) {
      return 'transport_toto_avenue';
    }
  }

  if (candidate.category === 'shops') {
    if (/(market|bazar|bazaar|vegetable|produce|haat|sabji|sabzi|fruit|grocery|fish)/.test(text)) {
      return 'shops_market_shelves';
    }
    if (text.trim().length > 0 && candidate.id !== 'cat_shops') {
      return 'shops_local_storefront';
    }
  }

  if (candidate.category === 'krishi') {
    if (/(tea|dooars|garden|estate|cha bagan)/.test(text)) {
      return 'krishi_tea_garden';
    }
    if (/(harvest|mandi|price|market|haat|crop|vegetable|potato)/.test(text)) {
      return 'krishi_harvest_basket';
    }
    if (/(paddy|rice|dhan|field|farm|seed|fertilizer)/.test(text)) {
      return 'krishi_paddy_sunrise';
    }
  }

  const pool = CATEGORY_ILLUSTRATION_POOLS[candidate.category] || CATEGORY_ILLUSTRATION_POOLS.shops;
  if (pool.length === 1) return pool[0];
  return pool[(stableHash(candidate.id) + Math.floor(istHour / 6)) % pool.length];
}

export const SmartDiscoverIllustration: React.FC<{
  assetId: string;
  category: DiscoverCategoryId;
  className?: string;
}> = ({ assetId, category, className = 'w-full h-full' }) => {
  if (FOOD_ID_SET.has(assetId)) {
    return <FoodIllustrationSvg id={assetId as FoodIllustrationId} className={className} />;
  }
  if (EDUCATION_ID_SET.has(assetId)) {
    return <EducationIllustrationSvg id={assetId as EducationIllustrationId} className={className} />;
  }
  const fallbackPool = CATEGORY_ILLUSTRATION_POOLS[category] || CATEGORY_ILLUSTRATION_POOLS.shops;
  const resolved = assetId || fallbackPool[0];
  if (FOOD_ID_SET.has(resolved)) {
    return <FoodIllustrationSvg id={resolved as FoodIllustrationId} className={className} />;
  }
  if (EDUCATION_ID_SET.has(resolved)) {
    return <EducationIllustrationSvg id={resolved as EducationIllustrationId} className={className} />;
  }
  return <CategoryIllustrationSvg id={resolved as CategoryIllustrationId} className={className} />;
};

/**
 * Harmonious, category-specific card surfaces (no repetitive dark-blue across every category,
 * no metallic white glare).
 */
export const CATEGORY_THEME_SURFACES: Record<DiscoverCategoryId, CategoryVisualTheme> = {
  dining: {
    bodyLight: 'bg-[#FFFBF6]',
    bodyDark: 'dark:bg-[#1E1713]',
    borderLight: 'border-amber-200/80',
    borderDark: 'dark:border-amber-500/20',
    accentLight: 'text-amber-700',
    accentDark: 'dark:text-amber-300',
    ctaClass: 'bg-[#C2622D] hover:bg-[#A65122] text-white',
    chipBg: 'bg-[#2B180F]/80 text-amber-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#5C2E1B]',
    contextLabelEn: 'Food & Dining',
    contextLabelBn: 'খাবারের ঠিকানা',
    contextLabelBanglish: 'Food & Dining'
  },
  street_food: {
    bodyLight: 'bg-[#FFFAF3]',
    bodyDark: 'dark:bg-[#1C1814]',
    borderLight: 'border-orange-200/80',
    borderDark: 'dark:border-orange-400/20',
    accentLight: 'text-orange-700',
    accentDark: 'dark:text-amber-300',
    ctaClass: 'bg-[#C9592E] hover:bg-[#AB4822] text-white',
    chipBg: 'bg-[#29170E]/80 text-amber-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#6D4127]',
    contextLabelEn: 'Cafés & Snacks',
    contextLabelBn: 'ক্যাফে ও স্ন্যাকস',
    contextLabelBanglish: 'Cafés & Snacks'
  },
  krishi: {
    bodyLight: 'bg-[#F8FCF6]',
    bodyDark: 'dark:bg-[#111E17]',
    borderLight: 'border-emerald-200/80',
    borderDark: 'dark:border-emerald-500/20',
    accentLight: 'text-emerald-700',
    accentDark: 'dark:text-emerald-300',
    ctaClass: 'bg-emerald-700 hover:bg-emerald-800 text-white',
    chipBg: 'bg-[#10291B]/80 text-emerald-100 border border-emerald-300/25',
    surfaceFallbackClass: 'bg-[#2F6A28]',
    contextLabelEn: 'Krishi',
    contextLabelBn: 'কৃষি',
    contextLabelBanglish: 'Krishi'
  },
  lost_found: {
    bodyLight: 'bg-[#FAF9FF]',
    bodyDark: 'dark:bg-[#1A192B]',
    borderLight: 'border-indigo-200/80',
    borderDark: 'dark:border-indigo-400/20',
    accentLight: 'text-indigo-700',
    accentDark: 'dark:text-indigo-300',
    ctaClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    chipBg: 'bg-[#1D1B38]/80 text-indigo-100 border border-indigo-300/25',
    surfaceFallbackClass: 'bg-[#463E7A]',
    contextLabelEn: 'Lost & Found',
    contextLabelBn: 'হারানো ও প্রাপ্তি',
    contextLabelBanglish: 'Lost & Found'
  },
  transport: {
    bodyLight: 'bg-[#F7FBFE]',
    bodyDark: 'dark:bg-[#11202B]',
    borderLight: 'border-sky-200/80',
    borderDark: 'dark:border-sky-400/20',
    accentLight: 'text-sky-700',
    accentDark: 'dark:text-sky-300',
    ctaClass: 'bg-[#0369A1] hover:bg-[#075985] text-white',
    chipBg: 'bg-[#0E2433]/80 text-amber-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#2E5D75]',
    contextLabelEn: 'Transport',
    contextLabelBn: 'যাতায়াত',
    contextLabelBanglish: 'Transport'
  },
  workers: {
    bodyLight: 'bg-[#FBF9F6]',
    bodyDark: 'dark:bg-[#181B22]',
    borderLight: 'border-stone-200',
    borderDark: 'dark:border-white/10',
    accentLight: 'text-slate-700',
    accentDark: 'dark:text-amber-300',
    ctaClass: 'bg-[#36566E] hover:bg-[#294357] text-white',
    chipBg: 'bg-[#1E2B36]/80 text-amber-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#466980]',
    contextLabelEn: 'Home Services',
    contextLabelBn: 'দক্ষ কর্মী',
    contextLabelBanglish: 'Home Services'
  },
  jobs: {
    bodyLight: 'bg-[#F6FBFB]',
    bodyDark: 'dark:bg-[#0F2124]',
    borderLight: 'border-teal-200/80',
    borderDark: 'dark:border-teal-500/20',
    accentLight: 'text-teal-700',
    accentDark: 'dark:text-teal-300',
    ctaClass: 'bg-teal-700 hover:bg-teal-800 text-white',
    chipBg: 'bg-[#0F2D30]/80 text-teal-100 border border-teal-300/25',
    surfaceFallbackClass: 'bg-[#2D5E63]',
    contextLabelEn: 'Jobs',
    contextLabelBn: 'চাকরি',
    contextLabelBanglish: 'Jobs'
  },
  government: {
    bodyLight: 'bg-[#F7FAFE]',
    bodyDark: 'dark:bg-[#121D2D]',
    borderLight: 'border-blue-200/80',
    borderDark: 'dark:border-blue-400/20',
    accentLight: 'text-[#285A8A]',
    accentDark: 'dark:text-sky-300',
    ctaClass: 'bg-[#285A8A] hover:bg-[#1F476E] text-white',
    chipBg: 'bg-[#10243C]/80 text-sky-100 border border-sky-300/25',
    surfaceFallbackClass: 'bg-[#3B6B9E]',
    contextLabelEn: 'Citizen Services',
    contextLabelBn: 'সরকারি পরিষেবা',
    contextLabelBanglish: 'Citizen Services'
  },
  civic_report: {
    bodyLight: 'bg-[#FCF9F4]',
    bodyDark: 'dark:bg-[#1F1B16]',
    borderLight: 'border-amber-200/80',
    borderDark: 'dark:border-amber-500/20',
    accentLight: 'text-amber-700',
    accentDark: 'dark:text-amber-300',
    ctaClass: 'bg-amber-700 hover:bg-amber-800 text-white',
    chipBg: 'bg-[#241B10]/80 text-amber-100 border border-amber-300/25',
    surfaceFallbackClass: 'bg-[#5C4630]',
    contextLabelEn: 'Civic Report',
    contextLabelBn: 'নাগরিক রিপোর্ট',
    contextLabelBanglish: 'Civic Report'
  },
  medical: {
    bodyLight: 'bg-[#F5FBFA]',
    bodyDark: 'dark:bg-[#0E2024]',
    borderLight: 'border-teal-200/80',
    borderDark: 'dark:border-teal-400/20',
    accentLight: 'text-teal-700',
    accentDark: 'dark:text-teal-300',
    ctaClass: 'bg-[#1E7C77] hover:bg-[#17635F] text-white',
    chipBg: 'bg-[#0C2626]/80 text-teal-100 border border-teal-300/25',
    surfaceFallbackClass: 'bg-[#2A918C]',
    contextLabelEn: 'Health',
    contextLabelBn: 'স্বাস্থ্য',
    contextLabelBanglish: 'Health'
  },
  community: {
    bodyLight: 'bg-[#FCF9F6]',
    bodyDark: 'dark:bg-[#1A1D24]',
    borderLight: 'border-stone-200',
    borderDark: 'dark:border-white/10',
    accentLight: 'text-emerald-700',
    accentDark: 'dark:text-emerald-300',
    ctaClass: 'bg-[#3B7A43] hover:bg-[#2F6336] text-white',
    chipBg: 'bg-[#192B1C]/80 text-emerald-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#3B7A43]',
    contextLabelEn: 'Community',
    contextLabelBn: 'কমিউনিটি',
    contextLabelBanglish: 'Community'
  },
  events: {
    bodyLight: 'bg-[#FCF8F7]',
    bodyDark: 'dark:bg-[#1F1726]',
    borderLight: 'border-rose-200/75',
    borderDark: 'dark:border-rose-400/20',
    accentLight: 'text-rose-700',
    accentDark: 'dark:text-amber-300',
    ctaClass: 'bg-[#A64854] hover:bg-[#8A3B45] text-white',
    chipBg: 'bg-[#2A1624]/80 text-amber-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#7C4259]',
    contextLabelEn: 'City Updates',
    contextLabelBn: 'শহরের খবর',
    contextLabelBanglish: 'City Updates'
  },
  vehicle_repair: {
    bodyLight: 'bg-[#F8FAFC]',
    bodyDark: 'dark:bg-[#161C24]',
    borderLight: 'border-slate-200',
    borderDark: 'dark:border-white/10',
    accentLight: 'text-slate-700',
    accentDark: 'dark:text-sky-300',
    ctaClass: 'bg-[#46525C] hover:bg-[#364048] text-white',
    chipBg: 'bg-[#1A2128]/80 text-slate-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#46525C]',
    contextLabelEn: 'Vehicle Care',
    contextLabelBn: 'গাড়ি ও বাইক',
    contextLabelBanglish: 'Vehicle Care'
  },
  rentals: {
    bodyLight: 'bg-[#FBF8F4]',
    bodyDark: 'dark:bg-[#1B1A22]',
    borderLight: 'border-stone-200',
    borderDark: 'dark:border-white/10',
    accentLight: 'text-[#3D748A]',
    accentDark: 'dark:text-sky-300',
    ctaClass: 'bg-[#3D748A] hover:bg-[#305D6E] text-white',
    chipBg: 'bg-[#182B33]/80 text-sky-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#4D889E]',
    contextLabelEn: 'Rentals',
    contextLabelBn: 'ভাড়া',
    contextLabelBanglish: 'Rentals'
  },
  pets_aquarium: {
    bodyLight: 'bg-[#F4FBFC]',
    bodyDark: 'dark:bg-[#102126]',
    borderLight: 'border-cyan-200/80',
    borderDark: 'dark:border-cyan-500/20',
    accentLight: 'text-cyan-700',
    accentDark: 'dark:text-cyan-300',
    ctaClass: 'bg-[#1E7580] hover:bg-[#175C65] text-white',
    chipBg: 'bg-[#0D282E]/80 text-cyan-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#2A8C99]',
    contextLabelEn: 'Pets',
    contextLabelBn: 'পোষ্য সেবা',
    contextLabelBanglish: 'Pets'
  },
  shops: {
    bodyLight: 'bg-[#FCF9F5]',
    bodyDark: 'dark:bg-[#1C1816]',
    borderLight: 'border-orange-200/75',
    borderDark: 'dark:border-orange-400/20',
    accentLight: 'text-[#A64F38]',
    accentDark: 'dark:text-amber-300',
    ctaClass: 'bg-[#B5543E] hover:bg-[#964331] text-white',
    chipBg: 'bg-[#2B1914]/80 text-amber-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#8F4A38]',
    contextLabelEn: 'Local Shops',
    contextLabelBn: 'স্থানীয় দোকান',
    contextLabelBanglish: 'Local Shops'
  },
  education: {
    bodyLight: 'bg-[#FAF7F2]',
    bodyDark: 'dark:bg-[#191A24]',
    borderLight: 'border-stone-200',
    borderDark: 'dark:border-white/10',
    accentLight: 'text-[#3B6B9E]',
    accentDark: 'dark:text-sky-300',
    ctaClass: 'bg-[#3B6B9E] hover:bg-[#2F5780] text-white',
    chipBg: 'bg-[#182636]/80 text-sky-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#3B6B9E]',
    contextLabelEn: 'Education',
    contextLabelBn: 'শিক্ষা',
    contextLabelBanglish: 'Education'
  },
  scholarships: {
    bodyLight: 'bg-[#FDFBF4]',
    bodyDark: 'dark:bg-[#1A1C24]',
    borderLight: 'border-amber-200/80',
    borderDark: 'dark:border-amber-400/20',
    accentLight: 'text-[#2D6282]',
    accentDark: 'dark:text-amber-300',
    ctaClass: 'bg-[#2D6282] hover:bg-[#234E68] text-white',
    chipBg: 'bg-[#182936]/80 text-amber-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#3B6B9E]',
    contextLabelEn: 'Scholarships',
    contextLabelBn: 'বৃত্তি',
    contextLabelBanglish: 'Scholarships'
  },
  courier: {
    bodyLight: 'bg-[#FAF8F4]',
    bodyDark: 'dark:bg-[#1A1A1F]',
    borderLight: 'border-stone-200',
    borderDark: 'dark:border-white/10',
    accentLight: 'text-[#8C5B38]',
    accentDark: 'dark:text-amber-300',
    ctaClass: 'bg-[#8C5B38] hover:bg-[#70482C] text-white',
    chipBg: 'bg-[#241A12]/80 text-amber-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#8C5B38]',
    contextLabelEn: 'Courier',
    contextLabelBn: 'কুরিয়ার',
    contextLabelBanglish: 'Courier'
  },
  banks_atms: {
    bodyLight: 'bg-[#F7F9FC]',
    bodyDark: 'dark:bg-[#131B24]',
    borderLight: 'border-slate-200',
    borderDark: 'dark:border-white/10',
    accentLight: 'text-[#3B5B7D]',
    accentDark: 'dark:text-sky-300',
    ctaClass: 'bg-[#3B5B7D] hover:bg-[#2E4864] text-white',
    chipBg: 'bg-[#142230]/80 text-slate-100 border border-white/15',
    surfaceFallbackClass: 'bg-[#3B5B7D]',
    contextLabelEn: 'Banks & ATMs',
    contextLabelBn: 'ব্যাংক ও এটিএম',
    contextLabelBanglish: 'Banks & ATMs'
  }
};
