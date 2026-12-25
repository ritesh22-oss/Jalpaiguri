import React, { useState } from 'react';
import {
  Phone,
  Mail,
  Navigation,
  Copy,
  Check,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  MapPin,
  Clock,
  Flag,
  AlertCircle
} from 'lucide-react';
import { EmergencyContactRecord } from '../../types/emergencyDirectory';
import { VERIFICATION_STATUS_META } from '../../data/emergencyDirectoryData';
import {
  buildSafeExternalUrl,
  formatStraightLineDistance,
  launchEmergencyDialer,
  launchEmergencyEmail,
  normalizeEmergencyPhone
} from '../../utils/emergencyContactUtils';

interface EmergencyContactCardProps {
  contact: EmergencyContactRecord;
  isBengali: boolean;
  distanceKm?: number | null;
  onDialRequest: (phone: string, label: string, alternatives?: EmergencyContactRecord['alternativePhones']) => void;
  onCopy: (text: string, label: string) => void;
  onReportIssue: (contact: EmergencyContactRecord) => void;
  onDirections: (contact: EmergencyContactRecord) => void;
}

export const EmergencyContactCard: React.FC<EmergencyContactCardProps> = ({
  contact,
  isBengali,
  distanceKm,
  onDialRequest,
  onCopy,
  onReportIssue,
  onDirections
}) => {
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const statusMeta =
    VERIFICATION_STATUS_META[contact.verificationStatus] ||
    VERIFICATION_STATUS_META.officially_published;
  const safeSourceUrl = buildSafeExternalUrl(contact.sourceUrl, true);
  const normalizedPhone = normalizeEmergencyPhone(contact.phone);
  const hasVerifiedEmail = Boolean(contact.email && contact.email.trim());
  const hasVerifiedCoords =
    contact.coordinatesVerified !== false &&
    typeof contact.lat === 'number' &&
    Number.isFinite(contact.lat) &&
    typeof contact.lng === 'number' &&
    Number.isFinite(contact.lng);
  const distanceLabel = hasVerifiedCoords ? formatStraightLineDistance(distanceKm, isBengali) : null;
  const hasAlternatives = Array.isArray(contact.alternativePhones) && contact.alternativePhones.length > 0;

  const handleCopyPhone = (num: string) => {
    onCopy(num, isBengali ? 'নম্বর কপি হয়েছে' : 'Number copied');
    setCopiedPhone(num);
    setTimeout(() => setCopiedPhone(null), 2000);
  };

  const handleCopyEmail = (addr: string) => {
    onCopy(addr, isBengali ? 'ইমেইল কপি হয়েছে' : 'Email copied');
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  return (
    <article className="rounded-2xl bg-white dark:bg-[#102B44] border border-sky-200/80 dark:border-sky-400/20 p-4 space-y-3 shadow-xs transition-colors">
      {/* Header: Name + Bengali + Status */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${statusMeta.className}`}>
            {isBengali ? statusMeta.labelBn : statusMeta.labelEn}
          </span>
          {contact.isUniversalHelpline && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-500/30">
              {isBengali ? 'হেল্পলাইন' : 'Helpline'}
            </span>
          )}
          {distanceLabel && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-[#7DD3FC]">
              <MapPin className="w-3 h-3 shrink-0" />
              <span>{distanceLabel}</span>
            </span>
          )}
        </div>

        <h3 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-[#F8FAFC] leading-snug break-words">
          {contact.name}
        </h3>
        {contact.nameBn && (
          <p className="text-xs font-semibold text-sky-800 dark:text-[#7DD3FC] leading-snug break-words">
            {contact.nameBn}
          </p>
        )}
      </div>

      {/* Prominent visible phone number (never hidden behind generic Call Now) */}
      <div className="rounded-xl bg-sky-50/90 dark:bg-[#153C5B] border border-sky-200/70 dark:border-sky-400/20 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-[#B3C9DD] break-words">
            {isBengali && contact.phonePurposeBn ? contact.phonePurposeBn : contact.phonePurpose}
          </p>
          <p className="text-xl font-black tracking-wide text-slate-900 dark:text-[#F8FAFC] tabular-nums mt-0.5 select-text">
            {contact.phone}
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleCopyPhone(contact.phone)}
          className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-white dark:bg-[#102B44] border border-sky-200 dark:border-sky-400/30 text-sky-700 dark:text-[#7DD3FC] inline-flex items-center justify-center gap-1 text-xs font-bold cursor-pointer hover:bg-sky-100/70 dark:hover:bg-[#1A466A]"
          aria-label={`Copy phone number ${contact.phone}`}
        >
          {copiedPhone === contact.phone ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span className="hidden sm:inline">{copiedPhone === contact.phone ? (isBengali ? 'কপি' : 'Copied') : (isBengali ? 'কপি' : 'Copy')}</span>
        </button>
      </div>

      {/* Primary compact actions: Call, Email (only if verified), Directions (only if verified coords) */}
      <div className={`grid gap-2 ${hasVerifiedEmail && hasVerifiedCoords ? 'grid-cols-3' : hasVerifiedEmail || hasVerifiedCoords ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button
          type="button"
          disabled={!normalizedPhone}
          onClick={() => {
            if (contact.isUniversalHelpline && contact.phone === '112') {
              const res = launchEmergencyDialer(contact.phone);
              if (!res.ok) handleCopyPhone(contact.phone);
            } else {
              onDialRequest(contact.phone, contact.name, contact.alternativePhones);
            }
          }}
          className={`min-h-[48px] px-3 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            contact.phone === '112'
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-[#0284D6] hover:bg-[#0369A1] text-white'
          } disabled:opacity-50`}
          aria-label={`Call ${contact.name} on ${contact.phone}`}
        >
          <Phone className="w-4 h-4 shrink-0" />
          <span className="truncate">{isBengali ? `কল ${contact.phone}` : `Call ${contact.phone}`}</span>
        </button>

        {hasVerifiedEmail && (
          <button
            type="button"
            onClick={() => {
              const res = launchEmergencyEmail(contact.email!, {
                subject: `Inquiry: ${contact.name}`
              });
              if (!res.ok) handleCopyEmail(contact.email!);
            }}
            className="min-h-[48px] px-3 rounded-xl bg-sky-100 hover:bg-sky-200/80 dark:bg-[#153C5B] dark:hover:bg-[#1D4E75] border border-sky-200 dark:border-sky-400/25 text-sky-900 dark:text-[#F8FAFC] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            aria-label={`Email ${contact.name} at ${contact.email}`}
          >
            <Mail className="w-4 h-4 shrink-0 text-[#0284D6] dark:text-[#7DD3FC]" />
            <span>{isBengali ? 'ইমেইল' : 'Email'}</span>
          </button>
        )}

        {hasVerifiedCoords && (
          <button
            type="button"
            onClick={() => onDirections(contact)}
            className="min-h-[48px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-[#153C5B] dark:hover:bg-[#1D4E75] border border-slate-200 dark:border-sky-400/25 text-slate-900 dark:text-[#F8FAFC] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            aria-label={`Directions to ${contact.name}`}
          >
            <Navigation className="w-4 h-4 shrink-0 text-[#0284D6] dark:text-[#22D3EE]" />
            <span>{isBengali ? 'দিকনির্দেশ' : 'Directions'}</span>
          </button>
        )}
      </div>

      {/* Official Email display (wrapping naturally + Copy button) */}
      {hasVerifiedEmail && (
        <div className="text-xs text-slate-700 dark:text-[#B3C9DD] space-y-1 pt-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex items-start gap-1.5">
              <Mail className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-700 dark:text-[#7DD3FC]" />
              <span className="break-all font-semibold select-text">{contact.email}</span>
            </div>
            <button
              type="button"
              onClick={() => handleCopyEmail(contact.email!)}
              className="shrink-0 min-h-[36px] px-2 rounded-lg text-[11px] font-bold text-[#0284D6] dark:text-[#7DD3FC] hover:bg-sky-50 dark:hover:bg-[#153C5B] inline-flex items-center gap-1 cursor-pointer"
              aria-label={`Copy email ${contact.email}`}
            >
              {copiedEmail ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedEmail ? (isBengali ? 'কপি' : 'Copied') : (isBengali ? 'কপি' : 'Copy')}</span>
            </button>
          </div>
          {(contact.emailNote || contact.emailNoteBn) && (
            <p className="text-[11px] text-amber-800 dark:text-amber-200/90 flex items-start gap-1 leading-snug">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{isBengali && contact.emailNoteBn ? contact.emailNoteBn : contact.emailNote}</span>
            </p>
          )}
        </div>
      )}

      {!hasVerifiedEmail && (contact.emailNote || contact.emailNoteBn) && (
        <p className="text-[11px] text-slate-600 dark:text-[#B3C9DD] italic leading-snug">
          {isBengali && contact.emailNoteBn ? contact.emailNoteBn : contact.emailNote}
        </p>
      )}

      {/* Address & hours */}
      <div className="space-y-1 text-xs text-slate-600 dark:text-[#B3C9DD] border-t border-slate-200/80 dark:border-sky-400/15 pt-2.5">
        <p className="flex items-start gap-1.5 leading-snug break-words">
          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-700 dark:text-[#7DD3FC]" />
          <span>{contact.address}</span>
        </p>
        {(contact.openingHours || contact.openingHoursBn) && (
          <p className="flex items-start gap-1.5 leading-snug">
            <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-700 dark:text-[#7DD3FC]" />
            <span>{isBengali && contact.openingHoursBn ? contact.openingHoursBn : contact.openingHours}</span>
          </p>
        )}
      </div>

      {/* Expandable Alternative Numbers ("Call not answered?") */}
      {hasAlternatives && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowAlternatives((v) => !v)}
            aria-expanded={showAlternatives}
            className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-[#153C5B]/60 dark:hover:bg-[#153C5B] border border-slate-200 dark:border-sky-400/20 flex items-center justify-between text-xs font-bold text-slate-800 dark:text-[#F8FAFC] cursor-pointer"
          >
            <span>
              {isBengali ? 'কল ধরেনি? বিকল্প নম্বর দেখুন' : 'Call not answered? Alternative numbers'} ({contact.alternativePhones.length})
            </span>
            {showAlternatives ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
          </button>

          {showAlternatives && (
            <div className="mt-2 space-y-2">
              {contact.alternativePhones.map((alt) => (
                <div
                  key={`${contact.id}-alt-${alt.number}`}
                  className="rounded-xl bg-slate-50 dark:bg-[#0D2236] border border-slate-200 dark:border-sky-400/15 p-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] break-words">
                      {isBengali && alt.labelBn ? alt.labelBn : alt.label}
                    </p>
                    <p className="text-sm font-black text-[#0284D6] dark:text-[#7DD3FC] tabular-nums select-text">
                      {alt.number}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyPhone(alt.number)}
                      className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 dark:border-sky-400/25 text-slate-700 dark:text-[#B3C9DD] inline-flex items-center justify-center cursor-pointer"
                      aria-label={`Copy alternative number ${alt.number}`}
                    >
                      {copiedPhone === alt.number ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDialRequest(alt.number, `${contact.name} — ${alt.label}`)}
                      className={`min-h-[40px] px-3 rounded-lg text-xs font-extrabold text-white inline-flex items-center gap-1 cursor-pointer ${
                        alt.number === '112' ? 'bg-red-600 hover:bg-red-700' : 'bg-[#0284D6] hover:bg-[#0369A1]'
                      }`}
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{isBengali ? 'কল' : 'Call'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Attribution footer + Report issue */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-sky-400/10 text-[11px] text-slate-500 dark:text-[#B3C9DD]/85">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
          {safeSourceUrl ? (
            <a
              href={safeSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#0284D6] dark:text-[#7DD3FC] hover:underline break-words"
            >
              <span>{contact.sourceName}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          ) : (
            <span className="font-semibold">{contact.sourceName}</span>
          )}
          <span>·</span>
          <span>
            {isBengali ? `যাচাই: ${contact.lastCheckedAt}` : `Source checked: ${contact.lastCheckedAt}`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onReportIssue(contact)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-[#B3C9DD] hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer min-h-[32px]"
        >
          <Flag className="w-3 h-3" />
          <span>{isBengali ? 'ত্রুটি জানান' : 'Report issue'}</span>
        </button>
      </div>
    </article>
  );
};
