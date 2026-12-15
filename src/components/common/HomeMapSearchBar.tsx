import React, { useState } from 'react';
import { Search, ArrowRight, Loader2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface HomeMapSearchBarProps {
  onSearch: (query: string) => void;
}

export const HomeMapSearchBar: React.FC<HomeMapSearchBarProps> = ({ onSearch }) => {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { isBengali } = useLanguage();

  const handleSearch = () => {
    if (!query.trim()) return;
    setIsLoading(true);
    onSearch(query.trim());
    setTimeout(() => {
      setIsLoading(false);
    }, 600);
  };

  const chips = [
    { label: isBengali ? 'নিকটস্থ' : 'Nearby', id: 'nearby' },
    { label: isBengali ? 'রক্ত' : 'Blood', id: 'blood' },
    { label: isBengali ? 'ডাক্তার' : 'Doctors', id: 'doctors' },
    { label: isBengali ? 'চাকরি' : 'Jobs', id: 'jobs' },
    { label: isBengali ? 'দোকান' : 'Shops', id: 'shops' },
    { label: isBengali ? 'জরুরি' : 'Emergency', id: 'emergency' }
  ];

  return (
    <div className="space-y-3 px-1 mb-4">
      {/* Map Location Search Bar */}
      <div className="w-full bg-white dark:bg-[#1A2634] border border-gray-200 dark:border-white/10 rounded-full pl-4 pr-1 py-1 flex items-center gap-2 shadow-sm focus-within:ring-2 focus-within:ring-blue-500 transition-all">
        <Search className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          placeholder={isBengali ? 'মানচিত্রে স্থান, হাসপাতাল বা এলাকা খুঁজুন...' : 'Search places, landmarks, or areas on map...'}
          className="flex-1 min-w-0 bg-transparent border-none text-xs sm:text-sm font-medium text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 py-2.5 outline-none"
        />
        <button
          type="button"
          onClick={handleSearch}
          disabled={isLoading || !query.trim()}
          aria-label={isBengali ? 'মানচিত্রে খুঁজুন' : 'Search map'}
          className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 disabled:bg-gray-300 dark:disabled:bg-gray-700 transition-all cursor-pointer"
        >
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
        </button>
      </div>

      {/* Quick Filter Chips */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {chips.map((chip) => (
          <button
            type="button"
            key={chip.id}
            onClick={() => onSearch(chip.label)}
            className="whitespace-nowrap px-4 py-1.5 rounded-full bg-white dark:bg-[#1A2634] border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-all shadow-sm cursor-pointer"
          >
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );
};
