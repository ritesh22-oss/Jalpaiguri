import React, { useState } from 'react';
import { X, AlertTriangle, Loader2 } from 'lucide-react';
import { EmergencyContactRecord, EmergencyIssueReport } from '../../types/emergencyDirectory';
import { submitEmergencyIssueReport } from '../../services/emergencyDirectoryService';

interface EmergencyIssueModalProps {
  contact: EmergencyContactRecord;
  isBengali: boolean;
  onClose: () => void;
  onSubmitted: (message: string) => void;
}

export const EmergencyIssueModal: React.FC<EmergencyIssueModalProps> = ({
  contact,
  isBengali,
  onClose,
  onSubmitted
}) => {
  const [issueType, setIssueType] = useState<EmergencyIssueReport['issueType']>('unanswered');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await submitEmergencyIssueReport({
      contactId: contact.id,
      contactName: contact.name,
      issueType,
      details: details.trim()
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || (isBengali ? 'রিপোর্ট পাঠানো যায়নি।' : 'Could not submit report.'));
      return;
    }
    onSubmitted(
      isBengali
        ? 'আপনার রিপোর্ট অ্যাডমিন যাচাইয়ের জন্য জমা হয়েছে।'
        : 'Report submitted for administrator verification. Live contacts are not auto-changed.'
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isBengali ? 'জরুরি নম্বর ত্রুটি জানান' : 'Report emergency contact issue'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#102B44] border border-sky-200 dark:border-sky-400/25 p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{isBengali ? 'যোগাযোগ ত্রুটি রিপোর্ট' : 'Report Contact Issue'}</span>
            </p>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-0.5 break-words">
              {contact.name}
            </h3>
            <p className="text-xs font-semibold text-slate-600 dark:text-[#B3C9DD] tabular-nums">
              {contact.phone}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#153C5B] text-slate-700 dark:text-[#F8FAFC] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-[#B3C9DD] mb-1">
              {isBengali ? 'সমস্যার ধরন' : 'Issue type'}
            </label>
            <select
              value={issueType}
              onChange={(e) => setIssueType(e.target.value as EmergencyIssueReport['issueType'])}
              className="w-full min-h-[44px] px-3 rounded-xl border border-sky-200 dark:border-sky-400/30 bg-white dark:bg-[#09182A] text-sm text-slate-900 dark:text-[#F8FAFC]"
            >
              <option value="unanswered">{isBengali ? 'কল ধরেনি / সংযোগ হয়নি' : 'Call unanswered / unreachable'}</option>
              <option value="wrong_number">{isBengali ? 'ভুল ফোন নম্বর' : 'Incorrect phone number'}</option>
              <option value="wrong_email">{isBengali ? 'ভুল ইমেইল ঠিকানা' : 'Incorrect email address'}</option>
              <option value="wrong_address">{isBengali ? 'ভুল ঠিকানা' : 'Incorrect address'}</option>
              <option value="closed_or_moved">{isBengali ? 'দপ্তর বন্ধ বা স্থানান্তরিত' : 'Office closed or moved'}</option>
              <option value="other">{isBengali ? 'অন্যান্য' : 'Other'}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-[#B3C9DD] mb-1">
              {isBengali ? 'বিস্তারিত তথ্য (ঐচ্ছিক)' : 'Details / official source note (optional)'}
            </label>
            <textarea
              rows={3}
              maxLength={600}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={isBengali ? 'কোন সমস্যা হয়েছে লিখুন...' : 'Describe what happened or share an official correction link...'}
              className="w-full p-3 rounded-xl border border-sky-200 dark:border-sky-400/30 bg-white dark:bg-[#09182A] text-sm text-slate-900 dark:text-[#F8FAFC]"
            />
          </div>

          <p className="text-[11px] text-slate-600 dark:text-[#B3C9DD]">
            {isBengali
              ? 'রিপোর্ট অ্যাডমিন যাচাই না করা পর্যন্ত লাইভ নম্বর পরিবর্তন হয় না। জরুরি অবস্থায় ১১২-এ কল করুন।'
              : 'Submitted reports are reviewed by authorized administrators before any live change. Call 112 for urgent help.'}
          </p>

          {error && (
            <p className="text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 rounded-xl p-2.5">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl bg-slate-100 dark:bg-[#153C5B] text-slate-800 dark:text-[#F8FAFC] text-xs font-bold cursor-pointer"
            >
              {isBengali ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] rounded-xl bg-[#0284D6] hover:bg-[#0369A1] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isBengali ? 'জমা দিন' : 'Submit Report'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
