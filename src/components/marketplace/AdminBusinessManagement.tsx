import React, { useEffect, useState } from 'react';
import { marketRequest, marketWrite } from '../../services/marketplace';
import type { BusinessApplication, BusinessType, Pricing } from '../../types/marketplace';
import { ApplicationDetails, BusinessRegistration, priceLabel } from './BusinessRegistration';
import { control, field, panel, primary } from './MarketplaceView';

const tabs = [
  ['All applications', ''],
  ['Pending review', 'status=submitted'],
  ['Under review', 'status=under_review'],
  ['Payment verification', 'status=awaiting_payment'],
  ['Active businesses', 'publication=published'],
  ['Suspended businesses', 'publication=suspended'],
  ['Rejected applications', 'status=rejected'],
] as const;

function possibleActions(app: BusinessApplication): [string, string][] {
  if (app.publication === 'revoked') return [];
  const actions: [string, string][] = [];
  if (['submitted', 'under_review', 'changes_requested'].includes(app.status)) {
    actions.push(['review', 'Start review'], ['changes', 'Request changes'], ['reject', 'Reject'],
      ['approve', 'Verify ownership and approve'], ['complimentary', 'Verify ownership and waive fee']);
  }
  if (app.status === 'awaiting_payment') {
    actions.push(['complimentary', 'Waive fee']);
    if (app.payment.status === 'reported') actions.push(['verify_payment', 'Verify receipt']);
  }
  if (['due', 'reported', 'verified'].includes(app.payment.status)) actions.push(['cancel_payment', 'Record payment cancellation or refund']);
  if (app.publication === 'suspended') actions.push(['reinstate', 'Reinstate for review']);
  else if (app.status === 'approved') {
    if (app.publication === 'published') actions.push(['unpublish', 'Unpublish']);
    else if (!app.removalRequested) actions.push(['publish', 'Publish listing']);
    actions.push(['suspend', 'Suspend']);
  }
  actions.push(['revoke', 'Revoke']);
  return actions;
}

function Settings({ type, offer, manualEnabled }: { type: BusinessType; offer: Pricing; manualEnabled: boolean }) {
  const [draft, setDraft] = useState(offer);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  return <form className="space-y-2 p-3" onSubmit={async event => {
    event.preventDefault(); setSaving(true); setStatus('');
    try { setDraft(await marketWrite<Pricing>(`/admin/settings/${type}`, 'PUT', draft)); setStatus('Saved'); }
    catch (error) { setStatus((error as Error).message); }
    finally { setSaving(false); }
  }}>
    <h3 className="font-bold">{type === 'shop' ? 'Shop pricing' : 'Food business pricing'}</h3>
    <label className="block text-sm">Payment mode<select className={field} value={draft.mode} onChange={e => setDraft({ ...draft, mode: e.target.value as Pricing['mode'], amountPaise: 0 })}>
      <option value="unconfigured">Unconfigured</option><option value="configured_free">No fee</option><option value="manual" disabled={!manualEnabled}>Manual payment</option>
    </select></label>
    {draft.mode === 'manual' && <>
      <label className="block text-sm">Fee in INR<input className={field} type="number" min="0.01" max="100000" step="0.01" required value={draft.amountPaise / 100} onChange={e => setDraft({ ...draft, amountPaise: Math.round(Number(e.target.value) * 100) })}/></label>
      <label className="block text-sm">Payment instructions<textarea className={field} required maxLength={600} value={draft.instructions} onChange={e => setDraft({ ...draft, instructions: e.target.value })}/></label>
    </>}
    <label className="block text-sm">Validity in days<input className={field} type="number" min={1} max={3650} placeholder="Leave blank for no expiry" value={draft.validityDays ?? ''} onChange={e => setDraft({ ...draft, validityDays: e.target.value ? Number(e.target.value) : null })}/></label>
    <button className={primary} disabled={saving}>Save pricing</button>{status && <p role="status" className="text-sm">{status}</p>}
  </form>;
}

