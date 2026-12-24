import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Droplet,
  HandHeart,
  Hospital,
  MapPin,
  Navigation,
  Phone,
  Plus,
  ShieldAlert,
  X
} from 'lucide-react';
import type { BloodGroup, BloodRequest } from '../../types';
import type { BloodHelpResponse } from '../../types/bloodConnect';
import { getDistance } from '../../utils/location';
import { collection, doc, limit, onSnapshot, query, updateDoc, where } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { maskPhoneNumber, offerHelpForBloodRequest } from '../../services/bloodConnectService';
import { openResidentContact } from '../../lib/developerTestMode';

interface EmergencyRequestsSectionProps {
  requests: BloodRequest[];
  currentUid?: string | null;
  currentUserName?: string;
  currentUserLocality?: string;
  currentUserBloodGroup?: BloodGroup;
  userLocation?: { lat: number; lng: number } | null;
  isBengali: boolean;
  compactMode?: boolean;
  onCreateRequest: () => void;
  onRequireAuth: () => void;
  onNavigateDirections: (req: BloodRequest) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const BLOOD_GROUPS: Array<'All' | BloodGroup> = ['All', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const DEFAULT_REQUEST_TTL_MS = 48 * 60 * 60 * 1000;

function getEffectiveExpiryMs(req: { expiresAt?: string; createdAt?: string; postedAt?: string }): number | null {
  if (req.expiresAt) {
    const exp = new Date(req.expiresAt).getTime();
    if (!Number.isNaN(exp)) return exp;
  }
  const createdRaw = req.createdAt || req.postedAt;
  if (createdRaw) {
    const created = new Date(createdRaw).getTime();
    if (!Number.isNaN(created)) return created + DEFAULT_REQUEST_TTL_MS;
  }
  return null;
}

function formatExpiryCountdown(expiresAt?: string, createdAt?: string, postedAt?: string): string {
  const expiryMs = getEffectiveExpiryMs({ expiresAt, createdAt, postedAt });
  if (expiryMs === null) return 'Expiry pending';
  const diffMs = expiryMs - Date.now();
  if (diffMs <= 0) return 'Expired';
  const hrs = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  if (hrs >= 24) return `${Math.floor(hrs / 24)}d ${hrs % 24}h left`;
  if (hrs >= 1) return `${hrs}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

function formatCreatedRelative(createdAt?: string): string {
  if (!createdAt) return 'Recently';
  const diffMs = Date.now() - new Date(createdAt).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60000) return 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export const EmergencyRequestsSection: React.FC<EmergencyRequestsSectionProps> = ({
  requests,
  currentUid,
  currentUserName,
  currentUserLocality,
  currentUserBloodGroup,
  userLocation,
  isBengali,
  compactMode = false,
  onCreateRequest,
  onRequireAuth,
  onNavigateDirections,
  onToast
}) => {
  const [groupFilter, setGroupFilter] = useState<'All' | BloodGroup>('All');
  const [urgencyFilter, setUrgencyFilter] = useState<'All' | 'Emergency' | 'Urgent' | 'Normal'>('All');

  const [helpingRequest, setHelpingRequest] = useState<BloodRequest | null>(null);
  const [helpNote, setHelpNote] = useState('');
  const [helpConsent, setHelpConsent] = useState(false);
  const [submittingHelp, setSubmittingHelp] = useState(false);

  const [viewingRequest, setViewingRequest] = useState<BloodRequest | null>(null);
  const [ownerResponses, setOwnerResponses] = useState<BloodHelpResponse[]>([]);
  const [myHelpResponses, setMyHelpResponses] = useState<Record<string, BloodHelpResponse>>({});
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUid || !db) {
      setMyHelpResponses({});
      return;
    }
    const q = query(collection(db, 'bloodHelpResponses'), where('helperUid', '==', currentUid), limit(40));
    return onSnapshot(
      q,
      (snap) => {
        const map: Record<string, BloodHelpResponse> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as BloodHelpResponse;
          if (data?.requestId) map[data.requestId] = { ...data, id: d.id };
        });
        setMyHelpResponses(map);
      },
      () => {}
    );
  }, [currentUid]);

  useEffect(() => {
    if (!viewingRequest || !currentUid || viewingRequest.userId !== currentUid || !db) {
      setOwnerResponses([]);
      return;
    }
    const q = query(collection(db, 'bloodHelpResponses'), where('requestId', '==', viewingRequest.id), limit(40));
    return onSnapshot(
      q,
      (snap) => {
        setOwnerResponses(snap.docs.map((d) => ({ ...(d.data() as BloodHelpResponse), id: d.id })));
      },
      () => setOwnerResponses([])
    );
  }, [viewingRequest, currentUid]);

  const activeRequests = useMemo(() => {
    const now = Date.now();
    return requests
      .filter((req) => {
        const expiryMs = getEffectiveExpiryMs(req);
        const isExpired = expiryMs !== null ? expiryMs <= now : false;
        const isOpenStatus = req.status === 'Open' || req.status === 'Searching';
        if (!isOpenStatus || isExpired) return false;
        if (groupFilter !== 'All' && req.bloodGroup !== groupFilter) return false;
        if (urgencyFilter !== 'All' && req.urgency !== urgencyFilter) return false;
        return true;
      })
      .map((req) => {
        const distanceKm =
          userLocation && Number.isFinite(req.lat) && Number.isFinite(req.lng)
            ? getDistance(userLocation.lat, userLocation.lng, req.lat, req.lng)
            : null;
        return { req, distanceKm };
      })
      .sort((a, b) => {
        const rank = (u: string) => (u === 'Emergency' ? 0 : u === 'Urgent' ? 1 : 2);
        const ur = rank(a.req.urgency) - rank(b.req.urgency);
        if (ur !== 0) return ur;
        return (b.req.createdAt || '').localeCompare(a.req.createdAt || '');
      });
  }, [requests, groupFilter, urgencyFilter, userLocation]);

  const displayed = compactMode ? activeRequests.slice(0, 4) : activeRequests;

  const submitHelpOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!helpingRequest) return;
    if (!currentUid) {
      onRequireAuth();
      return;
    }
    if (!helpConsent) {
      onToast('Please confirm you understand medical screening happens onsite.', 'error');
      return;
    }
    setSubmittingHelp(true);
    try {
      await offerHelpForBloodRequest({
        requestId: helpingRequest.id,
        helperName: currentUserName || 'Community Volunteer',
        helperLocality: currentUserLocality || 'Jalpaiguri',
        bloodGroup: currentUserBloodGroup || helpingRequest.bloodGroup,
        note: helpNote || `Available to reach ${helpingRequest.hospitalName} after hospital confirmation.`
      });
      onToast('Your offer to help has been shared securely with the requester.', 'success');
      setHelpingRequest(null);
      setHelpNote('');
      setHelpConsent(false);
    } catch (err: any) {
      onToast(err?.message || 'Could not submit help offer.', 'error');
    } finally {
      setSubmittingHelp(false);
    }
  };

  const handleOwnerStatusChange = async (req: BloodRequest, status: 'Fulfilled' | 'Cancelled') => {
    setUpdatingStatusId(req.id);
    try {
      await updateDoc(doc(db, 'blood_requests', req.id), { status });
      onToast(`Request marked as ${status}.`, 'success');
      if (viewingRequest?.id === req.id) setViewingRequest(null);
    } catch (err: any) {
      onToast(err?.message || 'Unable to update request status.', 'error');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  return (
    <section className="space-y-3" aria-label={isBengali ? 'জরুরি রক্তের অনুরোধ' : 'Emergency Blood Requests'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#E11D48]" />
            <span>{isBengali ? 'জরুরি রক্তের প্রয়োজন' : 'Emergency Blood Requests'}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBengali
              ? 'রোগীর ব্যক্তিগত নাম গোপন রেখে শুধু হাসপাতালের তথ্য প্রদর্শিত হয়'
              : 'Hospital & blood group details only · patient identity stays private'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateRequest}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white px-3.5 py-2 text-xs font-bold shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isBengali ? 'অনুরোধ করুন' : 'Request Blood'}</span>
        </button>
      </div>

      {!compactMode && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {BLOOD_GROUPS.map((bg) => (
              <button
                key={bg}
                type="button"
                onClick={() => setGroupFilter(bg)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                  groupFilter === bg
                    ? 'bg-[#E11D48] border-[#E11D48] text-white'
                    : 'bg-white dark:bg-[#0F1E3A] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                }`}
              >
                {bg}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['All', 'Emergency', 'Urgent', 'Normal'] as const).map((urg) => (
              <button
                key={urg}
                type="button"
                onClick={() => setUrgencyFilter(urg)}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                  urgencyFilter === urg
                    ? 'bg-slate-900 dark:bg-sky-500 text-white border-slate-900 dark:border-sky-500'
                    : 'bg-white dark:bg-[#0F1E3A] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                {urg === 'All' ? (isBengali ? 'সব জরুরি স্তর' : 'All Urgencies') : urg}
              </button>
            ))}
          </div>
        </div>
      )}

      {displayed.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-rose-100 dark:border-white/10 p-5 text-center space-y-2.5">
          <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-[#E11D48] mx-auto flex items-center justify-center">
            <Droplet className="w-5 h-5" />
          </div>
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {isBengali ? 'বর্তমানে কোনো সক্রিয় জরুরি অনুরোধ নেই' : 'No open emergency requests right now'}
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            {isBengali
              ? 'জরুরি রক্তের প্রয়োজন হলে সরাসরি হাসপাতালে যোগাযোগ করে নতুন অনুরোধ পোস্ট করুন।'
              : 'If a family member needs urgent blood at a Jalpaiguri medical centre, post a verified hospital request below.'}
          </p>
          <button
            type="button"
            onClick={onCreateRequest}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isBengali ? 'জরুরি অনুরোধ তৈরি করুন' : 'Create Blood Request'}</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {displayed.map(({ req, distanceKm }, idx) => {
            const isOwner = Boolean(currentUid && req.userId === currentUid);
            const alreadyHelped = Boolean(myHelpResponses[req.id]);
            const urgencyBadge =
              req.urgency === 'Emergency'
                ? 'bg-rose-600 text-white'
                : req.urgency === 'Urgent'
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/50'
                  : 'bg-sky-50 dark:bg-sky-950/50 text-[#007AFF] dark:text-sky-300 border border-sky-200 dark:border-sky-800/50';

            return (
              <article
                key={req.id}
                style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
                className="animate-fade-up rounded-2xl bg-white dark:bg-[#0F1E3A] border border-rose-100 dark:border-white/10 p-4 shadow-xs flex flex-col gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-[#E11D48] to-[#BE123C] text-white flex flex-col items-center justify-center shrink-0 shadow-xs">
                    <span className="text-lg font-black leading-none">{req.bloodGroup}</span>
                    <span className="text-[10px] font-bold opacity-90 mt-0.5">
                      {req.units} {req.units > 1 ? 'units' : 'unit'}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${urgencyBadge}`}>
                        {req.urgency}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-semibold">
                        {req.component || 'Whole Blood'}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {req.status}
                      </span>
                    </div>

                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug break-words flex items-start gap-1.5">
                      <Hospital className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                      <span>{req.hospitalName || 'Hospital Centre'}</span>
                    </h4>

                    <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 flex-wrap">
                      <MapPin className="w-3.5 h-3.5 text-[#007AFF] shrink-0" />
                      <span>{req.district || req.hospitalAddress || 'Jalpaiguri'}</span>
                      {distanceKm !== null && <span>· {distanceKm.toFixed(1)} km</span>}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-rose-50/50 dark:bg-white/5 rounded-xl px-3 py-2">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#E11D48]" />
                    Posted {formatCreatedRelative(req.createdAt)}
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {formatExpiryCountdown(req.expiresAt, req.createdAt)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {!isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUid) {
                          onRequireAuth();
                          return;
                        }
                        setHelpingRequest(req);
                      }}
                      className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-transform active:scale-[0.98] cursor-pointer ${
                        alreadyHelped
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50'
                          : 'bg-[#E11D48] hover:bg-[#BE123C] text-white'
                      }`}
                    >
                      {alreadyHelped ? <CheckCircle2 className="w-4 h-4" /> : <HandHeart className="w-4 h-4" />}
                      <span>{alreadyHelped ? 'Help Offered' : isBengali ? 'সাহায্য করুন' : 'I Can Help'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setViewingRequest(req)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#132544] text-slate-700 dark:text-slate-200 px-3 py-2 text-xs font-bold cursor-pointer"
                  >
                    {isBengali ? 'বিস্তারিত' : 'View Request'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateDirections(req)}
                    aria-label="Hospital directions"
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-sky-200 dark:border-sky-800/50 bg-sky-50 dark:bg-sky-950/50 text-[#007AFF] dark:text-sky-300 px-2.5 cursor-pointer"
                  >
                    <Navigation className="w-4 h-4" />
                  </button>
                </div>

                {isOwner && (
                  <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      disabled={updatingStatusId === req.id}
                      onClick={() => void handleOwnerStatusChange(req, 'Fulfilled')}
                      className="flex-1 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      Mark Fulfilled
                    </button>
                    <button
                      type="button"
                      disabled={updatingStatusId === req.id}
                      onClick={() => void handleOwnerStatusChange(req, 'Cancelled')}
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-white/10 px-3 text-xs font-bold text-slate-600 dark:text-slate-300 disabled:opacity-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* I Can Help Modal */}
      {helpingRequest && (
        <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={submitHelpOffer}
            className="animate-sheet-up w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#0F1E3A] border border-rose-100 dark:border-white/10 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-[#E11D48] flex items-center justify-center font-black">
                  {helpingRequest.bloodGroup}
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">Respond to Urgent Blood Need</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{helpingRequest.hospitalName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHelpingRequest(null)}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 p-3 flex gap-2 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                MYJPG does not medically pre-screen donors. Cross-matching, haemoglobin check, and eligibility screening will happen directly at {helpingRequest.hospitalName}.
              </span>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Message for attendant / hospital coordinator
              </label>
              <textarea
                rows={3}
                value={helpNote}
                onChange={(e) => setHelpNote(e.target.value)}
                placeholder="Example: I am 15 mins from Jalpaiguri Sadar Hospital and can arrive after confirming requisition."
                className="w-full rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={helpConsent}
                onChange={(e) => setHelpConsent(e.target.checked)}
                className="mt-0.5 rounded accent-[#E11D48]"
              />
              <span>I consent to sharing my responder name & locality with this requester for emergency coordination only.</span>
            </label>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={submittingHelp || !helpConsent}
                className="flex-1 min-h-[44px] rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {submittingHelp ? 'Sending Offer...' : 'Confirm I Can Help'}
              </button>
              {helpingRequest.contactPhone && (
                <button
                  type="button"
                  onClick={() => openResidentContact(`tel:${helpingRequest.contactPhone}`)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-[#007AFF]" /> Call Attendant
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* View Request Modal */}
      {viewingRequest && (
        <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="animate-sheet-up w-full sm:max-w-lg rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#0F1E3A] border border-rose-100 dark:border-white/10 p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#E11D48] text-white text-xs font-black">
                    {viewingRequest.bloodGroup}
                  </span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {viewingRequest.units} {viewingRequest.units > 1 ? 'units' : 'unit'} · {viewingRequest.component || 'Whole Blood'}
                  </span>
                </div>
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {viewingRequest.hospitalName}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {viewingRequest.hospitalAddress || viewingRequest.district || 'Jalpaiguri District'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingRequest(null)}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {viewingRequest.note && (
              <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-3 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {viewingRequest.note}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-slate-100 dark:border-white/10 p-3">
                <span className="block text-slate-500 dark:text-slate-400">Attendant Contact</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {viewingRequest.contactName || 'Hospital Attendant'} (
                  {currentUid ? viewingRequest.contactPhone || 'Verified' : maskPhoneNumber(viewingRequest.contactPhone)})
                </span>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-white/10 p-3">
                <span className="block text-slate-500 dark:text-slate-400">Request Window</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {formatExpiryCountdown(viewingRequest.expiresAt, viewingRequest.createdAt)}
                </span>
              </div>
            </div>

            {currentUid && viewingRequest.userId === currentUid && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/10">
                <h5 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Community Volunteer Offers ({ownerResponses.length})
                </h5>
                {ownerResponses.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No volunteer responses recorded yet. Your request remains visible in Blood Connect.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {ownerResponses.map((r) => (
                      <div key={r.id} className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/40 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                          <span>{r.helperName} · {r.helperLocality}</span>
                          {r.bloodGroup && <span className="text-[#E11D48]">{r.bloodGroup}</span>}
                        </div>
                        {r.note && <p className="text-slate-600 dark:text-slate-300">{r.note}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {currentUid && viewingRequest.contactPhone && (
                <button
                  type="button"
                  onClick={() => openResidentContact(`tel:${viewingRequest.contactPhone}`)}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <Phone className="w-4 h-4" /> Call Attendant
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateDirections(viewingRequest)}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Navigation className="w-4 h-4 text-[#007AFF]" /> Directions
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
