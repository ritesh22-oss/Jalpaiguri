import React from 'react';
import { createRoot } from 'react-dom/client';
import { connectFirestoreEmulator } from 'firebase/firestore';
import { db } from '../src/lib/firebase';
import { NavigationProvider, useNav } from '../src/context/NavigationContext';
import { LocationProvider } from '../src/context/LocationContext';
import { AuthProvider } from '../src/context/AuthContext';
import { LanguageProvider, useLanguage } from '../src/context/LanguageContext';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { CartProvider } from '../src/context/CartContext';
import { BusinessDetail, MarketplaceView } from '../src/components/marketplace/MarketplaceView';
import { HomeServiceGrid } from '../src/components/home/HomeServiceGrid';
import '../src/index.css';

const params = new URLSearchParams(location.search);
const port = Number(params.get('firestore'));
if (location.hostname !== '127.0.0.1' || !port) throw new Error('Marketplace fixtures require a local Firestore emulator');
connectFirestoreEmulator(db, '127.0.0.1', port);

function TestApp() {
  const { currentView, navigate } = useNav();
  const { toggleTheme } = useTheme();
  const { setLanguage, isBengali } = useLanguage();
  return <>
    <nav className="flex flex-wrap gap-3 p-2">
      <button onClick={() => navigate('shop-marketplace')}>Test shops</button>
      <button onClick={() => navigate('dining-marketplace')}>Test cafés</button>
      <button onClick={() => navigate('home')}>Test services</button>
      <button onClick={toggleTheme}>Test theme</button>
      <button onClick={() => setLanguage(isBengali ? 'en' : 'bn')}>Test language</button>
    </nav>
    {currentView === 'home' ? <HomeServiceGrid/> : currentView === 'shop-detail' ? <BusinessDetail type="shop"/>
      : currentView === 'restaurant-detail' ? <BusinessDetail type="food"/>
      : currentView === 'dining-marketplace' ? <MarketplaceView key="food" type="food"/> : <MarketplaceView key="shop" type="shop"/>}
  </>;
}

createRoot(document.getElementById('root')!).render(<ThemeProvider><LanguageProvider><AuthProvider>
  <LocationProvider><NavigationProvider><CartProvider><TestApp/></CartProvider></NavigationProvider></LocationProvider>
</AuthProvider></LanguageProvider></ThemeProvider>);
