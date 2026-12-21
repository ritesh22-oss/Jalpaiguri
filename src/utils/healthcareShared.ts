import {
  DOCTOR_SPECIALTIES,
  DoctorSpecialty,
  HealthcareFacilityType
} from '../types/healthcare';

export const JALPAIGURI_HEALTH_LOCALITIES = [
  { name: 'Kadamtala', lat: 26.5218, lng: 88.7289, radiusMeters: 2200 },
  { name: 'Hospital Para', lat: 26.5194, lng: 88.7189, radiusMeters: 2200 },
  { name: 'Dinbazar', lat: 26.5262, lng: 88.7265, radiusMeters: 2200 },
  { name: 'Merchant Road', lat: 26.5295, lng: 88.7212, radiusMeters: 2200 },
  { name: 'Hakim Para', lat: 26.5248, lng: 88.7138, radiusMeters: 2200 },
  { name: 'Station Road', lat: 26.5236, lng: 88.7165, radiusMeters: 2400 },
  { name: 'Raikatpara', lat: 26.5338, lng: 88.7215, radiusMeters: 2500 },
  { name: 'College Para', lat: 26.5152, lng: 88.7292, radiusMeters: 2400 },
  { name: 'Mohitnagar', lat: 26.5382, lng: 88.6978, radiusMeters: 2800 },
  { name: 'Goshala More', lat: 26.5112, lng: 88.7115, radiusMeters: 2600 },
  { name: 'Pandapara', lat: 26.5356, lng: 88.7385, radiusMeters: 2500 },
  { name: 'Rajbari Para', lat: 26.5318, lng: 88.7284, radiusMeters: 2200 }
] as const;

export function classifyDoctorSpecialty(raw: string): DoctorSpecialty {
  const s = (raw || '').toLowerCase();
  if (/cardio|heart|হৃদরোগ/.test(s)) return 'Cardiologist';
  if (/pediatric|paediatric|child|neonat|শিশু/.test(s)) return 'Pediatrician';
  if (/ortho|bone|joint|fracture|হাড়/.test(s)) return 'Orthopedic Specialist';
  if (/dermat|skin|hair|ত্বক|চর্ম/.test(s)) return 'Dermatologist';
  if (/\bent\b|ear|nose|throat|otolaryng|নাক|কান|গলা/.test(s)) return 'ENT Specialist';
  if (/gynec|gynaec|obstet|ob-?gyn|women|স্ত্রীরোগ|প্রসূতি/.test(s)) return 'Gynecologist';
  if (/neuro|brain|nerve|স্নায়ু/.test(s)) return 'Neurologist';
  if (/psychiatr|mental|depression|মনোরোগ/.test(s)) return 'Psychiatrist';
  if (/ophthalm|eye|optomet|চক্ষু|চোখ/.test(s)) return 'Ophthalmologist';
  if (/dent|tooth|teeth|oral|দন্ত/.test(s)) return 'Dentist';
  if (/gastro|liver|hepat|stomach|পেট|গ্যাস্ট্রো/.test(s)) return 'Gastroenterologist';
  if (/urolog|kidney stone|prostate|ইউরো/.test(s)) return 'Urologist';
  if (/nephro|renal|dialysis|কিডনি/.test(s)) return 'Nephrologist';
  if (/pulmo|chest|asthma|lung|শ্বাস|ফুসফুস/.test(s)) return 'Pulmonologist';
  if (/endocrin|diabet|thyroid|ডায়াবেটিস|থাইরয়েড/.test(s)) return 'Endocrinologist';
  if (/general surgeon|laparoscop|surgery|সার্জন/.test(s)) return 'General Surgeon';
  if (/oncol|cancer|tumor|ক্যান্সার/.test(s)) return 'Oncologist';
  if (/physio|rehab|ফিজিও/.test(s)) return 'Physiotherapist';
  if (/general physician|medicine|mbbs|\bmd\b|family doctor|সাধারণ চিকিৎসক|মেডিসিন/.test(s)) {
    return 'General Physician';
  }
  const exact = DOCTOR_SPECIALTIES.find((sp) => sp.toLowerCase() === s.trim());
  return exact || 'Other Specialists';
}

export function facilityTypeLabel(type: HealthcareFacilityType): string {
  switch (type) {
    case 'government_hospital':
      return 'Government Hospital';
    case 'hospital':
      return 'Hospital';
    case 'nursing_home':
      return 'Nursing Home';
    case 'pharmacy':
      return 'Pharmacy';
    case 'private_clinic':
      return 'Private Clinic';
    case 'diagnostic_centre':
      return 'Diagnostic Centre';
    case 'polyclinic':
      return 'Polyclinic';
    case 'chamber':
      return 'Consultation Chamber';
    default:
      return 'Healthcare';
  }
}
