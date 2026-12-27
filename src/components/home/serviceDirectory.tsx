import React, { useEffect } from 'react';
import {
  AlertTriangle,
  Building2,
  Bus,
  Calendar,
  Car,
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
  Wrench
} from 'lucide-react';
import type { useNav } from '../../context/NavigationContext';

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

export const SERVICE_GROUPS: ServiceGroup[] = [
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

