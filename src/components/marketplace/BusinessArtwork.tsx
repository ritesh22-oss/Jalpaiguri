import React from 'react';

const styles = {
  grocery: ['#d1fae5', '#0e766e', '#f9bd4e'],
  clothing: ['#fce7f3', '#a53a80', '#ed987a'],
  books: ['#e0e7ff', '#4f51a2', '#fbbb55'],
  electronics: ['#dbeafe', '#2555a2', '#6fe0dc'],
  restaurant: ['#ffedd5', '#b64529', '#fac864'],
  cafe: ['#fef3c7', '#975226', '#e79d69'],
  bakery: ['#ffe4e6', '#b34a63', '#ffc779'],
  sweets: ['#f3e8ff', '#8a429e', '#f7bc65'],
};

export function BusinessArtwork({ category, food = false }: { category: string; food?: boolean }) {
  const key = /grocery|vegetable/i.test(category) ? 'grocery' : /cloth/i.test(category) ? 'clothing'
    : /book|stationery/i.test(category) ? 'books' : /electronic|hardware/i.test(category) ? 'electronics'
    : /café|tea/i.test(category) ? 'cafe' : /baker/i.test(category) ? 'bakery'
    : /sweet/i.test(category) ? 'sweets' : food ? 'restaurant' : 'grocery';
  const [bg, ink, accent] = styles[key];
  const symbols = {
    grocery: <><path d="M21 22h36l-5 14H26z" fill={accent}/><circle cx="29" cy="20" r="6"/><circle cx="40" cy="18" r="7"/><circle cx="51" cy="20" r="6"/></>,
    clothing: <path d="m30 13-11 7 6 9 5-2v12h20V27l5 2 6-9-11-7c-4 6-16 6-20 0Z" fill={accent}/>,
    books: <><path d="M22 15q12-2 18 4 6-6 18-4v22q-11-2-18 5-7-7-18-5z" fill="#fff"/><path d="M40 20v20M26 22l9 2m-9 3 9 2m10-5 9-2m-9 7 9-2"/></>,
    electronics: <><rect x="20" y="14" width="40" height="22" rx="3" fill={accent}/><path d="M40 36v7m-10 0h20m-18-17 4-4 4 7 6-7 4 4"/></>,
    restaurant: <><path d="M20 35h40m-36-2a16 16 0 0 1 32 0M40 18v-4" fill={accent}/><path d="M18 40h44"/></>,
    cafe: <><path d="M24 21h28v10a10 10 0 0 1-10 10h-8a10 10 0 0 1-10-10zm28 3h6a5 5 0 0 1 0 10h-7M20 43h42M36 9q-6 5 0 9m8-9q-6 5 0 9" fill={accent}/></>,
    bakery: <><path d="M18 35q4-13 13-14 7-9 17-2 10 0 15 13l-13-5-10 10-9-9z" fill={accent}/><path d="m32 21 8 10m6-11-5 12"/></>,
    sweets: <><path d="M22 34h36l-5 7H27z" fill={accent}/><circle cx="30" cy="28" r="7" fill="#fff"/><circle cx="40" cy="23" r="7" fill={accent}/><circle cx="50" cy="28" r="7" fill="#fff"/></>,
  };
  return <svg className="h-full w-full" viewBox="0 0 340 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path fill={bg} d="M0 0h340v170H0z"/><circle fill="#fff" opacity=".54" cx="273" cy="40" r="23"/>
    <path fill={ink} opacity=".11" d="M0 133q80-30 145 0 92 14 195-3v40H0z"/>
    <path d="M57 145h225M79 145v-19m178 19v-19" stroke={ink} strokeWidth="3" strokeLinecap="round"/>
    <path d="M62 127q16-37 33 0m146 0q16-37 33 0" fill={ink} opacity=".53"/>
    <rect x="100" y="55" width="140" height="90" rx="4" fill="#fff9eb" stroke={ink} strokeWidth="3"/>
    <path d="M92 62l14-23h128l14 23v12q-10 10-20 0-10 10-20 0-10 10-20 0-10 10-20 0-10 10-20 0-10 10-20 0-10 10-20 0-10 10-16 0z" fill={accent} stroke={ink} strokeWidth="3" strokeLinejoin="round"/>
    <path d="m117 40-8 34m29-34-8 34m50-34 8 34m13-34 8 34m17-34 3 34" stroke={ink} strokeWidth="2" opacity=".65"/>
    <rect x="113" y="92" width="68" height="39" rx="3" fill={bg} stroke={ink} strokeWidth="2"/>
    <path d="M193 145v-49h30v49" fill={ink}/><path d="M199 102h18v23h-18z" fill={bg}/><circle cx="216" cy="131" r="2" fill={accent}/>
    <g transform="translate(112 89) scale(.87)" fill={ink} stroke={ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{symbols[key]}</g>
  </svg>;
}
