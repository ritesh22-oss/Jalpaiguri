import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  XCircle,
  Sparkles,
  RotateCcw,
  ChevronRight
} from 'lucide-react';
import {
  EligibilityResult,
  EligibilityUserInput,
  EligibilityVerdict,
  EnhancedGovScheme
} from '../../types/government';
import { evaluateSchemeEligibility } from '../../utils/governmentEligibility';

interface EligibilityCheckerPanelProps {
  schemes: EnhancedGovScheme[];
  isDarkMode: boolean;
  onSelectScheme: (scheme: EnhancedGovScheme) => void;
  focusScheme?: EnhancedGovScheme | null;
  onClearFocus?: () => void;
}

const VERDICT_META: Record<
  EligibilityVerdict,
  { icon: React.ReactNode; light: string; dark: string; label: string }
> = {
  'Potentially Eligible': {
    icon: <CheckCircle2 className="w-4 h-4 text-sky-600 dark:text-sky-300" />,
    light: 'bg-sky-50 border-sky-200 text-sky-800',
    dark: 'bg-sky-500/15 border-sky-400/35 text-sky-200',
    label: 'Potentially Eligible'
  },
  'Additional Information Required': {
    icon: <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-300" />,
    light: 'bg-amber-50 border-amber-200 text-amber-800',
    dark: 'bg-amber-500/15 border-amber-400/35 text-amber-200',
    label: 'Additional Information Required'
  },
  'Not Eligible Based on Provided Information': {
    icon: <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-300" />,
    light: 'bg-rose-50 border-rose-200 text-rose-800',
    dark: 'bg-rose-500/15 border-rose-400/35 text-rose-200',
    label: 'Not Eligible Based on Provided Information'
  },
  'Applicability Not Verified': {
    icon: <AlertCircle className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
    light: 'bg-slate-100 border-slate-300 text-slate-700',
    dark: 'bg-slate-800 border-slate-600 text-slate-200',
    label: 'Applicability Not Verified'
  }
};

const INITIAL_INPUT: EligibilityUserInput = {
  age: undefined,
  gender: '',
  isStudent: undefined,
  educationLevel: '',
  employmentStatus: '',
  annualIncomeRange: '',
  residenceType: 'Urban Municipal',
  isWbDomicile: true,
  isFarmer: false,
  isBusinessOwner: false,
  consentSensitive: false,
  isMinority: undefined,
  isScStObc: undefined,
  hasDisability: undefined,
  isUnmarried: undefined,
  marksPercent: undefined
};

