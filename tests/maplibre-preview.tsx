import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MapLibreLocalMap } from '../src/components/map/MapLibreLocalMap';

function Preview() {
  const [isDark, setIsDark] = useState(false);
  const status = document.getElementById('map-status')!;
  document.getElementById('theme-toggle')!.onclick = () => {
    document.body.dataset.theme = isDark ? 'light' : 'dark';
    setIsDark((current) => !current);
  };
  return <MapLibreLocalMap
    places={[
      { id: 'preview-cafe', name: 'MYJPG test café', lat: 26.525, lng: 88.72, category: 'Café', locality: 'Jalpaiguri' },
      { id: 'preview-hospital', name: 'MYJPG test hospital', lat: 26.5400, lng: 88.7350, category: 'Hospital', locality: 'Jalpaiguri' },
    ]}
    center={{ lat: 26.525, lng: 88.72 }}
    userLocation={{ lat: 26.525, lng: 88.72 }}
    isDarkMode={isDark}
    onSelectPlace={(place) => { (window as Window & { __selectedPlace?: string }).__selectedPlace = place.id; }}
    onMapStatus={(next, detail) => { status.dataset.status = next; status.textContent = detail || next; }}
    className="w-full h-full"
  />;
}

createRoot(document.getElementById('map-root')!).render(<Preview />);
