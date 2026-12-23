import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  AlertCircle,
  Loader2,
  ShieldAlert,
  CheckCircle2,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { collection, doc, setDoc, updateDoc } from '../../lib/firestore';
import { db, isFirebaseConfigured } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { useLanguage } from '../../context/LanguageContext';
import { LostFoundCategoryName, LostFoundItem } from '../../types';
import {
  JALPAIGURI_LF_LOCALITIES,
  LOST_FOUND_CATEGORIES,
  LostFoundMatchResult,
  findPotentialMatches,
  getCategoryMeta,
  getItemPhotos,
  normalizeLostFoundCategory,
  sanitizePublicSensitiveText,
  uploadLostFoundPhoto
} from '../../utils/lostFoundClient';
import { apiUrl } from '../../lib/apiUrl';
import { renderLostFoundCategoryIcon } from './categoryIcons';
import { LostFoundLocationPicker } from './LostFoundMapPanel';
import { Button } from '../common/Button';

interface LostFoundReportModalProps {
  isOpen: boolean;
  initialType: 'Lost' | 'Found';
  editingItem?: LostFoundItem | null;
  existingItems: LostFoundItem[];
  onClose: () => void;
  onSaved?: (item: LostFoundItem, matches: LostFoundMatchResult[]) => void;
  onOpenMatch?: (item: LostFoundItem) => void;
  isAdminEdit?: boolean;
}

