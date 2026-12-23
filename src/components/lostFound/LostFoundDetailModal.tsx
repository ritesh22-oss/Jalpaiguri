import React, { useMemo, useState } from 'react';
import {
  X,
  MapPin,
  Clock,
  Phone,
  MessageSquare,
  CheckCircle2,
  Edit3,
  Trash2,
  Flag,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Gift,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import { collection, deleteDoc, doc, setDoc, updateDoc } from '../../lib/firestore';
import { db, isFirebaseConfigured } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import { openResidentContact } from '../../lib/developerTestMode';
import { LostFoundItem } from '../../types';
import {
  findPotentialMatches,
  formatRelativeReportTime,
  getCategoryMeta,
  getItemPhotos,
  getPublicLocationText,
  isItemRecovered,
  sanitizePublicSensitiveText
} from '../../utils/lostFoundClient';
import { buildWhatsappUrl } from '../../utils/localServicesClient';
import { renderLostFoundCategoryIcon } from './categoryIcons';
import { Button } from '../common/Button';

interface LostFoundDetailModalProps {
  item: LostFoundItem | null;
  allItems: LostFoundItem[];
  distanceLabel?: string;
  onClose: () => void;
  onEdit: (item: LostFoundItem) => void;
  onSelectOther: (item: LostFoundItem) => void;
}

export const LostFoundDetailModal: React.FC<LostFoundDetailModalProps> = ({
  item,
  allItems,
  distanceLabel,
  onClose,
  onEdit,
  onSelectOther
}) => {
  const { firebaseUser, user } = useAuth();
  const { isBengali } = useLanguage();
  const { showToast } = useApp();
  const [photoIdx, setPhotoIdx] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [showFlagForm, setShowFlagForm] = useState(false);
  const [flagReason, setFlagReason] = useState('');
  const [flagSent, setFlagSent] = useState(false);

  const photos = useMemo(() => (item ? getItemPhotos(item) : []), [item]);
  const matches = useMemo(
    () => (item && !isItemRecovered(item) ? findPotentialMatches(item, allItems) : []),
    [item, allItems]
  );

  if (!item) return null;

  const isOwner = Boolean(firebaseUser && item.ownerUid && item.ownerUid === firebaseUser.uid);
  const isAdmin = user?.role === 'admin';
  const canManage = isOwner || isAdmin;
  const recovered = isItemRecovered(item);
  const catMeta = getCategoryMeta(item.category);

  const safePhone = item.contactPreference && item.contactPreference !== 'In-app contact'
    ? item.contactPreference
    : '';
  const whatsappUrl = buildWhatsappUrl(
    safePhone,
    `Hi, I saw your MYJPG Lost & Found post: "${item.title}" (${item.type}).`
  );

  const handleMarkRecovered = async () => {
    if (!db || !isFirebaseConfigured || !firebaseUser) return;
    setIsBusy(true);
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'lost_found', item.id), {
        status: 'Recovered',
        recoveredAt: nowIso,
        updatedAt: nowIso,
        statusHistory: [
          ...(item.statusHistory || []),
          {
            status: 'Recovered',
            note: isAdmin && !isOwner ? 'Marked recovered by admin' : 'Marked recovered by reporter',
            at: nowIso,
            by: firebaseUser.displayName || user?.name || 'User'
          }
        ]
      });
      showToast(isBengali ? 'উদ্ধার হয়েছে হিসেবে চিহ্নিত!' : 'Marked as recovered.', 'success');
      onClose();
    } catch {
      showToast('Failed to update status.', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!db || !isFirebaseConfigured || !firebaseUser) return;
    setIsBusy(true);
    try {
      await deleteDoc(doc(db, 'lost_found', item.id));
      showToast(isBengali ? 'রিপোর্ট মুছে ফেলা হয়েছে।' : 'Report removed.', 'success');
      onClose();
    } catch {
      showToast('Failed to delete report.', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      showToast(isBengali ? 'রিপোর্ট করতে সাইন ইন করুন।' : 'Please sign in to report suspicious listings.', 'info');
      return;
    }
    if (!flagReason.trim() || !db || !isFirebaseConfigured) return;
    setIsBusy(true);
    try {
      const flagId = `lff-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(collection(db, 'lost_found_flags'), flagId), {
        id: flagId,
        reportId: item.id,
        reportTitle: item.title,
        reporterUid: firebaseUser.uid,
        reporterName: user?.name || firebaseUser.displayName || 'Citizen',
        reason: flagReason.trim().slice(0, 400),
        status: 'open',
        createdAt: new Date().toISOString()
      });
      setFlagSent(true);
      setShowFlagForm(false);
      setFlagReason('');
      showToast(isBengali ? 'অ্যাডমিন টিমকে জানানো হয়েছে।' : 'Flagged for admin review.', 'success');
    } catch {
      showToast('Unable to submit report right now.', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div
        className="bg-white dark:bg-[#0D1B35] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border-t sm:border border-sky-200/80 dark:border-sky-500/20 shadow-2xl max-h-[92dvh] flex flex-col animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Image or Category Placeholder */}
        <div className="relative w-full h-56 bg-sky-50 dark:bg-[#071124] shrink-0 overflow-hidden">
          {photos.length > 0 ? (
            <>
              <img
                src={photos[photoIdx % photos.length]}
                alt={item.title}
                className="w-full h-full object-cover"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setPhotoIdx((p) => (p - 1 + photos.length) % photos.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/55 text-white flex items-center justify-center cursor-pointer hover:bg-slate-900/75"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoIdx((p) => (p + 1) % photos.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/55 text-white flex items-center justify-center cursor-pointer hover:bg-slate-900/75"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <span className="absolute bottom-3 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-slate-900/60 text-white text-[11px] font-medium">
                    {(photoIdx % photos.length) + 1} / {photos.length}
                  </span>
                </>
              )}
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-sky-50 via-cyan-50/70 to-blue-50 dark:from-[#0A1830] dark:via-[#0D2140] dark:to-[#071124]">
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center ${catMeta.iconBgClass} ${catMeta.iconClass}`}>
                {renderLostFoundCategoryIcon(item.category, 'w-8 h-8')}
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isBengali ? 'কোনো ছবি যুক্ত করা হয়নি' : 'No photograph uploaded'}
              </span>
            </div>
          )}

          <Button
            variant="icon"
            onClick={onClose}
            className="absolute top-3 right-3 w-10 h-10 bg-white/95 dark:bg-[#0D1B35]/95 border-transparent"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Scrollable Details */}
        <div className="p-5 overflow-y-auto overscroll-contain space-y-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span
                className={`font-semibold ${
                  recovered
                    ? 'text-teal-600 dark:text-teal-400'
                    : item.type === 'Lost'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#007AFF] dark:text-sky-400'
                }`}
              >
                {recovered ? (isBengali ? 'উদ্ধার হয়েছে' : 'Recovered') : item.type}
              </span>
              <span aria-hidden="true">·</span>
              <span>{isBengali ? catMeta.labelBn : catMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {formatRelativeReportTime(item, isBengali)}
              </span>
            </div>

            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug">
              {sanitizePublicSensitiveText(item.title)}
            </h2>

            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#007AFF] dark:text-sky-400 shrink-0" />
              <span>
                {getPublicLocationText(item)}
                {distanceLabel ? ` · ${distanceLabel}` : ''}
              </span>
            </p>
          </div>

          {item.reward && item.type === 'Lost' && !recovered && (
            <div className="rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/20 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-200">
              <Gift className="w-4 h-4 shrink-0" />
              <span>
                {isBengali ? 'পুরস্কার: ' : 'Reward offered: '}
                <strong>{sanitizePublicSensitiveText(item.reward)}</strong>
              </span>
            </div>
          )}

          {item.description && (
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {sanitizePublicSensitiveText(item.description)}
            </p>
          )}

          {/* Safety reminder */}
          <div className="rounded-xl bg-sky-50/70 dark:bg-sky-500/10 border border-sky-100 dark:border-sky-500/20 px-3 py-2 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-[#007AFF] dark:text-sky-400 shrink-0" />
            <span>
              {isBengali
                ? 'সর্বদা জনসমক্ষে মিলিত হন এবং মালিকানা নিশ্চিত করুন।'
                : 'Meet in a safe public spot and verify ownership before handover.'}
            </span>
          </div>

          {/* Contact Actions */}
          {!recovered && safePhone && (
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="primary"
                onClick={() =>
                  openResidentContact(
                    item.contactMethod === 'sms'
                      ? `sms:${safePhone.replace(/\s+/g, '')}`
                      : `tel:${safePhone.replace(/\s+/g, '')}`
                  )
                }
              >
                <Phone className="w-4 h-4" />
                <span>{item.contactMethod === 'sms' ? 'SMS' : isBengali ? 'কল করুন' : 'Call'}</span>
              </Button>
              {whatsappUrl && (
                <Button
                  variant="secondary"
                  onClick={() => openResidentContact(whatsappUrl)}
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>WhatsApp</span>
                </Button>
              )}
            </div>
          )}

          {/* Smart Possible Matches */}
          {matches.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-sky-100 dark:border-white/10">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Sparkles className="w-4 h-4 text-[#007AFF] dark:text-sky-400" />
                <span>{isBengali ? 'সম্ভাব্য মিল (নিশ্চিত নয়)' : 'Possible Matches (Not Confirmed)'}</span>
              </div>
              <div className="space-y-2">
                {matches.map(({ item: m, reasons }) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectOther(m)}
                    className="w-full p-2.5 rounded-xl bg-sky-50/50 dark:bg-white/5 border border-sky-100 dark:border-white/10 hover:border-[#007AFF] text-left flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <div className="w-9 h-9 rounded-lg bg-white dark:bg-[#0B1730] flex items-center justify-center text-[#007AFF] dark:text-sky-400 shrink-0">
                      {renderLostFoundCategoryIcon(m.category, 'w-4 h-4')}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{m.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {m.type} · {reasons.slice(0, 2).join(' · ')}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Owner / Admin Management Controls */}
          {canManage && (
            <div className="pt-3 border-t border-sky-100 dark:border-white/10 flex flex-wrap gap-2">
              {!recovered && (
                <Button variant="secondary" size="sm" onClick={handleMarkRecovered} disabled={isBusy} className="flex-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isBengali ? 'উদ্ধার চিহ্নিত করুন' : 'Mark Recovered'}</span>
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => onEdit(item)} disabled={isBusy}>
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isBengali ? 'সম্পাদনা' : 'Edit'}</span>
              </Button>
              <Button variant="emergency" size="sm" onClick={handleDelete} disabled={isBusy}>
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isBengali ? 'মুছুন' : 'Delete'}</span>
              </Button>
            </div>
          )}

          {/* Report Suspicious / Scam */}
          {!isOwner && !flagSent && (
            <div className="pt-2 border-t border-sky-100 dark:border-white/10">
              {!showFlagForm ? (
                <button
                  type="button"
                  onClick={() => setShowFlagForm(true)}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{isBengali ? 'সন্দেহজনক বা প্রতারণা হিসেবে রিপোর্ট করুন' : 'Report suspicious or scam listing'}</span>
                </button>
              ) : (
                <form onSubmit={handleSubmitFlag} className="space-y-2 animate-fade-up">
                  <textarea
                    rows={2}
                    required
                    value={flagReason}
                    onChange={(e) => setFlagReason(e.target.value)}
                    placeholder={isBengali ? 'কেন এটি সন্দেহজনক তা সংক্ষেপে লিখুন...' : 'Briefly describe why this listing seems suspicious...'}
                    className="w-full rounded-xl border border-rose-200 dark:border-rose-400/30 bg-white dark:bg-[#071124] p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-rose-500"
                  />
                  <div className="flex items-center gap-2">
                    <Button type="submit" variant="emergency" size="sm" disabled={isBusy}>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{isBengali ? 'রিপোর্ট পাঠান' : 'Submit Flag'}</span>
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setShowFlagForm(false)}>
                      {isBengali ? 'বাতিল' : 'Cancel'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
