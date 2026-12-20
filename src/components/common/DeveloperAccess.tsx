import React, { useEffect, useState } from 'react';
import { useLocation } from '../../context/LocationContext';
import { useAuth } from '../../context/AuthContext';
import { validateServiceArea } from '../../utils/serviceArea';
import { useNav } from '../../context/NavigationContext';
import { sandboxRecords } from '../../lib/developerTestMode';

export function DeveloperAccess() { return <PublicSandboxControls />; }

function PublicSandboxControls({ expanded = false, onSelected }: { expanded?: boolean; onSelected?: () => void }) {
  const { replaceView } = useNav();
  const { isAuthenticated, isProfileComplete } = useAuth();
  const { isSimulating, location, locationMode, realDeviceLocation, serviceAreaStatus, testCoverageMode, setServiceAreaMode,
    setSimulatedLocation, setCustomSimulatedLocation, sandboxError } = useLocation();
  const insidePostLocationView = isAuthenticated ? (isProfileComplete ? 'home' : 'profile-setup') : 'onboarding';
  const isInitializing = locationMode === 'TEST_INITIALIZING';
  const [open, setOpen] = useState(expanded);
  const [changing, setChanging] = useState(false);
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
    {open && !isSimulating && <p className="text-slate-500">Explore and test MYJPG from any location. No developer account required.</p>}
    {open && isSimulating && <p role="status" className="rounded-lg bg-blue-50 dark:bg-blue-950 p-2 font-bold text-blue-600 dark:text-blue-300">Test mode · {location?.locality || location?.city || 'Selected area'} · {serviceAreaStatus} coverage</p>}
    {open && <div className="space-y-3">
      <fieldset disabled={busy || isInitializing} className="space-y-3">
        {(busy || isInitializing) && (
          <p role="status" className="rounded-lg bg-blue-50 dark:bg-blue-950/60 p-2 font-semibold text-[#007AFF] dark:text-blue-300 flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-[#007AFF] border-t-transparent animate-spin" aria-hidden="true" />
            <span>{isInitializing ? 'Starting sandbox test mode...' : 'Updating test location...'}</span>
          </p>
        )}
        {isSimulating && !changing && <button type="button" className={button} onClick={() => setChanging(true)}>Change Test Location</button>}
        {(!isSimulating || changing) && <>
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
            setOpen(false); onSelected?.();
            replaceView(preset === 'JALPAIGURI' ? insidePostLocationView : 'outside-area');
          })}>{preset === 'JALPAIGURI' ? '✓ ' : '× '}{preset[0] + preset.slice(1).toLowerCase()} ({preset === 'JALPAIGURI' ? 'Inside' : 'Outside'})</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label>Custom latitude<input className="w-full rounded-lg border p-2 dark:bg-slate-800" type="number" min="-90" max="90" step="any" value={lat} onChange={event => setLat(event.target.value)} /></label>
          <label>Custom longitude<input className="w-full rounded-lg border p-2 dark:bg-slate-800" type="number" min="-180" max="180" step="any" value={lng} onChange={event => setLng(event.target.value)} /></label>
        </div>
        <button type="button" className={button} onClick={() => void run(async () => {
          if (!lat.trim() || !lng.trim() || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || Math.abs(Number(lat)) > 90 || Math.abs(Number(lng)) > 180) throw new Error('Enter valid latitude and longitude.');
          await setCustomSimulatedLocation(Number(lat), Number(lng));
          setOpen(false); onSelected?.();
          replaceView(validateServiceArea(Number(lat), Number(lng), testCoverageMode).isInside ? insidePostLocationView : 'outside-area');
        })}>Apply custom test location</button>
        </>}
        <button type="button" className={`${button} w-full`} onClick={() => void run(() => setSimulatedLocation('RESET'))}>Use Real GPS</button>
        {isSimulating && <button type="button" className={button} onClick={() => void run(() => setSimulatedLocation('RESET'))}>Exit Test Mode</button>}
      </fieldset>
      {!isSimulating && <p className="text-slate-500">Test actions stay isolated. Emergency dispatch, blood requests, civic complaints, bookings and resident notifications never go to production from this sandbox. Normal sign-in and administrator permissions still apply.</p>}
      {!isSimulating && realDeviceLocation && <p className="text-slate-500">Real GPS: {realDeviceLocation.city || realDeviceLocation.locality || 'Current device location'}. Simulation does not change this reading.</p>}
    </div>}
    {(message || sandboxError) && <p role="status" className="text-amber-700 dark:text-amber-300">{message || sandboxError}</p>}
  </section>;
}

export function DeveloperModePanel() {
  const { isSimulating } = useLocation();
  const dialog = React.useRef<HTMLDialogElement>(null);
  if (!isSimulating) return null;
  return <>
    <button aria-label="Developer Test Mode" className="min-h-11 min-w-11 text-blue-600 font-bold" onClick={() => dialog.current?.showModal()}>&lt;/&gt;</button>
    <dialog ref={dialog} aria-label="Developer Test Mode" className="mx-auto mt-auto mb-0 w-[min(92vw,25rem)] max-h-[80dvh] overflow-auto rounded-2xl bg-white dark:bg-slate-900 backdrop:bg-black/40">
      <form method="dialog"><button className="float-right px-4 py-3 dark:text-white">Close</button></form>
      <PublicSandboxControls expanded onSelected={() => dialog.current?.close()} />
    </dialog>
  </>;
}
