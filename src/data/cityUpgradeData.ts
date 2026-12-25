import {
  BloodBankRecord,
  BloodCampRecord,
  BskCentreRecord,
  DisasterAlertRecord,
  ElectricityOfficeRecord,
  KrishiAdvisory,
  KrishiServiceCenter,
  LocalHaatRecord,
  PoliceStationRecord,
  PublicTransportHubRecord,
  SourceRecordMetadata,
  TourismPlaceRecord,
  WaterSupplierRecord
} from '../types/cityUpgrade';

export const VERIFIED_SOURCE_REGISTRY: SourceRecordMetadata[] = [
  {
    id: 'src-jalpaiguri-district',
    title: 'Jalpaiguri District Administration Portal',
    category: 'Government & District',
    locality: 'Jalpaiguri Sadar',
    geoCoverage: 'Jalpaiguri District',
    sourceUrl: 'https://jalpaiguri.gov.in/',
    publisher: 'District Magistrate & Collector, Jalpaiguri',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified',
    notes: 'Official district notices, tourism directory, BSK & public welfare orders.'
  },
  {
    id: 'src-jalpaiguri-municipality',
    title: 'Jalpaiguri Municipality Portal',
    category: 'Municipal Services',
    locality: 'Municipality Complex, Jalpaiguri',
    geoCoverage: 'Jalpaiguri City',
    sourceUrl: 'https://jalpaigurimunicipality.org.in/jm2021/',
    publisher: 'Jalpaiguri Municipality / UDMA WB',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified',
    notes: 'Property tax, trade licence, birth/death certificates, building plan & civic services.'
  },
  {
    id: 'src-jalpaiguri-police',
    title: 'Jalpaiguri District Police',
    category: 'Safety & Emergency',
    locality: 'Kotwali & District HQ',
    geoCoverage: 'Jalpaiguri District',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/',
    publisher: 'West Bengal Police — Jalpaiguri',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified',
    notes: 'Police station directories, traffic advisories & public safety helpline links.'
  },
  {
    id: 'src-wb-edistrict',
    title: 'WB e-District Citizen Services',
    category: 'Government Documents',
    locality: 'West Bengal',
    geoCoverage: 'West Bengal',
    sourceUrl: 'https://edistrict.wb.gov.in/',
    publisher: 'Department of IT & Electronics, Govt of WB',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-bsk-wb',
    title: 'Bangla Sahayata Kendra (BSK)',
    category: 'Government Service Centres',
    locality: 'Jalpaiguri District & Blocks',
    geoCoverage: 'West Bengal',
    sourceUrl: 'https://bsk.wb.gov.in/',
    publisher: 'Government of West Bengal',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-wbsedcl',
    title: 'WBSEDCL Vidyut Sahayogi & Consumer Portal',
    category: 'Electricity Services',
    locality: 'Jalpaiguri Division',
    geoCoverage: 'West Bengal',
    sourceUrl: 'https://www.wbsedcl.in/',
    publisher: 'West Bengal State Electricity Distribution Co. Ltd.',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-wb-food',
    title: 'WB Food & Supplies / Aamar Ration',
    category: 'Ration & Food Services',
    locality: 'Jalpaiguri',
    geoCoverage: 'West Bengal',
    sourceUrl: 'https://food.wb.gov.in/',
    publisher: 'Department of Food & Supplies, Govt of WB',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-kvk-jalpaiguri',
    title: 'Krishi Vigyan Kendra (KVK) Jalpaiguri',
    category: 'Krishi Connect',
    locality: 'Ramshai, Maynaguri Block',
    geoCoverage: 'Jalpaiguri District',
    sourceUrl: 'https://www.jalpaigurikvk.co.in/',
    publisher: 'WBUAFS — Jalpaiguri KVK',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified',
    notes: 'Crop advisories, tea & paddy IPM, livestock & fisheries training.'
  },
  {
    id: 'src-matir-katha',
    title: 'Matir Katha — WB Agriculture Department',
    category: 'Krishi Connect',
    locality: 'West Bengal',
    geoCoverage: 'West Bengal',
    sourceUrl: 'https://matirkatha.wb.gov.in/',
    publisher: 'Department of Agriculture, Govt of WB',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-enam-agmarknet',
    title: 'eNAM & Open Government Data (AGMARKNET)',
    category: 'Krishi Market Prices',
    locality: 'Jalpaiguri & North Bengal Mandis',
    geoCoverage: 'National',
    sourceUrl: 'https://www.enam.gov.in/',
    publisher: 'Ministry of Agriculture & Farmers Welfare / data.gov.in',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-eraktkosh',
    title: 'eRaktKosh Centralized Blood Bank Network',
    category: 'Blood & Healthcare',
    locality: 'Jalpaiguri',
    geoCoverage: 'National',
    sourceUrl: 'https://eraktkosh.mohfw.gov.in/',
    publisher: 'Ministry of Health & Family Welfare, Govt of India',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-sachet-ndma',
    title: 'SACHET — NDMA Early Warning & Disaster Portal',
    category: 'Disaster & City Alerts',
    locality: 'Jalpaiguri & Sub-Himalayan WB',
    geoCoverage: 'National',
    sourceUrl: 'https://sachet.ndma.gov.in/',
    publisher: 'National Disaster Management Authority (NDMA)',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-nbstc',
    title: 'North Bengal State Transport Corporation (NBSTC)',
    category: 'Public Transport',
    locality: 'Jalpaiguri Bus Terminus & Siliguri Corridor',
    geoCoverage: 'North Bengal',
    sourceUrl: 'https://www.nbstc.in/',
    publisher: 'NBSTC, Govt of West Bengal',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-ntes',
    title: 'Indian Railways NTES & RailOne Inquiry',
    category: 'Public Transport',
    locality: 'JPG / JPE / NJP Stations',
    geoCoverage: 'National',
    sourceUrl: 'https://enquiry.indianrail.gov.in/',
    publisher: 'CRIS / Indian Railways',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'src-wb-tourism',
    title: 'West Bengal Tourism & Jalpaiguri Eco-Tourism',
    category: 'Tourism & Discover',
    locality: 'Jalpaiguri, Lataguri & Gorumara',
    geoCoverage: 'West Bengal',
    sourceUrl: 'https://www.wbtourism.gov.in/',
    publisher: 'Department of Tourism, Govt of WB',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  }
];

