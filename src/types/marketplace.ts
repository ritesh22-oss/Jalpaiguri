import { validateServiceArea } from '../utils/serviceArea';

export const BUSINESS_CATEGORIES = {
  shop: ['Grocery', 'Clothing', 'Electronics', 'Books & Stationery', 'Fruits & Vegetables', 'Sweets', 'Furniture', 'Hardware', 'Other Shops'],
  food: ['Restaurants', 'Cafés', 'Street Food', 'Bakeries', 'Sweets & Desserts', 'Fast Food', 'Tea & Snacks', 'Other Food Businesses'],
} as const;
export type BusinessType = keyof typeof BUSINESS_CATEGORIES;
export const BUSINESS_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const BUSINESS_PINS = ['735101', '735102', '735103', '735121', '735122', '735123', '735133', '735134', '735135', '735204', '735209', '735210', '735219', '735224', '735225', '735226', '735228'];
export const BUSINESS_ID = /^[A-Za-z0-9_-]{16,80}$/;
export const MEDIA_ID = /^[a-f0-9]{32}$/;

export interface BusinessDetails {
  type: BusinessType;
  name: string;
  nameBengali?: string;
  category: string;
  representative: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  publicPhone: boolean;
  publicWhatsapp: boolean;
  publicEmail: boolean;
  address: string;
  locality: string;
  pin: string;
  coordinates?: { lat: number; lng: number };
  hours?: { days: string[]; open: string; close: string };
  delivery?: boolean;
  products?: string;
  description?: string;
  photos: string[];
  menu?: string;
}

export type ApplicationStatus = 'submitted' | 'under_review' | 'changes_requested' | 'awaiting_payment' | 'approved' | 'rejected';
export type PublicationStatus = 'unpublished' | 'published' | 'paused' | 'suspended' | 'revoked' | 'expired';
export interface Pricing {
  amountPaise: number;
  mode: 'configured_free' | 'manual' | 'unconfigured';
  validityDays: number | null;
  instructions: string;
}
export interface BusinessApplication {
  id: string;
  ownerId: string;
  source: 'owner_registration' | 'authorized_admin';
  details: BusinessDetails;
  status: ApplicationStatus;
  publication: PublicationStatus;
  verified: boolean;
  termsVersion: number;
  review?: string;
  removalRequested?: boolean;
  expiryNotified?: boolean;
  pricing: Pricing;
  payment: { status: 'none' | 'due' | 'reported' | 'verified' | 'waived' | 'cancelled'; reference?: string; transaction?: string; receipt?: string };
  entitlement: { kind: 'free' | 'complimentary' | 'paid'; expiresAt: number | null; reason?: string } | null;
}

export type PublicBusiness = Pick<BusinessDetails, 'type' | 'name' | 'nameBengali' | 'category' | 'address' | 'locality' | 'pin' | 'coordinates' | 'hours' | 'delivery' | 'products' | 'description' | 'photos' | 'menu'> & { id: string; expiresAt: number | null; isDemo?: true; phone?: string; whatsapp?: string; email?: string };
export type PublicBusinessPage = { listings: PublicBusiness[]; count: number; launched: boolean; next: string | null; categories: string[] };

export const TERMS_VERSION = 1;
export const UNCONFIGURED_PRICING: Pricing = { amountPaise: 0, mode: 'unconfigured', validityDays: null, instructions: '' };
export class InvalidBusiness extends Error {}

export function businessObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InvalidBusiness('Invalid form / ফর্মটি যাচাই করুন');
  return value as Record<string, unknown>;
}

export function businessText(value: unknown, label: string, max: number, required = false): string {
  if (value == null && !required) return '';
  if (typeof value !== 'string') throw new InvalidBusiness(label);
  const normalized = value.normalize('NFC').trim().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '');
  if (normalized.length > max || (required && !normalized.trim())) throw new InvalidBusiness(label);
  return normalized;
}

