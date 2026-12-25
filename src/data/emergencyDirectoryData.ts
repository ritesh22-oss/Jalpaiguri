import {
  EmergencyCategoryId,
  EmergencyContactRecord,
  EmergencyPortalLink,
  EmergencySpecialSection,
  EmergencyVerificationStatus
} from '../types/emergencyDirectory';

/**
 * Reviewed, source-backed offline emergency reference snapshot for Jalpaiguri District.
 *
 * IMPORTANT:
 * - Universal/national/state helplines (112, 100, 101, 102, 108, 1091, 181, 1098, 1930, 1077, 14567, 19121)
 *   are stored strictly separately (isUniversalHelpline: true) from local station/office numbers.
 * - No unconfirmed email addresses are published (e.g., Malbazar PS email awaits official confirmation).
 * - "officially_published" does NOT claim a number was operationally test-called.
 */
export const EMERGENCY_DIRECTORY_SNAPSHOT_VERSION = '2026.12.25.1';
export const EMERGENCY_DIRECTORY_LAST_CHECKED = '2026-12-25';

export const EMERGENCY_CATEGORY_META: Array<{
  id: EmergencyCategoryId;
  labelEn: string;
  labelBn: string;
  accentClass: string;
  iconBgLight: string;
  iconBgDark: string;
}> = [
  {
    id: 'ambulance',
    labelEn: 'Ambulance',
    labelBn: 'অ্যাম্বুলেন্স',
    accentClass: 'text-red-600 dark:text-red-400',
    iconBgLight: 'bg-red-50 border-red-200',
    iconBgDark: 'dark:bg-red-950/50 dark:border-red-500/30'
  },
  {
    id: 'police',
    labelEn: 'Police',
    labelBn: 'পুলিশ',
    accentClass: 'text-sky-700 dark:text-sky-300',
    iconBgLight: 'bg-sky-50 border-sky-200',
    iconBgDark: 'dark:bg-[#153C5B] dark:border-sky-400/30'
  },
  {
    id: 'fire',
    labelEn: 'Fire',
    labelBn: 'দমকল',
    accentClass: 'text-orange-600 dark:text-orange-300',
    iconBgLight: 'bg-orange-50 border-orange-200',
    iconBgDark: 'dark:bg-orange-950/45 dark:border-orange-400/30'
  },
  {
    id: 'hospital',
    labelEn: 'Hospital',
    labelBn: 'হাসপাতাল',
    accentClass: 'text-cyan-700 dark:text-cyan-300',
    iconBgLight: 'bg-cyan-50 border-cyan-200',
    iconBgDark: 'dark:bg-cyan-950/45 dark:border-cyan-400/30'
  },
  {
    id: 'women_safety',
    labelEn: 'Women Safety',
    labelBn: 'মহিলা সুরক্ষা',
    accentClass: 'text-rose-600 dark:text-rose-300',
    iconBgLight: 'bg-rose-50 border-rose-200',
    iconBgDark: 'dark:bg-rose-950/45 dark:border-rose-400/30'
  },
  {
    id: 'child_help',
    labelEn: 'Child Help',
    labelBn: 'শিশু সহায়তা',
    accentClass: 'text-blue-700 dark:text-blue-300',
    iconBgLight: 'bg-blue-50 border-blue-200',
    iconBgDark: 'dark:bg-[#153C5B] dark:border-blue-400/30'
  },
  {
    id: 'cybercrime',
    labelEn: 'Cybercrime',
    labelBn: 'সাইবার ক্রাইম',
    accentClass: 'text-indigo-700 dark:text-indigo-300',
    iconBgLight: 'bg-indigo-50 border-indigo-200',
    iconBgDark: 'dark:bg-indigo-950/50 dark:border-indigo-400/30'
  },
  {
    id: 'disaster',
    labelEn: 'Disaster',
    labelBn: 'দুর্যোগ',
    accentClass: 'text-amber-700 dark:text-amber-300',
    iconBgLight: 'bg-amber-50 border-amber-200',
    iconBgDark: 'dark:bg-amber-950/45 dark:border-amber-400/30'
  },
  {
    id: 'more_services',
    labelEn: 'More Services',
    labelBn: 'অন্যান্য সেবা',
    accentClass: 'text-slate-700 dark:text-sky-200',
    iconBgLight: 'bg-slate-100 border-slate-200',
    iconBgDark: 'dark:bg-[#153C5B] dark:border-sky-300/25'
  }
];

export const VERIFICATION_STATUS_META: Record<
  EmergencyVerificationStatus,
  { labelEn: string; labelBn: string; className: string }
> = {
  officially_published: {
    labelEn: 'Officially published',
    labelBn: 'সরকারিভাবে প্রকাশিত',
    className: 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200 border border-sky-300/60 dark:border-sky-400/30'
  },
  operationally_confirmed: {
    labelEn: 'Operationally confirmed',
    labelBn: 'কার্যত নিশ্চিত',
    className: 'bg-cyan-100 text-cyan-900 dark:bg-cyan-500/20 dark:text-cyan-200 border border-cyan-300/60 dark:border-cyan-400/30'
  },
  needs_reverification: {
    labelEn: 'Needs re-verification',
    labelBn: 'পুনরায় যাচাই প্রয়োজন',
    className: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 border border-amber-300/60 dark:border-amber-400/30'
  },
  reported_unavailable: {
    labelEn: 'Reported unavailable',
    labelBn: 'অনুপলব্ধ হিসেবে জানানো হয়েছে',
    className: 'bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200 border border-red-300/60 dark:border-red-400/30'
  },
  archived: {
    labelEn: 'Archived',
    labelBn: 'সংরক্ষিত',
    className: 'bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300 border border-slate-300 dark:border-slate-600'
  }
};

const POLICE_CONTROL_ROOM_ALTS = [
  {
    number: '03561-224725',
    label: 'District Police Control Room',
    labelBn: 'জেলা পুলিশ কন্ট্রোল রুম',
    purpose: 'Jalpaiguri district police dispatch backup'
  },
  {
    number: '9147889180',
    label: 'District Police Control Room (Mobile)',
    labelBn: 'জেলা পুলিশ কন্ট্রোল রুম (মোবাইল)',
    purpose: 'Alternative district police control line'
  },
  {
    number: '112',
    label: 'Unified Emergency (ERSS)',
    labelBn: 'সমন্বিত জরুরি নম্বর (১১২)',
    purpose: 'Immediate Police, Fire & Medical response',
    isUniversalHelpline: true
  }
];

const FIRE_HELPLINE_ALTS = [
  {
    number: '03561-229611',
    label: 'Jalpaiguri Fire Control Room',
    labelBn: 'জলপাইগুড়ি দমকল কন্ট্রোল রুম',
    purpose: 'District headquarters fire control'
  },
  {
    number: '101',
    label: 'Fire Brigade Helpline',
    labelBn: 'দমকল হেল্পলাইন',
    purpose: 'National fire emergency helpline',
    isUniversalHelpline: true
  },
  {
    number: '112',
    label: 'Unified Emergency (ERSS)',
    labelBn: 'সমন্বিত জরুরি নম্বর (১১২)',
    purpose: 'Immediate Police, Fire & Medical response',
    isUniversalHelpline: true
  }
];

