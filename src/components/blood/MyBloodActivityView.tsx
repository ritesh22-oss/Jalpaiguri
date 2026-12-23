import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Droplet,
  Edit3,
  HeartHandshake,
  Plus,
  Settings,
  X,
  XCircle
} from 'lucide-react';
import type { BloodRequest } from '../../types';
import type {
  BloodCamp,
  CampRegistration,
  DonationHistoryRecord,
  DonorContactRequest
} from '../../types/bloodConnect';
import { collection, doc, limit, onSnapshot, query, updateDoc, where } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { recordDonationEntry } from '../../services/bloodConnectService';

interface MyBloodActivityViewProps {
  currentUid?: string | null;
  currentUserName?: string;
  isDonorRegistered: boolean;
  myRequests: BloodRequest[];
  publicCamps: BloodCamp[];
  myOrganizedCamps: BloodCamp[];
  registrationsMap: Record<string, CampRegistration>;
  isBengali: boolean;
  onClose: () => void;
  onOpenDonorSettings: () => void;
  onOpenCampDetail: (campId: string) => void;
  onManageCamp: (camp: BloodCamp) => void;
  onEditCamp: (camp: BloodCamp) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const MyBloodActivityView: React.FC<MyBloodActivityViewProps> = ({
  currentUid,
  isDonorRegistered,
  myRequests,
  publicCamps,
  myOrganizedCamps,
  registrationsMap,
  isBengali,
  onClose,
  onOpenDonorSettings,
  onOpenCampDetail,
  onManageCamp,
  onEditCamp,
  onToast
}) => {
  const [availability, setAvailability] = useState<'Available Now' | 'Available Today' | 'Unavailable'>('Available Now');
  const [incomingContactRequests, setIncomingContactRequests] = useState<DonorContactRequest[]>([]);
  const [donationHistory, setDonationHistory] = useState<DonationHistoryRecord[]>([]);

  const [centreName, setCentreName] = useState('Jalpaiguri Government Medical College & Hospital Blood Bank');
  const [donatedDate, setDonatedDate] = useState(new Date().toISOString().slice(0, 10));
  const [component, setComponent] = useState('Whole Blood');
  const [savingDonation, setSavingDonation] = useState(false);
  const [updatingAvail, setUpdatingAvail] = useState(false);

  useEffect(() => {
    if (!currentUid || !db) return;

    const unsubDonor = onSnapshot(doc(db, 'blood_donors', currentUid), (snap) => {
      if (snap.exists() && snap.data()?.availability) {
        setAvailability(snap.data()?.availability);
      }
    });

    const unsubContact = onSnapshot(
      query(collection(db, 'donorContactRequests'), where('donorUid', '==', currentUid), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as DonorContactRequest), id: d.id }));
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setIncomingContactRequests(list);
      },
      () => {}
    );

    const unsubHistory = onSnapshot(
      query(collection(db, 'donationHistory'), where('userId', '==', currentUid), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as DonationHistoryRecord), id: d.id }));
        list.sort((a, b) => (b.donatedDate || '').localeCompare(a.donatedDate || ''));
        setDonationHistory(list);
      },
      () => {}
    );

    return () => {
      unsubDonor();
      unsubContact();
      unsubHistory();
    };
  }, [currentUid]);

  const joinedRegistrations = Object.values(registrationsMap).filter((r) => r.intent !== 'withdrawn');

  const handleAvailabilitySwitch = async (nextAvail: 'Available Now' | 'Available Today' | 'Unavailable') => {
    if (!currentUid) return;
    setUpdatingAvail(true);
    try {
      await updateDoc(doc(db, 'blood_donors', currentUid), {
        availability: nextAvail,
        lastUpdated: new Date().toISOString()
      });
      setAvailability(nextAvail);
      onToast(`Availability updated to ${nextAvail}.`, 'success');
    } catch {
      onToast('Complete your donor profile first to toggle live availability.', 'info');
      onOpenDonorSettings();
    } finally {
      setUpdatingAvail(false);
    }
  };

  const handleRespondContactRequest = async (reqId: string, status: 'accepted' | 'declined') => {
    try {
      await updateDoc(doc(db, 'donorContactRequests', reqId), {
        status,
        updatedAt: new Date().toISOString()
      });
      onToast(
        status === 'accepted' ? 'Contact request accepted.' : 'Contact request declined.',
        'success'
      );
    } catch (err: any) {
      onToast(err?.message || 'Unable to update request.', 'error');
    }
  };

  const handleAddDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!centreName.trim() || !donatedDate) return;
    setSavingDonation(true);
    try {
      await recordDonationEntry({ centreName, donatedDate, component });
      onToast('Personal donation record saved.', 'success');
    } catch (err: any) {
      onToast(err?.message || 'Could not record donation.', 'error');
    } finally {
      setSavingDonation(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[105] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-sheet-up w-full sm:max-w-2xl rounded-t-[28px] sm:rounded-[28px] bg-[#FFF9FA] dark:bg-[#0B132B] border border-rose-100 dark:border-white/10 max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <header className="px-5 py-4 bg-white dark:bg-[#0F1E3A] border-b border-rose-100 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <HeartHandshake className="w-5 h-5 text-[#E11D48]" />
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {isBengali ? 'আমার রক্তদান কার্যক্রম' : 'My Blood Activity'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Donor availability, camp RSVPs, organized drives & history
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Donor Quick Availability */}
          <section className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-rose-100 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Donor Availability
              </h4>
              <button
                type="button"
                onClick={onOpenDonorSettings}
                className="text-xs font-bold text-[#007AFF] hover:underline cursor-pointer"
              >
                Full Settings
              </button>
            </div>

            {isDonorRegistered ? (
              <div className="grid grid-cols-3 gap-2">
                {(['Available Now', 'Available Today', 'Unavailable'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={updatingAvail}
                    onClick={() => void handleAvailabilitySwitch(opt)}
                    className={`min-h-[40px] rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      availability === opt
                        ? 'bg-[#E11D48] border-[#E11D48] text-white'
                        : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenDonorSettings}
                className="w-full min-h-[44px] rounded-xl bg-[#E11D48] text-white text-xs font-bold cursor-pointer"
              >
                Register as Consented Community Donor
              </button>
            )}
          </section>

          {/* Incoming Donor Contact Requests */}
          {incomingContactRequests.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-amber-200 dark:border-amber-800/40 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                Incoming Contact Requests ({incomingContactRequests.length})
              </h4>
              <div className="space-y-2.5">
                {incomingContactRequests.map((req) => (
                  <div key={req.id} className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                      <span>{req.requesterName} · {req.bloodGroupNeeded}</span>
                      <span className="capitalize text-amber-700 dark:text-amber-300">{req.status}</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200">
                      {req.hospitalName}: {req.message}
                    </p>
                    {req.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleRespondContactRequest(req.id, 'accepted')}
                          className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRespondContactRequest(req.id, 'declined')}
                          className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 px-3 text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* My Organized Camps */}
          <section className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Camps I Organized ({myOrganizedCamps.length})
            </h4>
            {myOrganizedCamps.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">You have not created any blood donation camps yet.</p>
            ) : (
              <div className="space-y-2.5">
                {myOrganizedCamps.map((camp) => (
                  <div key={camp.id} className="rounded-xl border border-slate-100 dark:border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenCampDetail(camp.id)}
                        className="font-extrabold text-slate-900 dark:text-white hover:underline text-left cursor-pointer"
                      >
                        {camp.title}
                      </button>
                      <p className="text-slate-500 dark:text-slate-400">
                        {camp.eventDate} · Status: <strong className="capitalize">{camp.status.replace('_', ' ')}</strong>
                      </p>
                      {camp.rejectionReason && (
                        <p className="text-red-600 dark:text-red-400 mt-0.5">Note: {camp.rejectionReason}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditCamp(camp)}
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 px-2.5 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onManageCamp(camp)}
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-[#007AFF] text-white px-3 font-bold cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5" /> Manage
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Interested & Registered Camps */}
          <section className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Camp Participation ({joinedRegistrations.length})
            </h4>
            {joinedRegistrations.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No camp RSVPs recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {joinedRegistrations.map((reg) => {
                  const matched = publicCamps.find((c) => c.id === reg.campId);
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => onOpenCampDetail(reg.campId)}
                      className="w-full text-left rounded-xl border border-slate-100 dark:border-white/10 p-3 flex items-center justify-between gap-2 text-xs hover:border-rose-200 cursor-pointer"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{matched?.title || reg.campTitle || 'Blood Camp'}</p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {matched?.eventDate || reg.campDate} · Intent: {reg.intent === 'donor_intent' ? 'Donor Intent' : 'Interested'}
                        </p>
                      </div>
                      <Calendar className="w-4 h-4 text-[#E11D48] shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* My Requests */}
          {myRequests.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                My Blood Requests ({myRequests.length})
              </h4>
              {myRequests.map((r) => (
                <div key={r.id} className="rounded-xl bg-slate-50 dark:bg-white/5 p-3 text-xs flex items-center justify-between">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{r.bloodGroup} · {r.hospitalName}</p>
                    <p className="text-slate-500 dark:text-slate-400">{r.units} unit(s) · Status: {r.status}</p>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Recorded Donation History */}
          <section className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Personal Donation Log ({donationHistory.length})
            </h4>
            <form onSubmit={handleAddDonation} className="grid gap-2 sm:grid-cols-4">
              <input
                type="text"
                required
                value={centreName}
                onChange={(e) => setCentreName(e.target.value)}
                placeholder="Blood Bank / Camp Name"
                className="sm:col-span-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="date"
                required
                value={donatedDate}
                onChange={(e) => setDonatedDate(e.target.value)}
                className="rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={savingDonation}
                className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl bg-[#E11D48] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Log
              </button>
            </form>

            {donationHistory.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-100 dark:border-white/10 p-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Droplet className="w-4 h-4 text-[#E11D48]" />
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{item.centreName}</p>
                    <p className="text-slate-500 dark:text-slate-400">{item.donatedDate} · {item.component}</p>
                  </div>
                </div>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
};
