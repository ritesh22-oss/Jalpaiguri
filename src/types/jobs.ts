export const JOB_CATEGORIES = [
  'Retail and sales',
  'Office and administration',
  'IT and computer jobs',
  'Teaching',
  'Healthcare',
  'Delivery and logistics',
  'Hospitality',
  'Restaurant and café',
  'Skilled workers',
  'Drivers',
  'Security',
  'Construction',
  'Customer support',
  'Internships',
  'Freelance work',
  'Part-time employment'
] as const;

export type JobCategory = (typeof JOB_CATEGORIES)[number] | string;

export const EMPLOYMENT_TYPES = [
  'Full-time',
  'Part-time',
  'Internship',
  'Temporary',
  'Contract',
  'Freelance'
] as const;

export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const WORK_MODES = ['On-site', 'Work from home', 'Hybrid'] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const EXPERIENCE_LEVELS = [
  'Fresher',
  '0-1 years',
  '1-3 years',
  '3-5 years',
  '5+ years'
] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const SALARY_PERIODS = ['Monthly', 'Weekly', 'Daily', 'Hourly', 'Per Project'] as const;
export type SalaryPeriod = (typeof SALARY_PERIODS)[number];

export type JobStatus = 'draft' | 'active' | 'paused' | 'closed' | 'expired';
export type JobModerationStatus = 'pending' | 'approved' | 'rejected' | 'hidden' | 'removed';
export type EmployerVerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected' | 'suspended';

export type ApplicationStatus =
  | 'Submitted'
  | 'Viewed'
  | 'Shortlisted'
  | 'Interview Scheduled'
  | 'Selected'
  | 'Rejected'
  | 'Withdrawn';

export type RecruitmentEnvironment = 'production' | 'sandbox';

export interface ResumeMeta {
  resumeId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface EmployerProfile {
  id: string;
  ownerUid: string;
  companyName: string;
  businessCategory: string;
  logoUrl?: string;
  contactPerson: string;
  hrEmail: string;
  businessPhone: string;
  whatsapp?: string;
  description: string;
  websiteUrl?: string;
  workplaceAddress: string;
  locality: string;
  city: string;
  pincode?: string;
  placeId?: string;
  lat: number;
  lng: number;
  geohash: string;
  verificationStatus: EmployerVerificationStatus;
  recruitmentSuspended?: boolean;
  suspensionReason?: string;
  verificationNote?: string;
  environment?: RecruitmentEnvironment;
  createdAt: string;
  updatedAt: string;
}

export interface JobSeekerProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  locality: string;
  education: string;
  experienceYears: string;
  experienceSummary: string;
  skills: string[];
  preferredCategories: string[];
  preferredWorkModes: WorkMode[];
  expectedSalaryMin?: number;
  portfolioUrl?: string;
  resume?: ResumeMeta | null;
  jobAlertsEnabled: boolean;
  alertCategories: string[];
  alertRadiusKm: number;
  createdAt: string;
  updatedAt: string;
}