const MEDICAL_HELPLINE_ALTS = [
  {
    number: '108',
    label: 'Emergency Ambulance',
    labelBn: 'জরুরি অ্যাম্বুলেন্স',
    purpose: 'State emergency medical ambulance service',
    isUniversalHelpline: true
  },
  {
    number: '112',
    label: 'Unified Emergency (ERSS)',
    labelBn: 'সমন্বিত জরুরি নম্বর (১১২)',
    purpose: 'Immediate Police, Fire & Medical response',
    isUniversalHelpline: true
  }
];

export const VERIFIED_EMERGENCY_CONTACTS: EmergencyContactRecord[] = [
  // =========================================================================
  // UNIVERSAL / NATIONAL / STATE HELPLINES (Separate from local station lines)
  // =========================================================================
  {
    id: 'hl-112',
    name: 'Unified Emergency Response (ERSS)',
    nameBn: 'সমন্বিত জরুরি সহায়তা (ERSS)',
    category: 'police',
    secondaryCategories: ['ambulance', 'fire', 'hospital', 'women_safety', 'disaster'],
    jurisdiction: 'All India / Jalpaiguri District',
    locality: 'National / State Emergency Desk',
    phone: '112',
    phonePurpose: 'Single emergency number for Police, Fire & Medical assistance',
    phonePurposeBn: 'পুলিশ, দমকল ও চিকিৎসা জরুরি সহায়তার জন্য একক নম্বর',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '100', label: 'Police', labelBn: 'পুলিশ', isUniversalHelpline: true },
      { number: '101', label: 'Fire', labelBn: 'দমকল', isUniversalHelpline: true },
      { number: '108', label: 'Ambulance', labelBn: 'অ্যাম্বুলেন্স', isUniversalHelpline: true }
    ],
    address: 'Emergency Response Support System (West Bengal & Pan-India)',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'ERSS 112 (Ministry of Home Affairs)',
    sourceUrl: 'https://112.gov.in/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 1
  },
  {
    id: 'hl-108',
    name: 'Emergency Ambulance Helpline',
    nameBn: 'জরুরি অ্যাম্বুলেন্স হেল্পলাইন',
    category: 'ambulance',
    secondaryCategories: ['hospital'],
    jurisdiction: 'West Bengal / Jalpaiguri District',
    locality: 'Statewide Dispatch',
    phone: '108',
    phonePurpose: 'Medical emergencies, accidents & critical patient transport',
    phonePurposeBn: 'চিকিৎসা জরুরি অবস্থা, দুর্ঘটনা ও রোগী পরিবহন',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '102', label: 'Medical Transport / Maternal', labelBn: 'মাতৃযান / চিকিৎসা পরিবহন', isUniversalHelpline: true },
      { number: '112', label: 'Unified Emergency', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'West Bengal Emergency Ambulance Dispatch',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'West Bengal Police Emergency Dial',
    sourceUrl: 'https://wbpolice.gov.in/wbp/Common/WBP_Emergency_Dial.aspx',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 2
  },
  {
    id: 'hl-102',
    name: 'Medical Transport Ambulance (102)',
    nameBn: 'চিকিৎসা পরিবহন ও মাতৃযান (১০২)',
    category: 'ambulance',
    jurisdiction: 'West Bengal / Jalpaiguri District',
    locality: 'Statewide Dispatch',
    phone: '102',
    phonePurpose: 'Maternal, infant & general public medical transport',
    phonePurposeBn: 'প্রসূতি, নবজাতক ও সাধারণ চিকিৎসা পরিবহন',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '108', label: 'Emergency Ambulance', labelBn: 'জরুরি অ্যাম্বুলেন্স', isUniversalHelpline: true },
      { number: '112', label: 'Unified Emergency', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'State Health Transport Network, West Bengal',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'West Bengal Police Emergency Dial',
    sourceUrl: 'https://wbpolice.gov.in/wbp/Common/WBP_Emergency_Dial.aspx',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 3
  },
  {
    id: 'hl-100',
    name: 'Police Control Helpline (100)',
    nameBn: 'পুলিশ কন্ট্রোল হেল্পলাইন (১০০)',
    category: 'police',
    jurisdiction: 'West Bengal / All India',
    locality: 'Unified Police Line',
    phone: '100',
    phonePurpose: 'Immediate police assistance helpline',
    phonePurposeBn: 'তাৎক্ষণিক পুলিশ সহায়তার হেল্পলাইন',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true },
      { number: '03561-224725', label: 'Jalpaiguri Police Control Room', labelBn: 'জলপাইগুড়ি পুলিশ কন্ট্রোল রুম' }
    ],
    address: 'West Bengal Police Emergency Dial',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'West Bengal Police Emergency Dial',
    sourceUrl: 'https://wbpolice.gov.in/wbp/Common/WBP_Emergency_Dial.aspx',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 4
  },
  {
    id: 'hl-101',
    name: 'Fire Brigade Emergency Helpline (101)',
    nameBn: 'দমকল জরুরি হেল্পলাইন (১০১)',
    category: 'fire',
    jurisdiction: 'West Bengal / All India',
    locality: 'Unified Fire Service Line',
    phone: '101',
    phonePurpose: 'Fire, smoke, gas leak & rescue emergency dispatch',
    phonePurposeBn: 'আগুন, গ্যাস লিক ও উদ্ধার জরুরি সহায়তা',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '03561-229611', label: 'Jalpaiguri Fire Control Room', labelBn: 'জলপাইগুড়ি দমকল কন্ট্রোল রুম' },
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'West Bengal Fire & Emergency Services',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'West Bengal Police Emergency Dial',
    sourceUrl: 'https://wbpolice.gov.in/wbp/Common/WBP_Emergency_Dial.aspx',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 5
  },
  {
    id: 'hl-1091',
    name: 'Women Helpline (Police — 1091)',
    nameBn: 'মহিলা হেল্পলাইন (পুলিশ — ১০৯১)',
    category: 'women_safety',
    jurisdiction: 'West Bengal / All India',
    locality: 'Dedicated Helpline (Not a local station line)',
    phone: '1091',
    phonePurpose: 'Police emergency helpline for women in distress',
    phonePurposeBn: 'বিপদে পড়া মহিলাদের জন্য পুলিশ হেল্পলাইন',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '181', label: 'Women Helpline (181)', labelBn: 'মহিলা হেল্পলাইন (১৮১)', isUniversalHelpline: true },
      { number: '7810900187', label: 'Jalpaiguri Women Police Station', labelBn: 'জলপাইগুড়ি মহিলা থানা' },
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'West Bengal Police Women Distress Helpline',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'West Bengal Police Emergency Dial',
    sourceUrl: 'https://wbpolice.gov.in/wbp/Common/WBP_Emergency_Dial.aspx',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 6
  },
  {
    id: 'hl-181',
    name: 'Women Helpline (181)',
    nameBn: 'মহিলা হেল্পলাইন (১৮১)',
    category: 'women_safety',
    jurisdiction: 'All India / West Bengal',
    locality: 'Dedicated National/State Helpline',
    phone: '181',
    phonePurpose: 'Support, counselling & crisis response for women',
    phonePurposeBn: 'মহিলাদের সহায়তা, পরামর্শ ও জরুরি সুরক্ষা',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '1091', label: 'Police Women Helpline', labelBn: 'পুলিশ মহিলা হেল্পলাইন', isUniversalHelpline: true },
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'National / State Women Helpline (ERSS-integrated)',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'ERSS 112 (Ministry of Home Affairs)',
    sourceUrl: 'https://112.gov.in/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 7
  },
  {
    id: 'hl-1098',
    name: 'Childline India (1098)',
    nameBn: 'চাইল্ডলাইন ইন্ডিয়া (১০৯৮)',
    category: 'child_help',
    jurisdiction: 'All India / Jalpaiguri District',
    locality: 'National Child Protection Helpline',
    phone: '1098',
    phonePurpose: 'Emergency protection & assistance for children in need',
    phonePurposeBn: 'বিপদে পড়া বা অসহায় শিশুদের জরুরি সুরক্ষা',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true },
      { number: '7810900187', label: 'Jalpaiguri Women Police Station', labelBn: 'জলপাইগুড়ি মহিলা থানা' }
    ],
    address: 'National Child Helpline (integrated with 112 ERSS)',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'West Bengal Police Emergency Dial',
    sourceUrl: 'https://wbpolice.gov.in/wbp/Common/WBP_Emergency_Dial.aspx',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 8
  },
  {
    id: 'hl-1930',
    name: 'National Cyber Financial Fraud Helpline (1930)',
    nameBn: 'জাতীয় সাইবার আর্থিক প্রতারণা হেল্পলাইন (১৯৩০)',
    category: 'cybercrime',
    jurisdiction: 'All India / West Bengal',
    locality: 'National Helpline (Not local station direct line)',
    phone: '1930',
    phonePurpose: 'Immediate reporting of UPI, banking & online financial fraud',
    phonePurposeBn: 'UPI, ব্যাংকিং ও অনলাইন আর্থিক প্রতারণা দ্রুত রিপোর্ট করুন',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '7810900188', label: 'Jalpaiguri Cyber Crime Police Station', labelBn: 'জলপাইগুড়ি সাইবার ক্রাইম থানা' },
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'Indian Cyber Crime Coordination Centre (I4C), MHA',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'National Cyber Crime Reporting Portal',
    sourceUrl: 'https://cybercrime.gov.in/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 9
  },
  {
    id: 'hl-1077',
    name: 'District Disaster Management Helpline (1077)',
    nameBn: 'জেলা দুর্যোগ ব্যবস্থাপনা হেল্পলাইন (১০৭৭)',
    category: 'disaster',
    jurisdiction: 'Jalpaiguri District',
    locality: 'District Emergency Operations Centre (Toll-Free)',
    phone: '1077',
    phonePurpose: 'Short-code flood, storm & disaster helpline',
    phonePurposeBn: 'বন্যা, ঝড় ও দুর্যোগের টোল-ফ্রি সহায়তা নম্বর',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '9073936815', label: 'Jalpaiguri Disaster Control Room', labelBn: 'জলপাইগুড়ি দুর্যোগ কন্ট্রোল রুম' },
      { number: '03561-230780', label: 'EOC Landline 1', labelBn: 'কন্ট্রোল রুম ল্যান্ডলাইন ১' },
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'District Emergency Operations Centre, Jalpaiguri',
    is24x7: true,
    openingHours: 'Short code (use 9073936815 / 03561-230780 if busy)',
    openingHoursBn: 'সংক্ষিপ্ত নম্বর (ব্যস্ত থাকলে ৯০৭৩৯৩৬৮১৫)',
    sourceName: 'Jalpaiguri District Disaster Management',
    sourceUrl: 'https://jalpaiguri.gov.in/disaster-management-section/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 10
  },
  {
    id: 'hl-14567',
    name: 'Elderline — Senior Citizen Helpline (14567)',
    nameBn: 'এল্ডারলাইন — প্রবীণ নাগরিক হেল্পলাইন (১৪৫৬৭)',
    category: 'more_services',
    jurisdiction: 'All India / West Bengal',
    locality: 'National Senior Citizen Support',
    phone: '14567',
    phonePurpose: 'Guidance, pension info, legal aid & distress support for seniors',
    phonePurposeBn: 'প্রবীণদের পরামর্শ, আইনি সাহায্য ও জরুরি সহায়তা',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'Ministry of Social Justice & Empowerment / NISD',
    openingHours: 'Daily 8:00 AM – 8:00 PM (Toll-Free)',
    openingHoursBn: 'প্রতিদিন সকাল ৮টা – রাত ৮টা (টোল-ফ্রি)',
    sourceName: 'Department of Social Justice & Empowerment',
    sourceUrl: 'https://dosje.gov.in/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 11
  },
  {
    id: 'hl-19121',
    name: 'WBSEDCL Electricity Outage & Hazard Helpline',
    nameBn: 'WBSEDCL বিদ্যুৎ বিভ্রাট ও বিপদ হেল্পলাইন',
    category: 'more_services',
    secondaryCategories: ['disaster'],
    jurisdiction: 'West Bengal / Jalpaiguri District',
    locality: '24×7 Toll-Free Power Helpline',
    phone: '19121',
    phonePurpose: 'Report power outage, fallen live wires & transformer hazards',
    phonePurposeBn: 'বিদ্যুৎ বিভ্রাট, ছিঁড়ে পড়া তার ও বিপদ জানান',
    isUniversalHelpline: true,
    alternativePhones: [
      { number: '+91 89007 93503', label: 'WBSEDCL WhatsApp Care', labelBn: 'WBSEDCL হোয়াটসঅ্যাপ কেয়ার' },
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'West Bengal State Electricity Distribution Co. Ltd.',
    is24x7: true,
    openingHours: '24×7 Toll-Free',
    openingHoursBn: '২৪×৭ টোল-ফ্রি',
    sourceName: 'WBSEDCL Official Portal',
    sourceUrl: 'https://www.wbsedcl.in/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 12
  },

  // =========================================================================
  // LOCAL JALPAIGURI DISTRICT POLICE STATIONS (Published Direct Numbers)
  // =========================================================================
  {
    id: 'ps-district-control-room',
    name: 'Jalpaiguri District Police Control Room',
    nameBn: 'জলপাইগুড়ি জেলা পুলিশ কন্ট্রোল রুম',
    category: 'police',
    jurisdiction: 'Jalpaiguri District HQ',
    locality: 'Police HQ / Hakim Para',
    pincode: '735101',
    phone: '03561-224725',
    phonePurpose: 'District Police Control Room landline',
    phonePurposeBn: 'জেলা পুলিশ কন্ট্রোল রুম ল্যান্ডলাইন',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '9147889180', label: 'Control Room Mobile', labelBn: 'কন্ট্রোল রুম মোবাইল' },
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'Jalpaiguri District Police HQ, Hakim Para, Jalpaiguri 735101',
    lat: 26.5238,
    lng: 88.7273,
    coordinatesVerified: true,
    is24x7: true,
    openingHours: '24×7 Control Room',
    openingHoursBn: '২৪×৭ কন্ট্রোল রুম',
    sourceName: 'Jalpaiguri District Administration',
    sourceUrl: 'https://jalpaiguri.gov.in/disaster-management-section/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 15
  },
  {
    id: 'ps-kotwali-sadar',
    name: 'Kotwali Police Station',
    nameBn: 'কোতোয়ালি থানা',
    category: 'police',
    jurisdiction: 'Jalpaiguri Sadar & Municipality',
    locality: 'Court Compound / Hakim Para',
    pincode: '735101',
    phone: '7810900173',
    phonePurpose: 'Direct Police Station line',
    phonePurposeBn: 'সরাসরি থানা নম্বর',
    isUniversalHelpline: false,
    alternativePhones: POLICE_CONTROL_ROOM_ALTS,
    email: 'kotps2015@gmail.com',
    emailNote: 'Administrative email; not guaranteed to be monitored 24×7. Call 112 for emergencies.',
    emailNoteBn: 'প্রশাসনিক ইমেইল; সবসময় সঙ্গে সঙ্গে দেখা নাও হতে পারে। জরুরি অবস্থায় ১১২-এ কল করুন।',
    address: 'Jalpaiguri Sadar, Jalpaiguri, West Bengal 735101',
    lat: 26.5221,
    lng: 88.7254,
    coordinatesVerified: true,
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 20
  },
  {
    id: 'ps-women-jalpaiguri',
    name: 'Jalpaiguri Women Police Station',
    nameBn: 'জলপাইগুড়ি মহিলা থানা',
    category: 'women_safety',
    secondaryCategories: ['police', 'child_help'],
    jurisdiction: 'District Women Safety Jurisdiction',
    locality: 'Jalpaiguri Sadar',
    pincode: '735101',
    phone: '7810900187',
    phonePurpose: 'Direct Women Police Station line (use 1091/112 for urgent helpline)',
    phonePurposeBn: 'সরাসরি মহিলা থানা নম্বর (জরুরি হেল্পলাইন: ১০৯১ / ১১২)',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '1091', label: 'Women Helpline (Police)', labelBn: 'মহিলা হেল্পলাইন', isUniversalHelpline: true },
      { number: '181', label: 'Women Helpline (181)', labelBn: 'মহিলা হেল্পলাইন (১৮১)', isUniversalHelpline: true },
      ...POLICE_CONTROL_ROOM_ALTS
    ],
    email: 'womenpsjpg@gmail.com',
    emailNote: 'Administrative email; call 112 or 1091 for immediate danger.',
    emailNoteBn: 'প্রশাসনিক ইমেইল; তাৎক্ষণিক বিপদে ১১২ বা ১০৯১-এ কল করুন।',
    address: 'Jalpaiguri District Police Complex, Jalpaiguri, West Bengal 735101',
    lat: 26.5218,
    lng: 88.7262,
    coordinatesVerified: true,
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 21
  },
  {
    id: 'ps-cyber-crime-jpg',
    name: 'Jalpaiguri Cyber Crime Police Station',
    nameBn: 'জলপাইগুড়ি সাইবার ক্রাইম থানা',
    category: 'cybercrime',
    secondaryCategories: ['police'],
    jurisdiction: 'Jalpaiguri District Cyber Jurisdiction',
    locality: 'Hakim Para / Police HQ',
    pincode: '735101',
    phone: '7810900188',
    phonePurpose: 'Direct Cyber Crime Police Station line (use 1930 for financial fraud)',
    phonePurposeBn: 'সরাসরি সাইবার ক্রাইম থানা (আর্থিক প্রতারণা হেল্পলাইন: ১৯৩০)',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '1930', label: 'National Cyber Fraud Helpline', labelBn: 'জাতীয় সাইবার হেল্পলাইন', isUniversalHelpline: true },
      { number: '9147889183', label: 'Cyber Cell Alternate Line', labelBn: 'সাইবার সেল বিকল্প নম্বর' },
      ...POLICE_CONTROL_ROOM_ALTS
    ],
    email: 'cyberpsjpg@gmail.com',
    emailNote: 'For active UPI/bank fraud, call 1930 immediately and file at cybercrime.gov.in.',
    emailNoteBn: 'চলমান UPI/ব্যাংক প্রতারণায় সঙ্গে সঙ্গে ১৯৩০-এ কল করুন।',
    address: 'Jalpaiguri District Police HQ, Hakim Para, Jalpaiguri 735101',
    lat: 26.5238,
    lng: 88.7273,
    coordinatesVerified: true,
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 22
  },
  {
    id: 'ps-rajganj',
    name: 'Rajganj Police Station',
    nameBn: 'রাজগঞ্জ থানা',
    category: 'police',
    jurisdiction: 'Rajganj Block & Belakoba Belt',
    locality: 'Rajganj',
    pincode: '735134',
    phone: '7810900175',
    phonePurpose: 'Direct Police Station line',
    phonePurposeBn: 'সরাসরি থানা নম্বর',
    isUniversalHelpline: false,
    alternativePhones: POLICE_CONTROL_ROOM_ALTS,
    email: 'rajganjps2015@gmail.com',
    emailNote: 'Administrative email; call 112 for emergencies.',
    address: 'Rajganj, Jalpaiguri District, West Bengal 735134',
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 23
  },
  {
    id: 'ps-maynaguri',
    name: 'Maynaguri Police Station',
    nameBn: 'ময়নাগুড়ি থানা',
    category: 'police',
    jurisdiction: 'Maynaguri Block',
    locality: 'Maynaguri',
    pincode: '735224',
    phone: '7810900177',
    phonePurpose: 'Direct Police Station line',
    phonePurposeBn: 'সরাসরি থানা নম্বর',
    isUniversalHelpline: false,
    alternativePhones: POLICE_CONTROL_ROOM_ALTS,
    email: 'maynagurips@gmail.com',
    emailNote: 'Administrative email; call 112 for emergencies.',
    address: 'Maynaguri, Jalpaiguri District, West Bengal 735224',
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 24
  },
  {
    id: 'ps-dhupguri',
    name: 'Dhupguri Police Station',
    nameBn: 'ধূপগুড়ি থানা',
    category: 'police',
    jurisdiction: 'Dhupguri Sub-Division',
    locality: 'Dhupguri',
    pincode: '735210',
    phone: '7810900178',
    phonePurpose: 'Direct Police Station line',
    phonePurposeBn: 'সরাসরি থানা নম্বর',
    isUniversalHelpline: false,
    alternativePhones: POLICE_CONTROL_ROOM_ALTS,
    email: 'dhupguripsjpg@gmail.com',
    emailNote: 'Administrative email; call 112 for emergencies.',
    address: 'Dhupguri, Jalpaiguri District, West Bengal 735210',
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 25
  },
  {
    id: 'ps-banarhat',
    name: 'Banarhat Police Station',
    nameBn: 'বানারহাট থানা',
    category: 'police',
    jurisdiction: 'Banarhat Block',
    locality: 'Banarhat',
    pincode: '735202',
    phone: '7810900179',
    phonePurpose: 'Direct Police Station line',
    phonePurposeBn: 'সরাসরি থানা নম্বর',
    isUniversalHelpline: false,
    alternativePhones: POLICE_CONTROL_ROOM_ALTS,
    email: 'banarhatjpg@gmail.com',
    emailNote: 'Administrative email; call 112 for emergencies.',
    address: 'Banarhat, Jalpaiguri District, West Bengal 735202',
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 26
  },
  {
    id: 'ps-nagrakata',
    name: 'Nagrakata Police Station',
    nameBn: 'নাগরাকাটা থানা',
    category: 'police',
    jurisdiction: 'Nagrakata Block',
    locality: 'Nagrakata',
    pincode: '735225',
    phone: '7810900182',
    phonePurpose: 'Direct Police Station line',
    phonePurposeBn: 'সরাসরি থানা নম্বর',
    isUniversalHelpline: false,
    alternativePhones: POLICE_CONTROL_ROOM_ALTS,
    email: 'nagrakatapsjpg@gmail.com',
    emailNote: 'Administrative email; call 112 for emergencies.',
    address: 'Nagrakata, Jalpaiguri District, West Bengal 735225',
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 27
  },
  {
    id: 'ps-matelli',
    name: 'Matelli (Matiali) Police Station',
    nameBn: 'মেটেলি (মাটিয়ালি) থানা',
    category: 'police',
    jurisdiction: 'Matiali Block',
    locality: 'Matelli',
    pincode: '735223',
    phone: '7810900183',
    phonePurpose: 'Direct Police Station line',
    phonePurposeBn: 'সরাসরি থানা নম্বর',
    isUniversalHelpline: false,
    alternativePhones: POLICE_CONTROL_ROOM_ALTS,
    email: 'matelipswb@gmail.com',
    emailNote: 'Administrative email; call 112 for emergencies.',
    address: 'Matelli (Matiali), Jalpaiguri District, West Bengal 735223',
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 28
  },
  {
    id: 'ps-malbazar',
    name: 'Malbazar (Mal) Police Station',
    nameBn: 'মালবাজার থানা',
    category: 'police',
    jurisdiction: 'Mal Sub-Division',
    locality: 'Malbazar',
    pincode: '735221',
    phone: '7810900185',
    phonePurpose: 'Direct Police Station line',
    phonePurposeBn: 'সরাসরি থানা নম্বর',
    isUniversalHelpline: false,
    alternativePhones: POLICE_CONTROL_ROOM_ALTS,
    // Intentionally omitted: requires official confirmation from jalpaiguripolice.wb.gov.in
    email: undefined,
    emailNote: 'Official email requires confirmation from jalpaiguripolice.wb.gov.in.',
    emailNoteBn: 'সরকারি ইমেইল যাচাইয়ের অপেক্ষায় রয়েছে।',
    address: 'Malbazar, Jalpaiguri District, West Bengal 735221',
    sourceName: 'Jalpaiguri District Police',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    notes: 'Station email withheld pending direct confirmation against jalpaiguripolice.wb.gov.in.',
    priorityOrder: 29
  },

  // =========================================================================
  // LOCAL FIRE STATIONS (jalpaiguri.gov.in/public-utility-category/fire-station/)
  // =========================================================================
  {
    id: 'fire-jalpaiguri-hq',
    name: 'Jalpaiguri Fire Station (Control Room)',
    nameBn: 'জলপাইগুড়ি দমকল কেন্দ্র (কন্ট্রোল রুম)',
    category: 'fire',
    jurisdiction: 'Jalpaiguri Sadar',
    locality: 'Jalpaiguri Town',
    pincode: '735101',
    phone: '03561-229611',
    phonePurpose: 'Fire station control room landline',
    phonePurposeBn: 'দমকল কন্ট্রোল রুম ল্যান্ডলাইন',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '8584027266', label: 'Fire Station Mobile 1', labelBn: 'দমকল মোবাইল ১' },
      { number: '8584027267', label: 'Fire Station Mobile 2', labelBn: 'দমকল মোবাইল ২' },
      { number: '101', label: 'Fire Brigade Helpline', labelBn: 'দমকল হেল্পলাইন', isUniversalHelpline: true },
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'Post + District – Jalpaiguri, West Bengal, PIN 735101',
    sourceName: 'Jalpaiguri District Administration (Fire Stations)',
    sourceUrl: 'https://jalpaiguri.gov.in/public-utility-category/fire-station/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 30
  },
  {
    id: 'fire-dhupguri',
    name: 'Dhupguri Fire Station',
    nameBn: 'ধূপগুড়ি দমকল কেন্দ্র',
    category: 'fire',
    jurisdiction: 'Dhupguri Sub-Division',
    locality: 'Millpara, Dhupguri',
    pincode: '735210',
    phone: '03563-250001',
    phonePurpose: 'Fire station landline',
    phonePurposeBn: 'দমকল কেন্দ্র ল্যান্ডলাইন',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '8584027273', label: 'Fire Station Mobile 1', labelBn: 'দমকল মোবাইল ১' },
      { number: '8584027274', label: 'Fire Station Mobile 2', labelBn: 'দমকল মোবাইল ২' },
      ...FIRE_HELPLINE_ALTS
    ],
    address: 'NH 31, Millpara, Dhupguri, Dist: Jalpaiguri, West Bengal 735210',
    sourceName: 'Jalpaiguri District Administration (Fire Stations)',
    sourceUrl: 'https://jalpaiguri.gov.in/public-utility-category/fire-station/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 31
  },
  {
    id: 'fire-malbazar',
    name: 'Malbazar Fire Station',
    nameBn: 'মালবাজার দমকল কেন্দ্র',
    category: 'fire',
    jurisdiction: 'Mal Sub-Division',
    locality: 'Haihai Pathar, Malbazar',
    pincode: '735221',
    phone: '03562-255080',
    phonePurpose: 'Fire station landline',
    phonePurposeBn: 'দমকল কেন্দ্র ল্যান্ডলাইন',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '8584027271', label: 'Fire Station Mobile 1', labelBn: 'দমকল মোবাইল ১' },
      { number: '8584027272', label: 'Fire Station Mobile 2', labelBn: 'দমকল মোবাইল ২' },
      ...FIRE_HELPLINE_ALTS
    ],
    address: 'Haihai Pathar Tea Garden I.P., Malbazar, Dist: Jalpaiguri, WB 735221',
    sourceName: 'Jalpaiguri District Administration (Fire Stations)',
    sourceUrl: 'https://jalpaiguri.gov.in/public-utility-category/fire-station/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 32
  },
  {
    id: 'fire-maynaguri',
    name: 'Maynaguri Fire Station',
    nameBn: 'ময়নাগুড়ি দমকল কেন্দ্র',
    category: 'fire',
    jurisdiction: 'Maynaguri Block',
    locality: 'Uttar Mauamari, Maynaguri',
    pincode: '735224',
    phone: '03561-234088',
    phonePurpose: 'Fire station landline',
    phonePurposeBn: 'দমকল কেন্দ্র ল্যান্ডলাইন',
    isUniversalHelpline: false,
    alternativePhones: FIRE_HELPLINE_ALTS,
    address: 'Uttar Mauamari, Maynaguri, Dist: Jalpaiguri, West Bengal 735224',
    sourceName: 'Jalpaiguri District Administration (Fire Stations)',
    sourceUrl: 'https://jalpaiguri.gov.in/public-utility-category/fire-station/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 33
  },

  // =========================================================================
  // LOCAL GOVERNMENT HOSPITALS (jgmch.edu.in & jalpaiguri.gov.in)
  // =========================================================================
  {
    id: 'hosp-jgmch',
    name: 'Jalpaiguri Government Medical College & Hospital (JGMCH)',
    nameBn: 'জলপাইগুড়ি সরকারি মেডিকেল কলেজ ও হাসপাতাল',
    category: 'hospital',
    secondaryCategories: ['ambulance'],
    jurisdiction: 'Jalpaiguri District (Upgraded District Hospital)',
    locality: 'Hospital Road, Jalpaiguri',
    pincode: '735101',
    phone: '7478205691',
    phonePurpose: 'Published hospital emergency contact',
    phonePurposeBn: 'হাসপাতালের প্রকাশিত জরুরি যোগাযোগ নম্বর',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '8597965016', label: 'Hospital Emergency Alt.', labelBn: 'হাসপাতাল জরুরি বিকল্প নম্বর' },
      { number: '9733347243', label: 'MSVP Office (Administrative)', labelBn: 'MSVP দপ্তর (প্রশাসনিক)' },
      ...MEDICAL_HELPLINE_ALTS
    ],
    email: 'msvp.jalpaiguri2021@gmail.com',
    emailNote: 'MSVP administrative email — not for ambulance dispatch. Call 108 or 112 for emergencies.',
    emailNoteBn: 'MSVP প্রশাসনিক ইমেইল — অ্যাম্বুলেন্স ডিসপ্যাচের জন্য নয়। জরুরি অবস্থায় ১০৮ বা ১১২-এ কল করুন।',
    address: 'Hospital Road, District Health Administrative Building, Jalpaiguri, WB 735101',
    lat: 26.5204,
    lng: 88.7186,
    coordinatesVerified: true,
    sourceName: 'JGMCH Official Website',
    sourceUrl: 'https://jgmch.edu.in/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    notes: 'For ambulance transport call 108 or 112 directly; administrative contacts do not guarantee ambulance dispatch.',
    priorityOrder: 40
  },
  {
    id: 'hosp-dhupguri-rural',
    name: 'Dhupguri Rural Hospital',
    nameBn: 'ধূপগুড়ি গ্রামীণ হাসপাতাল',
    category: 'hospital',
    jurisdiction: 'Dhupguri Sub-Division',
    locality: 'Hospital Para, Sarada Palli',
    pincode: '735210',
    phone: '03563-250029',
    phonePurpose: 'Published hospital phone',
    phonePurposeBn: 'হাসপাতালের প্রকাশিত নম্বর',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '9830479695', label: 'Hospital Mobile Contact', labelBn: 'হাসপাতাল মোবাইল নম্বর' },
      ...MEDICAL_HELPLINE_ALTS
    ],
    address: 'Hospital Para, Sarada Palli, Dhupguri, Dist: Jalpaiguri, WB 735210',
    sourceName: 'Jalpaiguri District Administration (Hospitals)',
    sourceUrl: 'https://jalpaiguri.gov.in/public-utility-category/hospitals/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 41
  },
  {
    id: 'hosp-maynaguri-rural',
    name: 'Maynaguri Rural Hospital',
    nameBn: 'ময়নাগুড়ি গ্রামীণ হাসপাতাল',
    category: 'hospital',
    jurisdiction: 'Maynaguri Block',
    locality: 'Maynaguri',
    pincode: '735224',
    phone: '03561-233062',
    phonePurpose: 'Published hospital phone',
    phonePurposeBn: 'হাসপাতালের প্রকাশিত নম্বর',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '9475757275', label: 'Hospital Mobile Contact', labelBn: 'হাসপাতাল মোবাইল নম্বর' },
      ...MEDICAL_HELPLINE_ALTS
    ],
    address: 'Maynaguri, Jalpaiguri, West Bengal 735224',
    sourceName: 'Jalpaiguri District Administration (Hospitals)',
    sourceUrl: 'https://jalpaiguri.gov.in/public-utility-category/hospitals/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 42
  },
  {
    id: 'hosp-malbazar-rural',
    name: 'Malbazar Rural Hospital',
    nameBn: 'মালবাজার গ্রামীণ হাসপাতাল',
    category: 'hospital',
    jurisdiction: 'Mal Sub-Division',
    locality: 'NH 17, Mal Bazar',
    pincode: '735221',
    phone: '03562-255148',
    phonePurpose: 'Published hospital phone',
    phonePurposeBn: 'হাসপাতালের প্রকাশিত নম্বর',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '9434118146', label: 'Hospital Mobile Contact', labelBn: 'হাসপাতাল মোবাইল নম্বর' },
      ...MEDICAL_HELPLINE_ALTS
    ],
    address: 'NH 17, Mal Bazar, Dist: Jalpaiguri, West Bengal 735221',
    sourceName: 'Jalpaiguri District Administration (Hospitals)',
    sourceUrl: 'https://jalpaiguri.gov.in/public-utility-category/hospitals/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 43
  },

  // =========================================================================
  // DISASTER MANAGEMENT & DISTRICT ADMIN (jalpaiguri.gov.in)
  // =========================================================================
  {
    id: 'dis-jalpaiguri-eoc',
    name: 'Jalpaiguri District Disaster Management Control Room (EOC)',
    nameBn: 'জলপাইগুড়ি জেলা দুর্যোগ ব্যবস্থাপনা কন্ট্রোল রুম',
    category: 'disaster',
    jurisdiction: 'Jalpaiguri District',
    locality: 'Collectorate Complex, Hakim Para',
    pincode: '735101',
    phone: '9073936815',
    phonePurpose: 'District Emergency Operations Centre control number',
    phonePurposeBn: 'জেলা জরুরি অপারেশন সেন্টার কন্ট্রোল নম্বর',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '03561-230780', label: 'EOC Landline 1', labelBn: 'কন্ট্রোল রুম ল্যান্ডলাইন ১' },
      { number: '03561-230782', label: 'EOC Landline 2', labelBn: 'কন্ট্রোল রুম ল্যান্ডলাইন ২' },
      { number: '1077', label: 'Disaster Helpline', labelBn: 'দুর্যোগ হেল্পলাইন', isUniversalHelpline: true },
      { number: '112', label: 'Unified Emergency (ERSS)', labelBn: 'সমন্বিত জরুরি নম্বর', isUniversalHelpline: true }
    ],
    address: 'Office of the District Magistrate & Collector, Jalpaiguri, WB 735101',
    lat: 26.5236,
    lng: 88.7268,
    coordinatesVerified: true,
    sourceName: 'Jalpaiguri District Disaster Management',
    sourceUrl: 'https://jalpaiguri.gov.in/disaster-management-section/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 50
  },
  {
    id: 'dis-dm-office',
    name: 'Office of the District Magistrate, Jalpaiguri',
    nameBn: 'জেলা শাসকের দপ্তর, জলপাইগুড়ি',
    category: 'disaster',
    secondaryCategories: ['more_services'],
    jurisdiction: 'Jalpaiguri District',
    locality: 'Court Compound / Hakim Para',
    pincode: '735101',
    phone: '03561-230127',
    phonePurpose: 'District Magistrate general inquiry office',
    phonePurposeBn: 'জেলা শাসক দপ্তর সাধারণ অনুসন্ধান',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '03561-232017', label: 'SDO Sadar Sub-Division', labelBn: 'SDO সদর মহকুমা' },
      { number: '9475349346', label: 'SDO Sadar (Mobile)', labelBn: 'SDO সদর (মোবাইল)' },
      { number: '03562-796045', label: 'SDO Mal Sub-Division', labelBn: 'SDO মাল মহকুমা' },
      { number: '7586820433', label: 'SDO Dhupguri Sub-Division', labelBn: 'SDO ধূপগুড়ি মহকুমা' }
    ],
    email: 'dm-jlp@nic.in',
    emailNote: 'Official administrative email; not monitored as a live emergency line.',
    address: 'Collectorate Building, Jalpaiguri, West Bengal 735101',
    lat: 26.5236,
    lng: 88.7268,
    coordinatesVerified: true,
    sourceName: 'Jalpaiguri District Administration',
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 51
  },

  // =========================================================================
  // CIVIC & UTILITY SERVICES (Municipality & WBSEDCL)
  // =========================================================================
  {
    id: 'civic-municipality',
    name: 'Jalpaiguri Municipality (Water Supply & Civic)',
    nameBn: 'জলপাইগুড়ি পুরসভা (জল সরবরাহ ও নাগরিক সেবা)',
    category: 'more_services',
    jurisdiction: 'Jalpaiguri Municipality',
    locality: 'M.G. Road, Jalpaiguri',
    pincode: '735101',
    phone: '03561-231096',
    phonePurpose: 'Municipality office landline (water supply & civic complaints)',
    phonePurposeBn: 'পুরসভা দপ্তর ল্যান্ডলাইন (জল সরবরাহ ও নাগরিক অভিযোগ)',
    isUniversalHelpline: false,
    alternativePhones: [
      { number: '03561-230050', label: 'Municipality Alt. Landline 1', labelBn: 'পুরসভা বিকল্প ল্যান্ডলাইন ১' },
      { number: '03561-231107', label: 'Municipality Alt. Landline 2', labelBn: 'পুরসভা বিকল্প ল্যান্ডলাইন ২' }
    ],
    email: 'jalpaigurimunicipality@gmail.com',
    emailNote: 'Administrative email; not monitored continuously.',
    address: '1394, M.G. Road, P.O. & District – Jalpaiguri, West Bengal 735101',
    lat: 26.5214,
    lng: 88.7251,
    coordinatesVerified: true,
    sourceName: 'SUDA WB / Jalpaiguri Municipality',
    sourceUrl: 'https://jalpaigurimunicipality.org.in/',
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    verificationStatus: 'officially_published',
    priorityOrder: 60
  }
];

