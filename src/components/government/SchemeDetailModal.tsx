import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ExternalLink,
  Bookmark,
  BookmarkCheck,
  Share2,
  Bell,
  Flag,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  FileText,
  Info,
  HelpCircle,
  BookOpen,
  Landmark,
  Clock,
  CheckSquare,
  Square,
  Volume2,
  VolumeX
} from 'lucide-react';
import { speakGuidance, stopSpeaking } from '../../utils/voiceUtils';
import {
  DocRequirementClass,
  EnhancedGovScheme,
  GovDocumentGuide
} from '../../types/government';
import { getDocumentGuideById } from '../../data/governmentDocumentsData';
import { isSafeGovUrl } from '../../data/governmentServices';
import { countReadyDocs } from '../../utils/governmentEligibility';

interface SchemeDetailModalProps {
  scheme: EnhancedGovScheme | null;
  isDarkMode: boolean;
  isSaved: boolean;
  checkedDocs: string[];
  onToggleDoc: (schemeId: string, docKey: string) => void;
  onToggleSave: (schemeId: string) => void;
  onClose: () => void;
  onOpenExternal: (url: string, label: string) => void;
  onOpenDocumentGuide: (guide: GovDocumentGuide) => void;
  onCheckEligibility: (scheme: EnhancedGovScheme) => void;
  onSetReminder: (scheme: EnhancedGovScheme) => void;
  onReportIssue: (scheme: EnhancedGovScheme) => void;
}

const REQ_BADGE: Record<DocRequirementClass, { light: string; dark: string }> = {
  Mandatory: {
    light: 'bg-rose-50 text-rose-700 border-rose-200',
    dark: 'bg-rose-500/15 text-rose-200 border-rose-400/30'
  },
  Conditional: {
    light: 'bg-amber-50 text-amber-800 border-amber-200',
    dark: 'bg-amber-500/15 text-amber-200 border-amber-400/30'
  },
  Optional: {
    light: 'bg-slate-100 text-slate-600 border-slate-200',
    dark: 'bg-slate-700/60 text-slate-300 border-slate-600'
  },
  'Renewal Only': {
    light: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dark: 'bg-indigo-500/15 text-indigo-200 border-indigo-400/30'
  },
  'Category Specific': {
    light: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    dark: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/30'
  }
};

