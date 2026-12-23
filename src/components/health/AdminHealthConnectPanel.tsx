import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Calendar,
  Building2,
  Bell,
  Loader2
} from 'lucide-react';
import type { HealthCamp } from '../../types/healthConnect';
import {
  subscribeAllHealthCampsForAdmin,
  adminModerateHealthCamp
} from '../../services/healthConnectService';

interface AdminHealthConnectPanelProps {
  isBengali: boolean;
}

export const AdminHealthConnectPanel: React.FC<AdminHealthConnectPanelProps> = ({ isBengali }) => {
  const [camps, setCamps] = useState<HealthCamp[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [activeTab, setActiveTab] = useState<'pending' | 'all'>('pending');

  useEffect(() => {
    return subscribeAllHealthCampsForAdmin((list) => setCamps(list));
  }, []);

  const handleModerate = async (camp: HealthCamp, action: 'approve' | 'reject' | 'cancel' | 'ongoing' | 'complete') => {
    setLoadingId(camp.id);
    try {
      await adminModerateHealthCamp({
        camp,
        action,
        reason: reasonInput
      });
      setReasonInput('');
    } catch (err: any) {
      alert(err?.message || 'Moderation failed.');
    } finally {
      setLoadingId(null);
    }
  };

  const filteredCamps = camps.filter((c) => {
    if (activeTab === 'pending') return c.status === 'pending_review' || c.status === 'draft';
    return true;
  });

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-900 shadow-xs">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#007AFF]" />
            <span>{isBengali ? 'হেলথ কানেক্ট অ্যাডমিন মডারেশন' : 'Health Connect Admin Moderation'}</span>
          </h2>
          <p className="text-xs text-slate-500">
            {isBengali ? 'স্বাস্থ্য ও টিকাদান শিবির যাচাই ও অনুমোদন করুন' : 'Verify, approve, and broadcast health & vaccination camps'}
          </p>
        </div>

        <div className="flex items-center gap-1 bg-sky-50 dark:bg-sky-950 p-1 rounded-xl border border-sky-200">
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'pending' ? 'bg-[#007AFF] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isBengali ? 'অপেক্ষমাণ' : 'Pending Review'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'all' ? 'bg-[#007AFF] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isBengali ? 'সমস্ত শিবির' : 'All Camps'}
          </button>
        </div>
      </div>

      {filteredCamps.length === 0 ? (
        <div className="text-center py-12 p-6 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-100 dark:border-white/10 space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {isBengali ? 'কোনো অপেক্ষমাণ শিবির নেই' : 'No pending camps to review'}
          </h3>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredCamps.map((camp) => (
            <div key={camp.id} className="p-4 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-100 dark:border-white/10 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300">
                      {camp.status}
                    </span>
                    <span className="text-xs font-bold text-slate-500">{camp.category}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {camp.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {camp.organizerOrg} ({camp.organizerName} • {camp.organizerPhone}) • {camp.venueName}, {camp.locality} ({camp.eventDate})
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  {loadingId === camp.id ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#007AFF]" />
                  ) : (
                    <>
                      {camp.status !== 'published' && (
                        <button
                          type="button"
                          onClick={() => handleModerate(camp, 'approve')}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isBengali ? 'অনুমোদন' : 'Approve & Publish'}</span>
                        </button>
                      )}
                      {camp.status !== 'rejected' && camp.status !== 'published' && (
                        <button
                          type="button"
                          onClick={() => handleModerate(camp, 'reject')}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{isBengali ? 'বাতিল করুন' : 'Reject'}</span>
                        </button>
                      )}
                      {camp.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => handleModerate(camp, 'cancel')}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{isBengali ? 'বন্ধ ঘোষণা' : 'Mark Cancelled'}</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
