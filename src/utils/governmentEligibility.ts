import { GovernmentService } from '../data/governmentServices';
import {
  EligibilityResult,
  EligibilityUserInput,
  EligibilityVerdict,
  EnhancedGovScheme,
  GovNotificationPrefs,
  GovernmentSectionId
} from '../types/government';

// Income range upper-bound helpers (INR/year)
const INCOME_UPPER_BOUND: Record<NonNullable<EligibilityUserInput['annualIncomeRange']>, number | undefined> = {
  '': undefined,
  under_1l: 100_000,
  '1l_2.5l': 250_000,
  '2.5l_4.5l': 450_000,
  '4.5l_8l': 800_000,
  above_8l: 99_999_999
};

/**
 * Strictly deterministic, rule-based eligibility checker.
 * Never invents eligibility rules and never asks AI to decide entitlement.
 */
export function evaluateSchemeEligibility(
  scheme: EnhancedGovScheme,
  input: EligibilityUserInput
): EligibilityResult {
  const rules = scheme.eligibilityRules || {};
  const matchedReasons: string[] = [];
  const unmatchedReasons: string[] = [];
  const missingInfo: string[] = [];

  if (scheme.wbApplicability === 'unverified') {
    return {
      scheme,
      verdict: 'Applicability Not Verified',
      matchedReasons: [],
      unmatchedReasons: [],
      missingInfo: ['West Bengal applicability is not yet verified for this scheme. Confirm on the official portal.']
    };
  }

  if (scheme.wbApplicability === 'not_applicable') {
    return {
      scheme,
      verdict: 'Not Eligible Based on Provided Information',
      matchedReasons: [],
      unmatchedReasons: [scheme.wbApplicabilityNote || 'Not applicable in West Bengal.'],
      missingInfo: []
    };
  }

  // Age check
  if (rules.minAge !== undefined || rules.maxAge !== undefined) {
    if (input.age === undefined || Number.isNaN(input.age) || input.age <= 0) {
      missingInfo.push('Age');
    } else {
      if (rules.minAge !== undefined && input.age < rules.minAge) {
        unmatchedReasons.push(`Minimum age required is ${rules.minAge} (you entered ${input.age}).`);
      } else if (rules.maxAge !== undefined && input.age > rules.maxAge) {
        unmatchedReasons.push(`Maximum age limit is ${rules.maxAge} (you entered ${input.age}).`);
      } else {
        matchedReasons.push(`Age ${input.age} is within the eligible range.`);
      }
    }
  }

  // Gender check
  if (rules.gender && rules.gender !== 'Any') {
    if (!input.gender) {
      missingInfo.push('Gender');
    } else if (input.gender !== rules.gender) {
      unmatchedReasons.push(`Restricted to ${rules.gender} applicants.`);
    } else {
      matchedReasons.push(`Matches gender criterion (${rules.gender}).`);
    }
  }

  // Domicile check
  if (rules.wbDomicileRequired) {
    if (input.isWbDomicile === undefined) {
      missingInfo.push('West Bengal permanent residence / domicile');
    } else if (!input.isWbDomicile) {
      unmatchedReasons.push('Requires West Bengal permanent residence / domicile.');
    } else {
      matchedReasons.push('West Bengal resident / domicile criterion met.');
    }
  }

  // Residence type check (urban vs rural)
  if (rules.residenceTypes && rules.residenceTypes.length > 0 && !rules.residenceTypes.includes('Both')) {
    if (!input.residenceType) {
      missingInfo.push('Residence area (Urban Municipal / Rural)');
    } else if (!rules.residenceTypes.includes(input.residenceType)) {
      unmatchedReasons.push(`Applicable mainly for ${rules.residenceTypes.join(' / ')} residents.`);
    } else {
      matchedReasons.push(`Matches ${input.residenceType} coverage.`);
    }
  }

  // Student status
  if (rules.studentOnly) {
    if (input.isStudent === undefined && input.employmentStatus !== 'Student') {
      missingInfo.push('Current student status');
    } else if (input.isStudent === false && input.employmentStatus !== 'Student') {
      unmatchedReasons.push('Requires active student enrolment.');
    } else {
      matchedReasons.push('Active student status matches.');
    }
  }

  // Education level
  if (rules.educationLevels && rules.educationLevels.length > 0) {
    if (!input.educationLevel) {
      missingInfo.push('Current education level');
    } else if (!rules.educationLevels.includes(input.educationLevel)) {
      unmatchedReasons.push(`Targets levels: ${rules.educationLevels.join(', ')}.`);
    } else {
      matchedReasons.push(`Education level (${input.educationLevel}) matches.`);
    }
  }

  // Minimum marks
  if (rules.minMarksPercent !== undefined) {
    if (input.marksPercent === undefined || Number.isNaN(input.marksPercent)) {
      missingInfo.push(`Last qualifying marks % (minimum ${rules.minMarksPercent}%)`);
    } else if (input.marksPercent < rules.minMarksPercent) {
      unmatchedReasons.push(`Requires at least ${rules.minMarksPercent}% marks (entered ${input.marksPercent}%).`);
    } else {
      matchedReasons.push(`Marks ${input.marksPercent}% meets minimum ${rules.minMarksPercent}%.`);
    }
  }

  // Employment status
  if (rules.employmentStatuses && rules.employmentStatuses.length > 0) {
    if (!input.employmentStatus) {
      missingInfo.push('Employment / occupation status');
    } else if (!rules.employmentStatuses.includes(input.employmentStatus)) {
      unmatchedReasons.push(`Intended for: ${rules.employmentStatuses.join(', ')}.`);
    } else {
      matchedReasons.push(`Matches employment/occupation status (${input.employmentStatus}).`);
    }
  }

  // Farmer / Business owner
  if (rules.farmerOnly) {
    if (input.isFarmer === undefined && input.employmentStatus !== 'Farmer') {
      missingInfo.push('Farmer / landholder status');
    } else if (input.isFarmer === false && input.employmentStatus !== 'Farmer') {
      unmatchedReasons.push('Restricted to eligible farmer / agricultural families.');
    } else {
      matchedReasons.push('Farmer criterion matched.');
    }
  }

  if (rules.businessOwnerOnly) {
    if (input.isBusinessOwner === undefined && input.employmentStatus !== 'Self-Employed') {
      missingInfo.push('Business / entrepreneur status');
    } else if (input.isBusinessOwner === false && input.employmentStatus !== 'Self-Employed') {
      unmatchedReasons.push('Intended for entrepreneurs / self-employed / MSME applicants.');
    } else {
      matchedReasons.push('Business / self-employment criterion matched.');
    }
  }

  // Income check
  if (rules.maxAnnualIncomeInr !== undefined) {
    if (!input.annualIncomeRange) {
      missingInfo.push('Approximate annual family income');
    } else {
      const approxMax = INCOME_UPPER_BOUND[input.annualIncomeRange];
      if (approxMax && approxMax > rules.maxAnnualIncomeInr) {
        unmatchedReasons.push(
          `Reported income band may exceed the scheme ceiling (₹${rules.maxAnnualIncomeInr.toLocaleString('en-IN')}/yr).`
        );
      } else {
        matchedReasons.push('Income range appears within the scheme ceiling.');
      }
    }
  }

  // Optional sensitive attributes (only evaluated with explicit consent)
  if (rules.minorityOnly) {
    if (!input.consentSensitive || input.isMinority === undefined) {
      missingInfo.push('Minority community status (optional sensitive field)');
    } else if (!input.isMinority) {
      unmatchedReasons.push('Reserved for notified minority community applicants.');
    } else {
      matchedReasons.push('Minority community criterion matched.');
    }
  }

  if (rules.scStObcOnly) {
    if (!input.consentSensitive || input.isScStObc === undefined) {
      missingInfo.push('SC/ST/OBC category status (optional sensitive field)');
    } else if (!input.isScStObc) {
      unmatchedReasons.push('Restricted to eligible SC / ST / OBC applicants.');
    } else {
      matchedReasons.push('SC/ST/OBC category criterion matched.');
    }
  }

  if (rules.disabilityOnly) {
    if (!input.consentSensitive || input.hasDisability === undefined) {
      missingInfo.push('Disability certification status (optional sensitive field)');
    } else if (!input.hasDisability) {
      unmatchedReasons.push('Restricted to certified Persons with Disabilities (PwD).');
    } else {
      matchedReasons.push('PwD criterion matched.');
    }
  }

  if (rules.unmarriedOnly) {
    if (!input.consentSensitive || input.isUnmarried === undefined) {
      missingInfo.push('Marital status (optional sensitive field)');
    } else if (!input.isUnmarried) {
      unmatchedReasons.push('Restricted to unmarried applicants.');
    } else {
      matchedReasons.push('Unmarried status criterion matched.');
    }
  }

  let verdict: EligibilityVerdict;
  if (unmatchedReasons.length > 0) {
    verdict = 'Not Eligible Based on Provided Information';
  } else if (missingInfo.length > 0) {
    verdict = 'Additional Information Required';
  } else {
    verdict = 'Potentially Eligible';
  }

  return {
    scheme,
    verdict,
    matchedReasons,
    unmatchedReasons,
    missingInfo
  };
}

