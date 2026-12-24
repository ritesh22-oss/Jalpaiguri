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
 * Centralized MYJPG first-time walkthrough configuration.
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
    descEn: 'Your all-in-one local companion for Jalpaiguri services, news, and community.',
    descBn: 'জলপাইগুড়ির স্থানীয় সেবা, সংবাদ ও কমিউনিটির জন্য আপনার একক অ্যাপ।',
    accentColor: '#007AFF',
    preferredPlacement: 'bottom'
  },
  {
    id: 'locality',
    targetId: 'home-locality-btn',
    route: 'home',
    categoryEn: 'LOCATION',
    categoryBn: 'এলাকা',
    titleEn: 'Your Area & GPS',
    titleBn: 'আপনার এলাকা ও জিপিএস',
    descEn: 'Use real GPS or pick your Jalpaiguri locality to discover nearby services.',
    descBn: 'কাছের পরিষেবা দেখতে জিপিএস ব্যবহার করুন বা আপনার এলাকা বেছে নিন।',
    accentColor: '#0284C7',
    preferredPlacement: 'bottom'
  },
  {
    id: 'search',
    targetId: 'home-search-bar',
    route: 'home',
    categoryEn: 'SMART SEARCH',
    categoryBn: 'সার্চ',
    titleEn: 'Universal Search',
    titleBn: 'সর্বজনীন অনুসন্ধান',
    descEn: 'Search doctors, pharmacies, shops, jobs, workers, places, and helplines instantly.',
    descBn: 'ডাক্তার, ফার্মেসি, দোকান, চাকরি, কর্মী ও হেল্পলাইন দ্রুত খুঁজুন।',
    accentColor: '#2563EB',
    preferredPlacement: 'bottom'
  },
  {
    id: 'smart-discover',
    targetId: 'home-smart-discover',
    route: 'home',
    categoryEn: 'FOR YOU',
    categoryBn: 'আপনার জন্য',
    titleEn: 'Personalized Home',
    titleBn: 'প্রয়োজনীয় সুপারিশ',
    descEn: 'Quickly browse relevant local services, updates, and opportunities around Jalpaiguri.',
    descBn: 'জলপাইগুড়ির প্রাসঙ্গিক সেবা, আপডেট ও সুযোগগুলো এক নজরে দেখুন।',
    accentColor: '#0EA5E9',
    preferredPlacement: 'auto',
    optional: true
  },
  {
    id: 'city-pulse',
    targetId: 'home-city-pulse',
    route: 'home',
    categoryEn: 'CITY PULSE',
    categoryBn: 'সিটি পালস',
    titleEn: 'City Pulse News',
    titleBn: 'সিটি পালস সংবাদ',
    descEn: 'Read Jalpaiguri news, civic updates, and important local announcements.',
    descBn: 'জলপাইগুড়ির সংবাদ, পৌর আপডেট ও গুরুত্বপূর্ণ ঘোষণা পড়ুন।',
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
    titleEn: 'City Services',
    titleBn: 'শহরের পরিষেবা',
    descEn: 'Access healthcare, transport, jobs, workers, rentals, and government schemes.',
    descBn: 'চিকিৎসা, পরিবহন, চাকরি, কর্মী, ভাড়া ও সরকারি সেবা একসাথে পান।',
    accentColor: '#059669',
    preferredPlacement: 'auto'
  },
  {
    id: 'map',
    targetId: 'home-live-map',
    route: 'home',
    categoryEn: 'MAPS',
    categoryBn: 'ম্যাপ',
    titleEn: 'Maps & Navigation',
    titleBn: 'ম্যাপ ও নেভিগেশন',
    descEn: 'Explore nearby places, live GPS location, and road route navigation.',
    descBn: 'কাছের স্থান, লাইভ জিপিএস অবস্থান ও রাস্তার দিকনির্দেশনা দেখুন।',
    accentColor: '#EA580C',
    preferredPlacement: 'auto'
  },
  {
    id: 'connect',
    targetId: 'nav-connect',
    route: 'home',
    categoryEn: 'COMMUNITY',
    categoryBn: 'কমিউনিটি',
    titleEn: 'JPG Connect',
    titleBn: 'জেপিজি কানেক্ট',
    descEn: 'Join local discussions and ask questions using your public username. Registration is optional.',
    descBn: 'পাবলিক ইউজারনেম দিয়ে স্থানীয় আলোচনায় অংশ নিন এবং প্রশ্ন করুন।',
    accentColor: '#0284C7',
    preferredPlacement: 'top'
  },
  {
    id: 'blood',
    targetId: 'nav-blood',
    route: 'home',
    categoryEn: 'BLOOD & CARE',
    categoryBn: 'রক্ত ও স্বাস্থ্য',
    titleEn: 'Blood & Healthcare',
    titleBn: 'রক্তদান ও স্বাস্থ্যসেবা',
    descEn: 'View active blood requests, donation camps, and verified blood banks anytime.',
    descBn: 'জরুরি রক্তের আবেদন, রক্তদান শিবির ও ব্লাড ব্যাংকের তথ্য জানুন।',
    accentColor: '#DC2626',
    preferredPlacement: 'top'
  },
  {
    id: 'discover',
    targetId: 'nav-discover',
    route: 'home',
    categoryEn: 'DISCOVER',
    categoryBn: 'ডিসকভার',
    titleEn: 'Discover Jalpaiguri',
    titleBn: 'ডিসকভার জলপাইগুড়ি',
    descEn: 'Explore City Safety, live traffic & waterlogging, jobs, and government services.',
    descBn: 'সিটি সেফটি, ট্রাফিক ও জলজমা, চাকরি ও সরকারি সেবা খুঁজে নিন।',
    accentColor: '#0F766E',
    preferredPlacement: 'top'
  },
  {
    id: 'notifications',
    targetId: 'home-notifications',
    route: 'home',
    categoryEn: 'ALERTS',
    categoryBn: 'নোটিফিকেশন',
    titleEn: 'Real-Time Notifications',
    titleBn: 'রিয়েল-টাইম আপডেট',
    descEn: 'Stay informed about civic alerts, replies, and important local updates.',
    descBn: 'পৌর সতর্কতা, রিপ্লাই ও গুরুত্বপূর্ণ স্থানীয় আপডেট পান।',
    accentColor: '#2563EB',
    preferredPlacement: 'bottom'
  },
  {
    id: 'profile',
    targetId: 'nav-profile',
    route: 'home',
    categoryEn: 'PROFILE',
    categoryBn: 'প্রোফাইল',
    titleEn: 'Your Profile',
    titleBn: 'আপনার প্রোফাইল',
    descEn: 'Manage your preferences, notifications, and replay this guide anytime.',
    descBn: 'পছন্দ, নোটিফিকেশন ও সেটিংস নিয়ন্ত্রণ করুন; যেকোনো সময় গাইডটি আবার দেখুন।',
    accentColor: '#007AFF',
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