export interface JobVacancy {
  id: string;
  employerUid: string;
  employerProfileId: string;
  companyName: string;
  companyLogoUrl?: string;
  employerVerified: boolean;
  employerContactPerson: string;
  // Legacy compatibility fields
  employer?: string;
  company?: string;
  jobType?: string;
  type?: string;
  postedTime?: string;
  requirements?: string[];
  phone?: string;
  // Full schema
  title: string;
  category: JobCategory;
  employmentType: EmploymentType;
  workMode: WorkMode;
  vacancies: number;
  description: string;
  responsibilities: string[];
  minQualification: string;
  skills: string[];
  experienceLevel: ExperienceLevel;
  fresherEligible: boolean;
  languages: string[];
  otherRequirements: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  salaryPeriod: SalaryPeriod;
  salaryNegotiable?: boolean;
  salary: string;
  workingHours: string;
  workingDays: string;
  shiftTiming: string;
  benefits: string[];
  leavePolicy?: string;
  joiningDate?: string;
  workplaceAddress: string;
  street?: string;
  locality: string;
  city: string;
  pincode?: string;
  placeId?: string;
  location: string;
  lat: number;
  lng: number;
  geohash: string;
  hrName: string;
  hrEmail: string;
  hrPhone?: string;
  hrWhatsapp?: string;
  deadline: string;
  applicationInstructions?: string;
  requiredDocuments: string[];
  screeningQuestions: string[];
  inAppApplyEnabled: boolean;
  externalApplyUrl?: string;
  status: JobStatus;
  moderationStatus: JobModerationStatus;
  adminReviewStatus?: 'pending' | 'approved' | 'rejected';
  moderationReason?: string;
  moderatedBy?: string;
  moderatedAt?: string;
  applicationCount: number;
  shortlistedCount?: number;
  viewsCount?: number;
  environment?: RecruitmentEnvironment;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface ApplicationTimelineEvent {
  status: ApplicationStatus | string;
  timestamp: string;
  note?: string;
  actorRole?: 'applicant' | 'employer' | 'admin';
}

export interface InterviewScheduleDetails {
  dateTime: string;
  mode: 'In-person' | 'Phone' | 'Video Call';
  locationOrLink: string;
  note?: string;
}

export interface JobApplicationRecord {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  jobLocality?: string;
  employerUid: string;
  employerProfileId: string;
  applicantUid: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  applicantLocality: string;
  education: string;
  experienceSummary: string;
  skills: string[];
  portfolioUrl?: string;
  resume?: ResumeMeta | null;
  coverNote: string;
  screeningAnswers: Array<{ question: string; answer: string }>;
  status: ApplicationStatus;
  interviewDetails?: InterviewScheduleDetails | null;
  employerFeedback?: string;
  timeline: ApplicationTimelineEvent[];
  environment?: RecruitmentEnvironment;
  createdAt: string;
  updatedAt: string;
}

export interface SavedJobRecord {
  id: string;
  userId: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  locality: string;
  salary: string;
  createdAt: string;
}

export interface JobReportRecord {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  employerUid: string;
  reporterUid: string;
  reporterName: string;
  reason: string;
  details: string;
  status: 'pending' | 'reviewed' | 'action_taken' | 'dismissed';
  adminNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  environment?: RecruitmentEnvironment;
  createdAt: string;
}

export interface EmployerVerificationRequestRecord {
  id: string;
  employerProfileId: string;
  ownerUid: string;
  companyName: string;
  businessCategory: string;
  workplaceAddress: string;
  registrationNumber?: string;
  documentName?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  environment?: RecruitmentEnvironment;
  createdAt: string;
}

export interface RecruitmentActivityRecord {
  id: string;
  environment: RecruitmentEnvironment;
  action:
    | 'JOB_PUBLISHED'
    | 'JOB_UPDATED'
    | 'JOB_PAUSED'
    | 'JOB_REOPENED'
    | 'JOB_CLOSED'
    | 'EMPLOYER_REGISTERED'
    | 'EMPLOYER_VERIFICATION_REQUESTED'
    | 'EMPLOYER_VERIFIED'
    | 'EMPLOYER_REJECTED'
    | 'EMPLOYER_SUSPENDED'
    | 'EMPLOYER_RESTORED'
    | 'APPLICATION_SUBMITTED'
    | 'APPLICATION_STATUS_UPDATED'
    | 'APPLICATION_WITHDRAWN'
    | 'JOB_REPORTED'
    | 'JOB_MODERATED'
    | 'RESUME_ACCESSED';
  actorUid: string;
  actorName: string;
  actorRole: 'citizen' | 'applicant' | 'employer' | 'admin';
  targetType: 'job' | 'employer' | 'application' | 'report' | 'resume';
  targetId: string;
  jobId?: string;
  employerUid?: string;
  applicantUid?: string;
  summary: string;
  createdAt: string;
}

export interface JobSearchFilters {
  query: string;
  category: string;
  employmentTypes: EmploymentType[];
  workModes: WorkMode[];
  minSalary: number;
  experienceLevel: string;
  fresherOnly: boolean;
  maxDistanceKm: number; // 0 = Any distance
  datePosted: 'all' | '24h' | '7d' | '30d';
  verifiedOnly: boolean;
  sortBy: 'newest' | 'nearest' | 'salary_high' | 'relevance';
}

export const DEFAULT_JOB_FILTERS: JobSearchFilters = {
  query: '',
  category: 'All',
  employmentTypes: [],
  workModes: [],
  minSalary: 0,
  experienceLevel: 'All',
  fresherOnly: false,
  maxDistanceKm: 0,
  datePosted: 'all',
  verifiedOnly: false,
  sortBy: 'newest'
};

export function formatSalarySummary(
  min: number | null,
  max: number | null,
  period: SalaryPeriod,
  negotiable?: boolean
): string {
  const unit =
    period === 'Monthly'
      ? '/mo'
      : period === 'Weekly'
      ? '/wk'
      : period === 'Daily'
      ? '/day'
      : period === 'Hourly'
      ? '/hr'
      : '/project';
  const fmt = (val: number) => `₹${val.toLocaleString('en-IN')}`;
  if (min && max && max >= min) {
    return `${fmt(min)} - ${fmt(max)} ${unit}`;
  }
  if (min) return `${fmt(min)}+ ${unit}`;
  if (max) return `Up to ${fmt(max)} ${unit}`;
  return negotiable ? 'Salary Negotiable' : 'Salary Disclosed on Interview';
}

export function isJobExpired(job: Pick<JobVacancy, 'deadline' | 'status'>): boolean {
  if (job.status === 'expired') return true;
  if (!job.deadline) return false;
  const deadlineMs = Date.parse(job.deadline);
  if (!Number.isFinite(deadlineMs)) return false;
  // Deadline valid through end of that local day
  const endOfDay = new Date(deadlineMs);
  endOfDay.setHours(23, 59, 59, 999);
  return Date.now() > endOfDay.getTime();
}

export function isJobPubliclyVisible(job: Partial<JobVacancy>): boolean {
  if (!job || !job.id) return false;
  if (job.status !== 'active') return false;
  if (job.moderationStatus && job.moderationStatus !== 'approved') return false;
  if (isJobExpired({ deadline: job.deadline || '', status: job.status })) return false;
  return true;
}
