export type EmergencyCategoryId =
  | 'ambulance'
  | 'police'
  | 'fire'
  | 'hospital'
  | 'women_safety'
  | 'child_help'
  | 'cybercrime'
  | 'disaster'
  | 'more_services';

export type EmergencyVerificationStatus =
  | 'officially_published'
  | 'operationally_confirmed'
  | 'needs_reverification'
  | 'reported_unavailable'
  | 'archived';

export interface EmergencyAlternativePhone {
  number: string;
  label: string;
  labelBn?: string;
  purpose?: string;
  isUniversalHelpline?: boolean;
}

export interface EmergencyContactRecord {
  id: string;
  name: string;
  nameBn?: string;
  category: EmergencyCategoryId;
  secondaryCategories?: EmergencyCategoryId[];
  jurisdiction: string;
  locality: string;
  pincode?: string;
  phone: string;
  phonePurpose: string;
  phonePurposeBn?: string;
  isUniversalHelpline: boolean;
  alternativePhones: EmergencyAlternativePhone[];
  email?: string;
  emailNote?: string;
  emailNoteBn?: string;
  address: string;
  lat?: number;
  lng?: number;
  coordinatesVerified?: boolean;
  openingHours?: string;
  openingHoursBn?: string;
  is24x7?: boolean;
  sourceName: string;
  sourceUrl: string;
  sourcePublishedAt?: string;
  lastCheckedAt: string;
  lastConfirmedAt?: string;
  verificationStatus: EmergencyVerificationStatus;
  notes?: string;
  notesBn?: string;
  priorityOrder?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface EmergencyPortalLink {
  id: string;
  title: string;
  titleBn: string;
  description: string;
  descriptionBn: string;
  url: string;
  displayUrl: string;
  authority: string;
  relatedHelpline?: string;
  category: EmergencyCategoryId;
}

export interface EmergencySpecialSection {
  id: string;
  title: string;
  titleBn: string;
  summary: string;
  summaryBn: string;
  category: EmergencyCategoryId;
  helplines: Array<{ number: string; label: string; labelBn: string; note?: string }>;
  portalUrl?: string;
  portalLabel?: string;
  discreet?: boolean;
  safetyNote?: string;
  safetyNoteBn?: string;
  navigateView?: string;
}

export interface EmergencyIssueReport {
  id: string;
  contactId: string;
  contactName: string;
  issueType: 'unanswered' | 'wrong_number' | 'wrong_email' | 'wrong_address' | 'closed_or_moved' | 'other';
  details: string;
  reporterUid?: string;
  status: 'pending_review' | 'reviewed' | 'resolved' | 'dismissed';
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  adminNote?: string;
}

export interface EmergencyAuditEntry {
  id: string;
  action: 'create' | 'update' | 'archive' | 'status_change' | 'report_reviewed';
  contactId: string;
  contactName?: string;
  actorUid: string;
  actorEmail?: string;
  sourceUrl?: string;
  summary: string;
  createdAt: string;
}

export interface EmergencyDirectorySnapshot {
  version: string;
  lastCheckedAt: string;
  sourceMode: 'bundled' | 'cached' | 'live';
  contacts: EmergencyContactRecord[];
}
