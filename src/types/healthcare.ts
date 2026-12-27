export const DOCTOR_SPECIALTIES = [
  'General Physician',
  'Cardiologist',
  'Pediatrician',
  'Orthopedic Specialist',
  'Dermatologist',
  'ENT Specialist',
  'Gynecologist',
  'Neurologist',
  'Psychiatrist',
  'Ophthalmologist',
  'Dentist',
  'Gastroenterologist',
  'Urologist',
  'Nephrologist',
  'Pulmonologist',
  'Endocrinologist',
  'General Surgeon',
  'Oncologist',
  'Physiotherapist',
  'Other Specialists'
] as const;

export type DoctorSpecialty = (typeof DOCTOR_SPECIALTIES)[number];

export type HealthcareTab =
  | 'all'
  | 'doctors'
  | 'pharmacies'
  | 'hospitals'
  | 'clinics'
  | 'diagnostics'
  | 'ambulance'
  | 'emergency'
  | 'map';

export type HealthcareFacilityType =
  | 'government_hospital'
  | 'hospital'
  | 'nursing_home'
  | 'pharmacy'
  | 'private_clinic'
  | 'diagnostic_centre'
  | 'polyclinic'
  | 'chamber';

export type VerificationStatus =
  | 'admin_verified'
  | 'owner_verified'
  | 'official_source'
  | 'pending_verification'
  | 'rejected';

export type DayOfWeekKey =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export const DAYS_OF_WEEK: { key: DayOfWeekKey; label: string; short: string; bn: string }[] = [
  { key: 'monday', label: 'Monday', short: 'Mon', bn: 'সোম' },
  { key: 'tuesday', label: 'Tuesday', short: 'Tue', bn: 'মঙ্গল' },
  { key: 'wednesday', label: 'Wednesday', short: 'Wed', bn: 'বুধ' },
  { key: 'thursday', label: 'Thursday', short: 'Thu', bn: 'বৃহঃ' },
  { key: 'friday', label: 'Friday', short: 'Fri', bn: 'শুক্র' },
  { key: 'saturday', label: 'Saturday', short: 'Sat', bn: 'শনি' },
  { key: 'sunday', label: 'Sunday', short: 'Sun', bn: 'রবি' }
];

export interface HealthcareSourceMeta {
  sourceType: 'admin_manual' | 'doctor_submission' | 'official_website' | 'google_places' | 'gemini_search' | 'openstreetmap';
  sourceName: string;
  sourceUrl?: string;
  retrievedAt: string;
  lastVerifiedAt?: string;
  verificationStatus: VerificationStatus;
  confidence?: 'high' | 'medium' | 'low';
}

export interface ConsultationSession {
  id: string;
  startTime: string; // "HH:mm" 24-hour Asia/Kolkata
  endTime: string;   // "HH:mm" 24-hour Asia/Kolkata
  label?: string;    // e.g. "Morning", "Evening"
  appointmentOnly?: boolean;
  maxPatients?: number;
}

export interface ScheduleException {
  id: string;
  date: string; // "YYYY-MM-DD" in Asia/Kolkata
  type: 'leave' | 'cancelled' | 'modified' | 'holiday';
  note?: string;
  customSessions?: ConsultationSession[];
}

