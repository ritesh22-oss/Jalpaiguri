import React, { useEffect, useRef } from 'react';
import {
  Compass,
  UtensilsCrossed,
  HeartPulse,
  Store,
  Wrench,
  Landmark,
  Briefcase
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { HOME_MAP_CATEGORIES, MapCategoryId } from '../map/mapCategories';
import { MapPlacesAutocompleteBar, SelectedMapDestination } from '../map/MapPlacesAutocompleteBar';
import { Button } from './Button';

interface HomeMapSearchBarProps {
  searchValue: string;
  onSearchChange: (val: string) => void;
  onSelectDestination: (destination: SelectedMapDestination) => void;
  selectedCategory: MapCategoryId;
  onSelectCategory: (categoryId: MapCategoryId) => void;
  origin?: { lat: number; lng: number } | null;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  nearby: <Compass className="w-4 h-4" />,
  food: <UtensilsCrossed className="w-4 h-4" />,
  medical: <HeartPulse className="w-4 h-4" />,
  shops: <Store className="w-4 h-4" />,
  workers: <Wrench className="w-4 h-4" />,
  banks: <Landmark className="w-4 h-4" />,
  jobs: <Briefcase className="w-4 h-4" />
};

export const HomeMapSearchBar: React.FC<HomeMapSearchBarProps> = ({
  searchValue,
  onSearchChange,
  onSelectDestination,
  selectedCategory,
  onSelectCategory,
  origin
}) => {
  const { isBengali } = useLanguage();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Smoothly scroll the active category card into view when selected
  useEffect(() => {
    const el = itemRefs.current[selectedCategory];
    if (!el || !scrollRef.current) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest'
    });
  }, [selectedCategory]);

  return (
    <div className="space-y-2.5 min-w-0">
      <MapPlacesAutocompleteBar
        value={searchValue}
        onChange={onSearchChange}
        onSelectDestination={onSelectDestination}
        origin={origin}
        placeholder={isBengali ? 'কোথায় যেতে চান?' : 'Where do you want to go?'}
      />

      {/* Horizontally scrollable 7-category compact card row with hidden scrollbar & peek affordance */}
      <div className="relative -mx-1 px-1">
        <div
          ref={scrollRef}
          role="tablist"
          aria-label={isBengali ? 'ম্যাপ বিভাগ' : 'Map categories'}
          className="scroll-x-smooth flex items-center gap-2 py-0.5 pr-4"
        >
          {HOME_MAP_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <Button
                key={cat.id}
                ref={(node) => {
                  itemRefs.current[cat.id] = node;
                }}
                variant="category"
                active={active}
                role="tab"
                aria-selected={active}
                aria-pressed={active}
                onClick={() => onSelectCategory(cat.id)}
                className="shrink-0 w-[68px] sm:w-[72px] h-[64px] px-1.5 py-1.5 rounded-2xl flex-col gap-1"
              >
                <span
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-150 ${
                    active ? 'bg-white/20 text-white' : `${cat.iconBgClass} ${cat.iconClass}`
                  }`}
                >
                  {CATEGORY_ICONS[cat.id]}
                </span>
                <span
                  className={`text-[11px] leading-tight truncate max-w-full ${
                    active ? 'text-white font-semibold' : 'text-slate-700 dark:text-slate-200 font-medium'
                  }`}
                >
                  {isBengali ? cat.labelBn : cat.label}
                </span>
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
