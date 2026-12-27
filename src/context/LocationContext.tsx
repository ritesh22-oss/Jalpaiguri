import { hasNativeGpsPermission, startForegroundGps } from '../services/foregroundGps';
import { apiBaseUrl } from '../lib/apiUrl';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { onIdTokenChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { setDeveloperTestMode } from '../lib/developerTestMode';
import { clearLegacySandbox, type SandboxSession } from '../lib/publicSandbox';
import { browserDeviceFix, describeDeviceFix, isFreshDeviceFix, type DeviceFix, type LocationPoint } from '../services/locationSelection';
import { resolveDeviceAddress } from '../services/deviceAddress';
import { UserLocation, LocationStatus } from '../types';
import { SERVICE_AREA_MODE, JALPAIGURI_CITY_BOUNDARY, overlapsCityBoundary, validateServiceArea, calculateHaversineDistance, formatDistanceString, ServiceAreaMode, ServiceAreaValidationResult } from '../utils/serviceArea';
import { JALPAIGURI_LOCALITIES, LocalityInfo } from '../data/jalpaiguriLocalities';

export interface ExtendedUserLocation extends UserLocation {
  selectedAt?: string; userConfirmed?: boolean; confidence?: LocationPoint['confidence'];
  precision?: LocationPoint['precision']; source?: LocationPoint['source']; providerId?: string;
  city?: string; district?: string; state?: string; country?: string; pincode?: string; road?: string;
  accuracy?: number; altitude?: number | null; speed?: number | null; heading?: number | null;
  locationSource?: 'gps' | 'manual' | 'simulated'; isLowAccuracy?: boolean; accuracyWarning?: string | null;
  serviceAreaStatus?: 'inside' | 'outside';
  houseNumber?: string; premise?: string; subpremise?: string; neighbourhood?: string; sublocality?: string; confirmed?: boolean;
  addressDetails?: { road?: string; neighbourhood?: string; suburb?: string; city?: string; district?: string; state?: string; postcode?: string; country?: string };
}
interface LocationContextType {
  locationMode: 'REAL_GPS' | 'TEST_INITIALIZING' | 'DEVELOPER_TEST' | 'TEST_EXITING';
  coverageStatus: 'CHECKING' | 'INSIDE' | 'OUTSIDE' | 'UNKNOWN';
  realCoverageStatus: 'CHECKING' | 'INSIDE' | 'OUTSIDE' | 'UNKNOWN';
  simulatedCoverageStatus: 'INSIDE' | 'OUTSIDE' | null;
  locationPermission: PermissionState | 'unknown';
  selectedMapLocation: ExtendedUserLocation | null;
  deviceFix: DeviceFix | null;
  acquireSelectorFix: () => Promise<DeviceFix>;
  confirmLocation: (point: LocationPoint) => void;
  clearLocationSelection: () => void;
  location: ExtendedUserLocation | null;
  effectiveLocation: ExtendedUserLocation | null;
  activeMapLocation: ExtendedUserLocation | null;
  realDeviceLocation: ExtendedUserLocation | null;
  simulatedLocation: ExtendedUserLocation | null;
  sandboxSession: SandboxSession | null;
  verifiedGpsLocation: ExtendedUserLocation | null;
  status: LocationStatus; realLocationStatus: LocationStatus; errorMessage: string | null;
  addressStatus: 'idle' | 'loading' | 'resolved' | 'failed'; addressError: string | null;
  retryRealAddress: () => Promise<void>;
  serviceAreaMode: ServiceAreaMode; testCoverageMode: ServiceAreaMode;
  serviceAreaStatus: 'inside' | 'outside' | 'pending';
  serviceAreaValidation: ServiceAreaValidationResult | null; isWithinServiceRegion: boolean; distanceToServiceRegionKm: number;
  isLocationSelectorOpen: boolean; setIsLocationSelectorOpen: (open: boolean) => void;
  isLiveTracking: boolean; startLiveTracking: () => void; stopLiveTracking: () => void;
  requestCurrentLocation: () => Promise<{ success: boolean; locality?: string; location?: ExtendedUserLocation; error?: string }>;
  requestRealDeviceLocation: () => Promise<{ success: boolean; locality?: string; location?: ExtendedUserLocation; error?: string }>;
  returnToRealGps: () => Promise<{ success: boolean; locality?: string; location?: ExtendedUserLocation; error?: string }>;
  refreshLocation: () => Promise<{ success: boolean; locality?: string; error?: string }>;
  setManualLocation: (loc: LocalityInfo | { name: string; locality: string; lat: number; lng: number; city?: string; state?: string; confirmed?: boolean }) => void;
  setSimulatedLocation: (preset: 'JALPAIGURI' | 'RESET') => Promise<void>;
  developerAuthPending: boolean; canUseDevSimulation: boolean; isSimulating: boolean; sandboxMode: boolean;
  sandboxError: string | null; serverSandboxLocked: boolean;
  getDistanceTo: (lat: number, lng: number) => { distanceKm: number; distanceText: string };
  localities: LocalityInfo[];
}
const LocationContext = createContext<LocationContextType | undefined>(undefined);
const validPoint = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
const coordinateName = (_lat: number, _lng: number) => 'Current device location';

async function sandboxRequest(active: boolean, user: User | null) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
  const base = apiBaseUrl();
  const endpoint = `${base}/api/sandbox/session`;
  const response = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ active }),
    cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(10000) });
  const acknowledgement = await response.json().catch(() => null);
  console.info('[LOCATION SIM] sandbox session response', {
    endpoint: '/api/sandbox/session',
    active,
    status: response.status,
    ok: response.ok,
    bound: Boolean(acknowledgement?.bound),
    errorCode: acknowledgement?.code || null,
  });
  if (!response.ok || acknowledgement?.success !== true || acknowledgement.active !== active || acknowledgement.bound !== Boolean(user)) {
    const err = new Error(active
      ? 'Sandbox exploration is available. Production operations stay disabled; the server write lock could not be synchronized.'
      : 'Sandbox ended locally. Production writes remain locked until reset can synchronize. Retry Reset to Real Device GPS.');
    (err as any).httpStatus = response.status;
    (err as any).backendCode = acknowledgement?.code || acknowledgement?.error || 'INVALID_ACKNOWLEDGEMENT';
    throw err;
  }
}

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sandbox, setSandbox] = useState<SandboxSession | null>(() => {
    clearLegacySandbox();
    return null;
  });
  const sandboxRef = useRef(sandbox); sandboxRef.current = sandbox;
  const [realLocation, setRealLocation] = useState<ExtendedUserLocation | null>(null);
  const realRef = useRef(realLocation); realRef.current = realLocation;
  const [manualLocation, setManualLocationState] = useState<ExtendedUserLocation | null>(null);
  const [permissionState, setPermissionState] = useState<PermissionState | 'unknown'>('unknown');
  const [realStatus, setRealStatus] = useState<LocationStatus>('detecting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [addressStatus, setAddressStatus] = useState<'idle' | 'loading' | 'resolved' | 'failed'>('idle');
  const [addressError, setAddressError] = useState<string | null>(null);
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [serverSandboxLocked, setServerSandboxLocked] = useState(Boolean(sandbox));
  const [authorizedDeveloper, setAuthorizedDeveloper] = useState<string | null>(null);
  const [developerAuthPending, setSandboxAuthPending] = useState(false);
  const [transitionState, setTransitionState] = useState<'IDLE' | 'TEST_INITIALIZING' | 'TEST_EXITING'>('IDLE');
  const [isLocationSelectorOpen, setIsLocationSelectorOpen] = useState(false);
  const [isLiveTracking, setIsLiveTracking] = useState(false);
  const stopProvider = useRef<(() => void) | null>(null);
  const expire = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const selection = useRef(0);
  const activating = useRef(false);
  const gpsGeneration = useRef(0);
  const nativeSelectorFix = useRef<((fix: DeviceFix | Error) => void) | null>(null);
  const denied = useRef(false);
  const addressGeneration = useRef(0);
  const lastAddressLookup = useRef<{ lat: number; lng: number; at: number } | null>(null);
  const revalidate = useRef<() => void>(() => {});
  const sessionQueue = useRef<Promise<void>>(Promise.resolve());

  const syncSession = useCallback((active: boolean, user = auth.currentUser) => {

    const request = sessionQueue.current.catch(() => {}).then(async () => {
      if ((auth.currentUser?.uid ?? null) !== (user?.uid ?? null)) throw new Error('Account changed during sandbox setup.');
      await sandboxRequest(active, user);
    });
    sessionQueue.current = request;
    return request;
  }, []);
  const updateSandbox = useCallback((session: SandboxSession | null) => {
    sandboxRef.current = session;
    setSandbox(session);
    setDeveloperTestMode(Boolean(session));
  }, []);

  // Authentication changes bind safety to a verified UID, never clear simulation
  // or require developer approval. Account roles remain entirely unchanged.
  useEffect(() => {
    let alive = true;
    let generation = 0;
    let uid = auth.currentUser?.uid;
    let isFirstAuthEvent = true;
    const unsubscribe = onIdTokenChanged(auth, async user => {
      const shouldRevalidate = !isFirstAuthEvent && uid !== user?.uid;
      isFirstAuthEvent = false;
      if (shouldRevalidate && !sandboxRef.current && !globalThis.document?.hidden) revalidate.current();
      uid = user?.uid;
      const current = ++generation;
      const currentUid = user?.uid || null;
      if (shouldRevalidate) {
        selection.current++;
        setAuthorizedDeveloper(null);
        if (sandboxRef.current || activating.current) {
          activating.current = false;
          updateSandbox(null);
          setTransitionState('IDLE');
        }
      }
      setSandboxAuthPending(Boolean(user));
      try {
        const base = apiBaseUrl();
        const response = await fetch(`${base}/api/sandbox/status`, {
          headers: user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {},
          cache: 'no-store', signal: AbortSignal.timeout(10000),
        });
        const data = await response.json();
        if (!alive || current !== generation || !response.ok) return;
        setAuthorizedDeveloper(data.authorized === true ? currentUid : null);
        if (sandboxRef.current && data.authorized !== true) {
          selection.current++;
          updateSandbox(null);
        }
        if (!sandboxRef.current && !activating.current && data.active === true) await syncSession(false, user);
        if (alive && current === generation && !sandboxRef.current && !activating.current) {
          setServerSandboxLocked(false);
          setDeveloperTestMode(false);
        }
      } catch {
        if (alive && current === generation && user) {
          setAuthorizedDeveloper(null);
          if (sandboxRef.current) {
            selection.current++;
            updateSandbox(null);
            setServerSandboxLocked(true);
            setDeveloperTestMode(true, false);
          }
        }
      } finally {
        if (alive && current === generation) setSandboxAuthPending(false);
      }
    });
    return () => { alive = false; unsubscribe(); };
  }, [syncSession, updateSandbox]);

  const resolveAddress = useCallback(async (point: ExtendedUserLocation, gpsVersion: number) => {
    const version = ++addressGeneration.current;
    lastAddressLookup.current = { lat: point.lat, lng: point.lng, at: Date.now() };
    setAddressStatus('loading'); setAddressError(null);
    try {
      const address = await resolveDeviceAddress(point.lat, point.lng).catch(async (error: any) => {
        const text = `${error?.message || ''} ${error?.data?.code || ''} ${error?.data?.error || ''}`;
        if (error?.status === 429 || /BILLING|OVER_QUERY_LIMIT|OVER_DAILY_LIMIT|RESOURCE_EXHAUSTED|quota is exhausted|busy right now/i.test(text)) {
          throw error;
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (version !== addressGeneration.current || gpsVersion !== gpsGeneration.current) throw error;
        return resolveDeviceAddress(point.lat, point.lng);
      });
      if (version !== addressGeneration.current || gpsVersion !== gpsGeneration.current) return;
      // This updates ONLY the real GPS record. Active simulation is independent.
      if (!realRef.current) return;
      const fix = { lat: point.lat, lng: point.lng, accuracyM: point.accuracy!, timestamp: Date.parse(point.updatedAt || '') };
      const description = describeDeviceFix(fix, address, overlapsCityBoundary(point.lat, point.lng, fix.accuracyM));
      const resolved = { ...realRef.current, ...address, name: description.point.name, locality: description.point.locality,
        road: description.point.road, source: 'gps' as const, confidence: description.point.confidence, precision: description.point.precision, locationSource: 'gps' as const };
      realRef.current = resolved;
      setRealLocation(resolved);
      if (import.meta.env?.DEV) console.debug('[location] address resolved', { source: address.source });
      setAddressStatus('resolved');
    } catch (error: any) {
      if (version !== addressGeneration.current || gpsVersion !== gpsGeneration.current) return;
      setAddressStatus('failed');
      const text = `${error?.message || ''} ${error?.data?.code || ''}`;
      if (error?.status === 429 || /quota|busy right now/i.test(text)) {
        setAddressError('Address lookup is busy right now. Please retry shortly.');
      } else {
        setAddressError('We could not resolve a place name right now. Retry address lookup.');
      }
    }
  }, []);
  const applyGps = useCallback((position: Pick<GeolocationPosition, 'coords' | 'timestamp'>, version: number) => {
    if (version !== gpsGeneration.current) return null;
    const { latitude: lat, longitude: lng, accuracy, altitude, speed, heading } = position.coords;
    const age = Date.now() - position.timestamp;
    const fix = { lat, lng, accuracyM: accuracy, timestamp: position.timestamp };
    if (isFreshDeviceFix(fix)) nativeSelectorFix.current?.(fix);
    if (!validPoint(lat, lng) || !Number.isFinite(age) || age < -1000 || age >= 60000 ||
        !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 150) return null;
    if (overlapsCityBoundary(lat, lng, accuracy)) return null;
    const previous = realRef.current;
    if (previous?.updatedAt && position.timestamp < Date.parse(previous.updatedAt)) return previous;
    const reuseAddress = previous && previous.name !== coordinateName(previous.lat, previous.lng) && calculateHaversineDistance(previous.lat, previous.lng, lat, lng) <= 0.05;
    const point: ExtendedUserLocation = { lat, lng, accuracy, altitude, speed, heading, name: coordinateName(lat, lng), locality: '',
      city: '', district: '', state: '', country: '', locationSource: 'gps', isApproximate: accuracy > 30,
      isLowAccuracy: accuracy > 30, serviceAreaStatus: validateServiceArea(lat, lng, SERVICE_AREA_MODE).serviceAreaStatus, updatedAt: new Date(position.timestamp).toISOString() };
    if (reuseAddress) Object.assign(point, { name: previous.name, locality: previous.locality, city: previous.city, district: previous.district, state: previous.state, country: previous.country, pincode: previous.pincode, road: previous.road, houseNumber: previous.houseNumber, premise: previous.premise, subpremise: previous.subpremise, neighbourhood: previous.neighbourhood, sublocality: previous.sublocality });
    realRef.current = point;
    setRealLocation(point); setRealStatus('found'); setErrorMessage(null);
    const last = lastAddressLookup.current;
    if (!last || calculateHaversineDistance(last.lat, last.lng, lat, lng) > 0.05 || Date.now() - last.at >= 60000) void resolveAddress(point, version);
    return point;
  }, [resolveAddress]);
  const invalidate = useCallback((status: LocationStatus, message: string | null) => {
    clearTimeout(expire.current);
    addressGeneration.current++;
    lastAddressLookup.current = null;
    realRef.current = null;
    setRealLocation(null);
    setRealStatus(status);
    setAddressStatus('idle');
    setErrorMessage(message);
  }, []);
  const stopLiveTracking = useCallback(() => {
    gpsGeneration.current++;
    stopProvider.current?.();
    stopProvider.current = null;
    setIsLiveTracking(false);
    invalidate('detecting', null);
  }, [invalidate]);
  const requestRealDeviceLocation = useCallback(() => {
    stopLiveTracking();
    const version = gpsGeneration.current;
    return new Promise<{ success: boolean; location?: ExtendedUserLocation; locality?: string; error?: string }>(resolve => {
      const fail = (code: number, message: string) => {
        if (version !== gpsGeneration.current) return;
        if (code === 1) {
          denied.current = true;
          setPermissionState('denied');
          stopLiveTracking();
          nativeSelectorFix.current?.(Object.assign(new Error(message), { code }));
        }
        invalidate(code === 1 ? 'permission_denied' : code === 3 ? 'timeout' : 'unavailable', message);
        if (import.meta.env?.DEV) console.debug('[location] acquisition error', { code });
        resolve({ success: false, error: message });
      };
      const initialTimeout = setTimeout(() => fail(3, 'Location timed out. Check device location settings and retry.'), 12000);
      let latestTimestamp = 0;
      const unsubscribe = startForegroundGps(position => {
        if (version !== gpsGeneration.current || position.timestamp < latestTimestamp) return;
        clearTimeout(initialTimeout);
        const point = applyGps(position, version);
        if (!point) return fail(2, 'A fresh precise location is required. Enable precise location and retry.');
        denied.current = false;
        setPermissionState('granted');
        latestTimestamp = position.timestamp;
        clearTimeout(expire.current);
        expire.current = setTimeout(() => fail(3, 'Location expired. Check your location again.'), Math.max(0, position.timestamp + 60000 - Date.now()));
        if (import.meta.env?.DEV) console.debug('[location] fix', { accuracy: point.accuracy, age: Date.now() - position.timestamp, coverage: point.serviceAreaStatus });
        resolve({ success: true, location: point });
      }, error => { clearTimeout(initialTimeout); fail(error.code, error.message); });
      setIsLiveTracking(true);
      stopProvider.current = () => { clearTimeout(initialTimeout); unsubscribe(); resolve({ success: false }); };
    });
  }, [applyGps, invalidate, stopLiveTracking]);
  revalidate.current = () => { if (!denied.current && realRef.current) void requestRealDeviceLocation(); };
  const acquireSelectorFix = useCallback(() => {
    if (!(window as Window & { MYJPGGps?: unknown }).MYJPGGps) return browserDeviceFix();
    nativeSelectorFix.current?.(new Error('A newer location request started.'));
    return new Promise<DeviceFix>((resolve, reject) => {
      const timeout = setTimeout(() => finish(new Error('Location timed out. Try again or choose on the map.')), 12000);
      const finish = (fix: DeviceFix | Error) => {
        clearTimeout(timeout);
        nativeSelectorFix.current = null;
        if (fix instanceof Error) reject(fix);
        else resolve(fix);
      };
      nativeSelectorFix.current = finish;
      if (!stopProvider.current) void requestRealDeviceLocation();
    });
  }, [requestRealDeviceLocation]);
  useEffect(() => {
    const visible = () => typeof document === 'undefined' || !document.hidden;
    let alive = true;
    let permission: PermissionStatus | undefined;
    const native = Boolean((window as Window & { MYJPGGps?: unknown }).MYJPGGps);
    const resume = () => {
      if (!visible()) { stopLiveTracking(); return; }
      if (denied.current || stopProvider.current) return;
      if (native) {
        void hasNativeGpsPermission().then(granted => {
          if (!alive || !visible() || stopProvider.current || denied.current) return;
          if (granted) void requestRealDeviceLocation();
          else setRealStatus('permission_request');
        });
      } else if (permission?.state === 'granted') void requestRealDeviceLocation();
      else setRealStatus('permission_request');
    };
    const permissionChanged = () => {
      if (native) return;
      denied.current = permission?.state === 'denied';
      if (denied.current) {
        stopLiveTracking();
        setPermissionState('denied');
        invalidate('permission_denied', 'Location permission is turned off.');
      } else if (permission?.state === 'granted' && !stopProvider.current) resume();
    };
    if (native || !navigator.permissions) resume();
    else void navigator.permissions.query({ name: 'geolocation' }).then(result => {
      if (!alive) return;
      permission = result;
      result.addEventListener('change', permissionChanged);
      if (result.state === 'denied') permissionChanged();
      else resume();
    }).catch(() => { if (alive) resume(); });
    globalThis.document?.addEventListener('visibilitychange', resume);
    window.addEventListener?.('pagehide', stopLiveTracking);
    window.addEventListener?.('pageshow', resume);
    return () => {
      alive = false; stopLiveTracking();
      nativeSelectorFix.current?.(new Error('Location request was closed.'));
      permission?.removeEventListener('change', permissionChanged);
      globalThis.document?.removeEventListener('visibilitychange', resume);
      window.removeEventListener?.('pagehide', stopLiveTracking);
      window.removeEventListener?.('pageshow', resume);
    };
  }, [requestRealDeviceLocation, stopLiveTracking, invalidate]);
  const retryRealAddress = useCallback(async () => {
    if (realRef.current) await resolveAddress(realRef.current, gpsGeneration.current);
    else await requestRealDeviceLocation();
  }, [resolveAddress, requestRealDeviceLocation]);
  const returnToRealGps = useCallback(async () => {
    selection.current++;
    const intent = selection.current;
    if (sandboxRef.current || serverSandboxLocked || activating.current) {
      console.info('[LOCATION SIM] state transition -> TEST_EXITING');
      setTransitionState('TEST_EXITING');
      activating.current = false;
      updateSandbox(null);
      setServerSandboxLocked(true);
      setDeveloperTestMode(true, false);
      const current = selection.current;
      void syncSession(false).then(() => {
        if (current === selection.current) {
          setDeveloperTestMode(false); setServerSandboxLocked(false); setSandboxError(null);
          setTransitionState('IDLE');
          console.info('[LOCATION SIM] state transition -> REAL_GPS');
        }
      }).catch(error => {
        if (current === selection.current) setTransitionState('IDLE');
        setSandboxError(error.message);
      });
    }
    const result = await requestRealDeviceLocation();
    if (result.success && intent === selection.current) setManualLocationState(null);
    return result;
  }, [requestRealDeviceLocation, syncSession, updateSandbox, serverSandboxLocked]);
  useEffect(() => {
    const reset = () => { void returnToRealGps(); };
    window.addEventListener?.('myjpg-real-gps', reset);
    return () => window.removeEventListener?.('myjpg-real-gps', reset);
  }, [returnToRealGps]);

  const activate = useCallback(async (target: { lat: number; lng: number; name: string; locality: string; city?: string; district?: string; state?: string; country?: string }, source = 'manual') => {
    if (!validPoint(target.lat, target.lng)) throw new Error('Enter valid latitude and longitude.');
    if (activating.current) {
      console.info('[LOCATION SIM] Ignoring duplicate test mode activation while initializing.');
      return;
    }
    const user = auth.currentUser;
    if (!user || user.uid !== authorizedDeveloper) throw new Error('Administrator permission required.');
    const current = ++selection.current;
    activating.current = true;
    setTransitionState('TEST_INITIALIZING');
    setSandboxError(null);
    console.info('[LOCATION SIM] state transition -> TEST_INITIALIZING', { source, mode: SERVICE_AREA_MODE });

    try {
      await syncSession(true, user);
      if (current !== selection.current || auth.currentUser?.uid !== user.uid) return;
      setServerSandboxLocked(true);
      updateSandbox({
        mode: SERVICE_AREA_MODE,
        location: { ...target, locationSource: 'simulated', isApproximate: false, updatedAt: new Date().toISOString() },
      });
    } catch (error) {
      if (current === selection.current) setSandboxError((error as Error).message);
      throw error;
    } finally {
      if (current === selection.current) {
        activating.current = false;
        setTransitionState('IDLE');
      }
    }
  }, [authorizedDeveloper, updateSandbox, syncSession]);
  const setSimulatedLocation = useCallback(async (preset: 'JALPAIGURI' | 'RESET') => {
    if (preset === 'RESET') {
      const result = await returnToRealGps();
      if (!result.success) throw new Error(result.error || 'Unable to detect the real device location.');
      return;
    }
    if (preset !== 'JALPAIGURI') throw new Error('Choose the predefined Jalpaiguri test location.');
    await activate({ ...JALPAIGURI_CITY_BOUNDARY.center, name: 'Jalpaiguri (Test location)', locality: 'Jalpaiguri',
      city: 'Jalpaiguri', district: 'Jalpaiguri', state: 'West Bengal', country: 'India' });
  }, [activate, returnToRealGps]);
  const setManualLocation = useCallback((point: LocalityInfo | { name: string; locality: string; lat: number; lng: number; city?: string; state?: string; confirmed?: boolean }) => {
    if (sandboxRef.current || !validPoint(point.lat, point.lng)) return;
    setManualLocationState({ ...point, locality: 'shortName' in point ? point.shortName : point.locality, locationSource: 'manual', isApproximate: true, updatedAt: new Date().toISOString() });
    setIsLocationSelectorOpen(false);
  }, []);

  const confirmLocation = useCallback((point: LocationPoint) => {
    if (sandboxRef.current || !validPoint(point.lat, point.lng)) return;
    selection.current++;
    const selectedAt = new Date().toISOString();
    setManualLocationState({
      ...point, confirmed: true, userConfirmed: true, selectedAt, updatedAt: selectedAt,
      locationSource: point.source === 'gps' ? 'gps' : 'manual',
      isApproximate: point.precision === 'approximate',
    });
    setIsLocationSelectorOpen(false);
  }, []);
  const clearLocationSelection = useCallback(() => {
    selection.current++;
    setManualLocationState(null);
  }, []);
  const deviceFix = realLocation?.updatedAt && typeof realLocation.accuracy === 'number' ? {
    lat: realLocation.lat, lng: realLocation.lng, accuracyM: realLocation.accuracy, timestamp: Date.parse(realLocation.updatedAt),
  } : null;
  const isSimulating = Boolean(sandbox);
  const location: ExtendedUserLocation | null = sandbox?.location || (manualLocation?.confirmed ? manualLocation : realLocation);
  const activeMapLocation = location;
  const serviceAreaMode = sandbox?.mode || SERVICE_AREA_MODE;
  // Availability of resident services is determined independently of the browsing origin.
  const coverageOrigin = sandbox?.location || realLocation;
  const serviceAreaValidation = coverageOrigin ? validateServiceArea(coverageOrigin.lat, coverageOrigin.lng, serviceAreaMode) : null;
  const serviceAreaStatus = !sandbox && realStatus !== 'found' ? (realStatus === 'detecting' ? 'pending' : 'outside') : serviceAreaValidation?.serviceAreaStatus || 'outside';
  const realValidation = realLocation ? validateServiceArea(realLocation.lat, realLocation.lng, SERVICE_AREA_MODE) : null;
  const realCoverageStatus: 'CHECKING' | 'INSIDE' | 'OUTSIDE' | 'UNKNOWN' = realStatus === 'detecting' ? 'CHECKING' : realStatus !== 'found' || !realValidation ? 'UNKNOWN' : realValidation.serviceAreaStatus === 'inside' ? 'INSIDE' : 'OUTSIDE';
  const simulatedCoverageStatus: 'INSIDE' | 'OUTSIDE' | null = sandbox ? (validateServiceArea(sandbox.location.lat, sandbox.location.lng, sandbox.mode).serviceAreaStatus === 'inside' ? 'INSIDE' : 'OUTSIDE') : null;
  const locationMode: 'REAL_GPS' | 'TEST_INITIALIZING' | 'DEVELOPER_TEST' | 'TEST_EXITING' =
    transitionState === 'TEST_INITIALIZING'
      ? 'TEST_INITIALIZING'
      : transitionState === 'TEST_EXITING'
        ? 'TEST_EXITING'
        : sandbox
          ? 'DEVELOPER_TEST'
          : 'REAL_GPS';
  const getDistanceTo = useCallback((lat: number, lng: number) => {
    if (!location) return { distanceKm: Number.NaN, distanceText: 'Location unavailable' };
    const distanceKm = calculateHaversineDistance(location.lat, location.lng, lat, lng);
    return { distanceKm, distanceText: formatDistanceString(distanceKm) };
  }, [location]);
  return <LocationContext.Provider value={{ locationPermission: permissionState, locationMode, selectedMapLocation: manualLocation, deviceFix, acquireSelectorFix, confirmLocation, clearLocationSelection, coverageStatus: serviceAreaStatus === 'pending' ? 'CHECKING' : !sandbox && realStatus !== 'found' ? 'UNKNOWN' : serviceAreaStatus === 'inside' ? 'INSIDE' : 'OUTSIDE', realCoverageStatus, simulatedCoverageStatus, location, effectiveLocation: location, activeMapLocation, realDeviceLocation: realLocation, simulatedLocation: sandbox?.location || null, sandboxSession: sandbox,
    verifiedGpsLocation: realStatus === 'found' ? realLocation : null, status: sandbox ? 'found' : realStatus, realLocationStatus: realStatus,
    errorMessage, addressStatus, addressError, retryRealAddress, serviceAreaMode, testCoverageMode: SERVICE_AREA_MODE,
    serviceAreaStatus, serviceAreaValidation, isWithinServiceRegion: serviceAreaStatus === 'inside', distanceToServiceRegionKm: serviceAreaValidation?.centerDistanceKm || 0,
    isLocationSelectorOpen, setIsLocationSelectorOpen, isLiveTracking, startLiveTracking: () => { if (!stopProvider.current) void requestRealDeviceLocation(); }, stopLiveTracking,
    requestCurrentLocation: returnToRealGps, requestRealDeviceLocation, returnToRealGps, refreshLocation: returnToRealGps, setManualLocation, setSimulatedLocation,
    developerAuthPending, canUseDevSimulation: Boolean(authorizedDeveloper && auth.currentUser?.uid === authorizedDeveloper), isSimulating, sandboxMode: isSimulating, sandboxError, serverSandboxLocked, getDistanceTo, localities: JALPAIGURI_LOCALITIES }}>{children}</LocationContext.Provider>;
};
export function useLocation() {
  const context = useContext(LocationContext);
  if (!context) throw new Error('useLocation must be used within a LocationProvider');
  return context;
}
