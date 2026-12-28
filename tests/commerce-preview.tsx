import React from 'react';
import { createRoot } from 'react-dom/client';
import { connectAuthEmulator, signInWithEmailAndPassword } from 'firebase/auth';
import { connectFirestoreEmulator } from 'firebase/firestore';
import { auth, db } from '../src/lib/firebase';
import { NavigationProvider, useNav } from '../src/context/NavigationContext';
import { AuthProvider } from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import { LocationProvider } from '../src/context/LocationContext';
import { CartProvider } from '../src/context/CartContext';
import { CommerceProvider } from '../src/context/CommerceContext';
import { MarketplaceView } from '../src/components/marketplace/MarketplaceView';
import { CommerceTestingPanel } from '../src/components/commerce/CommerceTestingPanel';
import { StoreExperienceView } from '../src/components/commerce/StoreExperienceView';
import { CheckoutView } from '../src/components/commerce/CheckoutView';
import { EarnDashboardView } from '../src/components/earn/EarnDashboardView';
import { LiveDeliveryTrackingView } from '../src/components/commerce/LiveDeliveryTrackingView';
import '../src/index.css';

const params = new URLSearchParams(location.search);
if (location.hostname !== '127.0.0.1') throw new Error('Commerce preview requires local emulators.');
connectAuthEmulator(auth, `http://127.0.0.1:${params.get('auth')}`, { disableWarnings: true });
connectFirestoreEmulator(db, '127.0.0.1', Number(params.get('firestore')));

function TestApp() {
  const { currentView, navigate } = useNav();
  return <main className="mx-auto max-w-3xl">
    <nav aria-label="Preview navigation" className="flex flex-wrap gap-3 bg-white p-2 text-sm text-slate-900">
      <button onClick={() => navigate('profile')}>Profile preview</button>
      <button onClick={() => navigate('shop-marketplace')}>Shops preview</button>
      <button onClick={() => navigate('dining-marketplace')}>Food preview</button>
      <button onClick={() => navigate('earn-dashboard')}>Earn preview</button>
    </nav>
    {currentView === 'shop-marketplace' ? <MarketplaceView key="shop" type="shop"/> :
      currentView === 'dining-marketplace' ? <MarketplaceView key="food" type="food"/> :
        currentView === 'virtual-store' ? <StoreExperienceView/> :
          currentView === 'commerce-checkout' ? <CheckoutView/> :
            currentView === 'earn-dashboard' ? <EarnDashboardView/> :
              currentView === 'delivery-tracking' ? <LiveDeliveryTrackingView/> : <CommerceTestingPanel/>}
  </main>;
}

const user = params.get('user');
if (user) await signInWithEmailAndPassword(auth, `${user}@example.test`, 'commerce-fixture-pass');
createRoot(document.getElementById('root')!).render(<ThemeProvider><LanguageProvider>
  <AuthProvider><LocationProvider><NavigationProvider><CartProvider><CommerceProvider>
    <TestApp />
  </CommerceProvider></CartProvider></NavigationProvider></LocationProvider></AuthProvider>
</LanguageProvider></ThemeProvider>);