export interface ConsultationLocation {
  id: string;
  doctorId: string;
  doctorName?: string;
  establishmentId: string;
  establishmentName: string;
  establishmentType: HealthcareFacilityType;
  address: string;
  locality: string;
  lat: number;
  lng: number;
  placeId?: string;
  appointmentPhone?: string;
  consultationFee?: number | null;
  feeText?: string;
  appointmentRequired?: boolean;
  isPrimary?: boolean;
  daysSummary?: string;
  source: HealthcareSourceMeta;
  published?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ConsultationSchedule {
  id: string;
  doctorId: string;
  locationId: string; // matches ConsultationLocation.id
  establishmentId: string;
  establishmentName?: string;
  timezone: 'Asia/Kolkata';
  effectiveFrom?: string; // "YYYY-MM-DD"
  weekly: Partial<Record<DayOfWeekKey, ConsultationSession[]>>;
  exceptions?: ScheduleException[];
  weeklyOff?: DayOfWeekKey[];
  appointmentPhone?: string;
  consultationFee?: number | null;
  appointmentRequired?: boolean;
  confirmedAvailability?: boolean; // true ONLY when doctor/chamber explicitly confirmed
  status: 'published' | 'draft' | 'archived';
  conflictFlag?: boolean;
  conflictNote?: string;
  source: HealthcareSourceMeta;
  updatedAt?: string;
  updatedByUid?: string;
}

export interface DoctorProfile {
  id: string;
  name: string;
  nameBengali?: string;
  qualifications: string;
  specialty: DoctorSpecialty | string;
  specialties?: string[];
  registrationNumber?: string;
  experienceYears?: number | null;
  experienceText?: string;
  bio?: string;
  photoUrl?: string;
  languages?: string[];
  primaryLocationId?: string;
  primaryChamberName?: string;
  address?: string;
  locality?: string;
  lat?: number;
  lng?: number;
  phone?: string;
  consultationFee?: number | null;
  feeText?: string;
  isVerified: boolean;
  verificationStatus: VerificationStatus;
  published: boolean;
  isArchived?: boolean;
  mergedIntoId?: string;
  source: HealthcareSourceMeta;
  sourcePriority: 1 | 2 | 3 | 4; // 1=admin, 2=owner/doctor, 3=official, 4=auto-discovered
  // Computed client-side helpers
  distanceKm?: number;
  distanceText?: string;
  createdAt?: string;
  updatedAt?: string;
  updatedByUid?: string;
}

export interface HealthcareEstablishment {
  id: string;
  placeId?: string;
  name: string;
  nameBengali?: string;
  type: HealthcareFacilityType;
  categoryLabel: string;
  description?: string;
  coverPhotoUrl?: string;
  photoRef?: string;
  galleryPhotos?: string[];
  address: string;
  locality: string;
  pincode?: string;
  lat: number;
  lng: number;
  phone?: string;
  emergencyPhone?: string;
  website?: string;
  googleMapsUri?: string;
  openingHours?: {
    open?: string;
    close?: string;
    weekdayDescriptions?: string[];
    workingDays?: string;
  };
  isOpenNow?: boolean;
  is24Hours?: boolean;
  deliveryAvailable?: boolean;
  hasEmergency?: boolean;
  hasICU?: boolean;
  hasBloodBank?: boolean;
  hasAmbulance?: boolean;
  departments?: string[];
  govtSchemesEmpaneled?: string[];
  rating?: number;
  reviewCount?: number;
  isVerified: boolean;
  verificationStatus: VerificationStatus;
  published: boolean;
  isClosed?: boolean;
  isArchived?: boolean;
  source: HealthcareSourceMeta;
  sourcePriority: 1 | 2 | 3 | 4;
  // Computed client-side helpers
  distanceKm?: number;
  distanceText?: string;
  createdAt?: string;
  updatedAt?: string;
  updatedByUid?: string;
}

export interface HealthcareReport {
  id: string;
  reportType: 'incorrect_info' | 'schedule_correction' | 'doctor_listing_request' | 'closed_listing';
  targetType?: 'doctor' | 'pharmacy' | 'hospital' | 'clinic' | 'diagnostic_centre' | 'chamber';
  targetId?: string;
  targetName: string;
  reporterUid?: string;
  reporterName?: string;
  reporterPhone?: string;
  reason?: string;
  details: string;
  proposedScheduleText?: string;
  status: 'open' | 'reviewing' | 'resolved' | 'rejected';
  adminNote?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface HealthcareAuditLog {
  id: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  actorUid: string;
  actorEmail?: string;
  createdAt: string;
}

export interface HealthcareDiscoverySyncState {
  lastRefreshedAt: string | null;
  totalEstablishments: number;
  totalDoctorLeads: number;
  sourcesUsed: string[];
  failedRequests: number;
  lastError?: string | null;
  isRefreshing: boolean;
  note: string;
}

export interface AvailabilityResult {
  status:
    | 'in_hours'
    | 'scheduled_today'
    | 'scheduled_tomorrow'
    | 'not_scheduled_today'
    | 'temporarily_unavailable'
    | 'unconfirmed';
  labelEn: string;
  labelBn: string;
  badgeClass: string;
  todaySessions: ConsultationSession[];
  nextSessionText: string;
  isConfirmedLive: boolean;
}