export const LostFoundReportModal: React.FC<LostFoundReportModalProps> = ({
  isOpen,
  initialType,
  editingItem,
  existingItems,
  onClose,
  onSaved,
  onOpenMatch,
  isAdminEdit = false
}) => {
  const { firebaseUser, user } = useAuth();
  const { location } = useLocation();
  const { isBengali } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [type, setType] = useState<'Lost' | 'Found'>(initialType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<LostFoundCategoryName>('Wallet');
  const [description, setDescription] = useState('');
  const [locality, setLocality] = useState(location?.locality || 'Kadamtala');
  const [locationText, setLocationText] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [hideExactLocation, setHideExactLocation] = useState(true);
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [incidentTime, setIncidentTime] = useState('');
  const [contactMethod, setContactMethod] = useState<'call' | 'whatsapp' | 'sms' | 'in_app'>('call');
  const [phone, setPhone] = useState(user?.phone || '');
  const [reward, setReward] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<Array<{ file: File; preview: string }>>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [submittedMatches, setSubmittedMatches] = useState<LostFoundMatchResult[] | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSubmittedMatches(null);
    setPendingFiles([]);
    setUploadProgress(null);

    if (editingItem) {
      setType(editingItem.type);
      setTitle(editingItem.title);
      setCategory(normalizeLostFoundCategory(editingItem.category));
      setDescription(editingItem.description || '');
      setLocality(editingItem.locality || 'Kadamtala');
      setLocationText(editingItem.location || '');
      setCoords(
        typeof editingItem.lat === 'number' && typeof editingItem.lng === 'number'
          ? { lat: editingItem.lat, lng: editingItem.lng }
          : null
      );
      setHideExactLocation(editingItem.hideExactLocation !== false);
      setIncidentDate(editingItem.incidentDate || new Date().toISOString().slice(0, 10));
      setIncidentTime(editingItem.incidentTime || '');
      setContactMethod(editingItem.contactMethod || 'call');
      setPhone(editingItem.contactPreference || user?.phone || '');
      setReward(editingItem.reward || '');
      setPhotos(getItemPhotos(editingItem));
    } else {
      setType(initialType);
      setTitle('');
      setCategory('Wallet');
      setDescription('');
      setLocality(
        JALPAIGURI_LF_LOCALITIES.find((l) =>
          (location?.locality || '').toLowerCase().includes(l.toLowerCase())
        ) || 'Kadamtala'
      );
      setLocationText('');
      setCoords(null);
      setHideExactLocation(true);
      setIncidentDate(new Date().toISOString().slice(0, 10));
      setIncidentTime('');
      setContactMethod('call');
      setPhone(user?.phone || '');
      setReward('');
      setPhotos([]);
    }
  }, [isOpen, initialType, editingItem, location?.locality, user?.phone]);

  useEffect(() => {
    if (!editingItem) {
      const meta = getCategoryMeta(category);
      if (meta.sensitiveByDefault) setHideExactLocation(true);
    }
  }, [category, editingItem]);

  if (!isOpen) return null;

  const isSensitiveCat = Boolean(getCategoryMeta(category).sensitiveByDefault);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const selected = Array.from(e.target.files || []);
    if (!selected.length) return;
    const total = photos.length + pendingFiles.length + selected.length;
    if (total > 5) {
      setErrorMsg(isBengali ? 'সর্বোচ্চ ৫টি ছবি আপলোড করা যাবে।' : 'You can attach up to 5 photographs.');
      return;
    }
    const next: Array<{ file: File; preview: string }> = [];
    for (const file of selected) {
      if (!file.type.startsWith('image/')) {
        setErrorMsg(isBengali ? 'শুধু JPG, PNG বা WebP ছবি নির্বাচন করুন।' : 'Please select valid image files (JPG, PNG, WebP).');
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        setErrorMsg(isBengali ? 'প্রতিটি ছবি ১০ MB-এর কম হতে হবে।' : 'Each photo must be under 10 MB.');
        continue;
      }
      next.push({ file, preview: URL.createObjectURL(file) });
    }
    setPendingFiles((prev) => [...prev, ...next]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeExistingPhoto = (url: string) => {
    setPhotos((prev) => prev.filter((p) => p !== url));
  };

  const removePendingPhoto = (preview: string) => {
    URL.revokeObjectURL(preview);
    setPendingFiles((prev) => prev.filter((p) => p.preview !== preview));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!firebaseUser) {
      setErrorMsg(isBengali ? 'রিপোর্ট পোস্ট করতে অনুগ্রহ করে সাইন ইন করুন।' : 'Please sign in to submit a report.');
      return;
    }
    const cleanTitle = sanitizePublicSensitiveText(title.trim());
    if (!cleanTitle) {
      setErrorMsg(isBengali ? 'অনুগ্রহ করে জিনিসের নাম লিখুন।' : 'Please enter the item name.');
      return;
    }
    const cleanContact = phone.trim();
    if (!cleanContact && contactMethod !== 'in_app') {
      setErrorMsg(isBengali ? 'যোগাযোগের নম্বর লিখুন।' : 'Please provide a contact number.');
      return;
    }

    setIsSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const reportId = editingItem?.id || `lf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      // Upload newly selected images securely to Firebase Storage
      const uploadedUrls: string[] = [];
      for (let i = 0; i < pendingFiles.length; i++) {
        const pf = pendingFiles[i];
        try {
          const url = await uploadLostFoundPhoto(reportId, pf.file, (pct) => {
            const overall = Math.round(((i + pct / 100) / pendingFiles.length) * 100);
            setUploadProgress(overall);
          });
          uploadedUrls.push(url);
        } catch (uploadErr: any) {
          throw new Error(
            uploadErr?.code === 'storage/unauthorized'
              ? 'Photo upload permission is not yet enabled in Firebase Storage. Please try again without a photo or deploy updated storage.rules.'
              : uploadErr?.message || 'Failed to upload item photograph.'
          );
        }
      }
      setUploadProgress(null);

      const finalPhotos = [...photos, ...uploadedUrls];
      const safeDescription = sanitizePublicSensitiveText(description.trim());
      const safeLocation = sanitizePublicSensitiveText(
        locationText.trim() || `${locality}, Jalpaiguri`
      );
      const approxLocation = `${locality}, Jalpaiguri`;

      const historyEntry = {
        status: editingItem ? 'Updated' : 'Reported',
        note: editingItem
          ? isAdminEdit
            ? 'Edited by administrator'
            : 'Updated by reporter'
          : `${type} item notice published`,
        at: nowIso,
        by: firebaseUser.displayName || user?.name || (isAdminEdit ? 'Admin' : 'Resident')
      };

      const payload: LostFoundItem = {
        id: reportId,
        type,
        category,
        title: cleanTitle,
        description: safeDescription || (type === 'Lost' ? 'Please reach out if you have seen this item.' : 'Found item available for verified handover.'),
        location: safeLocation,
        locality,
        approximateLocation: approxLocation,
        lat: coords?.lat ?? editingItem?.lat,
        lng: coords?.lng ?? editingItem?.lng,
        hideExactLocation,
        date: editingItem?.date || 'Just now',
        incidentDate,
        incidentTime: incidentTime || undefined,
        imageUrl: finalPhotos[0] || undefined,
        photos: finalPhotos,
        contactPreference: cleanContact || 'In-app contact',
        contactMethod,
        reward: type === 'Lost' && reward.trim() ? sanitizePublicSensitiveText(reward.trim()) : undefined,
        status: editingItem?.status || 'Open',
        moderationStatus: editingItem?.moderationStatus || 'approved',
        ownerUid: editingItem?.ownerUid || firebaseUser.uid,
        ownerName: editingItem?.ownerName || user?.name || firebaseUser.displayName || 'Citizen',
        ownerEmail: editingItem?.ownerEmail || firebaseUser.email || undefined,
        createdAt: editingItem?.createdAt || nowIso,
        updatedAt: nowIso,
        statusHistory: [...(editingItem?.statusHistory || []), historyEntry]
      };

      // Clean undefined keys before Firestore write
      const firestoreData = Object.fromEntries(
        Object.entries(payload).filter(([, v]) => v !== undefined)
      );

      if (isFirebaseConfigured && db) {
        if (editingItem) {
          await updateDoc(doc(db, 'lost_found', reportId), firestoreData);
        } else {
          await setDoc(doc(collection(db, 'lost_found'), reportId), firestoreData);
        }
      }

      const matches = editingItem ? [] : findPotentialMatches(payload, existingItems);

      // Best-effort lightweight server notification for possible matches
      if (!editingItem && matches.length > 0 && firebaseUser) {
        firebaseUser
          .getIdToken()
          .then((token) =>
            fetch(apiUrl('/api/lost-found/match-notify'), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
              },
              body: JSON.stringify({
                reportId: payload.id,
                reportType: payload.type,
                reportTitle: payload.title,
                matchedReportIds: matches.map((m) => m.item.id)
              })
            })
          )
          .catch(() => {
            // Non-blocking best-effort notification
          });
      }

      onSaved?.(payload, matches);

      if (!editingItem && matches.length > 0) {
        setSubmittedMatches(matches);
      } else {
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save your report. Please try again.');
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={editingItem ? 'Edit Lost & Found Report' : 'Report Lost or Found Item'}
    >
      <div
        className="bg-white dark:bg-[#0D1B35] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border-t sm:border border-sky-200/80 dark:border-sky-500/20 shadow-2xl max-h-[92dvh] flex flex-col animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-sky-100 dark:border-white/10 flex items-center justify-between shrink-0 bg-sky-50/60 dark:bg-[#0A162C]">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              {editingItem
                ? isBengali ? 'রিপোর্ট সম্পাদনা করুন' : 'Edit Report'
                : type === 'Lost'
                ? isBengali ? 'হারানো জিনিস রিপোর্ট করুন' : 'Report Lost Item'
                : isBengali ? 'প্রাপ্ত জিনিস রিপোর্ট করুন' : 'Report Found Item'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isBengali ? 'জলপাইগুড়ি কমিউনিটি বোর্ডে প্রকাশিত হবে' : 'Shared safely with the Jalpaiguri community'}
            </p>
          </div>
          <Button
            variant="icon"
            onClick={onClose}
            className="w-10 h-10 bg-white dark:bg-white/10 border-sky-200/70 dark:border-white/10 shadow-none"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Post-submit Possible Matches View */}
        {submittedMatches ? (
          <div className="p-5 overflow-y-auto space-y-4">
            <div className="rounded-2xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200/80 dark:border-sky-400/25 p-4 text-center space-y-1.5">
              <CheckCircle2 className="w-8 h-8 text-[#007AFF] dark:text-sky-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isBengali ? 'আপনার রিপোর্ট প্রকাশিত হয়েছে' : 'Report Published'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isBengali
                  ? 'আমাদের সিস্টেমে কয়েকটি সম্ভাব্য মিল পাওয়া গেছে। এগুলি নিশ্চিত মালিকানা নয়।'
                  : 'We spotted possible matches in the community board. Please verify ownership privately.'}
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Sparkles className="w-4 h-4 text-[#007AFF] dark:text-sky-400" />
                <span>{isBengali ? 'সম্ভাব্য মিল' : 'Possible Matches (Not Confirmed)'}</span>
              </div>

              {submittedMatches.map(({ item, reasons }) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMatch?.(item);
                  }}
                  className="w-full text-left p-3 rounded-2xl bg-sky-50/50 dark:bg-white/5 border border-sky-200/70 dark:border-white/10 hover:border-[#007AFF] transition-colors flex items-center gap-3 cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#0B1730] border border-sky-100 dark:border-white/10 flex items-center justify-center text-[#007AFF] dark:text-sky-400 shrink-0">
                    {renderLostFoundCategoryIcon(item.category, 'w-5 h-5')}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.type} · {reasons.slice(0, 2).join(' · ')}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#007AFF] shrink-0" />
                </button>
              ))}
            </div>

            <Button variant="primary" fullWidth onClick={onClose}>
              {isBengali ? 'সম্পন্ন' : 'Done'}
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 overflow-y-auto overscroll-contain space-y-4">
            {/* Report Type Toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-sky-50 dark:bg-[#071124] border border-sky-100 dark:border-white/10">
              <button
                type="button"
                onClick={() => setType('Lost')}
                className={`h-10 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  type === 'Lost'
                    ? 'bg-gradient-to-r from-rose-500 to-red-500 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isBengali ? 'আমি হারিয়েছি' : 'I Lost Something'}
              </button>
              <button
                type="button"
                onClick={() => setType('Found')}
                className={`h-10 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  type === 'Found'
                    ? 'bg-gradient-to-r from-[#007AFF] to-[#0EA5E9] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isBengali ? 'আমি পেয়েছি' : 'I Found Something'}
              </button>
            </div>

            {/* Privacy Banner for sensitive categories */}
            {isSensitiveCat && (
              <div className="rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-400/25 px-3 py-2.5 flex items-start gap-2 text-[11px] text-slate-700 dark:text-sky-100">
                <ShieldAlert className="w-4 h-4 text-[#007AFF] dark:text-sky-400 shrink-0 mt-0.5" />
                <span>
                  {isBengali
                    ? 'গোপনীয়তা সুরক্ষা: পূর্ণ আধার/প্যান নম্বর বা ব্যক্তিগত ঠিকানা প্রকাশ করবেন না। স্বয়ংক্রিয়ভাবে সংখ্যা মাস্ক করা হবে।'
                    : 'Privacy protection: Do not post full Aadhaar/PAN numbers, unmasked ID photos, or private home addresses. Sensitive ID patterns are masked automatically.'}
                </span>
              </div>
            )}

            {/* Item Name */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBengali ? 'জিনিসের নাম *' : 'Item Name *'}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isBengali ? 'যেমন: কালো চামড়ার মানিব্যাগ' : 'e.g. Black leather wallet, silver keys'}
                className="w-full h-11 rounded-xl border border-sky-200/90 dark:border-white/15 bg-white dark:bg-[#071124] px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/15"
              />
            </div>

            {/* Category Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBengali ? 'বিভাগ' : 'Category'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {LOST_FOUND_CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`px-2 py-2 rounded-xl border text-[11px] font-medium flex flex-col items-center gap-1 transition-all cursor-pointer ${
                        active
                          ? 'bg-gradient-to-br from-[#007AFF] to-[#0EA5E9] border-transparent text-white shadow-xs'
                          : 'bg-sky-50/50 dark:bg-white/5 border-sky-100 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className={active ? 'text-white' : cat.iconClass}>
                        {renderLostFoundCategoryIcon(cat.id, 'w-4 h-4')}
                      </span>
                      <span className="truncate max-w-full">{isBengali ? cat.labelBn : cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBengali ? 'বিস্তারিত বিবরণ' : 'Description'}
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isBengali
                    ? 'রঙ, ব্র্যান্ড, চিহ্ন বা শনাক্ত করার তথ্য লিখুন...'
                    : 'Color, brand, distinguishing marks (avoid sharing private ID numbers)...'
                }
                className="w-full rounded-xl border border-sky-200/90 dark:border-white/15 bg-white dark:bg-[#071124] p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/15"
              />
            </div>

            {/* Date & Approximate Time */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBengali ? 'তারিখ' : 'Date'}
                </label>
                <input
                  type="date"
                  value={incidentDate}
                  onChange={(e) => setIncidentDate(e.target.value)}
                  className="w-full h-11 rounded-xl border border-sky-200/90 dark:border-white/15 bg-white dark:bg-[#071124] px-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#007AFF]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBengali ? 'আনুমানিক সময়' : 'Approx. Time'}
                </label>
                <input
                  type="time"
                  value={incidentTime}
                  onChange={(e) => setIncidentTime(e.target.value)}
                  className="w-full h-11 rounded-xl border border-sky-200/90 dark:border-white/15 bg-white dark:bg-[#071124] px-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#007AFF]"
                />
              </div>
            </div>

            {/* Locality & Last Known Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBengali ? 'এলাকা *' : 'Locality *'}
                </label>
                <select
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="w-full h-11 rounded-xl border border-sky-200/90 dark:border-white/15 bg-white dark:bg-[#071124] px-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#007AFF]"
                >
                  {JALPAIGURI_LF_LOCALITIES.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBengali ? 'সর্বশেষ জানা স্থান' : 'Landmark / Last Known Spot'}
                </label>
                <input
                  type="text"
                  value={locationText}
                  onChange={(e) => setLocationText(e.target.value)}
                  placeholder={isBengali ? 'যেমন: কদমতলা বাজার মোড়' : 'e.g. Near Kadamtala bus stop'}
                  className="w-full h-11 rounded-xl border border-sky-200/90 dark:border-white/15 bg-white dark:bg-[#071124] px-3 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#007AFF]"
                />
              </div>
            </div>

            {/* Interactive Google Map Picker */}
            <LostFoundLocationPicker
              value={coords}
              onChange={setCoords}
              fallbackCenter={location ? { lat: location.lat, lng: location.lng } : null}
            />

            {/* Approximate Location Privacy Toggle */}
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-sky-50/60 dark:bg-white/5 border border-sky-100 dark:border-white/10 cursor-pointer">
              <input
                type="checkbox"
                checked={hideExactLocation}
                onChange={(e) => setHideExactLocation(e.target.checked)}
                className="w-4 h-4 accent-[#007AFF]"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {isBengali
                  ? 'পাবলিকভাবে শুধুমাত্র আনুমানিক এলাকা দেখান'
                  : 'Show approximate area only on public listing'}
              </span>
            </label>

            {/* Multiple Photo Upload (Firebase Storage) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBengali ? 'ছবি (সর্বোচ্চ ৫টি)' : 'Photographs (up to 5)'}
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {photos.length + pendingFiles.length}/5
                </span>
              </div>

              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {isBengali
                    ? 'পরিচয়পত্র বা কার্ডের ছবি আপলোডের আগে আধার/প্যান/ভোটার/ব্যাংক নম্বর ও QR কোড ঢেকে (Blur/Mask) দিন।'
                    : 'Never upload unredacted Aadhaar, PAN, Voter ID, or bank card photos. Mask/cover ID numbers and QR codes before uploading.'}
                </span>
              </div>

              {(photos.length > 0 || pendingFiles.length > 0) && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((url) => (
                    <div key={url} className="relative aspect-square rounded-xl overflow-hidden border border-sky-200/80 dark:border-white/10 bg-sky-50 dark:bg-black/30">
                      <img src={url} alt="Item" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      <button
                        type="button"
                        onClick={() => removeExistingPhoto(url)}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {pendingFiles.map((pf) => (
                    <div key={pf.preview} className="relative aspect-square rounded-xl overflow-hidden border border-sky-300 dark:border-sky-500/40 bg-sky-50 dark:bg-black/30">
                      <img src={pf.preview} alt="Preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePendingPhoto(pf.preview)}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {photos.length + pendingFiles.length < 5 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3.5 px-4 rounded-xl border border-dashed border-sky-300 dark:border-sky-500/40 bg-sky-50/50 dark:bg-[#071124] hover:bg-sky-50 dark:hover:bg-[#13284D] flex items-center justify-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[#007AFF] dark:text-sky-400" />
                  <span>{isBengali ? 'ছবি আপলোড করুন (JPG, PNG, WebP)' : 'Upload photos (JPG, PNG, WebP · max 10 MB)'}</span>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
            </div>

            {/* Contact Method & Number */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBengali ? 'যোগাযোগের মাধ্যম' : 'Contact Method'}
                </label>
                <select
                  value={contactMethod}
                  onChange={(e) => setContactMethod(e.target.value as any)}
                  className="w-full h-11 rounded-xl border border-sky-200/90 dark:border-white/15 bg-white dark:bg-[#071124] px-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#007AFF]"
                >
                  <option value="call">{isBengali ? 'ফোন কল' : 'Phone Call'}</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">SMS</option>
                  <option value="in_app">{isBengali ? 'শুধু অ্যাপে' : 'Private Message'}</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {contactMethod === 'in_app'
                    ? isBengali ? 'ফোন (ঐচ্ছিক)' : 'Phone (optional)'
                    : isBengali ? 'যোগাযোগ নম্বর *' : 'Phone Number *'}
                </label>
                <input
                  type="tel"
                  required={contactMethod !== 'in_app'}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98320 XXXXX"
                  className="w-full h-11 rounded-xl border border-sky-200/90 dark:border-white/15 bg-white dark:bg-[#071124] px-3 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#007AFF]"
                />
              </div>
            </div>

            {/* Optional Reward for Lost Items */}
            {type === 'Lost' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBengali ? 'পুরস্কার (ঐচ্ছিক)' : 'Optional Reward'}
                </label>
                <input
                  type="text"
                  value={reward}
                  onChange={(e) => setReward(e.target.value)}
                  placeholder={isBengali ? 'যেমন: ₹500 কৃতজ্ঞতা স্বরূপ' : 'e.g. ₹500 token of gratitude'}
                  className="w-full h-11 rounded-xl border border-sky-200/90 dark:border-white/15 bg-white dark:bg-[#071124] px-3 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#007AFF]"
                />
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 px-3 py-2.5 flex items-center gap-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" fullWidth disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {uploadProgress !== null
                      ? isBengali
                        ? `ছবি আপলোড হচ্ছে (${uploadProgress}%)...`
                        : `Uploading photos (${uploadProgress}%)...`
                      : isBengali
                      ? 'প্রকাশ হচ্ছে...'
                      : 'Saving report...'}
                  </span>
                </>
              ) : editingItem ? (
                isBengali ? 'পরিবর্তন সংরক্ষণ করুন' : 'Save Changes'
              ) : (
                isBengali ? 'কমিউনিটি নোটিশ প্রকাশ করুন' : 'Publish Report'
              )}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};