export const VERIFIED_KRISHI_ADVISORIES: KrishiAdvisory[] = [
  {
    id: 'krishi-adv-tea-winter',
    crop: 'Tea',
    area: 'Jalpaiguri Sadar, Rajganj & Mal',
    season: 'Winter / Cool Dry Spell',
    title: 'Tea Garden Pruning, Shade Management & Red Spider Mite Check',
    titleBn: 'চা বাগানে ছাঁটাই, ছায়া গাছ ব্যবস্থাপনা ও লাল মাকড়সা পর্যবেক্ষণ',
    summary: 'Follow light skiff / pruning hygiene for Terai–Dooars tea bushes and monitor dry spells for mites with KVK-approved cultural control.',
    summaryBn: 'তরাই–ডুয়ার্স অঞ্চলের চা গাছে শীতকালীন হালকা ছাঁটাই ও শুষ্ক আবহাওয়ায় মাকড়সার আক্রমণ পর্যবেক্ষণ করুন।',
    guidanceSteps: [
      'Complete dead-wood removal and maintain clean drainage channels before pre-monsoon showers.',
      'Inspect lower leaves in dry pockets for Red Spider Mite early before applying any plant-protection spray.',
      'Consult Jalpaiguri KVK (Ramshai) or Tea Board local advisory officer for approved MRL-compliant dosages.'
    ],
    guidanceStepsBn: [
      'শুকনো ডালপালা পরিষ্কার ও নিকাশি নালা ঠিক রাখুন।',
      'যেকোনো স্প্রে ব্যবহারের আগে কেকেভি বা টি বোর্ডের অনুমোদিত মাত্রা যাচাই করুন।'
    ],
    publisher: 'Jalpaiguri KVK & Matir Katha WB',
    sourceUrl: 'https://www.jalpaigurikvk.co.in/',
    issuedAt: '2026-12-15',
    lastUpdated: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-adv-paddy-boro',
    crop: 'Paddy',
    area: 'Maynaguri, Dhupguri & Jalpaiguri Sadar',
    season: 'Rabi / Boro Nursery & Transplanting',
    title: 'Boro Paddy Seedbed Preparation & Cold Injury Protection',
    titleBn: 'বোরো ধান বীজতলা তৈরি ও শীতের ক্ষতি থেকে সুরক্ষা',
    summary: 'Protect Boro rice nursery beds during foggy Jalpaiguri nights with thin water cover and balanced basal phosphate nutrition.',
    summaryBn: 'জলপাইগুড়ির কুয়াশাচ্ছন্ন রাতে বোরো ধানের বীজতলায় হালকা জল ধরে রাখুন এবং অনুমোদিত সার প্রয়োগ করুন।',
    guidanceSteps: [
      'Treat healthy certified seed (e.g., Satabdi / IET-4786 / district KVK-recommended varieties) before sowing.',
      'Cover nursery beds in severe cold waves with transparent polythene overnight and uncover during daytime.',
      'Keep 2–3 cm standing water overnight and drain excess morning chill water.'
    ],
    guidanceStepsBn: [
      'বপনের আগে প্রত্যয়িত বীজ শোধন করুন।',
      'অতিরিক্ত ঠান্ডায় রাতে পাতলা পলিথিন দিয়ে বীজতলা ঢেকে সকালে খুলে দিন।'
    ],
    publisher: 'Matir Katha — Dept of Agriculture WB',
    sourceUrl: 'https://matirkatha.wb.gov.in/',
    issuedAt: '2026-12-18',
    lastUpdated: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-adv-potato-blight',
    crop: 'Potato',
    area: 'Dhupguri, Maynaguri & Belakoba',
    season: 'Rabi Season',
    title: 'Late Blight Vigilance in Foggy & Dew-Heavy Mornings',
    titleBn: 'কুয়াশা ও শিশিরভেজা সকালে আলুর নাবি ধসা রোগ সতর্কতা',
    summary: 'Prolonged fog and morning dew in North Bengal trigger Late Blight risk. Monitor foliage and maintain proper ridge drainage.',
    summaryBn: 'উত্তরবঙ্গের ঘন কুয়াশায় আলু গাছে নাবি ধসা (Late Blight) রোগের ঝুঁকি বাড়ে। নিয়মিত পাতা পরীক্ষা করুন।',
    guidanceSteps: [
      'Inspect lower leaves every 2–3 days especially after foggy mornings.',
      'Avoid excessive late-evening overhead irrigation when heavy fog persists.',
      'Seek local ADO / Jalpaiguri KVK guidance immediately if dark water-soaked lesions appear.'
    ],
    publisher: 'Jalpaiguri KVK / Matir Katha',
    sourceUrl: 'https://matirkatha.wb.gov.in/',
    issuedAt: '2026-12-19',
    lastUpdated: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-adv-jute-planning',
    crop: 'Jute',
    area: 'Jalpaiguri Sadar & Rajganj',
    season: 'Pre-Kharif Soil Preparation',
    title: 'Seed Sourcing & Soil Testing Ahead of Jute Sowing',
    titleBn: 'পাট চাষের আগে মাটি পরীক্ষা ও উন্নত বীজ সংগ্রহ',
    summary: 'Test soil pH in acidic North Bengal sandy-loam fields and plan liming if recommended by soil health cards.',
    summaryBn: 'জলপাইগুড়ির অম্লীয় মাটিতে পাট বপনের আগে মাটি পরীক্ষা করিয়ে সয়েল হেলথ কার্ড অনুযায়ী চুন প্রয়োগের পরিকল্পনা করুন।',
    guidanceSteps: [
      'Collect representative soil samples to 15 cm depth for district soil testing lab.',
      'Book certified JRO-524 / JRO-204 varieties through block agriculture offices or registered dealers.'
    ],
    publisher: 'Jalpaiguri KVK',
    sourceUrl: 'https://www.jalpaigurikvk.co.in/',
    issuedAt: '2026-12-10',
    lastUpdated: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-adv-vegetables-winter',
    crop: 'Vegetables',
    area: 'Jalpaiguri, Mohitnagar & Paharpur',
    season: 'Winter Vegetables',
    title: 'Brinjal, Cauliflower & Tomato Integrated Pest Monitoring',
    titleBn: 'শীতকালীন বেগুন, ফুলকপি ও টমেটোর সমন্বিত বালাই ব্যবস্থাপনা',
    summary: 'Use pheromone traps and yellow sticky traps to cut fruit-borer & whitefly losses safely without over-spraying.',
    summaryBn: 'ফেরোমন ফাঁদ ও হলুদ আঠালো ফাঁদ ব্যবহার করে নিরাপদ উপায়ে সবজি ফসলের পোকা দমন করুন।',
    guidanceSteps: [
      'Install 4–5 pheromone traps per bigha for brinjal shoot & fruit borer monitoring.',
      'Harvest ripe vegetables after waiting out approved pre-harvest safety intervals.'
    ],
    publisher: 'Matir Katha WB',
    sourceUrl: 'https://matirkatha.wb.gov.in/',
    issuedAt: '2026-12-17',
    lastUpdated: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-adv-fruits-pineapple',
    crop: 'Fruits',
    area: 'Rajganj, Mohitnagar & Berubari',
    season: 'Winter / Year-Round',
    title: 'Pineapple & Areca-Banana Intercropping Moisture Care',
    titleBn: 'আনারস ও সুপারি–কলা মিশ্র চাষে আর্দ্রতা সংরক্ষণ',
    summary: 'Use organic mulching between pineapple rows and clean banana suckers for bunchy-top inspection.',
    summaryBn: 'শীতকালীন শুষ্ক সময়ে আনারস ও কলার জমিতে জৈব মালচিং দিয়ে মাটির রস ধরে রাখুন।',
    guidanceSteps: [
      'Apply dried weed-free mulch around young fruit plants.',
      'Remove virus-affected banana suckers promptly and use disease-free planting material.'
    ],
    publisher: 'Jalpaiguri KVK',
    sourceUrl: 'https://www.jalpaigurikvk.co.in/',
    issuedAt: '2026-12-12',
    lastUpdated: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-adv-livestock-winter',
    crop: 'Livestock',
    area: 'Jalpaiguri District',
    season: 'Winter Care',
    title: 'Cattle Shed Warmth & Seasonal FMD/HS Vaccination Reminder',
    titleBn: 'শীতকালে গোয়ালঘরের উষ্ণতা ও গবাদিপশুর টিকাকরণ সতর্কতা',
    summary: 'Prevent winter drafts in cattle/goat sheds and verify free Block Livestock Development Officer (BLDO) vaccination camps.',
    summaryBn: 'শীতল হাওয়া থেকে গবাদিপশুকে বাঁচাতে গোয়ালঘর ঢেকে রাখুন এবং ব্লক প্রাণীসম্পদ অফিসে টিকাকরণের সময় জেনে নিন।',
    guidanceSteps: [
      'Use dry straw bedding and gunny/tarpaulin curtains at night.',
      'Provide lukewarm drinking water and clean dry fodder.'
    ],
    publisher: 'WBUAFS / Jalpaiguri KVK',
    sourceUrl: 'https://www.jalpaigurikvk.co.in/',
    issuedAt: '2026-12-16',
    lastUpdated: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-adv-fisheries-pond',
    crop: 'Fisheries',
    area: 'Maynaguri, Sadar & Teesta Basin',
    season: 'Winter Pond Management',
    title: 'Epizootic Ulcerative Syndrome (EUS) Prevention in Winter Ponds',
    titleBn: 'শীতকালীন পুকুরে মাছের ক্ষত রোগ প্রতিরোধ ব্যবস্থা',
    summary: 'Winter low water temperature raises fungal/bacterial ulcer risk. Check pond pH and limit organic overfeeding.',
    summaryBn: 'শীতকালে জল ঠান্ডা থাকায় পুকুরে ক্ষত রোগ বাড়তে পারে। চুন প্রয়োগ ও পরিমিত খাবার নিশ্চিত করুন।',
    guidanceSteps: [
      'Check morning dissolved oxygen and avoid excessive raw manure in cold months.',
      'Contact the nearest Block Fishery Extension Officer or KVK Fisheries unit if lesions appear.'
    ],
    publisher: 'Jalpaiguri KVK Fisheries Unit',
    sourceUrl: 'https://www.jalpaigurikvk.co.in/',
    issuedAt: '2026-12-14',
    lastUpdated: '2026-12-22',
    verificationStatus: 'verified'
  }
];

