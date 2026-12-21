import React, { useEffect, useState } from 'react';
import {
  Newspaper,
  Landmark,
  TrafficCone,
  Calendar,
  ShieldAlert,
  Wrench,
  GraduationCap,
  Sparkles,
  Trophy,
  Hammer,
  Store,
} from 'lucide-react';
import { CityNewsCategory, CityNewsItem } from '../../services/cityPulseService';
import { CITY_PULSE_CATEGORY_META, getCategoryLabel } from '../../utils/cityPulseUtils';

interface CityPulseBannerMediaProps {
  item: CityNewsItem;
  isBengali: boolean;
  priority?: boolean;
  className?: string;
  showEditorialHeadline?: boolean;
  children?: React.ReactNode;
}

function CategoryGlyph({ category, className }: { category: CityNewsCategory; className?: string }) {
  switch (category) {
    case 'Government':
      return <Landmark className={className} />;
    case 'Traffic':
      return <TrafficCone className={className} />;
    case 'Events':
      return <Calendar className={className} />;
    case 'Safety':
      return <ShieldAlert className={className} />;
    case 'Utilities':
      return <Wrench className={className} />;
    case 'Education':
      return <GraduationCap className={className} />;
    case 'Culture':
      return <Sparkles className={className} />;
    case 'Sports':
      return <Trophy className={className} />;
    case 'Development':
      return <Hammer className={className} />;
    case 'Business':
      return <Store className={className} />;
    default:
      return <Newspaper className={className} />;
  }
}

export const CityPulseBannerMedia: React.FC<CityPulseBannerMediaProps> = React.memo(
  ({ item, isBengali, priority = false, className = '', showEditorialHeadline = false, children }) => {
    const [imgFailed, setImgFailed] = useState(false);
    const [imgLoaded, setImgLoaded] = useState(false);

    useEffect(() => {
      setImgFailed(false);
      setImgLoaded(false);
    }, [item.id, item.imageUrl]);

    const showRealPhoto = Boolean(item.hasVerifiedImage && item.imageUrl && !imgFailed);
    const meta = CITY_PULSE_CATEGORY_META[item.category] || CITY_PULSE_CATEGORY_META.Latest;
    const categoryLabel = getCategoryLabel(item.category, isBengali);
    const headline = isBengali ? item.titleBn || item.title : item.title;

    return (
      <div
        className={`relative w-full aspect-video overflow-hidden bg-gradient-to-br ${meta.gradientClass} select-none ${className}`}
      >
        {showRealPhoto ? (
          <>
            <img
              src={item.imageUrl}
              alt={headline}
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              referrerPolicy="no-referrer"
              draggable={false}
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgFailed(true)}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
            {!imgLoaded && (
              <div className="absolute inset-0 bg-gradient-to-br from-[#0A2540] to-[#0D3B66] animate-pulse" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#050C1A]/95 via-[#050C1A]/45 to-[#050C1A]/15" />
          </>
        ) : (
          <>
            <div
              className="absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 80% 20%, rgba(255,255,255,0.8) 0%, transparent 50%)',
              }}
            />
            <CategoryGlyph
              category={item.category}
              className="absolute -right-5 -top-5 w-36 h-36 text-white/[0.08] pointer-events-none"
            />
            <div className="absolute inset-x-0 top-0 p-4 flex items-center gap-2 text-white/80">
              <CategoryGlyph category={item.category} className={`w-4 h-4 ${meta.accentTextClass}`} />
              <span className="text-[11px] font-bold tracking-wide uppercase">
                {categoryLabel}
              </span>
            </div>
            {showEditorialHeadline && (
              <div className="absolute inset-x-0 top-12 px-4 sm:px-5">
                <p className="text-white/95 font-extrabold text-sm sm:text-base leading-snug line-clamp-2 max-w-[90%]">
                  {headline}
                </p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#050C1A]/80 via-transparent to-transparent" />
          </>
        )}

        {children}
      </div>
    );
  }
);

CityPulseBannerMedia.displayName = 'CityPulseBannerMedia';
