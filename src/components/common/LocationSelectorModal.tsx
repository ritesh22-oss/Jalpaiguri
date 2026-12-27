import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Building2, ChevronRight, GitFork, Home, MapPin, Navigation, Search, Store, Waypoints, X } from 'lucide-react';
import { useLocation } from '../../context/LocationContext';
import { useTheme } from '../../context/ThemeContext';
import { directoryContext, nearbyDirectorySuggestions, searchLocationDirectory, type DirectoryCategory, type DirectoryEntry } from '../../data/locationDirectory';
import { apiClient, type AutocompletePredictionItem } from '../../services/apiClient';
import { resolveDeviceAddress, type DeviceAddress } from '../../services/deviceAddress';
import { describeDeviceFix, isFreshDeviceFix, isValidLocationPoint, type DeviceFix, type LocationPoint } from '../../services/locationSelection';
import { addressParts, readableAddress, selectGeocodedAddress } from '../../utils/placeAddress';
import { JALPAIGURI_CITY_BOUNDARY, overlapsCityBoundary } from '../../utils/serviceArea';
import { PlaceCorrectionForm } from '../explore/PlaceCorrectionForm';
import { ConfirmLocationPin } from './ConfirmLocationPin';
import './locationSelector.css';

const categories: DirectoryCategory[] = ['All', 'Paras', 'Roads', 'Junctions', 'Markets', 'Landmarks'];
const icons = { neighbourhood: Home, road: Waypoints, junction: GitFork, market_area: Store, landmark: Building2 };
type Prediction = NonNullable<AutocompletePredictionItem['placePrediction']>;
type Pin = { center: { lat: number; lng: number }; zoom: number; fix?: DeviceFix };
const camera = JALPAIGURI_CITY_BOUNDARY.center;

function DirectoryRow({ entry, onClick }: { entry: DirectoryEntry; onClick: () => void }) {
  const Icon = icons[entry.kind as keyof typeof icons] || MapPin;
  return <button type="button" className="location-row" onClick={onClick}>
    <span className="location-icon"><Icon size={18} aria-hidden /></span>
    <span><strong>{entry.displayName}</strong><small>{addressParts(directoryContext(entry), entry.postalCode || undefined)}</small></span>
    <ChevronRight size={16} aria-hidden />
  </button>;
}