export const VERIFIED_KRISHI_CENTERS: KrishiServiceCenter[] = [
  {
    id: 'krishi-ctr-kvk-ramshai',
    name: 'Krishi Vigyan Kendra (KVK), Jalpaiguri',
    nameBn: 'কৃষি বিজ্ঞান কেন্দ্র (কেভিকে), জলপাইগুড়ি (রামশাই)',
    serviceType: 'Farming Training Centre',
    locality: 'Ramshai, Maynaguri Block',
    address: 'P.O. Ramshai, District Jalpaiguri, West Bengal 735219',
    lat: 26.7062,
    lng: 88.8548,
    openingHours: 'Mon–Fri 10:00 AM – 5:00 PM (Govt Holidays Closed)',
    servicesOffered: ['Soil Testing Lab', 'Crop & Tea Advisory', 'Farmer Training', 'Plant Clinic'],
    publisher: 'WBUAFS / Jalpaiguri KVK',
    sourceUrl: 'https://www.jalpaigurikvk.co.in/',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-ctr-soil-lab-sadar',
    name: 'District Soil Testing & Agriculture Complex, Mohitnagar',
    nameBn: 'জেলা মাটি পরীক্ষা ও কৃষি ভবন, মোহিতনগর',
    serviceType: 'Soil Testing Centre',
    locality: 'Mohitnagar, Jalpaiguri',
    address: 'Mohitnagar Agriculture Farm Complex, Jalpaiguri, WB 735102',
    lat: 26.5485,
    lng: 88.6982,
    openingHours: 'Mon–Fri 10:30 AM – 5:00 PM',
    servicesOffered: ['Soil Health Card Testing', 'Seed Certification Guidance', 'Matir Katha Helpdesk'],
    publisher: 'Department of Agriculture, Govt of WB',
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-ctr-vet-sadar',
    name: 'State Veterinary Hospital, Jalpaiguri Sadar',
    nameBn: 'সরকারি প্রাণী হাসপাতাল, জলপাইগুড়ি সদর',
    serviceType: 'Veterinary Facility',
    locality: 'Hospital Para, Jalpaiguri',
    address: 'Station Road / Hospital Road, Jalpaiguri, WB 735101',
    lat: 26.5191,
    lng: 88.7204,
    openingHours: 'Mon–Sat 9:00 AM – 4:00 PM',
    servicesOffered: ['Livestock Treatment', 'Vaccination & Immunization', 'Artificial Insemination'],
    publisher: 'ARD Department, Govt of WB',
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'krishi-ctr-paddy-sadar',
    name: 'Jalpaiguri Regulated Market & Paddy Procurement Hub (CPC)',
    nameBn: 'জলপাইগুড়ি কৃষক বাজার ও ধান সংগ্রহ কেন্দ্র',
    serviceType: 'Paddy Procurement Centre',
    locality: 'Dinbazar / Paharpur Corridor',
    address: 'Krishak Bazar / Regulated Market Yard, Jalpaiguri 735101',
    lat: 26.5112,
    lng: 88.7115,
    openingHours: 'Seasonal Procurement Hours (Check WB e-Paddy Portal)',
    servicesOffered: ['MSP Paddy Procurement Registration', 'Krishak Bazar Stalls', 'eNAM Yard'],
    publisher: 'WB Food & Supplies / ePaddy',
    sourceUrl: 'https://procurement.wbfood.in/',
    lastCheckedAt: '2026-12-22',
    verificationStatus: 'verified'
  }
];

