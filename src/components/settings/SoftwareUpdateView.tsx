import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import {
  applyWebUpdate,
  checkForUpdates,
  dismissUpdateSequence,
  getLastCheckedAt,
  getLoadedBuildSummary,
  hasCriticalOperation,
  type UpdateUiState,
} from '../../services/updateManager';
import type { NativeVersionInfo, UpdateManifest } from '../../config/appVersion';

export const SoftwareUpdateView: React.FC = () => {
  const { goBack } = useNav();
  const loaded = getLoadedBuildSummary();

  const [state, setState] = useState<UpdateUiState>('idle');
  const [manifest, setManifest] = useState<UpdateManifest | null>(null);
  const [nativeInfo, setNativeInfo] = useState<NativeVersionInfo | null>(null);
  const [message, setMessage] = useState<string>('');
  const [lastChecked, setLastChecked] = useState<string | null>(getLastCheckedAt());

  const runCheck = async () => {
    setState('checking');
    setMessage('');
    const result = await checkForUpdates();
    setState(result.state);
    setManifest(result.manifest);
    setNativeInfo(result.nativeInfo);
    setMessage(result.reason || '');
    setLastChecked(getLastCheckedAt());
  };

  useEffect(() => {
    void runCheck();
  }, []);

  const handleUpdateNow = async () => {
    if (!manifest) return;
    if (hasCriticalOperation()) {
      setMessage('An update is ready. Complete your current activity before restarting.');
      return;
    }
    try {
      setMessage('');
      await applyWebUpdate(manifest, (next) => setState(next));
    } catch (err) {
      setState('failed');
      setMessage(err instanceof Error ? err.message : 'Update failed. Your current version remains intact.');
    }
  };

  const busy = state === 'checking' || state === 'preparing' || state === 'downloading' || state === 'verifying' || state === 'restarting';

  return (
    <div className="min-h-screen bg-[#071525] pb-24 text-white">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-white/10 bg-[#071525]/95 px-4 py-3 backdrop-blur-md">
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          className="grid size-10 place-items-center rounded-xl border border-white/15 bg-white/5 hover:bg-white/10"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h1 className="text-lg font-extrabold">Software Update</h1>
          <p className="text-[11px] text-slate-400">Session-preserving web & app updates</p>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4">
        {/* Status Hero */}
        <section className="rounded-3xl border border-cyan-500/25 bg-gradient-to-br from-[#0D2B48] to-[#081A2E] p-6 text-center shadow-xl">
          <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-sky-500/15 text-sky-400">
            {state === 'up_to_date' || state === 'updated' ? (
              <CheckCircle2 className="size-9 text-emerald-400" />
            ) : state === 'offline' ? (
              <WifiOff className="size-9 text-amber-400" />
            ) : state === 'failed' || state === 'incompatible' ? (
              <AlertTriangle className="size-9 text-rose-400" />
            ) : state === 'rolled_back' ? (
              <RotateCcw className="size-9 text-amber-300" />
            ) : (
              <Smartphone className="size-9 text-sky-400" />
            )}
          </div>

          <h2 className="mt-4 text-xl font-extrabold">
            {state === 'checking' && 'Checking for updates...'}
            {state === 'up_to_date' && "You're up to date"}
            {state === 'updated' && 'Successfully updated'}
            {state === 'web_update_available' && 'New web update available'}
            {state === 'native_update_available' && 'Android app update required'}
            {state === 'preparing' && 'Preparing update...'}
            {state === 'downloading' && 'Downloading update...'}
            {state === 'verifying' && 'Verifying update integrity...'}
            {state === 'ready' && 'Update ready'}
            {state === 'restarting' && 'Restarting MYJPG...'}
            {state === 'failed' && 'Update failed'}
            {state === 'offline' && 'Connection unavailable'}
            {state === 'incompatible' && 'Incompatible application version'}
            {state === 'rolled_back' && 'Previous stable release restored'}
            {state === 'idle' && 'MYJPG Update Manager'}
          </h2>

          {busy && (
            <div className="mx-auto mt-4 h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-sky-400 to-cyan-300" />
            </div>
          )}

          {message && (
            <p className="mt-2 text-xs text-slate-300">{message}</p>
          )}

          <p className="mt-3 text-xs text-slate-400">
            Last checked: {lastChecked ? new Date(lastChecked).toLocaleString() : 'Never'}
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {state === 'web_update_available' && manifest ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleUpdateNow}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 px-6 text-sm font-extrabold text-white shadow-lg disabled:opacity-50"
                >
                  <Download className="size-4" />
                  Update Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismissUpdateSequence(manifest.releaseSequence);
                    setState('up_to_date');
                  }}
                  className="min-h-12 rounded-xl border border-white/20 bg-white/5 px-5 text-sm font-bold text-slate-200"
                >
                  Update Later
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={runCheck}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 text-sm font-extrabold text-white hover:bg-sky-500 disabled:opacity-50"
              >
                <RefreshCw className={`size-4 ${state === 'checking' ? 'animate-spin' : ''}`} />
                Check for Updates
              </button>
            )}
          </div>
        </section>

        {/* Version Details */}
        <section className="rounded-2xl border border-white/10 bg-[#0D2136] p-4 space-y-3 text-sm">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-sky-400">Version Details</h3>
          <div className="flex justify-between">
            <span className="text-slate-400">Installed Android version</span>
            <span className="font-bold">
              {nativeInfo ? `${nativeInfo.versionName} (${nativeInfo.versionCode})` : 'Web browser'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Loaded web version</span>
            <span className="font-bold">{loaded.webVersion} · #{loaded.releaseSequence}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Latest available web</span>
            <span className="font-bold text-sky-300">
              {manifest ? `${manifest.webVersion} · #${manifest.releaseSequence}` : '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Build ID</span>
            <span className="font-mono text-xs text-slate-300">{loaded.buildId}</span>
          </div>
        </section>

        {/* Release Notes */}
        {manifest && manifest.releaseNotes.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-[#0D2136] p-4 space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-sky-400">Release Notes</h3>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-300">
              {manifest.releaseNotes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Session Preservation Assurance */}
        <section className="flex items-start gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-950/30 p-4 text-xs text-emerald-200">
          <ShieldCheck className="size-5 shrink-0 text-emerald-400" />
          <p>
            Compatible web updates preserve your Firebase sign-in session, profile, language, theme, shopping cart, and orders.
            Genuine native Android updates use official app upgrades when required.
          </p>
        </section>
      </main>
    </div>
  );
};
