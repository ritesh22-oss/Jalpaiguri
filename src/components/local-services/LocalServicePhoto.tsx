import React, { useEffect, useState } from 'react';
import {
  Car,
  Wrench,
  Fuel,
  Zap,
  ShieldAlert,
  Bike,
  PawPrint,
  Fish,
  Stethoscope,
  Home,
  Camera,
  Music,
  Tent,
  Building2,
  Package
} from 'lucide-react';
import { fetchPlacePhoto } from '../../utils/placesPhotoClient';
import { LocalServiceVertical } from '../../types/localServices';

interface LocalServicePhotoProps {
  src?: string;
  placeId?: string;
  photoRef?: string;
  vertical: LocalServiceVertical;
  category?: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
}

const photoCache = new Map<string, string | null>();

function getPlaceholder(vertical: LocalServiceVertical, category = '') {
  const c = category.toLowerCase();
  if (vertical === 'vehicle') {
    if (/petrol|fuel/.test(c)) return { icon: Fuel, bg: 'from-sky-100 via-cyan-50 to-blue-100 dark:from-[#0E2744] dark:to-[#0A1930]' };
    if (/ev charg/.test(c)) return { icon: Zap, bg: 'from-cyan-100 via-sky-50 to-blue-100 dark:from-[#0B2A42] dark:to-[#0A1930]' };
    if (/tow|roadside/.test(c)) return { icon: ShieldAlert, bg: 'from-blue-100 via-sky-50 to-cyan-100 dark:from-[#0D2144] dark:to-[#0A1830]' };
    if (/motorcycle|scooty|bicycle|bike/.test(c)) return { icon: Bike, bg: 'from-sky-100 via-blue-50 to-indigo-100 dark:from-[#0E2440] dark:to-[#0A162B]' };
    if (/car|showroom|driving/.test(c)) return { icon: Car, bg: 'from-blue-100 via-sky-50 to-slate-100 dark:from-[#0E223F] dark:to-[#0A172B]' };
    return { icon: Wrench, bg: 'from-sky-100 via-cyan-50 to-blue-100 dark:from-[#0E2644] dark:to-[#0A1930]' };
  }
  if (vertical === 'animal') {
    if (/aquarium|fish/.test(c)) return { icon: Fish, bg: 'from-cyan-100 via-sky-50 to-blue-100 dark:from-[#0A2C46] dark:to-[#091A30]' };
    if (/vet|clinic|hospital|vaccin/.test(c)) return { icon: Stethoscope, bg: 'from-blue-100 via-sky-50 to-cyan-100 dark:from-[#0D2546] dark:to-[#0A1930]' };
    return { icon: PawPrint, bg: 'from-sky-100 via-cyan-50 to-indigo-100 dark:from-[#0F2744] dark:to-[#0A1930]' };
  }
  if (/camera/.test(c)) return { icon: Camera, bg: 'from-indigo-100 via-sky-50 to-cyan-100 dark:from-[#102446] dark:to-[#0A1830]' };
  if (/sound|dj/.test(c)) return { icon: Music, bg: 'from-blue-100 via-sky-50 to-indigo-100 dark:from-[#0F2142] dark:to-[#0A1830]' };
  if (/tent|event|decoration/.test(c)) return { icon: Tent, bg: 'from-cyan-100 via-sky-50 to-blue-100 dark:from-[#0C2744] dark:to-[#0A1930]' };
  if (/shop|office|warehouse/.test(c)) return { icon: Building2, bg: 'from-sky-100 via-blue-50 to-slate-100 dark:from-[#0E2340] dark:to-[#0A1830]' };
  if (/house|flat|room|pg|hostel/.test(c)) return { icon: Home, bg: 'from-sky-100 via-cyan-50 to-blue-100 dark:from-[#0E2644] dark:to-[#0A1930]' };
  if (/scooty|motorcycle|car|bicycle|commercial/.test(c)) return { icon: Car, bg: 'from-blue-100 via-sky-50 to-cyan-100 dark:from-[#0D2342] dark:to-[#0A1930]' };
  return { icon: Package, bg: 'from-sky-100 via-blue-50 to-cyan-100 dark:from-[#0E2440] dark:to-[#0A1830]' };
}

export const LocalServicePhoto: React.FC<LocalServicePhotoProps> = ({
  src,
  placeId,
  photoRef,
  vertical,
  category,
  alt,
  className = 'w-full h-full object-cover',
  width = 640,
  height = 420
}) => {
  const cleanPlaceId = placeId ? placeId.replace(/^gp_(veh|ani|ren)_/, '').replace(/^gp_/, '') : '';
  const cacheKey = src || (photoRef ? `ref:${photoRef}` : cleanPlaceId ? `pid:${cleanPlaceId}` : '');

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    if (src) return src;
    if (cacheKey && photoCache.has(cacheKey)) return photoCache.get(cacheKey) || null;
    return null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (src) {
      setResolvedUrl(src);
      return;
    }
    if (!cleanPlaceId && !photoRef) {
      setResolvedUrl(null);
      return;
    }
    if (cacheKey && photoCache.has(cacheKey)) {
      setResolvedUrl(photoCache.get(cacheKey) || null);
      return;
    }
    let cancelled = false;
    fetchPlacePhoto(cleanPlaceId, photoRef || undefined, width, height)
      .then((res) => {
        const uri = res?.hasPhoto && res?.photoUrl ? res.photoUrl : null;
        if (cacheKey) photoCache.set(cacheKey, uri);
        if (!cancelled) setResolvedUrl(uri);
      })
      .catch(() => {
        if (cacheKey) photoCache.set(cacheKey, null);
        if (!cancelled) setResolvedUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [src, cleanPlaceId, photoRef, cacheKey, width, height]);

  if (resolvedUrl && !failed) {
    return (
      <img
        src={resolvedUrl}
        alt={alt}
        className={className}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }

  const ph = getPlaceholder(vertical, category);
  const Icon = ph.icon;
  return (
    <div
      className={`w-full h-full bg-gradient-to-br ${ph.bg} flex items-center justify-center text-sky-700 dark:text-sky-300 select-none`}
      aria-label={alt}
    >
      <Icon className="w-8 h-8 opacity-85 stroke-[1.8]" />
    </div>
  );
};
