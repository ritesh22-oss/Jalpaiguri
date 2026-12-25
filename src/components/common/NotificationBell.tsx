import React from 'react';
import { Bell } from 'lucide-react';
import { useUserNotifications } from '../../hooks/useUserNotifications';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';

interface NotificationBellProps {
  userId?: string;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ userId }) => {
  const { navigate } = useNav();
  const { isBengali } = useLanguage();
  const { unreadCount } = useUserNotifications(userId);

  const hasUnread = unreadCount > 0;
  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);

  const ariaLabel = hasUnread
    ? isBengali
      ? `নোটিফিকেশন খুলুন, ${unreadCount}টি অপঠিত`
      : `Open notifications, ${unreadCount} unread`
    : isBengali
      ? 'নোটিফিকেশন খুলুন'
      : 'Open notifications';

  return (
    <button
      type="button"
      onClick={() => navigate('notifications')}
      title={isBengali ? 'নোটিফিকেশন' : 'Notifications'}
      aria-label={ariaLabel}
      className="relative min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center text-slate-700 dark:text-[#91A5B9] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-900/5 dark:hover:bg-white/[0.06] active:scale-[0.92] transition-[transform,colors] duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
    >
      <Bell className="w-[22px] h-[22px] stroke-[1.75]" />
      {hasUnread && (
        <span
          aria-hidden="true"
          className="absolute top-[9px] right-[7px] min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-bold leading-none flex items-center justify-center tabular-nums ring-[1.5px] ring-white dark:ring-[#091524]"
        >
          {badgeText}
        </span>
      )}
    </button>
  );
};
