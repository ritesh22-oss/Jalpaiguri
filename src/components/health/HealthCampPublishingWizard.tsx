import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Building2,
  Calendar,
  Clock,
  MapPin,
  Hospital,
  Syringe,
  Upload,
  ShieldCheck,
  Loader2
} from 'lucide-react';
import type { HealthCamp, HealthCampCategory } from '../../types/healthConnect';
import {
  saveCommunityHealthCamp,
  compressHealthCampImageFile,
  DEFAULT_HEALTH_POSTER
} from '../../services/healthConnectService';

interface HealthCampPublishingWizardProps {
  isBengali: boolean;
  existingCamp?: HealthCamp | null;
  onClose: () => void;
  onSaved: () => void;
}

const CATEGORIES: HealthCampCategory[] = [
  'Vaccination',
  'General Health Check-up',
  'Eye Check-up',
  'Dental Health',
  'Diabetes Screening',
  'Cardiac Health',
  'Child Health',
  'Government Outreach',
  'Other Medical Awareness'
];

export const HealthCampPublishingWizard: React.FC<HealthCampPublishingWizardProps> = ({
  isBengali,
  existingCamp,
  onClose,
  onSaved
}) => {
  const [step, setStep] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [organizerName, setOrganizerName] = useState(existingCamp?.organizerName || '');
  const [organizerPhone, setOrganizerPhone] = useState(existingCamp?.organizerPhone || '');
  const [organizerOrg, setOrganizerOrg] = useState(existingCamp?.organizerOrg || '');
  const [organizerRoleNote, setOrganizerRoleNote] = useState(existingCamp?.organizerRoleNote || '');

  const [title, setTitle] = useState(existingCamp?.title || '');
  const [category, setCategory] = useState<HealthCampCategory>(existingCamp?.category || 'Vaccination');
  const [description, setDescription] = useState(existingCamp?.description || '');
  const [purpose, setPurpose] = useState(existingCamp?.purpose || '');
  const [bannerUrl, setBannerUrl] = useState(existingCamp?.bannerUrl || DEFAULT_HEALTH_POSTER);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [eventDate, setEventDate] = useState(existingCamp?.eventDate || new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState(existingCamp?.startTime || '09:00');
  const [endTime, setEndTime] = useState(existingCamp?.endTime || '15:00');

  const [venueName, setVenueName] = useState(existingCamp?.venueName || '');
  const [address, setAddress] = useState(existingCamp?.address || '');
  const [locality, setLocality] = useState(existingCamp?.locality || 'Jalpaiguri Sadar');
  const [lat, setLat] = useState(existingCamp?.lat || 26.5167);
  const [lng, setLng] = useState(existingCamp?.lng || 88.7167);

  const [partnerHospitalName, setPartnerHospitalName] = useState(existingCamp?.partnerHospitalName || 'Jalpaiguri District Hospital');
  const [partnerConfirmationNote, setPartnerConfirmationNote] = useState(existingCamp?.partnerConfirmationNote || 'Verified partner medical facility');
  const [medicalTeamInfo, setMedicalTeamInfo] = useState(existingCamp?.medicalTeamInfo || 'Qualified Doctors and Nurses');
  const [expectedAttendees, setExpectedAttendees] = useState(existingCamp?.expectedAttendees || 150);

  const [isVaccinationCamp, setIsVaccinationCamp] = useState(existingCamp?.isVaccinationCamp ?? true);
  const [vaccineName, setVaccineName] = useState(existingCamp?.vaccineName || 'COVID-19 Booster / General Immunization');
  const [targetAgeGroup, setTargetAgeGroup] = useState(existingCamp?.targetAgeGroup || 'All eligible citizens above 18 years');
  const [requiredDocuments, setRequiredDocuments] = useState(existingCamp?.requiredDocuments || 'Aadhaar Card or Government Photo ID');

  const [isFreeOrSubsidized, setIsFreeOrSubsidized] = useState(existingCamp?.isFreeOrSubsidized ?? true);
  const [feeDetails, setFeeDetails] = useState(existingCamp?.feeDetails || 'Free of cost for all citizens');
  const [consentAccepted, setConsentAccepted] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setError(null);
    try {
      const url = await compressHealthCampImageFile(file);
      setBannerUrl(url);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSave = async (submitForReview: boolean) => {
    if (!title.trim() || !venueName.trim() || !organizerPhone.trim()) {
      setError(isBengali ? 'দয়া করে শিরোনাম, ভেন্যু এবং যোগাযোগ নম্বর পূরণ করুন।' : 'Please fill in title, venue, and contact phone.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await saveCommunityHealthCamp({
        existingCamp,
        draft: {
          organizerUid: '',
          organizerName,
          organizerPhone,
          organizerOrg,
          organizerRoleNote,
          title,
          category,
          description,
          purpose,
          partnerOrganizations: [organizerOrg],
          bannerUrl,
          partnerHospitalId: 'jalpaiguri_district_hospital',
          partnerHospitalName,
          partnerConfirmationNote,
          medicalTeamInfo,
          expectedAttendees: Number(expectedAttendees) || 100,
          servicesOffered: [category, vaccineName],
          facilities: ['Free Screening', 'Drinking Water', 'Seating'],
          refreshments: ['ORS / Drinking Water'],
          isFreeOrSubsidized,
          feeDetails,
          isVaccinationCamp,
          vaccineName,
          targetAgeGroup,
          requiredDocuments,
          district: 'Jalpaiguri',
          address,
          locality,
          venueName,
          lat,
          lng,
          eventDate,
          startTime,
          endTime,
          expiryDate: eventDate
        },
        submitForReview
      });
      onSaved();
    } catch (err: any) {
      setError(err?.message || 'Failed to save health camp.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800 rounded-[28px] shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-sky-100 dark:border-white/10 bg-sky-50/50 dark:bg-[#0B132B]">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              {isBengali ? 'স্বাস্থ্য ও টিকাদান শিবির আয়োজন' : 'Organize Health & Vaccination Camp'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBengali ? `ধাপ ${step} / ৬` : `Step ${step} of 6`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center text-xs font-bold hover:bg-slate-300"
          >
            ✕
          </button>
        </div>

        {/* Wizard Steps Content */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#007AFF]" />
                <span>1. {isBengali ? 'আয়োজক তথ্য' : 'Organizer Information'}</span>
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {isBengali ? 'সংস্থা বা ক্লাবের নাম' : 'Organization / Club Name'}
                  </label>
                  <input
                    type="text"
                    value={organizerOrg}
                    onChange={(e) => setOrganizerOrg(e.target.value)}
                    placeholder="e.g. Jalpaiguri Youth Welfare Club"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#007AFF]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {isBengali ? 'যোগাযোগকারী ব্যক্তির নাম' : 'Coordinator Name'}
                    </label>
                    <input
                      type="text"
                      value={organizerName}
                      onChange={(e) => setOrganizerName(e.target.value)}
                      placeholder="e.g. Soumen Roy"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#007AFF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {isBengali ? 'মোবাইল নম্বর' : 'Mobile Phone Number'}
                    </label>
                    <input
                      type="tel"
                      value={organizerPhone}
                      onChange={(e) => setOrganizerPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#007AFF]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Syringe className="w-4 h-4 text-[#007AFF]" />
                <span>2. {isBengali ? 'শিবিরের বিবরণ ও বিভাগ' : 'Camp Category & Details'}</span>
              </h3>
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {isBengali ? 'শিবিরের ধরণ' : 'Category'}
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as HealthCampCategory)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {isBengali ? 'শিবিরের শিরোনাম' : 'Camp Title'}
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Free Mega Vaccination & Health Check-up Camp"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {isBengali ? 'বিস্তারিত বিবরণ' : 'Description'}
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe what services, doctors, and medicines will be provided..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {isBengali ? 'শিবিরের ব্যানার বা পোস্টার' : 'Camp Banner / Poster'}
                  </label>
                  <div className="flex items-center gap-3">
                    <img src={bannerUrl} alt="Preview" className="w-20 h-14 object-cover rounded-xl border border-sky-200" />
                    <label className="min-h-[38px] px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-sky-100">
                      {uploadingImage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      <span>{isBengali ? 'ছবি আপলোড করুন' : 'Upload Poster'}</span>
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#007AFF]" />
                <span>3. {isBengali ? 'তারিখ ও সময়' : 'Date & Schedule'}</span>
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {isBengali ? 'শিবিরের তারিখ' : 'Camp Date'}
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {isBengali ? 'শুরুর সময়' : 'Start Time'}
                    </label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {isBengali ? 'শেষের সময়' : 'End Time'}
                    </label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#007AFF]" />
                <span>4. {isBengali ? 'স্থান ও ঠিকানা' : 'Venue & Location'}</span>
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {isBengali ? 'ভেন্যুর নাম (যেমন: ক্লাব ঘর, স্কুল হল)' : 'Venue Name'}
                  </label>
                  <input
                    type="text"
                    value={venueName}
                    onChange={(e) => setVenueName(e.target.value)}
                    placeholder="e.g. Town Club Community Hall"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {isBengali ? 'সম্পূর্ণ ঠিকানা' : 'Full Address'}
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. Subhash Pally, Jalpaiguri"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {isBengali ? 'এলাকা / লোকালিটি' : 'Locality / Area'}
                  </label>
                  <input
                    type="text"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    placeholder="e.g. Jalpaiguri Sadar"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Hospital className="w-4 h-4 text-[#007AFF]" />
                <span>5. {isBengali ? 'অংশীদার হাসপাতাল ও চিকিৎসা দল' : 'Partner Hospital & Medical Team'}</span>
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {isBengali ? 'অংশীদার হাসপাতাল বা নার্সিং হোম' : 'Partner Hospital / Medical Center'}
                  </label>
                  <input
                    type="text"
                    value={partnerHospitalName}
                    onChange={(e) => setPartnerHospitalName(e.target.value)}
                    placeholder="e.g. Jalpaiguri District Hospital"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {isBengali ? 'চিকিৎসা দল সম্পর্কিত তথ্য' : 'Medical Team Information'}
                  </label>
                  <input
                    type="text"
                    value={medicalTeamInfo}
                    onChange={(e) => setMedicalTeamInfo(e.target.value)}
                    placeholder="e.g. 3 Specialist Doctors and 5 Nurses"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                {isVaccinationCamp && (
                  <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 space-y-2">
                    <h4 className="text-xs font-extrabold text-sky-800 dark:text-sky-300">
                      {isBengali ? 'টিকাদান সংক্রান্ত বিবরণ' : 'Vaccination Details'}
                    </h4>
                    <input
                      type="text"
                      value={vaccineName}
                      onChange={(e) => setVaccineName(e.target.value)}
                      placeholder="Vaccine Name / Type"
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white dark:bg-[#0B132B] text-xs"
                    />
                    <input
                      type="text"
                      value={targetAgeGroup}
                      onChange={(e) => setTargetAgeGroup(e.target.value)}
                      placeholder="Target Age Group"
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white dark:bg-[#0B132B] text-xs"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#007AFF]" />
                <span>6. {isBengali ? 'পর্যালোচনা ও জমা দিন' : 'Review & Submit'}</span>
              </h3>
              <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-900 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <p><strong>{isBengali ? 'শিরোনাম:' : 'Title:'}</strong> {title}</p>
                <p><strong>{isBengali ? 'সংস্থা:' : 'Organization:'}</strong> {organizerOrg} ({organizerPhone})</p>
                <p><strong>{isBengali ? 'ভেন্যু:' : 'Venue:'}</strong> {venueName}, {address}, {locality}</p>
                <p><strong>{isBengali ? 'তারিখ ও সময়:' : 'Date & Time:'}</strong> {eventDate} | {startTime} - {endTime}</p>
                <p><strong>{isBengali ? 'হাসপাতাল:' : 'Hospital:'}</strong> {partnerHospitalName}</p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="consent"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="w-4 h-4 rounded text-[#007AFF] focus:ring-blue-500"
                />
                <label htmlFor="consent" className="text-xs text-slate-600 dark:text-slate-300">
                  {isBengali
                    ? 'আমি নিশ্চিত করছি যে সমস্ত তথ্য সঠিক এবং যাচাইকরণের জন্য সম্মত আছি।'
                    : 'I confirm that all camp details are authentic and agree to MYJPG health verification standards.'}
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-sky-100 dark:border-white/10 bg-sky-50/50 dark:bg-[#0B132B]">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isBengali ? 'পূর্ববর্তী' : 'Back'}</span>
            </button>
          ) : (
            <div />
          )}

          {step < 6 ? (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <span>{isBengali ? 'পরবর্তী' : 'Next'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting || !consentAccepted}
                onClick={() => handleSave(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold hover:bg-slate-300 disabled:opacity-50 cursor-pointer"
              >
                {isBengali ? 'খসড়া সংরক্ষণ' : 'Save Draft'}
              </button>
              <button
                type="button"
                disabled={submitting || !consentAccepted}
                onClick={() => handleSave(true)}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>{isBengali ? 'পর্যালোচনার জন্য জমা দিন' : 'Submit for Review'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
