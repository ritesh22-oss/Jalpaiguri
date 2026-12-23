import React from 'react';
import { MessagesSquare, Plus, Search, Sparkles } from 'lucide-react';
import type { CommunityCategory, FeedSortOption } from '../../types/community';

interface ConnectHeaderProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  onStartConversation: () => void;
  onSearchClick?: () => void;
  currentUsername?: string | null;
  onOpenIdentityModal?: () => void;
}

export const ConnectHeader: React.FC<ConnectHeaderProps> = ({
  activeTab,
  onTabChange,
  onStartConversation,
  currentUsername,
  onOpenIdentityModal
}) => {
  const tabs = [
    { id: 'trending', label: 'Trending' },
    { id: 'latest', label: 'Latest' },
    { id: 'discussions', label: 'Discussions' },
    { id: 'local_updates', label: 'Local updates' },
    { id: 'help', label: 'Help' },
    { id: 'civic', label: 'Civic Issues' },
    { id: 'food', label: 'Food & Lifestyle' }
  ];

  return (
    <div className="space-y-3.5 mb-4">
      {/* 1. What's happening in Jalpaiguri Banner (Screenshot match) */}
      <div className="relative overflow-hidden bg-sky-50 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/50 rounded-2xl p-4 sm:p-5 flex items-center justify-between shadow-2xs">
        <div className="space-y-1 pr-4">
          <h1 className="text-lg sm:text-xl font-black text-[#0284C7] dark:text-sky-300 tracking-tight">
            What's happening in Jalpaiguri?
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium">
            Share, discuss and connect with your city.
          </p>
          {currentUsername ? (
            <div className="pt-1">
              <span className="text-[11px] text-sky-700/80 dark:text-sky-400 font-semibold bg-sky-100/70 dark:bg-sky-900/50 px-2 py-0.5 rounded-md">
                Posting as @{currentUsername}
              </span>
            </div>
          ) : (
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenIdentityModal}
                className="text-[11px] text-[#007AFF] dark:text-sky-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Claim your @username</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Icon */}
        <div className="w-12 h-12 rounded-2xl bg-white/80 dark:bg-sky-900/40 border border-sky-200/60 dark:border-sky-800 flex items-center justify-center text-[#0284C7] dark:text-sky-300 shrink-0 shadow-2xs">
          <MessagesSquare className="w-6 h-6 stroke-[2]" />
        </div>
      </div>

      {/* 2. Start a conversation... Input Bar with + Button */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onStartConversation}
          className="flex-1 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/70 rounded-2xl px-4 py-3 text-left text-sm text-slate-400 dark:text-slate-500 font-medium hover:border-[#007AFF] dark:hover:border-sky-400 hover:shadow-xs transition-all flex items-center gap-2.5 cursor-pointer"
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="truncate">Start a conversation...</span>
        </button>

        <button
          type="button"
          onClick={onStartConversation}
          title="Create Discussion"
          aria-label="Create new conversation"
          className="w-11 h-11 rounded-2xl bg-[#007AFF] hover:bg-blue-600 active:scale-95 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20 transition-all cursor-pointer"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </button>
      </div>

      {/* 3. Horizontal Filter Tabs (Screenshot match) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none select-none">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-sky-100 dark:bg-sky-900/60 text-[#0284C7] dark:text-sky-300 border border-sky-200/80 dark:border-sky-800'
                  : 'bg-white dark:bg-[#1E293B] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
