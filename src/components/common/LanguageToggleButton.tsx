import React from 'react';
import { Languages } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface LanguageToggleButtonProps {
  id?: string;
  className?: string;
}

/**
 * Direct single-tap bilingual toggle (English <-> Bengali).
 * Fixed dimensions prevent header shifting when toggling between "বাংলা" and "EN".
 * Zero dropdowns, popups, modals, or overlays.
 */
export const LanguageToggleButton: React.FC<LanguageToggleButtonProps> = ({
  id,
  className = ''
}) => {
  const { language, toggleLanguage } = useLanguage();
  const isEnglish = language === 'en';
  const targetLabel = isEnglish ? 'বাংলা' : 'EN';
  const ariaLabel = isEnglish ? 'Switch to Bengali' : 'Switch to English';

  return (
    <button
      id={id}
      type="button"
      onClick={toggleLanguage}
      aria-label={ariaLabel}
      title={ariaLabel}
      data-testid="language-toggle-button"
      className={`w-[52px] h-[48px] rounded-full flex flex-col items-center justify-center text-slate-700 dark:text-[#91A5B9] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-900/5 dark:hover:bg-white/[0.06] active:scale-[0.94] transition-transform duration-150 cursor-pointer shrink-0 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${className}`}
    >
      <Languages className="w-[18px] h-[18px] stroke-[1.75] shrink-0" aria-hidden="true" />
      <span
        aria-hidden="true"
        className="w-full text-center text-[10px] font-bold leading-[12px] mt-0.5 tracking-tight whitespace-nowrap text-slate-600 dark:text-[#CBD5E1]"
      >
        {targetLabel}
      </span>
    </button>
  );
};
