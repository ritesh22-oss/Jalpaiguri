import React from 'react';
import { Home, MessagesSquare, Compass, User, Droplet } from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';

export const BottomNav: React.FC = () => {
  const { currentView, navigate } = useNav();
  const { isBengali, t } = useLanguage();

  const isHomeActive = currentView === 'home';
  const isConnectActive = currentView === 'connect' || currentView === 'connect-post-detail';

  const isBloodActive =
    currentView === 'blood' ||
    currentView === 'blood-request' ||
    currentView === 'blood-donors' ||
    currentView === 'blood-camp-detail';

  const isDiscoverActive =
    currentView === 'discover' ||
    currentView === 'workers' ||
    currentView === 'jobs' ||
    currentView === 'job-detail' ||
    currentView === 'job-apply' ||
    currentView === 'post-job' ||
    currentView === 'my-applications' ||
    currentView === 'employer-dashboard' ||
    currentView === 'job-seeker-profile' ||
    currentView === 'saved-jobs' ||
    currentView === 'medical' ||
    currentView === 'rentals' ||
    currentView === 'government' ||
    currentView === 'banks-atms' ||
    currentView === 'alerts' ||
    currentView === 'shop-marketplace' ||
    currentView === 'businesses' ||
    currentView === 'shop-detail' ||
    currentView === 'business-detail';

  const isProfileActive =
    currentView === 'profile' ||
    currentView === 'settings' ||
    currentView === 'saved';

  const items = [
    {
      id: 'nav-home',
      label: t('common.home'),
      title: 'Home',
      active: isHomeActive,
      isBlood: false,
      onClick: () => navigate('home'),
      renderIcon: (active: boolean) => (
        <Home
          className={`w-[21px] h-[21px] transition-colors duration-150 ${
            active ? 'stroke-[2.2]' : 'stroke-[1.75]'
          }`}
        />
      )
    },
    {
      id: 'nav-connect',
      label: isBengali ? 'কানেক্ট' : 'Connect',
      title: 'Connect',
      active: isConnectActive,
      isBlood: false,
      onClick: () => navigate('connect'),
      renderIcon: (active: boolean) => (
        <MessagesSquare
          className={`w-[21px] h-[21px] transition-colors duration-150 ${
            active ? 'stroke-[2.2]' : 'stroke-[1.75]'
          }`}
        />
      )
    },
    {
      id: 'nav-blood',
      label: isBengali ? 'রক্ত' : 'Blood',
      title: 'Blood Donation & Donors',
      active: isBloodActive,
      isBlood: true,
      onClick: () => navigate('blood'),
      renderIcon: (active: boolean) => (
        <Droplet
          className={`w-[21px] h-[21px] transition-colors duration-150 ${
            active
              ? 'fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400 stroke-[1.9]'
              : 'fill-rose-500/15 text-rose-600 dark:fill-rose-400/20 dark:text-rose-400 stroke-[1.8]'
          }`}
        />
      )
    },
    {
      id: 'nav-discover',
      label: t('common.discover'),
      title: 'Discover',
      active: isDiscoverActive,
      isBlood: false,
      onClick: () => navigate('discover'),
      renderIcon: (active: boolean) => (
        <Compass
          className={`w-[21px] h-[21px] transition-colors duration-150 ${
            active ? 'stroke-[2.2]' : 'stroke-[1.75]'
          }`}
        />
      )
    },
    {
      id: 'nav-profile',
      label: t('common.profile'),
      title: 'Profile',
      active: isProfileActive,
      isBlood: false,
      onClick: () => navigate('profile'),
      renderIcon: (active: boolean) => (
        <User
          className={`w-[21px] h-[21px] transition-colors duration-150 ${
            active ? 'stroke-[2.2]' : 'stroke-[1.75]'
          }`}
        />
      )
    }
  ];

  return (
    <nav
      aria-label={isBengali ? 'প্রধান নেভিগেশন' : 'Primary navigation'}
      className="relative z-40 shrink-0 w-full bg-white/95 dark:bg-[#091524]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-white/[0.07] px-1 pt-1 pb-[max(0.35rem,var(--app-safe-bottom))] transition-colors app-bottom-nav"
    >
      <div className="w-full max-w-2xl lg:max-w-3xl mx-auto grid grid-cols-5 items-stretch">
        {items.map((item) => {
          const iconColorClass = item.isBlood
            ? 'text-rose-600 dark:text-rose-400'
            : item.active
              ? 'text-[#0284C7] dark:text-[#38BDF8]'
              : 'text-slate-500 dark:text-[#91A5B9] group-hover:text-slate-800 dark:group-hover:text-[#F8FAFC]';

          const labelColorClass = item.isBlood
            ? item.active
              ? 'text-rose-600 dark:text-rose-400 font-semibold'
              : 'text-rose-600/85 dark:text-rose-400/85 font-medium'
            : item.active
              ? 'text-[#0284C7] dark:text-[#F8FAFC] font-semibold'
              : 'text-slate-500 dark:text-[#91A5B9] font-medium';

          const pillClass = item.isBlood
            ? item.active
              ? 'bg-rose-50 dark:bg-rose-500/15 opacity-100 scale-100'
              : 'bg-transparent opacity-0 scale-90'
            : item.active
              ? 'bg-sky-100/90 dark:bg-[#11283D] opacity-100 scale-100'
              : 'bg-transparent opacity-0 scale-90';

          return (
            <button
              key={item.id}
              id={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              title={item.title}
              className="group relative flex flex-col items-center justify-center min-h-[52px] py-1 px-0.5 rounded-xl transition-transform duration-150 active:scale-[0.94] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-inset"
            >
              <span className={`relative flex items-center justify-center w-12 h-7 rounded-full ${iconColorClass}`}>
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full transition-[transform,opacity,background-color] duration-150 ease-out ${pillClass}`}
                />
                <span className="relative z-10 flex items-center justify-center">
                  {item.renderIcon(item.active)}
                </span>
              </span>
              <span
                className={`text-[10.5px] leading-tight mt-0.5 tracking-tight whitespace-nowrap max-w-full truncate transition-colors duration-150 ${labelColorClass}`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
