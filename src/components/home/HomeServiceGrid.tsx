import React, { useRef, useState } from 'react';
import { Briefcase, ChevronLeft, ChevronRight, GraduationCap, Landmark, MapPin, PawPrint, ShieldCheck, Stethoscope, Wallet } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useNav } from '../../context/NavigationContext';
import { SERVICE_GROUPS } from './serviceDirectory';

const registry = SERVICE_GROUPS.flatMap(group => group.items);
const registered = (id: string) => registry.find(service => service.id === id)!;
const newService = (id: string, labelEn: string, labelBn: string, Icon: typeof Stethoscope, view: Parameters<ReturnType<typeof useNav>['navigate']>[0]) => ({
  id, labelEn, labelBn, icon: <Icon className="size-5" />,
  accentClass: 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-200',
  onSelect: (navigate: ReturnType<typeof useNav>['navigate']) => navigate(view),
});
const prioritized = [
  newService('srv-doctor-medicine', 'Doctor & Medicine', 'ডাক্তার ও ওষুধ', Stethoscope, 'medical'),
  { ...registered('dir-restaurants'), id: 'srv-food-cafes', labelEn: 'Food & Cafés', labelBn: 'খাবার' },
  { ...registered('dir-shops'), id: 'srv-nearby-shops', labelEn: 'Nearby Shops' },
  { ...registered('dir-workers'), id: 'srv-find-workers', labelEn: 'Find Workers' },
  newService('srv-find-jobs', 'Find Jobs', 'চাকরি', Briefcase, 'jobs'),
  { ...registered('dir-transport'), id: 'srv-transport' },
  newService('dir-education', 'Education', 'শিক্ষা', GraduationCap, 'education'),
  registered('dir-krishi'),
  newService('dir-government', 'Government Services', 'সরকারি পরিষেবা', Landmark, 'government'),
  registered('dir-lost-found'),
  registered('dir-civic-report'),
  registered('dir-vehicle'),
  registered('dir-rentals'),
  newService('dir-pets', 'Pet Services', 'পশু পরিষেবা', PawPrint, 'animal-care'),
  registered('dir-banks'),
  registered('dir-blood'),
  newService('dir-explore', 'Explore Jalpaiguri', 'জলপাইগুড়ি ঘুরুন', MapPin, 'maps-explorer'),
  newService('dir-travel-safety', 'Travel & Safety', 'যাতায়াত ও নিরাপত্তা', ShieldCheck, 'alerts'),
  newService('srv-myjpg-earn', 'MYJPG Earn', 'MYJPG আয় করুন', Wallet, 'earn-dashboard'),
];
const services = [...prioritized, ...registry.filter(service =>
  !prioritized.some(item => item.onSelect === service.onSelect))];
const pages = Array.from({ length: Math.ceil(services.length / 6) }, (_, index) => services.slice(index * 6, index * 6 + 6));

