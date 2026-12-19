import React from 'react';
import { useLocation } from '../../context/LocationContext';
import { SERVICE_AREA_MODE, validateServiceArea } from '../../utils/serviceArea';

export function RealLocationCard() {
  const { realDeviceLocation: point, realLocationStatus, addressStatus, addressError, retryRealAddress } = useLocation();
  const validation = point ? validateServiceArea(point.lat, point.lng, SERVICE_AREA_MODE) : null;
  return <div className="bg-[#F5F9FF] dark:bg-[#0B172A] border border-[#DCEAFE] dark:border-blue-900/40 rounded-2xl p-4 text-left space-y-2">
    <div className="flex justify-between gap-2 border-b border-blue-100 dark:border-blue-900/40 pb-2 text-xs">
      <span className="font-semibold text-[#0052CC] dark:text-blue-300">Your current location · Real GPS</span>
      <span className={validation?.isInside ? 'text-emerald-600' : 'text-rose-600'}>{validation ? `${validation.isInside ? 'Inside' : 'Outside'} coverage` : 'GPS pending'}</span>
    </div>
    {point ? <>
      <p className="text-base font-extrabold text-slate-900 dark:text-white">{point.locality || point.city || `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`}</p>
      <p className="text-xs text-slate-500">{[point.district && point.district !== point.city ? point.district : '', point.state, point.country].filter(Boolean).join(', ')}</p>
      <p className="text-xs text-slate-500">{point.lat.toFixed(5)}, {point.lng.toFixed(5)}{typeof point.accuracy === 'number' ? ` · GPS accuracy ±${Math.round(point.accuracy)} m` : ''}</p>
      {validation && <p className="text-xs text-slate-500">{validation.centerDistanceKm.toLocaleString()} km from Jalpaiguri</p>}
      {realLocationStatus === 'detecting' && <p role="status" className="text-xs">Updating real GPS…</p>}
      {addressStatus === 'loading' && <p role="status" className="text-xs">Resolving your address…</p>}
      {addressStatus === 'failed' && <div className="text-xs text-amber-700"><p>{addressError}</p><button className="underline font-bold" onClick={() => void retryRealAddress()}>Retry address lookup</button></div>}
    </> : <p className="text-xs text-slate-500">Waiting for actual device coordinates. Public test locations are shown separately.</p>}
  </div>;
}
