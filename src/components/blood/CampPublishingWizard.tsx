import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Droplet,
  ImagePlus,
  MapPin,
  Navigation,
  Phone,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { JALPAIGURI_LOCALITIES } from '../../data/jalpaiguriLocalities';
import { VERIFIED_BLOOD_BANKS } from '../../data/cityUpgradeData';
import type { BloodBankRecord } from '../../types/cityUpgrade';
import type { BloodCamp, CampFacilityOption, CampRefreshmentItem } from '../../types/bloodConnect';
import {
  DEFAULT_CAMP_POSTER,
  compressCampImageFile,
  detectCriticalCampChanges,
  saveCommunityBloodCamp
} from '../../services/bloodConnectService';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';

const FACILITY_OPTIONS: CampFacilityOption[] = [
  'Drinking water',
  'Refreshments',
  'Food arrangements',
  'Rest / recovery area',
  'Donation certificates',
  'Wheelchair / senior accessibility',
  'Shade & seating tent',
  'First aid support'
];

const REFRESHMENT_OPTIONS: CampRefreshmentItem[] = [
  'Fruit / juice',
  'Biscuits & ORS',
  'Tea / light snacks',
  'Lunch / full meal arrangement'
];

interface CampPublishingWizardProps {
  existingCamp?: BloodCamp | null;
  verifiedBloodBanks?: BloodBankRecord[];
  onClose: () => void;
  onSuccess: (campId: string, submitForReview: boolean, resetForReview: boolean) => void;
}

