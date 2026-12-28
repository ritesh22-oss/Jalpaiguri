import { useState } from 'react';
import { apiBaseUrl, apiUrl } from '../../lib/apiUrl';
import { APP_VERSION, COMMERCE_API_VERSION } from '../../lib/commerceApiVersion';
import { recentBackendFailures } from '../../lib/backendDiagnostics';
import { useLocation } from '../../context/LocationContext';

type Health = {
  status?: string;
  appVersion?: string;
  apiVersion?: string;
  commit?: string;
  services?: { marketplace?: string; earn?: string };
};

export function BackendDiagnostics() {
  const { canUseDevSimulation } = useLocation();
  const [result, setResult] = useState<{ http: number; health: Health }>();
  const [failure, setFailure] = useState('');
  const [recent, setRecent] = useState(recentBackendFailures);
  const [busy, setBusy] = useState(false);
  if (!canUseDevSimulation) return null;
  async function refresh() {
    setBusy(true);
    setFailure('');
    setRecent(recentBackendFailures());
    try {
      const reply = await fetch(apiUrl('/api/health'), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      setResult({ http: reply.status, health: await reply.json() });
    } catch {
      setResult(undefined);
      setFailure('The API health endpoint could not be reached or returned an invalid response.');
    } finally { setBusy(false); }
  }
  return <section aria-label="API diagnostics" className="space-y-2">
    <h3 className="font-bold">API diagnostics</h3>
    <dl className="grid grid-cols-2 gap-2 break-words text-xs">
      <dt>App version</dt><dd>{APP_VERSION}</dd>
      <dt>Requested API version</dt><dd>{COMMERCE_API_VERSION}</dd>
      <dt>API origin</dt><dd>{apiBaseUrl() || window.location.origin}</dd>
      {result && <>
        <dt>Backend status</dt><dd>HTTP {result.http} · {result.health.status ?? 'unknown'}</dd>
        <dt>Backend version</dt><dd>{result.health.appVersion ?? 'unreported'}</dd>
        <dt>Backend API version</dt><dd>{result.health.apiVersion ?? 'unreported'}</dd>
        <dt>Deployment commit</dt><dd>{result.health.commit ?? 'unreported'}</dd>
        <dt>Marketplace</dt><dd>{result.health.services?.marketplace ?? 'unreported'}</dd>
        <dt>MYJPG Earn</dt><dd>{result.health.services?.earn ?? 'unreported'}</dd>
      </>}
    </dl>
    <button type="button" disabled={busy} onClick={() => void refresh()} className="min-h-11 rounded-xl bg-blue-700 px-3 font-semibold text-white">
      {busy ? 'Checking…' : 'Check backend'}
    </button>
    {failure && <p role="alert">{failure}</p>}
    {recent.length > 0 && <ul aria-label="Recent API failures" className="space-y-1 break-words text-xs">
      {recent.map((item, index) => <li key={`${item.at}-${index}`}>{item.route} · {item.status ?? 'network error'}{item.code ? ` · ${item.code}` : ''}</li>)}
    </ul>}
  </section>;
}
