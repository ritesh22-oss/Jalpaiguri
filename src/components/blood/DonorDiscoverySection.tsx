import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Droplet,
  Lock,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  UserPlus,
  X
} from 'lucide-react';
import type { BloodDonor, BloodGroup } from '../../types';
import type { DonorContactRequest } from '../../types/bloodConnect';
import { JALPAIGURI_LOCALITIES } from '../../data/jalpaiguriLocalities';
import { getDistance } from '../../utils/location';
import { collection, limit, onSnapshot, query, where } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { maskPhoneNumber, requestDonorContactConsent } from '../../services/bloodConnectService';
import { openResidentContact } from '../../lib/developerTestMode';

interface DonorDiscoverySectionProps {
  donors: BloodDonor[];
  currentUid?: string | null;
  currentUserName?: string;
  userLocation?: { lat: number; lng: number } | null;
  isBengali: boolean;
  onBecomeDonor: () => void;
  onCreateRequest: () => void;
  onExploreBanks: () => void;
  onExploreCamps: () => void;
  onRequireAuth: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const BLOOD_GROUPS: Array<'All' | BloodGroup> = ['All', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const AVAILABILITY_FILTERS = ['All', 'Available Now', 'Available Today', 'Unavailable'] as const;

export const DonorDiscoverySection: React.FC<DonorDiscoverySectionProps> = ({
  donors,
  currentUid,
  currentUserName,
  userLocation,
  isBengali,
  onBecomeDonor,
  onCreateRequest,
  onExploreBanks,
  onExploreCamps,
  onRequireAuth,
  onToast
}) => {
  const [groupFilter, setGroupFilter] = useState<'All' | BloodGroup>('All');
  const [localityFilter, setLocalityFilter] = useState<string>('All');
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(25);
  const [availabilityFilter, setAvailabilityFilter] =
    useState<(typeof AVAILABILITY_FILTERS)[number]>('All');

  const [sentRequests, setSentRequests] = useState<Record<string, DonorContactRequest>>({});
  const [activeDonor, setActiveDonor] = useState<BloodDonor | null>(null);
  const [hospitalNeed, setHospitalNeed] = useState('Jalpaiguri Government Medical College & Hospital');
  const [bloodGroupNeed, setBloodGroupNeed] = useState<BloodGroup>('O+');
  const [messageNeed, setMessageNeed] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!currentUid || !db) {
      setSentRequests({});
      return;
    }
    const q = query(collection(db, 'donorContactRequests'), where('requesterUid', '==', currentUid), limit(50));
    return onSnapshot(
      q,
      (snap) => {
        const map: Record<string, DonorContactRequest> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as DonorContactRequest;
          if (data?.donorUid) map[data.donorUid] = { ...data, id: d.id };
        });
        setSentRequests(map);
      },
      () => {}
    );
  }, [currentUid]);

  const filteredDonors = useMemo(() => {
    return donors
      .filter((d) => Boolean(d.isVisible && d.agreedToSearch))
      .map((d) => {
        const distanceKm =
          userLocation && Number.isFinite(d.lat) && Number.isFinite(d.lng)
            ? getDistance(userLocation.lat, userLocation.lng, d.lat, d.lng)
            : null;
        return { donor: d, distanceKm };
      })
      .filter(({ donor, distanceKm }) => {
        if (groupFilter !== 'All' && donor.bloodGroup !== groupFilter) return false;
        if (availabilityFilter !== 'All' && donor.availability !== availabilityFilter) return false;
        if (
          localityFilter !== 'All' &&
          !(donor.approximateArea || '').toLowerCase().includes(localityFilter.toLowerCase())
        ) {
          return false;
        }
        if (distanceKm !== null && distanceKm > maxDistanceKm) return false;
        return true;
      })
      .sort((a, b) => {
        const availRank = (v: string) => (v === 'Available Now' ? 0 : v === 'Available Today' ? 1 : 2);
        const ar = availRank(a.donor.availability) - availRank(b.donor.availability);
        if (ar !== 0) return ar;
        return (a.distanceKm ?? 999) - (b.distanceKm ?? 999);
      });
  }, [donors, groupFilter, localityFilter, maxDistanceKm, availabilityFilter, userLocation]);

  const handleSendConsentRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDonor) return;
    if (!currentUid) {
      onRequireAuth();
      return;
    }
    setSending(true);
    try {
      await requestDonorContactConsent({
        donorUid: activeDonor.userId || activeDonor.id,
        donorName: activeDonor.name,
        requesterName: currentUserName || 'MYJPG Community Member',
        bloodGroupNeeded: bloodGroupNeed,
        hospitalName: hospitalNeed.trim() || 'Jalpaiguri Hospital',
        message: messageNeed.trim() || `Urgent need for ${bloodGroupNeed} blood.`
      });
      onToast(`Consent contact request sent to ${activeDonor.name}.`, 'success');
      setActiveDonor(null);
      setMessageNeed('');
    } catch (err: any) {
      onToast(err?.message || 'Could not send consent request.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="space-y-3" aria-label={isBengali ? 'সম্মতিপ্রাপ্ত রক্তদাতা' : 'Community Blood Donors'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Droplet className="w-4 h-4 text-[#E11D48]" />
            <span>{isBengali ? 'সম্মতিপ্রাপ্ত কমিউনিটি রক্তদাতা' : 'Consented Community Donors'}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBengali
              ? 'শুধু নিজ সম্মতিতে তালিকাভুক্ত রক্তদাতা · সম্মতির পরই ফোন নম্বর শেয়ার হয়'
              : 'Opted-in real members only · phone remains masked until donor approves contact'}
          </p>
        </div>

        <button
          type="button"
          onClick={onBecomeDonor}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#0F1E3A] border border-rose-200 dark:border-rose-800/50 text-[#E11D48] dark:text-rose-300 px-3.5 py-2 text-xs font-bold cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>{isBengali ? 'রক্তদাতা হোন' : 'Donor Status'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {BLOOD_GROUPS.map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => setGroupFilter(bg)}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap border cursor-pointer ${
                groupFilter === bg
                  ? 'bg-[#E11D48] border-[#E11D48] text-white'
                  : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              {bg}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={localityFilter}
            onChange={(e) => setLocalityFilter(e.target.value)}
            aria-label="Filter donor locality"
            className="min-h-[38px] rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 text-xs font-semibold text-slate-800 dark:text-white"
          >
            <option value="All">All Jalpaiguri Localities</option>
            {JALPAIGURI_LOCALITIES.map((loc) => (
              <option key={loc.name} value={loc.name}>
                {loc.name}
              </option>
            ))}
          </select>

          <select
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as any)}
            aria-label="Filter declared availability"
            className="min-h-[38px] rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 text-xs font-semibold text-slate-800 dark:text-white"
          >
            {AVAILABILITY_FILTERS.map((av) => (
              <option key={av} value={av}>
                {av === 'All' ? 'Declared Availability: All' : av}
              </option>
            ))}
          </select>

          <select
            value={maxDistanceKm}
            onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
            aria-label="Filter max distance"
            className="min-h-[38px] rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 text-xs font-semibold text-slate-800 dark:text-white"
          >
            {[5, 10, 25, 50].map((km) => (
              <option key={km} value={km}>
                Within {km} km
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredDonors.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-5 text-center space-y-3">
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
            {isBengali ? 'এই ফিল্টারে কোনো নিবন্ধিত রক্তদাতা পাওয়া যায়নি' : 'No opted-in community donors matched this filter'}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            {isBengali
              ? 'সরাসরি অনুমোদিত ব্লাড ব্যাংকে যোগাযোগ করুন, জরুরি অনুরোধ পোস্ট করুন, অথবা আসন্ন শিবির দেখুন।'
              : 'You can check official Jalpaiguri blood centres, post a hospital blood request, or explore verified upcoming blood camps.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onExploreBanks}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#007AFF] text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" /> View Blood Banks
            </button>
            <button
              type="button"
              onClick={onCreateRequest}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#E11D48] text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              Create Blood Request
            </button>
            <button
              type="button"
              onClick={onExploreCamps}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" /> Upcoming Camps
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredDonors.map(({ donor, distanceKm }, idx) => {
            const donorTargetUid = donor.userId || donor.id;
            const reqRecord = sentRequests[donorTargetUid];
            const isAccepted = reqRecord?.status === 'accepted';
            const isPending = reqRecord?.status === 'pending';
            const isSelf = Boolean(currentUid && donorTargetUid === currentUid);

            return (
              <article
                key={donor.id}
                style={{ animationDelay: `${Math.min(idx, 5) * 40}ms` }}
                className="animate-fade-up rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/50 text-[#E11D48] dark:text-rose-300 font-black text-sm flex items-center justify-center shrink-0">
                    {donor.bloodGroup}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {donor.name}
                      </h4>
                      {donor.verified && <ShieldCheck className="w-3.5 h-3.5 text-[#007AFF] shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1 flex-wrap mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#007AFF] shrink-0" />
                      <span>{donor.approximateArea || 'Jalpaiguri'}</span>
                      {distanceKm !== null && <span>· {distanceKm.toFixed(1)} km</span>}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                      donor.availability === 'Available Now'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        : donor.availability === 'Available Today'
                          ? 'bg-sky-50 dark:bg-sky-950/50 text-[#007AFF] dark:text-sky-300'
                          : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {donor.availability}
                  </span>
                </div>

                {donor.note && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-white/5 rounded-xl px-3 py-2">
                    {donor.note}
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    {isAccepted && donor.phone ? donor.phone : maskPhoneNumber(donor.phone)}
                  </span>
                  {donor.lastUpdated && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {new Date(donor.lastUpdated).toLocaleDateString()}
                    </span>
                  )}
                </div>

                {!isSelf && (
                  <div className="flex items-center gap-2 pt-0.5">
                    {isAccepted && donor.phone ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openResidentContact(`tel:${donor.phone}`)}
                          className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
                        >
                          <Phone className="w-3.5 h-3.5" /> Call Donor
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openResidentContact(
                              `https://wa.me/${donor.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                                `Hello ${donor.name}, reaching out via MYJPG Blood Connect regarding urgent ${donor.bloodGroup} blood help.`
                              )}`
                            )
                          }
                          className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                        </button>
                      </>
                    ) : isPending ? (
                      <div className="w-full min-h-[42px] rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-200 px-3 flex items-center justify-center gap-1.5 text-xs font-bold">
                        <CheckCircle2 className="w-4 h-4" /> Consent request sent · awaiting donor response
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUid) {
                            onRequireAuth();
                            return;
                          }
                          setBloodGroupNeed(donor.bloodGroup);
                          setActiveDonor(donor);
                        }}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>{isBengali ? 'যোগাযোগের অনুরোধ করুন' : 'Request Consent Contact'}</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Consent Contact Modal */}
      {activeDonor && (
        <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSendConsentRequest}
            className="animate-sheet-up w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#0F1E3A] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Request Consent Contact — {activeDonor.name}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Donor phone is kept private unless they accept your request.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDonor(null)}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Hospital / Blood Centre *
                </label>
                <input
                  type="text"
                  required
                  value={hospitalNeed}
                  onChange={(e) => setHospitalNeed(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Urgency / Note for Donor
                </label>
                <textarea
                  rows={3}
                  value={messageNeed}
                  onChange={(e) => setMessageNeed(e.target.value)}
                  placeholder={`Need ${bloodGroupNeed} blood with official hospital requisition slip. Please accept if you are healthy & available.`}
                  className="w-full rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full min-h-[44px] rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {sending ? 'Sending Consent Request...' : 'Send Consent Request'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
};
