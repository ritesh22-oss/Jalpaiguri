import { useNav } from '../../context/NavigationContext';
import { ViewType } from '../../types';
import { validateServiceArea } from '../../utils/serviceArea';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { isDeveloperTestMode, sandboxRecords } from '../../lib/developerTestMode';

export function DeveloperAccess() {
  const { loginWithGoogle, firebaseUser } = useAuth();
  const { canUseDevSimulation, developerAuthPending } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (canUseDevSimulation) return <p className="text-xs text-blue-600">Developer Access authorized. Open Developer Mode to choose a location.</p>;
  return <section className="rounded-2xl border border-blue-200 dark:border-white/10 bg-white dark:bg-slate-900 p-4 space-y-2 text-sm">
    <h2 className="font-bold">Developer Access</h2>
    <p className="text-xs text-slate-500">Approved Firebase accounts can sign in from any location.</p>
    <button type="button" disabled={busy || developerAuthPending} className="rounded-xl bg-[#007AFF] px-4 py-2 text-white disabled:opacity-50" onClick={async () => {
      setBusy(true); setError('');
      try {
        const result = await loginWithGoogle();
        if (!result.success) throw new Error(result.message || 'Google sign-in failed.');
      } catch (err) { setError(err instanceof Error ? err.message : 'Sign-in failed.'); }
      finally { setBusy(false); }
    }}>{busy ? 'Signing in…' : 'Sign in as Developer'}</button>
    {firebaseUser && !developerAuthPending && <p role="status" className="text-xs text-slate-500">This account is not authorized for Developer Mode. Ask the project owner to approve its Firebase UID or developer claim.</p>}
    {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
  </section>;
}

export function DeveloperModePanel() {
  const { navigate, replaceView } = useNav();
  const { canUseDevSimulation, developerAuthPending, isSimulating, location, serviceAreaStatus,
    setSimulatedLocation, setCustomSimulatedLocation, setServiceAreaMode, serviceAreaMode } = useLocation();
  const [open, setOpen] = useState(false);
  const [lat, setLat] = useState('26.5265');
  const [lng, setLng] = useState('88.7230');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const update = () => setMessage(`Sandbox operation recorded (${sandboxRecords.length}). No production record changed.`);
    window.addEventListener('myjpg-sandbox-operation', update);
    return () => window.removeEventListener('myjpg-sandbox-operation', update);
  }, []);
  if (!canUseDevSimulation || developerAuthPending) return null;
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Developer operation failed.'); }
    finally { setBusy(false); }
  };
  const button = 'rounded-lg border border-blue-200 dark:border-slate-600 px-2 py-2 hover:bg-blue-50 dark:hover:bg-slate-700 disabled:opacity-50';
  return <aside aria-label="Developer Mode" className="fixed bottom-20 right-3 z-[100] w-[min(340px,calc(100vw-24px))] rounded-2xl border border-blue-300 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xl text-xs">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full p-3 text-left font-bold text-blue-600">
      Developer Mode · {isSimulating ? `${location?.locality} (${serviceAreaStatus}) · ${location?.lat.toFixed(4)}, ${location?.lng.toFixed(4)}` : isDeveloperTestMode() ? 'Test session locked · choose location or reset' : 'Real Device GPS'} {open ? '▾' : '▴'}
    </button>
    {open && <div className="p-3 pt-0 space-y-3 max-h-[65dvh] overflow-y-auto">
      <p>Simulated operations stay in this tab. Emergency dispatch, calls, SMS and production API writes are disabled in test mode.</p>
      <label className="block">Inspect screen
        <select aria-label="Inspect application screen" className="w-full border rounded p-2 dark:bg-slate-800" defaultValue="" onChange={event => {
          if (event.target.value) navigate(event.target.value as ViewType, { developerInspect: true });
          event.target.value = '';
        }}>
          <option value="">Choose a screen…</option>
          <option value="home">Home</option>
          <option value="shop-marketplace">Shops</option>
          <option value="workers">Local services</option>
          <option value="medical">Healthcare</option>
          <option value="profile">Profile</option>
          <option value="auth">Authentication</option>
          <option value="phone-auth">Phone authentication</option>
          <option value="onboarding">Onboarding</option>
          <option value="admin-dashboard">Administration (account permissions apply)</option>
          <option value="merchant-dashboard">Merchant dashboard (account permissions apply)</option>
          <option value="restaurant-dashboard">Restaurant dashboard (account permissions apply)</option>
        </select>
      </label>
      <fieldset disabled={busy} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {(['JALPAIGURI', 'CHENNAI', 'KOLKATA', 'SILIGURI'] as const).map(preset => <button key={preset} type="button" className={button} onClick={() => void run(async () => { await setSimulatedLocation(preset); replaceView(preset === 'JALPAIGURI' ? 'home' : 'outside-area'); })}>{preset[0] + preset.slice(1).toLowerCase()} ({preset === 'JALPAIGURI' ? 'Inside' : 'Outside'})</button>)}
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={!isSimulating} aria-pressed={serviceAreaMode === 'JALPAIGURI_CITY'} className={button} onClick={() => setServiceAreaMode('JALPAIGURI_CITY')}>City coverage mode</button>
          <button type="button" disabled={!isSimulating} aria-pressed={serviceAreaMode === 'JALPAIGURI_DISTRICT'} className={button} onClick={() => setServiceAreaMode('JALPAIGURI_DISTRICT')}>District coverage mode</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label>Latitude<input className="w-full border rounded p-2 dark:bg-slate-800" type="number" min="-90" max="90" step="any" value={lat} onChange={e => setLat(e.target.value)} /></label>
          <label>Longitude<input className="w-full border rounded p-2 dark:bg-slate-800" type="number" min="-180" max="180" step="any" value={lng} onChange={e => setLng(e.target.value)} /></label>
        </div>
        <button type="button" className={button} onClick={() => {
          if (!lat.trim() || !lng.trim() || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || Math.abs(Number(lat)) > 90 || Math.abs(Number(lng)) > 180) { setMessage('Enter valid latitude and longitude.'); return; }
          void run(async () => { await setCustomSimulatedLocation(Number(lat), Number(lng)); replaceView(validateServiceArea(Number(lat), Number(lng), serviceAreaMode).isInside ? 'home' : 'outside-area'); });
        }}>Apply custom coordinates</button>
        <button type="button" className={`${button} w-full`} onClick={() => void run(() => setSimulatedLocation('RESET'))}>Reset to Real Device GPS</button>
      </fieldset>
      {message && <p role="status">{message}</p>}
    </div>}
  </aside>;
}