export const VERIFIED_BLOOD_BANKS: BloodBankRecord[] = [
  {
    id: 'bb-jalpaiguri-medical-college',
    name: 'Jalpaiguri Government Medical College & Hospital Blood Bank',
    nameBn: 'জলপাইগুড়ি সরকারি মেডিকেল কলেজ ও জেলা হাসপাতাল ব্লাড ব্যাংক',
    type: 'Government',
    district: 'Jalpaiguri',
    locality: 'Hospital Para',
    address: 'Hospital Road, Jalpaiguri District Hospital Campus, WB 735101',
    lat: 26.5204,
    lng: 88.7186,
    phone: '03561-224005',
    openingHours: 'Open 24×7 (Emergency Blood Issue & Component Unit)',
    is24x7: true,
    eraktkoshUrl: 'https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/stockAvailability.cnt',
    componentsAvailable: ['Whole Blood', 'PRBC', 'Platelets', 'Plasma'],
    stockUpdatedAt: undefined, // Never fabricate live units; check eRaktKosh or call desk directly
    sourceName: 'eRaktKosh / Dept of Health & Family Welfare WB',
    sourceUrl: 'https://eraktkosh.mohfw.gov.in/',
    lastVerifiedAt: '2026-12-22',
    verificationStatus: 'verified'
  },
  {
    id: 'bb-super-speciality-jalpaiguri',
    name: 'Super Speciality Hospital Blood Storage Unit, Jalpaiguri',
    nameBn: 'সুপার স্পেশালিটি হাসপাতাল ব্লাড স্টোরেজ ইউনিট, জলপাইগুড়ি',
    type: 'Hospital Attached',
    district: 'Jalpaiguri',
    locality: 'Biswa Bangla Krirangan Road / Paharpur',
    address: 'Jalpaiguri Super Speciality Hospital Campus, Jalpaiguri 735101',
    lat: 26.5125,
    lng: 88.7042,
    phone: '03561-224001',
    openingHours: '24×7 Hospital Coordination Desk (Verify live availability via call / eRaktKosh)',
    is24x7: true,
    eraktkoshUrl: 'https://eraktkosh.mohfw.gov.in/',
    componentsAvailable: ['Whole Blood', 'PRBC'],
    sourceName: 'Jalpaiguri Health Administration / eRaktKosh',
    sourceUrl: 'https://eraktkosh.mohfw.gov.in/',
    lastVerifiedAt: '2026-12-22',
    verificationStatus: 'verified'
  }
];

