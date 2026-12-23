import React, { useState } from 'react';
import {
  ArrowLeft,
  MapPin,
  CheckCircle2,
  Wrench
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { EmptyState } from '../common/EmptyState';

import { useLocation } from '../../context/LocationContext';

export const WorkerRequestModalView: React.FC = () => {
  const { goBack, navigate, activeParams } = useNav();
  const { workers, requestWorkerService, showToast } = useApp();
  const { user } = useAuth();
  const { location } = useLocation();

  const workerId = activeParams?.workerId;
  const worker = workerId ? workers.find((w) => w.id === workerId) : workers[0];

  const [serviceDate, setServiceDate] = useState('Tomorrow (Morning 9:00 AM - 12:00 PM)');
  const [problemDescription, setProblemDescription] = useState('');
  const [approximateLocality, setApproximateLocality] = useState(
    location?.locality ? `${location.locality}, Jalpaiguri` : 'Kadamtala, Jalpaiguri'
  );
  const [sharePreciseAddress, setSharePreciseAddress] = useState(false);
  const [preciseAddress, setPreciseAddress] = useState(user?.location || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);

  if (!worker) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] pb-24 max-w-md mx-auto select-none transition-colors">
        <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#0B1224]/95 backdrop-blur-md px-4 py-3 flex items-center gap-3 border-b border-[#E8E4DA] dark:border-white/10">
          <button
            onClick={goBack}
            className="w-10 h-10 rounded-full bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white shadow-sm cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold text-[#0F172A] dark:text-white">Request Service</h1>
        </header>
        <div className="p-5">
          <EmptyState
            icon={Wrench}
            title="Provider Not Found"
            description="No registered worker is selected for this request."
            actionLabel="Browse Workers"
            onAction={() => navigate('workers')}
          />
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problemDescription.trim()) {
      showToast('Please describe what needs repair or servicing', 'error');
      return;
    }
    if (!approximateLocality.trim()) {
      showToast('Please enter your approximate locality (e.g. Kadamtala)', 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      if (requestWorkerService) {
        await requestWorkerService({
          workerId: worker.id,
          workerOwnerUid: worker.userId || '',
          workerName: worker.name,
          serviceCategory: worker.category || 'General Service',
          description: problemDescription.trim(),
          location: approximateLocality.trim(),
          approximateLocality: approximateLocality.trim(),
          preciseAddressConsented: sharePreciseAddress,
          ...(sharePreciseAddress && preciseAddress.trim() ? { preciseAddress: preciseAddress.trim() } : {}),
          preferredDate: serviceDate,
          preferredTime: 'Morning / Afternoon'
        });
      }
      setIsDone(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isDone) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] p-6 flex flex-col justify-between max-w-md mx-auto select-none transition-colors">
        <div className="pt-16 text-center space-y-4">
          <div className="w-20 h-20 bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-blue-400 border border-blue-200 dark:border-blue-800/40 rounded-full flex items-center justify-center mx-auto shadow-sm">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-extrabold text-[#0F172A] dark:text-white tracking-tight">
            Booking Request Sent!
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[300px] mx-auto">
            {worker.name} received your request with status <strong>Pending</strong> for{' '}
            <strong>{approximateLocality}</strong>.
            {!sharePreciseAddress && ' Your exact street address stays private until you confirm.'}
          </p>
        </div>

        <div className="space-y-3 pb-6">
          <button
            onClick={() =>
              navigate('chat', {
                recipientId: worker.id,
                recipientName: worker.name,
                profession: worker.profession,
                phone: worker.phone,
                recipientUserId: worker.userId
              })
            }
            className="w-full py-4 rounded-2xl bg-[#007AFF] dark:bg-blue-600 text-white font-bold text-sm shadow-md hover:bg-blue-700 cursor-pointer"
          >
            Message {worker.name}
          </button>
          <button
            onClick={() => navigate('worker-detail', { workerId: worker.id })}
            className="w-full py-3.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#D2CEBE] dark:border-white/10 text-[#0F172A] dark:text-white font-bold text-sm hover:bg-[#FAF8F5] dark:hover:bg-slate-800 cursor-pointer"
          >
            Track Status on Provider Profile
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] pb-28 max-w-md mx-auto select-none transition-colors">
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#0B1224]/95 backdrop-blur-md px-4 py-3 flex items-center gap-3 border-b border-[#E8E4DA] dark:border-white/10 transition-colors">
        <button
          onClick={goBack}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white shadow-sm hover:bg-[#F3F0E6] dark:hover:bg-slate-800 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold text-[#0F172A] dark:text-white">
          Request Service
        </h1>
      </header>

      <form onSubmit={handleSubmit} className="p-5 space-y-5">
        {/* Worker Mini Card */}
        <div className="bg-white dark:bg-[#0F172A] rounded-3xl p-4 border border-[#E8E4DA] dark:border-white/10 shadow-xs flex items-center gap-3.5 transition-colors">
          <img
            src={worker.avatarUrl}
            alt={worker.name}
            className="w-12 h-12 rounded-2xl object-cover border border-[#E8E4DA] dark:border-white/10"
          />
          <div>
            <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-white">{worker.name}</h3>
            <p className="text-xs font-semibold text-[#007AFF] dark:text-blue-400">{worker.profession}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{worker.startingPrice}</p>
          </div>
        </div>

        {/* Date & Slot */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[#0F172A] dark:text-white uppercase">
            Preferred Time Slot
          </label>
          <select
            value={serviceDate}
            onChange={(e) => setServiceDate(e.target.value)}
            className="w-full bg-white dark:bg-[#0F172A] border border-[#D2CEBE] dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-[#0F172A] dark:text-white focus:outline-none"
          >
            <option value="Today (Within 2 hours)">Today (Urgent - Within 2 hours)</option>
            <option value="Tomorrow (Morning 9:00 AM - 12:00 PM)">Tomorrow (Morning 9:00 AM - 12:00 PM)</option>
            <option value="Tomorrow (Afternoon 2:00 PM - 5:00 PM)">Tomorrow (Afternoon 2:00 PM - 5:00 PM)</option>
            <option value="This Weekend (Flexible)">This Weekend (Flexible)</option>
          </select>
        </div>

        {/* Problem Description */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[#0F172A] dark:text-white uppercase">
            Describe the Issue or Job
          </label>
          <textarea
            rows={4}
            required
            value={problemDescription}
            onChange={(e) => setProblemDescription(e.target.value)}
            placeholder="e.g. Main switch tripping repeatedly, ceiling fan making noise in bedroom..."
            className="w-full bg-white dark:bg-[#0F172A] border border-[#D2CEBE] dark:border-white/10 rounded-2xl p-3.5 text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#007AFF] dark:focus:border-blue-500 resize-none"
          ></textarea>
        </div>

        {/* Privacy-first Approximate Locality + Optional Consent for Precise Address */}
        <div className="space-y-3 bg-white dark:bg-[#0F172A] rounded-2xl p-4 border border-[#E8E4DA] dark:border-white/10">
          <div>
            <label className="block text-xs font-bold text-[#0F172A] dark:text-white uppercase mb-1.5">
              Approximate Locality in Jalpaiguri *
            </label>
            <div className="flex items-center gap-2 bg-[#FAF8F5] dark:bg-slate-900 border border-[#D2CEBE] dark:border-white/10 rounded-2xl p-3">
              <MapPin className="w-4 h-4 text-[#007AFF] dark:text-blue-400 shrink-0" />
              <input
                type="text"
                required
                value={approximateLocality}
                onChange={(e) => setApproximateLocality(e.target.value)}
                placeholder="e.g. Kadamtala, Dinbazar, Hakimpara"
                className="w-full text-xs font-bold text-[#0F172A] dark:text-white bg-transparent focus:outline-none"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Only your approximate locality is shared initially. Share exact house/street address only when you consent.
            </p>
          </div>

          <label className="flex items-start gap-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={sharePreciseAddress}
              onChange={(e) => setSharePreciseAddress(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#007AFF] shrink-0"
            />
            <span>Share precise street/house address with worker in this request</span>
          </label>

          {sharePreciseAddress && (
            <input
              type="text"
              value={preciseAddress}
              onChange={(e) => setPreciseAddress(e.target.value)}
              placeholder="House no., lane, and nearest landmark..."
              className="w-full bg-[#FAF8F5] dark:bg-slate-900 border border-[#D2CEBE] dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-[#0F172A] dark:text-white focus:outline-none"
            />
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 rounded-2xl bg-[#007AFF] dark:bg-blue-600 text-white font-bold text-sm shadow-md hover:bg-blue-700 active:scale-98 transition-all cursor-pointer disabled:opacity-50"
        >
          {isSubmitting ? 'Confirming with Provider…' : 'Submit Service Request'}
        </button>
      </form>
    </div>
  );
};

