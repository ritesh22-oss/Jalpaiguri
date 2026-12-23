import React from 'react';
import {
  Building2,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck
} from 'lucide-react';
import type { BloodBankRecord } from '../../types/cityUpgrade';
import { openResidentContact } from '../../lib/developerTestMode';

interface BloodBankDirectorySectionProps {
  bloodBanks: BloodBankRecord[];
  isBengali: boolean;
  onNavigateDirections: (bank: BloodBankRecord) => void;
}

export const BloodBankDirectorySection: React.FC<BloodBankDirectorySectionProps> = ({
  bloodBanks,
  isBengali,
  onNavigateDirections
}) => {
  return (
    <section className="space-y-3" aria-label={isBengali ? 'অনুমোদিত ব্লাড ব্যাংক' : 'Verified Blood Banks'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#007AFF]" />
            <span>{isBengali ? 'জলপাইগুড়ির অনুমোদিত ব্লাড ব্যাংক' : 'Nearby Verified Blood Banks'}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBengali
              ? 'সরাসরি কল বা eRaktKosh পোর্টাল থেকে স্টক যাচাই করুন'
              : 'Live unit counts are checked via official phone desk or eRaktKosh portal'}
          </p>
        </div>

        <a
          href="https://eraktkosh.mohfw.gov.in/"
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/50 text-[#007AFF] dark:text-sky-300 px-3 py-1.5 text-xs font-bold"
        >
          <span>eRaktKosh Portal</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {bloodBanks.map((bank, idx) => (
          <article
            key={bank.id}
            style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
            className="animate-fade-up rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 shadow-xs space-y-3 flex flex-col"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-[#007AFF] dark:text-sky-300 text-[11px] font-bold">
                    {bank.type}
                  </span>
                  {bank.is24x7 && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                      24×7 Desk
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                  {isBengali && bank.nameBn ? bank.nameBn : bank.name}
                </h4>
              </div>
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>

            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 flex-1">
              <p className="flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#007AFF] shrink-0 mt-0.5" />
                <span>{bank.address || `${bank.locality}, ${bank.district}`}</span>
              </p>
              <p className="flex items-start gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#E11D48] shrink-0 mt-0.5" />
                <span>{bank.openingHours}</span>
              </p>
              {bank.componentsAvailable?.length > 0 && (
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Components: {bank.componentsAvailable.join(' · ')}
                </p>
              )}
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Source: {bank.sourceName} · Verified {bank.lastVerifiedAt}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => openResidentContact(`tel:${bank.phone}`)}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white px-3 py-2 text-xs font-bold cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" /> Call Desk
              </button>
              <button
                type="button"
                onClick={() => onNavigateDirections(bank)}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 px-3 py-2 text-xs font-bold cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5 text-[#007AFF]" /> Directions
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
