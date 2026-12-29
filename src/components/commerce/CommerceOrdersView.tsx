import React, { useEffect, useState } from 'react';
import { ArrowLeft, PackageSearch } from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { commerceFetch } from '../../context/CommerceContext';
import { formatPaise } from '../../utils/commercePricing';
import type { OrderRecord } from '../../types/commerce';

export const CommerceOrdersView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { firebaseUser, isLoading } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isLoading) return;
    if (!firebaseUser || firebaseUser.isAnonymous) { setLoading(false); return; }
    const controller = new AbortController();
    void commerceFetch<{ orders: OrderRecord[] }>('/api/commerce/orders', undefined, 'GET', controller.signal)
      .then(result => { if (!controller.signal.aborted) setOrders(result.orders); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Order history is unavailable.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [firebaseUser?.uid, isLoading]);

  return <main className="min-h-full bg-[#F7F7F2] px-3 pb-8 pt-3 text-slate-900 dark:bg-[#071525] dark:text-white sm:px-5">
    <div className="mx-auto max-w-2xl">
      <header className="flex items-center gap-3"><button type="button" aria-label="Back" onClick={goBack} className="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white dark:border-white/15 dark:bg-white/5"><ArrowLeft size={18}/></button><div><h1 className="text-lg font-extrabold">Your orders</h1><p className="text-xs text-slate-500 dark:text-slate-300">MYJPG demo test orders</p></div></header>
      {loading ? <p role="status" className="py-12 text-center text-sm">Loading orders…</p> : error ? <p role="alert" className="mt-4 rounded-xl bg-rose-100 p-3 text-sm text-rose-900 dark:bg-rose-950 dark:text-rose-100">{error}</p> : orders.length ? <ul className="mt-4 space-y-2">{orders.map(order => <li key={order.id} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#102337]"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-bold">{order.storeName}</p><p className="text-xs text-slate-500 dark:text-slate-300">{order.orderNumber} · {new Date(order.createdAt).toLocaleDateString()}</p></div><strong className="shrink-0 text-sm">{formatPaise(order.bill.totalPayablePaise)}</strong></div><div className="mt-2 flex items-center justify-between gap-2"><p className="text-xs text-slate-600 dark:text-slate-300">{order.status.replaceAll('_', ' ')} · {order.paymentStatus.replaceAll('_', ' ')}</p><button type="button" onClick={() => navigate('delivery-tracking', { orderId: order.id })} className="min-h-9 rounded-lg bg-sky-700 px-3 text-xs font-bold text-white">View order</button></div></li>)}</ul> : <section className="mt-12 rounded-2xl bg-white p-6 text-center dark:bg-[#102337]"><PackageSearch className="mx-auto text-sky-600"/><h2 className="mt-3 font-bold">No orders yet</h2><button type="button" onClick={() => navigate('shop-marketplace')} className="mt-4 min-h-11 rounded-xl bg-sky-700 px-4 text-sm font-bold text-white">Browse shops</button></section>}
    </div>
  </main>;
};
