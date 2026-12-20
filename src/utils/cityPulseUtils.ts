import { CityNewsCategory, CityNewsItem } from '../services/cityPulseService';

export interface CategoryMeta {
  labelEn: string;
  labelBn: string;
  gradientClass: string;
  accentTextClass: string;
}

export const CITY_PULSE_CATEGORY_META: Record<CityNewsCategory, CategoryMeta> = {
  Latest: {
    labelEn: 'Latest',
    labelBn: 'সর্বশেষ',
    gradientClass: 'from-[#0A2540] via-[#0D3B66] to-[#0052CC]',
    accentTextClass: 'text-sky-200',
  },
  Government: {
    labelEn: 'Government',
    labelBn: 'প্রশাসন',
    gradientClass: 'from-[#0B1F3A] via-[#123765] to-[#1D4ED8]',
    accentTextClass: 'text-blue-200',
  },
  Traffic: {
    labelEn: 'Traffic',
    labelBn: 'ট্রাফিক',
    gradientClass: 'from-[#172033] via-[#1E3A5F] to-[#2563EB]',
    accentTextClass: 'text-amber-200',
  },
  Events: {
    labelEn: 'Events',
    labelBn: 'অনুষ্ঠান',
    gradientClass: 'from-[#0E2439] via-[#154360] to-[#0369A1]',
    accentTextClass: 'text-cyan-200',
  },
  Safety: {
    labelEn: 'Safety',
    labelBn: 'নিরাপত্তা',
    gradientClass: 'from-[#1F1D2E] via-[#3A2237] to-[#7F1D1D]',
    accentTextClass: 'text-rose-200',
  },
  Utilities: {
    labelEn: 'Utilities',
    labelBn: 'পরিসেবা',
    gradientClass: 'from-[#0D2137] via-[#134E4A] to-[#0F766E]',
    accentTextClass: 'text-teal-200',
  },
  Education: {
    labelEn: 'Education',
    labelBn: 'শিক্ষা',
    gradientClass: 'from-[#0F1E3A] via-[#1E3A8A] to-[#1D4ED8]',
    accentTextClass: 'text-indigo-200',
  },
};

export function getCategoryLabel(category: CityNewsCategory, isBengali: boolean): string {
  const meta = CITY_PULSE_CATEGORY_META[category] || CITY_PULSE_CATEGORY_META.Latest;
  return isBengali ? meta.labelBn : meta.labelEn;
}

export function isSafeExternalUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatKolkataDateTime(iso: string | undefined, isBengali: boolean): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(isBengali ? 'bn-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function formatKolkataDateOnly(iso: string | undefined, isBengali: boolean): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(isBengali ? 'bn-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

export function formatRelativeTime(iso: string | undefined, isBengali: boolean): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const diffMin = Math.round((Date.now() - ms) / 60000);
  if (diffMin < 1) return isBengali ? 'এইমাত্র' : 'Just now';
  if (diffMin < 60) return isBengali ? `${diffMin} মি. আগে` : `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return isBengali ? `${diffHr} ঘণ্টা আগে` : `${diffHr}h ago`;
  return formatKolkataDateOnly(iso, isBengali);
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function downloadEventCalendarIcs(event: CityNewsItem): boolean {
  if (!event.eventStartAt) return false;
  const start = new Date(event.eventStartAt);
  if (Number.isNaN(start.getTime())) return false;
  const end = event.eventEndAt ? new Date(event.eventEndAt) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const safeEnd = Number.isNaN(end.getTime()) ? new Date(start.getTime() + 2 * 60 * 60 * 1000) : end;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MYJPG//Jalpaiguri City Pulse//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@myjpg.local`,
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(safeEnd)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.summary + (event.sources[0]?.url ? `\nSource: ${event.sources[0].url}` : ''))}`,
    event.venue ? `LOCATION:${escapeIcsText(`${event.venue}, Jalpaiguri`)}` : 'LOCATION:Jalpaiguri',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${event.id}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

export function buildCityPulseShareUrl(newsId: string): string {
  if (typeof window === 'undefined') return `/city-pulse/news/${encodeURIComponent(newsId)}`;
  if (window.location.protocol === 'file:' || window.location.hostname === 'appassets.androidplatform.net') {
    return `https://jalpaiguri-9xup.vercel.app/city-pulse/news/${encodeURIComponent(newsId)}`;
  }
  return `${window.location.origin}/city-pulse/news/${encodeURIComponent(newsId)}`;
}
