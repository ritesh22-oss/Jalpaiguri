import {
  AnimalCategory,
  AnimalServiceItem,
  AnimalSpecies,
  LocalServiceVertical,
  RENTAL_SUBCATEGORIES,
  RentalGroup,
  RentalListing,
  SupportedVehicleType,
  VehicleCategory,
  VehicleServiceItem
} from '../types/localServices';

export const JALPAIGURI_SERVICE_LOCALITIES = [
  { name: 'Kadamtala', lat: 26.5236, lng: 88.7248 },
  { name: 'Dinbazar', lat: 26.5205, lng: 88.7279 },
  { name: 'Station Road', lat: 26.5245, lng: 88.7186 },
  { name: 'Mohitnagar', lat: 26.5398, lng: 88.7106 },
  { name: 'Merchant Road', lat: 26.5209, lng: 88.7219 },
  { name: 'Rajbari Para', lat: 26.5126, lng: 88.7254 },
  { name: 'Raikatpara', lat: 26.5152, lng: 88.7176 },
  { name: 'Hospital Para', lat: 26.5186, lng: 88.7192 },
  { name: 'College Para', lat: 26.5299, lng: 88.7244 },
  { name: 'Hakim Para', lat: 26.5269, lng: 88.7311 },
  { name: 'Pandapara', lat: 26.5112, lng: 88.7354 },
  { name: 'Goshala More', lat: 26.5285, lng: 88.7104 }
] as const;

