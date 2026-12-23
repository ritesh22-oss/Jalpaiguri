import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Check,
  Camera,
  Trash2,
  Loader2,
  Heart,
  Phone,
  MessageSquare,
  Bookmark,
  Briefcase,
  Landmark,
  Stethoscope,
  MapPin,
  ChevronRight,
  LogOut,
  Info
} from 'lucide-react';
import { BloodGroup, UserProfile } from '../../types';
import {
  deleteProfileAvatarFromStorage,
  isEligibleBloodDonorAge,
  uploadProfileAvatar
} from '../../utils/profileAvatar';

interface SheetShellProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const ProfileSheetShell: React.FC<SheetShellProps> = ({ isOpen, title, onClose, children }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white dark:bg-[#101A2C] w-full max-w-md rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[88dvh] flex flex-col border border-sky-100 dark:border-white/10 overflow-hidden animate-sheet-up">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20 mx-auto mt-2.5 sm:hidden" />
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-sky-100/80 dark:border-white/10 shrink-0">
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-tight">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-white/10 text-slate-600 dark:text-slate-200 hover:bg-sky-100 dark:hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1 overscroll-contain">{children}</div>
      </div>
    </div>
  );
};

interface EditProfileSheetProps {
  isOpen: boolean;
  user: UserProfile | null;
  firebasePhotoUrl?: string | null;
  phoneLocked?: boolean;
  isBengali: boolean;
  formatNumber: (v: number | string) => string;
  onClose: () => void;
  onSave: (data: Partial<UserProfile>) => Promise<boolean>;
}

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', "I don't know"];

