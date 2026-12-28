import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Star,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { formatPaise } from '../../utils/commercePricing';
import { commerceFetch, useCommerce, watchCommerceSignal } from '../../context/CommerceContext';
import type { EarnDashboardSummary, OrderStatus } from '../../types/commerce';

export const EarnDashboardView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { firebaseUser } = useAuth();
  const commerce = useCommerce();
  const isDemo = commerce.active && commerce.role === 'partner';

  const [summary, setSummary] = useState<EarnDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('50');
  const [pinInput, setPinInput] = useState<Record<string, string>>({});
  const [actionBusy, setActionBusy] = useState(false);
  const refreshRequest = useRef<AbortController | undefined>(undefined);
  const [jobAlert, setJobAlert] = useState(false);
  const [sharingOrderId, setSharingOrderId] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    refreshRequest.current?.abort();
    const controller = new AbortController();
    refreshRequest.current = controller;
    try {
      const data = await commerceFetch<EarnDashboardSummary>(`/api/earn/dashboard${isDemo ? '?demo=1' : ''}`, undefined, 'GET', controller.signal);
      if (!controller.signal.aborted) { setSummary(data); setError(null); }
    } catch (err) {
      if (!controller.signal.aborted) setError((err as Error).message);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [isDemo, firebaseUser?.uid]);

  useEffect(() => {
    setSummary(null);
    setJobAlert(false);
    setLoading(true);
    void fetchDashboard();
    const uid = firebaseUser?.uid;
    const cleanups = isDemo && uid ? [
      watchCommerceSignal(uid, fetchDashboard),
      watchCommerceSignal('jobs', fetchDashboard),
    ] : [];
    return () => {
      cleanups.forEach(stop => stop());
      refreshRequest.current?.abort();
    };
  }, [isDemo, firebaseUser?.uid, fetchDashboard]);

  const latestJobs = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!summary?.isDemoMode) { latestJobs.current = null; return; }
    const ids = new Set(summary.opportunities.map(job => job.id));
    if (latestJobs.current && [...ids].some(id => !latestJobs.current?.has(id))) setJobAlert(true);
    if (!ids.size) setJobAlert(false);
    latestJobs.current = ids;
  }, [summary]);

  useEffect(() => {
    if (!isDemo || !summary) return;
    const thresholds = [
      ...summary.recentEntries.filter(e => e.status === 'pending_clearance').map(e => Date.parse(e.clearanceAt || '')),
      ...summary.opportunities.map(job => Date.parse(job.expiresAt)),
    ].filter(time => Number.isFinite(time));
    if (!thresholds.length) return;
    const timer = window.setTimeout(fetchDashboard, Math.max(750, Math.min(...thresholds) - Date.now() + 100));
    return () => window.clearTimeout(timer);
  }, [isDemo, summary, fetchDashboard]);

  async function act(operation: () => Promise<unknown>, message: string) {
    setActionBusy(true);
    setActionStatus(null);
    try {
      await operation();
      setActionStatus(message);
      void fetchDashboard();
    } catch (err) {
      setActionStatus((err as Error).message);
    } finally { setActionBusy(false); }
  }

  const toggleAvailability = () => {
    if (!summary?.partner) return;
    const availableForWork = !summary.partner.availableForWork;
    void act(() => commerceFetch(isDemo ? '/api/earn/demo/availability' : '/api/earn/availability',
      { availableForWork }, isDemo ? 'PATCH' : 'POST'), 'Availability updated.');
  };

  const requestDelivery = (jobId: string) => void act(() =>
    commerceFetch(`/api/earn/opportunities/${jobId}/request`, {}), 'Delivery request sent to the test merchant.');

  const transition = (orderId: string, status: OrderStatus) => void act(() =>
    commerceFetch(`/api/commerce/orders/${orderId}/transition`, { status, pin: pinInput[orderId] }),
    'Delivery status updated.');

  const mayShare = Boolean(sharingOrderId &&
    summary?.activeOrders?.some(order => order.id === sharingOrderId && order.status === 'out_for_delivery'));
  useEffect(() => {
    if (!isDemo || !sharingOrderId || !mayShare || !navigator.geolocation) return;
    const controller = new AbortController();
    let lastSent = 0;
    const watch = navigator.geolocation.watchPosition(position => {
      if (Date.now() - lastSent < 12_000) return;
      lastSent = Date.now();
      void commerceFetch(`/api/commerce/orders/${sharingOrderId}/location`, {
        lat: position.coords.latitude, lng: position.coords.longitude,
      }, 'POST', controller.signal).then(() => {
        if (!controller.signal.aborted) setActionStatus('Current delivery location shared.');
      }).catch(error => {
        if (!controller.signal.aborted) setActionStatus(error.message);
      });
    }, () => {
      setActionStatus('Allow location access to share your position.');
      setSharingOrderId(null);
    }, { timeout: 12000, enableHighAccuracy: true });
    return () => { controller.abort(); navigator.geolocation.clearWatch(watch); };
  }, [isDemo, sharingOrderId, mayShare]);

  const shareLocation = (id: string) => {
    if (!navigator.geolocation) { setActionStatus('Location is unavailable on this device.'); return; }
    setSharingOrderId(sharingOrderId === id ? null : id);
    if (sharingOrderId === id) setActionStatus('Stopped sharing delivery location.');
  };

  function leaveWorkerMode(deactivate = false) {
    if (deactivate && !window.confirm('Deactivate your partner profile? Your earnings and history will be preserved.')) return;
    void act(async () => {
      await commerceFetch(`/api/earn/worker/${deactivate ? 'deactivate' : 'sign-out'}`, { demo: isDemo, confirm: deactivate });
      setSharingOrderId(null);
      navigate('home');
    }, '');
  }

  const withdrawalKey = useRef<string | undefined>(undefined);
  const handleWithdraw = async () => {
    withdrawalKey.current ??= crypto.randomUUID();
    await act(async () => {
      await commerceFetch('/api/earn/withdraw', {
        amountPaise: Math.round(Number(withdrawAmount) * 100), idempotencyKey: withdrawalKey.current,
      });
      withdrawalKey.current = undefined;
      setWithdrawOpen(false);
    }, 'Test withdrawal submitted. See the provider status in withdrawal history.');
  };

  return (
    <div className="min-h-screen bg-[#071525] pb-24 text-white">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-white/10 bg-[#071525]/95 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            className="grid size-10 place-items-center rounded-xl border border-white/15 bg-white/5"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div>
            <h1 className="text-lg font-extrabold">MYJPG Earn</h1>
            <p className="text-[11px] text-slate-400">
              {isDemo ? 'Demo Partner View — Test Data Only' : 'Delivery & Service Partner Hub'}
            </p>
          </div>
        </div>
        {summary?.partner && (
          <button
            type="button"
            onClick={toggleAvailability}
            className={`min-h-9 rounded-full px-3 text-xs font-extrabold transition-colors ${
              summary.partner.availableForWork
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                : 'bg-white/10 text-slate-300 border border-white/15'
            }`}
          >
            {summary.partner.availableForWork ? '● Online' : '○ Offline'}
          </button>
        )}
      </header>

      <main className="mx-auto max-w-2xl space-y-5 p-4">
        {loading && (
          <div className="space-y-4">
            <div className="h-52 rounded-3xl bg-white/10 motion-safe:animate-pulse" />
            <div className="grid grid-cols-3 gap-3">
              <div className="h-24 rounded-2xl bg-white/10 motion-safe:animate-pulse" />
              <div className="h-24 rounded-2xl bg-white/10 motion-safe:animate-pulse" />
              <div className="h-24 rounded-2xl bg-white/10 motion-safe:animate-pulse" />
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-5 text-sm text-rose-200">
            <p className="font-bold">{error}</p>
            <button
              type="button"
              onClick={() => navigate('earn-register')}
              className="mt-4 min-h-11 rounded-xl bg-sky-600 px-4 text-xs font-bold text-white"
            >
              Apply as a Partner
            </button>
          </div>
        )}

        {!loading && !error && summary && !summary.partner && (isDemo ? <p role="status">No demo partner profile is assigned to this account.</p> : (
          <section className="rounded-3xl border border-sky-500/30 bg-gradient-to-br from-[#0D2E49] to-[#081A2C] p-6 text-center">
            <ShieldCheck className="mx-auto size-12 text-sky-400" />
            <h2 className="mt-3 text-xl font-extrabold">Become a Verified MYJPG Partner</h2>
            <p className="mt-2 text-sm text-slate-300">
              Choose Delivery Partner to handle local pickups and drop-offs, or Local Service Partner to offer skilled home services.
              Applicants need to be at least 18 and complete identity and contact verification.
            </p>
            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => navigate('earn-register')}
                className="min-h-12 rounded-xl bg-sky-600 px-6 text-sm font-extrabold text-white hover:bg-sky-500"
              >
                Apply as a Partner
              </button>

            </div>
          </section>
        ))}

        {!loading && !error && summary?.partner && (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={actionBusy} onClick={() => leaveWorkerMode()}
                className="min-h-11 rounded-xl border border-white/25 px-3 text-sm font-semibold">Sign Out as Worker</button>
              <button type="button" disabled={actionBusy} onClick={() => leaveWorkerMode(true)}
                className="min-h-11 rounded-xl border border-rose-500/50 px-3 text-sm font-semibold text-rose-200">Deactivate Partner Profile</button>
            </div>
            {/* Emerald Earnings Hero Card */}
            <section className="rounded-3xl bg-gradient-to-br from-[#0F766E] via-[#065F46] to-[#064E3B] p-5 shadow-xl">
              <div className="flex items-start justify-between">
                <p className="text-sm font-medium text-emerald-100">Available earnings</p>
                <Wallet className="size-5 text-emerald-100" />
              </div>
              <p className="mt-1 text-4xl font-extrabold tracking-tight text-white">
                {formatPaise(summary.availablePaise, true)}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-emerald-100/80">Pending clearance</p>
                  <p className="mt-0.5 text-sm font-extrabold text-white">
                    {formatPaise(summary.pendingPaise, true)}
                  </p>
                </div>
                <div>
                  <p className="text-emerald-100/80">Today&apos;s earnings</p>
                  <p className="mt-0.5 text-sm font-extrabold text-white">
                    {formatPaise(summary.todayEarningsPaise, true)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!summary.payoutProviderConfigured || summary.availablePaise < 5000}
                onClick={() => setWithdrawOpen(true)}
                className="mt-5 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-white text-sm font-extrabold text-[#064E3B] shadow-md hover:bg-emerald-50"
              >
                Withdraw to Bank
                <ArrowUpRight className="size-4" />
              </button>
            </section>

            {/* 3 Stat Tiles */}
            <section className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-white/10 bg-[#0D2136] p-3.5 text-center">
                <p className="text-xl font-extrabold">{summary.partner.todayJobs}</p>
                <p className="mt-1 text-[11px] text-slate-400">Today&apos;s jobs</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#0D2136] p-3.5 text-center">
                <p className="text-xl font-extrabold">{summary.partner.completedJobs}</p>
                <p className="mt-1 text-[11px] text-slate-400">Completed</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#0D2136] p-3.5 text-center">
                <p className="flex items-center justify-center gap-0.5 text-xl font-extrabold">
                  {summary.partner.rating ?? '—'}
                  <Star className="size-4 fill-amber-400 text-amber-400" />
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Rating</p>
              </div>
            </section>

            {actionStatus && (
              <div role="status" className="rounded-xl border border-sky-500/30 bg-sky-950/50 p-3 text-xs font-semibold text-sky-200">
                {actionStatus}
              </div>
            )}

            {jobAlert && <p role="status" className="rounded-xl bg-sky-900 p-3">New test delivery opportunity available.</p>}
            {summary.activeOrders?.map(order => <section key={order.id} className="space-y-2 rounded-xl bg-[#0D2136] p-4">
              <h2 className="font-bold">{order.orderNumber} · {order.storeName}</h2>
              <p className="text-sm">{order.deliveryAddress.fullAddress}</p>
              <p className="text-sm">{order.status.replaceAll('_', ' ')}</p>
              {order.status === 'partner_assigned' && <button type="button" disabled={actionBusy} onClick={() => transition(order.id, 'partner_arrived_at_shop')} className="min-h-11 rounded-xl bg-sky-700 px-3">Arrived at shop</button>}
              {(order.status === 'partner_arrived_at_shop' || order.status === 'out_for_delivery') && <form className="flex flex-wrap gap-2"
                onSubmit={event => { event.preventDefault(); transition(order.id, order.status === 'out_for_delivery' ? 'delivered' : 'pickup_verified'); }}>
                <input aria-label={order.status === 'out_for_delivery' ? 'Customer delivery PIN' : 'Merchant pickup PIN'}
                  value={pinInput[order.id] || ''} onChange={event => setPinInput({ ...pinInput, [order.id]: event.target.value })}
                  className="w-40 rounded-xl border border-white/30 bg-transparent p-2" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required/>
                <button type="submit" disabled={actionBusy} className="min-h-11 rounded-xl bg-sky-700 px-3">{order.status === 'out_for_delivery' ? 'Verify delivery PIN' : 'Verify pickup PIN'}</button>
              </form>}
              {order.status === 'pickup_verified' && <button type="button" disabled={actionBusy} onClick={() => { setPinInput({ ...pinInput, [order.id]: '' }); transition(order.id, 'out_for_delivery'); }} className="min-h-11 rounded-xl bg-sky-700 px-3">Start delivery</button>}
              {order.status === 'out_for_delivery' && <button type="button" disabled={actionBusy} onClick={() => shareLocation(order.id)} className="min-h-11 rounded-xl bg-sky-700 px-3">{sharingOrderId === order.id ? 'Stop sharing location' : 'Share current location'}</button>}
            </section>)}
            {/* Available Delivery Jobs */}
            <section className="space-y-3">
              <h2 className="text-base font-extrabold">Available delivery jobs</h2>
              {summary.opportunities.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0D2136] p-5 text-center text-xs text-slate-400">
                  No open delivery jobs nearby right now. Stay online to receive batched alerts.
                </div>
              ) : (
                summary.opportunities.map((job) => (
                  <div
                    key={job.id}
                    className="rounded-2xl border border-white/10 bg-[#0D2136] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-400">
                          <Store className="size-5" />
                        </div>
                        <div>
                          <p className="text-sm font-extrabold">{job.storeName}</p>
                          <p className="text-xs text-slate-400">
                            {job.pickupLocality}
                          </p>
                        </div>
                      </div>
                      <span className="text-lg font-extrabold text-emerald-400">
                        {formatPaise(job.estimatedPayoutPaise)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="rounded-lg bg-white/10 px-2.5 py-1 text-slate-200">
                        Estimated route · {job.deliveryDistanceKm.toFixed(1)} km
                      </span>
                      <span>Requests close at {new Date(job.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      {job.isFragile && (
                        <span className="rounded-lg bg-orange-500/20 px-2.5 py-1 font-bold text-orange-300">
                          Fragile package
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={actionBusy || job.requestedByCurrentPartner}
                      onClick={() => requestDelivery(job.id)}
                      className="min-h-11 w-full rounded-xl bg-sky-600 text-sm font-extrabold text-white hover:bg-sky-500 disabled:bg-emerald-700/60"
                    >
                      {job.requestedByCurrentPartner ? 'Requested · Awaiting Merchant' : 'Request Delivery'}
                    </button>
                  </div>
                ))
              )}
            </section>

            {/* Recent Earnings */}
            <section className="space-y-3">
              <h2 className="text-base font-extrabold">Earnings and withdrawal history</h2>
              <div className="space-y-2.5">
                {summary.recentEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0D2136] px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      {entry.status === 'pending_clearance' ? (
                        <Clock className="size-5 text-amber-400" />
                      ) : (
                        <CheckCircle2 className="size-5 text-emerald-400" />
                      )}
                      <div>
                        <p className="text-sm font-bold">{entry.label}</p>
                        <p className="text-[11px] text-slate-400">
                          {entry.status === 'pending_clearance'
                            ? 'Clears 15 min after verified delivery'
                            : entry.status.replace(/_/g, ' ')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-extrabold text-emerald-400">
                      {entry.type === 'withdrawal_debit' ? '−' : '+'}{formatPaise(entry.amountPaise)}
                      {entry.type === 'withdrawal_debit' && entry.status === 'processing' && <button type="button"
                        onClick={() => void act(() => commerceFetch(`/api/earn/withdraw/${entry.id}/sync`, {}), 'Test payout status refreshed.')}
                        disabled={actionBusy} className="ml-2 min-h-11 text-sky-300 underline">Refresh status</button>}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Withdraw Modal */}
      {withdrawOpen && summary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#0B1E33] p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Withdraw to Bank</h3>
              <button type="button" onClick={() => setWithdrawOpen(false)} aria-label="Close">
                <X className="size-5 text-slate-400" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Destination: RazorpayX test fund account
            </p>
            <div className="mt-4">
              <label className="text-xs font-bold text-slate-300">Amount (₹)</label>
              <input
                type="number"
                min={50}
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-white/20 bg-[#0D2136] px-3 text-base font-bold text-white outline-none focus:border-emerald-400"
              />
            </div>
            {!summary.payoutProviderConfigured && (
              <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                RazorpayX Payouts credentials are not yet configured on this backend. Live transfers require funded payout setup.
              </p>
            )}
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleWithdraw}
              className="mt-4 min-h-12 w-full rounded-xl bg-emerald-600 text-sm font-extrabold text-white hover:bg-emerald-500"
            >
              Confirm Withdrawal
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
