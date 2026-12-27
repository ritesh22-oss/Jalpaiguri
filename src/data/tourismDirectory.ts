import type { TourismCategory, TourismPlaceRecord } from '../types/cityUpgrade';
import { VERIFIED_TOURISM_PLACES } from './cityUpgradeData';

export const tourismCategories = [
  'Local Heritage', 'Religious Places', 'Parks & Recreation', 'Nature & Wildlife', 'Rivers & Bridges',
  'Photography Spots', 'Weekend Destinations', 'Wellness & Spa', 'Upcoming Events',
] as const satisfies readonly TourismCategory[];

export function tourismCategory(category: TourismCategory): TourismCategory {
  if (category === 'Nature & Tourism') return 'Nature & Wildlife';
  if (category === 'Family-friendly') return 'Parks & Recreation';
  return category;
}

export function tourismQuery(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

const verified: Pick<TourismPlaceRecord, 'id' | 'name' | 'nameBn' | 'category' | 'locality' | 'district' | 'description' | 'descriptionBn' | 'sourceUrl' | 'sourceName' | 'scope' | 'aliases'>[] = [
  {
    id: 'tour-devi-chaudhurani-goshala', name: 'Devi Chaudhurani Temple', nameBn: 'দেবী চৌধুরানী মন্দির',
    aliases: ['Devi Chowdhurani Temple', 'Goshala More Temple'], category: 'Religious Places',
    locality: 'Goshala More', district: 'Jalpaiguri', scope: 'town', sourceName: 'Jalpaiguri District Administration',
    sourceUrl: 'https://jalpaiguri.gov.in/nptcujt-bn/',
    description: 'A historic temple at Goshala More, named in the district’s proposed heritage tour.',
    descriptionBn: 'গোশালা মোড়ের ঐতিহাসিক মন্দির। জেলার প্রস্তাবিত ঐতিহ্য ভ্রমণপথে এর উল্লেখ আছে।',
  },
  {
    id: 'tour-suntalekhola', name: 'Suntalekhola', nameBn: 'সুনতালেখোলা',
    aliases: ['Suntaleykhola', 'Suntale Khola'], category: 'Weekend Destinations',
    locality: 'Suntalekhola, Dooars foothills', district: 'Kalimpong', scope: 'regional', sourceName: 'Kalimpong District Administration',
    sourceUrl: 'https://kalimpong.gov.in/forest/',
    description: 'A forest destination with eco-tourism cottages listed by the Kalimpong Forest Division.',
    descriptionBn: 'কালিম্পং বনবিভাগের তালিকাভুক্ত ইকো-ট্যুরিজম কটেজসহ একটি বনাঞ্চল।',
  },
  {
    id: 'tour-jalpesh-shiva-temple', name: 'Jalpesh Shiva Temple', nameBn: 'জল্পেশ শিব মন্দির',
    aliases: ['Jalpesh Mandir', 'Jalpes Temple'], category: 'Religious Places', locality: 'Maynaguri',
    district: 'Jalpaiguri', scope: 'district', sourceName: 'Incredible India and Jalpaiguri District',
    sourceUrl: 'https://www.incredibleindia.gov.in/en/west-bengal/darjeeling/jalpaiguri',
    description: 'A Shiva temple near Maynaguri and a pilgrimage destination in Jalpaiguri district.',
    descriptionBn: 'ময়নাগুড়ির কাছে জলপাইগুড়ি জেলার একটি শিব মন্দির ও তীর্থস্থান।',
  },
  {
    id: 'tour-chapramari-sanctuary', name: 'Chapramari Wildlife Sanctuary', nameBn: 'চাপড়ামারি বন্যপ্রাণী অভয়ারণ্য',
    aliases: ['Chapramari Forest', 'Chapramari WLS'], category: 'Nature & Wildlife', locality: 'Nagrakata block',
    district: 'Jalpaiguri', scope: 'district', sourceName: 'Botanical Survey of India',
    sourceUrl: 'https://bsi.gov.in/uploads/documents/publications/e-publications/english/Flora_of_Chapramari_WLS.pdf',
    description: 'A forest sanctuary in the eastern Himalayan foothills, with the Murti River along its western side.',
    descriptionBn: 'পূর্ব হিমালয়ের পাদদেশের বন অভয়ারণ্য। এর পশ্চিম দিক দিয়ে মূর্তি নদী বয়ে গেছে।',
  },
  {
    id: 'tour-murti-riverside', name: 'Murti Riverside', nameBn: 'মূর্তি নদীর পাড়',
    aliases: ['Murti River', 'Murti Forest Bungalow'], category: 'Rivers & Bridges', locality: 'Murti, Dooars',
    district: 'Jalpaiguri', scope: 'district', sourceName: 'West Bengal Department of Tourism',
    sourceUrl: 'https://www.wbtourism.gov.in/topDestination/details1?id=63f727b026aa768e5903e7e8&template_id=1',
    description: 'A Dooars riverside area near Chapramari and Gorumara, with forest scenery and a forest bungalow.',
    descriptionBn: 'চাপড়ামারি ও গরুমারার কাছে ডুয়ার্সের নদীপাড়। কাছে বন ও বনবাংলো রয়েছে।',
  },
  {
    id: 'tour-khuttimari-forest', name: 'Khuttimari Forest', nameBn: 'খুট্টিমারি বন',
    aliases: ['Khuttimary Forest', 'Khutimari'], category: 'Nature & Wildlife', locality: 'Near Gayerkata',
    district: 'Jalpaiguri', scope: 'district', sourceName: 'Jalpaiguri District Administration',
    sourceUrl: 'https://jalpaiguri.gov.in/tourist-places/',
    description: 'A forest area near Gayerkata in the Jalpaiguri district section of the Dooars.',
    descriptionBn: 'ডুয়ার্সে জলপাইগুড়ি জেলার গয়েরকাটার কাছের একটি বনাঞ্চল।',
  },
  {
    id: 'tour-bodaganj-forest', name: 'Bodaganj Forest', nameBn: 'বোদাগঞ্জ বনাঞ্চল',
    category: 'Nature & Wildlife', locality: 'Bodaganj, Baropatia Nutan Bos',
    district: 'Jalpaiguri', scope: 'district', sourceName: 'West Bengal Panchayat Tourism',
    sourceUrl: 'https://prdtourism.wb.gov.in/frontend/booking/property_details/110',
    description: 'A forest area near Gourikon and the Bhramari Devi temple in Jalpaiguri district.',
    descriptionBn: 'জলপাইগুড়ি জেলার গৌরীকোণ ও ভ্রামরী দেবী মন্দিরের কাছে একটি বনাঞ্চল।',
  },
  {
    id: 'tour-joyee-setu', name: 'Joyee Setu', nameBn: 'জয়ী সেতু', aliases: ['Joy Setu', 'Joyi Setu'],
    category: 'Rivers & Bridges', locality: 'Haldibari–Mekhliganj', district: 'Cooch Behar', scope: 'regional',
    sourceName: 'Cooch Behar District Police', sourceUrl: 'https://coochbeharpolice.wb.gov.in/PlacesofInterest',
    description: 'A Teesta bridge listed among Cooch Behar district’s places of interest.',
    descriptionBn: 'কোচবিহার জেলার দর্শনীয় স্থানের তালিকাভুক্ত তিস্তার একটি সেতু।',
  },
];

const categoriesToScope = new Set(['tour-rajbari-dighi', 'tour-teesta-udyan', 'tour-jubilee-park']);
export const tourismBaseline: TourismPlaceRecord[] = [
  ...VERIFIED_TOURISM_PLACES.map((place, index): TourismPlaceRecord => ({
    ...place, category: place.id === 'tour-bhramari-devi-bodaganj' ? 'Religious Places' : tourismCategory(place.category),
    scope: categoriesToScope.has(place.id) ? 'town' : 'district',
    featured: index < 4, status: 'published', coordinatesVerified: false, visitorDetailsVerified: false,
  })),
  ...verified.map((place): TourismPlaceRecord => ({
    ...place, state: 'West Bengal', address: place.locality, description: place.description, status: 'published',
    lat: null, lng: null, distanceFromCityNote: '', visitingHours: '', lastVerifiedAt: '2026-12-27',
  })),
];

// These leads lack enough evidence for publication. They enter the existing admin queue.
export const tourismResearchDrafts: TourismPlaceRecord[] = [
  ['tour-jogomaya-kalibari', 'Jogomaya Kalibari', 'Religious Places'],
  ['tour-st-michaels-church', 'St. Michael’s & All Angels Church', 'Local Heritage'],
  ['tour-kalu-sahib-mazar', 'Kalu Sahib’s Mazar', 'Religious Places'],
  ['tour-jatileshwar-temple', 'Jatileshwar Temple', 'Religious Places'],
  ['tour-bateshwar-temple', 'Bateshwar Temple', 'Religious Places'],
  ['tour-mal-park', 'Mal Park', 'Parks & Recreation'],
  ['tour-kumlai', 'Kumlai', 'Nature & Wildlife'],
  ['tour-rocky-island', 'Rocky Island', 'Photography Spots'],
].map(([id, name, category]) => ({
  id, name, category: category as TourismCategory, locality: '', district: '', address: '', lat: null, lng: null,
  distanceFromCityNote: '', description: '', visitingHours: '', sourceName: '', sourceUrl: '', lastVerifiedAt: '', status: 'draft',
}));
