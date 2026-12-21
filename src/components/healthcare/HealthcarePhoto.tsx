import React, { useEffect, useState } from 'react';
import {
  Stethoscope,
  Pill,
  Hospital,
  Building2,
  FlaskConical,
  HeartPulse,
  UserRound
} from 'lucide-react';
import { fetchPlacePhoto } from '../../utils/placesPhotoClient';
import { HealthcareFacilityType } from '../../types/healthcare';

interface HealthcarePhotoProps {
  src?: string;
  placeId?: string;
  photoRef?: string;
  kind: 'doctor' | HealthcareFacilityType;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  initials?: string;
}

const photoCache = new Map<string, string | null>();

function getPlaceholderMeta(kind: 'doctor' | HealthcareFacilityType) {
  switch (kind) {
    case 'doctor':
      return {
        icon: UserRound,
        bg: 'from-sky-100 via-cyan-50 to-blue-100 dark:from-[#0F2744] dark:via-[#112A48] dark:to-[#0B1C34]',
        text: 'text-sky-700 dark:text-sky-300'
      };
    case 'pharmacy':
      return {
        icon: Pill,
        bg: 'from-cyan-100 via-sky-50 to-blue-100 dark:from-[#0B2A41] dark:via-[#102642] dark:to-[#0C1B33]',
        text: 'text-cyan-700 dark:text-cyan-300'
      };
    case 'government_hospital':
    case 'hospital':
    case 'nursing_home':
      return {
        icon: kind === 'government_hospital' ? Hospital : HeartPulse,
        bg: 'from-blue-100 via-sky-50 to-indigo-100 dark:from-[#0D2144] dark:via-[#112547] dark:to-[#0A1830]',
        text: 'text-blue-700 dark:text-blue-300'
      };
    case 'diagnostic_centre':
      return {
        icon: FlaskConical,
        bg: 'from-indigo-100 via-sky-50 to-cyan-100 dark:from-[#122042] dark:via-[#0F2340] dark:to-[#0B1831]',
        text: 'text-indigo-700 dark:text-indigo-300'
      };
    case 'private_clinic':
    case 'polyclinic':
    case 'chamber':
    default:
      return {
        icon: kind === 'private_clinic' ? Stethoscope : Building2,
        bg: 'from-sky-100 via-blue-50 to-slate-100 dark:from-[#0E2440] dark:via-[#10203A] dark:to-[#0A162B]',
        text: 'text-sky-700 dark:text-sky-300'
      };
  }
}

export const HealthcarePhoto: React.FC<HealthcarePhotoProps> = ({
  src,
  placeId,
  photoRef,
  kind,
  alt,
  className = 'w-full h-full object-cover',
  width = 640,
  height = 420,
  initials
}) => {
  const cleanPlaceId = placeId ? placeId.replace(/^gp_/, '') : '';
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

  const meta = getPlaceholderMeta(kind);
  const Icon = meta.icon;
  return (
    <div
      className={`w-full h-full bg-gradient-to-br ${meta.bg} flex flex-col items-center justify-center ${meta.text} select-none`}
      aria-label={alt}
    >
      {kind === 'doctor' && initials ? (
        <span className="font-black text-base tracking-tight">{initials}</span>
      ) : (
        <Icon className="w-7 h-7 stroke-[1.9] opacity-90" />
      )}
    </div>
  );
};
