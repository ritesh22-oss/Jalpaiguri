import { apiBaseUrl } from '../lib/apiUrl';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { onIdTokenChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { setDeveloperTestMode } from '../lib/developerTestMode';
import { persistSandboxSession, readSandboxSession, type SandboxSession } from '../lib/publicSandbox';
import { resolveDeviceAddress } from '../services/deviceAddress';
import { UserLocation, LocationStatus } from '../types';
import { SERVICE_AREA_MODE, validateServiceArea, calculateHaversineDistance, formatDistanceString, ServiceAreaMode, ServiceAreaValidationResult } from '../utils/serviceArea';
import { JALPAIGURI_LOCALITIES, LocalityInfo } from '../data/jalpaiguriLocalities';

export interface ExtendedUserLocation extends UserLocation {
  city?: string; district?: string; state?: string; country?: string; pincode?: string; road?: string;
  accuracy?: number; altitude?: number | null; speed?: number | null; heading?: number | null;
  locationSource?: 'gps' | 'manual' | 'simulated'; isLowAccuracy?: boolean; accuracyWarning?: string | null;
  serviceAreaStatus?: 'inside' | 'outside';
  addressDetails?: { road?: string; neighbourhood?: string; suburb?: string; city?: string; district?: string; state?: string; postcode?: string; country?: string };
}
interface LocationContextType {
  location: ExtendedUserLocation | null;
  activeMapLocation: ExtendedUserLocation | null;
  realDeviceLocation: ExtendedUserLocation | null;
  simulatedLocation: ExtendedUserLocation | null;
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
  const response = await fetch(`${base}/api/sandbox/session`, { method: 'POST', headers, body: JSON.stringify({ active }),
    cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(10000) });
  const acknowledgement = await response.json().catch(() => null);
  if (!response.ok || acknowledgement?.success !== true || acknowledgement.active !== active || acknowledgement.bound !== Boolean(user)) throw new Error(active
    ? 'Sandbox exploration is available. Production operations stay disabled; the server write lock could not be synchronized.'
    : 'Sandbox ended locally. Production writes remain locked until reset can synchronize. Retry Reset to Real Device GPS.');
}

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sandbox, setSandbox] = useState<SandboxSession | null>(readSandboxSession);
  const sandboxRef = useRef(sandbox); sandboxRef.current = sandbox;
  const [realLocation, setRealLocation] = useState<ExtendedUserLocation | null>(null);
  const realRef = useRef(realLocation); realRef.current = realLocation;
  const [manualLocation, setManualLocationState] = useState<ExtendedUserLocation | null>(null);
  const [realStatus, setRealStatus] = useState<LocationStatus>('detecting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [addressStatus, setAddressStatus] = useState<'idle' | 'loading' | 'resolved' | 'failed'>('idle');
  const [addressError, setAddressError] = useState<string | null>(null);
  const [pendingMode, setPendingMode] = useState<ServiceAreaMode>(sandbox?.mode || SERVICE_AREA_MODE);
  const modeRef = useRef(pendingMode); modeRef.current = pendingMode;
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [serverSandboxLocked, setServerSandboxLocked] = useState(Boolean(sandbox));
  const [developerAuthPending, setSandboxAuthPending] = useState(false);
  const [isLocationSelectorOpen, setIsLocationSelectorOpen] = useState(false);
  const [isLiveTracking, setIsLiveTracking] = useState(false);
  const watch = useRef<number | null>(null);
  const gpsGeneration = useRef(0);
  const addressGeneration = useRef(0);
  const lastAddressLookup = useRef<{ lat: number; lng: number; at: number } | null>(null);
  const sessionQueue = useRef<Promise<void>>(Promise.resolve());
  const boundSession = useRef<string | null>(null);
  const syncSession = useCallback((active: boolean, user = auth.currentUser) => {
    const key = `${user?.uid || 'guest'}:${active}`;
    if (active && boundSession.current === key) return sessionQueue.current;
    const request = sessionQueue.current.catch(() => {}).then(async () => {
      if (user && auth.currentUser?.uid !== user.uid) return;
      await sandboxRequest(active, user);
      boundSession.current = key;
    });
    sessionQueue.current = request;
    return request;
  }, []);
  const updateSandbox = useCallback((session: SandboxSession | null) => {
    sandboxRef.current = session;
    persistSandboxSession(session);
    setSandbox(session);
    setDeveloperTestMode(Boolean(session));
    if (session) setManualLocationState(null);
  }, []);

  // Authentication changes bind safety to a verified UID, never clear simulation
  // or require developer approval. Account roles remain entirely unchanged.
  useEffect(() => {
    let alive = true;
    let generation = 0;
    const unsubscribe = onIdTokenChanged(auth, async user => {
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
        if (!user) { setDeveloperTestMode(false); return; }
        try {
          const base = apiBaseUrl();
          const response = await fetch(`${base}/api/sandbox/status`, { headers: { Authorization: `Bearer ${await user.getIdToken()}` }, cache: 'no-store', signal: AbortSignal.timeout(10000) });
          const data = await response.json();
          if (alive && current === generation && !sandboxRef.current && response.ok) {
            setServerSandboxLocked(data.active === true);
            setDeveloperTestMode(data.active === true);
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
      const address = await resolveDeviceAddress(point.lat, point.lng);
      if (version !== addressGeneration.current || gpsVersion !== gpsGeneration.current) return;
      // This updates ONLY the real GPS record. Active simulation is independent.
      if (!realRef.current) return;
      const resolved = { ...realRef.current, ...address, locationSource: 'gps' as const };
      realRef.current = resolved;
      setRealLocation(resolved);
      setAddressStatus('resolved');
    } catch {
      if (version !== addressGeneration.current || gpsVersion !== gpsGeneration.current) return;
      setAddressStatus('failed');
      setAddressError('We could not resolve a place name right now. Retry address lookup.');
    }
  }, []);
  const applyGps = useCallback((position: GeolocationPosition, version: number) => {
    if (version !== gpsGeneration.current) return null;
    const { latitude: lat, longitude: lng, accuracy, altitude, speed, heading } = position.coords;
    if (!validPoint(lat, lng)) return null;
    const previous = realRef.current;
    const reuseAddress = previous && previous.name !== coordinateName(previous.lat, previous.lng) && calculateHaversineDistance(previous.lat, previous.lng, lat, lng) <= 0.05;
    const point: ExtendedUserLocation = { lat, lng, accuracy, altitude, speed, heading, name: coordinateName(lat, lng), locality: '',
      city: '', district: '', state: '', country: '', locationSource: 'gps', isApproximate: false,
      isLowAccuracy: accuracy > 1000, serviceAreaStatus: validateServiceArea(lat, lng, SERVICE_AREA_MODE).serviceAreaStatus, updatedAt: new Date().toISOString() };
    if (reuseAddress) Object.assign(point, { name: previous.name, locality: previous.locality, city: previous.city, district: previous.district, state: previous.state, country: previous.country, pincode: previous.pincode, road: previous.road });
    realRef.current = point;
    setRealLocation(point); setRealStatus('found'); setErrorMessage(null);
    const last = lastAddressLookup.current;
    if (!last || calculateHaversineDistance(last.lat, last.lng, lat, lng) > 0.05 || Date.now() - last.at >= 60000) void resolveAddress(point, version);
    return point;
  }, [resolveAddress]);
  const requestRealDeviceLocation = useCallback(async () => {
    const version = ++gpsGeneration.current;
    lastAddressLookup.current = null;
    setManualLocationState(null);
    setRealStatus('detecting'); setErrorMessage(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const error = 'Geolocation is not supported by this device.';
      setRealStatus('unavailable'); setErrorMessage(error);
      return { success: false, error };
    }
    return new Promise<{ success: boolean; locality?: string; location?: ExtendedUserLocation; error?: string }>(resolve => {
      navigator.geolocation.getCurrentPosition(position => {
        const point = applyGps(position, version);
        resolve(point ? { success: true, location: point } : { success: false });
      }, error => {
        if (version !== gpsGeneration.current) return resolve({ success: false });
        setRealStatus(error.code === 1 ? 'permission_denied' : 'unavailable'); setErrorMessage(error.message);
        resolve({ success: false, error: error.message });
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    });
  }, [applyGps]);
  const requestCurrentLocation = useCallback(async () => {
    const simulation = sandboxRef.current?.location;
    if (simulation) return { success: true, locality: simulation.locality, location: simulation as ExtendedUserLocation };
    return requestRealDeviceLocation();
  }, [requestRealDeviceLocation]);
  useEffect(() => { void requestRealDeviceLocation(); }, [requestRealDeviceLocation]);
  const retryRealAddress = useCallback(async () => {
    if (realRef.current) await resolveAddress(realRef.current, gpsGeneration.current);
    else await requestRealDeviceLocation();
  }, [resolveAddress, requestRealDeviceLocation]);
  const stopLiveTracking = useCallback(() => {
    if (watch.current !== null) navigator.geolocation?.clearWatch(watch.current);
    watch.current = null; setIsLiveTracking(false);
  }, []);
  const startLiveTracking = useCallback(() => {
    if (!navigator.geolocation || watch.current !== null) return;
    const version = gpsGeneration.current;
    watch.current = navigator.geolocation.watchPosition(position => { applyGps(position, version); }, () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    setIsLiveTracking(true);
  }, [applyGps]);
  useEffect(() => () => {
    gpsGeneration.current++; addressGeneration.current++;
    if (watch.current !== null) navigator.geolocation?.clearWatch(watch.current);
  }, []);

  const returnToRealGps = useCallback(async () => {
    if (sandboxRef.current) {
      stopLiveTracking();
      updateSandbox(null);
      setPendingMode(SERVICE_AREA_MODE);
      // Remove the simulated map location immediately, then synchronize the
      // server write lock in the background before allowing resident actions.
      setDeveloperTestMode(true);
      setServerSandboxLocked(true);
      try {
        await syncSession(false);
        setServerSandboxLocked(false);
        setDeveloperTestMode(false);
        setSandboxError(null);
      } catch (error) {
        setSandboxError((error as Error).message);
      }
    }
    return requestRealDeviceLocation();
  }, [requestRealDeviceLocation, stopLiveTracking, syncSession, updateSandbox]);

  const activate = useCallback(async (target: { lat: number; lng: number; name: string; locality: string; city?: string; district?: string; state?: string; country?: string }) => {
    if (!validPoint(target.lat, target.lng)) throw new Error('Enter valid latitude and longitude.');
    updateSandbox({ mode: modeRef.current, location: { ...target, locationSource: 'simulated', isApproximate: false, updatedAt: new Date().toISOString() } });
    setSandboxError(null);
    // Exploration starts immediately. A queued backend lock protects signed-in
    // writes; cookie/header checks also protect requests during synchronization.
    void syncSession(true).then(() => setServerSandboxLocked(Boolean(auth.currentUser))).catch(error => setSandboxError(error.message));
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
  const location = sandbox?.location || manualLocation || realLocation;
  const serviceAreaMode = sandbox?.mode || SERVICE_AREA_MODE;
  const serviceAreaValidation = activeMapLocation ? validateServiceArea(activeMapLocation.lat, activeMapLocation.lng, serviceAreaMode) : null;
  const serviceAreaStatus = !sandbox && realStatus !== 'found' ? (realStatus === 'detecting' ? 'pending' : 'outside') : serviceAreaValidation?.serviceAreaStatus || 'outside';
  const getDistanceTo = useCallback((lat: number, lng: number) => {
    if (!activeMapLocation) return { distanceKm: Number.NaN, distanceText: 'Location unavailable' };
    const distanceKm = calculateHaversineDistance(activeMapLocation.lat, activeMapLocation.lng, lat, lng);
    return { distanceKm, distanceText: formatDistanceString(distanceKm) };
  }, [activeMapLocation]);
  return <LocationContext.Provider value={{ location, activeMapLocation, realDeviceLocation: realLocation, simulatedLocation: sandbox?.location || null,
    verifiedGpsLocation: realStatus === 'found' ? realLocation : null, status: sandbox ? 'found' : realStatus, realLocationStatus: realStatus,
    errorMessage, addressStatus, addressError, retryRealAddress, serviceAreaMode, testCoverageMode: sandbox?.mode || pendingMode, setServiceAreaMode,
    serviceAreaStatus, serviceAreaValidation, isWithinServiceRegion: serviceAreaStatus === 'inside', distanceToServiceRegionKm: serviceAreaValidation?.centerDistanceKm || 0,
    isLocationSelectorOpen, setIsLocationSelectorOpen, isLiveTracking, startLiveTracking, stopLiveTracking,
    requestCurrentLocation, requestRealDeviceLocation, returnToRealGps, refreshLocation: requestCurrentLocation, setManualLocation, setSimulatedLocation, setCustomSimulatedLocation,
    developerAuthPending, canUseDevSimulation: true, isSimulating, sandboxMode: isSimulating, sandboxError, serverSandboxLocked, getDistanceTo, localities: JALPAIGURI_LOCALITIES }}>{children}</LocationContext.Provider>;
};
export function useLocation() {
  const context = useContext(LocationContext);
  if (!context) throw new Error('useLocation must be used within a LocationProvider');
  return context;
}
