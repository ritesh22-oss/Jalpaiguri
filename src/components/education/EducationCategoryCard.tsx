import React from 'react';
import { BookOpen, GraduationCap, MapPin, Search, Calendar } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}

export const EducationCategoryCard: React.FC<Props> = ({ icon, title, description, onClick }) => {
  return (
    <button 
      onClick={onClick}
      className="bg-gradient-to-br from-[#F7FBFF] via-[#EDF5FF] to-[#E0EEFF] dark:from-[#0F1F3A] dark:via-[#122647] dark:to-[#0D1B33] p-5 rounded-2xl border border-sky-200/80 dark:border-sky-700/40 shadow-sm hover:border-[#007AFF]/60 hover:shadow-md transition text-left space-y-2 cursor-pointer"
    >
      <div className="p-2.5 rounded-xl bg-white/85 text-[#007AFF] border border-sky-100 dark:bg-sky-900/40 dark:border-sky-700/40 dark:text-sky-300 w-fit">
        {icon}
      </div>
      <h3 className="font-bold text-slate-900 dark:text-white">{title}</h3>
      <p className="text-[11px] text-slate-600 dark:text-sky-200/70 font-medium">{description}</p>
    </button>
  );
};
