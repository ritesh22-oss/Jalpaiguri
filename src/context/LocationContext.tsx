import { startForegroundGps } from '../services/foregroundGps';
import { apiBaseUrl } from '../lib/apiUrl';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { onIdTokenChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { setDeveloperTestMode } from '../lib/developerTestMode';
import { clearLegacySandbox, type SandboxSession } from '../lib/publicSandbox';
import { resolveDeviceAddress } from '../services/deviceAddress';
import { UserLocation, LocationStatus } from '../types';
import { SERVICE_AREA_MODE, overlapsCityBoundary, validateServiceArea, calculateHaversineDistance, formatDistanceString, ServiceAreaMode, ServiceAreaValidationResult } from '../utils/serviceArea';
import { JALPAIGURI_LOCALITIES, LocalityInfo } from '../data/jalpaiguriLocalities';

export interface ExtendedUserLocation extends UserLocation {
  city?: string; district?: string; state?: string; country?: string; pincode?: string; road?: string;
  accuracy?: number; altitude?: number | null; speed?: number | null; heading?: number | null;
  locationSource?: 'gps' | 'manual' | 'simulated'; isLowAccuracy?: boolean; accuracyWarning?: string | null;
  serviceAreaStatus?: 'inside' | 'outside';
  addressDetails?: { road?: string; neighbourhood?: string; suburb?: string; city?: string; district?: string; state?: string; postcode?: string; country?: string };
}
interface LocationContextType {
  locationMode: 'REAL_GPS' | 'TEST_INITIALIZING' | 'DEVELOPER_TEST' | 'TEST_EXITING';
  coverageStatus: 'CHECKING' | 'INSIDE' | 'OUTSIDE' | 'UNKNOWN';
  realCoverageStatus: 'CHECKING' | 'INSIDE' | 'OUTSIDE' | 'UNKNOWN';
  simulatedCoverageStatus: 'INSIDE' | 'OUTSIDE' | null;
  locationPermission: PermissionState | 'unknown';
  selectedMapLocation: ExtendedUserLocation | null;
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
  setServiceAreaMode: (mode: ServiceAreaMode) => void;
  serviceAreaStatus: 'inside' | 'outside' | 'pending';
  serviceAreaValidation: ServiceAreaValidationResult | null; isWithinServiceRegion: boolean; distanceToServiceRegionKm: number;
  isLocationSelectorOpen: boolean; setIsLocationSelectorOpen: (open: boolean) => void;
  isLiveTracking: boolean; startLiveTracking: () => void; stopLiveTracking: () => void;
  requestCurrentLocation: () => Promise<{ success: boolean; locality?: string; location?: ExtendedUserLocation; error?: string }>;
  requestRealDeviceLocation: () => Promise<{ success: boolean; locality?: string; location?: ExtendedUserLocation; error?: string }>;
  returnToRealGps: () => Promise<{ success: boolean; locality?: string; location?: ExtendedUserLocation; error?: string }>;
  refreshLocation: () => Promise<{ success: boolean; locality?: string; error?: string }>;
  setManualLocation: (loc: LocalityInfo | { name: string; locality: string; lat: number; lng: number; city?: string; state?: string }) => void;
  setSimulatedLocation: (preset: 'JALPAIGURI' | 'CHENNAI' | 'KOLKATA' | 'SILIGURI' | 'RESET') => Promise<void>;
  setCustomSimulatedLocation: (lat: number, lng: number) => Promise<void>;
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
  const [pendingMode, setPendingMode] = useState<ServiceAreaMode>(sandbox?.mode || SERVICE_AREA_MODE);
  const modeRef = useRef(pendingMode); modeRef.current = pendingMode;
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [serverSandboxLocked, setServerSandboxLocked] = useState(Boolean(sandbox));
  const [developerAuthPending, setSandboxAuthPending] = useState(false);
  const [transitionState, setTransitionState] = useState<'IDLE' | 'TEST_INITIALIZING' | 'TEST_EXITING'>('IDLE');
  const [isLocationSelectorOpen, setIsLocationSelectorOpen] = useState(false);
  const [isLiveTracking, setIsLiveTracking] = useState(false);
  const stopProvider = useRef<(() => void) | null>(null);
  const expire = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const selection = useRef(0);
  const activating = useRef(false);
  const gpsGeneration = useRef(0);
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
    if (session) setManualLocationState(null);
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
      if (sandboxRef.current) {
        setDeveloperTestMode(true);
        setSandboxAuthPending(Boolean(user));
        try {
          await syncSession(true, user);
          if (alive && current === generation) { setServerSandboxLocked(Boolean(user)); setSandboxError(null); }
        } catch (error) {
          if (alive && current === generation) setSandboxError((error as Error).message);
        } finally {
          if (alive && current === generation) setSandboxAuthPending(false);
        }
      } else {
        setSandboxAuthPending(false);
        const intent = selection.current;
        try {
          const base = apiBaseUrl();
          const response = await fetch(`${base}/api/sandbox/status`, { headers: user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {}, cache: 'no-store', signal: AbortSignal.timeout(10000) });
          const data = await response.json();
          if (alive && current === generation && !sandboxRef.current && intent === selection.current && response.ok) {
            // A server-side lock from an earlier app session must not reactivate
            // simulation. Clear it and start this app session in real GPS mode.
            if (data.active === true) await syncSession(false, user);
            if (alive && current === generation && intent === selection.current && !sandboxRef.current) {
              setServerSandboxLocked(false);
              setDeveloperTestMode(false);
            }
          }
        } catch { /* Normal location detection never depends on this status lookup. */ }
      }
    });
    return () => { alive = false; unsubscribe(); };
  }, [syncSession]);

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
      const resolved = { ...realRef.current, ...address, locationSource: 'gps' as const };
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
    if (!validPoint(lat, lng) || !Number.isFinite(age) || age < -1000 || age >= 60000 ||
        !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 150) return null;
    if (overlapsCityBoundary(lat, lng, accuracy)) return null;
    const previous = realRef.current;
    const reuseAddress = previous && previous.name !== coordinateName(previous.lat, previous.lng) && calculateHaversineDistance(previous.lat, previous.lng, lat, lng) <= 0.05;
    const point: ExtendedUserLocation = { lat, lng, accuracy, altitude, speed, heading, name: coordinateName(lat, lng), locality: '',
      city: '', district: '', state: '', country: '', locationSource: 'gps', isApproximate: false,
      isLowAccuracy: accuracy > 1000, serviceAreaStatus: validateServiceArea(lat, lng, SERVICE_AREA_MODE).serviceAreaStatus, updatedAt: new Date(position.timestamp).toISOString() };
    if (reuseAddress) Object.assign(point, { name: previous.name, locality: previous.locality, city: previous.city, district: previous.district, state: previous.state, country: previous.country, pincode: previous.pincode, road: previous.road });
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
    setManualLocationState(null);
    return new Promise<{ success: boolean; location?: ExtendedUserLocation; locality?: string; error?: string }>(resolve => {
      const fail = (code: number, message: string) => {
        if (version !== gpsGeneration.current) return;
        if (code === 1) setPermissionState('denied');
        invalidate(code === 1 ? 'permission_denied' : code === 3 ? 'timeout' : 'unavailable', message);
        if (import.meta.env?.DEV) console.debug('[location] acquisition error', { code });
        resolve({ success: false, error: message });
      };
      const initialTimeout = setTimeout(() => fail(3, 'Location timed out. Check device location settings and retry.'), 20000);
      let latestTimestamp = 0;
      const unsubscribe = startForegroundGps(position => {
        if (version !== gpsGeneration.current || position.timestamp < latestTimestamp) return;
        clearTimeout(initialTimeout);
        const point = applyGps(position, version);
        if (!point) return fail(2, 'A fresh precise location is required. Enable precise location and retry.');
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
  revalidate.current = requestRealDeviceLocation;
  useEffect(() => {
    const visible = () => typeof document === 'undefined' || !document.hidden;
    const resume = () => { if (visible()) void requestRealDeviceLocation(); else stopLiveTracking(); };
    resume();
    let alive = true;
    let permission: PermissionStatus | undefined;
    void navigator.permissions?.query({name: 'geolocation'}).then(result => {
      if (alive) { permission = result; result.addEventListener('change', resume); }
    }).catch(() => {});
    globalThis.document?.addEventListener('visibilitychange', resume);
    window.addEventListener?.('pagehide', stopLiveTracking);
    window.addEventListener?.('pageshow', resume);
    return () => {
      alive = false; stopLiveTracking();
      permission?.removeEventListener('change', resume);
      globalThis.document?.removeEventListener('visibilitychange', resume);
      window.removeEventListener?.('pagehide', stopLiveTracking);
      window.removeEventListener?.('pageshow', resume);
    };
  }, [requestRealDeviceLocation, stopLiveTracking]);
  const retryRealAddress = useCallback(async () => {
    if (realRef.current) await resolveAddress(realRef.current, gpsGeneration.current);
    else await requestRealDeviceLocation();
  }, [resolveAddress, requestRealDeviceLocation]);
  const returnToRealGps = useCallback(async () => {
    selection.current++;
    if (sandboxRef.current || serverSandboxLocked || activating.current) {
      console.info('[LOCATION SIM] state transition -> TEST_EXITING');
      setTransitionState('TEST_EXITING');
      activating.current = false;
      updateSandbox(null);
      setPendingMode(SERVICE_AREA_MODE);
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
    return requestRealDeviceLocation();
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
    const current = ++selection.current;
    activating.current = true;
    setTransitionState('TEST_INITIALIZING');
    setSandboxError(null);
    console.info('[LOCATION SIM] state transition -> TEST_INITIALIZING', { source, mode: modeRef.current });

    // Local read-only sandbox activation is strictly decoupled from remote network
    // requests so testing works even if the Vercel backend, Firebase, or geocoding
    // endpoints are temporarily unavailable. Production writes stay blocked locally.
    const validation = validateServiceArea(target.lat, target.lng, modeRef.current);
    const session: SandboxSession = {
      mode: modeRef.current,
      location: { ...target, locationSource: 'simulated', isApproximate: false, updatedAt: new Date().toISOString() },
    };
    updateSandbox(session);
    setTransitionState('IDLE');
    activating.current = false;
    console.info('[LOCATION SIM] state transition -> DEVELOPER_TEST', {
      source,
      mode: modeRef.current,
      simulatedCoverage: validation.serviceAreaStatus.toUpperCase(),
    });

    // Best-effort background sync of the server-side write lock. Never blocks or
    // reverts local read-only sandbox exploration if the backend is unavailable.
    void syncSession(true).then(() => {
      if (current !== selection.current) return;
      setServerSandboxLocked(Boolean(auth.currentUser));
      setSandboxError(null);
    }).catch((error: any) => {
      if (current !== selection.current) return;
      console.warn('[LOCATION SIM] background sandbox write-lock sync unavailable; staying in local read-only test mode', {
        source,
        httpStatus: error?.httpStatus ?? null,
        backendCode: error?.backendCode ?? error?.message ?? 'UNAVAILABLE',
      });
      setSandboxError('Local read-only test mode active. Production operations remain disabled.');
    });
  }, [updateSandbox, syncSession]);
  const setSimulatedLocation = useCallback(async (preset: 'JALPAIGURI' | 'CHENNAI' | 'KOLKATA' | 'SILIGURI' | 'RESET') => {
    if (preset === 'RESET') {
      const result = await returnToRealGps();
      if (!result.success) throw new Error(result.error || 'Unable to detect the real device location.');
      return;
    }
    const presets = {
      JALPAIGURI: { locality: 'Jalpaiguri', city: 'Jalpaiguri', district: 'Jalpaiguri', state: 'West Bengal', lat: 26.5265, lng: 88.7230 },
      CHENNAI: { locality: 'Chennai', city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
      KOLKATA: { locality: 'Kolkata', city: 'Kolkata', district: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
      SILIGURI: { locality: 'Siliguri', city: 'Siliguri', district: 'Darjeeling', state: 'West Bengal', lat: 26.7271, lng: 88.3953 }
    };
    const target = presets[preset];
    await activate({ ...target, name: `${target.locality} (Test location)`, country: 'India' });
  }, [activate, returnToRealGps]);
  const setCustomSimulatedLocation = useCallback(async (lat: number, lng: number) => activate({ lat, lng, name: 'Custom test location', locality: 'Custom' }), [activate]);
  const setServiceAreaMode = useCallback((mode: ServiceAreaMode) => {
    if (!['JALPAIGURI_CITY', 'JALPAIGURI_DISTRICT'].includes(mode)) return;
    setPendingMode(mode); modeRef.current = mode;
    if (sandboxRef.current) updateSandbox({ ...sandboxRef.current, mode });
  }, [updateSandbox]);
  const setManualLocation = useCallback((point: LocalityInfo | { name: string; locality: string; lat: number; lng: number; city?: string; state?: string }) => {
    if (sandboxRef.current || !validPoint(point.lat, point.lng)) return;
    setManualLocationState({ ...point, locality: 'shortName' in point ? point.shortName : point.locality, locationSource: 'manual', isApproximate: true, updatedAt: new Date().toISOString() });
    setIsLocationSelectorOpen(false);
  }, []);

  const isSimulating = Boolean(sandbox);
  const activeMapLocation: ExtendedUserLocation | null = sandbox?.location || realLocation;
  const location = activeMapLocation;
  const serviceAreaMode = sandbox?.mode || SERVICE_AREA_MODE;
  const serviceAreaValidation = activeMapLocation ? validateServiceArea(activeMapLocation.lat, activeMapLocation.lng, serviceAreaMode) : null;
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
    if (!activeMapLocation) return { distanceKm: Number.NaN, distanceText: 'Location unavailable' };
    const distanceKm = calculateHaversineDistance(activeMapLocation.lat, activeMapLocation.lng, lat, lng);
    return { distanceKm, distanceText: formatDistanceString(distanceKm) };
  }, [activeMapLocation]);
  return <LocationContext.Provider value={{ locationPermission: permissionState, locationMode, selectedMapLocation: manualLocation, coverageStatus: serviceAreaStatus === 'pending' ? 'CHECKING' : !sandbox && realStatus !== 'found' ? 'UNKNOWN' : serviceAreaStatus === 'inside' ? 'INSIDE' : 'OUTSIDE', realCoverageStatus, simulatedCoverageStatus, location, effectiveLocation: activeMapLocation, activeMapLocation, realDeviceLocation: realLocation, simulatedLocation: sandbox?.location || null, sandboxSession: sandbox,
    verifiedGpsLocation: realStatus === 'found' ? realLocation : null, status: sandbox ? 'found' : realStatus, realLocationStatus: realStatus,
    errorMessage, addressStatus, addressError, retryRealAddress, serviceAreaMode, testCoverageMode: sandbox?.mode || pendingMode, setServiceAreaMode,
    serviceAreaStatus, serviceAreaValidation, isWithinServiceRegion: serviceAreaStatus === 'inside', distanceToServiceRegionKm: serviceAreaValidation?.centerDistanceKm || 0,
    isLocationSelectorOpen, setIsLocationSelectorOpen, isLiveTracking, startLiveTracking: () => { if (!stopProvider.current) void requestRealDeviceLocation(); }, stopLiveTracking,
    requestCurrentLocation: returnToRealGps, requestRealDeviceLocation: returnToRealGps, returnToRealGps, refreshLocation: returnToRealGps, setManualLocation, setSimulatedLocation, setCustomSimulatedLocation,
    developerAuthPending, canUseDevSimulation: true, isSimulating, sandboxMode: isSimulating, sandboxError, serverSandboxLocked, getDistanceTo, localities: JALPAIGURI_LOCALITIES }}>{children}</LocationContext.Provider>;
};
export function useLocation() {
  const context = useContext(LocationContext);
  if (!context) throw new Error('useLocation must be used within a LocationProvider');
  return context;
}