export const VERIFIED_BLOOD_CAMPS: BloodCampRecord[] = [];

export const VERIFIED_DISASTER_ALERTS: DisasterAlertRecord[] = [];

export const VERIFIED_BSK_CENTRES: BskCentreRecord[] = [
  {
    id: 'bsk-jalpaiguri-collectorate',
    name: 'Bangla Sahayata Kendra — District Collectorate & Sadar',
    nameBn: 'বাংলা সহায়তা কেন্দ্র — জেলা শাসক দপ্তর ও সদর',
    blockOrMunicipality: 'Jalpaiguri Sadar / Municipality',
    locality: 'Court Compound, Hakim Para',
    address: 'Collectorate Building Complex, Jalpaiguri 735101',
    lat: 26.5236,
    lng: 88.7268,
    openingHours: 'Mon–Fri 10:00 AM – 5:00 PM',
    servicesAvailable: [
      'Caste & Income Certificate Help',
      'Lakshmir Bhandar & Swasthya Sathi',
      'e-District Services',
      'Krishak Bandhu & Ration Card Help'
    ],
    sourceUrl: 'https://bsk.wb.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'bsk-jalpaiguri-municipality',
    name: 'Bangla Sahayata Kendra — Jalpaiguri Municipality Counter',
    nameBn: 'বাংলা সহায়তা কেন্দ্র — জলপাইগুড়ি পুরসভা',
    blockOrMunicipality: 'Jalpaiguri Municipality',
    locality: 'Thana Road / Municipality More',
    address: 'Jalpaiguri Municipality Building, Jalpaiguri 735101',
    lat: 26.5214,
    lng: 88.7251,
    openingHours: 'Mon–Sat (First Half Sat) 10:00 AM – 5:00 PM',
    servicesAvailable: [
      'Birth & Death Certificate Support',
      'Municipal Property Tax Assistance',
      'Trade Licence & Civic Applications'
    ],
    sourceUrl: 'https://bsk.wb.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'bsk-sadar-bdo',
    name: 'Bangla Sahayata Kendra — Jalpaiguri Sadar BDO Office',
    nameBn: 'বাংলা সহায়তা কেন্দ্র — জলপাইগুড়ি সদর বিডিও অফিস',
    blockOrMunicipality: 'Jalpaiguri Sadar Block',
    locality: 'BDO Office Complex / Paharpur',
    address: 'Jalpaiguri Sadar Block Development Office, Jalpaiguri 735101',
    lat: 26.5089,
    lng: 88.7095,
    openingHours: 'Mon–Fri 10:00 AM – 5:00 PM',
    servicesAvailable: [
      'Panchayat & Rural Welfare Schemes',
      'Ration & Social Pension Help',
      'Scholarship Form Support'
    ],
    sourceUrl: 'https://bsk.wb.gov.in/',
    lastVerifiedAt: '2026-12-22'
  }
];

export const VERIFIED_ELECTRICITY_OFFICES: ElectricityOfficeRecord[] = [
  {
    id: 'wbsedcl-jalpaiguri-ccc',
    name: 'WBSEDCL Jalpaiguri Town Customer Care Centre (CCC)',
    officeType: 'Customer Care Centre',
    locality: 'Club Road / Kadamtala',
    address: 'WBSEDCL Divisional Complex, Club Road, Jalpaiguri 735101',
    lat: 26.5245,
    lng: 88.7258,
    phone: '19121',
    helpline: '19121 (24×7 Toll-Free Outage Helpline) / +91 89007 93503 (WhatsApp Care)',
    openingHours: 'Mon–Fri 10:00 AM – 5:00 PM (Outage Helpline 24×7)',
    portalUrl: 'https://www.wbsedcl.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'wbsedcl-mohitnagar-ccc',
    name: 'WBSEDCL Mohitnagar / Paharpur Customer Care Centre',
    officeType: 'Customer Care Centre',
    locality: 'Mohitnagar',
    address: 'NH-31D / Mohitnagar Feeder Office, Jalpaiguri 735102',
    lat: 26.5441,
    lng: 88.6994,
    phone: '19121',
    helpline: '19121 (WBSEDCL Vidyut Sahayogi)',
    openingHours: 'Mon–Fri 10:00 AM – 5:00 PM',
    portalUrl: 'https://www.wbsedcl.in/',
    lastVerifiedAt: '2026-12-22'
  }
];

export const VERIFIED_WATER_SUPPLIERS: WaterSupplierRecord[] = [];

