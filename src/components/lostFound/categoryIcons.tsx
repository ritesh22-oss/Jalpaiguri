import React from 'react';
import {
  Wallet,
  Smartphone,
  KeyRound,
  FileText,
  ShoppingBag,
  PawPrint,
  Gem,
  Laptop,
  Car,
  Package
} from 'lucide-react';
import { normalizeLostFoundCategory } from '../../utils/lostFoundClient';

export function renderLostFoundCategoryIcon(raw?: string, className = 'w-4 h-4'): React.ReactNode {
  const cat = normalizeLostFoundCategory(raw);
  switch (cat) {
    case 'Wallet':
      return <Wallet className={className} />;
    case 'Mobile Phone':
      return <Smartphone className={className} />;
    case 'Keys':
      return <KeyRound className={className} />;
    case 'Documents':
      return <FileText className={className} />;
    case 'Bag':
      return <ShoppingBag className={className} />;
    case 'Pet':
      return <PawPrint className={className} />;
    case 'Jewellery':
      return <Gem className={className} />;
    case 'Electronics':
      return <Laptop className={className} />;
    case 'Vehicle':
      return <Car className={className} />;
    default:
      return <Package className={className} />;
  }
}

export const LostFoundBannerIllustration: React.FC<{ className?: string }> = ({ className = 'w-20 h-20' }) => (
  <svg
    viewBox="0 0 96 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="48" cy="48" r="40" fill="url(#lf_glow)" opacity="0.22" />
    <g className="animate-pulse-subtle">
      <rect x="24" y="34" width="38" height="28" rx="7" fill="white" fillOpacity="0.95" />
      <rect x="28" y="38" width="30" height="8" rx="3" fill="#BAE6FD" />
      <circle cx="52" cy="52" r="4" fill="#0284C7" />
      <circle cx="62" cy="30" r="13" fill="#E0F2FE" stroke="#0EA5E9" strokeWidth="2.5" />
      <path d="M71.5 39.5L78 46" stroke="#0284C7" strokeWidth="3" strokeLinecap="round" />
      <path d="M58 30H66M62 26V34" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" />
    </g>
    <defs>
      <radialGradient id="lf_glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(48 48) rotate(90) scale(40)">
        <stop stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#38BDF8" stopOpacity="0" />
      </radialGradient>
    </defs>
  </svg>
);

export const LostFoundEmptyIllustration: React.FC<{ className?: string }> = ({ className = 'w-24 h-24' }) => (
  <svg
    viewBox="0 0 112 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <ellipse cx="56" cy="80" rx="38" ry="8" className="fill-sky-200/50 dark:fill-sky-500/15" />
    <rect
      x="24"
      y="22"
      width="50"
      height="48"
      rx="12"
      className="fill-sky-50 stroke-sky-300 dark:fill-[#13284D] dark:stroke-sky-500/40"
      strokeWidth="2"
    />
    <path
      d="M36 38H62M36 48H54M36 58H48"
      className="stroke-sky-300 dark:stroke-sky-500/50"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <circle
      cx="74"
      cy="46"
      r="16"
      className="fill-white stroke-[#007AFF] dark:fill-[#0B1730] dark:stroke-sky-400"
      strokeWidth="2.5"
    />
    <path
      d="M85.5 57.5L94 66"
      className="stroke-[#007AFF] dark:stroke-sky-400"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <circle cx="74" cy="44" r="3" className="fill-sky-400" />
    <path d="M68 51C69.5 48.5 78.5 48.5 80 51" className="stroke-sky-400" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
