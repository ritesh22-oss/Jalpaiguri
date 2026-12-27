import type { DeviceAddress } from './deviceAddress';
import { addressParts, readableAddress } from '../utils/placeAddress';

export interface DeviceFix {
  lat: number;
  lng: number;
  accuracyM: number;
  timestamp: number;
}

export interface LocationPoint {
  lat: number;
  lng: number;
  name: string;
  locality: string;
  city?: string;
  state?: string;
  road?: string;
  accuracy?: number;
  confidence: 'strong' | 'limited' | 'user-confirmed';
  precision: 'area' | 'road' | 'approximate' | 'pin';
  source: 'gps' | 'map' | 'provider';
  providerId?: string;
}

export function isValidLocationPoint(lat: number, lng: number) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

export function isFreshDeviceFix(fix: DeviceFix, now = Date.now()) {
  const age = now - fix.timestamp;
  return isValidLocationPoint(fix.lat, fix.lng) && Number.isFinite(fix.accuracyM) && fix.accuracyM >= 0 &&
    age >= -1000 && age < 60_000;
}

export function browserDeviceFix(): Promise<DeviceFix> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Device location is unavailable.'));
    navigator.geolocation.getCurrentPosition(position => {
      const fix = { lat: position.coords.latitude, lng: position.coords.longitude,
        accuracyM: position.coords.accuracy, timestamp: position.timestamp };
      if (isFreshDeviceFix(fix)) resolve(fix);
      else reject(new Error('The device returned an expired or invalid location. Try again.'));
    }, error => reject(error), { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 });
  });
}

export function describeDeviceFix(fix: DeviceFix, address?: DeviceAddress, boundaryOverlap = false) {
  const city = readableAddress(address?.city);
  const region = addressParts(city || address?.district, city ? undefined : address?.state);
  const area = readableAddress(address?.neighbourhood || address?.sublocality);
  const road = readableAddress(address?.road);
  const choices = fix.accuracyM <= 150 ? address?.areaChoices || [] : [];
  const strong = fix.accuracyM <= 50 && !boundaryOverlap && !!area && !!address?.addressEvidence && choices.length <= 1;
  const useRoad = fix.accuracyM <= 50 && !boundaryOverlap && choices.length <= 1 && !!road;
  const detail = strong ? addressParts(road, area, region) : useRoad ? addressParts(road, region)
    : area && fix.accuracyM <= 150 && choices.length <= 1 ? `Near ${addressParts(area, region)}`
    : region ? `Approximate location, ${region}` : 'Approximate device location';
  const point: LocationPoint = {
    lat: fix.lat, lng: fix.lng, accuracy: fix.accuracyM, name: detail, city,
    locality: strong ? area : '', road: useRoad ? road : '',
    confidence: strong ? 'strong' : 'limited', precision: useRoad ? 'road' : strong ? 'area' : 'approximate',
    source: 'gps', providerId: address?.providerId,
  };
  return { point, choices: choices.length > 1 ? choices : [], region, strong };
}

export function mapAddressLabel(address?: DeviceAddress) {
  if (!address) return '';
  const region = addressParts(address.city || address.district, address.city ? undefined : address.state);
  return addressParts(address.road, (address.areaChoices?.length || 0) <= 1 ? address.neighbourhood : '', region);
}