export const EMERGENCY_OFFICIAL_PORTALS: EmergencyPortalLink[] = [
  {
    id: 'portal-cybercrime',
    title: 'National Cybercrime Reporting Portal',
    titleBn: 'জাতীয় সাইবার ক্রাইম রিপোর্টিং পোর্টাল',
    description: 'File official complaints for UPI/bank fraud, phishing, impersonation, and online harassment. Call 1930 immediately for active financial fraud.',
    descriptionBn: 'UPI/ব্যাংক প্রতারণা, ফিশিং বা অনলাইন হয়রানির সরকারি অভিযোগ জানান। চলমান আর্থিক প্রতারণায় দ্রুত ১৯৩০-এ কল করুন।',
    url: 'https://cybercrime.gov.in/',
    displayUrl: 'cybercrime.gov.in',
    authority: 'Ministry of Home Affairs (I4C)',
    relatedHelpline: '1930',
    category: 'cybercrime'
  },
  {
    id: 'portal-ceir',
    title: 'Sanchar Saathi / CEIR (Block Lost/Stolen Mobile)',
    titleBn: 'সঞ্চার সাথী / CEIR (হারানো বা চুরি ফোন ব্লক)',
    description: 'Request official IMEI blocking for lost or stolen mobile phones and trace connections issued in your name. Requires police complaint copy for blocking.',
    descriptionBn: 'হারানো বা চুরি হওয়া মোবাইলের IMEI ব্লক করুন ও আপনার নামের সিম যাচাই করুন।',
    url: 'https://ceir.sancharsaathi.gov.in/',
    displayUrl: 'ceir.sancharsaathi.gov.in',
    authority: 'Department of Telecommunications (DoT)',
    category: 'more_services'
  },
  {
    id: 'portal-112',
    title: 'ERSS 112 Official Portal',
    titleBn: 'ERSS ১১২ সরকারি পোর্টাল',
    description: 'Information about India’s unified emergency response system for Police, Fire, Medical, and Women/Child assistance.',
    descriptionBn: 'পুলিশ, দমকল, চিকিৎসা ও নারী/শিশু জরুরি সহায়তার সমন্বিত জাতীয় ব্যবস্থা সম্পর্কে জানুন।',
    url: 'https://112.gov.in/',
    displayUrl: '112.gov.in',
    authority: 'Ministry of Home Affairs',
    relatedHelpline: '112',
    category: 'police'
  },
  {
    id: 'portal-wbsedcl',
    title: 'WBSEDCL Official Portal (Power & Hazards)',
    titleBn: 'WBSEDCL সরকারি পোর্টাল (বিদ্যুৎ ও বিপদ)',
    description: 'Official West Bengal electricity utility portal for outage complaints, billing support, and safety notices.',
    descriptionBn: 'বিদ্যুৎ বিভ্রাট, বিল সহায়তা ও নিরাপত্তা বিজ্ঞপ্তির জন্য সরকারি পোর্টাল।',
    url: 'https://www.wbsedcl.in/',
    displayUrl: 'wbsedcl.in',
    authority: 'WBSEDCL',
    relatedHelpline: '19121',
    category: 'more_services'
  },
  {
    id: 'portal-jpg-police',
    title: 'Jalpaiguri District Police',
    titleBn: 'জলপাইগুড়ি জেলা পুলিশ',
    description: 'Official police station contacts, jurisdiction notices, and citizen safety advisories for Jalpaiguri.',
    descriptionBn: 'জলপাইগুড়ি জেলা পুলিশের সরকারি থানা তালিকা ও নাগরিক সুরক্ষা নির্দেশিকা।',
    url: 'https://jalpaiguripolice.wb.gov.in/PoliceStations',
    displayUrl: 'jalpaiguripolice.wb.gov.in',
    authority: 'West Bengal Police',
    category: 'police'
  },
  {
    id: 'portal-jpg-disaster',
    title: 'Jalpaiguri Disaster Management',
    titleBn: 'জলপাইগুড়ি দুর্যোগ ব্যবস্থাপনা',
    description: 'Official district emergency operations centre contacts and flood preparedness bulletins.',
    descriptionBn: 'জেলা দুর্যোগ কন্ট্রোল রুম নম্বর ও বন্যা প্রস্তুতি সংক্রান্ত সরকারি তথ্য।',
    url: 'https://jalpaiguri.gov.in/disaster-management-section/',
    displayUrl: 'jalpaiguri.gov.in',
    authority: 'Jalpaiguri District Administration',
    relatedHelpline: '1077',
    category: 'disaster'
  }
];