export function AdminBusinessManagement() {
  const [tab, setTab] = useState(0);
  const [queue, setQueue] = useState<BusinessApplication[]>([]);
  const [cursor, setCursor] = useState('');
  const [next, setNext] = useState('');
  const [selected, setSelected] = useState<BusinessApplication | null>(null);
  const [registration, setRegistration] = useState<BusinessType | null>(null);
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [reconciled, setReconciled] = useState(false);
  const [revision, setRevision] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<{ shop: Pricing; food: Pricing; manualEnabled: boolean } | null>(null);
  const [activity, setActivity] = useState<{ id: string; actorUid: string; action: string; reason: string }[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(tabs[tab][1]);
    if (cursor) params.set('cursor', cursor);
    marketRequest<{ applications: BusinessApplication[]; next: string | null }>(`/admin/applications?${params}`, { signal: controller.signal })
      .then(page => { if (!controller.signal.aborted) { setQueue(page.applications); setNext(page.next || ''); } })
      .catch(err => { if (!controller.signal.aborted) setFeedback(err.message); });
    return () => controller.abort();
  }, [tab, cursor, revision]);

  if (registration) return <div>
    <button className={control} type="button" onClick={() => { setRegistration(null); setRevision(n => n + 1); }}>Return to applications</button>
    <BusinessRegistration type={registration} manualRegistration onSubmitted={() => { setRegistration(null); setRevision(n => n + 1); }}/>
  </div>;
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <button type="button" className={control} onClick={() => setRegistration('shop')}>Register authorized shop</button>
      <button type="button" className={control} onClick={() => setRegistration('food')}>Register authorized food business</button>
      <button type="button" className={control} onClick={async () => {
        try { setSettings(settings ? null : await marketRequest('/admin/settings')); }
        catch (error) { setFeedback((error as Error).message); }
      }}>Pricing settings</button>
    </div>
    {settings && <div className={`${panel} grid sm:grid-cols-2`}>
      <Settings type="shop" offer={settings.shop} manualEnabled={settings.manualEnabled}/>
      <Settings type="food" offer={settings.food} manualEnabled={settings.manualEnabled}/>
    </div>}
    <div className="flex flex-wrap gap-2">{tabs.map(([label], index) =>
      <button type="button" key={label} className={tab === index ? primary : control} onClick={() => { setTab(index); setCursor(''); setSelected(null); }}>{label}</button>)}</div>
    {queue.length === 0 && <p className="text-sm">No applications in this view.</p>}
    <ul className="grid gap-2 sm:grid-cols-2">{queue.map(app => <li key={app.id}>
      <button type="button" className={`${control} w-full text-left`} onClick={() => { setSelected(app); setAction(''); setActivity([]); setFeedback(''); }}>
        {app.details.name} · {app.details.type}<span className="block text-xs">{app.status.replaceAll('_', ' ')} / {app.publication}</span>
      </button>
    </li>)}</ul>
    {cursor && <button type="button" className={control} onClick={() => setCursor('')}>First page</button>}
    {next && <button type="button" className={control} onClick={() => setCursor(next)}>Next page</button>}
    {selected && <section className={`${panel} space-y-3 p-4`}>
      <h3 className="font-black">{selected.details.name}</h3>
      <p className="break-all text-xs">Owner UID {selected.ownerId} · {selected.source.replaceAll('_', ' ')}</p>
      <ApplicationDetails id={selected.id} details={selected.details} showMedia/>
      <p className="text-sm">{priceLabel(selected.pricing)} · Payment {selected.payment.status}{selected.payment.transaction && ` · ${selected.payment.transaction}`}</p>
      {selected.review && <p className="text-sm">{selected.review}</p>}
      <form className="space-y-2" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setFeedback('');
        try {
          const updated = await marketWrite<BusinessApplication>(`/applications/${selected.id}/action`, 'POST', { action, reason, receiptConfirmed: reconciled });
          setSelected(updated); setRevision(n => n + 1); setAction(''); setReason(''); setReconciled(false); setActivity([]);
          setFeedback(`Saved · ${updated.status.replaceAll('_', ' ')} / ${updated.publication}`);
        } catch (err) { setFeedback((err as Error).message); }
        finally { setBusy(false); }
      }}>
        <select className={field} aria-label="Business action" required value={action} onChange={e => setAction(e.target.value)}>
          <option value="">Select an action</option>{possibleActions(selected).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        {action && !['review', 'publish', 'unpublish'].includes(action) && <textarea className={field} aria-label="Evidence or reason" placeholder="Evidence or reason" maxLength={600} required value={reason} onChange={e => setReason(e.target.value)}/>}
        {action === 'verify_payment' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" required checked={reconciled} onChange={e => setReconciled(e.target.checked)}/>I verified receipt and the exact amount against the payment account.</label>}
        <button className={primary} disabled={!action || busy}>Save action</button>
      </form>
      <button type="button" className={control} onClick={async () => {
        try { setActivity(await marketRequest(`/admin/audit?id=${selected.id}`)); }
        catch (err) { setFeedback((err as Error).message); }
      }}>View audit trail</button>
      {activity.length > 0 && <ul className="space-y-1 break-words text-xs">{activity.map(item =>
        <li key={item.id}>{item.action} · {item.actorUid}{item.reason && ` · ${item.reason}`}</li>)}</ul>}
    </section>}
    {feedback && <p role="status" className="text-sm">{feedback}</p>}
  </div>;
}
