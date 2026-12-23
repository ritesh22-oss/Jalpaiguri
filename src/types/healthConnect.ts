export type HealthCampStatus =
  | 'draft'
  | 'pending_review'
  | 'published'
  | 'ongoing'
  | 'completed'
  | 'cancelled'
  | 'rejected';

export type HealthCampCategory =
  | 'Vaccination'
  | 'General Health Check-up'
  | 'Eye Check-up'
  | 'Dental Health'
  | 'Diabetes Screening'
  | 'Cardiac Health'
  | 'Child Health'
  | 'Government Outreach'
  | 'Other Medical Awareness';

export interface HealthCamp {
  id: string;
  organizerUid: string;
  organizerName: string;
  organizerPhone: string;
  organizerOrg: string;
  organizerRoleNote?: string;
  title: string;
  category: HealthCampCategory;
  description: string;
  purpose: string;
  partnerOrganizations: string[];
  bannerUrl: string;
  bannerIsDefault?: boolean;
  postEventPhotos: string[];
  eventDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  expiryDate: string; // YYYY-MM-DD
  venueName: string;
  address: string;
  locality: string;
  district: string;
  lat: number;
  lng: number;
  partnerHospitalId: string;
  partnerHospitalName: string;
  partnerConfirmationNote: string;
  medicalTeamInfo: string;
  expectedAttendees: number;
  servicesOffered: string[];
  facilities: string[];
  refreshments: string[];
  isFreeOrSubsidized: boolean;
  feeDetails?: string;
  // Vaccination specific structured info
  isVaccinationCamp?: boolean;
  vaccineName?: string;
  targetAgeGroup?: string;
  requiredDocuments?: string;
  vaccinationCapacity?: number;
  providerInstructions?: string;
  status: HealthCampStatus;
  verified: boolean;
  partnerVerified: boolean;
  registrationClosed?: boolean;
  rejectionReason?: string;
  cancellationReason?: string;
  adminNotes?: string;
  confirmedAttendeesCount?: number;
  confirmedByPartnerName?: string;
  interestedCount: number;
  registeredCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  completedAt?: string;
}

export type HealthCampRegistrationIntent = 'interested' | 'registered' | 'withdrawn';

export interface HealthCampRegistration {
  id: string; // `${campId}_${userId}`
  campId: string;
  campTitle?: string;
  campDate?: string;
  userId: string;
  userName?: string;
  intent: HealthCampRegistrationIntent;
  reminderSet?: boolean;
  consentNoteAccepted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type HealthCampAnnouncementType = 'update' | 'timing' | 'started' | 'completed' | 'cancelled';

export interface HealthCampAnnouncement {
  id: string;
  campId: string;
  authorUid: string;
  authorName: string;
  message: string;
  type: HealthCampAnnouncementType;
  createdAt: string;
}

export interface HealthCampModerationLog {
  id: string;
  campId: string;
  campTitle?: string;
  actorUid: string;
  actorRole: 'admin' | 'organizer';
  action: string;
  previousStatus?: HealthCampStatus;
  newStatus?: HealthCampStatus;
  reason?: string;
  changedCriticalFields?: string[];
  createdAt: string;
}

export interface HealthCampReport {
  id: string;
  campId: string;
  campTitle?: string;
  reporterUid: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt: string;
}

export type HealthNotificationLanguage = 'en' | 'bn' | 'banglish';

export interface HealthNotificationJob {
  id: string;
  eventType:
    | 'camp_published'
    | 'camp_reminder'
    | 'camp_started'
    | 'camp_updated'
    | 'camp_cancelled'
    | 'camp_announcement';
  campId?: string;
  targetUid?: string;
  channelId: string;
  language: HealthNotificationLanguage;
  title: string;
  body: string;
  deepLink: string;
  pushStatus: 'queued' | 'sent' | 'admin_not_configured' | 'iam_permission_denied' | 'failed';
  errorCode?: string;
  recipientsCount: number;
  deliveredCount: number;
  createdAt: string;
}

export interface HealthConnectDiagnostics {
  firebaseAdminConfigured: boolean;
  credentialSource: 'service_account_env' | 'adc_or_metadata' | 'unconfigured';
  projectId: string | null;
  databaseId: string;
  pushReady: boolean;
  reason?: string;
}

export type CampAnnouncement = HealthCampAnnouncement;
export type CampAnnouncementType = HealthCampAnnouncementType;
export type CampModerationLog = HealthCampModerationLog;
export type CampReport = HealthCampReport;
