import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Compass, ExternalLink, Landmark, MapPin, Trees, Waves } from 'lucide-react';
import { apiUrl } from '../../lib/apiUrl';
import { useLocation } from '../../context/LocationContext';
import { useNav } from '../../context/NavigationContext';
import { tourismCategories, tourismCategory, tourismQuery } from '../../data/tourismDirectory';
import type { TourismPlaceRecord } from '../../types/cityUpgrade';
import { calculateHaversineDistance, formatDistanceString } from '../../utils/serviceArea';
import { isValidLocationPoint } from '../../services/locationSelection';

const geo = (place: TourismPlaceRecord) => place.coordinatesVerified &&
  typeof place.lat === 'number' && typeof place.lng === 'number' && isValidLocationPoint(place.lat, place.lng);
const scopeLabel = (place: TourismPlaceRecord, bengali: boolean) => place.scope === 'town'
  ? bengali ? 'জলপাইগুড়ি শহর' : 'Jalpaiguri town'
  : place.district === 'Jalpaiguri' ? bengali ? 'জলপাইগুড়ি জেলা' : 'Jalpaiguri district' : place.district;

function PlaceImage({ place, large = false }: { place: TourismPlaceRecord; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const photo = place.photos?.find(image => image.path === place.coverPhotoPath)?.url || place.photos?.[0]?.url || place.photoUrl;
  const category = tourismCategory(place.category);
  const Icon = category === 'Rivers & Bridges' ? Waves : category === 'Nature & Wildlife' || category === 'Parks & Recreation'
    ? Trees : category === 'Local Heritage' || category === 'Religious Places' ? Landmark : Compass;
  return <div className={`grid place-items-center overflow-hidden bg-sky-100 text-sky-800 dark:bg-[#183856] dark:text-sky-200 ${large ? 'aspect-[16/9]' : 'h-20 sm:h-28'}`}>
    {photo && !failed ? <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      : <Icon size={large ? 54 : 31} aria-hidden="true" />}
  </div>;
}

export function TourismDirectory({ isBengali }: { isBengali: boolean }) {
  const { location } = useLocation();
  const { navigate } = useNav();
  const [places, setPlaces] = useState<TourismPlaceRecord[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [expanded, setExpanded] = useState(false);
  const [place, setPlace] = useState<TourismPlaceRecord>();
  const detail = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    void fetch(apiUrl('/api/city/tourism'), { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!controller.signal.aborted) { setPlaces(data.places || []); setState('ready'); }
    }).catch(() => { if (!controller.signal.aborted) setState('error'); });
    return () => controller.abort();
  }, [reload]);
  useEffect(() => {
    if (place && !detail.current?.open) detail.current?.showModal();
  }, [place]);
  const name = (row: TourismPlaceRecord) => (isBengali && row.nameBn) || row.name;
  const query = tourismQuery(search);
  const all = places.filter(row => (category === 'All' || tourismCategory(row.category) === category) &&
    (!query || tourismQuery([row.name, row.nameBn, row.locality, row.district, ...(row.aliases || [])].filter(Boolean).join(' ')).includes(query)));
  const visible = expanded || query || category !== 'All' ? all :
    [...all].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))).slice(0, 4);
  const close = () => { detail.current?.close(); setPlace(undefined); };
  return <section className="space-y-3">
    <h2 className="text-xl font-extrabold">{isBengali ? 'জলপাইগুড়ি ঘুরে দেখুন' : 'Explore Jalpaiguri'}</h2>
    <input type="search" value={search} onChange={event => setSearch(event.target.value)}
      aria-label={isBengali ? 'দর্শনীয় স্থান খুঁজুন' : 'Search attractions'}
      placeholder={isBengali ? 'দর্শনীয় স্থান খুঁজুন' : 'Search attractions'}
      className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900" />
    <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Tourism categories">
      {['All', ...tourismCategories].map(value => <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)}
        className="min-h-12 shrink-0 rounded-full border border-slate-200 px-3 text-sm aria-pressed:bg-blue-700 aria-pressed:text-white dark:border-slate-700">{value}</button>)}
    </div>
    {state === 'loading' && <p role="status">{isBengali ? 'লোড হচ্ছে…' : 'Loading attractions…'}</p>}
    {state === 'error' && <p role="status">Unable to load attractions. <button type="button" className="min-h-12 underline" onClick={() => setReload(value => value + 1)}>Retry</button></p>}
    {state === 'ready' && visible.length === 0 && <p role="status">{isBengali ? 'মেলানো স্থান পাওয়া যায়নি।' : 'No attractions match your search.'}</p>}
    {state === 'ready' && <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
      {visible.map(row => {
        const km = location && geo(row) ? calculateHaversineDistance(location.lat, location.lng, row.lat!, row.lng!) : NaN;
        return <article key={row.id} className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <button type="button" className="flex h-full w-full flex-col text-left" onClick={() => setPlace(row)}>
            <div className="w-full"><PlaceImage place={row} /></div>
            <div className="grid gap-1 p-2.5">
              <p className="text-xs font-medium text-sky-800 dark:text-sky-300">{tourismCategory(row.category)}</p>
              <h3 className="break-words text-sm font-extrabold">{name(row)}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">{[row.locality, scopeLabel(row, isBengali)].filter(Boolean).join(' · ')}</p>
              {Number.isFinite(km) && <p className="text-xs">{formatDistanceString(km)} straight line</p>}
              <span className="mt-1 text-xs font-bold text-blue-700 dark:text-blue-300">{isBengali ? 'বিস্তারিত দেখুন' : 'View details'}</span>
            </div>
          </button>
        </article>;
      })}
    </div>}
    {state === 'ready' && !query && category === 'All' && all.length > 4 && <button type="button"
      className="min-h-12 rounded-xl bg-blue-700 px-4 font-bold text-white" onClick={() => setExpanded(value => !value)}>
      {expanded ? (isBengali ? 'কম দেখুন' : 'See Less') : (isBengali ? 'আরও দেখুন' : 'See More')}
    </button>}
    <dialog ref={detail} aria-labelledby="attraction-title" onCancel={event => { event.preventDefault(); close(); }}
      className="m-auto max-h-[92dvh] w-[min(100%,40rem)] overflow-auto rounded-2xl bg-white p-0 text-slate-900 backdrop:bg-slate-950/70 dark:bg-slate-900 dark:text-white">
      {place && <article>
        <div className="sticky top-0 z-10 bg-white px-3 dark:bg-slate-900">
          <button type="button" className="flex min-h-12 items-center gap-2 font-bold" onClick={close}><ArrowLeft size={18} /> {isBengali ? 'ফিরুন' : 'Back'}</button>
        </div>
        <PlaceImage key={place.id} place={place} large />
        <div className="grid gap-3 p-4">
          <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">{tourismCategory(place.category)}</p>
          <h2 id="attraction-title" className="text-xl font-extrabold">{name(place)}</h2>
          <p className="text-sm">{place.locality} · {scopeLabel(place, isBengali)}{place.address && place.address !== place.locality ? ` · ${place.address}` : ''}</p>
          <p>{isBengali && place.descriptionBn ? place.descriptionBn : place.fullDescription || place.description}</p>
          {place.visitorDetailsVerified && <dl className="grid gap-2 text-sm">
            {[[ 'Visiting hours', place.visitingHours ], [ 'Entry fees', place.entryFeeNote ], [ 'Seasonal advice', place.seasonalRestrictions ],
              [ 'Visitor restrictions', place.visitorRestrictions ]].filter(([, value]) => value).map(([label, value]) =>
              <div key={label}><dt className="font-bold">{label}</dt><dd>{value}</dd></div>)}
          </dl>}
          {place.photos && place.photos.length > 1 && <div className="grid grid-cols-2 gap-3">{place.photos.map((photo, index) =>
            <img key={photo.path} src={photo.url} loading="lazy" alt={`${name(place)} · ${index + 1}`} className="aspect-[4/3] w-full rounded-xl object-cover" />)}</div>}
          <div className="flex flex-wrap gap-2">
            {geo(place) ? <button type="button" className="flex min-h-12 items-center gap-2 rounded-xl bg-blue-700 px-4 font-bold text-white" onClick={() => {
              close(); navigate('maps-explorer', { lat: place.lat, lng: place.lng, query: place.name, autoRoute: Boolean(location) });
            }}><MapPin size={16} />Directions</button> : <p className="text-sm">Directions are unavailable until the pin is verified.</p>}
            {(place.officialBookingUrl || place.sourceUrl) && <a className="flex min-h-12 items-center gap-2 px-3 font-bold text-blue-700 dark:text-blue-300"
              href={place.officialBookingUrl || place.sourceUrl} target="_blank" rel="noreferrer">Official information <ExternalLink size={16} /></a>}
          </div>
        </div>
      </article>}
    </dialog>
  </section>;
}
