import React, { useId } from 'react';
import type { BusinessType } from '../../types/marketplace';
import './marketplace.css';

const copy = {
  shop: {
    headline: 'জলপাইগুড়ির দোকান, এবার আরও কাছে!',
    supporting: 'Your favourite local shops, all in one place.',
    secondary: 'Our local marketplace is getting ready. Stay tuned!',
  },
  food: {
    headline: 'চা, Coffee আর আড্ডা — আর একটু অপেক্ষা!',
    supporting: 'Your next favourite food spot is just around the corner.',
    secondary: 'A new local dining experience is brewing.',
  },
};

function Storefront({ food }: { food: boolean }) {
  const id = useId();
  const roof = food ? '#215461' : '#244c70';
  const wall = food ? '#f1d8ac' : '#f5dfa8';
  const stripe = food ? '#bc6049' : '#167ca9';
  const frame = food ? '#734839' : '#1f4c64';
  return <svg viewBox="0 0 720 388" className="block h-auto w-full" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient id={`${id}-sky`} x2="0" y2="1">
        <stop stopColor={food ? '#4c516e' : '#114365'}/>
        <stop offset="1" stopColor={food ? '#e4a67a' : '#80b4c6'}/>
      </linearGradient>
      <linearGradient id={`${id}-glass`} x2="0.65" y2="1">
        <stop stopColor={food ? '#ffe4a4' : '#bde1e7'}/>
        <stop offset="1" stopColor={food ? '#cd8557' : '#4f849e'}/>
      </linearGradient>
      <radialGradient id={`${id}-light`}>
        <stop stopColor="#ffdb94" stopOpacity=".95"/><stop offset="1" stopColor="#ffcc7d" stopOpacity="0"/>
      </radialGradient>
      <pattern id={`${id}-shutter`} width="10" height="12" patternUnits="userSpaceOnUse">
        <path d="M0 0h10v12H0z" fill="#53778a"/>
        <path d="M0 1h10" stroke="#7295a1" strokeWidth="2"/>
        <path d="M0 10h10" stroke="#36596c"/>
      </pattern>
    </defs>
    <path d="M0 0h720v388H0z" fill={`url(#${id}-sky)`}/>
    <circle cx="600" cy="59" r="44" fill={food ? '#ffd69a' : '#d6edf2'} opacity=".78"/>
    <path d="M0 236q45-33 91-10 45-49 96-6 46-19 87 13l300 14q55-49 92-27 27-16 54 3v80H0z" fill={food ? '#855e60' : '#4d8197'} opacity=".55"/>
    <path d="M0 266h720v122H0z" fill="#283f51"/>
    <path d="M0 302h720v18H0z" fill={food ? '#92796b' : '#617c8a'}/>
    <path d="M0 323h720" stroke="#152e43" strokeWidth="4"/>
    <path d="M25 365h670" stroke="#7ca0ab" strokeOpacity=".48" strokeWidth="2" strokeDasharray="15 13"/>
    <ellipse cx="360" cy="316" rx="282" ry="20" fill="#122a40" opacity=".65"/>
    <path d="M128 105h463v201H128z" fill={wall}/>
    <path d="M121 103h477l-33-36H157z" fill={roof}/>
    <path d="M121 104h477" stroke="#172e45" strokeWidth="6" strokeLinecap="round"/>
    <path d="M145 105v201m429-201v201" stroke={frame} strokeOpacity=".23" strokeWidth="8"/>
    <rect x="174" y="114" width="371" height="47" rx="5" fill={food ? '#49362e' : '#153951'} stroke={food ? '#bc8b61' : '#76bddd'} strokeWidth="2"/>
    <text x="360" y="134" textAnchor="middle" fontSize="18" fontWeight="800" letterSpacing="3" fill="#fff4dc">{food ? 'MYJPG CAFÉ' : 'MYJPG'}</text>
    <text x="360" y="151" textAnchor="middle" fontSize="10" fontWeight="700" letterSpacing="2.7" fill={food ? '#ffd28b' : '#b9e9f5'}>{food ? 'CHA · COFFEE · ADDA' : 'LOCAL MARKETPLACE'}</text>
    {Array.from({ length: 10 }, (_, n) => {
      const x = 126 + n * 47;
      return <path key={x} d={`M${x + 2} 169h47l3 28q-23 15-47 0z`} fill={n % 2 ? '#f7dfae' : stripe}/>;
    })}
    <rect x="152" y="209" width={food ? 196 : 146} height="84" rx="5" fill={`url(#${id}-glass)`} stroke={frame} strokeWidth="7"/>
    <path d={food ? 'M250 209v84m-97-41h194' : 'M225 209v84m-73-41h145'} stroke={frame} strokeWidth="4"/>
    <path d="M158 290h185" stroke={wall} strokeWidth="2" opacity=".6"/>
    {food ? <>
      <rect x="370" y="203" width="103" height="102" rx="5" fill="#815c45" stroke={frame} strokeWidth="6"/>
      <rect x="381" y="213" width="81" height="59" rx="3" fill={`url(#${id}-glass)`}/>
      <path d="M384 281h75v15h-75z" fill="#644737"/><circle cx="454" cy="277" r="3" fill="#ffca75"/>
      <path d="M501 255h64v50h-64z" fill="#ae7754"/>
      <ellipse cx="279" cy="306" rx="58" ry="7" fill="#886041"/><path d="M276 306h6v28h-6z" fill="#57453b"/>
      <path d="M264 288h24v9q0 6-5 6h-14q-5 0-5-6zm24 3h4q5 0 5 4t-5 4h-4" fill="#f7e9c9" stroke="#f7e9c9" strokeWidth="2"/>
      <path className="marketplace-steam" d="M272 282q-7-6 1-12m9 12q-7-7 1-14" fill="none" stroke="#fff1ce" strokeWidth="2" strokeLinecap="round"/>
    </> : <>
      <rect x="318" y="206" width="242" height="94" rx="3" fill={`url(#${id}-shutter)`} stroke={frame} strokeWidth="5"/>
      <path d="M316 301h246" stroke="#243c4a" strokeWidth="7"/>
    </>}
    {[156, 566].map(x => <g key={x}>
      <circle className="marketplace-lamp" cx={x} cy="220" r="30" fill={`url(#${id}-light)`}/>
      <path d={`M${x - 7} 209q7-10 14 0l4 6h-22z`} fill={frame}/>
      <path d={`M${x - 4} 215h8q0 7-4 7t-4-7z`} fill="#ffd482"/>
    </g>)}
    {[111, 608].map((x, n) => <g key={x} transform={`translate(${x},${n ? 293 : 299})`}>
      <path d="M0 1q-25-14-22-38 17 2 24 20 1-16 17-27 10 24-17 45" fill="#46947e"/>
      <path d="M0 2q-4-21-7-29m10 22 10-25" stroke="#86b69a" fill="none" strokeWidth="2"/>
      <path d="M-13 0h27l-4 20H-9z" fill="#b26e52"/><path d="M-15 0h31" stroke="#de9b70" strokeWidth="4" strokeLinecap="round"/>
    </g>)}
    <g transform={food ? 'translate(420 225) scale(.67)' : 'translate(439 218)'}>
      <g className="marketplace-sign">
        <path d="M-50 26-19 0h38l31 26" fill="none" stroke="#e8bd79" strokeWidth="2.6" strokeLinejoin="round"/>
        <circle cx="-19" cy="0" r="2.5" fill="#f6cc83"/><circle cx="19" cy="0" r="2.5" fill="#f6cc83"/>
        <rect x="-70" y="24" width="140" height="48" rx="7" fill={food ? '#473127' : '#09283b'} stroke="#efc685" strokeWidth="2.5"/>
        <text x="0" y="54" textAnchor="middle" fontSize="13" fontWeight="900" letterSpacing="1.5" fill="#ffebc4">COMING SOON</text>
      </g>
    </g>
  </svg>;
}