export const EditProfileSheet: React.FC<EditProfileSheetProps> = ({
  isOpen,
  user,
  firebasePhotoUrl,
  phoneLocked,
  isBengali,
  formatNumber,
  onClose,
  onSave
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState('');
  const [age, setAge] = useState<string>('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | 'Prefer not to say'>('Prefer not to say');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>("I don't know");
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [isDonor, setIsDonor] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isOpen || !user) return;
    setName(user.name || '');
    setAge(user.age ? String(user.age) : '');
    setGender(user.gender || 'Prefer not to say');
    setBloodGroup(user.bloodGroup || "I don't know");
    setLocation(user.location || '');
    setPhone(user.phone || '');
    setIsDonor(Boolean(user.isBloodDonor));
    setAvatarUrl(user.avatarUrl || null);
    setError(null);
    setSaved(false);
  }, [isOpen, user]);

  const numericAge = age.trim() ? Number(age) : NaN;
  const donorEligible = isEligibleBloodDonorAge(numericAge);

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user?.id) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const uploadedUrl = await uploadProfileAvatar(user.id, file);
      const previousUrl = avatarUrl;
      setAvatarUrl(uploadedUrl);
      if (previousUrl && previousUrl !== uploadedUrl) {
        await deleteProfileAvatarFromStorage(previousUrl);
      }
    } catch (err: any) {
      setError(
        err?.code === 'storage/unauthorized'
          ? isBengali
            ? 'ছবি আপলোডের অনুমতি নেই। Firebase Storage rules ডিপ্লয় করুন।'
            : 'Upload blocked by Storage permissions. Please deploy the latest storage.rules.'
          : err?.message || (isBengali ? 'ছবি আপলোড করা যায়নি।' : 'Could not upload profile photo.')
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setError(null);
    const prev = avatarUrl;
    setAvatarUrl(null);
    if (prev) await deleteProfileAvatarFromStorage(prev);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(isBengali ? 'অনুগ্রহ করে আপনার নাম লিখুন।' : 'Please enter your full name.');
      return;
    }
    if (age.trim() && (!Number.isFinite(numericAge) || numericAge < 13 || numericAge > 120)) {
      setError(isBengali ? 'সঠিক বয়স লিখুন (১৩–১২০)।' : 'Please enter a valid age between 13 and 120.');
      return;
    }
    if (isDonor && !donorEligible) {
      setError(
        isBengali
          ? 'রক্তদাতা হিসেবে নিবন্ধনের জন্য বয়স ১৮ থেকে ৬৫ বছরের মধ্যে হতে হবে।'
          : 'You must be between 18 and 65 years old to register as a blood donor.'
      );
      return;
    }

    setSaving(true);
    try {
      const ok = await onSave({
        name: trimmedName,
        age: age.trim() ? numericAge : undefined,
        gender,
        bloodGroup,
        location: location.trim() || user?.location || 'Jalpaiguri',
        phone: phoneLocked ? user?.phone : phone.trim(),
        isBloodDonor: isDonor && donorEligible,
        avatarUrl: avatarUrl || undefined
      });
      if (!ok) {
        setError(isBengali ? 'প্রোফাইল সংরক্ষণ করা যায়নি।' : 'Could not save your profile. Please try again.');
        return;
      }
      setSaved(true);
      setTimeout(() => {
        onClose();
        setSaved(false);
      }, 650);
    } finally {
      setSaving(false);
    }
  };

  const previewPhoto = avatarUrl || firebasePhotoUrl || '';
  const initial = (name || user?.name || 'M').trim().charAt(0).toUpperCase();

  const genderChoices: Array<{ id: 'Male' | 'Female' | 'Other' | 'Prefer not to say'; label: string }> = [
    { id: 'Male', label: isBengali ? 'পুরুষ' : 'Male' },
    { id: 'Female', label: isBengali ? 'মহিলা' : 'Female' },
    { id: 'Other', label: isBengali ? 'অন্যান্য' : 'Other' },
    { id: 'Prefer not to say', label: isBengali ? 'গোপনীয়' : 'Private' }
  ];

  return (
    <ProfileSheetShell
      isOpen={isOpen}
      title={isBengali ? 'ব্যক্তিগত তথ্য সম্পাদনা' : 'Personal Information'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Photo Upload */}
        <div className="flex items-center gap-4 pb-3 border-b border-sky-100/80 dark:border-white/10">
          <div className="relative w-16 h-16 shrink-0">
            {previewPhoto ? (
              <img
                src={previewPhoto}
                alt={name || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover ring-2 ring-[#38BDF8]/40"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#0284C7] to-[#06B6D4] text-white flex items-center justify-center text-xl font-bold">
                {initial}
              </div>
            )}
            {uploadingPhoto && (
              <div className="absolute inset-0 rounded-full bg-slate-950/60 flex items-center justify-center text-white">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {isBengali ? 'প্রোফাইল ছবি' : 'Profile Photo'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-[#0284C7] dark:text-[#38BDF8] text-xs font-semibold hover:bg-sky-100 dark:hover:bg-sky-500/25 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{previewPhoto ? (isBengali ? 'পরিবর্তন' : 'Replace') : (isBengali ? 'আপলোড' : 'Upload')}</span>
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={handleRemovePhoto}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isBengali ? 'মুছুন' : 'Remove'}</span>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoSelected}
                className="hidden"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isBengali ? 'JPEG, PNG বা WebP · সর্বোচ্চ ২ এমবি' : 'JPEG, PNG or WebP · Max 2 MB'}
            </p>
          </div>
        </div>

        {saved && (
          <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-[#0284C7] dark:text-[#38BDF8] text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{isBengali ? 'পরিবর্তন সংরক্ষিত হয়েছে!' : 'Profile updated successfully!'}</span>
          </div>
        )}
        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-medium">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {isBengali ? 'পুরো নাম' : 'Full Name'}
          </label>
          <input
            type="text"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-11 rounded-xl px-3.5 text-sm bg-[#F5F9FF] dark:bg-[#080E1E] border border-sky-100 dark:border-white/10 text-slate-900 dark:text-white focus:border-[#0284C7] focus:outline-none transition-colors"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {isBengali ? 'এলাকা / ওয়ার্ড' : 'Locality / Ward'}
          </label>
          <input
            type="text"
            maxLength={200}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={isBengali ? 'যেমন: কদমতলা, জলপাইগুড়ি' : 'e.g. Kadamtala, Jalpaiguri'}
            className="w-full h-11 rounded-xl px-3.5 text-sm bg-[#F5F9FF] dark:bg-[#080E1E] border border-sky-100 dark:border-white/10 text-slate-900 dark:text-white focus:border-[#0284C7] focus:outline-none transition-colors"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {isBengali ? 'যোগাযোগের নম্বর' : 'Contact Phone'}
          </label>
          <input
            type="tel"
            maxLength={20}
            readOnly={phoneLocked}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98320 XXXXX"
            className={`w-full h-11 rounded-xl px-3.5 text-sm bg-[#F5F9FF] dark:bg-[#080E1E] border border-sky-100 dark:border-white/10 text-slate-900 dark:text-white focus:border-[#0284C7] focus:outline-none transition-colors ${
              phoneLocked ? 'opacity-70 cursor-not-allowed' : ''
            }`}
          />
          {phoneLocked && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {isBengali ? 'যাচাইকৃত ফোন নম্বর পরিবর্তন করা যাবে না।' : 'Verified sign-in phone number is managed by authentication.'}
            </p>
          )}
        </div>

        <div className="pt-2 border-t border-sky-100/80 dark:border-white/10 space-y-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {isBengali
              ? 'নিচের তথ্যগুলি ব্যক্তিগত এবং কেবল আপনার প্রোফাইলে সংরক্ষিত থাকে।'
              : 'Private details below are kept off your main profile screen.'}
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isBengali ? 'বয়স (বছর)' : 'Age (years)'}
              </label>
              <input
                type="number"
                min={13}
                max={120}
                value={age}
                onChange={(e) => {
                  const val = e.target.value;
                  setAge(val);
                  if (!isEligibleBloodDonorAge(val ? Number(val) : NaN)) {
                    setIsDonor(false);
                  }
                }}
                placeholder={isBengali ? 'বয়স' : 'Age'}
                className="w-full h-11 rounded-xl px-3.5 text-sm tabular-nums bg-[#F5F9FF] dark:bg-[#080E1E] border border-sky-100 dark:border-white/10 text-slate-900 dark:text-white focus:border-[#0284C7] focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isBengali ? 'রক্তের গ্রুপ' : 'Blood Group'}
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                className="w-full h-11 rounded-xl px-3 text-sm bg-[#F5F9FF] dark:bg-[#080E1E] border border-sky-100 dark:border-white/10 text-slate-900 dark:text-white focus:border-[#0284C7] focus:outline-none transition-colors"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg === "I don't know" && isBengali ? 'জানা নেই' : bg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {isBengali ? 'লিঙ্গ' : 'Gender'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {genderChoices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => setGender(choice.id)}
                  className={`h-10 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    gender === choice.id
                      ? 'bg-[#0284C7] text-white border-[#0284C7]'
                      : 'bg-[#F5F9FF] dark:bg-[#080E1E] text-slate-700 dark:text-slate-300 border-sky-100 dark:border-white/10 hover:border-[#38BDF8]'
                  }`}
                >
                  {choice.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900/40">
            <div className="flex items-start gap-2.5 min-w-0">
              <Heart className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {isBengali ? 'রক্তদাতা হিসেবে নিবন্ধন' : 'Blood Donor Opt-In'}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {donorEligible
                    ? isBengali
                      ? `বয়স ${formatNumber(numericAge)} — নিবন্ধনের যোগ্য`
                      : `Eligible (age ${numericAge})`
                    : isBengali
                    ? '১৮–৬৫ বছর বয়সী নাগরিকদের জন্য প্রযোজ্য'
                    : 'Requires age 18–65 to register'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isDonor && donorEligible}
              disabled={!donorEligible}
              onClick={() => setIsDonor((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${
                !donorEligible
                  ? 'opacity-45 cursor-not-allowed bg-slate-300 dark:bg-slate-700'
                  : isDonor
                  ? 'bg-rose-600 cursor-pointer'
                  : 'bg-slate-300 dark:bg-slate-700 cursor-pointer'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform duration-200 ${
                  isDonor && donorEligible ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-white/15 transition-colors cursor-pointer"
          >
            {isBengali ? 'বাতিল' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving || uploadingPhoto}
            className="flex-1 h-11 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#06B6D4] text-white text-xs font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isBengali ? 'সংরক্ষণ করুন' : 'Save Changes'}</span>
          </button>
        </div>
      </form>
    </ProfileSheetShell>
  );
};

interface SavedItemsSheetProps {
  isOpen: boolean;
  isBengali: boolean;
  formatNumber: (v: number) => string;
  counts: {
    places: number;
    jobs: number;
    schemes: number;
    healthcare: number;
  };
  onClose: () => void;
  onNavigate: (view: any, params?: Record<string, any>) => void;
}

export const SavedItemsSheet: React.FC<SavedItemsSheetProps> = ({
  isOpen,
  isBengali,
  formatNumber,
  counts,
  onClose,
  onNavigate
}) => {
  const rows = [
    {
      label: isBengali ? 'সংরক্ষিত স্থান' : 'Saved Places',
      count: counts.places,
      icon: MapPin,
      action: () => onNavigate('discover')
    },
    {
      label: isBengali ? 'সংরক্ষিত চাকরি' : 'Saved Jobs',
      count: counts.jobs,
      icon: Briefcase,
      action: () => onNavigate('saved-jobs')
    },
    {
      label: isBengali ? 'সংরক্ষিত সরকারি প্রকল্প' : 'Saved Government Schemes',
      count: counts.schemes,
      icon: Landmark,
      action: () => onNavigate('government')
    },
    {
      label: isBengali ? 'সংরক্ষিত চিকিৎসক ও ফার্মেসি' : 'Saved Doctors & Pharmacies',
      count: counts.healthcare,
      icon: Stethoscope,
      action: () => onNavigate('medical')
    }
  ];

  return (
    <ProfileSheetShell
      isOpen={isOpen}
      title={isBengali ? 'সংরক্ষিত আইটেমসমূহ' : 'Saved Items'}
      onClose={onClose}
    >
      <div className="divide-y divide-sky-100/80 dark:divide-white/10">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.label}
              type="button"
              onClick={() => {
                onClose();
                row.action();
              }}
              className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sky-50/60 dark:hover:bg-white/5 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{row.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatNumber(row.count)} {isBengali ? 'টি সংরক্ষিত' : 'saved'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <Bookmark className="w-3.5 h-3.5 shrink-0" />
        <span>
          {isBengali
            ? 'আপনার অ্যাকাউন্টে সংরক্ষিত সকল প্রকৃত তালিকা এখানে দেখানো হয়েছে।'
            : 'Counts reflect items currently saved in your account.'}
        </span>
      </div>
    </ProfileSheetShell>
  );
};

interface HelpdeskSheetProps {
  isOpen: boolean;
  isBengali: boolean;
  onClose: () => void;
}

export const HelpdeskSheet: React.FC<HelpdeskSheetProps> = ({ isOpen, isBengali, onClose }) => (
  <ProfileSheetShell
    isOpen={isOpen}
    title={isBengali ? 'MYJPG হেল্পডেস্ক' : 'MYJPG Helpdesk'}
    onClose={onClose}
  >
    <div className="space-y-4">
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        {isBengali
          ? 'জলপাইগুড়ি নাগরিক সেবা, অ্যাকাউন্ট সহায়তা বা সমস্যার জন্য সরাসরি আমাদের হেল্পডেস্কে যোগাযোগ করুন।'
          : 'Reach the MYJPG support team directly for assistance with local listings, reports, or your account.'}
      </p>
      <div className="p-3.5 rounded-xl bg-[#F5F9FF] dark:bg-[#080E1E] border border-sky-100 dark:border-white/10">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isBengali ? 'সহায়তা নম্বর' : 'Support Number'}
        </p>
        <p className="text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">+91 90915 63912</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <a
          href="tel:+919091563912"
          className="h-11 rounded-xl bg-[#0284C7] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#0369A1] transition-colors"
        >
          <Phone className="w-4 h-4" />
          <span>{isBengali ? 'কল করুন' : 'Call Support'}</span>
        </a>
        <a
          href="https://wa.me/919091563912"
          target="_blank"
          rel="noopener noreferrer"
          className="h-11 rounded-xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 text-[#0284C7] dark:text-[#38BDF8] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-sky-100 dark:hover:bg-sky-500/25 transition-colors"
        >
          <MessageSquare className="w-4 h-4" />
          <span>WhatsApp</span>
        </a>
      </div>
    </div>
  </ProfileSheetShell>
);

export type InfoSheetKind = 'privacy' | 'terms' | 'about' | null;

export const InfoDocumentSheet: React.FC<{
  kind: InfoSheetKind;
  isBengali: boolean;
  onClose: () => void;
}> = ({ kind, isBengali, onClose }) => {
  if (!kind) return null;

  const content =
    kind === 'privacy'
      ? {
          title: isBengali ? 'গোপনীয়তা নীতি' : 'Privacy Policy',
          paragraphs: isBengali
            ? [
                'MYJPG আপনার ব্যক্তিগত তথ্য (যেমন বয়স, রক্তের গ্রুপ এবং যোগাযোগের নম্বর) আপনার অ্যাকাউন্টের অধীনে সুরক্ষিতভাবে সংরক্ষণ করে।',
                'আপনার অনুমতি ছাড়া কোনো ব্যক্তিগত তথ্য জনসমক্ষে প্রকাশ করা হয় না। জরুরি রক্তদাতা হিসেবে নিবন্ধন করলে কেবল আনুমানিক এলাকা ও প্রয়োজনীয় তথ্য দেখানো হয়।',
                'প্রোফাইল ছবি আপলোডের সময় অবস্থানগত মেটাডেটা সরিয়ে শুধুমাত্র যাচাইকৃত ইমেজ ফরম্যাট সংরক্ষণ করা হয়।'
              ]
            : [
                'MYJPG stores personal details such as your age, blood group, and contact phone strictly under your authenticated Firebase account.',
                'Your private profile information is never publicly listed. If you opt in as a blood donor, only your approximate locality and selected availability are shared for emergency requests.',
                'Uploaded profile photos are checked for valid image format, capped at 2 MB, and re-encoded to strip embedded metadata before storage.'
              ]
        }
      : kind === 'terms'
      ? {
          title: isBengali ? 'শর্তাবলী' : 'Terms & Conditions',
          paragraphs: isBengali
            ? [
                'MYJPG জলপাইগুড়ির বাসিন্দাদের জন্য স্থানীয় তথ্য, নাগরিক অভিযোগ এবং জরুরি সহায়তার একটি কমিউনিটি প্ল্যাটফর্ম।',
                'অনুগ্রহ করে কেবল সঠিক তথ্য, প্রকৃত ছবি এবং বৈধ নাগরিক অভিযোগ জমা দিন। প্রতারণামূলক বা ক্ষতিকর পোস্ট প্রশাসনের দ্বারা অপসারণ করা হতে পারে।',
                'রক্তদান নিবন্ধনের জন্য আপনার বয়স ১৮ থেকে ৬৫ বছরের মধ্যে হতে হবে এবং প্রকৃত জরুরি পরিস্থিতিতে ১০৮/১১২ নম্বরে যোগাযোগ করুন।'
              ]
            : [
                'MYJPG is a community platform connecting Jalpaiguri residents with local services, civic issue tracking, and emergency directories.',
                'Please submit accurate details, genuine photos, and lawful listings. Abusive, misleading, or fraudulent submissions may be removed.',
                'Emergency blood donor opt-in requires eligible age (18–65). In life-threatening emergencies, always contact official services (112 / 108) directly.'
              ]
        }
      : {
          title: isBengali ? 'MYJPG সম্পর্কে' : 'About MYJPG',
          paragraphs: isBengali
            ? [
                'MYJPG — Your Jalpaiguri, Connected। জলপাইগুড়ির স্থানীয় দোকান, কর্মী, চিকিৎসা সেবা, সরকারি প্রকল্প, সিটি পালস খবর এবং জরুরি সহায়তা এক জায়গায়।',
                'সাহায্য বা পরামর্শের জন্য হেল্পডেস্ক নম্বরে (+91 90915 63912) যোগাযোগ করুন।'
              ]
            : [
                'MYJPG — Your Jalpaiguri, Connected. Bringing local shops, workers, healthcare, government schemes, City Pulse news, Lost & Found, and emergency resources together.',
                'For support or feedback, contact the MYJPG helpdesk at +91 90915 63912.'
              ]
        };

  return (
    <ProfileSheetShell isOpen={Boolean(kind)} title={content.title} onClose={onClose}>
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        {content.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <div className="pt-2 flex items-center gap-2 text-xs text-slate-400">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>MYJPG · Jalpaiguri, West Bengal</span>
        </div>
      </div>
    </ProfileSheetShell>
  );
};

export const SignOutConfirmSheet: React.FC<{
  isOpen: boolean;
  isBengali: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}> = ({ isOpen, isBengali, busy, onClose, onConfirm }) => (
  <ProfileSheetShell
    isOpen={isOpen}
    title={isBengali ? 'সাইন আউট' : 'Sign Out'}
    onClose={onClose}
  >
    <div className="space-y-4">
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        {isBengali
          ? 'আপনি কি নিশ্চিত যে আপনি এই ডিভাইস থেকে MYJPG অ্যাকাউন্ট থেকে সাইন আউট করতে চান?'
          : 'Are you sure you want to sign out of MYJPG on this device?'}
      </p>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="flex-1 h-11 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-white/15 transition-colors cursor-pointer"
        >
          {isBengali ? 'বাতিল' : 'Cancel'}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="flex-1 h-11 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
          <span>{isBengali ? 'সাইন আউট' : 'Sign Out'}</span>
        </button>
      </div>
    </div>
  </ProfileSheetShell>
);
