import { useEffect, useState, type FormEvent } from 'react';
import { commerceFetch, useCommerce, useDemoProducts, watchCommerceSignal } from '../../context/CommerceContext';
import { useNav } from '../../context/NavigationContext';
import type { DeliveryOpportunity, EarningsLedgerEntry, OrderRecord } from '../../types/commerce';
import { formatPaise } from '../../utils/commercePricing';

type Overview = {
  orders: OrderRecord[];
  jobs: Array<DeliveryOpportunity & { applicants: string[] }>;
  earnings: EarningsLedgerEntry[];
  withdrawals: Array<EarningsLedgerEntry & { providerStatus?: string }>;
};
const button = 'min-h-11 rounded-xl bg-sky-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60';
const input = 'min-h-11 w-full rounded-xl border border-slate-400 bg-transparent px-2';

export function CommerceTestingPanel() {
  const commerce = useCommerce();
  const { navigate } = useNav();
  const [open, setOpen] = useState(false);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [storeId, setStoreId] = useState('');
  const [productId, setProductId] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const store = commerce.stores.find(entry => entry.id === storeId) ?? commerce.stores[0];
  const inventory = useDemoProducts(open && commerce.role === 'admin' ? store?.id : undefined);
  const product = inventory.products.find(item => item.id === productId) ?? inventory.products[0];
  const adminActive = open && commerce.active && commerce.role === 'admin';

  useEffect(() => {
    if (!adminActive) { setOverview(null); return; }
    return watchCommerceSignal('merchant', () => setRevision(value => value + 1));
  }, [adminActive]);

  useEffect(() => {
    if (!adminActive) return;
    const controller = new AbortController();
    void commerceFetch<Overview>('/api/commerce/admin/overview', undefined, 'GET', controller.signal).then(data => {
      if (!controller.signal.aborted) setOverview(data);
    }).catch(error => { if (!controller.signal.aborted) setStatus(error.message); });
    return () => controller.abort();
  }, [adminActive, revision]);

  if (commerce.role !== 'admin') return null;
  const act = async (operation: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setStatus('');
    try {
      await operation();
      setStatus(success);
      setRevision(value => value + 1);
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  };

  function updateProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product) return;
    const values = new FormData(event.currentTarget);
    const stock = Number(values.get('stock'));
    const pricePaise = Math.round(Number(values.get('price')) * 100);
    void act(() => commerceFetch(`/api/commerce/admin/products/${product.id}`, { stock, pricePaise, available: values.has('available') }, 'PATCH'), 'Demo inventory updated.');
  }

  return <details onToggle={event => setOpen(event.currentTarget.open)} className="rounded-2xl border border-sky-600/30 p-4 text-sm">
    <summary className="cursor-pointer py-2 font-bold">Marketplace demo settings</summary>
    <div className="space-y-4">
      <p className="text-slate-600 dark:text-slate-300">Demo stores are visibly marked and accept test orders only. Real payments and delivery dispatch are disabled for these records.</p>
      <button type="button" role="switch" aria-label="Show demo listings" aria-checked={commerce.active}
        disabled={busy} className={button} onClick={() => void act(() => commerce.changeMode(!commerce.active),
          commerce.active ? 'Demo listings hidden.' : 'Demo listings published.')}>
        {commerce.active ? 'Hide demo listings' : 'Show demo listings'}
      </button>
      {commerce.active && <>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => navigate('shop-marketplace')}>Preview Nearby Shops</button>
          <button type="button" className={button} onClick={() => navigate('dining-marketplace')}>Preview Food & Cafés</button>
        </div>
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className={button} onClick={() => void act(() =>
              commerceFetch('/api/commerce/admin/seed', {}), 'Demo businesses seeded.')}>Seed demo businesses</button>
            <button type="button" disabled={busy} className={button} onClick={() => {
              if (window.confirm('Reset stock, prices and availability for the four demo stores?')) void act(() =>
                commerceFetch('/api/commerce/admin/seed', { resetInventory: true }), 'Demo inventory reset.');
            }}>Reset demo inventory</button>
          </div>
          {store && <fieldset className="space-y-2 border-t border-slate-400/30 pt-3">
            <legend className="font-semibold">Demo inventory</legend>
            <label className="block">Store<select className={input} value={store.id} onChange={e => { setStoreId(e.target.value); setProductId(''); }}>
              {commerce.stores.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>
            <button type="button" disabled={busy} className={button} onClick={() => void act(() =>
              commerceFetch(`/api/commerce/admin/stores/${store.id}`, { isOpen: !store.isOpen }, 'PATCH'), 'Demo store hours updated.')}>
              {store.isOpen ? 'Close test store' : 'Open test store'}
            </button>
            {product && <>
              <label className="block">Product<select className={input} value={product.id} onChange={e => setProductId(e.target.value)}>
                {inventory.products.map(item => <option key={item.id} value={item.id}>{item.name} · {item.weightOrUnit}</option>)}
              </select></label>
              <form key={`${product.id}:${product.updatedAt}`} className="space-y-2" onSubmit={updateProduct}>
                <div className="grid grid-cols-2 gap-2">
                  <label>Stock<input className={input} name="stock" type="number" min="0" max="10000" defaultValue={product.stock} required/></label>
                  <label>Price (₹)<input className={input} name="price" type="number" min=".01" max="10000" step=".01" defaultValue={product.pricePaise / 100} required/></label>
                </div>
                <label className="flex gap-2"><input name="available" type="checkbox" defaultChecked={product.available}/>Product available</label>
                <button type="submit" disabled={busy} className={button}>Save inventory</button>
              </form>
            </>}
          </fieldset>}
          <section className="space-y-2">
            <h3 className="font-bold">Test orders</h3>
            {overview?.orders.length === 0 && <p>No test orders yet.</p>}
            {overview?.orders.map(order => {
              const applicants = overview.jobs.find(job => job.orderId === order.id)?.applicants ?? [];
              const transition = (status: string, partnerId?: string) => act(() =>
                commerceFetch(`/api/commerce/orders/${order.id}/transition`, { status, partnerId }), 'Order updated.');
              return <details className="rounded-xl border border-slate-400/40 p-2" key={order.id}>
                <summary>{order.orderNumber} · {order.storeName} · {order.status.replaceAll('_', ' ')}</summary>
                <p className="my-2">{formatPaise(order.bill.totalPayablePaise)} · {order.paymentStatus.replaceAll('_', ' ')}</p>
                {order.status === 'order_placed' && ['paid', 'cod_pending'].includes(order.paymentStatus) &&
                  <button type="button" className={button} disabled={busy} onClick={() => void transition('merchant_accepted')}>Accept order</button>}
                {order.status === 'searching_for_partner' && (applicants.length ? applicants.map(uid =>
                  <button type="button" key={uid} className={button} disabled={busy} onClick={() => void transition('partner_assigned', uid)}>Assign · {uid}</button>
                ) : <p>Waiting for a rider request.</p>)}
                {order.pickupPin && <p className="font-mono font-bold">Pickup PIN {order.pickupPin}</p>}
                <ul className="space-y-1 p-2">{order.statusHistory.map((step, i) =>
                  <li key={i}>{step.status.replaceAll('_', ' ')} · {new Date(step.at).toLocaleTimeString()}</li>)}</ul>
              </details>;
            })}
          </section>
          <section className="space-y-2">
            <h3 className="font-bold">Test earnings and payouts</h3>
            {overview?.earnings.filter(entry => entry.type === 'delivery_earning').map(entry =>
              <p key={entry.id}>{entry.label} · {formatPaise(entry.amountPaise)} · {entry.status.replaceAll('_', ' ')}</p>)}
            {overview?.withdrawals.map(entry =>
              <p key={entry.id}>{entry.label} · {formatPaise(entry.amountPaise)} · {entry.providerStatus || entry.status}</p>)}
          </section>
        </>
      </>}
      {status && <p role="status">{status}</p>}
    </div>
  </details>;
}
