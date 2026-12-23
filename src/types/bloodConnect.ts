export type BloodCampStatus =
  | 'draft'
  | 'pending_review'
  | 'published'
  | 'ongoing'
  | 'completed'
  | 'cancelled'
  | 'rejected';

export type CampFacilityOption =
  | 'Drinking water'
  | 'Refreshments'
  | 'Food arrangements'
  | 'Rest / recovery area'
  | 'Donation certificates'
  | 'Wheelchair / senior accessibility'
  | 'Shade & seating tent'
  | 'First aid support';

export type CampRefreshmentItem =
  | 'Fruit / juice'
  | 'Biscuits & ORS'
  | 'Tea / light snacks'
  | 'Lunch / full meal arrangement';

export interface BloodCamp {
  id: string;
  organizerUid: string;
  organizerName: string;
  organizerPhone: string;
  organizerOrg: string;
  organizerRoleNote?: string;
  title: string;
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
  partnerBloodBankId: string;
  partnerBloodBankName: string;
  partnerConfirmationNote: string;
  medicalTeamInfo: string;
  expectedDonors: number;
  facilities: string[];
  refreshments: string[];
  safetyInstructions: string;
  status: BloodCampStatus;
  verified: boolean;
  partnerVerified: boolean;
  registrationClosed?: boolean;
  rejectionReason?: string;
  cancellationReason?: string;
  adminNotes?: string;
  confirmedDonationsCount?: number;
  confirmedByPartnerName?: string;
  interestedCount: number;
  registeredCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  completedAt?: string;
}

export type CampRegistrationIntent = 'interested' | 'donor_intent' | 'withdrawn';

export interface CampRegistration {
  id: string; // `${campId}_${userId}`
  campId: string;
  campTitle?: string;
  campDate?: string;
  userId: string;
  userName?: string;
  intent: CampRegistrationIntent;
  reminderSet?: boolean;
  consentNoteAccepted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CampAnnouncementType = 'update' | 'timing' | 'started' | 'completed' | 'cancelled';

export interface CampAnnouncement {
  id: string;
  campId: string;
  authorUid: string;
  authorName: string;
  message: string;
  type: CampAnnouncementType;
  createdAt: string;
}

export interface CampModerationLog {
  id: string;
  campId: string;
  campTitle?: string;
  actorUid: string;
  actorRole: 'admin' | 'organizer';
  action: string;
  previousStatus?: BloodCampStatus;
  newStatus?: BloodCampStatus;
  reason?: string;
  changedCriticalFields?: string[];
  createdAt: string;
}

export interface CampReport {
  id: string;
  campId: string;
  campTitle?: string;
  reporterUid: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt: string;
}

export type BloodNotificationLanguage = 'en' | 'bn' | 'banglish';

export interface NotificationJob {
  id: string;
  eventType:
    | 'camp_published'
    | 'camp_reminder'
    | 'camp_started'
    | 'camp_updated'
    | 'camp_cancelled'
    | 'camp_announcement'
    | 'emergency_request'
    | 'donor_contact_request';
  campId?: string;
  requestId?: string;
  targetUid?: string;
  channelId: string;
  language: BloodNotificationLanguage;
  title: string;
  body: string;
  deepLink: string;
  pushStatus: 'queued' | 'sent' | 'admin_not_configured' | 'iam_permission_denied' | 'failed';
  errorCode?: string;
  recipientsCount: number;
  deliveredCount: number;
  createdAt: string;
}

export interface BloodHelpResponse {
  id: string;
  requestId: string;
  helperUid: string;
  helperName: string;
  helperLocality: string;
  bloodGroup?: string;
  note: string;
  consentConfirmed: boolean;
  status: 'offered' | 'connected' | 'withdrawn';
  createdAt: string;
}

export interface DonorContactRequest {
  id: string;
  donorUid: string;
  donorName?: string;
  requesterUid: string;
  requesterName: string;
  requestId?: string;
  bloodGroupNeeded: string;
  hospitalName: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  updatedAt: string;
}

export interface DonationHistoryRecord {
  id: string;
  userId: string;
  campId?: string;
  campTitle?: string;
  centreName: string;
  donatedDate: string;
  component: string;
  notes?: string;
  createdAt: string;
}

export interface BloodConnectDiagnostics {
  firebaseAdminConfigured: boolean;
  credentialSource: 'service_account_env' | 'adc_or_metadata' | 'unconfigured';
  projectId: string | null;
  databaseId: string;
  serviceAccountEmail?: string | null;
  pushReady: boolean;
  reason?: string;
}
