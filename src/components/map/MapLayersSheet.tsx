import React from 'react';
import { X, Layers, Map as MapIcon, Satellite, Activity, Box, Check } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { Button } from '../common/Button';

export type MapLayerType = 'standard' | 'satellite';

interface MapLayersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  mapLayer: MapLayerType;
  onSelectMapLayer: (layer: MapLayerType) => void;
  showTraffic: boolean;
  onToggleTraffic: () => void;
  is3DEnabled: boolean;
  onToggle3D: () => void;
  supports3D?: boolean;
}

export const MapLayersSheet: React.FC<MapLayersSheetProps> = ({
  isOpen,
  onClose,
  mapLayer,
  onSelectMapLayer,
  showTraffic,
  onToggleTraffic,
  is3DEnabled,
  onToggle3D,
  supports3D = true
}) => {
  const { isBengali } = useLanguage();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isBengali ? 'ম্যাপ লেয়ার' : 'Map layers'}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#0D1B35] rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border-t sm:border border-slate-200/80 dark:border-white/10 space-y-5 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#007AFF] dark:text-sky-400" />
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              {isBengali ? 'ম্যাপ লেয়ার' : 'Map Layers'}
            </h3>
          </div>
          <Button
            variant="icon"
            onClick={onClose}
            className="bg-slate-100 dark:bg-white/10 border-transparent shadow-none"
            aria-label={isBengali ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Map Type */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isBengali ? 'ম্যাপের ধরন' : 'Map Type'}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onSelectMapLayer('standard')}
              className={`min-h-[68px] p-3 rounded-2xl flex items-center gap-3 transition-all cursor-pointer border ${
                mapLayer === 'standard'
                  ? 'bg-sky-50 dark:bg-sky-500/15 border-[#007AFF] text-[#007AFF] dark:text-sky-300'
                  : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                mapLayer === 'standard' ? 'bg-[#007AFF] text-white' : 'bg-white dark:bg-white/10 text-slate-600 dark:text-slate-300'
              }`}>
                <MapIcon className="w-5 h-5" />
              </div>
              <span className="text-sm font-bold">{isBengali ? 'স্ট্যান্ডার্ড' : 'Standard Map'}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectMapLayer('satellite')}
              className={`min-h-[68px] p-3 rounded-2xl flex items-center gap-3 transition-all cursor-pointer border ${
                mapLayer === 'satellite'
                  ? 'bg-sky-50 dark:bg-sky-500/15 border-[#007AFF] text-[#007AFF] dark:text-sky-300'
                  : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                mapLayer === 'satellite' ? 'bg-[#007AFF] text-white' : 'bg-white dark:bg-white/10 text-slate-600 dark:text-slate-300'
              }`}>
                <Satellite className="w-5 h-5" />
              </div>
              <span className="text-sm font-bold">{isBengali ? 'স্যাটেলাইট' : 'Satellite Map'}</span>
            </button>
          </div>
        </div>

        {/* Map Overlays */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isBengali ? 'ম্যাপ ওভারলে' : 'Map Overlays'}
          </p>
          <div className="space-y-2">
            <button
              type="button"
              onClick={onToggleTraffic}
              className={`w-full min-h-[56px] px-4 py-3 rounded-2xl flex items-center justify-between transition-all cursor-pointer border ${
                showTraffic
                  ? 'bg-sky-50 dark:bg-sky-500/15 border-[#007AFF] text-[#007AFF] dark:text-sky-300'
                  : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <Activity className="w-5 h-5 shrink-0" />
                <span className="text-sm font-bold">{isBengali ? 'ট্রাফিক লেয়ার' : 'Traffic Layer'}</span>
              </div>
              <div className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                showTraffic
                  ? 'bg-[#007AFF] border-[#007AFF] text-white'
                  : 'border-slate-300 dark:border-white/25'
              }`}>
                {showTraffic && <Check className="w-3.5 h-3.5" />}
              </div>
            </button>

            {supports3D && (
              <button
                type="button"
                onClick={onToggle3D}
                className={`w-full min-h-[56px] px-4 py-3 rounded-2xl flex items-center justify-between transition-all cursor-pointer border ${
                  is3DEnabled
                    ? 'bg-sky-50 dark:bg-sky-500/15 border-[#007AFF] text-[#007AFF] dark:text-sky-300'
                    : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Box className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-bold">{isBengali ? 'থ্রিডি ভিউ' : '3D View'}</span>
                </div>
                <div className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                  is3DEnabled
                    ? 'bg-[#007AFF] border-[#007AFF] text-white'
                    : 'border-slate-300 dark:border-white/25'
                }`}>
                  {is3DEnabled && <Check className="w-3.5 h-3.5" />}
                </div>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