export const EMERGENCY_SPECIAL_SECTIONS: EmergencySpecialSection[] = [
  {
    id: 'spec-women',
    title: 'Women Safety',
    titleBn: 'মহিলা সুরক্ষা',
    summary: '24×7 police and support helplines plus the direct Jalpaiguri Women Police Station contact.',
    summaryBn: '২৪×৭ পুলিশ ও সহায়তা হেল্পলাইন এবং জলপাইগুড়ি মহিলা থানার সরাসরি নম্বর।',
    category: 'women_safety',
    helplines: [
      { number: '1091', label: 'Women Helpline (Police)', labelBn: 'পুলিশ মহিলা হেল্পলাইন' },
      { number: '181', label: 'Women Helpline (181)', labelBn: 'মহিলা হেল্পলাইন (১৮১)' },
      { number: '7810900187', label: 'Jalpaiguri Women PS', labelBn: 'জলপাইগুড়ি মহিলা থানা' }
    ]
  },
  {
    id: 'spec-child',
    title: 'Child Protection',
    titleBn: 'শিশু সুরক্ষা',
    summary: 'Immediate emergency support for missing, abused, or vulnerable children across Jalpaiguri.',
    summaryBn: 'নিখোঁজ বা বিপদে পড়া শিশুদের তাৎক্ষণিক জরুরি সুরক্ষা ও সহায়তা।',
    category: 'child_help',
    helplines: [
      { number: '1098', label: 'Childline India', labelBn: 'চাইল্ডলাইন ইন্ডিয়া' },
      { number: '112', label: 'Unified Emergency', labelBn: 'সমন্বিত জরুরি নম্বর' }
    ]
  },
  {
    id: 'spec-assault',
    title: 'Support & Safety Resources',
    titleBn: 'ব্যক্তিগত সহায়তা ও সুরক্ষা',
    summary: 'Discreet access to trauma medical care, crisis helplines, and confidential safety guidance.',
    summaryBn: 'গোপনীয় ও সম্মানজনক জরুরি সুরক্ষা, চিকিৎসা সেবা ও আইনি সহায়তার তথ্য।',
    category: 'women_safety',
    discreet: true,
    safetyNote: 'MYJPG never publishes private reports to JPG Connect or public notifications.',
    safetyNoteBn: 'কোনো ব্যক্তিগত অভিযোগ কখনোই JPG Connect বা পাবলিক নোটিফিকেশনে প্রকাশ করা হয় না।',
    helplines: [
      { number: '112', label: 'Immediate Emergency', labelBn: 'তাৎক্ষণিক জরুরি নম্বর' },
      { number: '181', label: 'Crisis Helpline (181)', labelBn: 'সংকট হেল্পলাইন (১৮১)' },
      { number: '7478205691', label: 'JGMCH Emergency', labelBn: 'JGMCH জরুরি বিভাগ' }
    ],
    navigateView: 'sexual-violence-support'
  },
  {
    id: 'spec-cyber',
    title: 'Cybercrime & Financial Fraud',
    titleBn: 'সাইবার ক্রাইম ও আর্থিক প্রতারণা',
    summary: 'Call 1930 immediately if money was debited via UPI, OTP, or phishing. Never share banking passwords, PINs, or OTPs with anyone.',
    summaryBn: 'UPI, OTP বা ফিশিংয়ে টাকা কাটা গেলে দ্রুত ১৯৩০-এ কল করুন। কখনোই পাসওয়ার্ড, পিন বা OTP শেয়ার করবেন না।',
    category: 'cybercrime',
    helplines: [
      { number: '1930', label: 'Cyber Fraud Helpline', labelBn: 'সাইবার প্রতারণা হেল্পলাইন' },
      { number: '7810900188', label: 'Jalpaiguri Cyber PS', labelBn: 'জলপাইগুড়ি সাইবার থানা' }
    ],
    portalUrl: 'https://cybercrime.gov.in/',
    portalLabel: 'cybercrime.gov.in'
  },
  {
    id: 'spec-seniors',
    title: 'Senior Citizens (Elderline)',
    titleBn: 'প্রবীণ নাগরিক (এল্ডারলাইন)',
    summary: 'Support for neglect, abuse, medical guidance, pension queries, and emotional assistance (8 AM – 8 PM).',
    summaryBn: 'প্রবীণ নাগরিকদের আইনি, পেনশন ও নিরাপত্তা সহায়তা (সকাল ৮টা – রাত ৮টা)।',
    category: 'more_services',
    helplines: [
      { number: '14567', label: 'Elderline (Toll-Free)', labelBn: 'এল্ডারলাইন (টোল-ফ্রি)' },
      { number: '112', label: 'Immediate Emergency', labelBn: 'তাৎক্ষণিক জরুরি নম্বর' }
    ]
  },
  {
    id: 'spec-disaster',
    title: 'Flood & Disaster Management',
    titleBn: 'বন্যা ও দুর্যোগ ব্যবস্থাপনা',
    summary: 'District Emergency Operations Centre contacts for Teesta/Karala floods, storms, and landslide warnings.',
    summaryBn: 'বন্যা, ঝড় ও দুর্যোগের জন্য জেলা জরুরি কন্ট্রোল রুমের নম্বরসমূহ।',
    category: 'disaster',
    helplines: [
      { number: '9073936815', label: 'Jalpaiguri EOC Control', labelBn: 'জেলা দুর্যোগ কন্ট্রোল রুম' },
      { number: '03561-230780', label: 'EOC Landline', labelBn: 'কন্ট্রোল রুম ল্যান্ডলাইন' },
      { number: '1077', label: 'Disaster Helpline', labelBn: 'দুর্যোগ হেল্পলাইন' }
    ],
    portalUrl: 'https://jalpaiguri.gov.in/disaster-management-section/',
    portalLabel: 'jalpaiguri.gov.in',
    navigateView: 'alerts'
  },
  {
    id: 'spec-mobile',
    title: 'Lost or Stolen Mobile Phones',
    titleBn: 'হারানো বা চুরি হওয়া মোবাইল ফোন',
    summary: 'File a police report and request official IMEI blocking via DoT Sanchar Saathi / CEIR.',
    summaryBn: 'থানায় অভিযোগ জানান এবং DoT সঞ্চার সাথী / CEIR পোর্টালে IMEI ব্লক করুন।',
    category: 'cybercrime',
    helplines: [
      { number: '7810900173', label: 'Kotwali PS (Sadar)', labelBn: 'কোতোয়ালি থানা (সদর)' }
    ],
    portalUrl: 'https://ceir.sancharsaathi.gov.in/',
    portalLabel: 'ceir.sancharsaathi.gov.in'
  },
  {
    id: 'spec-electricity',
    title: 'Electricity-Related Hazards',
    titleBn: 'বিদ্যুৎ-সংক্রান্ত বিপদ ও বিভ্রাট',
    summary: 'Stay away from fallen wires or submerged poles. Report hazards immediately to WBSEDCL.',
    summaryBn: 'ছিঁড়ে পড়া তার বা জলে ডোবা খুঁটি থেকে দূরে থাকুন এবং দ্রুত WBSEDCL-এ জানান।',
    category: 'more_services',
    helplines: [
      { number: '19121', label: 'WBSEDCL 24×7 Toll-Free', labelBn: 'WBSEDCL ২৪×৭ টোল-ফ্রি' },
      { number: '112', label: 'Immediate Danger', labelBn: 'তাৎক্ষণিক বিপদে ১১২' }
    ],
    portalUrl: 'https://www.wbsedcl.in/',
    portalLabel: 'wbsedcl.in'
  },
  {
    id: 'spec-water',
    title: 'Municipal Water & Civic Issues',
    titleBn: 'পুরসভার জল সরবরাহ ও নাগরিক সমস্যা',
    summary: 'Jalpaiguri Municipality office landlines for water supply disruptions, drainage, and civic issues.',
    summaryBn: 'জল সরবরাহ ব্যাহত, নিকাশি ও অন্যান্য নাগরিক সমস্যার জন্য পুরসভা নম্বর।',
    category: 'more_services',
    helplines: [
      { number: '03561-231096', label: 'Municipality Line 1', labelBn: 'পুরসভা নম্বর ১' },
      { number: '03561-230050', label: 'Municipality Line 2', labelBn: 'পুরসভা নম্বর ২' }
    ],
    portalUrl: 'https://jalpaigurimunicipality.org.in/',
    portalLabel: 'jalpaigurimunicipality.org.in',
    navigateView: 'report-problem'
  }
];
