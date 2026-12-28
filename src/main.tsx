// Ensure window.fetch is writable and routes API requests to the production backend in native WebView
(function() {
  const PROD_BACKEND = 'https://jalpaiguri-9xup.vercel.app';

  function resolveApiUrl(input: RequestInfo | URL): RequestInfo | URL {
    if (typeof input === 'string') {
      if (input.startsWith('/api/')) {
        const origin = typeof window !== 'undefined' ? window.location.origin || '' : '';
        const isNative = origin.includes('appassets.androidplatform.net') ||
                         origin.startsWith('file:') ||
                         (typeof document !== 'undefined' && document.documentElement?.getAttribute('data-native-app') === 'true') ||
                         (typeof window !== 'undefined' && (window as any).AndroidGoogleAuth !== undefined);
        if (isNative) {
          return `${PROD_BACKEND}${input}`;
        }
      }
    } else if (input instanceof URL) {
      if (input.pathname.startsWith('/api/') && input.origin.includes('appassets.androidplatform.net')) {
        return new URL(`${PROD_BACKEND}${input.pathname}${input.search}`);
      }
    }
    return input;
  }

  function makeFetchWritable(obj: any) {
    if (!obj) return;
    try {
      const rawFetch = typeof obj.fetch === 'function' ? obj.fetch.bind(obj) : (typeof fetch === 'function' ? fetch : null);
      if (!rawFetch) return;

      const wrappedFetch: typeof fetch = function(input: RequestInfo | URL, init?: RequestInit) {
        const resolvedInput = resolveApiUrl(input);
        return rawFetch(resolvedInput, init);
      };

      let storedFetch = wrappedFetch;
      Object.defineProperty(obj, 'fetch', {
        get() {
          return storedFetch || wrappedFetch;
        },
        set(val) {
          storedFetch = typeof val === 'function' ? function(input: RequestInfo | URL, init?: RequestInit) {
            return val(resolveApiUrl(input), init);
          } as any : val;
        },
        configurable: true,
        enumerable: true
      });
    } catch (_) {}
  }

  try {
    if (typeof window !== 'undefined') makeFetchWritable(window);
    if (typeof Window !== 'undefined' && Window.prototype) makeFetchWritable(Window.prototype);
    if (typeof globalThis !== 'undefined') makeFetchWritable(globalThis);
    if (typeof self !== 'undefined') makeFetchWritable(self);
  } catch (_) {}
})();

import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { PrivatePreviewGate } from './components/common/PrivatePreviewGate';
import { isStagingPreview } from './lib/previewEnvironment';
import './index.css';

// Case A (Demo Project Key) Tier 1 quota / auth-failure detection before React mounts
if (typeof window !== 'undefined') {
  const prevAuthFailure = (window as any).gm_authFailure;
  (window as any).gm_authFailure = () => {
    console.error(
      '%c[MYJPG Maps Diagnostic] Google Maps Authentication Failure (gm_authFailure) detected!\n' +
      'Root Cause Analysis & Google Cloud Console Configuration Required:\n' +
      '1. HTTP Referrer Restrictions:\n' +
      '   Ensure the API key authorizes the exact browser origins:\n' +
      '   - https://appassets.androidplatform.net/*\n' +
      '   - https://ais-dev-2kcr4ltnqit3uoxlrm5rmk-546659896182.asia-southeast1.run.app/*\n' +
      '   - https://ais-pre-2kcr4ltnqit3uoxlrm5rmk-546659896182.asia-southeast1.run.app/*\n' +
      '   - https://jalpaiguri-9xup.vercel.app/*\n' +
      '   - http://localhost:3000/*\n' +
      '   - http://localhost:5173/*\n' +
      '2. Required APIs to Enable in Google Cloud Console:\n' +
      '   - Maps JavaScript API\n' +
      '   - Places API (New)\n' +
      '   - Geocoding API\n' +
      '   - Routes API\n' +
      '   - Street View Static API / Maps SDK for Android & iOS\n' +
      '3. Google Cloud Billing must be active for the project.\n' +
      '4. Verify that the correct API key is populated in GOOGLE_MAPS_API_KEY / VITE_GOOGLE_MAPS_API_KEY.',
      'background: #111; color: #ff3333; padding: 6px; font-weight: bold; border-radius: 4px;'
    );
    window.dispatchEvent(new Event('google-maps-auth-failure'));
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason: 'auth' } }));
    if (typeof prevAuthFailure === 'function') {
      try { prevAuthFailure(); } catch {}
    }
  };
  const origConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const matched = args.find((a): a is string =>
      typeof a === 'string' &&
      (a.includes('OverQuotaMapError') ||
        a.includes('RefererNotAllowedMapError') ||
        a.includes('InvalidKeyMapError') ||
        a.includes('BillingNotEnabledMapError'))
    );
    if (matched) {
      const reason = matched.includes('RefererNotAllowedMapError')
        ? 'referer'
        : matched.includes('InvalidKeyMapError')
          ? 'key'
          : matched.includes('BillingNotEnabledMapError')
            ? 'billing'
            : 'quota';
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason } }));
    }
    origConsoleError(...args);
  };
}