export const VERIFIED_LOCAL_HAATS: LocalHaatRecord[] = [
  {
    id: 'haat-dinbazar',
    name: 'Dinbazar Daily Market & Haat',
    nameBn: 'দিনবাজার দৈনিক বাজার ও হাট',
    locality: 'Dinbazar',
    address: 'Dinbazar Main Market, Jalpaiguri 735101',
    lat: 26.5194,
    lng: 88.7295,
    operatingDays: ['Daily (Morning & Evening)'],
    openingHours: '6:30 AM – 1:30 PM, 4:30 PM – 9:00 PM',
    specialties: ['Fresh Vegetables', 'Teesta Fish Market', 'Spices', 'Grocery & Household'],
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'haat-station-road-boubazar',
    name: 'Station Road / Boubazar Morning Market',
    nameBn: 'স্টেশন রোড / বৌবাজার সকালের বাজার',
    locality: 'Station Road',
    address: 'Near Jalpaiguri Town Station, Station Road, Jalpaiguri 735101',
    lat: 26.5142,
    lng: 88.7229,
    operatingDays: ['Daily Morning'],
    openingHours: '6:00 AM – 12:30 PM',
    specialties: ['Local Farm Greens', 'Fresh Fish', 'Poultry & Fruits'],
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'haat-belakoba',
    name: 'Belakoba Weekly & Agri Haat',
    nameBn: 'বেলাকোবা সাপ্তাহিক হাট',
    locality: 'Belakoba',
    address: 'Belakoba Bazar, Jalpaiguri Block, WB 735133',
    lat: 26.5825,
    lng: 88.5872,
    operatingDays: ['Bi-weekly Haat (Confirm local haat calendar)'],
    openingHours: '7:00 AM – 4:00 PM',
    specialties: ['Farm Produce', 'Cattle Fodder', 'Rural Crafts & Grains'],
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastVerifiedAt: '2026-12-22'
  }
];

export const VERIFIED_PUBLIC_TRANSPORT_HUBS: PublicTransportHubRecord[] = [
  {
    id: 'pt-nbstc-kadamtala',
    name: 'NBSTC Jalpaiguri Bus Terminus (Kadamtala / Bowbazar)',
    nameBn: 'এনবিএসটিসি জলপাইগুড়ি বাস টার্মিনাস',
    hubType: 'Bus Stand',
    locality: 'Kadamtala',
    address: 'NBSTC Central Bus Stand, Jalpaiguri 735101',
    lat: 26.5218,
    lng: 88.7261,
    operator: 'North Bengal State Transport Corporation (NBSTC)',
    publishedTimingsNote: 'Frequent Siliguri, Cooch Behar, Alipurduar, Malbazar & Kolkata Rocket services. Check NBSTC official portal for departure charts.',
    officialScheduleUrl: 'https://www.nbstc.in/',
    bookingOrTrackingUrl: 'https://www.nbstc.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'pt-rail-jpg-town',
    name: 'Jalpaiguri Town Railway Station (JPG)',
    nameBn: 'জলপাইগুড়ি টাউন রেলওয়ে স্টেশন (JPG)',
    hubType: 'Railway Station',
    locality: 'Station Road',
    address: 'Station Road, Jalpaiguri 735101',
    lat: 26.5131,
    lng: 88.7221,
    operator: 'Northeast Frontier Railway (Indian Railways)',
    publishedTimingsNote: 'For live train running status and exact platform schedules, use official NTES or RailOne app.',
    officialScheduleUrl: 'https://enquiry.indianrail.gov.in/',
    bookingOrTrackingUrl: 'https://enquiry.indianrail.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'pt-rail-jpe-road',
    name: 'Jalpaiguri Road Railway Station (JPE)',
    nameBn: 'জলপাইগুড়ি রোড রেলওয়ে স্টেশন (JPE)',
    hubType: 'Railway Station',
    locality: 'Jalpaiguri Road / Sen Para',
    address: 'Jalpaiguri Road Station Approach, Jalpaiguri 735101',
    lat: 26.5356,
    lng: 88.7164,
    operator: 'Northeast Frontier Railway (Indian Railways)',
    publishedTimingsNote: 'Major long-distance & express halt serving Jalpaiguri. Verify live status on official NTES.',
    officialScheduleUrl: 'https://enquiry.indianrail.gov.in/',
    bookingOrTrackingUrl: 'https://enquiry.indianrail.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'pt-toto-kadamtala-hub',
    name: 'Kadamtala & Thana More Toto / Auto Stand',
    nameBn: 'কদমতলা ও থানা মোড় টোটো ও অটো স্ট্যান্ড',
    hubType: 'Taxi & Auto Stand',
    locality: 'Kadamtala',
    address: 'Kadamtala Junction, Jalpaiguri 735101',
    lat: 26.5228,
    lng: 88.7245,
    operator: 'Local City Auto & E-Rickshaw Stand',
    publishedTimingsNote: 'Shared city routes toward Station Road, Hospital Para, Siliguri More & Paharpur.',
    lastVerifiedAt: '2026-12-22'
  }
];

