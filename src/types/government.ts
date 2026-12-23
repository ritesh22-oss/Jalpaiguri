// Types for MYJPG Complete Government Schemes, Scholarships, Loans, Documents & Citizen Services Portal

export type GovernmentKind = 'scheme' | 'scholarship' | 'loan';

export type GovernmentLevel = 'Central Government' | 'West Bengal Government' | 'Jalpaiguri District' | 'Municipal';

export type GovernmentSectionId =
  | 'overview'
  | 'services'
  | 'schemes'
  | 'scholarships'
  | 'loans'
  | 'education'
  | 'healthcare'
  | 'documents'
  | 'employment'
  | 'women-child'
  | 'senior-citizens'
  | 'agriculture'
  | 'housing'
  | 'business'
  | 'pension-insurance'
  | 'disability'
  | 'food-ration'
  | 'tax-finance'
  | 'transport'
  | 'land-property'
  | 'municipal'
  | 'electricity'
  | 'bsk'
  | 'recruitment'
  | 'websites'
  | 'newly-launched'
  | 'deadlines'
  | 'eligibility'
  | 'saved'
  | 'my-apps';

export type ImplementationStatus =
  | 'Announced'
  | 'Awaiting Implementation'
  | 'Applications Opening Soon'
  | 'Applications Open'
  | 'Applications Closed'
  | 'Discontinued'
  | 'Under Verification'
  | 'Ongoing';

export type WbApplicabilityStatus =
  | 'applicable'
  | 'applicable_conditional'
  | 'not_applicable'
  | 'unverified';

export type DocRequirementClass =
  | 'Mandatory'
  | 'Conditional'
  | 'Optional'
  | 'Renewal Only'
  | 'Category Specific';

export interface SchemeRequiredDoc {
  docId?: string;
  label: string;
  requirementClass: DocRequirementClass;
  note?: string;
}

export interface SchemeEligibilityRules {
  minAge?: number;
  maxAge?: number;
  gender?: 'Female' | 'Male' | 'Any';
  studentOnly?: boolean;
  educationLevels?: Array<'Class 1-10' | 'Class 11-12' | 'Diploma' | 'UG' | 'PG' | 'Engineering' | 'Medical' | 'Research'>;
  employmentStatuses?: Array<'Student' | 'Unemployed' | 'Salaried' | 'Self-Employed' | 'Farmer' | 'Retired' | 'Informal Worker' | 'Homemaker'>;
  maxAnnualIncomeInr?: number;
  minAnnualIncomeInr?: number;
  residenceTypes?: Array<'Urban Municipal' | 'Rural' | 'Both'>;
  wbDomicileRequired?: boolean;
  farmerOnly?: boolean;
  businessOwnerOnly?: boolean;
  minorityOnly?: boolean;
  scStObcOnly?: boolean;
  disabilityOnly?: boolean;
  unmarriedOnly?: boolean;
  minMarksPercent?: number;
}

export interface ScholarshipDetails {
  amountText: string;
  levels: Array<'Class 1-10' | 'Class 11-12' | 'UG' | 'PG' | 'Diploma' | 'Engineering' | 'Medical' | 'Research'>;
  basis: Array<'Merit-based' | 'Income-based' | 'Minority' | 'SC/ST/OBC' | 'Disability' | 'Girls & Women'>;
  minimumMarks?: string;
  familyIncomeLimit?: string;
  domicileRequirement?: string;
  eligibleInstitutions?: string;
  freshProcedure?: string;
  renewalProcedure?: string;
  openingDate?: string;
  closingDate?: string;
  guidelinesUrl?: string;
  helpdesk?: string;
}

export interface LoanDetails {
  maxAmountText: string;
  interestRateText: string;
  interestSubsidy?: string;
  repaymentPeriod?: string;
  moratoriumPeriod?: string;
  collateralRequirement: string;
  guarantorRequirement?: string;
  participatingBanks?: string;
  loanCategory: 'Education Loan' | 'Business / MSME' | 'Agriculture' | 'Women Entrepreneurship' | 'Self-Employment' | 'Housing';
}

