import React from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { DeveloperModePanel } from './DeveloperAccess';
import { JPGLogo } from './JPGLogo';
import { NotificationBell } from './NotificationBell';
import { LanguageToggleButton } from './LanguageToggleButton';
import { ProfileAvatarButton } from './ProfileAvatarButton';

interface HeaderProps {
  title?: string;
  showBack?: boolean;
  showSearch?: boolean;
  onSearchClick?: () => void;
  showLogo?: boolean;
  rightAction?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  showBack = true,
  showSearch = false,
  onSearchClick,
  showLogo = false,
  rightAction
}) => {
  const { goBack, navigate } = useNav();
  const { user } = useAuth();

  return (
    <header
      data-header-surface="cool"
      className="sticky top-0 z-30 w-full shrink-0 bg-white/95 dark:bg-[#091524]/95 backdrop-blur-md border-b border-slate-200/75 dark:border-white/[0.06] transition-colors"
    >
      <div className="w-full max-w-5xl mx-auto px-2 sm:px-4 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0 flex-1">
          {showBack && (
            <button
              id="header-back-btn"
              type="button"
              onClick={goBack}
              className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center text-slate-800 dark:text-[#F8FAFC] hover:bg-slate-900/5 dark:hover:bg-white/[0.06] active:scale-[0.92] transition-[transform,colors] duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              aria-label="Go back"
            >
              <ArrowLeft className="w-[22px] h-[22px] stroke-[1.85]" />
            </button>
          )}

          {showLogo && !showBack && (
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center text-left pl-2 cursor-pointer shrink-0 min-h-[44px]"
              aria-label="MYJPG home"
            >
              <JPGLogo size="sm" hideSubtitleOnXs />
            </button>
          )}

          {title && (
            <h1 className={`text-[15px] sm:text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight truncate ${showBack ? '' : 'pl-2'}`}>
              {title}
            </h1>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <DeveloperModePanel />

          {showSearch && (
            <button
              type="button"
              onClick={onSearchClick}
              className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center text-slate-700 dark:text-[#91A5B9] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-900/5 dark:hover:bg-white/[0.06] active:scale-[0.92] transition-[transform,colors] duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              aria-label="Search"
            >
              <Search className="w-[21px] h-[21px] stroke-[1.75]" />
            </button>
          )}

          <NotificationBell userId={user?.id} />
          <LanguageToggleButton id="header-lang-btn" />
          <ProfileAvatarButton />

          {rightAction}
        </div>
      </div>
    </header>
  );
};
