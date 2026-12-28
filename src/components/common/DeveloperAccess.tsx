import React, { useRef, useState } from 'react';
import { useLocation } from '../../context/LocationContext';
import { useAuth } from '../../context/AuthContext';
import { useCommerce } from '../../context/CommerceContext';
import { CommerceTestingPanel } from '../commerce/CommerceTestingPanel';
import { BackendDiagnostics } from './BackendDiagnostics';
import { PushDiagnostics } from './PushSettings';

export function DeveloperAccess() {
  const { firebaseUser } = useAuth();
  const commerce = useCommerce();
  const { canUseDevSimulation, isSimulating, locationPermission, setSimulatedLocation, sandboxError } = useLocation();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (!canUseDevSimulation) return null;
  async function change() {
    setBusy(true);
    setMessage('');
    try {
      await setSimulatedLocation(isSimulating ? 'RESET' : 'JALPAIGURI');
      if (commerce.role === 'admin' && commerce.active === isSimulating) await commerce.changeMode(!isSimulating);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <details className="rounded-2xl border border-slate-200 bg-white p-4 text-left dark:border-slate-700 dark:bg-slate-900 dark:text-white">
    <summary className="min-h-11 cursor-pointer py-2 font-bold">Developer Test Mode</summary>
    <div className="grid gap-3 text-sm">
      <p>{isSimulating ? 'Predefined Jalpaiguri test location' : 'Real device location'}</p>
      <button type="button" role="switch" aria-checked={isSimulating} disabled={busy} onClick={() => void change()}
        className="min-h-12 rounded-xl bg-blue-700 px-3 font-bold text-white">
        {busy ? 'Updating…' : isSimulating ? 'Turn off test mode' : 'Turn on test mode'}
      </button>
      {(message || sandboxError) && <p role="status">{message || sandboxError}</p>}
      <CommerceTestingPanel />
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">System diagnostics</summary>
        <dl className="my-2 grid grid-cols-2 gap-2">
          <dt>Authentication</dt><dd>{firebaseUser ? 'Signed in' : 'Signed out'}</dd>
          <dt>Location permission</dt><dd>{locationPermission}</dd>
          <dt>App version</dt><dd>{import.meta.env.VITE_APP_VERSION || 'Web build'}</dd>
        </dl>
        <BackendDiagnostics />
        <PushDiagnostics />
      </details>
    </div>
  </details>;
}

export function DeveloperModePanel() {
  const { isSimulating, canUseDevSimulation } = useLocation();
  const dialog = useRef<HTMLDialogElement>(null);
  if (!isSimulating || !canUseDevSimulation) return null;
  return <>
    <button type="button" aria-label="Developer Test Mode" className="min-h-11 px-2 text-xs font-bold text-blue-700 dark:text-blue-300"
      onClick={() => dialog.current?.showModal()}>Test mode</button>
    <dialog ref={dialog} aria-label="Developer Test Mode" className="m-auto max-h-[80dvh] w-[min(92vw,26rem)] overflow-auto rounded-2xl bg-white dark:bg-slate-900 backdrop:bg-black/50">
      <form method="dialog"><button className="min-h-11 px-4 dark:text-white">Close</button></form>
      <DeveloperAccess />
    </dialog>
  </>;
}
