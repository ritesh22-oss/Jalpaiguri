import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../lib/firebase';
import { MenuItem, Restaurant, RestaurantFacilities } from '../types';

export type DiningPhotoTag = 'cover' | 'exterior' | 'interior' | 'food' | 'seating' | 'logo' | 'gallery';

export interface DiningGalleryPhoto {
  id: string;
  url: string;
  tag: DiningPhotoTag;
  caption?: string;
  attribution?: string;
  uploadedByUid?: string;
  uploadedAt: string;
}

export interface DiningMenuPage {
  id: string;
  url: string;
  label?: string;
  type: 'image' | 'pdf';
  menuGroup?: 'general' | 'breakfast' | 'lunch' | 'dinner' | 'seasonal' | 'offers';
  uploadedAt: string;
}

export const EDITORIAL_FEATURED_SECTIONS = [
  'Featured Restaurants',
  'Must Visit Cafés',
  'Popular Local Food',
  'Hidden Local Gems',
  'Best Places for Families',
  'Street Food Highlights',
  'Newly Added Restaurants',
  'Special Offers'
] as const;

export type EditorialFeaturedSection = (typeof EDITORIAL_FEATURED_SECTIONS)[number];

/**
 * Admin editorial override stored separately from Google Places / Gemini cache
 * so automated discovery refreshes NEVER overwrite admin-approved content.
 */
export interface DiningEditorialOverride {
  id: string;
  // Core editorial fields
  name?: string;
  category?: string;
  categories?: string[];
  description?: string;
  address?: string;
  locality?: string;
  pincode?: string;
  lat?: number;
  lng?: number;
  phone?: string;
  whatsappNumber?: string;
  website?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  cuisineTypes?: string[];
  priceRangeText?: string;
  priceLevel?: number;
  openingHours?: { open: string; close: string; weeklyOff?: string; weekdayDescriptions?: string[] };
  facilities?: RestaurantFacilities;
  // Media overrides (highest priority)
  coverPhotoUrl?: string;
  logoUrl?: string;
  galleryPhotos?: DiningGalleryPhoto[];
  // Menu overrides (highest priority)
  menuPublished?: boolean;
  menuPages?: DiningMenuPage[];
  menuPdfUrl?: string;
  menuItems?: MenuItem[];
  menuLastVerifiedAt?: string;
  // Editorial flags
  isVerified?: boolean;
  isFeatured?: boolean;
  featuredSections?: string[];
  featuredOrder?: number;
  specialOffer?: string;
  promotionExpiresAt?: string;
  isHidden?: boolean;
  isArchived?: boolean;
  isClosed?: boolean;
  mergedIntoId?: string;
  // Snapshot for one-click restore
  previousPublished?: Partial<DiningEditorialOverride> | null;
  // Audit metadata
  updatedByUid?: string;
  updatedAt?: string;
  publishedAt?: string;
}

/**
 * Apply content priority cleanly without mutating provider ratings/reviews.
 * Photos: Admin cover -> Owner photo -> Google Places photoRef -> placeholder.
 * Menus: Admin published menu -> Owner menu -> Menu unavailable state.
 */
