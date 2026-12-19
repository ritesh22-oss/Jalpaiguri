import { useUserNotifications } from '../../hooks/useUserNotifications';
import React from 'react';
import { Bell } from 'lucide-react';
import { useNav } from '../../context/NavigationContext';

interface NotificationBellProps {
  userId?: string;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ userId }) => {
  const { navigate } = useNav();
  const { unreadCount } = useUserNotifications(userId);

  return (
    <button
      onClick={() => navigate('notifications')}
      className={`relative w-11 h-11 rounded-full bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-[#11241C] dark:text-[#F8FAFC] flex items-center justify-center shadow-sm hover:bg-[#F3F0E6] dark:hover:bg-blue-950/60 dark:hover:border-blue-500/50 dark:hover:text-blue-400 active:scale-95 transition-all cursor-pointer `}
      title="Notifications"
      aria-label="Open notifications"
    >
      <Bell className="w-4 h-4 stroke-[2]" />
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[#D9383A] text-white text-[10px] font-extrabold rounded-full flex items-center justify-center shadow-md animate-pulse">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
};