export interface EnhancedGovScheme {
  id: string;
  kind: GovernmentKind;
  name: string;
  bengaliName?: string;
  level: GovernmentLevel;
  department: string;
  overview: string;
  objectives: string[];
  benefits: string[];
  financialBenefitSummary: string;
  categories: GovernmentSectionId[];
  wbApplicability: WbApplicabilityStatus;
  wbApplicabilityNote: string;
  areaCoverage: 'Both' | 'Urban Municipal' | 'Rural';
  implementationStatus: ImplementationStatus;
  statusNote?: string;
  announcedDate?: string;
  openingDate?: string;
  closingDate?: string;
  isNewlyLaunched?: boolean;
  eligibilitySummary: string[];
  whoCannotApply: string[];
  eligibilityRules: SchemeEligibilityRules;
  requiredDocuments: SchemeRequiredDoc[];
  applicationSteps: string[];
  renewalProcedure?: string;
  applicationFee: string;
  officialUrl: string;
  applyUrl?: string;
  guidelinesUrl?: string;
  helpline?: string;
  jalpaiguriOffice?: string;
  lastVerified: string;
  sourceReferences: string[];
  scholarship?: ScholarshipDetails;
  loan?: LoanDetails;
  previousNames?: string[];
  published?: boolean;
}

export type DocumentCategory =
  | 'Identity Documents'
  | 'Personal & Legal Certificates'
  | 'Educational Documents'
  | 'Banking & Financial'
  | 'Property & Business';

export interface GovDocumentGuide {
  id: string;
  name: string;
  bengaliName?: string;
  category: DocumentCategory;
  whatItIs: string;
  whyRequired: string;
  whoCanApply: string;
  requiredToObtain: string[];
  issuingAuthority: string;
  applicationProcedure: string;
  officialUrl?: string;
  boardOrUniversityNote?: string;
  officialFee: string;
  processingTime: string;
  downloadProcedure: string;
  correctionProcedure: string;
  renewalProcedure: string;
  lostReplacementProcedure: string;
  localOfficeJalpaiguri: string;
  isEducational?: boolean;
  lastVerified: string;
}

export interface OfficialGovWebsite {
  id: string;
  name: string;
  domain: string;
  url: string;
  level: GovernmentLevel;
  category: string;
  description: string;
  status: 'verified' | 'unverified';
  lastVerified: string;
}

export interface GovUpdateItem {
  id: string;
  title: string;
  bengaliTitle?: string;
  summary: string;
  authority: string;
  category: 'Newly Launched' | 'Scholarship' | 'Loan' | 'Eligibility Change' | 'Deadline Extended' | 'Recruitment' | 'Municipal' | 'Service Update';
  implementationStatus: ImplementationStatus;
  publishedDate: string;
  officialUrl?: string;
  sourceName: string;
  sourceDomain?: string;
  verifiedByAdmin: boolean;
  createdAt: string;
}

export interface EligibilityUserInput {
  age?: number;
  gender?: 'Female' | 'Male' | 'Other' | '';
  isStudent?: boolean;
  educationLevel?: '' | 'Class 1-10' | 'Class 11-12' | 'Diploma' | 'UG' | 'PG' | 'Engineering' | 'Medical' | 'Research';
  employmentStatus?: '' | 'Student' | 'Unemployed' | 'Salaried' | 'Self-Employed' | 'Farmer' | 'Retired' | 'Informal Worker' | 'Homemaker';
  annualIncomeRange?: '' | 'under_1l' | '1l_2.5l' | '2.5l_4.5l' | '4.5l_8l' | 'above_8l';
  residenceType?: '' | 'Urban Municipal' | 'Rural';
  isWbDomicile?: boolean;
  isFarmer?: boolean;
  isBusinessOwner?: boolean;
  consentSensitive?: boolean;
  isMinority?: boolean;
  isScStObc?: boolean;
  hasDisability?: boolean;
  isUnmarried?: boolean;
  marksPercent?: number;
}

export type EligibilityVerdict =
  | 'Potentially Eligible'
  | 'Additional Information Required'
  | 'Not Eligible Based on Provided Information'
  | 'Applicability Not Verified';

export interface EligibilityResult {
  scheme: EnhancedGovScheme;
  verdict: EligibilityVerdict;
  matchedReasons: string[];
  unmatchedReasons: string[];
  missingInfo: string[];
}

export interface GovNotificationPrefs {
  enabled: boolean;
  categories: string[];
}

export interface GovReportPayload {
  id: string;
  targetType: 'scheme' | 'service' | 'document' | 'website';
  targetId: string;
  targetName: string;
  reason: string;
  details: string;
  reporterUid: string;
  status: 'open' | 'resolved';
  createdAt: string;
}