export function HomeServiceGrid() {
  const { isBengali } = useLanguage();
  const { navigate } = useNav();
  const track = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; scroll: number; moved: boolean } | null>(null);
  const preventClick = useRef(false);
  const [active, setActive] = useState(0);
  const move = (page: number) => {
    const element = track.current;
    if (!element) return;
    const target = Math.max(0, Math.min(pages.length - 1, page));
    element.scrollTo({
      left: element.clientWidth * target,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };

  return <section id="home-city-services" className="min-w-0 space-y-2" aria-labelledby="home-services-title">
    <h2 id="home-services-title" className="text-[17px] font-extrabold tracking-tight">
      {isBengali ? 'আপনি কী খুঁজছেন?' : 'What are you looking for?'}
    </h2>
    <div ref={track} role="region" tabIndex={0} aria-labelledby="home-services-title"
      className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      onScroll={e => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth) || 0)}
      onKeyDown={e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        move(e.key === 'Home' ? 0 : e.key === 'End' ? pages.length - 1 : active + (e.key === 'ArrowRight' ? 1 : -1));
      }}
      onPointerDown={e => {
        preventClick.current = false;
        if (e.pointerType === 'mouse' && e.button === 0) pointer.current = { x: e.clientX, scroll: e.currentTarget.scrollLeft, moved: false };
      }}
      onPointerMove={e => {
        const drag = pointer.current;
        if (!drag || Math.abs(e.clientX - drag.x) < 7 && !drag.moved) return;
        if (!drag.moved) {
          drag.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.style.scrollSnapType = 'none';
        }
        e.currentTarget.scrollLeft = drag.scroll + drag.x - e.clientX;
      }}
      onPointerLeave={() => { if (!pointer.current?.moved) pointer.current = null; }}
      onLostPointerCapture={e => { e.currentTarget.style.scrollSnapType = ''; pointer.current = null; }}
      onPointerUp={e => {
        if (pointer.current?.moved) {
          preventClick.current = true;
          const { x, scroll } = pointer.current;
          const width = e.currentTarget.clientWidth;
          const direction = x - e.clientX;
          const target = Math.abs(direction) > 35 && Math.abs(direction) < width / 2
            ? Math.round(scroll / width) + Math.sign(direction) : Math.round(e.currentTarget.scrollLeft / width);
          e.currentTarget.style.scrollSnapType = '';
          move(target);
        }
        pointer.current = null;
      }}
      onPointerCancel={e => { e.currentTarget.style.scrollSnapType = ''; pointer.current = null; }}
      onClickCapture={e => {
        if (e.detail && preventClick.current) { e.preventDefault(); e.stopPropagation(); preventClick.current = false; }
      }}>
      {pages.map((page, index) => <div key={page[0].id} aria-label={`${index + 1} / ${pages.length}`}
        className="grid h-[217px] w-full shrink-0 snap-start snap-always grid-cols-3 grid-rows-2 gap-2 sm:h-[241px] sm:gap-3">
        {page.map(service => <button key={service.id} id={service.id} type="button" onClick={() => service.onSelect(navigate)}
          className="flex min-w-0 select-none flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white px-1.5 text-center hover:border-cyan-500 focus-visible:z-10 focus-visible:outline-cyan-600 dark:border-white/10 dark:bg-[#102337]">
          <span className={`flex size-9 items-center justify-center rounded-xl ${service.accentClass}`}>{service.icon}</span>
          <span className="text-xs font-bold leading-tight">{isBengali ? service.labelBn : service.labelEn}</span>
          <span className="text-[10px] leading-tight text-slate-500 dark:text-slate-300">{isBengali ? service.labelEn : service.labelBn}</span>
        </button>)}
      </div>)}
    </div>
    <div className="flex items-center justify-center gap-1">
      <button type="button" aria-label="Previous services · আগের পরিষেবা" disabled={!active} onClick={() => move(active - 1)} className="grid size-10 place-items-center rounded-full text-sky-700 disabled:opacity-30 dark:text-sky-300"><ChevronLeft size={18}/></button>
      {pages.map((page, index) => <button key={page[0].id} type="button" aria-label={`Service page ${index + 1}`} aria-current={active === index ? 'page' : undefined} onClick={() => move(index)} className="grid h-11 w-7 place-items-center">
        <span className={`h-1.5 rounded-full ${active === index ? 'w-5 bg-cyan-600' : 'w-2 bg-slate-300 dark:bg-slate-600'}`}/>
      </button>)}
      <button type="button" aria-label="Next services · আরও পরিষেবা" disabled={active >= pages.length - 1} onClick={() => move(active + 1)} className="grid size-10 place-items-center rounded-full text-sky-700 disabled:opacity-30 dark:text-sky-300"><ChevronRight size={18}/></button>
    </div>
    <p className="text-center text-xs text-slate-600 dark:text-slate-300">Swipe for more services · আরও পরিষেবার জন্য সোয়াইপ করুন</p>
  </section>;
}
