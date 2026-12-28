import { useEffect, useState } from 'react';
import { isUnsupportedApi, recordBackendFailure } from '../lib/backendDiagnostics';
import { apiUrl } from '../lib/apiUrl';
import { apiFetch } from '../lib/firebase';
import { assertProductionOperation } from '../lib/developerTestMode';
import { auth, db } from '../lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import type { BusinessType, PublicBusiness, PublicBusinessPage } from '../types/marketplace';

export const marketEndpoint = (path: string) => `/api/marketplace${path}`;
export const marketRequest = <T,>(path: string, options: RequestInit = {}) => apiFetch<T>(marketEndpoint(path), { ...options, cache: 'no-store' });
export const marketWrite = <T,>(path: string, method: string, value: object) =>
  marketRequest<T>(path, { method, body: JSON.stringify(value) });

export class MarketplaceReadError extends Error {
  constructor(readonly status: number, message: string, readonly unsupported = false) { super(message); }
}

/** Signals carry no merchant content. Always re-read listings from the eligibility API. */
export function watchPublicMarketplace(type: BusinessType, refresh: () => void, offline: () => void) {
  let lastRevision: string | undefined;
  const stop = onSnapshot(doc(db, 'marketplaceSignals', type), { includeMetadataChanges: true }, snapshot => {
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
    const revision = snapshot.get('revision');
    const current = revision ? `${revision.seconds}:${revision.nanoseconds}` : 'empty';
    if (current !== lastRevision) {
      lastRevision = current;
      refresh();
    }
  }, () => { /* Polling and resume events also refresh when Firestore is unavailable. */ });

  const visible = () => { if (!document.hidden && navigator.onLine) refresh(); };
  const timer = window.setInterval(visible, 15_000);
  const resumeEvents = ['focus', 'online', 'pageshow', 'myjpg-native-resume'] as const;
  resumeEvents.forEach(event => window.addEventListener(event, visible));
  window.addEventListener('offline', offline);
  document.addEventListener('visibilitychange', visible);
  return () => {
    stop();
    window.clearInterval(timer);
    resumeEvents.forEach(event => window.removeEventListener(event, visible));
    window.removeEventListener('offline', offline);
    document.removeEventListener('visibilitychange', visible);
  };
}

export async function publicMarket<T>(path: string, signal?: AbortSignal): Promise<T> {
  const request = new AbortController();
  const abort = () => request.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(abort, 12_000);
  try {
    const response = await fetch(apiUrl(marketEndpoint(path)), { cache: 'no-store', signal: request.signal });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const unsupported = isUnsupportedApi(response.status, body.code, body.error);
      recordBackendFailure(marketEndpoint(path), response.status, unsupported ? 'API_ROUTE_NOT_FOUND' : undefined);
      throw new MarketplaceReadError(response.status, unsupported ? 'The connected backend does not support Marketplace yet.' :
        response.status === 404 ? 'This listing is unavailable / এই তালিকাটি এখন পাওয়া যাচ্ছে না' :
          'Marketplace temporarily unavailable · মার্কেটপ্লেস সাময়িকভাবে অনুপলব্ধ', unsupported);
    }
    if (!response.headers.get('Content-Type')?.includes('application/json')) {
      recordBackendFailure(marketEndpoint(path), response.status, 'INVALID_API_RESPONSE');
      throw new MarketplaceReadError(response.status, 'The connected backend returned an invalid Marketplace response.', true);
    }
    return await response.json() as T;
  } catch (error) {
    if (!(error instanceof MarketplaceReadError) && !signal?.aborted) recordBackendFailure(marketEndpoint(path), null);
    throw error;
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
export const publicMedia = (id: string, media: string) => apiUrl(marketEndpoint(`/listings/${id}/media/${media}`));
export const isCurrentBusiness = (entry: PublicBusiness) => entry.expiresAt === null || entry.expiresAt > Date.now();

export async function uploadBusinessMedia(id: string, input: File, kind: 'photo' | 'menu', progress: (percent: number) => void) {
  assertProductionOperation();
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to upload / আপলোড করতে সাইন ইন করুন');
  let data: Blob = input;
  if (input.type.startsWith('image/')) {
    if (input.size > 20 * 1024 * 1024) throw new Error('Select an image under 20 MB / ২০ এমবির কম ছবি বাছুন');
    const url = URL.createObjectURL(input);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Photo processing unavailable / ছবি প্রস্তুত করা যায়নি');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      data = await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Choose another photo / অন্য ছবি বাছুন')), 'image/jpeg', 0.83));
    } finally {
      URL.revokeObjectURL(url);
    }
  } else if (kind !== 'menu' || input.type !== 'application/pdf') {
    throw new Error('Select a photo or menu PDF / ছবি বা মেনু PDF বাছুন');
  }
  if (data.size > 3 * 1024 * 1024) throw new Error('Select a file under 3 MB / ৩ এমবির কম ফাইল বাছুন');
  const token = await user.getIdToken();
  return new Promise<string>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', apiUrl(marketEndpoint(`/media/${id}?kind=${kind}`)));
    request.timeout = 60_000;
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.setRequestHeader('Authorization', `Bearer ${token}`);
    request.upload.onprogress = event => { if (event.lengthComputable) progress(Math.floor(event.loaded * 100 / event.total)); };
    const failure = () => reject(new Error('Upload failed. Try again / আপলোড হয়নি। আবার চেষ্টা করুন'));
    request.onerror = request.ontimeout = request.onabort = failure;
    request.onload = () => {
      try {
        const body = JSON.parse(request.responseText);
        if (request.status !== 201 || !body.id) return reject(new Error(body.error || 'Upload failed / আপলোড হয়নি'));
        resolve(body.id);
      } catch { failure(); }
    };
    request.send(data);
  });
}

export function usePublishedBusinesses(enabled: boolean) {
  const [entries, setEntries] = useState<PublicBusiness[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const cleanups = (['shop', 'food'] as BusinessType[]).map(type => {
      let controller = new AbortController();
      const update = (listings: PublicBusiness[]) => setEntries(previous => [
        ...previous.filter(entry => entry.type !== type), ...listings,
      ]);
      const refresh = async () => {
        controller.abort();
        controller = new AbortController();
        const { signal } = controller;
        try {
          const page = await publicMarket<PublicBusinessPage>(`/listings?type=${type}`, signal);
          if (!signal.aborted) update(page.listings);
        } catch {
          if (!signal.aborted) update([]);
        }
      };
      const offline = () => { controller.abort(); update([]); };
      void refresh();
      const stop = watchPublicMarketplace(type, refresh, offline);
      return () => { controller.abort(); stop(); };
    });
    return () => { for (const cleanup of cleanups) cleanup(); };
  }, [enabled]);
  return enabled ? entries : [];
}

export function clearOldMarketplaceCaches() {
  for (const kind of ['localStorage', 'sessionStorage'] as const) {
    try {
      const storage = window[kind];
      for (const key of Object.keys(storage)) {
        if (/^myjpg_(dining_(discovery|persist|sandbox)|saved_(restaurants|shops)|recent_restaurants|shop(_|s_).*(cache|fallback))/.test(key)) storage.removeItem(key);
      }
    } catch { /* Storage may be restricted by the browser. */ }
  }
}
