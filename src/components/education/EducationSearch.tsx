import React from 'react';
import { Search, Filter, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onOpenFilters: () => void;
}

export const EducationSearch: React.FC<Props> = ({ searchQuery, setSearchQuery, onOpenFilters }) => {
  const { isBengali } = useLanguage();

  return (
    <div className="relative flex items-center bg-gradient-to-r from-[#F5FAFF] to-[#EBF4FF] dark:from-[#0F1F3A] dark:to-[#132645] rounded-2xl border border-sky-200/80 dark:border-sky-800/40 shadow-sm mx-4 -mt-6">
      <Search className="w-5 h-5 text-sky-500 dark:text-sky-400 absolute left-4" />
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={isBengali ? 'স্কুল, কলেজ বা কোর্স খুঁজুন...' : 'Search schools, colleges, courses...'}
        className="w-full pl-12 pr-12 py-4 rounded-2xl text-sm font-bold text-slate-800 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-200/50 focus:outline-none bg-transparent"
      />
      {searchQuery && (
        <button onClick={() => setSearchQuery('')} className="absolute right-12 p-1 text-slate-400 hover:text-sky-600 dark:text-sky-300">
            <X className="w-5 h-5" />
        </button>
      )}
      <button onClick={onOpenFilters} className="absolute right-4 p-2 text-[#007AFF] dark:text-sky-300 hover:bg-white/70 dark:hover:bg-sky-900/50 rounded-full transition">
        <Filter className="w-5 h-5" />
      </button>
    </div>
  );
};
