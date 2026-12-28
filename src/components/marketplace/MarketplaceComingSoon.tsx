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
    supporting: 'A new dining experience is brewing.',
    secondary: 'Your next favourite food spot is just around the corner.',
  },
};

function ShopStorefrontSvg() {
  const id = useId();
  return (
    <svg
      viewBox="0 0 360 320"
      className="block h-auto w-full"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0D2B45" />
          <stop offset="68%" stopColor="#123E5C" />
          <stop offset="100%" stopColor="#0A2034" />
        </linearGradient>
        <radialGradient id={`${id}-moon`}>
          <stop offset="0%" stopColor="#D6F1FF" />
          <stop offset="100%" stopColor="#9EDBFF" stopOpacity="0.9" />
        </radialGradient>
        <radialGradient id={`${id}-lamp`}>
          <stop offset="0%" stopColor="#FFE1A0" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#FFCB6B" stopOpacity="0" />
        </radialGradient>
        <pattern id={`${id}-shutter`} width="12" height="11" patternUnits="userSpaceOnUse">
          <rect width="12" height="11" fill="#46687E" />
          <line x1="0" y1="2" x2="12" y2="2" stroke="#6489A0" strokeWidth="1.5" />
          <line x1="0" y1="9" x2="12" y2="9" stroke="#2F4D60" strokeWidth="1.2" />
        </pattern>
      </defs>

      {/* Rounded night-blue sky backdrop */}
      <rect width="360" height="320" rx="28" fill={`url(#${id}-sky)`} />
      <circle cx="292" cy="48" r="28" fill={`url(#${id}-moon)`} opacity="0.92" />

      {/* Ground shadow / pavement */}
      <rect x="0" y="268" width="360" height="52" rx="0" fill="#091B2C" />
      <line x1="20" y1="268" x2="340" y2="268" stroke="#1E4B6A" strokeWidth="2" opacity="0.6" />

      {/* Roof & overhang */}
      <rect x="44" y="64" width="272" height="18" rx="6" fill="#C7DDE6" />
      <rect x="34" y="80" width="292" height="10" rx="5" fill="#173C56" />

      {/* Main shop wall */}
      <rect x="48" y="90" width="264" height="178" fill="#E8DCC2" />
      <rect x="48" y="90" width="12" height="178" fill="#D5C6A8" />
      <rect x="300" y="90" width="12" height="178" fill="#D5C6A8" />

      {/* MYJPG MARKET signboard */}
      <rect x="64" y="102" width="232" height="44" rx="10" fill="#0B3B59" stroke="#53B8E8" strokeWidth="1.5" />
      <text
        x="180"
        y="131"
        textAnchor="middle"
        fontSize="19"
        fontWeight="900"
        letterSpacing="2.2"
        fill="#FFFFFF"
      >
        MYJPG MARKET
      </text>

      {/* Striped blue & cream awnings */}
      {Array.from({ length: 9 }, (_, i) => {
        const x = 44 + i * 30.2;
        const isBlue = i % 2 === 0;
        return (
          <g key={i}>
            <rect
              x={x}
              y="156"
              width="30.8"
              height="28"
              fill={isBlue ? '#1EA4DC' : '#F6E8CC'}
            />
            <path
              d={`M${x} 184 Q${x + 15.4} 198 ${x + 30.8} 184 Z`}
              fill={isBlue ? '#1689BA' : '#E7D4AF'}
            />
          </g>
        );
      })}

      {/* Closed rolling shutter */}
      <rect
        x="82"
        y="196"
        width="196"
        height="72"
        rx="4"
        fill={`url(#${id}-shutter)`}
        stroke="#27475B"
        strokeWidth="4"
      />
      <rect x="78" y="264" width="204" height="6" rx="2" fill="#1C3748" />

      {/* Warm lamps */}
      {[68, 292].map(x => (
        <g key={x}>
          <circle className="marketplace-lamp" cx={x} cy="204" r="20" fill={`url(#${id}-lamp)`} />
          <circle cx={x} cy="201" r="4" fill="#FFE6A8" />
        </g>
      ))}

      {/* Potted plants left & right */}
      {[56, 304].map(x => (
        <g key={x} transform={`translate(${x}, 244)`}>
          <path d="M0 0 C-18 -8 -20 -30 -4 -36 C2 -26 2 -12 0 0 Z" fill="#5DBB8A" />
          <path d="M0 0 C18 -8 20 -30 4 -36 C-2 -26 -2 -12 0 0 Z" fill="#46A175" />
          <path d="M-12 0 H12 L9 24 H-9 Z" fill="#A96950" />
          <rect x="-14" y="-3" width="28" height="5" rx="2" fill="#C27F62" />
        </g>
      ))}

      {/* Hanging swinging COMING SOON signboard */}
      <g transform="translate(180 190)">
        <g className="marketplace-sign">
          <line x1="-38" y1="0" x2="-58" y2="26" stroke="#E5C07B" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="38" y1="0" x2="58" y2="26" stroke="#E5C07B" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="-38" cy="2" r="3" fill="#F6CE82" />
          <circle cx="38" cy="2" r="3" fill="#F6CE82" />
          <g transform="rotate(-2 0 50)">
            <rect
              x="-80"
              y="24"
              width="160"
              height="54"
              rx="10"
              fill="#0A2538"
              stroke="#E7C27D"
              strokeWidth="2.5"
            />
            <text
              x="0"
              y="46"
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              letterSpacing="2.4"
              fill="#F5D393"
            >
              COMING
            </text>
            <text
              x="0"
              y="68"
              textAnchor="middle"
              fontSize="21"
              fontWeight="900"
              letterSpacing="2.8"
              fill="#FFFFFF"
            >
              SOON
            </text>
          </g>
        </g>
      </g>
    </svg>
  );
}