/**
 * Map every existing service from the 132-service catalog into one or more upgraded section IDs
 * without modifying or dropping any original entry.
 */
export function classifyServiceSections(service: GovernmentService): GovernmentSectionId[] {
  const cat = String(service.category || '').toUpperCase();
  const hay = `${service.name} ${service.shortDesc} ${service.department}`.toLowerCase();
  const out = new Set<GovernmentSectionId>(['services']);

  if (cat === 'CERTIFICATES') out.add('documents');
  if (cat === 'IDENTITY & KYC') out.add('documents');
  if (cat === 'EDUCATION') out.add('education');
  if (cat === 'SCHOLARSHIPS' || hay.includes('scholarship')) out.add('scholarships');
  if (cat === 'HEALTH') out.add('healthcare');
  if (cat === 'JOBS & EMPLOYMENT' || hay.includes('employment') || hay.includes('career') || hay.includes('ncs')) {
    out.add('employment');
  }
  if (cat === 'JOBS & EMPLOYMENT' && (hay.includes('psc') || hay.includes('ssc') || hay.includes('upsc') || hay.includes('recruit') || hay.includes('rrb') || hay.includes('wbp'))) {
    out.add('recruitment');
  }
  if (cat === 'SOCIAL WELFARE' || cat === 'WOMEN & CHILD') out.add('women-child');
  if (hay.includes('senior') || hay.includes('old age') || hay.includes('pension') || hay.includes('epfo') || hay.includes('nps')) {
    out.add('senior-citizens');
    out.add('pension-insurance');
  }
  if (cat === 'AGRICULTURE' || hay.includes('kisan') || hay.includes('krishak') || hay.includes('soil') || hay.includes('crop')) {
    out.add('agriculture');
  }
  if (cat === 'HOUSING' || hay.includes('housing') || hay.includes('pmay') || hay.includes('banglar bari') || hay.includes('solar')) {
    out.add('housing');
  }
  if (cat === 'BUSINESS' || cat === 'TAX & FINANCE' || hay.includes('gst') || hay.includes('udyam') || hay.includes('msme') || hay.includes('fssai') || hay.includes('trade licence')) {
    out.add('business');
  }
  if (cat === 'TAX & FINANCE' || hay.includes('income tax') || hay.includes('pan') || hay.includes('bank') || hay.includes('insurance') || hay.includes('pmjjby') || hay.includes('pmsby')) {
    out.add('tax-finance');
  }
  if (cat === 'RATION & FOOD' || hay.includes('ration') || hay.includes('khadya') || hay.includes('pds')) {
    out.add('food-ration');
  }
  if (cat === 'TRANSPORT' || hay.includes('parivahan') || hay.includes('sarathi') || hay.includes('driving') || hay.includes('vehicle') || hay.includes('puc') || hay.includes('rto')) {
    out.add('transport');
  }
  if (cat === 'LAND & PROPERTY' || hay.includes('land') || hay.includes('khatian') || hay.includes('mutation') || hay.includes('banglarbhumi') || hay.includes('deed')) {
    out.add('land-property');
  }
  if (cat === 'MUNICIPAL' || hay.includes('municipality') || hay.includes('holding tax') || hay.includes('water') || hay.includes('bsk')) {
    out.add('municipal');
  }
  if (hay.includes('disability') || hay.includes('udid') || hay.includes('manabik') || hay.includes('pw')) {
    out.add('disability');
  }
  if (hay.includes('loan') || hay.includes('credit card') || hay.includes('mudra') || hay.includes('svanidhi')) {
    out.add('loans');
  }
  if (hay.includes('recruit') || hay.includes('wbpsc') || hay.includes('ssc') || hay.includes('upsc') || hay.includes('police recruit') || hay.includes('railway')) {
    out.add('recruitment');
  }

  return Array.from(out);
}