export const VERIFIED_TOURISM_PLACES: TourismPlaceRecord[] = [
  {
    id: 'tour-rajbari-dighi',
    name: 'Jalpaiguri Rajbari Palace & Dighi',
    nameBn: 'জলপাইগুড়ি রাজবাড়ি ও দীঘি',
    category: 'Local Heritage',
    locality: 'Rajbari Para',
    district: 'Jalpaiguri',
    address: 'Rajbari Para, Jalpaiguri, West Bengal 735101',
    lat: 26.5182,
    lng: 88.7189,
    distanceFromCityNote: '1.2 km from Kadamtala',
    description: 'Historic Baikunthapur Rajbari palace gateway, heritage pond (Rajbari Dighi), and leafy lakeside promenade in central Jalpaiguri.',
    descriptionBn: 'ঐতিহাসিক বৈকুণ্ঠপুর রাজবাড়ির তোরণ, বিশাল দীঘি ও শান্ত পরিবেশের জনপ্রিয় ঐতিহ্যবাহী স্থান।',
    visitingHours: 'Open Daily (Best daylight hours: 6:00 AM – 6:30 PM)',
    entryFeeNote: 'Free public access to Rajbari Park & lakeside area',
    sourceName: 'Jalpaiguri District Administration',
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'tour-teesta-udyan',
    name: 'Teesta Udyan & Riverfront Promenade',
    nameBn: 'তিস্তা উদ্যান ও নদীপাড়',
    category: 'Parks & Recreation',
    locality: 'Teesta Embankment / Pandapara',
    district: 'Jalpaiguri',
    address: 'Teesta River Embankment Road, Jalpaiguri 735101',
    lat: 26.5295,
    lng: 88.7382,
    distanceFromCityNote: '2.5 km from city centre',
    description: 'Popular riverside park along the Teesta River embankment ideal for family walks, sunset views, and children’s recreation.',
    descriptionBn: 'তিস্তা নদীর পাড়ে পরিবারসহ ভ্রমণ ও বিকালের অবসরের জনপ্রিয় উদ্যান।',
    visitingHours: '6:00 AM – 7:30 PM (Verify local park gate timings)',
    entryFeeNote: 'Check gate counter for nominal park entry fee if applicable',
    sourceName: 'Jalpaiguri District Tourism Directory',
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'tour-jubilee-park',
    name: 'Jubilee Park & Karala Riverside',
    nameBn: 'জুবিলি পার্ক ও করলা নদীপাড়',
    category: 'Family-friendly',
    locality: 'Paharpur / Jubilee Park',
    district: 'Jalpaiguri',
    address: 'Jubilee Park, Jalpaiguri, West Bengal 735101',
    lat: 26.5078,
    lng: 88.7165,
    distanceFromCityNote: '2.1 km from Station Road',
    description: 'Green civic park by the Karala River offering open lawns, kids’ play zones, and peaceful family picnic space.',
    descriptionBn: 'করলা নদীর ধারে সবুজে ঘেরা পারিবারিক উদ্যান ও পিকনিক স্পট।',
    visitingHours: 'Daylight Hours (Approx. 7:00 AM – 6:00 PM)',
    entryFeeNote: 'Nominal municipal park entry ticket at gate',
    sourceName: 'Jalpaiguri Municipality & District Tourism',
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'tour-gorumara-lataguri',
    name: 'Gorumara National Park & Lataguri Eco-Tourism',
    nameBn: 'গরুমারা জাতীয় উদ্যান ও লাটাগুড়ি ইকো-ট্যুরিজম',
    category: 'Nature & Tourism',
    locality: 'Lataguri, Jalpaiguri District',
    district: 'Jalpaiguri',
    address: 'Lataguri Nature Interpretation Centre, Jalpaiguri, WB 735219',
    lat: 26.7069,
    lng: 88.7694,
    distanceFromCityNote: 'Approx. 35 km north of Jalpaiguri town',
    description: 'Renowned Dooars wildlife reserve known for one-horned rhinoceros, elephant corridors, watchtowers (Jatraprasad, Medhla, Chukchuki), and Murti river valleys.',
    descriptionBn: 'ডুয়ার্সের বিখ্যাত অভয়ারণ্য—একশৃঙ্গ গণ্ডার, হাতির করিডোর এবং মূর্তি নদীর প্রাকৃতিক সৌন্দর্য।',
    visitingHours: 'Safari slots morning & afternoon (Permit required from Lataguri NIC)',
    seasonalRestrictions: 'Closed annually during monsoon from June 16 to September 15 per WB Forest Department rules. Weekly Thursday closure may apply — check official permit portal.',
    entryFeeNote: 'Official forest safari & watchtower permit fees set by WB Forest Dept',
    officialBookingUrl: 'https://www.wbtourism.gov.in/',
    sourceName: 'West Bengal Tourism & Forest Department',
    sourceUrl: 'https://www.wbtourism.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'tour-gajoldoba-bhorer-alo',
    name: 'Gajoldoba Teesta Barrage & Bhorer Alo Mega Tourism Hub',
    nameBn: 'গজলডোবা তিস্তা ব্যারেজ ও ভোরের আলো পর্যটন কেন্দ্র',
    category: 'Weekend Destinations',
    locality: 'Gajoldoba, Rajganj Block',
    district: 'Jalpaiguri',
    address: 'Bhorer Alo Tourism Hub, Gajoldoba, District Jalpaiguri 735135',
    lat: 26.7536,
    lng: 88.5877,
    distanceFromCityNote: 'Approx. 32 km from Jalpaiguri town',
    description: 'Scenic Teesta Barrage reservoir famous for winter migratory birds, boating, and WB Tourism Bhorer Alo cottages.',
    descriptionBn: 'শীতকালীন পরিযায়ী পাখি, নৌকাবিহার ও ভোরের আলো পর্যটন কেন্দ্রের জন্য বিখ্যাত।',
    visitingHours: '6:00 AM – 6:00 PM (Migratory bird season: Nov–Feb)',
    entryFeeNote: 'Free barrage access; boating & WBTDCL cottage bookings charged separately',
    officialBookingUrl: 'https://www.wbtourism.gov.in/',
    sourceName: 'West Bengal Tourism Development Corporation',
    sourceUrl: 'https://www.wbtourism.gov.in/',
    lastVerifiedAt: '2026-12-22'
  },
  {
    id: 'tour-bhramari-devi-bodaganj',
    name: 'Bhramari Devi Shakti Peeth (Trisrota, Bodaganj)',
    nameBn: 'ত্রিস্রোতা ভ্রামরী দেবী শক্তিপীঠ (বোদাগঞ্জ)',
    category: 'Local Heritage',
    locality: 'Bodaganj, Shikarpur',
    district: 'Jalpaiguri',
    address: 'Bodaganj, Jalpaiguri District, WB 735133',
    lat: 26.6475,
    lng: 88.6224,
    distanceFromCityNote: 'Approx. 22 km from Jalpaiguri town',
    description: 'Sacred 51 Shakti Peetha temple near Baikunthapur Forest and the Teesta River attracting pilgrims across North Bengal.',
    descriptionBn: 'বৈকুণ্ঠপুর বনাঞ্চল ও তিস্তা নদীর তীরে অবস্থিত পবিত্র ৫১ সতীপীঠের অন্যতম তীর্থস্থান।',
    visitingHours: '5:30 AM – 8:30 PM Daily',
    entryFeeNote: 'Free entry',
    sourceName: 'Jalpaiguri District Tourism Portal',
    sourceUrl: 'https://jalpaiguri.gov.in/',
    lastVerifiedAt: '2026-12-22'
  }
];