export const CampPublishingWizard: React.FC<CampPublishingWizardProps> = ({
  existingCamp,
  verifiedBloodBanks = VERIFIED_BLOOD_BANKS,
  onClose,
  onSuccess
}) => {
  const { user, firebaseUser } = useAuth();
  const { location } = useLocation();
  const { navigate } = useNav();
  const { showToast } = useApp();

  const todayStr = new Date().toISOString().slice(0, 10);
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publishedSuccess, setPublishedSuccess] = useState<{ id: string; review: boolean; reset: boolean } | null>(null);

  // Stage 1
  const [title, setTitle] = useState(existingCamp?.title || '');
  const [organizerOrg, setOrganizerOrg] = useState(existingCamp?.organizerOrg || '');
  const [organizerName, setOrganizerName] = useState(existingCamp?.organizerName || user?.name || '');
  const [description, setDescription] = useState(existingCamp?.description || '');
  const [purpose, setPurpose] = useState(existingCamp?.purpose || 'Voluntary community blood donation camp');
  const [partnerOrgInput, setPartnerOrgInput] = useState('');
  const [partnerOrganizations, setPartnerOrganizations] = useState<string[]>(existingCamp?.partnerOrganizations || []);
  const [bannerUrl, setBannerUrl] = useState(existingCamp?.bannerUrl || '');

  // Stage 2
  const [eventDate, setEventDate] = useState(existingCamp?.eventDate || todayStr);
  const [startTime, setStartTime] = useState(existingCamp?.startTime || '09:00');
  const [endTime, setEndTime] = useState(existingCamp?.endTime || '15:00');
  const [venueName, setVenueName] = useState(existingCamp?.venueName || '');
  const [address, setAddress] = useState(existingCamp?.address || '');
  const [locality, setLocality] = useState(existingCamp?.locality || location?.locality || 'Hakim Para');
  const selectedLocObj = useMemo(
    () => JALPAIGURI_LOCALITIES.find((l) => l.name.toLowerCase() === locality.toLowerCase()),
    [locality]
  );
  const [lat, setLat] = useState<number>(existingCamp?.lat ?? selectedLocObj?.lat ?? location?.lat ?? 26.5215);
  const [lng, setLng] = useState<number>(existingCamp?.lng ?? selectedLocObj?.lng ?? location?.lng ?? 88.7196);
  const [pinVerified, setPinVerified] = useState<boolean>(Boolean(existingCamp?.lat));

  // Stage 3
  const defaultBank = verifiedBloodBanks[0] || VERIFIED_BLOOD_BANKS[0];
  const [partnerBloodBankId, setPartnerBloodBankId] = useState(existingCamp?.partnerBloodBankId || defaultBank?.id || 'custom');
  const [partnerBloodBankName, setPartnerBloodBankName] = useState(existingCamp?.partnerBloodBankName || defaultBank?.name || '');
  const [partnerConfirmationNote, setPartnerConfirmationNote] = useState(existingCamp?.partnerConfirmationNote || '');
  const [medicalTeamInfo, setMedicalTeamInfo] = useState(existingCamp?.medicalTeamInfo || 'Licensed medical officer & phlebotomy team from partner blood centre');
  const [organizerPhone, setOrganizerPhone] = useState(existingCamp?.organizerPhone || user?.phone || '');
  const [expectedDonors, setExpectedDonors] = useState<number>(existingCamp?.expectedDonors || 50);
  const [facilities, setFacilities] = useState<string[]>(existingCamp?.facilities || ['Drinking water', 'Rest / recovery area', 'Donation certificates']);
  const [refreshments, setRefreshments] = useState<string[]>(existingCamp?.refreshments || []);
  const [safetyInstructions, setSafetyInstructions] = useState(
    existingCamp?.safetyInstructions ||
      'Eat a light meal, stay hydrated, carry a valid ID card, and complete onsite medical screening before donating.'
  );

  const criticalChangedFields = useMemo(() => {
    if (!existingCamp) return [];
    return detectCriticalCampChanges(existingCamp, {
      venueName,
      address,
      locality,
      lat,
      lng,
      eventDate,
      startTime,
      endTime,
      partnerBloodBankName,
      partnerBloodBankId
    });
  }, [existingCamp, venueName, address, locality, lat, lng, eventDate, startTime, endTime, partnerBloodBankName, partnerBloodBankId]);

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingImage(true);
    try {
      const url = await compressCampImageFile(file);
      setBannerUrl(url);
      showToast('Camp banner ready.', 'success');
    } catch (err: any) {
      setError(err?.message || 'Unable to process image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const toggleFacility = (opt: CampFacilityOption) => {
    setFacilities((prev) => {
      const next = prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt];
      if (!next.includes('Refreshments')) {
        setRefreshments([]);
      }
      return next;
    });
  };

  const toggleRefreshment = (item: CampRefreshmentItem) => {
    setRefreshments((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  const handleLocalitySelect = (locName: string) => {
    setLocality(locName);
    const match = JALPAIGURI_LOCALITIES.find((l) => l.name === locName);
    if (match) {
      setLat(match.lat);
      setLng(match.lng);
      setPinVerified(true);
    }
  };

  const validateStage = (targetStage: number): boolean => {
    setError(null);
    if (targetStage === 1) {
      if (!title.trim() || title.trim().length < 4) {
        setError('Please enter a clear camp name (at least 4 characters).');
        return false;
      }
      if (!organizerOrg.trim()) {
        setError('Please specify the organizing club, institution, or community group.');
        return false;
      }
      if (!organizerName.trim()) {
        setError('Please provide the primary organizer contact name.');
        return false;
      }
      if (!description.trim() || description.trim().length < 15) {
        setError('Please write a brief description of the camp purpose and arrangements.');
        return false;
      }
      return true;
    }
    if (targetStage === 2) {
      if (!eventDate || (!existingCamp && eventDate < todayStr)) {
        setError('Please choose a valid upcoming date for the camp.');
        return false;
      }
      if (!startTime || !endTime || endTime <= startTime) {
        setError('End time must be later than start time.');
        return false;
      }
      if (!venueName.trim() || !address.trim()) {
        setError('Please enter the complete venue name and address.');
        return false;
      }
      return true;
    }
    if (targetStage === 3) {
      if (!partnerBloodBankName.trim()) {
        setError('An authorized partner hospital or licensed blood centre is required.');
        return false;
      }
      if (!partnerConfirmationNote.trim()) {
        setError('Please include a partner confirmation note or medical coordination reference.');
        return false;
      }
      if (!organizerPhone.trim() || organizerPhone.replace(/\D/g, '').length < 10) {
        setError('Please provide a valid 10-digit organizer phone number.');
        return false;
      }
      return true;
    }
    return true;
  };

  const handleSubmit = async (submitForReview: boolean) => {
    if (!firebaseUser) {
      showToast('Please sign in first to publish a camp.', 'error');
      navigate('auth');
      return;
    }
    if (!validateStage(1) || !validateStage(2) || !validateStage(3)) return;

    setSubmitting(true);
    setError(null);
    try {
      const effectiveBanner = bannerUrl.trim() || DEFAULT_CAMP_POSTER;
      const res = await saveCommunityBloodCamp({
        existingCamp,
        submitForReview,
        draft: {
          organizerUid: firebaseUser.uid,
          organizerName: organizerName.trim(),
          organizerPhone: organizerPhone.trim(),
          organizerOrg: organizerOrg.trim(),
          title: title.trim(),
          description: description.trim(),
          purpose: purpose.trim() || 'Voluntary Blood Donation Drive',
          partnerOrganizations,
          bannerUrl: effectiveBanner,
          bannerIsDefault: !bannerUrl.trim(),
          eventDate,
          startTime,
          endTime,
          expiryDate: eventDate,
          venueName: venueName.trim(),
          address: address.trim(),
          locality: locality.trim(),
          district: 'Jalpaiguri',
          lat,
          lng,
          partnerBloodBankId,
          partnerBloodBankName: partnerBloodBankName.trim(),
          partnerConfirmationNote: partnerConfirmationNote.trim(),
          medicalTeamInfo: medicalTeamInfo.trim(),
          expectedDonors: Math.max(5, Math.min(2000, Number(expectedDonors) || 40)),
          facilities,
          refreshments: facilities.includes('Refreshments') ? refreshments : [],
          safetyInstructions: safetyInstructions.trim()
        }
      });
      setPublishedSuccess({ id: res.id, review: submitForReview, reset: res.resetForReview });
      onSuccess(res.id, submitForReview, res.resetForReview);
    } catch (err: any) {
      setError(err?.message || 'Unable to save blood donation camp.');
    } finally {
      setSubmitting(false);
    }
  };

  if (publishedSuccess) {
    return (
      <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-[28px] bg-white dark:bg-[#0F1E3A] border border-rose-200 dark:border-white/10 p-6 text-center space-y-4 shadow-2xl animate-sheet-up">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-8 h-8 animate-bounce" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {publishedSuccess.review ? 'Submitted for Verification' : 'Saved as Draft'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {publishedSuccess.review
                ? publishedSuccess.reset
                  ? 'Because key venue, schedule, or partner details changed, your camp has been queued for administrator re-verification before going public again.'
                  : 'Your camp details and partner blood centre confirmation are queued for administrator verification. Once approved, nearby citizens will be notified.'
                : 'Your camp draft is saved privately under My Blood Activity and is not publicly visible until verified.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-[#E11D48] text-white text-xs font-bold py-3 hover:bg-[#BE123C] cursor-pointer"
          >
            Return to Blood Connect
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[94dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#FAF8F5] dark:bg-[#0B132B] border border-rose-200/70 dark:border-white/10 shadow-2xl overflow-hidden animate-sheet-up">
        {/* Header */}
        <header className="px-5 py-4 bg-white dark:bg-[#0F1E3A] border-b border-rose-100 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Droplet className="w-4 h-4 text-[#E11D48] fill-current" />
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {existingCamp ? 'Edit Blood Donation Camp' : 'Organize a Blood Donation Camp'}
              </h2>
            </div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 mt-0.5">
              Stage {stage} of 4 ·{' '}
              {stage === 1
                ? 'Camp Identity & Poster'
                : stage === 2
                  ? 'Schedule & Jalpaiguri Venue'
                  : stage === 3
                    ? 'Partner Blood Centre & Facilities'
                    : 'Review & Submit'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camp wizard"
            className="w-10 h-10 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Stepper Bar */}
        <div className="px-5 pt-3 pb-2 bg-white dark:bg-[#0F1E3A] border-b border-slate-100 dark:border-white/5 grid grid-cols-4 gap-2 shrink-0">
          {[1, 2, 3, 4].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => {
                if (num < stage) setStage(num as 1 | 2 | 3 | 4);
              }}
              className={`h-2 rounded-full transition-colors ${
                num <= stage ? 'bg-[#E11D48]' : 'bg-rose-100 dark:bg-white/10'
              }`}
              aria-label={`Stage ${num}`}
            />
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Mandatory Healthcare Verification Notice */}
          <div className="rounded-2xl bg-rose-50/90 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-800/40 p-3.5 flex gap-3">
            <ShieldAlert className="w-5 h-5 text-[#E11D48] dark:text-rose-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-950 dark:text-rose-200 leading-relaxed font-medium">
              MYJPG does not collect blood or perform medical donor screening. Camps require an authorized hospital or licensed blood centre partner and administrator review before publication.
            </p>
          </div>

          {existingCamp && ['published', 'ongoing'].includes(existingCamp.status) && criticalChangedFields.length > 0 && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 p-3 flex gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                You modified critical verified details ({criticalChangedFields.join(', ')}). Saving will move this camp back to pending review until re-verified by an administrator.
              </span>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/50 p-3 text-xs font-semibold text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {stage === 1 && (
            <div className="space-y-4 animate-fade-in">
              <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Camp Poster / Banner (optional, max 5 MB)
                </label>
                <div className="relative rounded-2xl overflow-hidden border border-dashed border-rose-200 dark:border-rose-800/50 aspect-[16/9] bg-rose-50/40 dark:bg-white/5">
                  <img
                    src={bannerUrl || DEFAULT_CAMP_POSTER}
                    alt="Camp banner preview"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-2.5 right-2.5 flex gap-2">
                    {bannerUrl && (
                      <button
                        type="button"
                        onClick={() => setBannerUrl('')}
                        className="rounded-xl bg-black/70 text-white px-3 py-1.5 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Reset
                      </button>
                    )}
                    <label className="rounded-xl bg-white/95 dark:bg-[#0F1E3A]/95 text-slate-900 dark:text-white px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5 shadow-sm cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5 text-[#E11D48]" />
                      <span>{uploadingImage ? 'Compressing...' : bannerUrl ? 'Change Banner' : 'Upload Poster'}</span>
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleBannerUpload} />
                    </label>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Camp Name *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Deshbandhu Para Annual Voluntary Blood Donation Camp"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#E11D48]"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Organizing Club / Institution *
                    </label>
                    <input
                      type="text"
                      value={organizerOrg}
                      onChange={(e) => setOrganizerOrg(e.target.value)}
                      placeholder="e.g. Silpasamiti Para Youth Club"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Lead Coordinator Name *
                    </label>
                    <input
                      type="text"
                      value={organizerName}
                      onChange={(e) => setOrganizerName(e.target.value)}
                      placeholder="Coordinator full name"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Camp Description *
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Share who is organizing, registration flow, and how donors can participate safely..."
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#E11D48] resize-none"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Purpose / Cause</label>
                    <input
                      type="text"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      placeholder="e.g. Thalassemia & District Hospital Blood Bank Reserve"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Supporting Organizations
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={partnerOrgInput}
                        onChange={(e) => setPartnerOrgInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && partnerOrgInput.trim()) {
                            e.preventDefault();
                            setPartnerOrganizations((p) => Array.from(new Set([...p, partnerOrgInput.trim()])));
                            setPartnerOrgInput('');
                          }
                        }}
                        placeholder="Add supporting club/NGO"
                        className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!partnerOrgInput.trim()) return;
                          setPartnerOrganizations((p) => Array.from(new Set([...p, partnerOrgInput.trim()])));
                          setPartnerOrgInput('');
                        }}
                        className="rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-2 text-xs font-bold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {partnerOrganizations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {partnerOrganizations.map((org) => (
                      <span
                        key={org}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {org}
                        <button
                          type="button"
                          onClick={() => setPartnerOrganizations((p) => p.filter((x) => x !== org))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {stage === 2 && (
            <div className="space-y-4 animate-fade-in">
              <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Camp Date *</label>
                    <input
                      type="date"
                      min={existingCamp ? undefined : todayStr}
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Start Time *</label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">End Time *</label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Venue Name *</label>
                  <input
                    type="text"
                    value={venueName}
                    onChange={(e) => setVenueName(e.target.value)}
                    placeholder="e.g. Arya Natya Samaj Hall / Club Premises"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Complete Street Address *</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Landmark, road name, ward / area, Jalpaiguri 735101"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Locality *</label>
                  <select
                    value={locality}
                    onChange={(e) => handleLocalitySelect(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    {JALPAIGURI_LOCALITIES.map((loc) => (
                      <option key={loc.name} value={loc.name}>
                        {loc.name} ({loc.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/40 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-sky-100">
                    <MapPin className="w-4 h-4 text-[#007AFF] shrink-0" />
                    <span>
                      {pinVerified
                        ? `Map pin synced to ${locality}, Jalpaiguri`
                        : `Approximate map pin set for ${locality}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (location?.lat && location?.lng) {
                          setLat(location.lat);
                          setLng(location.lng);
                          setPinVerified(true);
                          showToast('Venue pinned to your current location.', 'success');
                        } else {
                          handleLocalitySelect(locality);
                        }
                      }}
                      className="rounded-lg bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-700/60 px-2.5 py-1.5 text-[11px] font-bold text-[#007AFF] dark:text-sky-300 cursor-pointer"
                    >
                      Use Current GPS
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate('maps-explorer', {
                          focusLat: lat,
                          focusLng: lng,
                          query: venueName || locality
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#007AFF] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <Navigation className="w-3 h-3" /> Preview Map
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {stage === 3 && (
            <div className="space-y-4 animate-fade-in">
              <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Authorized Partner Hospital / Blood Centre *
                  </label>
                  <select
                    value={partnerBloodBankId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPartnerBloodBankId(val);
                      const found = verifiedBloodBanks.find((b) => b.id === val);
                      if (found) setPartnerBloodBankName(found.name);
                      else if (val === 'custom') setPartnerBloodBankName('');
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    {verifiedBloodBanks.map((bank) => (
                      <option key={bank.id} value={bank.id}>
                        {bank.name}
                      </option>
                    ))}
                    <option value="custom">Other Licensed Blood Centre (Enter Name)</option>
                  </select>
                </div>

                {partnerBloodBankId === 'custom' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Licensed Blood Centre Name *
                    </label>
                    <input
                      type="text"
                      value={partnerBloodBankName}
                      onChange={(e) => setPartnerBloodBankName(e.target.value)}
                      placeholder="Full official name of licensed blood bank / hospital team"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Partner Involvement Confirmation Note *
                  </label>
                  <input
                    type="text"
                    value={partnerConfirmationNote}
                    onChange={(e) => setPartnerConfirmationNote(e.target.value)}
                    placeholder="e.g. Confirmed collection slot with Blood Bank Desk / Dr. reference"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Organizer Contact Phone *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="tel"
                        value={organizerPhone}
                        onChange={(e) => setOrganizerPhone(e.target.value)}
                        placeholder="+91 98320 00000"
                        className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 pl-9 pr-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Expected Donors
                    </label>
                    <div className="relative">
                      <Users className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="number"
                        min={5}
                        max={2000}
                        value={expectedDonors}
                        onChange={(e) => setExpectedDonors(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 pl-9 pr-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Medical Team Information
                  </label>
                  <input
                    type="text"
                    value={medicalTeamInfo}
                    onChange={(e) => setMedicalTeamInfo(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Facilities Available at Venue
                </label>
                <div className="grid sm:grid-cols-2 gap-2">
                  {FACILITY_OPTIONS.map((fac) => {
                    const checked = facilities.includes(fac);
                    return (
                      <label
                        key={fac}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer transition-colors ${
                          checked
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700/60 text-rose-900 dark:text-rose-200'
                            : 'bg-[#FAF8F5] dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFacility(fac)}
                          className="accent-[#E11D48] w-4 h-4"
                        />
                        <span>{fac}</span>
                      </label>
                    );
                  })}
                </div>

                {facilities.includes('Refreshments') && (
                  <div className="pt-2 border-t border-slate-100 dark:border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Actual Refreshments Provided
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Optional care only</span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {REFRESHMENT_OPTIONS.map((item) => {
                        const checked = refreshments.includes(item);
                        return (
                          <label
                            key={item}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                              checked
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60 text-emerald-900 dark:text-emerald-200'
                                : 'bg-[#FAF8F5] dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleRefreshment(item)}
                              className="accent-emerald-600 w-4 h-4"
                            />
                            <span>{item}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Safety Instructions for Donors
                  </label>
                  <textarea
                    rows={2}
                    value={safetyInstructions}
                    onChange={(e) => setSafetyInstructions(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-white resize-none"
                  />
                </div>
              </div>
            </div>
          )}

          {stage === 4 && (
            <div className="space-y-4 animate-fade-in">
              <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#0F1E3A] border border-rose-200/80 dark:border-white/10 shadow-xs">
                <div className="aspect-[16/9] bg-rose-50 dark:bg-white/5 relative">
                  <img
                    src={bannerUrl || DEFAULT_CAMP_POSTER}
                    alt={title || 'Camp preview'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/50 px-2.5 py-1 rounded-lg">
                      Will Submit as Pending Verification
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <Calendar className="w-3.5 h-3.5 inline mr-1 text-[#E11D48]" />
                      {eventDate} · <Clock className="w-3.5 h-3.5 inline mx-1 text-[#007AFF]" />
                      {startTime}–{endTime}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{description}</p>
                  <div className="grid sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-white/10 text-xs">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-[#007AFF] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{venueName}</p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {address}, {locality}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Building2 className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{partnerBloodBankName}</p>
                        <p className="text-slate-500 dark:text-slate-400">Organized by {organizerOrg}</p>
                      </div>
                    </div>
                  </div>
                  {facilities.length > 0 && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      <b>Facilities:</b> {facilities.join(' · ')}
                      {refreshments.length > 0 ? ` (${refreshments.join(', ')})` : ''}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <footer className="px-5 py-3.5 bg-white dark:bg-[#0F1E3A] border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {stage > 1 ? (
            <button
              type="button"
              onClick={() => setStage((s) => (s - 1) as 1 | 2 | 3 | 4)}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSubmit(false)}
              disabled={submitting}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
            >
              Save Draft
            </button>
          )}

          {stage < 4 ? (
            <button
              type="button"
              onClick={() => {
                if (validateStage(stage)) setStage((s) => (s + 1) as 1 | 2 | 3 | 4);
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white px-5 py-2 text-xs font-bold shadow-xs cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white px-5 py-2 text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : 'Submit for Review'}</span>
              </button>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
};
