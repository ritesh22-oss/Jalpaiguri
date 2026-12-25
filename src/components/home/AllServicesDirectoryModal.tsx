import React, { useEffect } from 'react';
import {
  AlertTriangle,
  Building2,
  Bus,
  Calendar,
  Car,
  ChevronRight,
  Coffee,
  Droplet,
  FileText,
  GraduationCap,
  HelpCircle,
  Home as HomeIcon,
  Landmark,
  MapPin,
  MessagesSquare,
  Pill,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Store,
  Syringe,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
  Wrench,
  X
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { useNav } from '../../context/NavigationContext';

interface AllServicesDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ServiceItem {
  id: string;
  labelEn: string;
  labelBn: string;
  icon: React.ReactNode;
  accentClass: string;
  onSelect: (navigate: ReturnType<typeof useNav>['navigate']) => void;
}

interface ServiceGroup {
  id: string;
  titleEn: string;
  titleBn: string;
  items: ServiceItem[];
}

const SERVICE_GROUPS: ServiceGroup[] = [
  {
    id: 'health-emergency',
    titleEn: 'Health & Emergency',
    titleBn: 'স্বাস্থ্য ও জরুরি সেবা',
    items: [
      {
        id: 'dir-doctors',
        labelEn: 'Doctors',
        labelBn: 'ডাক্তার',
        icon: <Stethoscope className="w-5 h-5" />,
        accentClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
        onSelect: (nav) => nav('medical', { category: 'doctor' })
      },
      {
        id: 'dir-pharmacies',
        labelEn: 'Pharmacies',
        labelBn: 'ওষুধের দোকান',
        icon: <Pill className="w-5 h-5" />,
        accentClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
        onSelect: (nav) => nav('medical', { category: 'pharmacy', tab: 'pharmacies' })
      },
      {
        id: 'dir-hospitals',
        labelEn: 'Hospitals',
        labelBn: 'হাসপাতাল',
        icon: <Building2 className="w-5 h-5" />,
        accentClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
        onSelect: (nav) => nav('medical', { category: 'hospital' })
      },
      {
        id: 'dir-blood',
        labelEn: 'Blood Services',
        labelBn: 'রক্ত পরিষেবা',
        icon: <Droplet className="w-5 h-5" />,
        accentClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
        onSelect: (nav) => nav('blood')
      },
      {
        id: 'dir-health-camps',
        labelEn: 'Health & Vaccination Camps',
        labelBn: 'স্বাস্থ্য ও টিকাদান শিবির',
        icon: <Syringe className="w-5 h-5" />,
        accentClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
        onSelect: (nav) => nav('medical', { tab: 'camps' })
      }
    ]
  },
  {
    id: 'daily-life',
    titleEn: 'Daily Life',
    titleBn: 'দৈনন্দিন জীবন',
    items: [
      {
        id: 'dir-restaurants',
        labelEn: 'Restaurants',
        labelBn: 'রেস্তোরাঁ',
        icon: <UtensilsCrossed className="w-5 h-5" />,
        accentClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
        onSelect: (nav) => nav('dining-marketplace')
      },
      {
        id: 'dir-cafes',
        labelEn: 'Cafés',
        labelBn: 'ক্যাফে',
        icon: <Coffee className="w-5 h-5" />,
        accentClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
        onSelect: (nav) => nav('dining-marketplace', { category: 'cafe' })
      },
      {
        id: 'dir-shops',
        labelEn: 'Shops',
        labelBn: 'দোকান',
        icon: <Store className="w-5 h-5" />,
        accentClass: 'bg-purple-500/10 text-purple-700 dark:text-purple-300',
        onSelect: (nav) => nav('shop-marketplace')
      },
      {
        id: 'dir-workers',
        labelEn: 'Workers',
        labelBn: 'মিস্ত্রি ও কর্মী',
        icon: <Wrench className="w-5 h-5" />,
        accentClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
        onSelect: (nav) => nav('nearby', { category: 'Workers' })
      },
      {
        id: 'dir-banks',
        labelEn: 'Banks & ATMs',
        labelBn: 'ব্যাঙ্ক ও এটিএম',
        icon: <Landmark className="w-5 h-5" />,
        accentClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
        onSelect: (nav) => nav('banks-atms')
      }
    ]
  },
  {
    id: 'travel',
    titleEn: 'Travel',
    titleBn: 'যাতায়াত ও ভ্রমণ',
    items: [
      {
        id: 'dir-transport',
        labelEn: 'Transport',
        labelBn: 'পরিবহন',
        icon: <Bus className="w-5 h-5" />,
        accentClass: 'bg-orange-500/10 text-orange-700 dark:text-orange-300',
        onSelect: (nav) => nav('transport')
      },
      {
        id: 'dir-rentals',
        labelEn: 'Rentals',
        labelBn: 'ভাড়া',
        icon: <HomeIcon className="w-5 h-5" />,
        accentClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
        onSelect: (nav) => nav('rentals')
      },
      {
        id: 'dir-vehicle',
        labelEn: 'Vehicle Assistance',
        labelBn: 'যানবাহন সহায়তা',
        icon: <Car className="w-5 h-5" />,
        accentClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
        onSelect: (nav) => nav('vehicle-services')
      },
      {
        id: 'dir-maps',
        labelEn: 'Map & Directions',
        labelBn: 'ম্যাপ ও দিকনির্দেশ',
        icon: <MapPin className="w-5 h-5" />,
        accentClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
        onSelect: (nav) => nav('maps-explorer', { viewMode: 'map' })
      }
    ]
  },
  {
    id: 'community',
    titleEn: 'Community',
    titleBn: 'কমিউনিটি',
    items: [
      {
        id: 'dir-connect',
        labelEn: 'JPG Connect',
        labelBn: 'জেপিজি কানেক্ট',
        icon: <MessagesSquare className="w-5 h-5" />,
        accentClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
        onSelect: (nav) => nav('connect')
      },
      {
        id: 'dir-lost-found',
        labelEn: 'Lost & Found',
        labelBn: 'হারানো ও প্রাপ্তি',
        icon: <HelpCircle className="w-5 h-5" />,
        accentClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
        onSelect: (nav) => nav('lost-found')
      },
      {
        id: 'dir-civic-report',
        labelEn: 'Civic Reporting',
        labelBn: 'অভিযোগ জানান',
        icon: <AlertTriangle className="w-5 h-5" />,
        accentClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
        onSelect: (nav) => nav('report-problem')
      },
      {
        id: 'dir-events',
        labelEn: 'Local Events',
        labelBn: 'স্থানীয় অনুষ্ঠান',
        icon: <Calendar className="w-5 h-5" />,
        accentClass: 'bg-purple-500/10 text-purple-700 dark:text-purple-300',
        onSelect: (nav) => nav('city-pulse', { category: 'Events' })
      }
    ]
  },
  {
    id: 'agriculture',
    titleEn: 'Agriculture',
    titleBn: 'কৃষি',
    items: [
      {
        id: 'dir-krishi',
        labelEn: 'Krishi Connect',
        labelBn: 'কৃষি সংযোগ',
        icon: <Sprout className="w-5 h-5" />,
        accentClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        onSelect: (nav) => nav('krishi-connect')
      },
      {
        id: 'dir-mandi',
        labelEn: 'Market Prices',
        labelBn: 'বাজার দর',
        icon: <TrendingUp className="w-5 h-5" />,
        accentClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        onSelect: (nav) => nav('krishi-connect', { tab: 'market' })
      },
      {
        id: 'dir-farmer-services',
        labelEn: 'Farmer Services',
        labelBn: 'কৃষক পরিষেবা',
        icon: <Users className="w-5 h-5" />,
        accentClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        onSelect: (nav) => nav('krishi-connect', { tab: 'schemes' })
      },
      {
        id: 'dir-kvk',
        labelEn: 'KVK & Agri Help',
        labelBn: 'কেভিকে ও কৃষি সহায়তা',
        icon: <ShieldCheck className="w-5 h-5" />,
        accentClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        onSelect: (nav) => nav('krishi-connect', { tab: 'support' })
      }
    ]
  },
  {
    id: 'government',
    titleEn: 'Government',
    titleBn: 'সরকারি পরিষেবা',
    items: [
      {
        id: 'dir-gov-schemes',
        labelEn: 'Schemes',
        labelBn: 'সরকারি প্রকল্প',
        icon: <Landmark className="w-5 h-5" />,
        accentClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
        onSelect: (nav) => nav('government', { section: 'schemes' })
      },
      {
        id: 'dir-gov-scholarships',
        labelEn: 'Scholarships',
        labelBn: 'বৃত্তি',
        icon: <GraduationCap className="w-5 h-5" />,
        accentClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
        onSelect: (nav) => nav('government', { section: 'scholarships' })
      },
      {
        id: 'dir-gov-docs',
        labelEn: 'Documents',
        labelBn: 'সরকারি নথিপত্র',
        icon: <FileText className="w-5 h-5" />,
        accentClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
        onSelect: (nav) => nav('government', { section: 'documents' })
      },
      {
        id: 'dir-gov-loans',
        labelEn: 'Loans',
        labelBn: 'সরকারি ঋণ',
        icon: <Wallet className="w-5 h-5" />,
        accentClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        onSelect: (nav) => nav('government', { section: 'loans' })
      },
      {
        id: 'dir-gov-pension',
        labelEn: 'Pension & Allowances',
        labelBn: 'পেনশন ও ভাতা',
        icon: <Users className="w-5 h-5" />,
        accentClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
        onSelect: (nav) => nav('government', { section: 'pension-insurance' })
      },
      {
        id: 'dir-gov-portals',
        labelEn: 'Official Portals',
        labelBn: 'অফিসিয়াল পোর্টাল',
        icon: <ShieldCheck className="w-5 h-5" />,
        accentClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
        onSelect: (nav) => nav('government', { section: 'websites' })
      }
    ]
  }
];

export const AllServicesDirectoryModal: React.FC<AllServicesDirectoryModalProps> = ({
  isOpen,
  onClose
}) => {
  const { navigate } = useNav();
  const { isBengali } = useLanguage();

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="all-services-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[95] bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isBengali ? 'সব পরিষেবা' : 'All Services Directory'}
        >
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#F8FAFC] dark:bg-[#091323] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 bg-white dark:bg-[#102337] border-b border-slate-200/80 dark:border-white/10">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBengali ? 'সব পরিষেবা' : 'All Services'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#A8BDD0] mt-0.5">
                  {isBengali ? 'জলপাইগুড়ির সব পরিষেবা এক জায়গায়' : 'Every MYJPG service organized by category'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={isBengali ? 'বন্ধ করুন' : 'Close services directory'}
                className="min-w-[44px] min-h-[44px] rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-[#F8FAFC] flex items-center justify-center hover:bg-slate-200 dark:hover:bg-white/15 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Groups */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5 pb-10">
              {SERVICE_GROUPS.map((group) => (
                <section key={group.id} className="space-y-2.5">
                  <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] px-0.5">
                    {isBengali ? group.titleBn : group.titleEn}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {group.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          item.onSelect(navigate);
                        }}
                        className="w-full min-h-[54px] flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#102337] border border-slate-200/80 dark:border-white/10 hover:border-[#009DDB] dark:hover:border-[#22D3EE]/60 text-left transition-colors cursor-pointer group"
                      >
                        <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.accentClass}`}>
                          {item.icon}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                            {isBengali ? item.labelBn : item.labelEn}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-[#A8BDD0] leading-snug">
                            {isBengali ? item.labelEn : item.labelBn}
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A8BDD0]/70 group-hover:text-[#009DDB] dark:group-hover:text-[#22D3EE] shrink-0" />
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
