import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  Circle,
  MessageSquare,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { commerceFetch, useCommerce, watchCommerceSignal } from '../../context/CommerceContext';
import { apiUrl } from '../../lib/apiUrl';
import type { OrderRecord, OrderStatus } from '../../types/commerce';

const LocalMap = lazy(() =>
  import('../map/MapLibreLocalMap').then((m) => ({ default: m.MapLibreLocalMap }))
);

const TIMELINE_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'order_placed', label: 'Order confirmed' },
  { status: 'searching_for_partner', label: 'Merchant accepted' },
  { status: 'partner_assigned', label: 'Partner assigned' },
  { status: 'pickup_verified', label: 'Order picked up' },
  { status: 'out_for_delivery', label: 'On the way to you' },
  { status: 'delivered', label: 'Delivered' },
];

type SheetSnap = 'collapsed' | 'medium' | 'expanded';

export const LiveDeliveryTrackingView: React.FC = () => {
  const { goBack, activeParams } = useNav();
  const { firebaseUser } = useAuth();
  const { isDarkMode } = useTheme();

  const initialOrder = activeParams?.order as OrderRecord | undefined;
  const orderId = typeof activeParams?.orderId === 'string' ? activeParams.orderId : initialOrder?.id;
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [error, setError] = useState('');
  const commerce = useCommerce();
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('medium');
  const dragStartY = useRef<number | null>(null);

  useEffect(() => {
    setOrder(null);
    setError('');
    if (!orderId || !firebaseUser || !commerce.active) return;
    let request: AbortController | undefined;
    const refresh = async () => {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const data = await commerceFetch<{ order: OrderRecord }>(
          `/api/commerce/orders/${encodeURIComponent(orderId)}/tracking`, undefined, 'GET', controller.signal);
        if (!controller.signal.aborted) { setOrder(data.order); setError(''); }
      } catch (err) {
        if (!controller.signal.aborted) setError((err as Error).message);
      }
    };
    const stop = watchCommerceSignal(firebaseUser.uid, refresh);
    void refresh();
    return () => { request?.abort(); stop(); };
  }, [orderId, firebaseUser, commerce.active]);

  const currentIdx = TIMELINE_STEPS.reduce((last, step, index) =>
    order?.statusHistory.some(history => history.status === step.status) ? index : last, 0);

  const sheetHeight =
    sheetSnap === 'collapsed' ? 'h-[26vh]' : sheetSnap === 'expanded' ? 'h-[78vh]' : 'h-[54vh]';

  const mapPlaces = order
    ? [
        {
          id: 'store',
          name: order.storeName,
          lat: order.storeCoordinates.lat,
          lng: order.storeCoordinates.lng,
          locality: order.storeLocality,
          category: 'Pickup',
        },
        ...(order.assignedPartner?.lastLat && order.assignedPartner?.lastLng
          ? [
              {
                id: 'partner',
                name: order.assignedPartner.name,
                lat: order.assignedPartner.lastLat,
                lng: order.assignedPartner.lastLng,
                locality: 'Active Partner',
                category: 'Delivery',
              },
            ]
          : []),
      ]
    : [];

  if (!commerce.active && commerce.ready) return <p role="alert" className="p-4">Enable authorized Commerce Testing to track a test order.</p>;
  return (
    <div className="relative flex h-screen w-full flex-col overflow-hidden bg-[#071525] text-white">
      {/* Top Floating Back Bar */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-3">
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          className="grid size-11 place-items-center rounded-full border border-white/20 bg-slate-950/75 backdrop-blur-md"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="rounded-full border border-white/15 bg-slate-950/75 px-3.5 py-1.5 text-xs font-bold backdrop-blur-md">
          {order ? `Order ${order.orderNumber}` : 'Live Tracking'}
        </div>
        <div className="size-11" />
      </div>

      {order?.paymentStatus === 'pending' && <p role="status" className="absolute left-4 top-16 z-20 rounded-lg bg-slate-950 p-2">Waiting for Razorpay test payment confirmation.</p>}
      {error && <p role="alert" className="absolute left-4 top-16 z-20 rounded-lg bg-rose-950 p-2">{error}</p>}
      {/* Prominent Interactive Map */}
      <div className="h-[68vh] w-full">
        <Suspense fallback={<div className="grid h-full place-items-center text-sm text-slate-300">Loading map...</div>}>
          <LocalMap
            className="h-full w-full"
            center={order?.storeCoordinates || { lat: 26.5205, lng: 88.7261 }}
            isDarkMode={isDarkMode}
            hidePoiLabels
            places={mapPlaces}
          />
        </Suspense>
      </div>

      {/* Draggable Bottom Sheet */}
      <div
        className={`absolute inset-x-0 bottom-0 z-30 flex flex-col rounded-t-3xl border-t border-white/15 bg-[#0A1B2E] shadow-2xl transition-all duration-300 ${sheetHeight}`}
      >
        {/* Drag Handle */}
        <div
          className="flex cursor-grab items-center justify-center py-3 active:cursor-grabbing"
          onPointerDown={(e) => {
            dragStartY.current = e.clientY;
          }}
          onPointerUp={(e) => {
            if (dragStartY.current === null) return;
            const dy = e.clientY - dragStartY.current;
            dragStartY.current = null;
            if (dy < -40) {
              setSheetSnap((s) => (s === 'collapsed' ? 'medium' : 'expanded'));
            } else if (dy > 40) {
              setSheetSnap((s) => (s === 'expanded' ? 'medium' : 'collapsed'));
            } else {
              setSheetSnap((s) => (s === 'medium' ? 'expanded' : 'medium'));
            }
          }}
        >
          <div className="h-1.5 w-12 rounded-full bg-white/25" />
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-6 space-y-5">
          {/* ETA & Status Badge */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-2xl font-extrabold text-sky-400">
                {order?.status === 'delivered' ? 'Delivered' : 'Awaiting live GPS'}
              </p>
              <p className="text-xs text-slate-400">
                {order?.isDemo
                  ? 'Staging preview — live ETA is shown only with active partner GPS.'
                  : order?.assignedPartner?.lastLocationAt
                    ? `Last updated: ${new Date(order.assignedPartner.lastLocationAt).toLocaleTimeString()}`
                    : 'Waiting for merchant & partner assignment'}
              </p>
            </div>
            <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
              {order?.status.replace(/_/g, ' ') || 'Confirmed'}
            </span>
          </div>

          {/* Delivery Status Timeline */}
          <div className="space-y-3">
            {TIMELINE_STEPS.map((step, idx) => {
              const done = idx < currentIdx || order?.status === 'delivered';
              const active = idx === currentIdx && order?.status !== 'delivered';
              return (
                <div key={step.status} className="flex items-center gap-3">
                  {done ? (
                    <CheckCircle2 className="size-5 shrink-0 text-emerald-400" />
                  ) : active ? (
                    <Bike className="size-5 shrink-0 text-sky-400" />
                  ) : (
                    <Circle className="size-5 shrink-0 text-slate-600" />
                  )}
                  <span
                    className={`text-sm ${
                      done ? 'font-bold text-white' : active ? 'font-bold text-sky-300' : 'text-slate-500'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Partner Card */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#102337] p-3.5">
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-full bg-white/10">
                <User className="size-5 text-slate-200" />
              </div>
              <div>
                <p className="text-sm font-extrabold">
                  {order?.assignedPartner?.name || 'Partner assignment pending'}
                </p>
                <p className="text-xs text-slate-400">
                  {order?.assignedPartner ? 'Verified partner' : 'Nearby verified partners will be notified'}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Call partner"
                disabled={!order?.assignedPartner}
                className="grid size-10 place-items-center rounded-full bg-sky-500/20 text-sky-300 disabled:opacity-40"
              >
                <Phone className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Message partner"
                disabled={!order?.assignedPartner}
                className="grid size-10 place-items-center rounded-full bg-sky-500/20 text-sky-300 disabled:opacity-40"
              >
                <MessageSquare className="size-4" />
              </button>
            </div>
          </div>

          {/* Customer Delivery PIN */}
          {order?.deliveryPin && (
            <div className="flex items-center justify-between rounded-2xl border border-sky-500/30 bg-sky-950/40 p-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="size-5 text-sky-400" />
                <div>
                  <p className="text-xs font-bold text-sky-200">Delivery verification PIN</p>
                  <p className="text-[11px] text-slate-400">Share only after receiving your order</p>
                </div>
              </div>
              <span className="rounded-xl bg-[#071525] px-3.5 py-2 font-mono text-lg font-extrabold tracking-widest text-sky-300">
                {order.deliveryPin}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