export function MarketplaceComingSoon({ type }: { type: BusinessType }) {
  const text = copy[type];
  const food = type === 'food';
  return <section className="marketplace-enter mx-auto max-w-[720px] overflow-hidden rounded-[26px] border border-sky-900/10 bg-[#f3f8fb] text-slate-900 dark:border-sky-100/15 dark:bg-[#0d2234] dark:text-white" aria-label="Coming Soon · শীঘ্রই আসছে">
    <Storefront food={food}/>
    <div className="space-y-2 px-4 pb-7 pt-5 text-center sm:px-8 sm:pb-9 sm:pt-7">
      <p className={`mx-auto w-fit rounded-full border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider ${food ? 'border-amber-700/30 bg-amber-100 text-amber-900 dark:bg-amber-300/10 dark:text-amber-200' : 'border-sky-600/30 bg-sky-100 text-sky-900 dark:bg-sky-300/10 dark:text-sky-200'}`}>Coming Soon</p>
      <h2 lang="bn" className="pt-1 text-[clamp(1.25rem,4vw,2rem)] font-black leading-snug">{text.headline}</h2>
      <p className="text-sm font-semibold sm:text-base">{text.supporting}</p>
      <p className="text-xs text-slate-600 dark:text-slate-300 sm:text-sm">{text.secondary}</p>
    </div>
  </section>;
}
