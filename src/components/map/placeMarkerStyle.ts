import { Banknote, Building2, Bus, Coffee, Croissant, HeartPulse, Landmark, MapPin, Pill, ShoppingCart, Shirt, Smartphone, Stethoscope, TreeDeciduous, Utensils, Wrench, Zap } from 'lucide-react';

const banks: Array<[RegExp, string]> = [
  [/\b(?:state bank of india|sbi)\b/i, 'SBI'],
  [/\b(?:punjab national bank|pnb)\b/i, 'PNB'],
  [/\bHDFC\b/i, 'HDFC'], [/\bICICI\b/i, 'ICICI'], [/\baxis bank\b/i, 'AXIS'],
  [/\bbank of baroda\b/i, 'BOB'], [/\bcanara bank\b/i, 'CAN'],
  [/\bunion bank of india\b/i, 'UBI'], [/\bindian bank\b/i, 'IB'],
  [/\buco bank\b/i, 'UCO'], [/\bbank of india\b/i, 'BOI'],
  [/\bcentral bank of india\b/i, 'CBI'], [/\bbandhan bank\b/i, 'BANDHAN'],
];
const styles = [
  [/pharmacy|chemist|medicine/i, Pill, '#be185d', 'Pharmacy'],
  [/hospital|nursing home/i, HeartPulse, '#b91c1c', 'Hospital'],
  [/clinic|doctor|diagnostic|dentist|healthcare/i, Stethoscope, '#be123c', 'Healthcare'],
  [/cafe|café|coffee|tea shop/i, Coffee, '#92400e', 'Café'],
  [/bakery|pastry|confectionery|sweet/i, Croissant, '#a16207', 'Bakery or sweets'],
  [/restaurant|dining|fast.food|takeaway|street.food/i, Utensils, '#c2410c', 'Dining'],
  [/grocery|supermarket|convenience/i, ShoppingCart, '#15803d', 'Grocery'],
  [/clothes|clothing|garment/i, Shirt, '#7e22ce', 'Clothing'],
  [/electronics|mobile.phone/i, Smartphone, '#4338ca', 'Electronics'],
  [/electrician/i, Zap, '#a16207', 'Electrician'],
  [/plumber|mechanic|repair/i, Wrench, '#475569', 'Repair service'],
  [/\bpark\b/i, TreeDeciduous, '#166534', 'Park'],
  [/railway|transport|bus.stop/i, Bus, '#1d4ed8', 'Transport'],
  [/government|civic|post.office/i, Building2, '#334155', 'Civic service'],
] as const;

export function placeMarkerStyle(category: string, name: string) {
  const atm = /\batms?\b/i.test(category);
  if (atm || /\bbank(?:ing|s)?\b/i.test(category)) {
    return { Icon: atm ? Banknote : Landmark, color: atm ? '#15803d' : '#0f766e',
      label: atm ? 'ATM' : 'Bank branch', brand: banks.find(([pattern]) => pattern.test(name))?.[1] };
  }
  const match = styles.find(([pattern]) => pattern.test(category));
  return { Icon: match?.[1] || MapPin, color: match?.[2] || '#475569', label: match?.[3] || 'Place', brand: undefined };
}
