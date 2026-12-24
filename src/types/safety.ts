export type SafetyLayer = 'Rainfall' | 'Weather forecasts' | 'River forecasts' | 'River gauges' | 'Media reports' | 'Historical susceptibility';
export interface SafetyEvidence {
  id: string;
  layer: SafetyLayer;
  place: string;
  title: string;
  detail: string;
  source: string;
  url: string;
  observed?: string;
  issued?: string;
  expires?: string;
  validFrom?: string;
  published?: string;
  lat?: number;
  lng?: number;
  amountMm?: number;
}
export interface SafetySource {
  id: string;
  name: string;
  state: 'available' | 'unavailable' | 'requires access' | 'delayed';
  checkedAt: string | null;
  fetchedAt: string | null;
  detail: string;
  items: SafetyEvidence[];
}
export const issueTypes = ['Waterlogging','Flooding','Blocked road','Overflowing drain','Damaged infrastructure'] as const;
export type WaterReport = {
  id: string; type: string; place: string; description: string; impact: string; observed: string;
  lat: number; lng: number; status: 'pending' | 'verified' | 'resolved' | 'stale'; evidence?: string;
  photoUrl?: string; verifiedAt?: string;
};
export const safetyTime = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value :
  new Date(value).toLocaleString('en-IN', {timeZone:'Asia/Kolkata', dateStyle:'medium', timeStyle:'short'}) + ' IST';