// LocalStorage keys for citizen workspace (no sensitive uploads ever stored)
const SAVED_SCHEMES_KEY = 'myjpg_gov_saved_schemes';
const CHECKLISTS_KEY = 'myjpg_gov_doc_checklists';
const DEADLINES_KEY = 'myjpg_gov_deadlines';
const NOTIF_PREFS_KEY = 'myjpg_gov_notif_prefs';

export function loadSavedSchemeIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_SCHEMES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSavedSchemeIds(ids: string[]): void {
  try {
    localStorage.setItem(SAVED_SCHEMES_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage errors
  }
}

export function loadDocChecklists(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(CHECKLISTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveDocChecklists(map: Record<string, string[]>): void {
  try {
    localStorage.setItem(CHECKLISTS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export interface SavedDeadlineReminder {
  schemeId: string;
  schemeName: string;
  closingDate: string;
  officialUrl: string;
  savedAt: string;
}

export function loadDeadlineReminders(): SavedDeadlineReminder[] {
  try {
    const raw = localStorage.getItem(DEADLINES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveDeadlineReminders(list: SavedDeadlineReminder[]): void {
  try {
    localStorage.setItem(DEADLINES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function loadGovNotificationPrefs(): GovNotificationPrefs {
  try {
    const raw = localStorage.getItem(NOTIF_PREFS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {
    enabled: false,
    categories: ['Newly Launched', 'Scholarship', 'Loan', 'Deadline Extended', 'Recruitment']
  };
}

export function saveGovNotificationPrefs(prefs: GovNotificationPrefs): void {
  try {
    localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function countReadyDocs(scheme: EnhancedGovScheme, checkedDocKeys: string[]) {
  const mandatory = scheme.requiredDocuments.filter((d) => d.requirementClass === 'Mandatory');
  const checkedSet = new Set(checkedDocKeys);
  const readyMandatory = mandatory.filter((d) => checkedSet.has(d.docId || d.label)).length;
  const readyAll = scheme.requiredDocuments.filter((d) => checkedSet.has(d.docId || d.label)).length;
  return {
    readyMandatory,
    totalMandatory: mandatory.length,
    readyAll,
    totalAll: scheme.requiredDocuments.length
  };
}
