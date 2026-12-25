import type { ViewType } from '../types';

export const CURRENT_TOUR_VERSION = 2;

export type TourStepPlacement = 'auto' | 'top' | 'bottom' | 'center';

export interface TourStepConfig {
  id: string;
  targetId: string;
  route: ViewType;
  categoryEn: string;
  categoryBn: string;
  titleEn: string;
  titleBn: string;
  descEn: string;
  descBn: string;
  accentColor: string;
  preferredPlacement?: TourStepPlacement;
  optional?: boolean;
}

/**
 * Centralized MYJPG walkthrough configuration aligned with the streamlined homepage.
 * Every targetId must exist in the rendered DOM of its target route.
 * Verified by tests/onboarding-tour.test.ts.
 */
export const TOUR_STEPS: TourStepConfig[] = [
  {
    id: 'welcome',
    targetId: 'home-top-logo',
    route: 'home',
    categoryEn: 'WELCOME',
    categoryBn: 'স্বাগতম',
    titleEn: 'Welcome to MYJPG',
    titleBn: 'MYJPG-এ স্বাগতম',
    descEn: 'Your everyday digital companion for Jalpaiguri services, news, maps, and safety.',
    descBn: 'জলপাইগুড়ির দৈনন্দিন পরিষেবা, খবর, ম্যাপ ও নিরাপত্তার আপনার সহজ সঙ্গী।',
    accentColor: '#009DDB',
    preferredPlacement: 'bottom'
  },
  {
    id: 'locality',
    targetId: 'home-locality-btn',
    route: 'home',
    categoryEn: 'LOCATION',
    categoryBn: 'এলাকা',
    titleEn: 'Your Area',
    titleBn: 'আপনার এলাকা',
    descEn: 'Tap here to pick your Jalpaiguri locality or use GPS for nearby services.',
    descBn: 'কাছের পরিষেবা দেখতে আপনার এলাকা বেছে নিন বা জিপিএস ব্যবহার করুন।',
    accentColor: '#0284C7',
    preferredPlacement: 'bottom'
  },
  {
    id: 'search',
    targetId: 'home-search-bar',
    route: 'home',
    categoryEn: 'VOICE & SEARCH',
    categoryBn: 'খোঁজ ও ভয়েস',
    titleEn: 'Search Anything or Speak',
    titleBn: 'লিখে বা বলে খুঁজুন',
    descEn: 'Search in English, Bengali, or Banglish — or tap the mic for Bengali voice search.',
    descBn: 'ইংরেজি, বাংলা বা বাংলিশে খুঁজুন — অথবা মাইকে ট্যাপ করে বাংলায় বলে খুঁজুন।',
    accentColor: '#009DDB',
    preferredPlacement: 'bottom'
  },
  {
    id: 'emergency',
    targetId: 'home-emergency-card',
    route: 'home',
    categoryEn: 'EMERGENCY',
    categoryBn: 'জরুরি সাহায্য',
    titleEn: 'Emergency Help',
    titleBn: 'জরুরি সাহায্য',
    descEn: 'Quickly reach verified ambulance, police, fire, hospital, and blood helplines.',
    descBn: 'অ্যাম্বুলেন্স, পুলিশ, দমকল, হাসপাতাল ও রক্তের জরুরি নম্বর এক ট্যাপে পান।',
    accentColor: '#DC2626',
    preferredPlacement: 'bottom'
  },
  {
    id: 'city-pulse',
    targetId: 'home-city-pulse',
    route: 'home',
    categoryEn: 'LOCAL NEWS',
    categoryBn: 'শহরের খবর',
    titleEn: "What's happening in JPG?",
    titleBn: 'শহরের খবর, শহরের কথা',
    descEn: 'Swipe verified local news, civic updates, and official Jalpaiguri notices.',
    descBn: 'জলপাইগুড়ির যাচাইকৃত স্থানীয় খবর ও সরকারি ঘোষণা সহজেই পড়ুন।',
    accentColor: '#1D4ED8',
    preferredPlacement: 'auto',
    optional: true
  },
  {
    id: 'city-services',
    targetId: 'home-city-services',
    route: 'home',
    categoryEn: 'SERVICES',
    categoryBn: 'পরিষেবা',
    titleEn: 'Essential Services',
    titleBn: 'প্রয়োজনীয় পরিষেবা',
    descEn: 'Jump to doctors, food, shops, workers, jobs, or transport — and tap See All Services for everything else.',
    descBn: 'ডাক্তার, খাবার, দোকান, মিস্ত্রি, চাকরি বা যাতায়াত — বাকি সবকিছু সব পরিষেবায় পাবেন।',
    accentColor: '#059669',
    preferredPlacement: 'auto'
  },
  {
    id: 'smart-discover',
    targetId: 'home-smart-discover',
    route: 'home',
    categoryEn: 'FOR YOU',
    categoryBn: 'আপনার জন্য',
    titleEn: 'Especially for You',
    titleBn: 'আপনার জন্য বিশেষ',
    descEn: 'Friendly local suggestions based on time, area, and preferences — with full controls.',
    descBn: 'সময়, এলাকা ও পছন্দ অনুযায়ী স্থানীয় সুপারিশ — যখন খুশি বন্ধ বা রিসেট করুন।',
    accentColor: '#0891B2',
    preferredPlacement: 'auto',
    optional: true
  },
  {
    id: 'map',
    targetId: 'home-live-map',
    route: 'home',
    categoryEn: 'EXPLORE',
    categoryBn: 'ম্যাপ',
    titleEn: 'Explore Jalpaiguri',
    titleBn: 'জলপাইগুড়ি ঘুরে দেখুন',
    descEn: 'See nearby places on the live map and get step-by-step directions.',
    descBn: 'লাইভ ম্যাপে কাছের জায়গা দেখুন এবং সহজেই রাস্তার দিকনির্দেশ পান।',
    accentColor: '#009DDB',
    preferredPlacement: 'auto'
  },
  {
    id: 'government',
    targetId: 'home-government-section',
    route: 'home',
    categoryEn: 'GOVERNMENT',
    categoryBn: 'সরকারি পরিষেবা',
    titleEn: 'Government Services',
    titleBn: 'সরকারি পরিষেবা',
    descEn: 'Browse scholarships, health schemes, documents, pensions, and land help.',
    descBn: 'বৃত্তি, স্বাস্থ্য প্রকল্প, নথিপত্র, পেনশন ও জমির তথ্য সহজেই খুঁজুন।',
    accentColor: '#0284C7',
    preferredPlacement: 'auto'
  },
  {
    id: 'travel-safety',
    targetId: 'home-travel-safety',
    route: 'home',
    categoryEn: 'SAFETY',
    categoryBn: 'নিরাপত্তা',
    titleEn: 'Travel & Safety',
    titleBn: 'যাতায়াত ও নিরাপত্তা',
    descEn: 'Check verified weather, road updates, and flood/waterlogging advisories before going out.',
    descBn: 'বেরোনোর আগে আবহাওয়া, রাস্তার খবর ও জলজমার সতর্কতা দেখে নিন।',
    accentColor: '#D97706',
    preferredPlacement: 'auto'
  },
  {
    id: 'notifications',
    targetId: 'home-notifications',
    route: 'home',
    categoryEn: 'ALERTS',
    categoryBn: 'নোটিফিকেশন',
    titleEn: 'Notifications',
    titleBn: 'নোটিফিকেশন',
    descEn: 'Check important civic updates, blood requests, and replies here.',
    descBn: 'গুরুত্বপূর্ণ স্থানীয় আপডেট, রক্তের আবেদন ও রিপ্লাই এখানে দেখুন।',
    accentColor: '#009DDB',
    preferredPlacement: 'bottom'
  },
  {
    id: 'connect',
    targetId: 'nav-connect',
    route: 'home',
    categoryEn: 'COMMUNITY',
    categoryBn: 'কমিউনিটি',
    titleEn: 'JPG Connect',
    titleBn: 'জেপিজি কানেক্ট',
    descEn: 'Talk with neighbors and ask local questions using your public username.',
    descBn: 'পাবলিক ইউজারনেম দিয়ে এলাকার মানুষের সাথে কথা বলুন ও প্রশ্ন করুন।',
    accentColor: '#0284C7',
    preferredPlacement: 'top'
  },
  {
    id: 'blood',
    targetId: 'nav-blood',
    route: 'home',
    categoryEn: 'BLOOD',
    categoryBn: 'রক্তদান',
    titleEn: 'Blood Connect',
    titleBn: 'ব্লাড কানেক্ট',
    descEn: 'Find verified blood banks, active requests, and community donation camps.',
    descBn: 'ব্লাড ব্যাংক, সক্রিয় রক্তের আবেদন ও রক্তদান শিবিরের তথ্য পান।',
    accentColor: '#DC2626',
    preferredPlacement: 'top'
  },
  {
    id: 'discover',
    targetId: 'nav-discover',
    route: 'home',
    categoryEn: 'DISCOVER',
    categoryBn: 'ডিসকভার',
    titleEn: 'Discover Directory',
    titleBn: 'সব বিভাগ দেখুন',
    descEn: 'Browse all Jalpaiguri services, jobs, agriculture, and safety resources.',
    descBn: 'জলপাইগুড়ির সব পরিষেবা, চাকরি, কৃষি ও নিরাপত্তার তথ্য এখানে পাবেন।',
    accentColor: '#0F766E',
    preferredPlacement: 'top'
  },
  {
    id: 'profile',
    targetId: 'nav-profile',
    route: 'home',
    categoryEn: 'PROFILE',
    categoryBn: 'প্রোফাইল',
    titleEn: 'Your Profile',
    titleBn: 'আপনার প্রোফাইল',
    descEn: 'Manage language, theme, alerts, and replay this guide anytime.',
    descBn: 'ভাষা, থিম ও নোটিফিকেশন নিয়ন্ত্রণ করুন এবং গাইডটি আবার দেখুন।',
    accentColor: '#009DDB',
    preferredPlacement: 'top'
  }
];

export interface LocalTourState {
  completedVersion: number;
  status: 'not_started' | 'in_progress' | 'completed' | 'skipped';
  lastCompletedStepId: string | null;
  updatedAt: string;
}

export function getTourStorageKey(uid: string): string {
  return `myjpg_tour_state_v${CURRENT_TOUR_VERSION}_${uid}`;
}

export function readLocalTourState(uid: string): LocalTourState | null {
  try {
    const raw = localStorage.getItem(getTourStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalTourState;
    if (parsed && typeof parsed.completedVersion === 'number' && typeof parsed.status === 'string') {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function writeLocalTourState(uid: string, state: LocalTourState): void {
  try {
    localStorage.setItem(getTourStorageKey(uid), JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function clearLocalTourState(uid: string): void {
  try {
    localStorage.removeItem(getTourStorageKey(uid));
  } catch {
    // ignore storage errors
  }
}