export const EligibilityCheckerPanel: React.FC<EligibilityCheckerPanelProps> = ({
  schemes,
  isDarkMode,
  onSelectScheme,
  focusScheme,
  onClearFocus
}) => {
  const [input, setInput] = useState<EligibilityUserInput>(INITIAL_INPUT);
  const [hasChecked, setHasChecked] = useState(false);

  const results: EligibilityResult[] = useMemo(() => {
    const pool = focusScheme ? [focusScheme] : schemes;
    return pool
      .map((s) => evaluateSchemeEligibility(s, input))
      .sort((a, b) => {
        const rank: Record<EligibilityVerdict, number> = {
          'Potentially Eligible': 0,
          'Additional Information Required': 1,
          'Applicability Not Verified': 2,
          'Not Eligible Based on Provided Information': 3
        };
        return rank[a.verdict] - rank[b.verdict];
      });
  }, [schemes, focusScheme, input]);

  const counts = useMemo(() => {
    return {
      eligible: results.filter((r) => r.verdict === 'Potentially Eligible').length,
      moreInfo: results.filter((r) => r.verdict === 'Additional Information Required').length,
      unverified: results.filter((r) => r.verdict === 'Applicability Not Verified').length,
      ineligible: results.filter((r) => r.verdict === 'Not Eligible Based on Provided Information').length
    };
  }, [results]);

  const fieldCls = `w-full rounded-xl px-3 py-2 text-xs font-medium border focus:outline-none focus:ring-2 focus:ring-sky-400 ${
    isDarkMode
      ? 'bg-slate-900/80 border-sky-500/25 text-slate-100'
      : 'bg-white border-sky-200 text-slate-900'
  }`;

  return (
    <div className="space-y-4">
      <div
        className={`rounded-3xl p-4 sm:p-5 border shadow-sm ${
          isDarkMode
            ? 'bg-[#0d1f3a]/90 border-sky-500/25'
            : 'bg-gradient-to-br from-white via-sky-50/70 to-cyan-50/60 border-sky-200'
        }`}
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-sky-500" />
              {focusScheme ? `Eligibility Check: ${focusScheme.name}` : 'Find Schemes for Me'}
            </h2>
            <p className="text-xs opacity-75 mt-1 leading-relaxed max-w-2xl">
              Deterministic rule-based checker using verified scheme criteria. All inputs stay strictly on your device and are optional. Always confirm final eligibility on the official government portal.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {focusScheme && onClearFocus && (
              <button
                onClick={onClearFocus}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  isDarkMode ? 'border-sky-500/30 text-sky-200 hover:bg-sky-500/15' : 'border-sky-200 text-sky-700 bg-white'
                }`}
              >
                Check All Schemes
              </button>
            )}
            <button
              onClick={() => {
                setInput(INITIAL_INPUT);
                setHasChecked(false);
              }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                isDarkMode ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-sky-200 text-slate-600 bg-white'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          <label className="block">
            <span className="text-[11px] font-bold opacity-80 mb-1 block">Age (years)</span>
            <input
              type="number"
              min={1}
              max={110}
              placeholder="e.g. 22"
              value={input.age ?? ''}
              onChange={(e) => setInput((p) => ({ ...p, age: e.target.value ? Number(e.target.value) : undefined }))}
              className={fieldCls}
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-bold opacity-80 mb-1 block">Gender</span>
            <select
              value={input.gender || ''}
              onChange={(e) => setInput((p) => ({ ...p, gender: e.target.value as any }))}
              className={fieldCls}
            >
              <option value="">Prefer not to say</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-bold opacity-80 mb-1 block">Employment / Role</span>
            <select
              value={input.employmentStatus || ''}
              onChange={(e) =>
                setInput((p) => ({
                  ...p,
                  employmentStatus: e.target.value as any,
                  isStudent: e.target.value === 'Student' ? true : p.isStudent,
                  isFarmer: e.target.value === 'Farmer' ? true : p.isFarmer,
                  isBusinessOwner: e.target.value === 'Self-Employed' ? true : p.isBusinessOwner
                }))
              }
              className={fieldCls}
            >
              <option value="">Select role</option>
              <option value="Student">Student</option>
              <option value="Unemployed">Unemployed Youth</option>
              <option value="Salaried">Salaried</option>
              <option value="Self-Employed">Self-Employed / Business</option>
              <option value="Farmer">Farmer</option>
              <option value="Informal Worker">Informal / Artisan Worker</option>
              <option value="Homemaker">Homemaker</option>
              <option value="Retired">Retired / Senior</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-bold opacity-80 mb-1 block">Annual Family Income</span>
            <select
              value={input.annualIncomeRange || ''}
              onChange={(e) => setInput((p) => ({ ...p, annualIncomeRange: e.target.value as any }))}
              className={fieldCls}
            >
              <option value="">Select range</option>
              <option value="under_1l">Under ₹1 lakh</option>
              <option value="1l_2.5l">₹1 lakh – ₹2.5 lakh</option>
              <option value="2.5l_4.5l">₹2.5 lakh – ₹4.5 lakh</option>
              <option value="4.5l_8l">₹4.5 lakh – ₹8 lakh</option>
              <option value="above_8l">Above ₹8 lakh</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-bold opacity-80 mb-1 block">Education Level</span>
            <select
              value={input.educationLevel || ''}
              onChange={(e) => setInput((p) => ({ ...p, educationLevel: e.target.value as any }))}
              className={fieldCls}
            >
              <option value="">Select level (optional)</option>
              <option value="Class 1-10">Class 1–10</option>
              <option value="Class 11-12">Class 11–12</option>
              <option value="Diploma">Diploma / ITI</option>
              <option value="UG">Undergraduate (UG)</option>
              <option value="PG">Postgraduate (PG)</option>
              <option value="Engineering">Engineering</option>
              <option value="Medical">Medical</option>
              <option value="Research">Research / PhD</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-bold opacity-80 mb-1 block">Last Qualifying Marks (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              placeholder="e.g. 68"
              value={input.marksPercent ?? ''}
              onChange={(e) =>
                setInput((p) => ({ ...p, marksPercent: e.target.value ? Number(e.target.value) : undefined }))
              }
              className={fieldCls}
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-bold opacity-80 mb-1 block">Area Type</span>
            <select
              value={input.residenceType || ''}
              onChange={(e) => setInput((p) => ({ ...p, residenceType: e.target.value as any }))}
              className={fieldCls}
            >
              <option value="Urban Municipal">Urban Municipal (Jalpaiguri Town)</option>
              <option value="Rural">Rural (Block / Gram Panchayat)</option>
            </select>
          </label>

          <div className="flex flex-col justify-end gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(input.isWbDomicile)}
                onChange={(e) => setInput((p) => ({ ...p, isWbDomicile: e.target.checked }))}
                className="rounded border-sky-300 text-sky-600 focus:ring-sky-500"
              />
              West Bengal permanent resident
            </label>
            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(input.isFarmer)}
                  onChange={(e) => setInput((p) => ({ ...p, isFarmer: e.target.checked }))}
                  className="rounded border-sky-300 text-sky-600"
                />
                Farmer
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(input.isBusinessOwner)}
                  onChange={(e) => setInput((p) => ({ ...p, isBusinessOwner: e.target.checked }))}
                  className="rounded border-sky-300 text-sky-600"
                />
                Business / Artisan
              </label>
            </div>
          </div>
        </div>

        {/* Optional Sensitive Fields gated by explicit consent */}
        <div
          className={`mt-4 p-3.5 rounded-2xl border ${
            isDarkMode ? 'bg-slate-900/60 border-sky-500/20' : 'bg-white border-sky-200/80'
          }`}
        >
          <label className="inline-flex items-start gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(input.consentSensitive)}
              onChange={(e) => setInput((p) => ({ ...p, consentSensitive: e.target.checked }))}
              className="mt-0.5 rounded border-sky-300 text-sky-600"
            />
            <span>
              I voluntarily choose to include optional sensitive criteria (community category, disability, marital status) strictly inside my browser to refine scheme matching.
            </span>
          </label>

          {input.consentSensitive && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-3 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(input.isMinority)}
                  onChange={(e) => setInput((p) => ({ ...p, isMinority: e.target.checked }))}
                  className="rounded border-sky-300 text-sky-600"
                />
                Notified Minority Community
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(input.isScStObc)}
                  onChange={(e) => setInput((p) => ({ ...p, isScStObc: e.target.checked }))}
                  className="rounded border-sky-300 text-sky-600"
                />
                SC / ST / OBC Certified
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(input.hasDisability)}
                  onChange={(e) => setInput((p) => ({ ...p, hasDisability: e.target.checked }))}
                  className="rounded border-sky-300 text-sky-600"
                />
                Person with Disability (PwD)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(input.isUnmarried)}
                  onChange={(e) => setInput((p) => ({ ...p, isUnmarried: e.target.checked }))}
                  className="rounded border-sky-300 text-sky-600"
                />
                Unmarried
              </label>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
          <button
            onClick={() => setHasChecked(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-sky-500 via-blue-500 to-cyan-500 text-white shadow-md hover:brightness-105 transition"
          >
            <ShieldCheck className="w-4 h-4" /> Match Schemes Now
          </button>

          <div className="flex items-center gap-2 flex-wrap text-[11px] font-bold">
            <span className={`px-2.5 py-1 rounded-full border ${isDarkMode ? VERDICT_META['Potentially Eligible'].dark : VERDICT_META['Potentially Eligible'].light}`}>
              {counts.eligible} Potentially Eligible
            </span>
            <span className={`px-2.5 py-1 rounded-full border ${isDarkMode ? VERDICT_META['Additional Information Required'].dark : VERDICT_META['Additional Information Required'].light}`}>
              {counts.moreInfo} Need More Info
            </span>
            <span className={`px-2.5 py-1 rounded-full border ${isDarkMode ? VERDICT_META['Not Eligible Based on Provided Information'].dark : VERDICT_META['Not Eligible Based on Provided Information'].light}`}>
              {counts.ineligible} Not Matched
            </span>
          </div>
        </div>
      </div>

      {/* Results list */}
      {(hasChecked || focusScheme) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {results.map(({ scheme, verdict, matchedReasons, unmatchedReasons, missingInfo }) => {
            const meta = VERDICT_META[verdict];
            return (
              <div
                key={scheme.id}
                onClick={() => onSelectScheme(scheme)}
                className={`p-4 rounded-2xl border cursor-pointer transition hover:-translate-y-0.5 hover:shadow-md ${
                  isDarkMode
                    ? 'bg-[#0d1f3a]/90 border-sky-500/20 hover:border-sky-400/50'
                    : 'bg-white border-sky-200 hover:border-sky-400'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border ${isDarkMode ? meta.dark : meta.light}`}>
                    {meta.icon} {meta.label}
                  </span>
                  <ChevronRight className="w-4 h-4 opacity-50 shrink-0 mt-0.5" />
                </div>
                <h3 className="font-extrabold text-sm mt-2 leading-snug">{scheme.name}</h3>
                <p className="text-xs text-sky-600 dark:text-sky-300 font-semibold mt-0.5">
                  {scheme.financialBenefitSummary}
                </p>

                {matchedReasons.length > 0 && (
                  <p className="text-[11px] mt-2 text-sky-700 dark:text-sky-200 leading-relaxed">
                    <strong>Matched:</strong> {matchedReasons.slice(0, 2).join(' · ')}
                  </p>
                )}
                {missingInfo.length > 0 && (
                  <p className="text-[11px] mt-1 text-amber-700 dark:text-amber-200 leading-relaxed">
                    <strong>Missing:</strong> {missingInfo.slice(0, 2).join(' · ')}
                  </p>
                )}
                {unmatchedReasons.length > 0 && (
                  <p className="text-[11px] mt-1 text-rose-700 dark:text-rose-200 leading-relaxed">
                    <strong>Reason:</strong> {unmatchedReasons[0]}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
