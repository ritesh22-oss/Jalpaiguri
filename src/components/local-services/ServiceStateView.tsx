import React from 'react';
import {
  CloudOff,
  Loader2,
  MapPinOff,
  RefreshCw,
  SearchX,
  ServerCrash,
  PlusCircle
} from 'lucide-react';
import { DiscoveryLoadState } from '../../types/localServices';

interface ServiceStateViewProps {
  state: DiscoveryLoadState;
  title?: string;
  description?: string;
  onRetry?: () => void;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  suggestions?: string[];
  onSelectSuggestion?: (label: string) => void;
}

export const ServiceSkeletonGrid: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-3xl bg-white/90 dark:bg-[#0F1E3A] border border-sky-100 dark:border-sky-900/50 p-3.5 animate-pulse space-y-3"
      >
        <div className="flex gap-3">
          <div className="w-24 h-24 rounded-2xl bg-sky-100 dark:bg-sky-900/40 shrink-0" />
          <div className="flex-1 space-y-2 py-1">
            <div className="h-3 w-20 rounded-full bg-sky-100 dark:bg-sky-900/40" />
            <div className="h-4 w-4/5 rounded-full bg-sky-100 dark:bg-sky-900/40" />
            <div className="h-3 w-3/5 rounded-full bg-sky-50 dark:bg-sky-900/30" />
            <div className="h-3 w-1/2 rounded-full bg-sky-50 dark:bg-sky-900/30" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="h-9 rounded-xl bg-sky-50 dark:bg-sky-900/30" />
          <div className="h-9 rounded-xl bg-sky-50 dark:bg-sky-900/30" />
          <div className="h-9 rounded-xl bg-sky-100 dark:bg-sky-900/40" />
        </div>
      </div>
    ))}
  </div>
);

export const ServiceStateView: React.FC<ServiceStateViewProps> = ({
  state,
  title,
  description,
  onRetry,
  primaryActionLabel,
  onPrimaryAction,
  suggestions,
  onSelectSuggestion
}) => {
  if (state === 'loading') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-300 py-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Discovering real Jalpaiguri listings nearby...</span>
        </div>
        <ServiceSkeletonGrid count={4} />
      </div>
    );
  }

  const meta =
    state === 'offline'
      ? {
          icon: CloudOff,
          defaultTitle: 'No Internet Connection',
          defaultDesc: 'Reconnect to load live Google Places listings and Firestore records.'
        }
      : state === 'api_unavailable'
      ? {
          icon: ServerCrash,
          defaultTitle: 'Discovery Temporarily Unavailable',
          defaultDesc: 'External directory search could not be reached right now. Verified MYJPG records will still appear.'
        }
      : state === 'permission_denied'
      ? {
          icon: MapPinOff,
          defaultTitle: 'Location Permission Needed',
          defaultDesc: 'Enable location access or select a Jalpaiguri locality to rank nearest services accurately.'
        }
      : {
          icon: SearchX,
          defaultTitle: 'No Matching Results Found',
          defaultDesc: 'Try broadening your distance radius, clearing filters, or checking a nearby category.'
        };

  const Icon = meta.icon;

  return (
    <div className="rounded-3xl bg-white/95 dark:bg-[#0F1E3A] border border-sky-200/80 dark:border-sky-800/50 p-6 text-center space-y-3.5 shadow-sm">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-sky-100 to-cyan-100 dark:from-sky-900/50 dark:to-cyan-900/40 flex items-center justify-center text-sky-600 dark:text-sky-300">
        <Icon className="w-6 h-6" />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="text-base font-black text-slate-900 dark:text-white">{title || meta.defaultTitle}</h3>
        <p className="text-xs font-medium text-slate-600 dark:text-sky-200/80 leading-relaxed">
          {description || meta.defaultDesc}
        </p>
      </div>

      {suggestions && suggestions.length > 0 && onSelectSuggestion && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSelectSuggestion(s)}
              className="px-3 py-1.5 rounded-full bg-sky-50 dark:bg-[#14284A] border border-sky-200 dark:border-sky-700/60 text-[11px] font-bold text-sky-700 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60 cursor-pointer"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-50 dark:bg-[#14284A] border border-sky-200 dark:border-sky-700/60 text-sky-700 dark:text-sky-200 text-xs font-extrabold cursor-pointer active:scale-95 transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        )}
        {onPrimaryAction && primaryActionLabel && (
          <button
            type="button"
            onClick={onPrimaryAction}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black shadow-sm cursor-pointer active:scale-95 transition-all"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{primaryActionLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};
