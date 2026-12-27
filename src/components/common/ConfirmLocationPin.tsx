import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { MapLibreLocalMap } from '../map/MapLibreLocalMap';
import { resolveDeviceAddress, type DeviceAddress } from '../../services/deviceAddress';
import { mapAddressLabel, isValidLocationPoint, type DeviceFix, type LocationPoint } from '../../services/locationSelection';
import { readableAddress } from '../../utils/placeAddress';

type Coordinate = { lat: number; lng: number };

export function ConfirmLocationPin({ center, zoom, fix, dark, onConfirm }: {
  center: Coordinate;
  zoom: number;
  fix?: DeviceFix;
  dark: boolean;
  onConfirm: (point: LocationPoint) => void;
}) {
  const [point, setPoint] = useState<Coordinate>(center);
  const [moving, setMoving] = useState(false);
  const [positioned, setPositioned] = useState(Boolean(fix));
  const [address, setAddress] = useState<DeviceAddress>();
  const [lookingUp, setLookingUp] = useState(false);
  const [name, setName] = useState('');
  const [mapStatus, setMapStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (!positioned || moving || !navigator.onLine) return;
    let active = true;
    const timer = setTimeout(() => {
      setLookingUp(true);
      void resolveDeviceAddress(point.lat, point.lng).then(result => {
        if (active) setAddress(result);
      }).catch(() => {}).finally(() => { if (active) setLookingUp(false); });
    }, 450);
    return () => { active = false; clearTimeout(timer); };
  }, [point, positioned, moving]);

  const suggestedLabel = mapAddressLabel(address);
  return <section className="location-panel">
    <h3>Confirm a map pin</h3>
    <p className="location-muted">Move the map to place the crosshair at the location you want to use.</p>
    <div className="location-pin-map">
      <MapLibreLocalMap places={[]} center={center} zoom={zoom} pinPicker isDarkMode={dark} userLocation={fix}
        onMoveStart={() => { setMoving(true); setAddress(undefined); setLookingUp(false); }}
        onAreaChange={value => {
          const next = { lat: value.lat, lng: ((value.lng + 180) % 360 + 360) % 360 - 180 };
          if (Math.abs(next.lat - center.lat) > 0.000001 || Math.abs(next.lng - center.lng) > 0.000001) setPositioned(true);
          setPoint(next);
          setMoving(false);
        }}
        onMapStatus={setMapStatus} />
      <MapPin aria-hidden className="location-crosshair" />
    </div>
    {mapStatus !== 'ready' && <p role="status">{mapStatus === 'loading' ? 'Loading map…' : 'The map could not load. Try device location or online search.'}</p>}
    {positioned && mapStatus === 'ready' && <div className="location-muted" role="status">
      {lookingUp ? 'Looking up the pin address…' : suggestedLabel || 'Location pinned'}
      {suggestedLabel && address?.source !== 'native' && <p translate="no">Google Maps</p>}
    </div>}
    <label className="location-field">Personal label (optional)
      <input placeholder="e.g. Home or a nearby road" value={name} maxLength={100} onChange={event => setName(event.target.value)} />
    </label>
    <button type="button" className="location-button primary" disabled={mapStatus !== 'ready' || moving || !positioned || !isValidLocationPoint(point.lat, point.lng)}
      onClick={() => onConfirm({ ...point, name: readableAddress(name) || suggestedLabel || 'Location pinned',
        locality: address?.areaChoices && address.areaChoices.length > 1 ? '' : address?.neighbourhood || '',
        city: address?.city, road: address?.road, source: 'map', precision: 'pin', confidence: 'user-confirmed' })}>
      Confirm location
    </button>
  </section>;
}