export function normalizeBusiness(raw: unknown): BusinessDetails {
  const data = businessObject(raw);
  const type = data.type;
  if (type !== 'shop' && type !== 'food') throw new InvalidBusiness('Business type / ব্যবসার ধরন');
  const category = businessText(data.category, 'Category / বিভাগ', 60, true);
  if (!(BUSINESS_CATEGORIES[type] as readonly string[]).includes(category)) throw new InvalidBusiness('Category / বিভাগ');
  const phoneNumber = (value: unknown, label: string, required = false) => {
    const phone = businessText(value, label, 24, required).replace(/[ ()-]/g, '');
    if (phone && !/^(?:\+[1-9]\d{7,14}|\d{10,12})$/.test(phone)) throw new InvalidBusiness(label);
    return phone;
  };
  const name = businessText(data.name, 'Business name / ব্যবসার নাম', 100, true);
  const nameBengali = businessText(data.nameBengali, 'Bengali name / বাংলা নাম', 100);
  const representative = businessText(data.representative, 'Representative / প্রতিনিধির নাম', 100, true);
  const phone = phoneNumber(data.phone, 'Telephone / ফোন নম্বর', true);
  const whatsapp = phoneNumber(data.whatsapp, 'WhatsApp / হোয়াটসঅ্যাপ');
  const email = businessText(data.email, 'Email / ইমেল', 150);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InvalidBusiness('Email / ইমেল');
  const address = businessText(data.address, 'Address / ঠিকানা', 240, true);
  const locality = businessText(data.locality, 'Locality / পাড়া', 100, true);
  const pin = businessText(data.pin, 'PIN / পিন কোড', 6, true);
  if (!BUSINESS_PINS.includes(pin)) throw new InvalidBusiness('Jalpaiguri PIN / জলপাইগুড়ির পিন কোড');

  let coordinates: BusinessDetails['coordinates'];
  if (data.coordinates != null) {
    const point = businessObject(data.coordinates);
    if (typeof point.lat !== 'number' || typeof point.lng !== 'number' || !validateServiceArea(point.lat, point.lng).isInside) {
      throw new InvalidBusiness('Pin inside the Jalpaiguri service area / জলপাইগুড়ি পরিষেবা এলাকার মধ্যে পিন দিন');
    }
    coordinates = { lat: point.lat, lng: point.lng };
  }
  let hours: BusinessDetails['hours'];
  if (data.hours != null) {
    const schedule = businessObject(data.hours);
    const time = /^([01]\d|2[0-3]):[0-5]\d$/;
    const { days, open, close } = schedule;
    if (!Array.isArray(days) || days.length < 1 || days.length > 7 || days.some(day => !BUSINESS_DAYS.includes(day)) ||
      typeof open !== 'string' || typeof close !== 'string' || !time.test(open) || !time.test(close) || open === close) {
      throw new InvalidBusiness('Opening days and times / খোলার দিন ও সময়');
    }
    hours = { days: BUSINESS_DAYS.filter(day => days.includes(day)), open, close };
  }

  const photos = data.photos ?? [];
  if (!Array.isArray(photos) || photos.length > 4 || photos.some(id => typeof id !== 'string' || !MEDIA_ID.test(id)) || new Set(photos).size !== photos.length) {
    throw new InvalidBusiness('Business photos / ব্যবসার ছবি');
  }
  const menu = businessText(data.menu, 'Menu / মেনু', 32);
  if (menu && (type !== 'food' || !MEDIA_ID.test(menu) || photos.includes(menu))) throw new InvalidBusiness('Menu / মেনু');
  const products = businessText(data.products, 'Products or cuisine / পণ্য বা খাবার', 500);
  const description = businessText(data.description, 'Description / বিবরণ', 1600);
  if (data.delivery != null && typeof data.delivery !== 'boolean') throw new InvalidBusiness('Delivery / ডেলিভারি');
  for (const key of ['publicPhone', 'publicWhatsapp', 'publicEmail']) {
    if (data[key] != null && typeof data[key] !== 'boolean') throw new InvalidBusiness('Contact visibility / যোগাযোগের গোপনীয়তা');
  }
  return {
    type, name, category, representative, phone, address, locality, pin, photos,
    publicPhone: data.publicPhone === true,
    publicWhatsapp: Boolean(whatsapp && data.publicWhatsapp === true),
    publicEmail: Boolean(email && data.publicEmail === true),
    ...(nameBengali && { nameBengali }), ...(whatsapp && { whatsapp }), ...(email && { email }),
    ...(coordinates && { coordinates }), ...(hours && { hours }), ...(menu && { menu }),
    ...(products && { products }), ...(description && { description }),
    ...(typeof data.delivery === 'boolean' && { delivery: data.delivery }),
  };
}
