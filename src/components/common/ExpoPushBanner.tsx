import React from 'react';
import { MessageSquare, Bell, X } from 'lucide-react';
import { useExpo } from '../../context/ExpoContext';

export const ExpoPushBanner: React.FC = () => {
  const { pushNotification, dismissPushNotification } = useExpo();

  if (!pushNotification) return null;

  const handleAction = (e: React.MouseEvent) => {
    e.stopPropagation();
    pushNotification.onAction?.();
    dismissPushNotification();
  };

  return (
    <div className="absolute top-3 left-3 right-3 z-50 animate-in slide-in-from-top duration-300">
      <div
        onClick={handleAction}
        className="w-full bg-black/85 backdrop-blur-md text-white rounded-2xl p-3.5 shadow-2xl border border-white/15 cursor-pointer hover:bg-black/90 transition-all select-none"
      >
        {/* Top Header line: Icon, App Name, Time */}
        <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-5 rounded-md bg-[#2F74E9] flex items-center justify-center text-white shadow-xs">
              {pushNotification.category === 'SMS' ? (
                <MessageSquare className="w-3 h-3 fill-white" />
              ) : (
                <Bell className="w-3 h-3 fill-white" />
              )}
            </div>
            <span className="text-[11px] font-semibold tracking-wide uppercase text-gray-300">
              {pushNotification.appTitle}
            </span>
            <span className="text-[10px] text-gray-400">•</span>
            <span className="text-[10px] text-gray-400">{pushNotification.timeText}</span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismissPushNotification();
            }}
            className="p-1 -mr-1 text-gray-400 hover:text-white rounded-full transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Notification Body */}
        <div className="pt-2">
          <p className="text-xs font-bold text-white tracking-tight">
            {pushNotification.title}
          </p>
          <p className="text-[11px] text-gray-300 leading-relaxed mt-0.5">
            {pushNotification.body}
          </p>
        </div>


      </div>
    </div>
  );
};
