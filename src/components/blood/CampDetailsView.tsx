import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Building2,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Flag,
  HeartHandshake,
  MapPin,
  Megaphone,
  Navigation,
  Phone,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { useLanguage } from '../../context/LanguageContext';
import { openResidentContact } from '../../lib/developerTestMode';
import type { BloodCamp, CampAnnouncement, CampRegistration } from '../../types/bloodConnect';
import {
  DEFAULT_CAMP_POSTER,
  buildCampIcsContent,
  buildGoogleCalendarUrl,
  reportBloodCamp,
  setCampRegistrationIntent,
  subscribeCampAnnouncements,
  subscribeCampById,
  subscribeUserCampRegistrations,
  toggleCampReminder
} from '../../services/bloodConnectService';
import { OrganizerCampManager } from './OrganizerCampManager';

export const CampDetailsView: React.FC = () => {
  const { params, goBack, navigate } = useNav();
  const { user, firebaseUser } = useAuth();
  const { showToast } = useApp();
  const { isBengali } = useLanguage();

  const campId = String(params?.campId || '').trim();
  const [camp, setCamp] = useState<BloodCamp | null>(null);
  const [loading, setLoading] = useState(true);
  const [announcements, setAnnouncements] = useState<CampAnnouncement[]>([]);
  const [registrationsMap, setRegistrationsMap] = useState<Record<string, CampRegistration>>({});
  const [busyAction, setBusyAction] = useState(false);
  const [showDonorIntentModal, setShowDonorIntentModal] = useState(false);
  const [showOrganizerModal, setShowOrganizerModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Incorrect venue or timings');
  const [reportDetails, setReportDetails] = useState('');

  useEffect(() => {
    setLoading(true);
    const unsubCamp = subscribeCampById(campId, (next) => {
      setCamp(next);
      setLoading(false);
    });
    const unsubAnn = subscribeCampAnnouncements(campId, setAnnouncements);
    const unsubReg = subscribeUserCampRegistrations(firebaseUser?.uid, setRegistrationsMap);
    return () => {
      unsubCamp();
      unsubAnn();
      unsubReg();
    };
  }, [campId, firebaseUser?.uid]);

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B132B] p-5 space-y-4">
        <div className="h-12 rounded-2xl bg-white dark:bg-[#0F1E3A] animate-pulse" />
        <div className="h-56 rounded-3xl bg-white dark:bg-[#0F1E3A] animate-pulse" />
        <div className="h-40 rounded-3xl bg-white dark:bg-[#0F1E3A] animate-pulse" />
      </div>
    );
  }

  if (!camp) {
    return (
      <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B132B] p-6 flex flex-col items-center justify-center text-center space-y-3">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Blood Camp Unavailable</h2>
        <p className="text-xs text-slate-500 dark:text-slate-300 max-w-sm">
          This camp may still be awaiting verification or is no longer listed.
        </p>
        <button
          type="button"
          onClick={() => navigate('blood')}
          className="min-h-[44px] rounded-xl bg-[#E11D48] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
        >
          Back to Blood Connect
        </button>
      </div>
    );
  }

  const myReg = registrationsMap[camp.id];
  const isInterested = myReg?.intent === 'interested';
  const isRegistered = myReg?.intent === 'donor_intent';
  const reminderSet = Boolean(myReg?.reminderSet);
  const isOrganizer = Boolean(firebaseUser?.uid && camp.organizerUid === firebaseUser.uid);

  const requireSignedIn = () => {
    if (firebaseUser) return true;
    showToast('Please sign in first to continue.', 'error');
    navigate('auth');
    return false;
  };

  const handleIntentAction = async (nextIntent: 'interested' | 'donor_intent' | 'withdrawn') => {
    if (!requireSignedIn()) return;
    setBusyAction(true);
    try {
      await setCampRegistrationIntent({
        camp,
        userName: user?.name || 'MYJPG Citizen',
        nextIntent,
        reminderSet: nextIntent === 'withdrawn' ? false : true
      });
      setShowDonorIntentModal(false);
      showToast(
        nextIntent === 'donor_intent'
          ? 'Donor interest recorded. Partner medical team determines eligibility onsite.'
          : nextIntent === 'interested'
            ? 'Marked as interested! You will receive live updates.'
            : 'Withdrawn from camp participation list.',
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Unable to update camp registration.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReminderToggle = async () => {
    if (!requireSignedIn()) return;
    setBusyAction(true);
    try {
      await toggleCampReminder(camp, !reminderSet, user?.name || 'Member');
      showToast(!reminderSet ? 'Camp reminder set.' : 'Camp reminder turned off.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Unable to update reminder.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleShare = async () => {
    const shareText = `${camp.title} on ${camp.eventDate} (${camp.startTime}–${camp.endTime}) at ${camp.venueName}, ${camp.locality}. Partner: ${camp.partnerBloodBankName}.`;
    const shareUrl = `${window.location.origin}/blood/camps/${camp.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: camp.title, text: shareText, url: shareUrl });
      } else {
        await navigator.clipboard?.writeText(`${shareText} ${shareUrl}`);
        showToast('Camp details & link copied.', 'success');
      }
    } catch {
      // cancelled share sheet
    }
  };

  const handleDownloadIcs = () => {
    const ics = buildCampIcsContent(camp);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${camp.id}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Calendar file (.ics) downloaded.', 'success');
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignedIn()) return;
    setBusyAction(true);
    try {
      await reportBloodCamp({
        campId: camp.id,
        campTitle: camp.title,
        reason: reportReason,
        details: reportDetails
      });
      setShowReportModal(false);
      setReportDetails('');
      showToast('Report submitted to MYJPG administrators.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to submit report.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className={`w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B132B] pb-24 ${isBengali ? 'font-bengali' : ''}`}>
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#0F1E3A]/90 backdrop-blur-md border-b border-rose-100 dark:border-white/10 px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => goBack()}
            className="w-10 h-10 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-slate-800 dark:text-white" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{camp.title}</h1>
            <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 truncate">
              {camp.organizerOrg} · {camp.locality}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share camp"
            className="w-10 h-10 rounded-full border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            aria-label="Report camp"
            className="w-10 h-10 rounded-full border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <Flag className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 sm:p-5 space-y-4">
        {isOrganizer && (
          <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/50 p-3.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-sky-900 dark:text-sky-100">
              You manage this camp ({camp.status.replace('_', ' ')}).
            </span>
            <button
              type="button"
              onClick={() => setShowOrganizerModal(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#007AFF] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" /> Open Organizer Controls
            </button>
          </div>
        )}

        {/* Poster Hero */}
        <div className="rounded-[26px] overflow-hidden bg-white dark:bg-[#0F1E3A] border border-rose-100 dark:border-white/10 shadow-xs">
          <div className="relative aspect-[16/9] bg-rose-50 dark:bg-white/5">
            <img
              src={camp.bannerUrl || DEFAULT_CAMP_POSTER}
              alt={camp.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/40 capitalize">
                {camp.status.replace('_', ' ')}
              </span>
              {camp.partnerVerified && (
                <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-[#007AFF] dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/40 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Verified Blood Centre Partnership
                </span>
              )}
              <span className="ml-auto inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                <Users className="w-3.5 h-3.5 text-[#E11D48]" />
                {camp.interestedCount || 0} interested · {camp.registeredCount || 0} donor intent
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
              {camp.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {camp.description}
            </p>
            {camp.purpose && (
              <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                Purpose: {camp.purpose}
              </p>
            )}
          </div>
        </div>

        {/* Schedule, Venue & Directions */}
        <section className="rounded-[24px] bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{camp.eventDate}</p>
                <p className="text-slate-500 dark:text-slate-300">
                  <Clock className="w-3 h-3 inline mr-1" />
                  {camp.startTime} – {camp.endTime}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#007AFF] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{camp.venueName}</p>
                <p className="text-slate-500 dark:text-slate-300">
                  {camp.address}, {camp.locality}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                navigate('maps-explorer', {
                  focusLat: camp.lat,
                  focusLng: camp.lng,
                  query: camp.venueName
                })
              }
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#007AFF] text-white px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" /> Get Directions
            </button>
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-[#FAF8F5] dark:bg-white/5 text-slate-800 dark:text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-[#E11D48]" /> Add to Calendar (.ics)
            </button>
            <a
              href={buildGoogleCalendarUrl(camp)}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-[#FAF8F5] dark:bg-white/5 text-[#007AFF] dark:text-sky-300 px-3.5 py-2 text-xs font-bold"
            >
              Google Calendar
            </a>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleReminderToggle()}
              className={`min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer ${
                reminderSet
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[#FAF8F5] dark:bg-white/5 border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200'
              }`}
            >
              {reminderSet ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              <span>{reminderSet ? 'Reminder Set' : 'Set Reminder'}</span>
            </button>
          </div>
        </section>

        {/* Partner Blood Centre & Facilities */}
        <section className="rounded-[24px] bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 space-y-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Building2 className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-slate-900 dark:text-white">
                Partner Blood Centre: {camp.partnerBloodBankName}
              </p>
              <p className="text-slate-600 dark:text-slate-300">{camp.medicalTeamInfo}</p>
              {camp.partnerConfirmationNote && (
                <p className="text-slate-500 dark:text-slate-400">Reference: {camp.partnerConfirmationNote}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
            <div>
              <p className="font-bold text-slate-900 dark:text-white">
                Organizer: {camp.organizerOrg} ({camp.organizerName})
              </p>
              {camp.partnerOrganizations?.length > 0 && (
                <p className="text-slate-500 dark:text-slate-400">
                  With: {camp.partnerOrganizations.join(', ')}
                </p>
              )}
            </div>
            {camp.organizerPhone && (
              <button
                type="button"
                onClick={() => openResidentContact(`tel:${camp.organizerPhone}`)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" /> Contact Organizer
              </button>
            )}
          </div>

          {camp.facilities?.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-white/10 space-y-1">
              <p className="font-bold text-slate-900 dark:text-white">On-Site Facilities</p>
              <p className="text-slate-600 dark:text-slate-300">{camp.facilities.join(' · ')}</p>
              {camp.refreshments?.length > 0 && (
                <p className="text-emerald-700 dark:text-emerald-300 font-semibold">
                  Refreshments provided (hospitality only): {camp.refreshments.join(', ')}
                </p>
              )}
            </div>
          )}

          {camp.safetyInstructions && (
            <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/40 p-3 flex gap-2">
              <ShieldAlert className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-rose-950 dark:text-rose-200">Medical Screening & Safety Note</p>
                <p className="text-rose-900/90 dark:text-rose-200/90 leading-relaxed">{camp.safetyInstructions}</p>
              </div>
            </div>
          )}
        </section>

        {/* Live Announcements */}
        <section className="rounded-[24px] bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Megaphone className="w-4 h-4 text-[#007AFF]" />
            <span>Organizer Updates ({announcements.length})</span>
          </h3>
          {announcements.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No live organizer updates posted yet. Express interest to be notified of updates.
            </p>
          ) : (
            <div className="space-y-2.5">
              {announcements.map((a) => (
                <div key={a.id} className="rounded-xl bg-[#FAF8F5] dark:bg-white/5 border border-slate-200/70 dark:border-white/10 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <b className="text-slate-800 dark:text-slate-200">{a.authorName}</b>
                    <span>{new Date(a.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{a.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Post-event results if completed */}
        {camp.status === 'completed' && (camp.confirmedDonationsCount !== undefined || (camp.postEventPhotos?.length ?? 0) > 0) && (
          <section className="rounded-[24px] bg-white dark:bg-[#0F1E3A] border border-emerald-200 dark:border-emerald-800/40 p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Post-Event Summary</h3>
            {camp.confirmedDonationsCount !== undefined && (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {camp.confirmedDonationsCount} units confirmed collected with {camp.confirmedByPartnerName || camp.partnerBloodBankName}.
              </p>
            )}
            {camp.postEventPhotos?.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {camp.postEventPhotos.map((src, i) => (
                  <img key={i} src={src} alt={`Camp photo ${i + 1}`} className="w-full h-28 object-cover rounded-xl" />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Participation Actions */}
        {!['cancelled', 'completed', 'rejected'].includes(camp.status) && (
          <section className="rounded-[24px] bg-white dark:bg-[#0F1E3A] border border-rose-200/80 dark:border-white/10 p-4 space-y-3">
            {camp.registrationClosed ? (
              <p className="text-xs font-bold text-amber-700 dark:text-amber-300 text-center">
                Pre-registration for this camp has been closed by the organizer.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleIntentAction(isInterested ? 'withdrawn' : 'interested')}
                  className={`flex-1 min-w-[140px] min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    isInterested
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[#FAF8F5] dark:bg-white/5 border-slate-200 dark:border-white/15 text-slate-800 dark:text-white'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isInterested ? "Interested ✓ (Withdraw)" : "I'm Interested"}</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => {
                    if (isRegistered) void handleIntentAction('withdrawn');
                    else setShowDonorIntentModal(true);
                  }}
                  className={`flex-1 min-w-[175px] min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    isRegistered
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-[#E11D48] hover:bg-[#BE123C] text-white shadow-sm'
                  }`}
                >
                  <HeartHandshake className="w-4 h-4" />
                  <span>{isRegistered ? 'Donor Intent Recorded (Withdraw)' : 'Register Interest to Donate'}</span>
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Donor Intent Consent & Medical Screening Disclaimer Modal */}
      {showDonorIntentModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F1E3A] border border-rose-200 dark:border-white/10 p-5 space-y-4 shadow-2xl animate-sheet-up">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Confirm Voluntary Donor Interest
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Expressing interest notifies the organizer so they can plan seating and refreshments. It does <b>not</b> verify or confirm your medical eligibility — partner blood centre doctors perform onsite medical screening at the venue. You may withdraw anytime.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowDonorIntentModal(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleIntentAction('donor_intent')}
                className="min-h-[42px] px-4 rounded-xl bg-[#E11D48] text-white text-xs font-bold cursor-pointer"
              >
                Confirm Interest
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Camp Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F1E3A] border border-slate-200 dark:border-white/10 p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Report Camp Information</h3>
              <button type="button" onClick={() => setShowReportModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option>Incorrect venue or timings</option>
              <option>Unverified blood centre partnership</option>
              <option>Suspicious or misleading solicitation</option>
              <option>Camp cancelled or not happening</option>
            </select>
            <textarea
              rows={3}
              required
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Provide details so MYJPG moderators can verify immediately..."
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3 py-2 text-xs text-slate-900 dark:text-white resize-none"
            />
            <button
              type="submit"
              disabled={busyAction}
              className="w-full min-h-[42px] rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
            >
              Submit Report to Moderation
            </button>
          </form>
        </div>
      )}

      {showOrganizerModal && (
        <OrganizerCampManager
          camp={camp}
          organizerName={user?.name || camp.organizerName}
          onClose={() => setShowOrganizerModal(false)}
        />
      )}
    </div>
  );
};