export function LocationSelectorModal() {
  const { location, selectedMapLocation, clearLocationSelection, setIsLocationSelectorOpen,
    acquireSelectorFix, confirmLocation, locationPermission, isSimulating, verifiedGpsLocation, deviceFix } = useLocation();
  const { isDarkMode } = useTheme();
  const dialog = useRef<HTMLDialogElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const queryInput = useRef<HTMLInputElement>(null);
  const close = () => setIsLocationSelectorOpen(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<DirectoryCategory>('All');
  const [otherCities, setOtherCities] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [searchOnline, setSearchOnline] = useState(false);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [searchStatus, setSearchStatus] = useState('');
  const [retry, setRetry] = useState(0);
  const [entry, setEntry] = useState<DirectoryEntry>();
  const [pin, setPin] = useState<Pin>();
  const [onlinePoint, setOnlinePoint] = useState<LocationPoint>();
  const [gps, setGps] = useState<{ fix: DeviceFix; address?: DeviceAddress }>();
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');
  const [gpsDenied, setGpsDenied] = useState(false);
  const [areaChoice, setAreaChoice] = useState('');
  const [providerBusy, setProviderBusy] = useState(false);
  const [providerError, setProviderError] = useState('');
  const [detailAbort, setDetailAbort] = useState<AbortController>();
  const session = useRef<string | undefined>(undefined);
  const generation = useRef(0);
  const local = otherCities ? [] : searchLocationDirectory(query, category, gps?.address?.neighbourhood || verifiedGpsLocation?.neighbourhood);
  const towns = local.filter(row => row.scope !== 'sadar_fringe_or_block');
  const fringe = local.filter(row => row.scope === 'sadar_fringe_or_block');
  const nearbyFix = gps?.fix || deviceFix;
  const nearby = !query.trim() && category === 'All' && !otherCities && nearbyFix && isFreshDeviceFix(nearbyFix)
    ? nearbyDirectorySuggestions(nearbyFix) : [];
  const detected = gps && describeDeviceFix(gps.fix, gps.address, overlapsCityBoundary(gps.fix.lat, gps.fix.lng, gps.fix.accuracyM));
  const reviewing = Boolean(pin || onlinePoint || entry);
  const onlineQuery = query.trim();
  const language = /[\u0980-\u09ff]/u.test(query) ? 'bn' : 'en';

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      generation.current++;
      element?.close();
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);
  useEffect(() => () => detailAbort?.abort(), [detailAbort]);
  useEffect(() => {
    if (!(searchOnline || otherCities) || !online || onlineQuery.length < 3 || pin || onlinePoint || providerBusy) return;
    const controller = new AbortController();
    setSearchStatus('Searching online…');
    const timer = setTimeout(() => {
      session.current ||= crypto.randomUUID();
      void apiClient.autocompletePlaces({ input: onlineQuery, sessionToken: session.current, languageCode: language,
        restrictToJalpaiguri: !otherCities, ...(!otherCities && nearbyFix && isFreshDeviceFix(nearbyFix) ? { origin: { lat: nearbyFix.lat, lng: nearbyFix.lng } } : {}) },
      { signal: controller.signal }).then(response => {
        if (controller.signal.aborted) return;
        const unique = new Map<string, Prediction>();
        for (const item of response.suggestions || []) {
          const prediction = item.placePrediction;
          if (prediction?.placeId && readableAddress(prediction.text?.text)) unique.set(prediction.placeId, prediction);
        }
        setPredictions([...unique.values()]);
        setSearchStatus(unique.size ? '' : 'No online matches. Try another name or choose on the map.');
      }).catch(() => {
        if (!controller.signal.aborted) setSearchStatus('Online search is unavailable. Retry or choose on the map.');
      });
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [searchOnline, otherCities, online, onlineQuery, language, retry, pin, onlinePoint, providerBusy]);

  const resetSearch = (value: string) => {
    setQuery(value);
    setPredictions([]);
    setSearchStatus('');
    setProviderError('');
    detailAbort?.abort();
    setProviderBusy(false);
  };
  const back = () => {
    setPin(undefined);
    setOnlinePoint(undefined);
    setEntry(undefined);
    setProviderError('');
    setSearchOnline(false);
    setPredictions([]);
    setSearchStatus('');
    detailAbort?.abort();
    setProviderBusy(false);
  };
  const showPin = (target?: DirectoryEntry, fix?: DeviceFix) => {
    detailAbort?.abort();
    setProviderBusy(false);
    const hasReference = target?.geometryType === 'representative_osm_node' && target.latitude !== null && target.longitude !== null;
    setEntry(undefined);
    setPin({ center: fix || (hasReference ? { lat: target.latitude!, lng: target.longitude! } : location || camera),
      zoom: fix || hasReference ? 16 : 13, fix });
    scroll.current?.scrollTo({ top: 0 });
  };
  const findDevice = async () => {
    const request = ++generation.current;
    setGps(undefined);
    setAreaChoice('');
    setGpsMessage('');
    setGpsBusy(true);
    try {
      const fix = await acquireSelectorFix();
      if (request !== generation.current) return;
      setGps({ fix });
      if (navigator.onLine) {
        try {
          const address = await resolveDeviceAddress(fix.lat, fix.lng);
          if (request === generation.current) setGps({ fix, address });
        } catch {
          if (request === generation.current) setGpsMessage('Address lookup is unavailable. You can check the position on the map.');
        }
      }
    } catch (error) {
      if (request !== generation.current) return;
      const failure = error as Partial<GeolocationPositionError>;
      if (failure.code === 1) setGpsDenied(true);
      setGpsMessage(failure.code === 1 ? 'Location permission is off. Choose an area or pin below.'
        : failure.code === 3 ? 'Location timed out. Try again or choose a pin.'
        : failure.code === 2 ? 'Device location is unavailable. Choose an area or pin below.'
        : failure.message || 'Could not get a device location. Try again.');
    } finally {
      if (request === generation.current) setGpsBusy(false);
    }
  };
  const pickPrediction = async (prediction: Prediction) => {
    detailAbort?.abort();
    const controller = new AbortController();
    setDetailAbort(controller);
    setProviderBusy(true);
    setProviderError('');
    try {
      const detail = await apiClient.getPlaceDetails(prediction.placeId, { sessionToken: session.current, language, signal: controller.signal, locationOnly: true });
      if (controller.signal.aborted) return;
      session.current = undefined;
      const lat = detail.location?.latitude, lng = detail.location?.longitude;
      if (!isValidLocationPoint(lat, lng)) throw new Error('No position returned');
      const address = selectGeocodedAddress([detail]);
      const name = addressParts(detail.displayName?.text || prediction.structuredFormat?.mainText?.text,
        address?.road, address?.neighbourhood, address?.city || address?.district) || readableAddress(prediction.text?.text);
      setOnlinePoint({ lat, lng, name, city: address?.city, locality: address?.neighbourhood || '',
        road: address?.road, providerId: prediction.placeId, confidence: 'limited', precision: 'pin', source: 'provider' });
      setEntry(undefined);
      scroll.current?.scrollTo({ top: 0 });
    } catch {
      if (!controller.signal.aborted) setProviderError('Could not resolve that result. Choose another result or use the map.');
    } finally {
      if (!controller.signal.aborted) setProviderBusy(false);
    }
  };
  const useDetected = () => {
    if (!gps || !detected) return;
    if (!isFreshDeviceFix(gps.fix)) {
      setGps(undefined);
      setGpsMessage('The device fix expired. Try again to get a fresh location.');
      return;
    }
    confirmLocation(areaChoice ? { ...detected.point, locality: areaChoice, name: addressParts(areaChoice, detected.region),
      confidence: 'user-confirmed', precision: 'area' } : detected.point);
  };

  return <dialog ref={dialog} className="location-dialog" aria-labelledby="location-title" onCancel={event => { event.preventDefault(); close(); }}>
    <div className="location-scroll" ref={scroll}>
      <header className="location-header">
        <div className="location-title-row">
          {reviewing && <button className="location-icon-button" aria-label="Back to location search" onClick={back}><ArrowLeft size={20} /></button>}
          <h2 id="location-title">Select location</h2>
          <button autoFocus className="location-icon-button" aria-label="Close location selector" onClick={close}><X size={22} /></button>
        </div>
        {!reviewing && <div className="location-search">
          <Search size={20} aria-hidden />
          <input ref={queryInput} aria-label="Search area, para, road or landmark" placeholder="Search area, para, road or landmark"
            value={query} maxLength={120} onChange={event => resetSearch(event.target.value)} />
          {query && <button className="location-icon-button" aria-label="Clear search" onClick={() => { resetSearch(''); queryInput.current?.focus(); }}><X size={17} /></button>}
        </div>}
        {!reviewing && <>
          <div className="location-switch" role="group" aria-label="Region">
            <button aria-pressed={!otherCities} onClick={() => { setOtherCities(false); setSearchOnline(false); resetSearch(''); }}>Jalpaiguri</button>
            <button aria-pressed={otherCities} onClick={() => { setOtherCities(true); resetSearch(''); queryInput.current?.focus(); }}>Other cities</button>
          </div>
          {!otherCities && <div className="location-categories" role="group" aria-label="Place types">
            {categories.map(value => <button key={value} aria-pressed={category === value} onClick={() => setCategory(value)}>{value}</button>)}
          </div>}
        </>}
      </header>

      <div className="location-body">
        {isSimulating ? <p className="location-panel">Test mode is active. Exit test mode to choose a real location.</p>
          : pin ? <ConfirmLocationPin {...pin} dark={isDarkMode} onConfirm={confirmLocation} />
          : onlinePoint ? <section className="location-panel">
            <h3>{onlinePoint.name}</h3><p className="location-muted" translate="no">Google Maps</p>
            <button className="location-button primary" onClick={() => confirmLocation(onlinePoint)}>
              {onlinePoint.city && !/^jalpaiguri$/i.test(onlinePoint.city) ? `Switch to ${onlinePoint.city}` : 'Use this location'}
            </button>
          </section> : entry ? <section className="location-panel">
            <h3>{entry.displayName}</h3><p className="location-muted">{directoryContext(entry)}</p>
            <p>{entry.requiresRuntimeCoordinateResolution ? 'Choose the exact point on the map or find a matching online result.' : 'Confirm the point you want to use.'}</p>
            <div className="location-actions">
              <button className="location-button primary" onClick={() => showPin(entry)}>Choose on map</button>
              {!searchOnline && <button className="location-button" disabled={!online} onClick={() => {
                resetSearch(`${entry.displayName}, Jalpaiguri`); setSearchOnline(true);
              }}>Find online</button>}
            </div>
            <PlaceCorrectionForm place={{ id: entry.id, name: entry.displayName }} directory />
          </section> : <>
            {location && <div className="location-active">
              <span className="location-icon"><MapPin size={19} aria-hidden /></span>
              <div><small>{location.locationSource === 'gps' ? 'Device' : 'Selected'}{typeof location.accuracy === 'number' ? ` · ±${Math.round(location.accuracy)} m` : ''}</small>
                <strong>{readableAddress(location.name) || 'Location pinned'}</strong>
                {location.source === 'provider' && <small translate="no">Google Maps</small>}</div>
              {selectedMapLocation && <button className="location-icon-button" aria-label="Clear selected location" onClick={clearLocationSelection}><X size={16} /></button>}
            </div>}
            {!query.trim() && !otherCities && <div className="location-panel">
              {gpsBusy ? <p role="status">{gps ? 'Looking up your area…' : 'Getting device location…'}</p>
                : detected && gps ? <>
                  <div><small>{detected.strong ? 'Detected area' : 'Device estimate'} · ±{Math.round(gps.fix.accuracyM)} m</small>
                    <strong className="location-block">{detected.point.name}</strong>
                    {gps.address && gps.address.source !== 'native' && <small translate="no">Google Maps</small>}</div>
                  {detected.choices.length > 0 && <fieldset className="location-options"><legend>Which nearby area is yours?</legend>
                    {detected.choices.map(area => <label key={area}><input type="radio" name="detected-area" checked={areaChoice === area} onChange={() => setAreaChoice(area)} /> {area}</label>)}
                  </fieldset>}
                  <div className="location-actions">
                    <button className="location-button primary" disabled={detected.choices.length > 0 && !areaChoice} onClick={useDetected}>Use detected location</button>
                    <button className="location-button" onClick={() => showPin(undefined, gps.fix)}>Check on map</button>
                  </div>
                </> : <button className="location-button primary" disabled={gpsDenied || locationPermission === 'denied'} onClick={() => void findDevice()}>
                  <Navigation size={17} aria-hidden /> {gpsMessage && !gpsDenied ? 'Retry current location' : 'Use current location'}
                </button>}
              {(gpsMessage || locationPermission === 'denied') && <p className="location-muted" role="status">{gpsMessage || 'Location permission is off. Choose an area or pin below.'}</p>}
            </div>}
            <div className="location-actions">
              <button className="location-button" onClick={() => showPin()}><MapPin size={17} aria-hidden />Choose on map</button>
              {!otherCities && !searchOnline && query.trim().length >= 3 &&
                <button className="location-button" disabled={!online} onClick={() => setSearchOnline(true)}><Search size={17} aria-hidden />Search online</button>}
            </div>
            {!online && <p role="status" className="location-muted">You’re offline. The Jalpaiguri directory is available.</p>}
          </>}

        {!isSimulating && !pin && !onlinePoint && (searchOnline || otherCities) && <section className="location-group">
          <h3>Online results <small translate="no">Google Maps</small></h3>
          {onlineQuery.length < 3 && <p className="location-muted">Enter at least 3 characters to search.</p>}
          {entry && !online && <p className="location-muted">Online search is unavailable while offline.</p>}
          {online && searchStatus && <p role="status" className="location-muted">{searchStatus}</p>}
          {online && searchStatus.startsWith('Online search') && <button className="location-button" onClick={() => setRetry(value => value + 1)}>Retry online search</button>}
          {providerBusy && <p role="status">Resolving location…</p>}
          {providerError && <p role="status">{providerError}</p>}
          {online && predictions.map(prediction => <button key={prediction.placeId} className="location-row" disabled={providerBusy} onClick={() => void pickPrediction(prediction)}>
            <span className="location-icon"><MapPin size={18} aria-hidden /></span>
            <span><strong>{readableAddress(prediction.structuredFormat?.mainText?.text || prediction.text?.text)}</strong>
              <small>{readableAddress(prediction.structuredFormat?.secondaryText?.text)}</small></span>
            <ChevronRight size={16} aria-hidden />
          </button>)}
        </section>}

        {!isSimulating && !reviewing && !otherCities && <>
          {nearby.length > 0 && <section className="location-group"><h3>Nearby areas <small>Approximate suggestions</small></h3>
            {nearby.map(row => <DirectoryRow key={row.id} entry={row} onClick={() => { setSearchOnline(false); setEntry(row); scroll.current?.scrollTo({ top: 0 }); }} />)}</section>}
          {towns.length > 0 && <section className="location-group"><h3>{query.trim() ? 'Directory matches' : 'Jalpaiguri directory'}</h3>
            {towns.filter(row => !nearby.some(suggestion => suggestion.id === row.id)).map(row =>
              <DirectoryRow key={row.id} entry={row} onClick={() => { setSearchOnline(false); setEntry(row); scroll.current?.scrollTo({ top: 0 }); }} />)}</section>}
          {fringe.length > 0 && <section className="location-group"><h3>Nearby settlements and Sadar areas</h3>
            {fringe.map(row => <DirectoryRow key={row.id} entry={row} onClick={() => { setSearchOnline(false); setEntry(row); scroll.current?.scrollTo({ top: 0 }); }} />)}</section>}
          {local.length === 0 && <p className="location-panel" role="status">No matching area. Search online or choose on map.</p>}
          <PlaceCorrectionForm place={{ id: 'jalpaiguri-directory', name: 'Jalpaiguri location directory' }} directory missing />
          <a className="location-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors · ODbL</a>
        </>}
      </div>
    </div>
  </dialog>;
}