const rootEl = document.getElementById('root');
const showStartupRecovery = (title: string, message: string) => {
  if (!rootEl) return;
  const safeMsg = message.replace(/[<>&]/g, '');
  rootEl.innerHTML =
    '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;font-family:sans-serif;background:#FAF8F5;color:#0F172A;text-align:center;">' +
    '<div style="max-width:360px;">' +
    `<h1 style="font-size:18px;font-weight:800;margin:0 0 8px;">${title}</h1>` +
    `<p style="font-size:14px;color:#475569;margin:0 0 16px;">${safeMsg}</p>` +
    '<button onclick="location.reload()" style="background:#007AFF;color:#fff;border:0;border-radius:12px;padding:10px 18px;font-weight:700;cursor:pointer;">Retry</button>' +
    '</div></div>';
};

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    if (rootEl && rootEl.childElementCount === 0) {
      showStartupRecovery(
        'MYJPG could not finish loading',
        event.message || 'A startup error occurred. Please tap Retry.'
      );
    }
  });
  window.addEventListener('vite:preloadError', () => {
    if (rootEl && rootEl.childElementCount === 0) {
      showStartupRecovery(
        'Temporarily busy',
        'A screen file could not load right now. Please tap Retry in a moment.'
      );
    }
  });
}

if (rootEl) {
  try {
    createRoot(rootEl).render(
      <StrictMode>
        {isStagingPreview ? <PrivatePreviewGate><App /></PrivatePreviewGate> : <App />}
      </StrictMode>,
    );
  } catch (err) {
    console.error('[MYJPG] Fatal startup error:', err);
    showStartupRecovery(
      'MYJPG is reloading',
      'The app hit a startup interruption. Tap retry to load again.'
    );
  }
}

// The Android launch screen is released only after React has painted. This prevents the
// WebView's white document frame from ever being shown as the application startup screen.
requestAnimationFrame(() => {
  (window as any).AndroidGoogleAuth?.reportWebAppReady?.();
});

// Register service worker for Progressive Web App (PWA) support
// APK assets are already offline-capable. Also disable SW on AI Studio Cloud Run preview hosts
// so stale caches cannot pin mismatched chunks or trigger 10 parallel pre-cache requests that
// amplify preview-proxy 429 rate limits.
if ('serviceWorker' in navigator) {
  const isPreviewHost = /^ais-(dev|pre)-.*\.run\.app$/i.test(window.location.hostname || '');
  const isNativeWebView = Boolean((window as any).AndroidGoogleAuth);
  if (isNativeWebView || !import.meta.env.PROD || isPreviewHost || isStagingPreview) {
    try {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const reg of registrations) {
          reg.unregister().catch(() => {});
        }
      }).catch(() => {});
    } catch (_) {}
    if ('caches' in window && (isNativeWebView || isPreviewHost || isStagingPreview)) {
      try {
        caches.keys().then((keys) => {
          for (const key of keys) {
            caches.delete(key).catch(() => {});
          }
        }).catch(() => {});
      } catch (_) {}
    }
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          console.log('[Service Worker] Registered successfully with scope:', reg.scope);
          reg.update().catch(() => {});
          reg.addEventListener('updatefound', () => {
            const nextWorker = reg.installing;
            if (!nextWorker) return;
            nextWorker.addEventListener('statechange', () => {
              if (nextWorker.state === 'installed' && navigator.serviceWorker.controller) {
                nextWorker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch((err) => {
          console.warn('[Service Worker] Registration failed:', err);
        });
    });
  }
}