export function applyDiningOverride(
  base: Restaurant,
  override?: DiningEditorialOverride | null
): Restaurant & {
  _hasAdminOverride?: boolean;
  _hasVerifiedCover?: boolean;
  _hasPublishedMenu?: boolean;
  _featuredSections?: string[];
  _featuredOrder?: number;
  _isHidden?: boolean;
  _isArchived?: boolean;
  _galleryPhotos?: DiningGalleryPhoto[];
  _menuPages?: DiningMenuPage[];
} {
  if (!override) {
    const hasOwnerPhoto = Boolean(base.photoUrl && base.photoUrl.trim().length > 0);
    const hasGooglePhoto = Boolean(base.photoRef);
    const hasOwnerMenu = Boolean(
      (base.menuItems && base.menuItems.length > 0) ||
      base.menuPhotoUrl ||
      (base.menuImages && base.menuImages.length > 0) ||
      base.menuPdfUrl
    );
    return {
      ...base,
      _hasAdminOverride: false,
      _hasVerifiedCover: hasOwnerPhoto || hasGooglePhoto,
      _hasPublishedMenu: hasOwnerMenu
    };
  }

  const gallery = Array.isArray(override.galleryPhotos) ? override.galleryPhotos : [];
  const adminCover =
    override.coverPhotoUrl ||
    gallery.find((p) => p.tag === 'cover')?.url ||
    gallery[0]?.url ||
    undefined;

  const menuPages = Array.isArray(override.menuPages) ? override.menuPages : [];
  const menuImageUrls = menuPages.filter((p) => p.type === 'image').map((p) => p.url);
  const menuPdf = override.menuPdfUrl || menuPages.find((p) => p.type === 'pdf')?.url || base.menuPdfUrl;

  const hasAdminMenu = Boolean(
    override.menuPublished &&
      ((override.menuItems && override.menuItems.length > 0) || menuImageUrls.length > 0 || menuPdf)
  );

  const mergedPhotos = Array.from(
    new Set([
      ...(adminCover ? [adminCover] : []),
      ...gallery.map((g) => g.url),
      ...(base.photos || [])
    ])
  );

  return {
    ...base,
    name: override.name || base.name,
    category: override.category || base.category,
    categories:
      Array.isArray(override.categories) && override.categories.length > 0
        ? override.categories
        : override.category
        ? [override.category]
        : base.categories,
    description: override.description ?? base.description,
    address: override.address || base.address,
    locality: override.locality || base.locality,
    pincode: override.pincode || base.pincode,
    lat: typeof override.lat === 'number' ? override.lat : base.lat,
    lng: typeof override.lng === 'number' ? override.lng : base.lng,
    phone: override.phone ?? base.phone,
    whatsappNumber: override.whatsappNumber ?? base.whatsappNumber,
    website: override.website ?? base.website,
    instagramUrl: override.instagramUrl ?? base.instagramUrl,
    facebookUrl: override.facebookUrl ?? base.facebookUrl,
    cuisineTypes:
      Array.isArray(override.cuisineTypes) && override.cuisineTypes.length > 0
        ? override.cuisineTypes
        : base.cuisineTypes,
    priceRangeText: override.priceRangeText ?? base.priceRangeText,
    priceLevel: typeof override.priceLevel === 'number' ? override.priceLevel : base.priceLevel,
    openingHours: override.openingHours || base.openingHours,
    facilities: override.facilities
      ? { ...(base.facilities || {}), ...override.facilities }
      : base.facilities,
    // Keep provider ratings strictly untouched
    rating: base.rating,
    reviewCount: base.reviewCount,
    // Photo priority
    photoUrl: adminCover || base.photoUrl,
    logoUrl: override.logoUrl || base.logoUrl,
    photos: mergedPhotos,
    // Menu priority
    menuImages: hasAdminMenu ? menuImageUrls : base.menuImages,
    menuPhotoUrl: hasAdminMenu ? menuImageUrls[0] || base.menuPhotoUrl : base.menuPhotoUrl,
    menuPdfUrl: hasAdminMenu ? menuPdf : base.menuPdfUrl,
    menuItems: hasAdminMenu && override.menuItems && override.menuItems.length > 0 ? override.menuItems : base.menuItems,
    // Status & editorial
    isVerified: typeof override.isVerified === 'boolean' ? override.isVerified : base.isVerified,
    isFeatured: typeof override.isFeatured === 'boolean' ? override.isFeatured : base.isFeatured,
    featured: typeof override.isFeatured === 'boolean' ? override.isFeatured : base.featured,
    specialOffer: override.specialOffer ?? base.specialOffer,
    isClosed: typeof override.isClosed === 'boolean' ? override.isClosed : base.isClosed,
    status: override.isClosed ? 'closed' : base.status,
    sourceAttribution: override.updatedAt
      ? `${base.sourceAttribution || 'MYJPG'} • Admin edited`
      : base.sourceAttribution,
    lastVerifiedAt: override.menuLastVerifiedAt || override.publishedAt || base.lastVerifiedAt,
    // Internal UI helper flags
    _hasAdminOverride: true,
    _hasVerifiedCover: Boolean(adminCover || base.photoUrl || base.photoRef),
    _hasPublishedMenu: Boolean(
      hasAdminMenu ||
        (base.menuItems && base.menuItems.length > 0) ||
        base.menuPhotoUrl ||
        (base.menuImages && base.menuImages.length > 0) ||
        base.menuPdfUrl
    ),
    _featuredSections: override.featuredSections || [],
    _featuredOrder: override.featuredOrder ?? 999,
    _isHidden: Boolean(override.isHidden),
    _isArchived: Boolean(override.isArchived || override.mergedIntoId),
    _galleryPhotos: gallery,
    _menuPages: menuPages
  };
}

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_BYTES = 15 * 1024 * 1024;

export function validateDiningMediaFile(file: File, allowPdf = false): string | null {
  const isImg = ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase());
  const isPdf = allowPdf && file.type.toLowerCase() === 'application/pdf';
  if (!isImg && !isPdf) {
    return allowPdf
      ? 'Only JPG, JPEG, PNG, WebP images or PDF files are supported.'
      : 'Only JPG, JPEG, PNG, and WebP images are supported.';
  }
  if (isImg && file.size > MAX_IMAGE_BYTES) return 'Image must be 10 MB or smaller.';
  if (isPdf && file.size > MAX_PDF_BYTES) return 'PDF must be 15 MB or smaller.';
  return null;
}

/**
 * Client-side canvas compression for fast Android/mobile loading while preserving sharpness.
 */
export async function compressImageFile(file: File, maxWidth = 1440, quality = 0.82): Promise<File> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const outName = file.name.replace(/\.(png|jpe?g|webp)$/i, '') + '.webp';
          resolve(new File([blob], outName, { type: 'image/webp' }));
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export async function uploadDiningMediaToStorage(
  establishmentId: string,
  folder: 'photos' | 'menus',
  file: File,
  onProgress?: (pct: number) => void
): Promise<string> {
  const safeId = establishmentId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const isPdf = file.type.toLowerCase() === 'application/pdf';
  const prepared = isPdf ? file : await compressImageFile(file);
  const path = `dining/${safeId}/${folder}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, path);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, prepared, { contentType: prepared.type });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (e) {
          reject(e);
        }
      }
    );
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
