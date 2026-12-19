import React, { useEffect, useState } from 'react';
import { useLocation } from '../../context/LocationContext';
import { useNav } from '../../context/NavigationContext';
import { sandboxRecords } from '../../lib/developerTestMode';

export function DeveloperAccess() { return <PublicSandboxControls />; }

function PublicSandboxControls() {
  const { replaceView } = useNav();
  const { isSimulating, location, realDeviceLocation, serviceAreaStatus, testCoverageMode, setServiceAreaMode,
    setSimulatedLocation, setCustomSimulatedLocation, sandboxError } = useLocation();
  const [open, setOpen] = useState(false);
  const [lat, setLat] = useState('26.5265');
  const [lng, setLng] = useState('88.7230');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const recorded = () => setMessage(`Test action recorded (${sandboxRecords.length}). No production record changed and no residents contacted.`);
    window.addEventListener('myjpg-sandbox-operation', recorded);
    return () => window.removeEventListener('myjpg-sandbox-operation', recorded);
  }, []);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  };
  const button = 'rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 font-bold hover:bg-blue-50 dark:hover:bg-slate-800 disabled:opacity-50';
  return <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-4 space-y-3 text-xs text-left">
    <button type="button" aria-expanded={open} className="w-full text-left font-bold text-base flex items-center justify-between" onClick={() => setOpen(value => !value)}>
      <span><span className="text-[#007AFF] mr-2">‹/›</span>Developer Test Mode</span><span>{open ? '▴' : '▾'}</span>
    </button>
    <p className="text-slate-500">Explore and test MYJPG from any location. No developer account required.</p>
    {isSimulating && <p role="status" className="rounded-lg bg-blue-50 dark:bg-blue-950 p-2 font-bold text-blue-600 dark:text-blue-300">Public sandbox · {location?.locality} (Test location) · {serviceAreaStatus} coverage</p>}
    {open && <div className="space-y-3">
      <fieldset disabled={busy} className="space-y-3">
        <div className="flex items-center justify-between gap-2 border-t dark:border-white/10 pt-3">
          <span className="font-bold">Coverage mode</span>
          <div className="flex gap-2">
            <button type="button" aria-pressed={testCoverageMode === 'JALPAIGURI_CITY'} className={`${button} ${testCoverageMode === 'JALPAIGURI_CITY' ? 'bg-[#007AFF] text-white' : ''}`} onClick={() => setServiceAreaMode('JALPAIGURI_CITY')}>City</button>
            <button type="button" aria-pressed={testCoverageMode === 'JALPAIGURI_DISTRICT'} className={`${button} ${testCoverageMode === 'JALPAIGURI_DISTRICT' ? 'bg-[#007AFF] text-white' : ''}`} onClick={() => setServiceAreaMode('JALPAIGURI_DISTRICT')}>District</button>
          </div>
        </div>
        <p className="font-semibold">Simulate your location</p>
        <div className="grid grid-cols-2 gap-2">
          {(['JALPAIGURI', 'CHENNAI', 'KOLKATA', 'SILIGURI'] as const).map(preset => <button key={preset} type="button" className={`${button} ${preset === 'JALPAIGURI' ? 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300' : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300'}`} onClick={() => void run(async () => {
            await setSimulatedLocation(preset);
            replaceView(preset === 'JALPAIGURI' ? 'onboarding' : 'outside-area');
          })}>{preset === 'JALPAIGURI' ? '✓ ' : '× '}{preset[0] + preset.slice(1).toLowerCase()} ({preset === 'JALPAIGURI' ? 'Inside' : 'Outside'})</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label>Custom latitude<input className="w-full rounded-lg border p-2 dark:bg-slate-800" type="number" min="-90" max="90" step="any" value={lat} onChange={event => setLat(event.target.value)} /></label>
          <label>Custom longitude<input className="w-full rounded-lg border p-2 dark:bg-slate-800" type="number" min="-180" max="180" step="any" value={lng} onChange={event => setLng(event.target.value)} /></label>
        </div>
        <button type="button" className={button} onClick={() => void run(async () => {
          if (!lat.trim() || !lng.trim() || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || Math.abs(Number(lat)) > 90 || Math.abs(Number(lng)) > 180) throw new Error('Enter valid latitude and longitude.');
          await setCustomSimulatedLocation(Number(lat), Number(lng));
          replaceView('onboarding');
        })}>Apply custom test location</button>
        <button type="button" disabled={!isSimulating || serviceAreaStatus !== 'inside'} className="w-full rounded-xl bg-[#007AFF] py-3 text-white font-bold disabled:opacity-40" onClick={() => replaceView('onboarding')}>Continue to Onboarding</button>
        <button type="button" className={`${button} w-full`} onClick={() => void run(() => setSimulatedLocation('RESET'))}>Reset to Real Device GPS</button>
      </fieldset>
      <p className="text-slate-500">Test actions stay isolated. Emergency dispatch, blood requests, civic complaints, bookings and resident notifications never go to production from this sandbox. Normal sign-in and administrator permissions still apply.</p>
      {realDeviceLocation && <p className="text-slate-500">Real GPS: {realDeviceLocation.city || realDeviceLocation.locality || `${realDeviceLocation.lat.toFixed(5)}, ${realDeviceLocation.lng.toFixed(5)}`}. Simulation does not change this reading.</p>}
    </div>}
    {(message || sandboxError) && <p role="status" className="text-amber-700 dark:text-amber-300">{message || sandboxError}</p>}
  </section>;
}

export function DeveloperModePanel() {
  const { isSimulating, location, serviceAreaStatus, serverSandboxLocked, sandboxError } = useLocation();
  const { currentView } = useNav();
  const [open, setOpen] = useState(false);
  if ((!isSimulating && !serverSandboxLocked && !sandboxError) || (serviceAreaStatus !== 'inside' && !['safety-sos', 'sexual-violence-support', 'emergency'].includes(currentView))) return null;
  return <aside aria-label="Public sandbox mode" className="fixed bottom-20 right-3 z-[100] w-[min(360px,calc(100vw-24px))] rounded-2xl border border-blue-300 bg-white dark:bg-slate-900 shadow-xl text-xs">
    <button type="button" aria-expanded={open} className="w-full p-3 font-bold text-blue-600 text-left" onClick={() => setOpen(value => !value)}>
      {isSimulating ? `Public sandbox · ${location?.locality} (Test) · ${location?.lat.toFixed(4)}, ${location?.lng.toFixed(4)}` : 'Sandbox write lock · reset to resume production'} {open ? '▴' : '▾'}
    </button>
    {open && <div className="max-h-[65dvh] overflow-y-auto"><PublicSandboxControls /></div>}
  </aside>;
}