function CafeStorefrontSvg() {
  const id = useId();
  return (
    <svg
      viewBox="0 0 360 320"
      className="block h-auto w-full"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3E4962" />
          <stop offset="62%" stopColor="#7C6362" />
          <stop offset="100%" stopColor="#D69464" />
        </linearGradient>
        <radialGradient id={`${id}-moon`}>
          <stop offset="0%" stopColor="#FFE6B3" />
          <stop offset="100%" stopColor="#F8BE74" stopOpacity="0.92" />
        </radialGradient>
        <linearGradient id={`${id}-win`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFD98E" />
          <stop offset="100%" stopColor="#C98A4E" />
        </linearGradient>
      </defs>

      {/* Twilight-to-amber sky backdrop */}
      <rect width="360" height="320" rx="28" fill={`url(#${id}-sky)`} />
      <circle cx="290" cy="48" r="28" fill={`url(#${id}-moon)`} opacity="0.94" />

      {/* Ground pavement */}
      <rect x="0" y="268" width="360" height="52" fill="#2A3342" />
      <line x1="20" y1="268" x2="340" y2="268" stroke="#6B5A53" strokeWidth="2" opacity="0.6" />

      {/* Slanted café roof */}
      <path d="M52 70 H308 L322 92 H38 Z" fill="#2D5766" />

      {/* Café wall */}
      <rect x="52" y="92" width="256" height="176" fill="#EBD7B7" />
      <rect x="52" y="92" width="12" height="176" fill="#D9C2A0" />
      <rect x="296" y="92" width="12" height="176" fill="#D9C2A0" />

      {/* MYJPG CAFÉ sign */}
      <rect x="68" y="104" width="224" height="44" rx="10" fill="#5D3E2D" stroke="#CFA071" strokeWidth="1.5" />
      <text
        x="180"
        y="133"
        textAnchor="middle"
        fontSize="19"
        fontWeight="900"
        letterSpacing="2.2"
        fill="#FFF5E1"
      >
        MYJPG CAFÉ
      </text>

      {/* Cream & terracotta striped awnings */}
      {Array.from({ length: 9 }, (_, i) => {
        const x = 44 + i * 30.2;
        const isTerra = i % 2 === 0;
        return (
          <g key={i}>
            <rect
              x={x}
              y="156"
              width="30.8"
              height="28"
              fill={isTerra ? '#BD5E46' : '#F4E4C8'}
            />
            <path
              d={`M${x} 184 Q${x + 15.4} 198 ${x + 30.8} 184 Z`}
              fill={isTerra ? '#A34D38' : '#E2CDA9'}
            />
          </g>
        );
      })}

      {/* Warm lit wooden window (left) */}
      <rect x="76" y="200" width="96" height="62" rx="4" fill={`url(#${id}-win)`} stroke="#6E4A36" strokeWidth="5" />
      <line x1="124" y1="200" x2="124" y2="262" stroke="#6E4A36" strokeWidth="4" />
      <line x1="76" y1="231" x2="172" y2="231" stroke="#6E4A36" strokeWidth="4" />

      {/* Wooden café door (right) */}
      <rect x="200" y="196" width="76" height="72" rx="4" fill="#7D543D" stroke="#5A3A28" strokeWidth="4" />
      <rect x="212" y="206" width="52" height="32" rx="3" fill={`url(#${id}-win)`} />
      <circle cx="264" cy="248" r="3" fill="#FFD37E" />

      {/* Small outdoor café table with steaming cup */}
      <g transform="translate(116, 268)">
        <rect x="-3" y="0" width="6" height="24" fill="#5D483F" />
        <ellipse cx="0" cy="26" rx="18" ry="4" fill="#3D302A" />
        <ellipse cx="0" cy="-2" rx="34" ry="7" fill="#9D6B4F" />
        <rect x="-11" y="-16" width="22" height="14" rx="4" fill="#FFF6E5" />
        <path d="M11 -13 q6 0 6 4 t-6 4" fill="none" stroke="#FFF6E5" strokeWidth="2.5" />
        <path
          className="marketplace-steam"
          d="M-5 -21 q-5 -7 1 -13 m8 13 q-5 -7 1 -13"
          fill="none"
          stroke="#FFF4DC"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>

      {/* Hanging swinging COMING SOON signboard */}
      <g transform="translate(226 190)">
        <g className="marketplace-sign">
          <line x1="-30" y1="0" x2="-46" y2="22" stroke="#F0CC88" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="30" y1="0" x2="46" y2="22" stroke="#F0CC88" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="-30" cy="2" r="2.8" fill="#F8D58E" />
          <circle cx="30" cy="2" r="2.8" fill="#F8D58E" />
          <g transform="rotate(2.5 0 46)">
            <rect
              x="-70"
              y="22"
              width="140"
              height="52"
              rx="10"
              fill="#4A2F22"
              stroke="#E9C382"
              strokeWidth="2.5"
            />
            <text
              x="0"
              y="43"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="800"
              letterSpacing="2.2"
              fill="#F5D393"
            >
              COMING
            </text>
            <text
              x="0"
              y="64"
              textAnchor="middle"
              fontSize="20"
              fontWeight="900"
              letterSpacing="2.6"
              fill="#FFFFFF"
            >
              SOON
            </text>
          </g>
        </g>
      </g>
    </svg>
  );
}

export function MarketplaceComingSoon({ type }: { type: BusinessType }) {
  const text = copy[type];
  const food = type === 'food';
  return (
    <section
      className="marketplace-enter mx-auto flex w-full max-w-[420px] flex-col items-center px-2 py-2 text-center text-slate-900 dark:text-white"
      aria-label="Coming Soon · শীঘ্রই আসছে"
    >
      <div className="w-full overflow-hidden rounded-[28px] shadow-xl shadow-slate-900/20 dark:shadow-black/40">
        {food ? <CafeStorefrontSvg /> : <ShopStorefrontSvg />}
      </div>

      <div className="mt-6 space-y-2 px-2">
        <p
          className={`text-lg font-black uppercase tracking-[0.2em] ${
            food
              ? 'text-amber-600 dark:text-[#F4B971]'
              : 'text-sky-600 dark:text-[#38BDF8]'
          }`}
        >
          COMING SOON
        </p>
        <h2 lang="bn" className="text-[clamp(1.2rem,4.5vw,1.6rem)] font-black leading-snug">
          {text.headline}
        </h2>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          {text.supporting}
        </p>
      </div>
    </section>
  );
}
