import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Edit3,
  ImagePlus,
  Megaphone,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  X,
  XCircle
} from 'lucide-react';
import type { BloodCamp, CampAnnouncementType } from '../../types/bloodConnect';
import {
  compressCampImageFile,
  organizerUpdateCampLifecycle,
  postCampAnnouncement
} from '../../services/bloodConnectService';
import { CampPublishingWizard } from './CampPublishingWizard';
import { useApp } from '../../context/AppContext';

interface OrganizerCampManagerProps {
  camp: BloodCamp;
  organizerName: string;
  onClose: () => void;
}

export const OrganizerCampManager: React.FC<OrganizerCampManagerProps> = ({
  camp,
  organizerName,
  onClose
}) => {
  const { showToast } = useApp();
  const [editingWizard, setEditingWizard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementType, setAnnouncementType] = useState<CampAnnouncementType>('update');
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [confirmedCount, setConfirmedCount] = useState<string>(
    camp.confirmedDonationsCount !== undefined ? String(camp.confirmedDonationsCount) : ''
  );
  const [confirmedPartner, setConfirmedPartner] = useState<string>(
    camp.confirmedByPartnerName || camp.partnerBloodBankName || ''
  );
  const [postPhotos, setPostPhotos] = useState<string[]>(camp.postEventPhotos || []);

  const isTerminal = ['completed', 'cancelled', 'rejected'].includes(camp.status);

  const handlePublishAnnouncement = async () => {
    if (!announcementText.trim()) return;
    setBusy(true);
    try {
      const res = await postCampAnnouncement({
        campId: camp.id,
        authorName: organizerName || camp.organizerName,
        message: announcementText.trim(),
        type: announcementType
      });
      setAnnouncementText('');
      showToast(
        res.pushed ? 'Announcement posted & participants notified.' : 'Announcement posted to live camp updates.',
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not post announcement.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLifecycleChange = async (nextStatus: 'ongoing' | 'completed' | 'cancelled') => {
    if (nextStatus === 'cancelled' && !cancelReason.trim()) {
      showToast('Please enter a brief cancellation reason for interested donors.', 'error');
      return;
    }
    setBusy(true);
    try {
      await organizerUpdateCampLifecycle({
        camp,
        nextStatus,
        cancellationReason: nextStatus === 'cancelled' ? cancelReason.trim() : undefined,
        confirmedDonationsCount:
          nextStatus === 'completed' && confirmedCount.trim() ? Number(confirmedCount) : undefined,
        confirmedByPartnerName: nextStatus === 'completed' ? confirmedPartner.trim() : undefined,
        postEventPhotos: postPhotos,
        organizerName: organizerName || camp.organizerName
      });
      showToast(`Camp marked as ${nextStatus}.`, 'success');
      setShowCancelConfirm(false);
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Unable to update camp status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRegistration = async () => {
    setBusy(true);
    try {
      await organizerUpdateCampLifecycle({
        camp,
        registrationClosed: !camp.registrationClosed,
        organizerName: organizerName || camp.organizerName
      });
      showToast(
        camp.registrationClosed ? 'Donor interest registration reopened.' : 'Donor interest registration closed.',
        'info'
      );
    } catch (err: any) {
      showToast(err?.message || 'Unable to toggle registration.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPostPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const url = await compressCampImageFile(file);
      const updated = [...postPhotos, url].slice(0, 6);
      setPostPhotos(updated);
      await organizerUpdateCampLifecycle({
        camp,
        postEventPhotos: updated,
        organizerName: organizerName || camp.organizerName
      });
      showToast('Post-event photo added.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not upload photo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (editingWizard) {
    return (
      <CampPublishingWizard
        existingCamp={camp}
        onClose={() => setEditingWizard(false)}
        onSuccess={(_id, submitForReview, resetForReview) => {
          setEditingWizard(false);
          showToast(
            resetForReview
              ? 'Critical changes saved; camp moved back to pending review.'
              : submitForReview
                ? 'Camp updates saved.'
                : 'Draft saved.',
            'success'
          );
          onClose();
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-xl max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#FAF8F5] dark:bg-[#0B132B] border border-rose-200/70 dark:border-white/10 shadow-2xl overflow-hidden animate-sheet-up">
        <header className="px-5 py-4 bg-white dark:bg-[#0F1E3A] border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              Organizer Controls
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-300 truncate">{camp.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5 text-slate-600 dark:text-slate-300" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs space-y-0.5">
              <span className="text-slate-500 dark:text-slate-400">Current status</span>
              <p className="font-extrabold text-slate-900 dark:text-white capitalize">
                {camp.status.replace('_', ' ')} {camp.registrationClosed ? '· Registration closed' : ''}
              </p>
            </div>
            {!isTerminal && (
              <button
                type="button"
                onClick={() => setEditingWizard(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#007AFF]" />
                <span>Edit Camp Details</span>
              </button>
            )}
          </div>

          {!isTerminal && ['published', 'ongoing'].includes(camp.status) && (
            <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Megaphone className="w-3.5 h-3.5 text-[#E11D48]" />
                <span>Live Organizer Announcement</span>
              </h4>
              <div className="flex gap-2">
                {(['update', 'timing'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAnnouncementType(t)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize border cursor-pointer ${
                      announcementType === t
                        ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-[#E11D48] dark:text-rose-300'
                        : 'bg-[#FAF8F5] dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t === 'timing' ? 'Timing Notice' : 'General Update'}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="Share gate access, queue wait time, or partner doctor arrival updates..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white resize-none"
              />
              <button
                type="button"
                disabled={busy || !announcementText.trim()}
                onClick={() => void handlePublishAnnouncement()}
                className="min-h-[42px] w-full rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Post Announcement & Alert Participants
              </button>
            </div>
          )}

          {['published', 'ongoing'].includes(camp.status) && (
            <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Live Camp Controls
              </h4>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {camp.status === 'published' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleLifecycleChange('ongoing')}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <PlayCircle className="w-4 h-4" /> Mark Camp Started
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggleRegistration()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-[#FAF8F5] dark:bg-white/5 text-slate-800 dark:text-white px-3 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <PauseCircle className="w-4 h-4 text-amber-600" />
                  <span>{camp.registrationClosed ? 'Reopen Interest Registration' : 'Close Registration'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setShowCancelConfirm(true)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" /> Cancel Camp
                </button>
              </div>

              {showCancelConfirm && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 space-y-2">
                  <label className="block text-xs font-bold text-red-900 dark:text-red-200">
                    Cancellation Reason (sent to registered users) *
                  </label>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="e.g. Rescheduled due to medical team schedule conflict"
                    className="w-full rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-[#0F1E3A] px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setShowCancelConfirm(false)}
                      className="px-3 py-1.5 text-xs font-bold text-slate-600 cursor-pointer"
                    >
                      Keep Active
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleLifecycleChange('cancelled')}
                      className="rounded-lg bg-red-600 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Confirm Cancellation
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Post-Event Completion & Confirmed Aggregate Outcome */}
          {(['published', 'ongoing', 'completed'].includes(camp.status)) && (
            <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#E11D48]" />
                  <span>Post-Camp Wrap-Up & Partner Count</span>
                </h4>
                <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1 text-[11px] font-bold text-[#007AFF] cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" /> Add Photo
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleUploadPostPhoto} />
                </label>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Enter only the aggregate total confirmed by the partner blood centre. Never enter donor names or medical screening results.
              </p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Confirmed Units Collected
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={confirmedCount}
                    onChange={(e) => setConfirmedCount(e.target.value)}
                    placeholder="Optional aggregate total"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Confirming Partner Blood Centre
                  </label>
                  <input
                    type="text"
                    value={confirmedPartner}
                    onChange={(e) => setConfirmedPartner(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              {postPhotos.length > 0 && (
                <div className="flex gap-2 overflow-x-auto no-scrollbar pt-1">
                  {postPhotos.map((src, i) => (
                    <img key={i} src={src} alt={`Camp wrap-up ${i + 1}`} className="w-24 h-16 rounded-xl object-cover border border-slate-200 dark:border-white/10 shrink-0" />
                  ))}
                </div>
              )}
              {camp.status !== 'completed' ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLifecycleChange('completed')}
                  className="min-h-[44px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" /> Mark Camp Completed
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void organizerUpdateCampLifecycle({
                      camp,
                      confirmedDonationsCount: confirmedCount.trim() ? Number(confirmedCount) : undefined,
                      confirmedByPartnerName: confirmedPartner.trim(),
                      postEventPhotos: postPhotos,
                      organizerName: organizerName || camp.organizerName
                    }).then(() => showToast('Post-event outcome updated.', 'success'))
                  }
                  className="min-h-[42px] w-full rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
                >
                  Save Wrap-Up Details
                </button>
              )}
            </div>
          )}

          {camp.status === 'rejected' && (
            <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/40 p-4 flex gap-3 text-xs text-red-900 dark:text-red-200">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-bold">Rejected by Moderation</p>
                <p className="mt-0.5">{camp.rejectionReason || 'Please contact MYJPG support before resubmitting.'}</p>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/40 p-3 flex gap-2.5 text-[11px] text-slate-600 dark:text-sky-100">
            <ShieldCheck className="w-4 h-4 text-[#007AFF] shrink-0 mt-0.5" />
            <span>
              Changing venue, date, timings, or partner blood centre on a published camp automatically returns it to administrator verification.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
