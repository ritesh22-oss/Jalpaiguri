import { RealLocationCard } from '../common/RealLocationCard';
import React from 'react';
import { Loader2, MapPin, ShieldAlert } from 'lucide-react';
import { JPGLogo } from '../common/JPGLogo';
import { DeveloperAccess } from '../common/DeveloperAccess';
import { useNav } from '../../context/NavigationContext';

export function LocationVerificationView() {
  const { navigate } = useNav();
  return <div className="min-h-[100dvh] bg-[#F8FBFF] dark:bg-[#020617] text-[#0F172A] dark:text-white p-6 flex flex-col justify-center gap-6 max-w-lg mx-auto">
    <JPGLogo size="sm" showText />
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-white/10 p-6 space-y-4 text-center">
      <MapPin className="w-10 h-10 mx-auto text-[#007AFF]" />
      <h1 className="text-xl font-bold">Verifying your location</h1>
      <p className="text-sm text-slate-500">Allow location access so MYJPG can check whether you are inside the supported Jalpaiguri service area.</p>
      <Loader2 className="w-6 h-6 mx-auto animate-spin text-[#007AFF]" />
      <p role="status" className="text-xs">Waiting for real device GPS…</p>
    </div>
    <RealLocationCard />
    <DeveloperAccess />
    <button className="flex items-center justify-center gap-2 text-rose-600 text-sm font-bold" onClick={() => navigate('safety-sos')}><ShieldAlert className="w-4 h-4" />National emergency resources</button>
  </div>;
}