export const SchemeDetailModal: React.FC<SchemeDetailModalProps> = ({
  scheme,
  isDarkMode,
  isSaved,
  checkedDocs,
  onToggleDoc,
  onToggleSave,
  onClose,
  onOpenExternal,
  onOpenDocumentGuide,
  onCheckEligibility,
  onSetReminder,
  onReportIssue
}) => {
  const [copiedMsg, setCopiedMsg] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsMessage, setTtsMessage] = useState<string | null>(null);

  useEffect(() => {
    stopSpeaking();
    setIsSpeaking(false);
    setTtsMessage(null);
    return () => {
      stopSpeaking();
    };
  }, [scheme?.id]);

  if (!scheme) return null;

  const handleToggleBengaliAudio = () => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    setTtsMessage(null);
    const docsText = scheme.requiredDocuments
      .slice(0, 5)
      .map((d) => d.label)
      .join(', ');
    const stepsText = scheme.applicationSteps.slice(0, 4).join('. ');
    const summaryText = [
      `${scheme.bengaliName || scheme.name}.`,
      `সুবিধা: ${scheme.financialBenefitSummary}.`,
      scheme.eligibilitySummary.length > 0
        ? `যোগ্যতা: ${scheme.eligibilitySummary.slice(0, 3).join('. ')}.`
        : '',
      docsText ? `প্রয়োজনীয় নথি: ${docsText}.` : '',
      stepsText ? `আবেদনের ধাপ: ${stepsText}.` : '',
      'বিস্তারিত তথ্য ও আবেদনের জন্য সর্বদা সরকারি ওয়েবসাইট যাচাই করুন।'
    ]
      .filter(Boolean)
      .join(' ');

    const started = speakGuidance({
      text: summaryText,
      lang: 'bn-IN',
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onUnavailable: (msg) => {
        setIsSpeaking(false);
        setTtsMessage(msg);
      }
    });
    if (started) setIsSpeaking(true);
  };

  const progress = countReadyDocs(scheme, checkedDocs);
  const pct = progress.totalMandatory > 0
    ? Math.round((progress.readyMandatory / progress.totalMandatory) * 100)
    : 0;
  const applyLink = scheme.applyUrl && isSafeGovUrl(scheme.applyUrl)
    ? scheme.applyUrl
    : isSafeGovUrl(scheme.officialUrl)
    ? scheme.officialUrl
    : '';

  const handleShare = async () => {
    const shareText = `${scheme.name} — ${scheme.financialBenefitSummary}\nOfficial portal: ${scheme.officialUrl}\n(Shared via MYJPG Citizen Guide)`;
    try {
      if (navigator.share) {
        await navigator.share({ title: scheme.name, text: shareText, url: scheme.officialUrl });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        setCopiedMsg('Copied scheme link!');
        setTimeout(() => setCopiedMsg(''), 2000);
      }
    } catch {
      // ignore cancel
    }
  };

  const statusTone = (() => {
    const s = scheme.implementationStatus;
    if (s === 'Discontinued' || s === 'Applications Closed') {
      return isDarkMode ? 'bg-rose-500/20 text-rose-200 border-rose-400/30' : 'bg-rose-50 text-rose-700 border-rose-200';
    }
    if (s === 'Awaiting Implementation' || s === 'Announced' || s === 'Applications Opening Soon') {
      return isDarkMode ? 'bg-amber-500/20 text-amber-200 border-amber-400/30' : 'bg-amber-50 text-amber-800 border-amber-200';
    }
    if (s === 'Under Verification') {
      return isDarkMode ? 'bg-slate-600/40 text-slate-200 border-slate-500' : 'bg-slate-100 text-slate-700 border-slate-300';
    }
    return isDarkMode ? 'bg-sky-500/20 text-sky-200 border-sky-400/30' : 'bg-sky-50 text-sky-700 border-sky-200';
  })();

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, y: 36, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.98 }}
          transition={{ duration: 0.22 }}
          className={`w-full sm:max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden ${
            isDarkMode
              ? 'bg-[#0b1930] border-sky-500/30 text-slate-100'
              : 'bg-white border-sky-200 text-slate-900'
          }`}
        >
          {/* Header */}
          <div
            className={`px-5 py-4 border-b flex items-start justify-between gap-3 ${
              isDarkMode
                ? 'bg-gradient-to-r from-[#0e264a] via-[#0c2142] to-[#081730] border-sky-500/20'
                : 'bg-gradient-to-r from-sky-50 via-cyan-50 to-blue-50 border-sky-200/80'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md border ${
                  isDarkMode ? 'bg-blue-500/15 text-blue-200 border-blue-400/30' : 'bg-white text-blue-700 border-blue-200'
                }`}>
                  {scheme.kind}
                </span>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                  isDarkMode ? 'bg-slate-800 text-slate-200 border-slate-700' : 'bg-white text-slate-700 border-slate-200'
                }`}>
                  {scheme.level}
                </span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${statusTone}`}>
                  {scheme.implementationStatus}
                </span>
                {scheme.wbApplicability === 'unverified' && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md border bg-amber-100 text-amber-900 border-amber-300">
                    West Bengal applicability not yet verified
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold mt-2 leading-tight">{scheme.name}</h2>
              {scheme.bengaliName && (
                <p className={`text-xs font-medium mt-0.5 ${isDarkMode ? 'text-sky-200/80' : 'text-sky-700'}`}>
                  {scheme.bengaliName}
                </p>
              )}
              <p className="text-xs opacity-75 mt-1">{scheme.department}</p>
            </div>
            <button
              onClick={onClose}
              aria-label="Close scheme details"
              className={`p-2 rounded-xl shrink-0 transition ${
                isDarkMode ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-sky-100 text-slate-600'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Action Bar */}
          <div
            className={`px-5 py-2.5 border-b flex items-center gap-2 overflow-x-auto no-scrollbar ${
              isDarkMode ? 'bg-[#09162b] border-sky-500/15' : 'bg-sky-50/70 border-sky-100'
            }`}
          >
            <button
              onClick={() => onCheckEligibility(scheme)}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 text-white hover:bg-sky-500 transition"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Check My Eligibility
            </button>
            <button
              onClick={() => onToggleSave(scheme.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                isSaved
                  ? 'bg-cyan-600 text-white border-cyan-500'
                  : isDarkMode
                  ? 'bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-700'
                  : 'bg-white text-slate-700 border-sky-200 hover:bg-sky-50'
              }`}
            >
              {isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              {isSaved ? 'Saved' : 'Save Scheme'}
            </button>
            <button
              onClick={() => onSetReminder(scheme)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                isDarkMode
                  ? 'bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-700'
                  : 'bg-white text-slate-700 border-sky-200 hover:bg-sky-50'
              }`}
            >
              <Bell className="w-3.5 h-3.5" /> Set Reminder
            </button>
            <button
              onClick={handleShare}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                isDarkMode
                  ? 'bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-700'
                  : 'bg-white text-slate-700 border-sky-200 hover:bg-sky-50'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" /> {copiedMsg || 'Share'}
            </button>
            <button
              type="button"
              onClick={handleToggleBengaliAudio}
              aria-pressed={isSpeaking}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                isSpeaking
                  ? 'bg-[#0077B6] text-white border-[#0077B6]'
                  : isDarkMode
                  ? 'bg-[#009DDB]/15 text-[#22D3EE] border-[#22D3EE]/30 hover:bg-[#009DDB]/25'
                  : 'bg-sky-100/80 text-[#0077B6] border-sky-200 hover:bg-sky-200/80'
              }`}
            >
              {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {isSpeaking ? 'বন্ধ করুন' : 'বাংলায় শুনুন'}
            </button>
            <button
              onClick={() => onReportIssue(scheme)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                isDarkMode
                  ? 'bg-slate-800/80 text-amber-300 border-slate-700 hover:bg-slate-700'
                  : 'bg-white text-amber-700 border-amber-200 hover:bg-amber-50'
              }`}
            >
              <Flag className="w-3.5 h-3.5" /> Report Issue
            </button>
          </div>

          {ttsMessage && (
            <div
              role="status"
              className={`px-5 py-2 text-[11px] font-semibold border-b ${
                isDarkMode
                  ? 'bg-amber-500/10 border-amber-400/20 text-amber-200'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {ttsMessage}
            </div>
          )}

          {/* Scrollable Content */}
          <div className="overflow-y-auto px-5 py-4 space-y-4 text-sm">
            {/* Key benefit highlight */}
            <div
              className={`p-4 rounded-2xl border ${
                isDarkMode
                  ? 'bg-gradient-to-r from-sky-900/40 to-cyan-900/30 border-sky-400/30'
                  : 'bg-gradient-to-r from-sky-50 to-cyan-50 border-sky-200'
              }`}
            >
              <p className={`text-[11px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-sky-300' : 'text-sky-700'}`}>
                Financial / Core Benefit Summary
              </p>
              <p className="text-base font-extrabold mt-1">{scheme.financialBenefitSummary}</p>
              {scheme.statusNote && (
                <p className={`text-xs mt-1.5 flex items-start gap-1.5 ${isDarkMode ? 'text-amber-200' : 'text-amber-800'}`}>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {scheme.statusNote}
                </p>
              )}
              {scheme.previousNames && scheme.previousNames.length > 0 && (
                <p className="text-[11px] mt-1.5 opacity-80">
                  <strong>Previously known as / replaced:</strong> {scheme.previousNames.join(', ')}
                </p>
              )}
            </div>

            {/* WB Applicability */}
            <div
              className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs ${
                scheme.wbApplicability === 'applicable'
                  ? isDarkMode
                    ? 'bg-sky-500/10 border-sky-400/25 text-sky-100'
                    : 'bg-sky-50 border-sky-200 text-sky-900'
                  : isDarkMode
                  ? 'bg-amber-500/10 border-amber-400/30 text-amber-100'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">West Bengal & Jalpaiguri Applicability</p>
                <p className="mt-0.5 leading-relaxed">{scheme.wbApplicabilityNote}</p>
                <p className="mt-1 opacity-75">Coverage: {scheme.areaCoverage}</p>
              </div>
            </div>

            {/* Overview & Benefits */}
            <div className={`p-4 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-sky-500/15' : 'bg-white border-sky-200/80'}`}>
              <h3 className="font-bold text-sm flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-sky-500" /> Overview & Benefits
              </h3>
              <p className="text-xs leading-relaxed mt-1.5 opacity-90">{scheme.overview}</p>
              {scheme.benefits.length > 0 && (
                <ul className="mt-2.5 space-y-1.5">
                  {scheme.benefits.map((b, i) => (
                    <li key={i} className="text-xs flex items-start gap-2 leading-relaxed">
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 mt-0.5 shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Loan-Specific Details */}
            {scheme.loan && (
              <div className={`p-4 rounded-2xl border ${isDarkMode ? 'bg-indigo-950/35 border-indigo-400/30' : 'bg-indigo-50/70 border-indigo-200'}`}>
                <h3 className="font-bold text-sm flex items-center gap-1.5 text-indigo-700 dark:text-indigo-200">
                  <Landmark className="w-4 h-4" /> Government Loan Terms (Repayable Credit — Not a Grant)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3 text-xs">
                  <div className={`p-2.5 rounded-xl ${isDarkMode ? 'bg-slate-900/60' : 'bg-white'}`}>
                    <span className="opacity-70 block">Maximum Loan Amount</span>
                    <strong className="mt-0.5 block">{scheme.loan.maxAmountText}</strong>
                  </div>
                  <div className={`p-2.5 rounded-xl ${isDarkMode ? 'bg-slate-900/60' : 'bg-white'}`}>
                    <span className="opacity-70 block">Interest Rate</span>
                    <strong className="mt-0.5 block">{scheme.loan.interestRateText}</strong>
                  </div>
                  <div className={`p-2.5 rounded-xl ${isDarkMode ? 'bg-slate-900/60' : 'bg-white'}`}>
                    <span className="opacity-70 block">Collateral / Security</span>
                    <strong className="mt-0.5 block">{scheme.loan.collateralRequirement}</strong>
                  </div>
                  <div className={`p-2.5 rounded-xl ${isDarkMode ? 'bg-slate-900/60' : 'bg-white'}`}>
                    <span className="opacity-70 block">Repayment / Moratorium</span>
                    <strong className="mt-0.5 block">
                      {scheme.loan.repaymentPeriod || 'Per participating bank norms'}
                      {scheme.loan.moratoriumPeriod ? ` (${scheme.loan.moratoriumPeriod})` : ''}
                    </strong>
                  </div>
                </div>
                {scheme.loan.interestSubsidy && (
                  <p className="text-xs mt-2.5 leading-relaxed">
                    <strong>Interest Subsidy:</strong> {scheme.loan.interestSubsidy}
                  </p>
                )}
                <p className="text-[11px] mt-2 opacity-75">
                  Note: Final sanction, margin, and interest rates are determined by participating banks/lenders. MYJPG cannot guarantee loan approval.
                </p>
              </div>
            )}

            {/* Scholarship-Specific Details */}
            {scheme.scholarship && (
              <div className={`p-4 rounded-2xl border ${isDarkMode ? 'bg-cyan-950/30 border-cyan-400/25' : 'bg-cyan-50/70 border-cyan-200'}`}>
                <h3 className="font-bold text-sm text-cyan-800 dark:text-cyan-200">Scholarship Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5 text-xs">
                  <div><strong>Levels:</strong> {scheme.scholarship.levels.join(', ')}</div>
                  <div><strong>Basis:</strong> {scheme.scholarship.basis.join(', ')}</div>
                  {scheme.scholarship.minimumMarks && (
                    <div><strong>Min Marks:</strong> {scheme.scholarship.minimumMarks}</div>
                  )}
                  {scheme.scholarship.familyIncomeLimit && (
                    <div><strong>Income Limit:</strong> {scheme.scholarship.familyIncomeLimit}</div>
                  )}
                  {scheme.scholarship.openingDate && (
                    <div><strong>Opening Window:</strong> {scheme.scholarship.openingDate}</div>
                  )}
                  {scheme.scholarship.closingDate && (
                    <div><strong>Deadline:</strong> {scheme.scholarship.closingDate}</div>
                  )}
                </div>
                {scheme.scholarship.eligibleInstitutions && (
                  <p className="text-xs mt-2"><strong>Eligible Institutions:</strong> {scheme.scholarship.eligibleInstitutions}</p>
                )}
              </div>
            )}

            {/* Eligibility & Who Cannot Apply */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-sky-500/15' : 'bg-white border-sky-200/80'}`}>
                <h3 className="font-bold text-xs uppercase tracking-wide text-sky-600 dark:text-sky-300">
                  Who Can Apply
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {scheme.eligibilitySummary.map((e, i) => (
                    <li key={i} className="flex items-start gap-2 leading-relaxed">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0" />
                      <span>{e}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-rose-500/20' : 'bg-rose-50/40 border-rose-200/80'}`}>
                <h3 className="font-bold text-xs uppercase tracking-wide text-rose-700 dark:text-rose-300">
                  Who Cannot Apply / Exclusions
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {scheme.whoCannotApply.length > 0 ? (
                    scheme.whoCannotApply.map((e, i) => (
                      <li key={i} className="flex items-start gap-2 leading-relaxed">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                        <span>{e}</span>
                      </li>
                    ))
                  ) : (
                    <li className="opacity-75">Verify detailed exclusions on the official guidelines PDF.</li>
                  )}
                </ul>
              </div>
            </div>

            {/* Interactive Scheme-Specific Required Document Checklist */}
            <div className={`p-4 rounded-2xl border ${isDarkMode ? 'bg-slate-900/60 border-sky-500/25' : 'bg-sky-50/50 border-sky-200'}`}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-bold text-sm flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-sky-500" /> Required Documents Checklist
                </h3>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                  isDarkMode ? 'bg-sky-500/20 text-sky-200' : 'bg-white border border-sky-200 text-sky-800'
                }`}>
                  {progress.readyMandatory} of {progress.totalMandatory} required documents ready
                </span>
              </div>

              <div className={`w-full h-2 rounded-full overflow-hidden mt-2.5 ${isDarkMode ? 'bg-slate-800' : 'bg-sky-100'}`}>
                <div
                  className="h-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <p className="text-[11px] opacity-75 mt-2">
                Ticks stay on your device for readiness tracking only. Do NOT upload Aadhaar, PAN, marksheets, or bank passbooks to MYJPG.
              </p>

              <div className="mt-3 space-y-2">
                {scheme.requiredDocuments.map((d, idx) => {
                  const key = d.docId || d.label;
                  const checked = checkedDocs.includes(key);
                  const guide = getDocumentGuideById(d.docId);
                  const badge = REQ_BADGE[d.requirementClass] || REQ_BADGE.Mandatory;

                  return (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition ${
                        checked
                          ? isDarkMode
                            ? 'bg-sky-500/15 border-sky-400/40'
                            : 'bg-white border-sky-300 shadow-xs'
                          : isDarkMode
                          ? 'bg-slate-900/70 border-slate-800'
                          : 'bg-white/90 border-sky-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleDoc(scheme.id, key)}
                        className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 opacity-50 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`text-xs font-bold ${checked ? 'line-through opacity-75' : ''}`}>
                              {d.label}
                            </span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${isDarkMode ? badge.dark : badge.light}`}>
                              {d.requirementClass}
                            </span>
                          </div>
                          {d.note && <p className="text-[11px] opacity-75 mt-0.5">{d.note}</p>}
                        </div>
                      </button>

                      {guide && (
                        <button
                          type="button"
                          onClick={() => onOpenDocumentGuide(guide)}
                          className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition ${
                            isDarkMode
                              ? 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-200'
                              : 'bg-sky-100 hover:bg-sky-200 text-sky-800'
                          }`}
                        >
                          <HelpCircle className="w-3 h-3" /> How to Get This Document
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Application Steps & Timelines */}
            <div className={`p-4 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-sky-500/15' : 'bg-white border-sky-200/80'}`}>
              <h3 className="font-bold text-sm flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-sky-500" /> Step-by-Step Application Procedure
              </h3>
              <ol className="mt-2.5 space-y-2 text-xs">
                {scheme.applicationSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                    <span className="w-5 h-5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              {scheme.renewalProcedure && (
                <p className="text-xs mt-3 pt-2.5 border-t border-sky-200/40">
                  <strong>Renewal:</strong> {scheme.renewalProcedure}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-3 text-[11px] opacity-80">
                <span><strong>Fee:</strong> {scheme.applicationFee}</span>
                {scheme.openingDate && <span><strong>Opens:</strong> {scheme.openingDate}</span>}
                {scheme.closingDate && <span><strong>Deadline:</strong> {scheme.closingDate}</span>}
                {scheme.helpline && <span><strong>Helpline:</strong> {scheme.helpline}</span>}
              </div>
              {scheme.jalpaiguriOffice && (
                <p className="text-[11px] mt-1.5 opacity-80">
                  <strong>Jalpaiguri Local Support:</strong> {scheme.jalpaiguriOffice}
                </p>
              )}
            </div>

            {/* Source References */}
            <div className="text-[11px] opacity-70 space-y-1">
              <p><strong>Last verified:</strong> {scheme.lastVerified}</p>
              {scheme.sourceReferences.length > 0 && (
                <p><strong>Sources:</strong> {scheme.sourceReferences.join(' · ')}</p>
              )}
              <p>
                Independent guide disclaimer: MYJPG never submits government applications on your behalf. Always review final terms on the official government website.
              </p>
            </div>
          </div>

          {/* Sticky Footer */}
          <div
            className={`px-5 py-3.5 border-t flex items-center justify-between gap-2 flex-wrap ${
              isDarkMode ? 'border-sky-500/20 bg-[#081326]' : 'border-sky-100 bg-sky-50/70'
            }`}
          >
            <div className="flex items-center gap-2">
              <button
                onClick={onClose}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
                  isDarkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-white border-sky-200 text-slate-700 hover:bg-sky-50'
                }`}
              >
                Close
              </button>
              {scheme.guidelinesUrl && isSafeGovUrl(scheme.guidelinesUrl) && (
                <button
                  onClick={() => onOpenExternal(scheme.guidelinesUrl!, `${scheme.name} Guidelines`)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                    isDarkMode
                      ? 'bg-slate-800 border-sky-500/30 text-sky-200 hover:bg-slate-700'
                      : 'bg-white border-sky-200 text-sky-700 hover:bg-sky-50'
                  }`}
                >
                  Guidelines <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {applyLink && (
              <button
                onClick={() => onOpenExternal(applyLink, scheme.name)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-sky-500 via-blue-500 to-cyan-500 text-white shadow-md hover:brightness-105 transition"
              >
                Apply on Official Website <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
