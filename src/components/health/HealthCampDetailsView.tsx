import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Building2,
  Syringe,
  Phone,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Share2,
  Bell,
  Heart,
  ExternalLink,
  ShieldCheck,
  Map,
  Users,
  Hospital
} from 'lucide-react';
import type { HealthCamp, HealthCampRegistration } from '../../types/healthConnect';
import {
  subscribeHealthCampAnnouncements,
  setHealthCampRegistrationIntent,
  buildGoogleCalendarUrl,
  buildHealthCampIcsContent
} from '../../services/healthConnectService';
import type { CampAnnouncement } from '../../types/healthConnect';

interface HealthCampDetailsViewProps {
  camp: HealthCamp;
  isBengali: boolean;
  currentUserUid?: string | null;
  userRegistration?: HealthCampRegistration | null;
  onBack: () => void;
  onOpenMap: (lat: number, lng: number, title: string) => void;
}

export const HealthCampDetailsView: React.FC<HealthCampDetailsViewProps> = ({
  camp,
  isBengali,
  currentUserUid,
  userRegistration,
  onBack,
  onOpenMap
}) => {
  const [announcements, setAnnouncements] = useState<CampAnnouncement[]>([]);
  const [loadingAction, setLoadingAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    return subscribeHealthCampAnnouncements(camp.id, (list) => setAnnouncements(list));
  }, [camp.id]);

  const handleIntent = async (intent: 'interested' | 'registered' | 'withdrawn') => {
    if (!currentUserUid) {
      setActionError(isBengali ? 'রেজিস্ট্রার করতে বা আগ্রহ প্রকাশ করতে অনুগ্রহ করে লগইন করুন।' : 'Please sign in to register or express interest.');
      return;
    }
    setLoadingAction(true);
    setActionError(null);
    try {
      await setHealthCampRegistrationIntent({
        camp,
        userName: isBengali ? 'সংযুক্ত সদস্য' : 'Community Member',
        nextIntent: intent
      });
    } catch (err: any) {
      setActionError(err?.message || 'Failed to update registration.');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleShare = async () => {
    const shareText = `${camp.title} (${camp.eventDate}, ${camp.venueName}) - Organized by ${camp.organizerOrg}. Find details on MYJPG Health.`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: camp.title, text: shareText, url: window.location.href });
        return;
      } catch {
        // Fallback
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText}\n${window.location.href}`);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 3000);
    } catch {
      // Ignored
    }
  };

  const downloadIcs = () => {
    const ics = buildHealthCampIcsContent(camp);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${camp.id}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const currentIntent = userRegistration?.intent;
  const isRegistered = currentIntent === 'registered';
  const isInterested = currentIntent === 'interested';

  return (
    <div className="space-y-4 pb-12 max-w-4xl mx-auto">
      {/* Top Sticky Navigation bar with Back button */}
      <div className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-white/90 dark:bg-[#0B132B]/90 backdrop-blur-md px-4 py-3 rounded-2xl border border-sky-100 dark:border-white/10 shadow-xs">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 px-3 py-2 text-xs font-bold transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isBengali ? 'ফিরে যান' : 'Back to Camps'}</span>
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-100 px-3 py-2 text-xs font-bold transition-all cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>{copiedShare ? (isBengali ? 'লিংক কপি হয়েছে!' : 'Link Copied!') : (isBengali ? 'শেয়ার' : 'Share')}</span>
          </button>
        </div>
      </div>

      {/* Banner & Header */}
      <div className="overflow-hidden rounded-[26px] border border-sky-200/80 dark:border-sky-900/40 bg-white dark:bg-[#0F1E3A] shadow-sm">
        {camp.bannerUrl && (
          <div className="relative w-full h-48 sm:h-64 bg-slate-100 dark:bg-slate-900 overflow-hidden">
            <img src={camp.bannerUrl} alt={camp.title} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent flex items-end p-4 sm:p-6">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/90 text-white text-[11px] font-extrabold tracking-wide">
                  <Syringe className="w-3.5 h-3.5" />
                  {camp.category}
                </span>
                <h1 className="text-xl sm:text-3xl font-black text-white leading-tight">
                  {camp.title}
                </h1>
              </div>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-6 space-y-5">
          {!camp.bannerUrl && (
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-[11px] font-extrabold">
                <Syringe className="w-3.5 h-3.5" />
                {camp.category}
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-tight">
                {camp.title}
              </h1>
            </div>
          )}

          {/* Quick Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/50">
              <Calendar className="w-5 h-5 text-[#007AFF] dark:text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                  {isBengali ? 'তারিখ' : 'Date'}
                </p>
                <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                  {camp.eventDate}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/50">
              <Clock className="w-5 h-5 text-[#007AFF] dark:text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                  {isBengali ? 'সময়' : 'Time'}
                </p>
                <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                  {camp.startTime} - {camp.endTime}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/50 sm:col-span-2 lg:col-span-1">
              <MapPin className="w-5 h-5 text-[#007AFF] dark:text-cyan-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                  {isBengali ? 'স্থান' : 'Venue'}
                </p>
                <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  {camp.venueName}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  {camp.address}, {camp.locality}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenMap(camp.lat, camp.lng, camp.venueName)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#007AFF] text-white text-[11px] font-bold hover:bg-blue-700 shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <Map className="w-3.5 h-3.5" />
                <span>{isBengali ? 'ম্যাপ' : 'Map'}</span>
              </button>
            </div>
          </div>

          {/* Registration / Attendance Action Bar */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-blue-50 to-sky-50 dark:from-blue-950/60 dark:to-cyan-950/60 border border-sky-200 dark:border-sky-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#007AFF]" />
                  <span>{isBengali ? 'কমিউনিটি অংশগ্রহণ ও টিকাদান' : 'Community Registration & Attendance'}</span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {camp.registeredCount} {isBengali ? 'জন রেজিস্টার্ড' : 'registered'} • {camp.interestedCount} {isBengali ? 'আগ্রহী' : 'interested'}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={loadingAction}
                  onClick={() => handleIntent(isRegistered ? 'withdrawn' : 'registered')}
                  className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    isRegistered
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-[#007AFF] hover:bg-blue-700 text-white shadow-sm'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isRegistered ? (isBengali ? '✓ রেজিস্টার্ড (বাতিল করুন)' : '✓ Registered (Click to Cancel)') : (isBengali ? 'রিসার্ভ / রেজিস্টার করুন' : 'Register / Reserve Spot')}</span>
                </button>

                <button
                  type="button"
                  disabled={loadingAction}
                  onClick={() => handleIntent(isInterested ? 'withdrawn' : 'interested')}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    isInterested
                      ? 'bg-amber-600 text-white'
                      : 'bg-white dark:bg-[#132544] border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-200 hover:bg-sky-50'
                  }`}
                >
                  <Heart className="w-4 h-4" />
                  <span>{isInterested ? (isBengali ? 'আগ্রহী' : 'Interested') : (isBengali ? 'আগ্রহ প্রকাশ করুন' : 'Mark Interested')}</span>
                </button>
              </div>
            </div>

            {actionError && (
              <p className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{actionError}</span>
              </p>
            )}

            {/* Calendar export buttons */}
            <div className="flex items-center gap-2 pt-2 border-t border-sky-200/60 dark:border-sky-900/60">
              <button
                type="button"
                onClick={downloadIcs}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-sky-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-[#007AFF]" />
                <span>{isBengali ? ' ক্যালেন্ডারে যোগ করুন (.ics)' : 'Add to Calendar (.ics)'}</span>
              </button>
              <a
                href={buildGoogleCalendarUrl(camp)}
                target="_blank"
                rel="noreferrer"
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-sky-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#007AFF]" />
                <span>Google Calendar</span>
              </a>
            </div>
          </div>

          {/* Description & Purpose */}
          <div className="space-y-4">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                {isBengali ? 'শিবিরের উদ্দেশ্য ও বিবরণ' : 'Purpose & Overview'}
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {camp.description}
              </p>
            </div>

            {camp.purpose && (
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
                <p className="text-xs font-extrabold text-slate-800 dark:text-slate-200 mb-1">
                  {isBengali ? 'প্রধান লক্ষ্য' : 'Core Objective'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {camp.purpose}
                </p>
              </div>
            )}

            {/* Vaccination Specific Info */}
            {camp.isVaccinationCamp && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 space-y-2">
                <h4 className="text-xs font-extrabold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                  <Syringe className="w-4 h-4" />
                  <span>{isBengali ? 'টিকাদান সংক্রান্ত নির্দেশিকা' : 'Vaccination Guidelines'}</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-200">
                  {camp.vaccineName && (
                    <div><span className="font-bold text-rose-700 dark:text-rose-400">{isBengali ? 'টিকার নাম:' : 'Vaccine:'}</span> {camp.vaccineName}</div>
                  )}
                  {camp.targetAgeGroup && (
                    <div><span className="font-bold text-rose-700 dark:text-rose-400">{isBengali ? 'বয়সসীমা:' : 'Age Group:'}</span> {camp.targetAgeGroup}</div>
                  )}
                  {camp.requiredDocuments && (
                    <div className="sm:col-span-2"><span className="font-bold text-rose-700 dark:text-rose-400">{isBengali ? 'প্রয়োজনীয় নথিপত্র:' : 'Required Documents:'}</span> {camp.requiredDocuments}</div>
                  )}
                </div>
              </div>
            )}

            {/* Partner Hospital & Organizer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B132B] border border-sky-100 dark:border-white/10 space-y-1">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                  <Hospital className="w-4 h-4 text-[#007AFF]" />
                  <span>{isBengali ? 'অংশীদার হাসপাতাল' : 'Partner Hospital'}</span>
                </div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {camp.partnerHospitalName}
                </p>
                {camp.partnerConfirmationNote && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{camp.partnerConfirmationNote}</span>
                  </p>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B132B] border border-sky-100 dark:border-white/10 space-y-1">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                  <Building2 className="w-4 h-4 text-[#007AFF]" />
                  <span>{isBengali ? 'আয়োজক প্রতিষ্ঠান' : 'Organizer'}</span>
                </div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {camp.organizerOrg}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {camp.organizerName} • {camp.organizerPhone}
                </p>
              </div>
            </div>
          </div>

          {/* Live Announcements Section */}
          <div className="space-y-3 pt-4 border-t border-sky-100 dark:border-sky-900/60">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#007AFF]" />
              <span>{isBengali ? 'সরাসরি আপডেট ও ঘোষণা' : 'Live Announcements & Updates'}</span>
            </h3>

            {announcements.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-2">
                {isBengali ? 'এই শিবিরের জন্য কোনো নতুন ঘোষণা নেই।' : 'No announcements posted yet for this camp.'}
              </p>
            ) : (
              <div className="space-y-2">
                {announcements.map((ann) => (
                  <div key={ann.id} className="p-3 rounded-2xl bg-sky-50/60 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/50 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-bold text-slate-800 dark:text-slate-200">{ann.authorName}</span>
                      <span>{new Date(ann.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200">{ann.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
