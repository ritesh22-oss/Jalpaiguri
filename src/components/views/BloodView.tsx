import React, { useState } from 'react';
import {
  User,
  MapPin,
  Droplet,
  HeartHandshake,
  Search,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Phone,
  AlertCircle,
  Clock
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { AppLogo } from '../common/BrandLogo';
import { BloodGroup } from '../../types';
import { EmptyState } from '../common/EmptyState';

export const BloodView: React.FC = () => {
  const { navigate, params } = useNav();
  const { bloodDonors, bloodRequests, registerBloodDonor, submitBloodRequest } = useApp();
  const { user } = useAuth();

  // Mode: 'home' | 'request-form' | 'donors-list'
  const [activeSection, setActiveSection] = useState<'main' | 'request' | 'find-donors'>('main');

  // Register Donor form state
  const [fullName, setFullName] = useState(user?.name || '');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(user?.bloodGroup || 'O+');
  const [phone, setPhone] = useState(user?.phone || '');
  const [area, setArea] = useState('Kadamtala, Ward 12');
  const [selectedSearchGroup, setSelectedSearchGroup] = useState<string>(
    typeof params?.bloodGroup === 'string' && params.bloodGroup ? params.bloodGroup : 'All'
  );

  React.useEffect(() => {
    if (params?.tab === 'donors' || params?.bloodGroup) {
      setActiveSection('find-donors');
    } else if (params?.tab === 'request') {
      setActiveSection('request');
    }
    if (typeof params?.bloodGroup === 'string' && params.bloodGroup) {
      setSelectedSearchGroup(params.bloodGroup);
    }
  }, [params?.tab, params?.bloodGroup]);

  // Emergency request form state
  const [patientName, setPatientName] = useState('');
  const [reqHospital, setReqHospital] = useState('Jalpaiguri District Hospital Blood Bank');
  const [reqUnits, setReqUnits] = useState(1);
  const [reqUrgency, setReqUrgency] = useState<'Immediate (Critical)' | 'Within 24 Hours' | 'Planned'>('Immediate (Critical)');

  // Interactive "I Can Donate" response panel & willing donor offers
  type DonorOffer = { id: string; name: string; bloodGroup: BloodGroup; phone: string; createdAt: string };
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(null);
  const [offerName, setOfferName] = useState(user?.name || '');
  const [offerPhone, setOfferPhone] = useState(user?.phone || '');
  const [offerGroup, setOfferGroup] = useState<BloodGroup>(user?.bloodGroup || 'O+');
  const [offerError, setOfferError] = useState<string | null>(null);
  const sanitizeTel = (raw: string) => raw.replace(/[^+\d]/g, '');

  const normalizePhoneKey = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
  };

  const isSameDonorOffer = (
    a: Pick<DonorOffer, 'name' | 'phone' | 'bloodGroup'>,
    b: Pick<DonorOffer, 'name' | 'phone' | 'bloodGroup'>
  ) => {
    const phoneA = normalizePhoneKey(a.phone);
    const phoneB = normalizePhoneKey(b.phone);
    if (phoneA && phoneB && phoneA === phoneB) return true;
    const nameA = a.name.trim().toLowerCase();
    const nameB = b.name.trim().toLowerCase();
    return Boolean(nameA && nameB && nameA === nameB && a.bloodGroup === b.bloodGroup);
  };

  const dedupeOffers = (list: DonorOffer[]): DonorOffer[] => {
    const unique: DonorOffer[] = [];
    for (const item of list) {
      if (!unique.some((existing) => isSameDonorOffer(existing, item))) {
        unique.push(item);
      }
    }
    return unique;
  };

  const [donorOffers, setDonorOffers] = useState<Record<string, DonorOffer[]>>(() => {
    try {
      const saved = localStorage.getItem('myjpg_blood_donor_offers_v1');
      if (!saved) return {};
      const parsed = JSON.parse(saved) as Record<string, DonorOffer[]>;
      if (!parsed || typeof parsed !== 'object') return {};
      const cleaned: Record<string, DonorOffer[]> = {};
      let removedDuplicates = false;
      for (const [reqId, items] of Object.entries(parsed)) {
        if (!Array.isArray(items)) continue;
        const deduped = dedupeOffers(items);
        if (deduped.length !== items.length) removedDuplicates = true;
        cleaned[reqId] = deduped;
      }
      if (removedDuplicates) {
        localStorage.setItem('myjpg_blood_donor_offers_v1', JSON.stringify(cleaned));
      }
      return cleaned;
    } catch {
      return {};
    }
  });

  const handleConfirmOffer = (requestId: string) => {
    const trimmedName = offerName.trim();
    const trimmedPhone = offerPhone.trim();
    if (!trimmedName || !trimmedPhone) {
      setOfferError('Please enter your name and phone number so the requester can contact you.');
      return;
    }
    const candidate = {
      name: trimmedName,
      bloodGroup: offerGroup,
      phone: trimmedPhone
    };
    const existingList = donorOffers[requestId] || [];
    if (existingList.some((existing) => isSameDonorOffer(existing, candidate))) {
      setOfferError('You are already registered as a donor for this request.');
      return;
    }
    setOfferError(null);
    const nextOffer: DonorOffer = {
      id: `offer_${Date.now()}`,
      name: trimmedName,
      bloodGroup: offerGroup,
      phone: trimmedPhone,
      createdAt: new Date().toISOString()
    };
    setDonorOffers((prev) => {
      const current = prev[requestId] || [];
      if (current.some((existing) => isSameDonorOffer(existing, candidate))) {
        return prev;
      }
      const updated = {
        ...prev,
        [requestId]: dedupeOffers([nextOffer, ...current])
      };
      try {
        localStorage.setItem('myjpg_blood_donor_offers_v1', JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  };

  const bloodGroups: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

  const handleRegisterDonor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) {
      alert('Please fill in your name and phone number');
      return;
    }
    registerBloodDonor({
      userId: user?.id || 'guest',
      name: fullName + ` (Anonymous ID #${Math.floor(10 + Math.random() * 89)})`,
      bloodGroup,
      approximateArea: area,
      phone,
      availability: 'Available Now',
      lastUpdated: new Date().toISOString(),
      agreedToSearch: true,
      lat: 26.52,
      lng: 88.72,
      isVisible: true
    });
  };

  const handleCreateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) {
      alert('Please enter patient name / reference');
      return;
    }
    submitBloodRequest({
      userId: user?.id || 'guest',
      patientName,
      bloodGroup,
      hospitalName: reqHospital,
      hospitalAddress: 'Local Hospital, Jalpaiguri',
      units: reqUnits,
      urgency: 'Urgent',
      contactName: user?.name || 'Attendant',
      contactPhone: phone || '+91 98320 00000',
      lat: 26.52,
      lng: 88.72,
      createdAt: new Date().toISOString()
    });
    setActiveSection('main');
  };

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B132B] pb-28 select-none transition-colors">
      {/* Exact Header matching Screenshot 8 */}
      <header className="w-full sticky top-0 z-30 bg-[#FAF8F5]/90 dark:bg-[#0B132B]/90 backdrop-blur-md border-b border-[#E8E4DA]/40 dark:border-white/10 transition-colors">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
        <div
          onClick={() => navigate('profile')}
          className="w-10 h-10 rounded-full bg-[#EFECE6] dark:bg-[#0F172A] flex items-center justify-center text-[#11241C] dark:text-white cursor-pointer transition-colors"
        >
          <User className="w-5 h-5 stroke-[2]" />
        </div>

        <div onClick={() => navigate('home')} className="cursor-pointer">
          <AppLogo size="xs" showText={true} showSubtitle={false} />
        </div>

        <div
          onClick={() => navigate('alerts')}
          className="w-10 h-10 flex items-center justify-center text-[#11241C] dark:text-white cursor-pointer transition-colors"
        >
          <MapPin className="w-5 h-5 stroke-[2]" />
        </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto p-5 space-y-6">
        {/* Top Blood Droplet Icon & Title */}
        <div className="text-center space-y-2 pt-1">
          <div className="w-14 h-14 rounded-full bg-[#FFEBEA] dark:bg-red-950/50 text-[#D9383A] dark:text-red-400 flex items-center justify-center mx-auto shadow-xs border border-transparent dark:border-red-900/40">
            <Droplet className="w-7 h-7 fill-[#D9383A] dark:fill-red-400" />
          </div>
          <h2 className="text-3xl font-extrabold text-[#007AFF] dark:text-[#38BDF8] tracking-tight">
            Blood Help
          </h2>
          <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] leading-relaxed max-w-[300px] mx-auto">
            Urgent community support system. Connect with donors or register to save lives.
          </p>
        </div>

        {/* 3 Prominent Action Cards matching Screenshot 8 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* 1. I Need Blood (Soft Pink Card) */}
          <div
            onClick={() => navigate('emergency-blood-finder')}
            className="bg-[#FFEBEA] dark:bg-[#281517] border border-[#FFD2D0] dark:border-red-900/40 rounded-3xl p-5 text-center shadow-xs hover:border-[#D9383A] active:scale-98 transition-all cursor-pointer space-y-1.5"
          >
            <div className="w-10 h-10 rounded-2xl bg-white/70 dark:bg-red-900/40 text-[#D9383A] dark:text-red-400 flex items-center justify-center mx-auto">
              <Droplet className="w-6 h-6 fill-[#D9383A] dark:fill-red-400" />
            </div>
            <h3 className="font-extrabold text-base text-[#11241C] dark:text-white tracking-tight">
              I Need Blood
            </h3>
            <p className="text-xs font-semibold text-[#D9383A] dark:text-red-300">
              Post an emergency request
            </p>
          </div>

          {/* 2. I Want to Donate (Soft Light Blue Card) */}
          <div
            onClick={() => {
                const el = document.getElementById('register-donor-form');
                el?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="bg-[#E8F2FF] dark:bg-[#0F1E3A] border border-[#C7DFFF] dark:border-blue-900/50 rounded-3xl p-5 text-center shadow-xs hover:border-[#007AFF] dark:hover:border-blue-500 active:scale-98 transition-all cursor-pointer space-y-1.5"
          >
            <div className="w-10 h-10 rounded-2xl bg-white/80 dark:bg-blue-900/40 text-[#007AFF] dark:text-[#38BDF8] flex items-center justify-center mx-auto">
              <HeartHandshake className="w-6 h-6 text-[#007AFF] dark:text-[#38BDF8]" />
            </div>
            <h3 className="font-extrabold text-base text-[#0F172A] dark:text-white tracking-tight">
              I Want to Donate
            </h3>
            <p className="text-xs font-semibold text-[#007AFF] dark:text-[#38BDF8]">
              Manage donor profile
            </p>
          </div>

          {/* 3. Find Donors (Soft Light Blue Card) */}
          <div
            onClick={() => navigate('emergency-blood-finder')}
            className="bg-[#E8F2FF] dark:bg-[#0F1E3A] border border-[#C7DFFF] dark:border-blue-900/50 rounded-3xl p-5 text-center shadow-xs hover:border-[#007AFF] dark:hover:border-blue-500 active:scale-98 transition-all cursor-pointer space-y-1.5"
          >
            <div className="w-10 h-10 rounded-2xl bg-white/80 dark:bg-blue-900/40 text-[#007AFF] dark:text-[#38BDF8] flex items-center justify-center mx-auto">
              <Search className="w-6 h-6 stroke-[2.5]" />
            </div>
            <h3 className="font-extrabold text-base text-[#0F172A] dark:text-white tracking-tight">
              Find Donors
            </h3>
            <p className="text-xs font-semibold text-[#1D4ED8]/80 dark:text-[#93C5FD]">
              Search by blood group & area
            </p>
          </div>
        </div>

        {/* Emergency Blood Request Sub-View */}
        {activeSection === 'request' && (
          <div className="bg-white dark:bg-[#0F172A] border-2 border-[#FFD2D0] dark:border-red-900/40 rounded-3xl p-5 shadow-sm space-y-4 animate-in fade-in transition-colors">
            <div className="flex items-center gap-2 text-[#D9383A] dark:text-red-400">
              <AlertCircle className="w-5 h-5" />
              <h3 className="font-extrabold text-base text-[#11241C] dark:text-white">Post Urgent Blood Request</h3>
            </div>

            <form onSubmit={handleCreateRequest} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#11241C] dark:text-white uppercase mb-1">
                  Patient / Case Reference
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. ICU Bed 4 Thalassemia"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full bg-[#FAF8F5] dark:bg-[#121E19] border border-[#D2CEBE] dark:border-white/10 rounded-xl p-3 text-xs font-semibold text-[#11241C] dark:text-white placeholder:text-[#8C9B93] dark:placeholder:text-[#73857C] focus:outline-none focus:border-[#D9383A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-[#11241C] dark:text-white uppercase mb-1">
                    Blood Group
                  </label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                    className="w-full bg-[#FAF8F5] dark:bg-[#121E19] border border-[#D2CEBE] dark:border-white/10 rounded-xl p-3 text-xs font-bold text-[#11241C] dark:text-white focus:outline-none"
                  >
                    {bloodGroups.map((bg) => (
                      <option key={bg} value={bg} className="bg-white dark:bg-[#0F172A] text-[#11241C] dark:text-white">{bg}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#11241C] dark:text-white uppercase mb-1">
                    Units Needed
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={reqUnits}
                    onChange={(e) => setReqUnits(parseInt(e.target.value) || 1)}
                    className="w-full bg-[#FAF8F5] dark:bg-[#121E19] border border-[#D2CEBE] dark:border-white/10 rounded-xl p-3 text-xs font-bold text-[#11241C] dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#11241C] dark:text-white uppercase mb-1">
                  Hospital / Blood Bank
                </label>
                <input
                  type="text"
                  value={reqHospital}
                  onChange={(e) => setReqHospital(e.target.value)}
                  className="w-full bg-[#FAF8F5] dark:bg-[#121E19] border border-[#D2CEBE] dark:border-white/10 rounded-xl p-3 text-xs font-semibold text-[#11241C] dark:text-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-[#D9383A] text-white font-bold text-xs rounded-xl shadow-md hover:bg-[#B92628] active:scale-98 transition-all cursor-pointer"
              >
                Broadcast Urgent Blood Alert
              </button>
            </form>
          </div>
        )}

        {/* Live Active Requests Banner */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-[#11241C] dark:text-white">Active Emergency Needs</h3>
            <span className="text-[11px] font-bold text-[#D9383A] dark:text-red-400 bg-[#FFEBEA] dark:bg-red-950/50 px-2 py-0.5 rounded-full border border-transparent dark:border-red-900/40">
              {bloodRequests.length} Urgent
            </span>
          </div>

          {bloodRequests.length === 0 ? (
            <EmptyState
              icon={Droplet}
              title="No Urgent Blood Needs"
              description="There are currently no active emergency blood requests in Jalpaiguri. The community is safe."
              actionLabel="Post a Request"
              onAction={() => setActiveSection('request')}
            />
          ) : (
            bloodRequests.map((req) => {
              const isExpanded = expandedRequestId === req.id;
              const offers = donorOffers[req.id] || [];
              const safeReqTel = sanitizeTel(req.contactPhone || '');
              const alreadyRegisteredForReq =
                Boolean(offerName.trim() || offerPhone.trim()) &&
                offers.some((existing) =>
                  isSameDonorOffer(existing, {
                    name: offerName,
                    phone: offerPhone,
                    bloodGroup: offerGroup
                  })
                );

              return (
                <div
                  key={req.id}
                  className="bg-white dark:bg-[#0F172A] border border-[#FFD2D0] dark:border-red-900/30 rounded-3xl p-4 shadow-xs space-y-2.5 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-xl bg-[#FFEBEA] dark:bg-red-950/50 text-[#D9383A] dark:text-red-400 text-xs font-extrabold border border-transparent dark:border-red-900/40">
                      {req.bloodGroup} Needed ({req.units} Unit)
                    </span>
                    <span className="text-[11px] text-[#55685F] dark:text-[#A2B3AA] font-medium">{new Date(req.createdAt).toLocaleDateString()}</span>
                  </div>
                  <h4 className="font-bold text-sm text-[#11241C] dark:text-white">{req.hospitalName}</h4>
                  <p className="text-xs text-[#55685F] dark:text-[#A2B3AA]">Case: {req.patientName}</p>

                  {offers.length > 0 && (
                    <div className="rounded-2xl bg-[#EBF4FF] dark:bg-[#132645] border border-[#C7DFFF] dark:border-blue-800/50 p-3 space-y-2">
                      <p className="text-[11px] font-extrabold text-[#0052CC] dark:text-sky-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{offers.length === 1 ? '1 Donor Ready to Donate' : `${offers.length} Donors Ready to Donate`}</span>
                      </p>
                      <div className="space-y-1.5">
                        {offers.map((offer) => (
                          <div
                            key={offer.id}
                            className="flex items-center justify-between gap-2 bg-white/90 dark:bg-[#0F1E3A] rounded-xl px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-[#0F172A] dark:text-white truncate">
                                {offer.name} · <span className="text-[#D9383A] dark:text-red-400">{offer.bloodGroup}</span>
                              </p>
                              <p className="text-[11px] text-[#475569] dark:text-slate-300 truncate">{offer.phone}</p>
                            </div>
                            <a
                              href={`tel:${sanitizeTel(offer.phone)}`}
                              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#007AFF] hover:bg-blue-700 text-white text-[11px] font-bold"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Call</span>
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-1 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOfferError(null);
                        setExpandedRequestId(isExpanded ? null : req.id);
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[#007AFF] dark:bg-blue-600 text-white text-xs font-bold shadow-xs cursor-pointer hover:bg-blue-700 transition-colors"
                    >
                      {isExpanded ? 'Hide Donation Details' : 'I Can Donate'}
                    </button>
                    {safeReqTel && (
                      <a
                        href={`tel:${safeReqTel}`}
                        className="px-3.5 py-2.5 rounded-xl bg-[#EBF4FF] dark:bg-[#132645] border border-[#C7DFFF] dark:border-blue-800/50 text-[#0052CC] dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors shrink-0"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call</span>
                      </a>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="rounded-2xl bg-[#F0F7FF] dark:bg-[#122440] border border-[#CFE3FF] dark:border-blue-800/50 p-3.5 space-y-3">
                      <div className="space-y-1">
                        <p className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                          Call for further information
                        </p>
                        <p className="text-[11px] text-[#334155] dark:text-slate-200 leading-relaxed">
                          Coordinator: <span className="font-bold">{req.contactName || 'Requester'}</span>
                          {req.contactPhone ? ` · ${req.contactPhone}` : ''}
                        </p>
                        {safeReqTel && (
                          <a
                            href={`tel:${safeReqTel}`}
                            className="mt-1.5 w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-xs font-bold transition-colors"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call {req.contactPhone} for Blood Donation</span>
                          </a>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-[#CFE3FF] dark:border-blue-800/40 space-y-2">
                        <p className="text-[11px] font-bold text-[#0F172A] dark:text-white">
                          Let the requester see who is willing to donate:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={offerName}
                            onChange={(e) => {
                              setOfferName(e.target.value);
                              setOfferError(null);
                            }}
                            placeholder="Your name"
                            className="bg-white dark:bg-[#1A2D4F] border border-[#CFE3FF] dark:border-[#3B6299]/50 rounded-xl px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#93B4E0] focus:outline-none focus:border-[#007AFF]"
                          />
                          <select
                            value={offerGroup}
                            onChange={(e) => {
                              setOfferGroup(e.target.value as BloodGroup);
                              setOfferError(null);
                            }}
                            className="bg-white dark:bg-[#1A2D4F] border border-[#CFE3FF] dark:border-[#3B6299]/50 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white focus:outline-none focus:border-[#007AFF]"
                          >
                            {bloodGroups.map((bg) => (
                              <option key={bg} value={bg} className="bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white">{bg}</option>
                            ))}
                          </select>
                          <input
                            type="tel"
                            value={offerPhone}
                            onChange={(e) => {
                              setOfferPhone(e.target.value);
                              setOfferError(null);
                            }}
                            placeholder="Your phone number"
                            className="bg-white dark:bg-[#1A2D4F] border border-[#CFE3FF] dark:border-[#3B6299]/50 rounded-xl px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#93B4E0] focus:outline-none focus:border-[#007AFF]"
                          />
                        </div>
                        {(offerError || alreadyRegisteredForReq) && (
                          <p className="text-[11px] font-semibold text-[#B42318] dark:text-rose-300">
                            {offerError || 'You are already registered as a donor for this request.'}
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={alreadyRegisteredForReq}
                          onClick={() => handleConfirmOffer(req.id)}
                          className={`w-full py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-colors ${
                            alreadyRegisteredForReq
                              ? 'bg-[#E2E8F0] dark:bg-[#1E293B] border-[#CBD5E1] dark:border-slate-700 text-[#475569] dark:text-slate-300 cursor-not-allowed'
                              : 'bg-white dark:bg-[#0F1E3A] border-[#007AFF] text-[#0052CC] dark:text-sky-300 hover:bg-[#E8F2FF] dark:hover:bg-[#162C52] cursor-pointer'
                          }`}
                        >
                          {alreadyRegisteredForReq ? 'Already Registered as Donor' : 'Confirm I Can Donate Blood'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Find Donors Directory Section */}
        {activeSection === 'find-donors' && (
          <div className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-5 shadow-xs space-y-4 animate-in fade-in transition-colors">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-[#11241C] dark:text-white">Nearby Donors</h3>
              <select
                value={selectedSearchGroup}
                onChange={(e) => setSelectedSearchGroup(e.target.value)}
                className="text-xs font-bold bg-[#FAF8F5] dark:bg-[#121E19] border border-[#D2CEBE] dark:border-white/10 rounded-lg px-2 py-1 text-[#11241C] dark:text-white"
              >
                <option value="All" className="bg-white dark:bg-[#0F172A] text-[#11241C] dark:text-white">All Groups</option>
                {bloodGroups.map((bg) => (
                  <option key={bg} value={bg} className="bg-white dark:bg-[#0F172A] text-[#11241C] dark:text-white">{bg}</option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              {bloodDonors.filter((d) => selectedSearchGroup === 'All' || d.bloodGroup === selectedSearchGroup).length === 0 ? (
                <EmptyState
                  icon={Search}
                  title="No Donors Found"
                  description={bloodDonors.length === 0 
                    ? "Be the first to register as a donor in Jalpaiguri and help those in need."
                    : "No donors found for the selected blood group in your area."}
                  actionLabel={bloodDonors.length === 0 ? "Register as Donor" : "Clear Filter"}
                  onAction={() => {
                    if (bloodDonors.length === 0) {
                      const el = document.getElementById('register-donor-form');
                      el?.scrollIntoView({ behavior: 'smooth' });
                    } else {
                      setSelectedSearchGroup('All');
                    }
                  }}
                />
              ) : (
                bloodDonors
                  .filter((d) => selectedSearchGroup === 'All' || d.bloodGroup === selectedSearchGroup)
                  .map((donor) => (
                    <div
                      key={donor.id}
                      className="bg-[#FAF8F5] dark:bg-[#121E19] border border-[#E8E4DA] dark:border-white/10 rounded-2xl p-3.5 flex items-center justify-between transition-colors"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-xs text-[#D9383A] dark:text-red-400 bg-[#FFEBEA] dark:bg-red-950/50 px-2 py-0.5 rounded-md border border-transparent dark:border-red-900/40">
                            {donor.bloodGroup}
                          </span>
                          <span className="text-xs font-bold text-[#11241C] dark:text-white">{donor.name}</span>
                        </div>
                        <p className="text-[11px] text-[#55685F] dark:text-[#A2B3AA]">
                          {donor.approximateArea} • {donor.distanceKm ? `${donor.distanceKm.toFixed(1)} km` : 'Near you'}
                        </p>
                      </div>
                      <button
                        onClick={() => alert('Consent-based request sent to donor! They will be notified securely.')}
                        className="text-xs font-bold px-3 py-1.5 rounded-xl bg-[#007AFF] dark:bg-blue-600 text-white shadow-xs cursor-pointer"
                      >
                        Request Contact
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {/* Form: Register as Blood Donor matching Screenshot 8 */}
        <div id="register-donor-form" className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-5 shadow-xs space-y-4 transition-colors">
          <div className="space-y-1">
            <h3 className="text-lg font-extrabold text-[#11241C] dark:text-white tracking-tight">
              Register as Blood Donor
            </h3>
            <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] leading-relaxed">
              Your registration can save a life during emergencies in Jalpaiguri. Your details remain secure.
            </p>
          </div>

          <form onSubmit={handleRegisterDonor} className="space-y-3.5">
            {/* Full Name */}
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] dark:text-white mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full bg-[#EFF6FF] dark:bg-[#1E3A5F] border border-[#BFDBFE] dark:border-[#60A5FA]/35 rounded-2xl p-3.5 text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#BFDBFE]/70 focus:outline-none focus:border-[#007AFF] dark:focus:border-[#60A5FA]"
              />
            </div>

            {/* Select Blood Group */}
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] dark:text-white mb-1">
                Select Blood Group
              </label>
              <div className="relative">
                <select
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                  className="w-full bg-[#EFF6FF] dark:bg-[#1E3A5F] border border-[#BFDBFE] dark:border-[#60A5FA]/35 rounded-2xl p-3.5 text-xs font-bold text-[#0F172A] dark:text-white focus:outline-none focus:border-[#007AFF] dark:focus:border-[#60A5FA] appearance-none cursor-pointer"
                >
                  {bloodGroups.map((bg) => (
                    <option key={bg} value={bg} className="bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white">{bg}</option>
                  ))}
                </select>
                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-[#1D4ED8] dark:text-[#BFDBFE]">
                  ▼
                </div>
              </div>
            </div>

            {/* Phone Number */}
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] dark:text-white mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98320 XXXXX"
                className="w-full bg-[#EFF6FF] dark:bg-[#1E3A5F] border border-[#BFDBFE] dark:border-[#60A5FA]/35 rounded-2xl p-3.5 text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#BFDBFE]/70 focus:outline-none focus:border-[#007AFF] dark:focus:border-[#60A5FA]"
              />
            </div>

            {/* Area / Ward */}
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] dark:text-white mb-1">
                Area/Ward
              </label>
              <input
                type="text"
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. Kadamtala, Mohitnagar, Ward 8"
                className="w-full bg-[#EFF6FF] dark:bg-[#1E3A5F] border border-[#BFDBFE] dark:border-[#60A5FA]/35 rounded-2xl p-3.5 text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#BFDBFE]/70 focus:outline-none focus:border-[#007AFF] dark:focus:border-[#60A5FA]"
              />
            </div>

            {/* Register Now Button matching Screenshot 8 */}
            <div className="pt-2">
              <button
                type="submit"
                className="w-full bg-[#007AFF] dark:bg-blue-600 text-white font-bold text-sm py-4 px-6 rounded-2xl flex items-center justify-center gap-2 shadow-md hover:bg-blue-700 active:scale-98 transition-all cursor-pointer"
              >
                <span>Register Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
