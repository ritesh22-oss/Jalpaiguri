import React from 'react';

const artwork: Record<string, React.ReactNode> = {
  doctors: <><circle cx="30" cy="18" r="8" fill="#df9d76"/><path d="M22 17q0-12 13-8l4 6-11-2-6 7Z" fill="#273d69"/><path d="M16 48v-9q0-10 13-12l9 2q9 3 9 11v8" fill="#eaf7ff"/><path d="M24 29v9a6 6 0 0012 0v-9m0 9h5v5" fill="none" stroke="#0070b6" strokeWidth="2.5"/><circle cx="41" cy="44" r="2.4" fill="#0070b6"/></>,
  pharmacies: <><rect x="12" y="19" width="20" height="28" rx="4" fill="#39b2cf"/><rect x="15" y="13" width="14" height="8" rx="2" fill="#286c91"/><rect x="15" y="26" width="14" height="12" rx="2" fill="#f4ffff"/><path d="M19 32h6m-3-3v6" stroke="#14618c" strokeWidth="2"/><rect x="34" y="28" width="11" height="19" rx="5.5" transform="rotate(30 39 35)" fill="#ffbf75"/></>,
  hospitals: <><rect x="10" y="26" width="42" height="20" rx="3" fill="#90d5c4"/><rect x="20" y="11" width="22" height="35" rx="3" fill="#388c86"/><path d="M26 21h10m-5-5v10" stroke="#fff" strokeWidth="3"/><path d="M15 33h3m26 0h3m-20 13V35h8v11" fill="none" stroke="#e0fff4" strokeWidth="3"/></>,
  diagnostics: <><path d="M25 12h12v15l10 14q3 7-4 7H19q-7 0-4-7l10-14Z" fill="#a7a0f3"/><path d="M21 36h20l5 8H16Z" fill="#6657b7"/><path d="M24 12h14" stroke="#5b4ca9" strokeWidth="3" strokeLinecap="round"/><circle cx="29" cy="34" r="2" fill="white"/><circle cx="34" cy="40" r="1.5" fill="white"/></>,
  vaccination: <g transform="rotate(40 30 30)"><path d="M30 6v12m-8-9h16m-14 8h12v25H24zm6 25v12m-6-25h6m-6 7h6" fill="none" stroke="#a44d81" strokeWidth="3" strokeLinecap="round"/><path d="M26 20h8v20h-8Z" fill="#f2a3be"/></g>,
  camps: <><path d="M9 29 30 12l23 17Z" fill="#378bc4"/><path d="M15 29h32v20H15Z" fill="#a8e1f2"/><path d="M26 49V33h9v16m-8-27h7m-3-3v6" fill="none" stroke="#126192" strokeWidth="3"/><path d="M18 44h5m15 0h5" stroke="#fff" strokeWidth="3"/></>,
  ambulance: <><path d="M8 22h29l12 10v12H8Z" fill="#f7fafa"/><path d="M8 35h41v5H8" fill="#e46d77"/><path d="M36 25v9h12L40 26Z" fill="#93c9e5"/><path d="M18 28h9m-4.5-4v8" stroke="#bd3451" strokeWidth="2.5"/><path d="M25 20v-4h8v4" fill="#4c8ad2"/><circle cx="17" cy="45" r="4" fill="#233350"/><circle cx="41" cy="45" r="4" fill="#233350"/></>,
  blood: <><path d="M31 10c-6 10-14 17-14 26a14 14 0 0028 0c0-9-8-16-14-26Z" fill="#db557a"/><path d="M25 36h12m-6-6v12" stroke="#fff" strokeWidth="3" strokeLinecap="round"/><path d="M16 49h30" stroke="#f4a6b4" strokeWidth="2"/></>,
  all: <><rect x="14" y="15" width="35" height="34" rx="6" fill="#609ace"/><path d="M23 27h17m-17 6h17m-17 6h12" stroke="#edf9ff" strokeWidth="3" strokeLinecap="round"/><path d="M27 14v-3h9v3" fill="none" stroke="#27648e" strokeWidth="3"/></>,
};

export function HealthServiceIllustration({ kind, className = '' }: { kind: string; className?: string }) {
  return <svg viewBox="0 0 62 60" aria-hidden="true" className={className}>
    <ellipse cx="31" cy="48" rx="24" ry="5" fill="currentColor" opacity=".10"/>
    {artwork[kind] || artwork.all}
  </svg>;
}
