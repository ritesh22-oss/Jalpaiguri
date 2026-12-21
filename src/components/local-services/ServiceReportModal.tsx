import React, { useState } from 'react';
import { Flag, Loader2, X } from 'lucide-react';
import { collection, doc, setDoc } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { LocalServiceVertical } from '../../types/localServices';

interface ServiceReportModalProps {
  vertical: LocalServiceVertical;
  targetCollection: string;
  targetId: string;
  targetName: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

const REASONS = [
  'Closed permanently / no longer exists',
  'Incorrect phone number or address',
  'Wrong category or map location',
  'Duplicate listing',
  'Suspicious / misleading / unsafe listing',
  'Inappropriate photo or description',
  'Other issue'
];

export const ServiceReportModal: React.FC<ServiceReportModalProps> = ({
  vertical,
  targetCollection,
  targetId,
  targetName,
  onClose,
  onSubmitted
}) => {
  const { firebaseUser, user } = useAuth();
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setError('Please sign in to submit a moderation report.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const id = `rep_${vertical}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(collection(db, 'serviceReports'), id), {
        id,
        vertical,
        targetCollection,
        targetId,
        targetName,
        reason,
        details: details.trim().slice(0, 600),
        reporterUid: firebaseUser.uid,
        reporterName: user?.name || firebaseUser.displayName || 'Citizen',
        status: 'open',
        createdAt: new Date().toISOString()
      });
      setDone(true);
      onSubmitted?.();
    } catch (err: any) {
      setError(err?.message || 'Unable to submit report. Please retry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0E1B36] border border-sky-200 dark:border-sky-800/60 p-5 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-900/50 flex items-center justify-center text-sky-700 dark:text-sky-300">
              <Flag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Report Listing</h3>
              <p className="text-[11px] font-medium text-slate-500 dark:text-sky-200/75 line-clamp-1">{targetName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#142849] flex items-center justify-center text-slate-500 dark:text-sky-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="space-y-3 py-3 text-center">
            <p className="text-sm font-extrabold text-sky-700 dark:text-sky-300">Report submitted for admin review.</p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-sky-200">Reason</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-xl bg-sky-50/70 dark:bg-[#132544] border border-sky-200 dark:border-sky-800/60 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {REASONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-sky-200">Details (optional)</label>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share what needs correcting..."
                className="w-full rounded-xl bg-sky-50/70 dark:bg-[#132544] border border-sky-200 dark:border-sky-800/60 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {error && <p className="text-xs font-bold text-amber-700 dark:text-amber-300">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#142849] text-slate-700 dark:text-sky-100 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black shadow-sm cursor-pointer disabled:opacity-60"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit Report</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
