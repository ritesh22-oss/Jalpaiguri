import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ExternalLink,
  FileText,
  Clock,
  MapPin,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  HelpCircle,
  CheckCircle2,
  Download,
  GraduationCap
} from 'lucide-react';
import { GovDocumentGuide } from '../../types/government';
import { isSafeGovUrl } from '../../data/governmentServices';

interface DocumentGuideModalProps {
  guide: GovDocumentGuide | null;
  isDarkMode: boolean;
  onClose: () => void;
  onOpenExternal: (url: string, label: string) => void;
}

export const DocumentGuideModal: React.FC<DocumentGuideModalProps> = ({
  guide,
  isDarkMode,
  onClose,
  onOpenExternal
}) => {
  if (!guide) return null;

  const hasSafeLink = Boolean(guide.officialUrl && isSafeGovUrl(guide.officialUrl));

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, y: 32, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.98 }}
          transition={{ duration: 0.22 }}
          className={`w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden ${
            isDarkMode
              ? 'bg-[#0b1930] border-sky-500/30 text-slate-100'
              : 'bg-white border-sky-200 text-slate-900'
          }`}
        >
          {/* Header */}
          <div
            className={`px-5 py-4 flex items-start justify-between gap-3 border-b ${
              isDarkMode
                ? 'bg-gradient-to-r from-[#0e264a] to-[#0a1d3a] border-sky-500/20'
                : 'bg-gradient-to-r from-sky-50 via-cyan-50 to-blue-50 border-sky-200/80'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    isDarkMode ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-700'
                  }`}
                >
                  {guide.category}
                </span>
                {guide.isEducational && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      isDarkMode ? 'bg-cyan-500/20 text-cyan-200' : 'bg-cyan-100 text-cyan-800'
                    }`}
                  >
                    <GraduationCap className="w-3 h-3" /> Board / University Issued
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold mt-1.5 leading-snug">
                {guide.name}
              </h2>
              {guide.bengaliName && (
                <p className={`text-xs font-medium mt-0.5 ${isDarkMode ? 'text-sky-200/80' : 'text-sky-700'}`}>
                  {guide.bengaliName}
                </p>
              )}
            </div>
            <button
              onClick={onClose}
              aria-label="Close document guide"
              className={`p-2 rounded-xl shrink-0 transition ${
                isDarkMode ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-sky-100 text-slate-600'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="overflow-y-auto px-5 py-4 space-y-4 text-sm">
            {guide.boardOrUniversityNote && (
              <div
                className={`p-3.5 rounded-2xl border flex items-start gap-2.5 ${
                  isDarkMode
                    ? 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-xs uppercase tracking-wide">Important Issuing Authority Notice</p>
                  <p className="text-xs mt-0.5 leading-relaxed">{guide.boardOrUniversityNote}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/60 border-sky-500/15' : 'bg-sky-50/60 border-sky-100'}`}>
                <p className={`text-[11px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-sky-300' : 'text-sky-700'}`}>
                  What it is
                </p>
                <p className="mt-1 text-xs leading-relaxed opacity-90">{guide.whatItIs}</p>
              </div>
              <div className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/60 border-sky-500/15' : 'bg-sky-50/60 border-sky-100'}`}>
                <p className={`text-[11px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-sky-300' : 'text-sky-700'}`}>
                  Why it is required
                </p>
                <p className="mt-1 text-xs leading-relaxed opacity-90">{guide.whyRequired}</p>
              </div>
            </div>

            <div className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-sky-500/15' : 'bg-white border-sky-200/80'}`}>
              <p className="font-bold flex items-center gap-2 text-xs uppercase tracking-wide text-sky-600 dark:text-sky-300">
                <CheckCircle2 className="w-4 h-4" /> Who can apply & Issuing Authority
              </p>
              <p className="mt-1.5 text-xs leading-relaxed">
                <strong>Eligible:</strong> {guide.whoCanApply}
              </p>
              <p className="mt-1 text-xs leading-relaxed">
                <strong>Issuing Authority:</strong> {guide.issuingAuthority}
              </p>
            </div>

            <div className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-sky-500/15' : 'bg-white border-sky-200/80'}`}>
              <p className="font-bold flex items-center gap-2 text-xs uppercase tracking-wide text-sky-600 dark:text-sky-300">
                <FileText className="w-4 h-4" /> Documents needed to obtain this
              </p>
              <ul className="mt-2 space-y-1.5">
                {guide.requiredToObtain.map((item, idx) => (
                  <li key={idx} className="text-xs flex items-start gap-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-sky-500/15' : 'bg-white border-sky-200/80'}`}>
              <p className="font-bold flex items-center gap-2 text-xs uppercase tracking-wide text-sky-600 dark:text-sky-300">
                <ShieldCheck className="w-4 h-4" /> Application Procedure
              </p>
              <p className="mt-1.5 text-xs leading-relaxed">{guide.applicationProcedure}</p>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className={`p-2.5 rounded-xl ${isDarkMode ? 'bg-slate-800/70' : 'bg-sky-50'}`}>
                  <span className="font-semibold block opacity-75">Official Fee</span>
                  <span className="mt-0.5 block">{guide.officialFee}</span>
                </div>
                <div className={`p-2.5 rounded-xl ${isDarkMode ? 'bg-slate-800/70' : 'bg-sky-50'}`}>
                  <span className="font-semibold flex items-center gap-1 opacity-75">
                    <Clock className="w-3 h-3" /> Estimated Processing
                  </span>
                  <span className="mt-0.5 block">{guide.processingTime}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className={`p-3 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-sky-500/15' : 'bg-slate-50 border-slate-200'}`}>
                <p className="font-bold flex items-center gap-1.5 text-sky-600 dark:text-sky-300">
                  <Download className="w-3.5 h-3.5" /> Download / Digital Copy
                </p>
                <p className="mt-1 leading-relaxed">{guide.downloadProcedure}</p>
              </div>
              <div className={`p-3 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-sky-500/15' : 'bg-slate-50 border-slate-200'}`}>
                <p className="font-bold flex items-center gap-1.5 text-sky-600 dark:text-sky-300">
                  <RefreshCw className="w-3.5 h-3.5" /> Correction & Renewal
                </p>
                <p className="mt-1 leading-relaxed">{guide.correctionProcedure}</p>
                <p className="mt-1 leading-relaxed opacity-80">{guide.renewalProcedure}</p>
              </div>
            </div>

            <div className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-sky-500/15' : 'bg-slate-50 border-slate-200'} text-xs`}>
              <p className="font-bold flex items-center gap-1.5 text-sky-600 dark:text-sky-300">
                <HelpCircle className="w-3.5 h-3.5" /> If Lost / Replacement
              </p>
              <p className="mt-1 leading-relaxed">{guide.lostReplacementProcedure}</p>
            </div>

            <div
              className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs ${
                isDarkMode
                  ? 'bg-sky-500/10 border-sky-400/25 text-sky-100'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
              }`}
            >
              <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-sky-500" />
              <div>
                <p className="font-bold">Local Assistance Office (Jalpaiguri)</p>
                <p className="mt-0.5 leading-relaxed">{guide.localOfficeJalpaiguri}</p>
              </div>
            </div>

            <p className="text-[11px] opacity-70 leading-relaxed">
              Privacy note: Never upload Aadhaar, PAN, marksheets, or bank documents to MYJPG. Submit documents only through verified official government portals or authorized offices. Last verified: {guide.lastVerified}.
            </p>
          </div>

          {/* Footer */}
          <div
            className={`px-5 py-3.5 border-t flex items-center justify-between gap-2 ${
              isDarkMode ? 'border-sky-500/20 bg-[#081326]' : 'border-sky-100 bg-sky-50/60'
            }`}
          >
            <button
              onClick={onClose}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                isDarkMode
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  : 'bg-white border border-sky-200 hover:bg-sky-50 text-slate-700'
              }`}
            >
              Close
            </button>
            {hasSafeLink && guide.officialUrl && (
              <button
                onClick={() => onOpenExternal(guide.officialUrl!, guide.name)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-sm hover:brightness-105 transition"
              >
                Open Official Portal <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
