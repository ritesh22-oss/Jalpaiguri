import { useEffect, useState } from 'react';
import { GoogleAuthProvider, reauthenticateWithPopup } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { APP_VERSION, COMMERCE_API_VERSION } from '../../lib/commerceApiVersion';
import { previewRequest } from '../../lib/previewRequest';

type Release = {
  commit: string; summary: string; status: string; frontendVersion: string; backendVersion: string;
  apiVersion: string; tests: string; lastResult?: string; recordedAt?: { _seconds?: number };
  previousDeployment?: string; deployment?: string;
};
type History = { current: { latest?: string; published?: string; activeRequest?: string }; releases: Release[] };
const control = 'min-h-11 rounded-lg border border-white/25 px-3 py-2 text-sm font-semibold disabled:opacity-50';

export function DeveloperCentre({ onExit, onPreview, busy, issue }: { onExit: () => Promise<void>; onPreview: () => void; busy: boolean; issue: string }) {
  const [history, setHistory] = useState<History>();
  const [health, setHealth] = useState<{ production: string; staging: string }>({ production: 'Checking…', staging: 'Checking…' });
  const [message, setMessage] = useState('');
  const [bug, setBug] = useState('');
  const [working, setWorking] = useState(false);
  const refresh = async () => { setHistory(await previewRequest('/releases')); };
  useEffect(() => {
    const controller = new AbortController();
    void previewRequest('/releases', { signal: controller.signal }).then(setHistory).catch(error => {
      if (!controller.signal.aborted) setMessage(error.message);
    });
    void previewRequest('/health', { signal: controller.signal }).then(report => {
      const describe = (entry: { status: string; appVersion?: string }) => entry.status === 'ok'
        ? `${entry.appVersion || 'Version unreported'} · healthy` : entry.status;
      if (!controller.signal.aborted) setHealth({ production: describe(report.production), staging: describe(report.staging) });
    }).catch(() => {
      if (!controller.signal.aborted) setHealth({ production: 'Unavailable', staging: 'Unavailable' });
    });
    const timer = window.setInterval(() => void previewRequest('/releases', { signal: controller.signal }).then(setHistory).catch(() => {}), 15_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);

  async function decide(action: 'approve' | 'reject' | 'rollback', release: Release) {
    if (!window.confirm(`${action} release ${release.commit.slice(0, 12)}?`)) return;
    const user = auth.currentUser;
    if (!user) return;
    setWorking(true);
    setMessage('');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await reauthenticateWithPopup(user, provider);
      await previewRequest('/session', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken(true)}` } });
      const result = await previewRequest(`/releases/${release.commit}/decision`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }),
      });
      setMessage(result.status === 'queued' ? 'Release runner requested. The result will appear in deployment history.' : 'Candidate rejected.');
      await refresh();
    } catch (error) { setMessage((error as Error).message); }
    finally { setWorking(false); }
  }

  return <div role="dialog" aria-modal="true" aria-label="Developer Centre" className="fixed inset-0 z-[90] overflow-auto bg-slate-950/95 p-4 pt-14 text-white">
    <main className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">Developer Centre</h1>
      <dl className="grid grid-cols-2 gap-2 rounded-xl border border-white/15 p-3 text-sm">
        <dt>Production</dt><dd>{health.production}</dd>
        <dt>Staging frontend</dt><dd>{APP_VERSION}</dd>
        <dt>Staging backend</dt><dd>{health.staging}</dd>
        <dt>API compatibility</dt><dd>{COMMERCE_API_VERSION}</dd>
        <dt>Staging Firebase</dt><dd className="break-all">{import.meta.env.VITE_FIREBASE_PROJECT_ID}</dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <button className={control} onClick={onPreview}>Open Developer Preview</button>
        <button className={control} disabled={busy || working} onClick={() => void onExit()}>Exit Developer Mode</button>
      </div>
      {issue && <p role="alert">{issue}</p>}
      <section className="space-y-2">
        <h2 className="font-bold">Deployment history</h2>
        {!history?.releases.length && <p className="text-sm text-slate-300">No tested release candidates have been registered.</p>}
        {history?.releases.map(release => <details key={release.commit} className="rounded-xl border border-white/20 p-3"
          open={release.commit === history.current.latest || undefined}>
          <summary className="cursor-pointer font-semibold">{release.commit.slice(0, 12)} · {release.status.replaceAll('_', ' ')}</summary>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm">{release.summary}</p>
          <p className="my-2 text-xs text-slate-300">Tests {release.tests} · Frontend {release.frontendVersion} · Backend {release.backendVersion} · API {release.apiVersion}</p>
          {release.lastResult && <p className="text-sm">{release.lastResult.replaceAll('_', ' ')}</p>}
          {release.commit === history.current.latest && ['pending_review', 'failed'].includes(release.status) && <div className="flex flex-wrap gap-2">
            <button className={control} disabled={working || Boolean(history.current.activeRequest)} onClick={() => void decide('approve', release)}>{release.status === 'failed' ? 'Retry Release' : 'Approve Release'}</button>
            <button className={control} disabled={working || Boolean(history.current.activeRequest)} onClick={() => void decide('reject', release)}>Reject Release</button>
          </div>}
          {release.commit === history.current.published && release.previousDeployment && <button className={control}
            disabled={working || Boolean(history.current.activeRequest)} onClick={() => void decide('rollback', release)}>Request Rollback</button>}
        </details>)}
      </section>
      <form className="space-y-2" onSubmit={async event => {
        event.preventDefault();
        try {
          await previewRequest('/bugs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: bug }) });
          setBug(''); setMessage('Bug report saved to staging.');
        } catch (error) { setMessage((error as Error).message); }
      }}>
        <label htmlFor="private-bug" className="font-bold">Report Bug</label>
        <textarea id="private-bug" className="block min-h-20 w-full rounded-lg border border-white/20 bg-slate-900 p-2" required maxLength={2000} value={bug} onChange={event => setBug(event.target.value)}/>
        <button className={control}>Save bug report</button>
      </form>
      {message && <p role="status" className="whitespace-pre-wrap">{message}</p>}
    </main>
  </div>;
}
