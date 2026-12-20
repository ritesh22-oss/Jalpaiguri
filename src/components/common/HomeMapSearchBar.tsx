import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

interface HomeMapSearchBarProps {
  onSearch: (query: string) => void;
}

export const HomeMapSearchBar: React.FC<HomeMapSearchBarProps> = ({ onSearch }) => {
  const { isBengali } = useLanguage();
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
