import React, { useEffect, useState } from 'react';
import { Coffee, Utensils, Cookie, Flame, Soup, IceCream2, Building2, Store } from 'lucide-react';
import { fetchPlacePhoto } from '../../utils/placesPhotoClient';

interface DiningPhotoProps {
  src?: string;
  placeId?: string;
  photoRef?: string;
  category?: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
}

const resolvedPhotoCache = new Map<string, string | null>();

function getCategoryPlaceholder(category?: string) {
  const c = (category || '').toLowerCase();
  if (c.includes('café') || c.includes('cafe') || c.includes('coffee') || c.includes('tea')) {
    return {
      icon: Coffee,
      bg: 'from-sky-100 via-cyan-50 to-blue-100 dark:from-[#0F2744] dark:via-[#112A48] dark:to-[#0C1D35]'
    };
  }
  if (c.includes('bakery') || c.includes('sweet') || c.includes('mishti')) {
    return {
      icon: Cookie,
      bg: 'from-amber-50 via-orange-50 to-sky-100 dark:from-[#231F2E] dark:via-[#182136] dark:to-[#0D1B30]'
    };
  }
  if (c.includes('ice cream') || c.includes('dessert')) {
    return {
      icon: IceCream2,
      bg: 'from-cyan-50 via-sky-100 to-indigo-100 dark:from-[#0E243C] dark:to-[#131F3D]'
    };
  }
  if (c.includes('momo') || c.includes('chinese') || c.includes('dhaba') || c.includes('biryani')) {
    return {
      icon: Soup,
      bg: 'from-sky-100 via-blue-50 to-indigo-100 dark:from-[#102441] dark:to-[#0C182D]'
    };
  }
  if (c.includes('street') || c.includes('fast food')) {
    return {
      icon: Flame,
      bg: 'from-blue-50 via-sky-100 to-cyan-100 dark:from-[#132541] dark:to-[#0D1A30]'
    };
  }
  if (c.includes('hotel')) {
    return {
      icon: Building2,
      bg: 'from-indigo-50 via-sky-100 to-blue-100 dark:from-[#142042] dark:to-[#0B172B]'
    };
  }
  return {
    icon: category ? Utensils : Store,
    bg: 'from-sky-100 via-blue-50 to-slate-100 dark:from-[#0F223E] dark:to-[#0B162C]'
  };
}

export const DiningPhoto: React.FC<DiningPhotoProps> = ({
  src,
  placeId,
  photoRef,
  category,
  alt,
  className = 'w-full h-full object-cover',
  width = 800,
  height = 450
}) => {
  const cleanPlaceId = placeId ? placeId.replace(/^gp_/, '') : '';
  const cacheKey = src || (photoRef ? `ref:${photoRef}` : cleanPlaceId ? `pid:${cleanPlaceId}` : '');

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    if (src) return src;
    if (cacheKey && resolvedPhotoCache.has(cacheKey)) {
      return resolvedPhotoCache.get(cacheKey) || null;
    }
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
    if (cacheKey && resolvedPhotoCache.has(cacheKey)) {
      setResolvedUrl(resolvedPhotoCache.get(cacheKey) || null);
      return;
    }

    let cancelled = false;
    fetchPlacePhoto(cleanPlaceId, photoRef || undefined, width, height)
      .then((res) => {
        const uri = res?.hasPhoto && res?.photoUrl ? res.photoUrl : null;
        if (cacheKey) resolvedPhotoCache.set(cacheKey, uri);
        if (!cancelled) setResolvedUrl(uri);
      })
      .catch(() => {
        if (cacheKey) resolvedPhotoCache.set(cacheKey, null);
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
        onError={() => setFailed(true)}
      />
    );
  }

  const placeholder = getCategoryPlaceholder(category);
  const Icon = placeholder.icon;
  return (
    <div
      className={`w-full h-full bg-gradient-to-br ${placeholder.bg} flex flex-col items-center justify-center gap-1.5 text-sky-600/70 dark:text-sky-300/60`}
      aria-label={alt}
    >
      <Icon className="w-9 h-9 stroke-[1.6]" />
      <span className="text-[10px] font-bold tracking-wide uppercase opacity-75">
        {category || 'Dining'}
      </span>
    </div>
  );
};
