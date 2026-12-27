import React, { useState } from 'react';
import { CheckCircle2, LocateFixed, MapPin, Settings, ShieldAlert } from 'lucide-react';
import { useLocation } from '../../context/LocationContext';
import { useAuth } from '../../context/AuthContext';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { DeveloperAccess, DeveloperModePanel } from './DeveloperAccess';
import { JPGLogo } from './JPGLogo';

export function LocationVerificationPanel({ mode }: { mode: 'checking' | 'permission' | 'outside' }) {
  const { realLocationStatus, locationPermission, realDeviceLocation, realCoverageStatus, isSimulating,
    errorMessage, requestRealDeviceLocation, setIsLocationSelectorOpen } = useLocation();
  const { isAuthenticated, logout } = useAuth();
  const { navigate } = useNav();
  const { isBengali } = useLanguage();
  const [retrying, setRetrying] = useState(false);
  const [settingsHelp, setSettingsHelp] = useState(false);
  const [networkIssue, setNetworkIssue] = useState(false);
  const t = (en: string, bn: string) => isBengali ? bn : en;
  const makeFix = async () => {
    setRetrying(true);
    setNetworkIssue(false);
    try { await requestRealDeviceLocation(); }
    catch { setNetworkIssue(true); }
    finally { setRetrying(false); }
  };
  const gpsDisabled = /enable device location/i.test(errorMessage || '');
  const inaccurate = /fresh precise|accurac/i.test(errorMessage || '');
  const checking = mode === 'checking' || retrying;
  const verified = realCoverageStatus === 'INSIDE' && !checking;
  const title = checking ? t('Verifying your location', 'আপনার অবস্থান যাচাই হচ্ছে')
    : verified ? t('Location verified', 'অবস্থান যাচাই হয়েছে')
    : mode === 'outside' ? t('Outside the MYJPG service area', 'MYJPG পরিষেবা এলাকার বাইরে')
    : networkIssue ? t('Connection interrupted', 'সংযোগ বিচ্ছিন্ন হয়েছে')
    : gpsDisabled ? t('Device location is off', 'ডিভাইসের লোকেশন বন্ধ')
    : inaccurate ? t('A more precise location is needed', 'আরও নির্ভুল অবস্থান প্রয়োজন')
    : realLocationStatus === 'timeout' ? t('Location check timed out', 'অবস্থান যাচাইয়ের সময় শেষ')
    : realLocationStatus === 'unavailable' ? t('Location is temporarily unavailable', 'সাময়িকভাবে অবস্থান পাওয়া যাচ্ছে না')
    : t('Allow location access', 'লোকেশন ব্যবহারের অনুমতি দিন');
  const locality = [realDeviceLocation?.neighbourhood, realDeviceLocation?.city || realDeviceLocation?.district].filter(Boolean).join(', ');
  return <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-4 bg-slate-50 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] text-slate-900 dark:bg-[#091524] dark:text-white">
    <header className="flex items-center justify-between">
      <JPGLogo size="sm" showText />
      <button type="button" onClick={() => navigate('safety-sos')} className="flex min-h-12 items-center gap-1 rounded-xl px-2 font-bold text-rose-700 dark:text-rose-300">
        <ShieldAlert size={18} aria-hidden="true" /> SOS
      </button>
    </header>
    <section className="grid gap-3 rounded-3xl border border-sky-200 bg-white p-4 dark:border-slate-700 dark:bg-[#122234]">
      <div className="relative grid h-24 place-items-center overflow-hidden rounded-2xl bg-linear-to-br from-blue-100 to-cyan-100 text-blue-700 dark:from-blue-950 dark:to-sky-950 dark:text-sky-200">
        <svg viewBox="0 0 320 100" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true" preserveAspectRatio="none">
          <path d="M0 65 72 44l49 21 46-45 58 6 95 48M42 0l12 29 30 29 5 42M190 0l5 31 29 37 36 32M0 85l90-19 50 28 42-8 27-41 111-18" stroke="currentColor" strokeWidth="3" fill="none"/>
          <circle cx="160" cy="50" r="28" stroke="currentColor" strokeDasharray="4 4" fill="none"/>
          <circle cx="160" cy="50" r="42" stroke="currentColor" strokeDasharray="2 5" fill="none"/>
        </svg>
        {verified ? <CheckCircle2 size={40} aria-hidden="true" /> :
          <MapPin className={checking ? 'motion-safe:animate-pulse' : ''} size={42} aria-hidden="true" />}
      </div>
      <h1 className="text-xl font-extrabold" aria-live="polite">{title}</h1>
      <p className="text-sm text-slate-700 dark:text-slate-300">
        {checking ? t('Checking availability of MYJPG services in your area.', 'আপনার এলাকায় MYJPG পরিষেবা পাওয়া যায় কি না যাচাই করা হচ্ছে।')
          : mode === 'outside' ? locality || t('MYJPG resident services are available in Jalpaiguri.', 'MYJPG নাগরিক পরিষেবা জলপাইগুড়িতে উপলব্ধ।')
          : inaccurate ? t('Turn on precise location and try again.', 'নির্ভুল লোকেশন চালু করে আবার চেষ্টা করুন।')
          : t('MYJPG uses foreground location to check the Jalpaiguri service area.', 'জলপাইগুড়ি পরিষেবা এলাকা যাচাই করতে MYJPG লোকেশন ব্যবহার করে।')}
      </p>
      {!checking && <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void makeFix()} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue-700 px-3 font-bold text-white">
          <LocateFixed size={17} />{realLocationStatus === 'permission_request' ? t('Allow location', 'লোকেশন অনুমোদন করুন') : t('Retry location', 'আবার চেষ্টা করুন')}
        </button>
        {mode === 'permission' && (locationPermission === 'denied' || gpsDisabled || inaccurate) && <button type="button"
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 px-3 font-bold dark:border-slate-600" onClick={() => {
            const native = (window as any).MYJPGGps;
            if (native) native.postMessage(JSON.stringify({ action: gpsDisabled ? 'settings' : 'appSettings' }));
            else setSettingsHelp(true);
          }}><Settings size={17} />{t('Open settings', 'সেটিংস খুলুন')}</button>}
      </div>}
      {settingsHelp && <p role="status" className="text-sm">{t('Allow Location in your browser’s site settings, then retry.', 'ব্রাউজারের সাইট সেটিংসে লোকেশন অনুমোদন করে আবার চেষ্টা করুন।')}</p>}
      <button type="button" onClick={() => setIsLocationSelectorOpen(true)} className="min-h-12 justify-self-start font-bold text-blue-700 underline dark:text-sky-300">
        {t('Browse or select a location', 'এলাকা দেখুন বা বেছে নিন')}
      </button>
    </section>
    {isSimulating ? <DeveloperModePanel /> : <DeveloperAccess />}
    {isAuthenticated && mode === 'outside' && <button type="button" className="min-h-12 text-left font-semibold" onClick={() => void logout()}>
      {t('Sign out', 'সাইন আউট')}
    </button>}
  </div>;
}