export const VERIFIED_JALPAIGURI_POLICE_STATIONS: PoliceStationRecord[] = [
  {
    id: 'ps-kotwali-sadar',
    name: 'Kotwali Police Station',
    nameBn: 'কোতোয়ালি থানা',
    locality: 'Jalpaiguri Sadar',
    address: 'Jalpaiguri Sadar, Jalpaiguri, West Bengal 735101',
    lat: 26.5221,
    lng: 88.7254,
    phone: '7810900173',
    email: 'kotps2015@gmail.com',
    emergencyDial: '112',
    jurisdiction: 'Jalpaiguri Municipality & Sadar Town',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  },
  {
    id: 'ps-women-jalpaiguri',
    name: 'Jalpaiguri Women Police Station',
    nameBn: 'জলপাইগুড়ি মহিলা থানা',
    locality: 'Jalpaiguri Sadar',
    address: 'Jalpaiguri District Police Complex, Jalpaiguri 735101',
    lat: 26.5218,
    lng: 88.7262,
    phone: '7810900187',
    email: 'womenpsjpg@gmail.com',
    emergencyDial: '1091 / 112',
    jurisdiction: 'District Women Safety Jurisdiction',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  },
  {
    id: 'ps-cyber-crime-jpg',
    name: 'Jalpaiguri Cyber Crime Police Station',
    nameBn: 'জলপাইগুড়ি সাইবার ক্রাইম থানা',
    locality: 'Hakim Para / Police HQ',
    address: 'Jalpaiguri District Police HQ, Hakim Para, Jalpaiguri 735101',
    lat: 26.5238,
    lng: 88.7273,
    phone: '7810900188',
    email: 'cyberpsjpg@gmail.com',
    emergencyDial: '1930 / 112',
    jurisdiction: 'Jalpaiguri District Cyber & Financial Fraud Jurisdiction',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  },
  {
    id: 'ps-rajganj',
    name: 'Rajganj Police Station',
    nameBn: 'রাজগঞ্জ থানা',
    locality: 'Rajganj',
    address: 'Rajganj, Jalpaiguri District 735134',
    lat: 26.5542,
    lng: 88.5173,
    phone: '7810900175',
    email: 'rajganjps2015@gmail.com',
    emergencyDial: '112',
    jurisdiction: 'Rajganj Block & Belakoba Belt',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  },
  {
    id: 'ps-maynaguri',
    name: 'Maynaguri Police Station',
    nameBn: 'ময়নাগুড়ি থানা',
    locality: 'Maynaguri',
    address: 'Maynaguri, Jalpaiguri District 735224',
    lat: 26.565,
    lng: 88.818,
    phone: '7810900177',
    email: 'maynagurips@gmail.com',
    emergencyDial: '112',
    jurisdiction: 'Maynaguri Block',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  },
  {
    id: 'ps-dhupguri',
    name: 'Dhupguri Police Station',
    nameBn: 'ধূপগুড়ি থানা',
    locality: 'Dhupguri',
    address: 'Dhupguri, Jalpaiguri District 735210',
    lat: 26.588,
    lng: 89.012,
    phone: '7810900178',
    email: 'dhupguripsjpg@gmail.com',
    emergencyDial: '112',
    jurisdiction: 'Dhupguri Sub-Division',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  },
  {
    id: 'ps-banarhat',
    name: 'Banarhat Police Station',
    nameBn: 'বানারহাট থানা',
    locality: 'Banarhat',
    address: 'Banarhat, Jalpaiguri District 735202',
    lat: 26.783,
    lng: 89.026,
    phone: '7810900179',
    email: 'banarhatjpg@gmail.com',
    emergencyDial: '112',
    jurisdiction: 'Banarhat Block',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  },
  {
    id: 'ps-nagrakata',
    name: 'Nagrakata Police Station',
    nameBn: 'নাগরাকাটা থানা',
    locality: 'Nagrakata',
    address: 'Nagrakata, Jalpaiguri District 735225',
    lat: 26.876,
    lng: 88.902,
    phone: '7810900182',
    email: 'nagrakatapsjpg@gmail.com',
    emergencyDial: '112',
    jurisdiction: 'Nagrakata Block',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  },
  {
    id: 'ps-matelli',
    name: 'Matelli (Matiali) Police Station',
    nameBn: 'মেটেলি (মাটিয়ালি) থানা',
    locality: 'Matelli',
    address: 'Matelli (Matiali), Jalpaiguri District 735223',
    lat: 26.898,
    lng: 88.789,
    phone: '7810900183',
    email: 'matelipswb@gmail.com',
    emergencyDial: '112',
    jurisdiction: 'Matiali Block',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  },
  {
    id: 'ps-malbazar',
    name: 'Malbazar (Mal) Police Station',
    nameBn: 'মালবাজার থানা',
    locality: 'Malbazar',
    address: 'Malbazar, Jalpaiguri District 735221',
    lat: 26.866,
    lng: 88.742,
    phone: '7810900185',
    emergencyDial: '112',
    jurisdiction: 'Mal Sub-Division',
    sourceUrl: 'https://jalpaiguripolice.wb.gov.in/PoliceStations'
  }
];