export function calculateDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  if (![lat1, lng1, lat2, lng2].every((n) => typeof n === 'number' && Number.isFinite(n))) return 999;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceLabel(km: number): string {
  if (!Number.isFinite(km) || km >= 900) return '';
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m`;
  return `${km.toFixed(1)} km`;
}

/**
 * Fuzzes exact coordinates by ~250–350 m deterministically based on record ID so
 * vulnerable stray animals and private residential rentals are not pinpointed publicly.
 */
export function approximateCoordinates(lat: number, lng: number, seedId: string): { lat: number; lng: number } {
  let hash = 0;
  for (let i = 0; i < seedId.length; i++) {
    hash = (hash * 31 + seedId.charCodeAt(i)) | 0;
  }
  const angle = ((hash % 360) * Math.PI) / 180;
  const radius = 0.0022 + (Math.abs(hash % 12) * 0.0001); // ~240–360m
  return {
    lat: Number((lat + Math.sin(angle) * radius).toFixed(4)),
    lng: Number((lng + Math.cos(angle) * radius).toFixed(4))
  };
}

export function extractJalpaiguriLocality(address: string, fallback = 'Jalpaiguri'): string {
  const extra = [
    ...JALPAIGURI_SERVICE_LOCALITIES.map((l) => l.name),
    'DBC Road',
    'Nutan Para',
    'Shanti Para',
    'Bowbazar',
    'Ashram Para',
    'Babupara',
    'Subhash Pally',
    'Kamarpara',
    'Naya Basti',
    'Silpasamiti Para',
    'NH-27',
    'Sadar'
  ];
  const lower = (address || '').toLowerCase();
  for (const loc of extra) {
    if (lower.includes(loc.toLowerCase())) return loc;
  }
  const first = (address || '').split(',')[0]?.trim();
  if (first && first.length <= 36) return first;
  return fallback;
}

export function classifyVehicleCategories(
  name: string,
  primaryType: string,
  types: string[] = []
): { primary: VehicleCategory; all: VehicleCategory[]; vehicleTypes: SupportedVehicleType[] } {
  const hay = `${name} ${primaryType} ${types.join(' ')}`.toLowerCase();
  const cats = new Set<VehicleCategory>();
  const vTypes = new Set<SupportedVehicleType>();

  if (/tyre|tire|puncture|vulcaniz|tube repair|mrf|ceat|apollo|jk tyre/.test(hay)) {
    cats.add('Tyre & Puncture Shops');
  }
  if (/wheel alignment|balancing|3d alignment/.test(hay)) {
    cats.add('Wheel Alignment');
  }
  if (/battery|exide|amaron|inverter battery/.test(hay)) {
    cats.add('Battery Shops');
  }
  if (/spare part|auto part|accessories|lubricant|engine oil|helmets|parts/.test(hay)) {
    cats.add('Automobile Spare Parts');
  }
  if (/car wash|bike wash|washing|detailing|foam wash|polish|ceramic/.test(hay)) {
    cats.add('Car & Bike Washing');
  }
  if (/petrol|gas station|fuel|indian oil|hpcl|bpcl|bharat petroleum|hindustan petroleum|diesel/.test(hay) || types.includes('gas_station')) {
    cats.add('Petrol Pumps');
  }
  if (/ev charg|electric vehicle charg|charging station/.test(hay) || types.includes('electric_vehicle_charging_station')) {
    cats.add('EV Charging Stations');
  }
  if (/showroom|motors dealer|car dealer|dealership|bajaj|honda|hero|tvs|yamaha|royal enfield|suzuki|maruti|hyundai|tata motors|mahindra/.test(hay) || types.includes('car_dealer')) {
    cats.add('Vehicle Showrooms');
  }
  if (/towing|tow truck|crane service|recovery van/.test(hay)) {
    cats.add('Towing Services');
  }
  if (/roadside|breakdown|24.?7|emergency mechanic/.test(hay)) {
    cats.add('Roadside Assistance');
  }
  if (/puc|pollution|emission test/.test(hay)) {
    cats.add('PUC Testing Centres');
  }
  if (/driving school|motor training|driving centre|driving center/.test(hay)) {
    cats.add('Driving Schools');
  }
  if (/bicycle|cycle repair|cycle store|cycle shop|atlas|hero cycle/.test(hay)) {
    cats.add('Bicycle Repair');
    vTypes.add('Bicycle');
  }
  if (/scooty|scooter|activa|jupiter|access/.test(hay)) {
    cats.add('Scooty Repair');
    vTypes.add('Scooty');
  }
  if (/motorcycle|bike repair|two wheeler|2 wheeler|two-wheeler|bike service|bike point/.test(hay)) {
    cats.add('Motorcycle Repair');
    vTypes.add('Motorcycle');
  }
  if (/auto rickshaw|toto|e-rickshaw|e rickshaw|three wheeler/.test(hay)) {
    cats.add('Auto Rickshaw Repair');
    vTypes.add('Commercial Vehicle');
  }
  if (/car repair|car service|four wheeler|4 wheeler|denting|painting|ac repair/.test(hay) || types.includes('car_repair')) {
    cats.add('Car Repair');
    vTypes.add('Car');
  }
  if (/garage|workshop|mechanic|auto works|motor works|service centre|service center/.test(hay)) {
    cats.add('Nearby Mechanics');
    cats.add('Garages');
  }

  // Fallback only if Google classified it as car_repair or generic auto shop
  if (cats.size === 0) {
    cats.add('Nearby Mechanics');
    cats.add('Garages');
  }
  const ordered = Array.from(cats);
  return { primary: ordered[0], all: ordered, vehicleTypes: Array.from(vTypes) };
}

export function classifyAnimalCategories(
  name: string,
  primaryType: string,
  types: string[] = []
): { primary: AnimalCategory; all: AnimalCategory[]; species: AnimalSpecies[] } {
  const hay = `${name} ${primaryType} ${types.join(' ')}`.toLowerCase();
  const cats = new Set<AnimalCategory>();
  const species = new Set<AnimalSpecies>();

  if (/aquarium|fish food|ornamental fish|aquatic|fish shop|guppy|betta|goldfish/.test(hay)) {
    cats.add('Aquarium Shops');
    cats.add('Fish & Aquarium Accessories');
    species.add('Fish');
  }
  if (/veterinary hospital|animal hospital|vet hospital|polyclinic|sadar vet/.test(hay)) {
    cats.add('Veterinary Hospitals');
  }
  if (/dr\.?\s|doctor|veterinarian|vet surgeon|bvsc|mvsc/.test(hay) && /vet|pet|animal|dog|cat/.test(hay)) {
    cats.add('Veterinary Doctors');
  }
  if (/pet clinic|vet clinic|veterinary clinic|animal clinic/.test(hay) || types.includes('veterinary_care')) {
    cats.add('Pet Clinics');
  }
  if (/pet food|dog food|cat food|bird feed|feed store|animal feed/.test(hay)) {
    cats.add('Pet Food Shops');
  }
  if (/pet medicine|vet pharmacy|veterinary medicine|animal medicine|vet drug/.test(hay)) {
    cats.add('Pet Medicine Shops');
  }
  if (/groom|pet spa|dog bath|trimming/.test(hay)) {
    cats.add('Pet Grooming');
    species.add('Dogs');
  }
  if (/train|obedience|k9/.test(hay)) {
    cats.add('Dog Training');
    species.add('Dogs');
  }
  if (/boarding|kennel|daycare|pet hostel|pet care centre/.test(hay)) {
    cats.add('Pet Boarding');
  }
  if (/rescue|ngo|welfare|stray/.test(hay)) {
    cats.add('Animal Rescue');
  }
  if (/shelter|sanctuary|goshala/.test(hay)) {
    cats.add('Animal Shelters');
  }
  if (/adopt|adoption/.test(hay)) {
    cats.add('Pet Adoption');
  }
  if (/vaccin|anti-?rabies|rabies/.test(hay)) {
    cats.add('Vaccination Centres');
  }
  if (/pet shop|pet store|kennel store|bird shop|parrot/.test(hay) || types.includes('pet_store')) {
    cats.add('Pet Shops');
  }

  if (/dog|puppy|canine|k9/.test(hay)) species.add('Dogs');
  if (/cat|kitten|feline/.test(hay)) species.add('Cats');
  if (/bird|parrot|budgie|aviary|pigeon/.test(hay)) species.add('Birds');
  if (/fish|aquarium|koi|goldfish/.test(hay)) species.add('Fish');

  if (cats.size === 0) {
    cats.add(types.includes('veterinary_care') ? 'Pet Clinics' : 'Pet Shops');
  }
  const ordered = Array.from(cats);
  return { primary: ordered[0], all: ordered, species: Array.from(species) };
}

export function classifyRentalGroupAndCategory(
  name: string,
  primaryType: string,
  types: string[] = []
): { group: RentalGroup; category: string } {
  const hay = `${name} ${primaryType} ${types.join(' ')}`.toLowerCase();
  if (/scooty|scooter/.test(hay)) return { group: 'vehicle', category: 'Scooty Rental' };
  if (/bike|motorcycle|two wheeler/.test(hay)) return { group: 'vehicle', category: 'Motorcycle Rental' };
  if (/bicycle|cycle/.test(hay)) return { group: 'vehicle', category: 'Bicycle Rental' };
  if (/commercial|tempo|truck|van|bus|traveller/.test(hay)) return { group: 'vehicle', category: 'Commercial Vehicle Rental' };
  if (/car rental|cab|taxi|self.?drive|travels/.test(hay) || types.includes('car_rental')) {
    return { group: 'vehicle', category: 'Car Rental' };
  }
  if (/camera|dslr|lens|videography/.test(hay)) return { group: 'equipment', category: 'Camera Rental' };
  if (/sound|dj|speaker|mic|audio/.test(hay)) return { group: 'equipment', category: 'Sound System Rental' };
  if (/tent|pandal|decorator|decoration/.test(hay)) return { group: 'equipment', category: 'Tent & Decoration Equipment' };
  if (/event|lighting|stage|chair|table/.test(hay)) return { group: 'equipment', category: 'Event Equipment' };
  if (/furniture|sofa|bed|appliance/.test(hay)) return { group: 'equipment', category: 'Furniture Rental' };
  if (/construction|scaffolding|mixer|jcb|generator/.test(hay)) return { group: 'equipment', category: 'Construction Equipment' };
  if (/tool|machine|drill/.test(hay)) return { group: 'equipment', category: 'Tools & Machinery' };
  if (/pg|paying guest/.test(hay)) return { group: 'property', category: 'PG Accommodation' };
  if (/hostel|mess/.test(hay)) return { group: 'property', category: 'Hostel Accommodation' };
  if (/warehouse|godown|storage/.test(hay)) return { group: 'property', category: 'Warehouse Rental' };
  if (/office|workspace|coworking/.test(hay)) return { group: 'property', category: 'Office Space' };
  if (/shop|commercial space|retail/.test(hay)) return { group: 'property', category: 'Shop Rental' };
  if (/flat|apartment/.test(hay)) return { group: 'property', category: 'Flat Rental' };
  if (/house|villa|bungalow/.test(hay)) return { group: 'property', category: 'House Rental' };
  if (/room/.test(hay)) return { group: 'property', category: 'Room Rental' };
  return { group: 'equipment', category: 'Other Rentals' };
}

export function getRentalGroupForCategory(category: string): RentalGroup {
  if ((RENTAL_SUBCATEGORIES.vehicle as readonly string[]).includes(category)) return 'vehicle';
  if ((RENTAL_SUBCATEGORIES.property as readonly string[]).includes(category)) return 'property';
  return 'equipment';
}

export function parseVehicleSearchIntent(raw: string): {
  categoryHint?: VehicleCategory;
  vehicleTypeHint?: SupportedVehicleType;
  openNowHint?: boolean;
  roadsideHint?: boolean;
  terms: string[];
} {
  const q = raw.toLowerCase().trim();
  const terms = q.split(/\s+/).filter(Boolean);
  let categoryHint: VehicleCategory | undefined;
  let vehicleTypeHint: SupportedVehicleType | undefined;
  let openNowHint = false;
  let roadsideHint = false;

  if (/\bopen\b/.test(q)) openNowHint = true;
  if (/emergency|towing|breakdown|roadside/.test(q)) roadsideHint = true;
  if (/puncture|tyre|tire|flat/.test(q)) categoryHint = 'Tyre & Puncture Shops';
  else if (/ev charg|charging station|electric charg/.test(q)) categoryHint = 'EV Charging Stations';
  else if (/petrol|fuel|diesel/.test(q)) categoryHint = 'Petrol Pumps';
  else if (/wash|detailing|foam/.test(q)) categoryHint = 'Car & Bike Washing';
  else if (/battery|exide|amaron/.test(q)) categoryHint = 'Battery Shops';
  else if (/tow|towing/.test(q)) categoryHint = 'Towing Services';
  else if (/alignment|balancing/.test(q)) categoryHint = 'Wheel Alignment';
  else if (/spare|parts/.test(q)) categoryHint = 'Automobile Spare Parts';
  else if (/puc|pollution/.test(q)) categoryHint = 'PUC Testing Centres';
  else if (/driving school/.test(q)) categoryHint = 'Driving Schools';
  else if (/showroom|dealer/.test(q)) categoryHint = 'Vehicle Showrooms';
  else if (/scooty|scooter/.test(q)) {
    categoryHint = 'Scooty Repair';
    vehicleTypeHint = 'Scooty';
  } else if (/bike|motorcycle|two.?wheeler/.test(q)) {
    categoryHint = 'Motorcycle Repair';
    vehicleTypeHint = 'Motorcycle';
  } else if (/bicycle|cycle/.test(q)) {
    categoryHint = 'Bicycle Repair';
    vehicleTypeHint = 'Bicycle';
  } else if (/toto|auto rickshaw|e.?rickshaw/.test(q)) {
    categoryHint = 'Auto Rickshaw Repair';
    vehicleTypeHint = 'Commercial Vehicle';
  } else if (/car\b/.test(q) && /repair|mechanic|garage|service/.test(q)) {
    categoryHint = 'Car Repair';
    vehicleTypeHint = 'Car';
  } else if (/mechanic|garage|workshop/.test(q)) {
    categoryHint = 'Nearby Mechanics';
  }

  return { categoryHint, vehicleTypeHint, openNowHint, roadsideHint, terms };
}

export function parseAnimalSearchIntent(raw: string): {
  categoryHint?: AnimalCategory;
  speciesHint?: AnimalSpecies;
  tabHint?: 'services' | 'adoption' | 'lost-found' | 'reports';
  terms: string[];
} {
  const q = raw.toLowerCase().trim();
  const terms = q.split(/\s+/).filter(Boolean);
  let categoryHint: AnimalCategory | undefined;
  let speciesHint: AnimalSpecies | undefined;
  let tabHint: 'services' | 'adoption' | 'lost-found' | 'reports' | undefined;

  if (/lost dog|lost cat|lost pet|found pet|found dog/.test(q)) tabHint = 'lost-found';
  else if (/adopt|adoption/.test(q)) tabHint = 'adoption';
  else if (/injured stray|stray animal|report stray|injured dog|injured cow/.test(q)) tabHint = 'reports';

  if (/aquarium|fish food|fish accessories/.test(q)) {
    categoryHint = /accessor|food/.test(q) ? 'Fish & Aquarium Accessories' : 'Aquarium Shops';
    speciesHint = 'Fish';
  } else if (/dog food|cat food|pet food|bird food/.test(q)) categoryHint = 'Pet Food Shops';
  else if (/pet medicine|vet medicine/.test(q)) categoryHint = 'Pet Medicine Shops';
  else if (/groom|spa/.test(q)) categoryHint = 'Pet Grooming';
  else if (/vaccin|rabies/.test(q)) categoryHint = 'Vaccination Centres';
  else if (/rescue|shelter/.test(q)) categoryHint = /shelter/.test(q) ? 'Animal Shelters' : 'Animal Rescue';
  else if (/vet doctor|veterinary doctor/.test(q)) categoryHint = 'Veterinary Doctors';
  else if (/vet hospital|veterinary hospital/.test(q)) categoryHint = 'Veterinary Hospitals';
  else if (/vet|clinic/.test(q)) categoryHint = 'Pet Clinics';
  else if (/pet shop/.test(q)) categoryHint = 'Pet Shops';

  if (/dog|puppy/.test(q)) speciesHint = 'Dogs';
  else if (/cat|kitten/.test(q)) speciesHint = 'Cats';
  else if (/bird|parrot/.test(q)) speciesHint = 'Birds';
  else if (/fish|aquarium/.test(q)) speciesHint = 'Fish';

  return { categoryHint, speciesHint, tabHint, terms };
}

export function dedupeByPriority<
  T extends { id: string; name: string; placeId?: string; lat: number; lng: number; source: { sourcePriority: number }; archived?: boolean }
>(verifiedList: T[], discoveredList: T[]): T[] {
  const byKey = new Map<string, T>();
  const byPlaceId = new Map<string, string>();

  const add = (item: T) => {
    if (item.archived) return;
    const norm = (item.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const key =
      item.placeId && byPlaceId.has(item.placeId)
        ? byPlaceId.get(item.placeId)!
        : `${norm}_${(item.lat || 0).toFixed(3)}_${(item.lng || 0).toFixed(3)}`;

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
      if (item.placeId) byPlaceId.set(item.placeId, key);
      return;
    }
    if ((item.source?.sourcePriority || 4) < (existing.source?.sourcePriority || 4)) {
      byKey.set(key, { ...existing, ...item });
    }
  };

  verifiedList.forEach(add);
  discoveredList.forEach(add);
  return Array.from(byKey.values());
}

export function buildLocalServiceDirectionsPayload(opts: {
  id: string;
  name: string;
  vertical: LocalServiceVertical;
  categoryLabel: string;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
  phone?: string;
  distanceText?: string;
}) {
  const verticalLabel =
    opts.vertical === 'vehicle'
      ? 'Vehicle Services'
      : opts.vertical === 'animal'
      ? 'Animal Care'
      : 'Rentals';
  return {
    viewMode: 'map' as const,
    autoRoute: true,
    targetPlace: {
      id: opts.id,
      placeId: opts.placeId || opts.id,
      name: opts.name,
      category: verticalLabel,
      subcategory: opts.categoryLabel,
      formattedAddress: opts.address,
      lat: opts.lat,
      lng: opts.lng,
      phone: opts.phone,
      distanceText: opts.distanceText
    }
  };
}

export function getSavedServiceIds(vertical: LocalServiceVertical): string[] {
  try {
    const raw = localStorage.getItem(`myjpg_saved_${vertical}_ids`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function setSavedServiceIds(vertical: LocalServiceVertical, ids: string[]): void {
  try {
    localStorage.setItem(`myjpg_saved_${vertical}_ids`, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage errors
  }
}

export type VehicleDoc = VehicleServiceItem;
export type AnimalDoc = AnimalServiceItem;
export type RentalDoc = RentalListing;
