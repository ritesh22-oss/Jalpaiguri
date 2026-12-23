import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Sparkles,
  Camera,
  X,
  Zap,
  Sun,
  Moon,
  Languages
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  JALPAIGURI_LOCALITIES,
  calculateHaversineDistance,
  formatDistanceString
} from '../../data/jalpaiguriLocalities';
import { resolveLocalityCoordinates } from '../../utils/workerLocation';
import { Worker } from '../../types';

export const DEFAULT_GREY_WORKER_AVATAR =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">' +
      '<rect width="128" height="128" rx="32" fill="#CBD5E1"/>' +
      '<circle cx="64" cy="48" r="21" fill="#64748B"/>' +
      '<path d="M26 112c0-19.5 17-31 38-31s38 11.5 38 31" fill="#64748B"/>' +
      '</svg>'
  );

const CATEGORY_OPTIONS: Array<{
  value: Worker['category'];
  en: string;
  bn: string;
}> = [
  { value: 'Electrician', en: 'Electrician', bn: 'ইলেকট্রিশিয়ান' },
  { value: 'Plumber', en: 'Plumber', bn: 'প্লাম্বার / জলের মিস্ত্রি' },
  { value: 'Carpenter', en: 'Carpenter', bn: 'কাঠমিস্ত্রি' },
  { value: 'Painter', en: 'Painter', bn: 'রংমিস্ত্রি' },
  { value: 'Mason', en: 'Mason / Rajmistri', bn: 'রাজমিস্ত্রি' },
  { value: 'AC Technician', en: 'AC & Refrigerator Repair', bn: 'এসি ও ফ্রিজ মেরামত' },
  { value: 'Cleaner', en: 'Cleaner / Housekeeping', bn: 'পরিচ্ছন্নতাকর্মী' },
  { value: 'Mechanic', en: 'Mechanic / Toto Repair', bn: 'মেকানিক / টোটো মেরামত' },
  { value: 'Cook', en: 'Cook / Home Chef', bn: 'রাঁধুনি / হোম শেফ' },
  { value: 'Home Tutors & Coaching', en: 'Home Tutors & Coaching', bn: 'হোম টিউটর ও কোচিং' },
  { value: 'Computer & Mobile Repair', en: 'Computer & Mobile Repair', bn: 'কম্পিউটার ও মোবাইল মেরামত' },
  { value: 'Drivers & Mechanics', en: 'Drivers & Mechanics', bn: 'ড্রাইভার ও মেকানিক' },
  { value: 'Beauticians & Photographers', en: 'Beauticians & Photographers', bn: 'বিউটিশিয়ান ও ফটোগ্রাফার' },
  { value: 'Cleaning & Pest Control', en: 'Cleaning & Pest Control', bn: 'ক্লিনিং ও পেস্ট কন্ট্রোল' },
  { value: 'Packers & Movers', en: 'Packers & Movers', bn: 'প্যাকার্স ও মুভার্স' },
  { value: 'Event Services', en: 'Event Services', bn: 'ইভেন্ট সার্ভিস' },
  { value: 'Other', en: 'Other Skilled Trade', bn: 'অন্যান্য দক্ষ কাজ' }
];

const SUGGESTED_SKILLS_BY_CATEGORY: Record<string, Array<{ en: string; bn: string }>> = {
  Electrician: [
    { en: 'House Wiring', bn: 'বাড়ির ওয়্যারিং' },
    { en: 'Inverter Setup', bn: 'ইনভার্টার সেটআপ' },
    { en: 'Fan & Cooler Repair', bn: 'ফ্যান ও কুলার মেরামত' },
    { en: 'MCB Tripping', bn: 'এমসিবি মেরামত' },
    { en: 'LED Lighting', bn: 'এলইডি লাইটিং' },
    { en: 'Switchboard Repair', bn: 'সুইচবোর্ড মেরামত' }
  ],
  Plumber: [
    { en: 'Pipe Leak Repair', bn: 'পাইপ লিক মেরামত' },
    { en: 'Water Motor Setup', bn: 'জলের মোটর সেটআপ' },
    { en: 'Bathroom Sanitary Fitting', bn: 'বাথরুম ফিটিংস' },
    { en: 'Overhead Tank Clean', bn: 'জলের ট্যাংক পরিষ্কার' },
    { en: 'Tap Installation', bn: 'কল বসানো' }
  ],
  Carpenter: [
    { en: 'Furniture Assembly', bn: 'আসবাবপত্র তৈরি' },
    { en: 'Door & Lock Fitting', bn: 'দরজা ও তালা ফিটিং' },
    { en: 'Modular Kitchen', bn: 'মডুলার কিচেন' },
    { en: 'Wood Polishing', bn: 'কাঠ পালিশ' },
    { en: 'Wardrobe Repair', bn: 'আলমারি মেরামত' }
  ],
  Painter: [
    { en: 'Wall Emulsion', bn: 'দেয়াল রং করা' },
    { en: 'Waterproofing & Damp Proof', bn: 'ওয়াটারপ্রুফিং' },
    { en: 'Exterior Weathercoat', bn: 'বাইরের দেয়াল রং' },
    { en: 'Wood Enamel', bn: 'কাঠের এনামেল রং' },
    { en: 'Texture Paint', bn: 'টেক্সচার পেইন্ট' }
  ],
  Mason: [
    { en: 'Tile & Marble Fitting', bn: 'টাইলস ও মার্বেল বসানো' },
    { en: 'Brickwork & Plaster', bn: 'গাঁথনি ও প্লাস্টার' },
    { en: 'Roof Concrete Repair', bn: 'ছাদ মেরামত' },
    { en: 'Boundary Wall', bn: 'সীমানা প্রাচীর' }
  ],
  'AC Technician': [
    { en: 'Split AC Servicing', bn: 'স্প্লিট এসি সার্ভিসিং' },
    { en: 'Window AC Repair', bn: 'উইন্ডো এসি মেরামত' },
    { en: 'Gas Refill', bn: 'গ্যাস রিফিল' },
    { en: 'Jet Wash Servicing', bn: 'জেট ওয়াশ সার্ভিসিং' },
    { en: 'Cooling Trouble', bn: 'কুলিং সমস্যা সমাধান' }
  ],
  Cleaner: [
    { en: 'Deep Home Cleaning', bn: 'সম্পূর্ণ ঘর পরিষ্কার' },
    { en: 'Sofa & Carpet Wash', bn: 'সোফা ও কার্পেট পরিষ্কার' },
    { en: 'Kitchen Degreasing', bn: 'রান্নাঘর পরিষ্কার' },
    { en: 'Water Tank Cleaning', bn: 'জলের ট্যাংক পরিষ্কার' }
  ],
  Mechanic: [
    { en: 'Two-Wheeler Service', bn: 'বাইক ও স্কুটার সার্ভিস' },
    { en: 'Car Battery Jumpstart', bn: 'ব্যাটারি জাম্পস্টার্ট' },
    { en: 'Brake & Oil Change', bn: 'ব্রেক ও অয়েল চেঞ্জ' },
    { en: 'Engine Diagnostic', bn: 'ইঞ্জিন মেরামত' }
  ],
  Cook: [
    { en: 'Home Bengali Cooking', bn: 'ঘরোয়া বাঙালি রান্না' },
    { en: 'North Indian Dishes', bn: 'উত্তর ভারতীয় রান্না' },
    { en: 'Party Catering', bn: 'অনুষ্ঠানের রান্না' },
    { en: 'Dietary & Healthy Food', bn: 'স্বাস্থ্যকর খাবার' }
  ],
  'Home Tutors & Coaching': [
    { en: 'Mathematics & Science', bn: 'গণিত ও বিজ্ঞান' },
    { en: 'English & Bengali', bn: 'ইংরেজি ও বাংলা' },
    { en: 'Physics & Chemistry', bn: 'পদার্থবিজ্ঞান ও রসায়ন' },
    { en: 'Board Exam Prep', bn: 'বোর্ড পরীক্ষার প্রস্তুতি' }
  ],
  'Computer & Mobile Repair': [
    { en: 'Laptop OS & SSD Upgrade', bn: 'ল্যাপটপ সার্ভিস ও আপগ্রেড' },
    { en: 'Screen & Battery Replace', bn: 'স্ক্রিন ও ব্যাটারি পরিবর্তন' },
    { en: 'Printer & Wi-Fi Setup', bn: 'প্রিন্টার ও ওয়াইফাই সেটআপ' }
  ],
  'Drivers & Mechanics': [
    { en: 'Full-Day Private Driver', bn: 'সারাদিনের গাড়ি চালক' },
    { en: 'Outstation Hill Driving', bn: 'পাহাড়ি রাস্তায় ড্রাইভিং' },
    { en: 'Roadside Vehicle Assist', bn: 'রাস্তায় জরুরি সহায়তা' }
  ],
  'Beauticians & Photographers': [
    { en: 'Bridal & Party Makeup', bn: 'ব্রাইডাল ও পার্টি মেকআপ' },
    { en: 'Wedding Photography', bn: 'ওয়েডিং ফটোগ্রাফি' },
    { en: 'Home Salon Service', bn: 'বাড়িতে বিউটি সার্ভিস' }
  ],
  'Cleaning & Pest Control': [
    { en: 'Termite & Cockroach Control', bn: 'উইপোকা ও তেলাপোকা দমন' },
    { en: 'Full Home Sanitization', bn: 'সম্পূর্ণ ঘর স্যানিটাইজেশন' },
    { en: 'Overhead Tank Scrubbing', bn: 'ট্যাংক পরিষ্কার' }
  ],
  'Packers & Movers': [
    { en: 'Local House Shifting', bn: 'বাড়ির জিনিসপত্র স্থানান্তর' },
    { en: 'Furniture Packing', bn: 'ফার্নিচার প্যাকিং' },
    { en: 'Mini Truck / Pickup', bn: 'পিকআপ ভ্যান ব্যবস্থা' }
  ],
  'Event Services': [
    { en: 'Pandal & Stage Lighting', bn: 'প্যান্ডেল ও লাইটিং' },
    { en: 'Sound & DJ System', bn: 'সাউন্ড সিস্টেম' },
    { en: 'Flower Decoration', bn: 'ফুলের সাজসজ্জা' }
  ]
};

export const OfferServicesView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { user } = useAuth();
  const { location } = useLocation();
  const { addWorker, showToast } = useApp();
  const { isBengali, toggleLanguage, tLocality, formatNumber } = useLanguage();
  const { isDarkMode, toggleTheme } = useTheme();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(user?.name || '');
  const [professionTitle, setProfessionTitle] = useState('');
  const [category, setCategory] = useState<Worker['category']>('Electrician');
  const [phone, setPhone] = useState(user?.phone || '+91 98320 ');
  const [whatsapp, setWhatsapp] = useState(user?.phone || '');
  const [experienceYears, setExperienceYears] = useState<number>(5);
  const [startingPrice, setStartingPrice] = useState('₹250/visit');
  const [selectedLocality, setSelectedLocality] = useState(location.locality || 'Kadamtala');
  const [serviceArea, setServiceArea] = useState(
    location.locality ? `${location.locality}, Jalpaiguri` : 'Kadamtala, Dinbazar, Jalpaiguri'
  );
  const [useCurrentGps, setUseCurrentGps] = useState(true);
  const [skills, setSkills] = useState<string[]>([
    'House Wiring',
    'Inverter Setup',
    'MCB & Fuse Repair',
    'Appliance Servicing'
  ]);
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [availability, setAvailability] = useState<Worker['availability']>('Available Now');
  const [isEmergencyAvailable, setIsEmergencyAvailable] = useState(true);
  const [description, setDescription] = useState('');

  // Profile Picture & Portfolio state
  const portfolioInputRef = useRef<HTMLInputElement>(null);
  const [uploadedImagePreview, setUploadedImagePreview] = useState<string | null>(null);
  const [portfolioPhotos, setPortfolioPhotos] = useState<string[]>([]);
  const [contactPreference, setContactPreference] = useState<'call' | 'whatsapp' | 'in_app'>('call');
  const [tutorSubjects, setTutorSubjects] = useState('Mathematics, Science');
  const [tutorClasses, setTutorClasses] = useState('Class 6-10');
  const [tutorBoard, setTutorBoard] = useState('WBBSE / WBCHSE');
  const [tutorMode, setTutorMode] = useState<'Online' | 'Offline' | 'Both'>('Offline');
  const [tutorHomeTuition, setTutorHomeTuition] = useState(true);
  const [tutorFeeRange, setTutorFeeRange] = useState('₹800-₹1,500/month');
  const [isSubmitted, setIsSubmitted] = useState(false);

  const getCategoryLabel = (cat: string) => {
    const match = CATEGORY_OPTIONS.find((item) => item.value === cat);
    if (!match) return cat;
    return isBengali ? match.bn : match.en;
  };

  const getAvailabilityLabel = (status: Worker['availability']) => {
    if (status === 'Available Now') {
      return isBengali ? '⚡ এখনই উপলব্ধ' : '⚡ Now';
    }
    if (status === 'Available Today') {
      return isBengali ? 'আজ উপলব্ধ' : 'Available Today';
    }
    return isBengali ? 'ব্যস্ত' : 'Busy';
  };

  const resolvedProfessionPlaceholder = isBengali
    ? `যেমন: অভিজ্ঞ ${getCategoryLabel(category)} ও ইনভার্টার বিশেষজ্ঞ`
    : `e.g. Certified ${category} Specialist`;

  const resolvedDescriptionPlaceholder = isBengali
    ? 'আপনার কাজের অভিজ্ঞতা, সময়ানুবর্তিতা এবং পরিষেবার মান সম্পর্কে গ্রাহকদের জানান...'
    : 'Tell customers about your working experience, reliability, and service guarantee...';

  // Handle Custom Image Upload (supports camera & gallery)
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showToast(
        isBengali
          ? 'অনুগ্রহ করে ৫ এমবি-র কম সাইজের ছবি নির্বাচন করুন।'
          : 'Please select an image smaller than 5MB.',
        'error'
      );
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      setUploadedImagePreview(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleAddSkill = () => {
    const trimmed = customSkillInput.trim();
    if (trimmed && !skills.includes(trimmed)) {
      setSkills([...skills, trimmed]);
      setCustomSkillInput('');
    }
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setSkills(skills.filter((s) => s !== skillToRemove));
  };

  const handleToggleSuggestedSkill = (skillName: string) => {
    if (skills.includes(skillName)) {
      handleRemoveSkill(skillName);
    } else {
      setSkills([...skills, skillName]);
    }
  };

  const handlePortfolioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.slice(0, Math.max(0, 3 - portfolioPhotos.length)).forEach((file) => {
      if (file.size > 2 * 1024 * 1024) {
        showToast(isBengali ? 'প্রতিটি ছবি ২ এমবি-র কম হতে হবে।' : 'Each portfolio photo must be under 2MB.', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setPortfolioPhotos((prev) => [...prev.slice(0, 2), reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const areaCoords = resolveLocalityCoordinates(selectedLocality || serviceArea);
    const workerLat = useCurrentGps && Number.isFinite(location.lat) ? location.lat : areaCoords.lat;
    const workerLng = useCurrentGps && Number.isFinite(location.lng) ? location.lng : areaCoords.lng;
    const distKm = calculateHaversineDistance(location.lat, location.lng, workerLat, workerLng);

    const finalProfession =
      professionTitle.trim() || `${getCategoryLabel(category)}${isBengali ? '' : ' Specialist'}`;
    const finalDescription =
      description.trim() ||
      (isBengali
        ? 'জলপাইগুড়ি শহর ও আশেপাশের এলাকায় দ্রুত ও নির্ভরযোগ্য পরিষেবা প্রদান করা হয়।'
        : 'Experienced local professional providing guaranteed prompt service across Jalpaiguri town.');

    const parsedSubjects = tutorSubjects.split(',').map((s) => s.trim()).filter(Boolean);
    const parsedClasses = tutorClasses.split(',').map((s) => s.trim()).filter(Boolean);

    const newWorker: Worker = {
      id: 'w-' + Date.now(),
      name: name.trim(),
      profession: finalProfession,
      category,
      rating: 5.0,
      reviewCount: 1,
      distance: formatDistanceString(distKm),
      availability,
      startingPrice: startingPrice.startsWith('₹') ? startingPrice : `₹${startingPrice}`,
      avatarUrl: uploadedImagePreview || DEFAULT_GREY_WORKER_AVATAR,
      phone: phone.trim() || '+91 98320 00000',
      whatsapp: (whatsapp || phone).trim(),
      verified: true,
      experienceYears: Number(experienceYears) || 3,
      locality: selectedLocality || areaCoords.locality,
      location: selectedLocality || areaCoords.locality,
      lat: workerLat,
      lng: workerLng,
      isEmergencyAvailable,
      serviceArea: serviceArea.trim() || selectedLocality || 'Jalpaiguri',
      skills: skills.length > 0 ? skills : [category, 'General Service'],
      description: finalDescription,
      portfolioPhotos,
      contactPreference,
      ...(category === 'Home Tutors & Coaching'
        ? {
            tutorProfile: {
              subjects: parsedSubjects.length ? parsedSubjects : ['General Subjects'],
              classes: parsedClasses.length ? parsedClasses : ['Class 6-10'],
              board: tutorBoard.trim() || 'WBBSE',
              mode: tutorMode,
              homeTuition: tutorHomeTuition,
              locality: selectedLocality || areaCoords.locality,
              feeRange: tutorFeeRange.trim() || startingPrice,
              selfDeclared: true
            }
          }
        : {}),
      completedJobs: 1,
      reviews: [
        {
          author: 'MYJPG Verified',
          rating: 5,
          date: 'Just now',
          comment: 'Verified professional registered on the municipal local trades directory.'
        }
      ]
    };

    await addWorker(newWorker);
    setIsSubmitted(true);
  };

  if (isSubmitted) {
    return (
      <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] p-6 flex flex-col justify-between max-w-2xl mx-auto select-none transition-colors">
        <div className="pt-12 text-center space-y-4 animate-in zoom-in-95 duration-300">
          <div className="w-20 h-20 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/60 text-[#007AFF] dark:text-sky-400 rounded-full flex items-center justify-center mx-auto shadow-sm">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-extrabold text-[#0F172A] dark:text-white tracking-tight">
            {isBengali ? 'আপনার প্রোফাইল লাইভ হয়েছে!' : 'Profile Live in Directory!'}
          </h2>
          <div className="bg-white dark:bg-[#111A2E] rounded-3xl p-4 border border-[#E8E4DA] dark:border-slate-800 shadow-xs max-w-xs mx-auto text-left flex items-center gap-3">
            <img
              src={uploadedImagePreview || DEFAULT_GREY_WORKER_AVATAR}
              alt={isBengali ? 'কর্মীর ছবি' : 'Worker avatar'}
              className="w-12 h-12 rounded-2xl object-cover border border-slate-300 dark:border-slate-600 bg-slate-200 dark:bg-slate-800 shrink-0"
            />
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-white truncate">{name}</h3>
              <p className="text-xs text-[#007AFF] dark:text-sky-400 font-bold truncate">
                {professionTitle.trim() || getCategoryLabel(category)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {startingPrice} • {getAvailabilityLabel(availability)}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-[300px] mx-auto">
            {isBengali
              ? 'আপনার কর্মী প্রোফাইল এখন রিয়েল-টাইমে জলপাইগুড়িতে দেখা যাচ্ছে। নাগরিকরা সরাসরি কল বা চ্যাট করতে পারবেন।'
              : 'Your worker profile is now broadcasting in real time across Jalpaiguri. Citizens can call, chat, and request services directly.'}
          </p>
        </div>

        <div className="space-y-3 pt-6">
          <button
            onClick={() => navigate('workers')}
            className="w-full py-4 rounded-2xl bg-[#007AFF] hover:bg-blue-700 text-white font-bold text-sm shadow-md cursor-pointer active:scale-98 transition-all"
          >
            {isBengali ? 'কর্মীদের তালিকায় আমার প্রোফাইল দেখুন' : 'View My Profile in Workers List'}
          </button>
          <button
            onClick={() => navigate('home')}
            className="w-full py-3 text-center text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
          >
            {isBengali ? 'হোম পেজে ফিরে যান' : 'Back to Home Dashboard'}
          </button>
        </div>
      </div>
    );
  }

  const inputBaseClass =
    'w-full bg-[#FAF8F5] dark:bg-[#0B1224] border border-[#D2CEBE] dark:border-slate-700 rounded-2xl p-3 text-xs font-bold text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none transition-colors';

  const labelBaseClass = 'block text-xs font-bold text-[#0F172A] dark:text-slate-200 uppercase mb-1';

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] pb-28 select-none transition-colors">
      <header className="w-full sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#0B1224]/95 backdrop-blur-md border-b border-[#E8E4DA]/70 dark:border-slate-800 transition-colors">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={goBack}
              aria-label={isBengali ? 'ফিরে যান' : 'Go back'}
              className="w-10 h-10 rounded-full bg-white dark:bg-[#111A2E] border border-[#E8E4DA] dark:border-slate-700 flex items-center justify-center text-[#0F172A] dark:text-white shadow-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-white leading-tight truncate">
                {isBengali ? 'কর্মী হিসেবে যোগ দিন' : 'Join as Worker'}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold truncate">
                {isBengali ? 'আপনার পেশা ও পরিষেবা নিবন্ধন করুন' : 'Register Trade & Services'}
              </p>
            </div>
          </div>

          {/* Language (EN / বাংলা) & Theme (Light / Dark) Toggles */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="h-9 px-3 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/60 text-[#0284C7] dark:text-sky-300 text-xs font-extrabold flex items-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-900/60 cursor-pointer transition-colors"
              title={isBengali ? 'Switch to English' : 'বাংলায় দেখুন'}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{isBengali ? 'EN' : 'বাংলা'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDarkMode ? (isBengali ? 'লাইট মোড' : 'Light Mode') : (isBengali ? 'ডার্ক মোড' : 'Dark Mode')}
              className="w-9 h-9 rounded-xl bg-white dark:bg-[#111A2E] border border-[#E8E4DA] dark:border-slate-700 flex items-center justify-center text-[#0F172A] dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors shadow-xs"
            >
              {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="max-w-3xl mx-auto p-4 space-y-4">
        {/* Banner */}
        <div className="bg-gradient-to-r from-sky-50 to-blue-50 dark:from-sky-950/60 dark:to-blue-950/40 p-4 rounded-3xl border border-sky-200 dark:border-sky-800/50 space-y-1 transition-colors">
          <div className="flex items-center gap-1.5 text-[#007AFF] dark:text-sky-400 font-extrabold text-sm">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              {isBengali ? 'জলপাইগুড়ি স্থানীয় কর্মী নেটওয়ার্কে যুক্ত হন' : 'Join Jalpaiguri Local Workers Network'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {isBengali
              ? 'সরাসরি গ্রাহকের কল, তাৎক্ষণিক মেসেজিং, কোনো কমিশন ফি নেই।'
              : 'Direct customer calls, instant messaging, zero commission fees.'}
          </p>
        </div>

        {/* 1. PROFILE PHOTO (Optional upload OR clean default grey photo) */}
        <div className="bg-white dark:bg-[#111A2E] rounded-3xl p-4 border border-[#E8E4DA] dark:border-slate-800 shadow-xs space-y-3 transition-colors">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-bold text-[#0F172A] dark:text-slate-200 uppercase">
              {isBengali ? 'কর্মীর প্রোফাইল ছবি' : 'Worker Profile Photo'}
            </label>
            <span className="text-[11px] text-[#007AFF] dark:text-sky-400 font-bold">
              {isBengali ? 'ঐচ্ছিক' : 'Optional'}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <img
                src={uploadedImagePreview || DEFAULT_GREY_WORKER_AVATAR}
                alt={isBengali ? 'প্রোফাইল প্রিভিউ' : 'Profile Preview'}
                className={`w-20 h-20 rounded-3xl object-cover shadow-sm bg-slate-200 dark:bg-slate-800 border-2 ${
                  uploadedImagePreview
                    ? 'border-[#007AFF]'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              />
              {uploadedImagePreview && (
                <button
                  type="button"
                  onClick={() => {
                    setUploadedImagePreview(null);
                    if (fileInputRef.current) {
                      fileInputRef.current.value = '';
                    }
                  }}
                  className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-xs cursor-pointer"
                  title={isBengali ? 'আপলোড করা ছবি সরান' : 'Remove uploaded image'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex-1 space-y-2 min-w-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-2xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-[#0284C7] dark:text-sky-300 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer border border-sky-200 dark:border-sky-800/50"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {isBengali ? 'ডিভাইস / ক্যামেরা থেকে ছবি দিন' : 'Upload Your Photo (Optional)'}
                </span>
              </button>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {isBengali
                  ? 'ছবি না দিলে সাধারণ ধূসর প্রোফাইল ছবি দেখানো হবে। JPG বা PNG (সর্বোচ্চ ৫MB)।'
                  : 'Leave empty to use the default grey profile photo, or upload JPG/PNG up to 5MB.'}
              </p>
            </div>
          </div>
        </div>

        {/* 2. BASIC PROFESSIONAL INFO */}
        <div className="bg-white dark:bg-[#111A2E] rounded-3xl p-4 border border-[#E8E4DA] dark:border-slate-800 shadow-xs space-y-3 transition-colors">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#007AFF] dark:text-sky-400">
            {isBengali ? 'পেশাগত তথ্য' : 'Professional Details'}
          </h3>

          <div>
            <label className={labelBaseClass}>
              {isBengali ? 'পুরো নাম *' : 'Full Name *'}
            </label>
            <input
              type="text"
              required
              placeholder={isBengali ? 'যেমন: সুবীর কর্মকার' : 'e.g. Subir Karmakar'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputBaseClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelBaseClass}>
                {isBengali ? 'মূল পেশা *' : 'Primary Trade *'}
              </label>
              <select
                value={category}
                onChange={(e) => {
                  const newCat = e.target.value as Worker['category'];
                  setCategory(newCat);
                }}
                className={`${inputBaseClass} cursor-pointer`}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {isBengali ? opt.bn : opt.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelBaseClass}>
                {isBengali ? 'অভিজ্ঞতা (বছর)' : 'Experience (Years)'}
              </label>
              <input
                type="number"
                min={1}
                max={45}
                value={experienceYears}
                onChange={(e) => setExperienceYears(parseInt(e.target.value, 10) || 1)}
                className={inputBaseClass}
              />
            </div>
          </div>

          <div>
            <label className={labelBaseClass}>
              {isBengali ? 'শিরোনাম / বিশেষ দক্ষতা' : 'Headline / Specialization Title'}
            </label>
            <input
              type="text"
              placeholder={resolvedProfessionPlaceholder}
              value={professionTitle}
              onChange={(e) => setProfessionTitle(e.target.value)}
              className={inputBaseClass}
            />
          </div>
        </div>

        {/* 3. CONTACT & PRICING */}
        <div className="bg-white dark:bg-[#111A2E] rounded-3xl p-4 border border-[#E8E4DA] dark:border-slate-800 shadow-xs space-y-3 transition-colors">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#007AFF] dark:text-sky-400">
            {isBengali ? 'যোগাযোগ, পারিশ্রমিক ও সময়' : 'Contact, Rates & Availability'}
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelBaseClass}>
                {isBengali ? 'ফোন নম্বর *' : 'Phone Number *'}
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98320 XXXXX"
                className={inputBaseClass}
              />
            </div>

            <div>
              <label className={labelBaseClass}>
                {isBengali ? 'হোয়াটসঅ্যাপ (ঐচ্ছিক)' : 'WhatsApp (Optional)'}
              </label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+91 98320 XXXXX"
                className={inputBaseClass}
              />
            </div>
          </div>

          <div>
            <label className={labelBaseClass}>
              {isBengali ? 'শুরু হওয়ার পারিশ্রমিক / ভিজিট চার্জ' : 'Starting Price / Rate'}
            </label>
            <input
              type="text"
              value={startingPrice}
              onChange={(e) => setStartingPrice(e.target.value)}
              placeholder={isBengali ? '₹২৫০/ভিজিট' : '₹250/visit'}
              className={inputBaseClass}
            />
          </div>

          <div>
            <label className={labelBaseClass}>
              {isBengali ? 'বর্তমান উপলব্ধতা' : 'Current Availability Status'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['Available Now', 'Available Today', 'Busy'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setAvailability(status)}
                  className={`py-2 px-2 rounded-2xl text-[11px] font-bold border transition-all cursor-pointer ${
                    availability === status
                      ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-xs'
                      : 'bg-[#FAF8F5] dark:bg-[#0B1224] text-slate-600 dark:text-slate-300 border-[#D2CEBE] dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  {getAvailabilityLabel(status)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className={labelBaseClass}>
                {isBengali ? 'মূল এলাকা (ম্যাপে দেখানোর জন্য) *' : 'Primary Locality (For Nearby Map) *'}
              </label>
              <select
                value={selectedLocality}
                onChange={(e) => {
                  setSelectedLocality(e.target.value);
                  setUseCurrentGps(false);
                }}
                className={`${inputBaseClass} cursor-pointer`}
              >
                {JALPAIGURI_LOCALITIES.map((loc) => (
                  <option key={loc.id} value={loc.shortName}>
                    {tLocality(loc.shortName)} ({formatNumber(loc.pincode)})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/50 cursor-pointer transition-colors">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-4 h-4 text-[#007AFF] dark:text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#0F172A] dark:text-white block">
                    {isBengali ? 'আমার বর্তমান জিপিএস লোকেশন পিন করুন' : 'Pin my current GPS location'}
                  </span>
                  <span className="text-[10px] text-slate-600 dark:text-slate-300 block truncate">
                    {isBengali ? 'ব্যবহৃত এলাকা:' : 'Uses'}{' '}
                    {tLocality(location.locality || 'Jalpaiguri')} ({location.lat.toFixed(4)},{' '}
                    {location.lng.toFixed(4)})
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={useCurrentGps}
                onChange={(e) => setUseCurrentGps(e.target.checked)}
                className="w-4 h-4 accent-[#007AFF] cursor-pointer shrink-0 ml-2"
              />
            </label>

            <div>
              <label className={labelBaseClass}>
                {isBengali ? 'জলপাইগুড়িতে পরিষেবা এলাকা' : 'Service Areas Covered in Jalpaiguri'}
              </label>
              <input
                type="text"
                value={serviceArea}
                onChange={(e) => setServiceArea(e.target.value)}
                placeholder={
                  isBengali
                    ? 'যেমন: কদমতলা, দিনবাজার, পান্ডাপাড়া, শিল্পসমিতি পাড়া'
                    : 'e.g. Kadamtala, Dinbazar, Pandapara, Silpasamiti Para'
                }
                className={inputBaseClass}
              />
            </div>
          </div>

          {/* 24/7 Emergency Toggle */}
          <label className="flex items-center justify-between p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 cursor-pointer transition-colors">
            <div className="flex items-center gap-2 min-w-0">
              <Zap className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
              <div className="min-w-0">
                <h4 className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  {isBengali ? '২৪/৭ জরুরি পরিষেবা' : '24/7 Emergency Service'}
                </h4>
                <p className="text-[10px] text-amber-700 dark:text-amber-300">
                  {isBengali
                    ? 'রাতের জরুরি ও তাৎক্ষণিক কলের জন্য উপলব্ধ'
                    : 'Available for urgent nighttime & emergency calls'}
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={isEmergencyAvailable}
              onChange={(e) => setIsEmergencyAvailable(e.target.checked)}
              className="w-4 h-4 accent-[#007AFF] rounded-md cursor-pointer shrink-0 ml-2"
            />
          </label>
        </div>

        {/* 4. SKILLS & SPECIALIZATIONS */}
        <div className="bg-white dark:bg-[#111A2E] rounded-3xl p-4 border border-[#E8E4DA] dark:border-slate-800 shadow-xs space-y-3 transition-colors">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#007AFF] dark:text-sky-400">
              {isBengali ? 'দক্ষতা ও পরিষেবা সমূহ' : 'Skills & Services Offered'}
            </h3>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
              {formatNumber(skills.length)} {isBengali ? 'টি যুক্ত' : 'added'}
            </span>
          </div>

          {/* Selected Skills Badges */}
          <div className="flex flex-wrap gap-1.5 min-h-[32px]">
            {skills.map((skill) => (
              <span
                key={skill}
                className="bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800/50 text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1.5"
              >
                <span>{skill}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveSkill(skill)}
                  className="hover:text-red-500 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>

          {/* Add custom skill input */}
          <div className="flex gap-2">
            <input
              type="text"
              placeholder={
                isBengali ? 'নতুন দক্ষতা লিখুন (যেমন: পাম্প মেরামত)' : 'Add specific skill (e.g. Jet Pump Setup)'
              }
              value={customSkillInput}
              onChange={(e) => setCustomSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSkill();
                }
              }}
              className="flex-1 bg-[#FAF8F5] dark:bg-[#0B1224] border border-[#D2CEBE] dark:border-slate-700 rounded-2xl px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#007AFF] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddSkill}
              className="px-4 py-2 bg-[#007AFF] text-white font-bold text-xs rounded-2xl hover:bg-blue-700 cursor-pointer shrink-0"
            >
              {isBengali ? 'যোগ করুন' : 'Add'}
            </button>
          </div>

          {/* Quick Suggestions for Selected Category */}
          {SUGGESTED_SKILLS_BY_CATEGORY[category] && (
            <div className="pt-2 border-t border-[#F0ECE1] dark:border-slate-800">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">
                {isBengali
                  ? `${getCategoryLabel(category)} সম্পর্কিত জনপ্রিয় কাজ:`
                  : `Popular suggestions for ${category}:`}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_SKILLS_BY_CATEGORY[category].map((skillItem) => {
                  const skillLabel = isBengali ? skillItem.bn : skillItem.en;
                  const isSelected =
                    skills.includes(skillItem.en) || skills.includes(skillItem.bn);
                  return (
                    <button
                      key={skillItem.en}
                      type="button"
                      onClick={() =>
                        handleToggleSuggestedSkill(
                          skills.includes(skillItem.en) ? skillItem.en : skillLabel
                        )
                      }
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-xl transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#007AFF] text-white'
                          : 'bg-[#FAF8F5] dark:bg-[#0B1224] text-slate-600 dark:text-slate-300 border border-[#E2DED4] dark:border-slate-700 hover:border-[#007AFF]'
                      }`}
                    >
                      {isSelected ? `✓ ${skillLabel}` : `+ ${skillLabel}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 4B. CONDITIONAL TUTOR PROFILE */}
        {category === 'Home Tutors & Coaching' && (
          <div className="bg-sky-50/70 dark:bg-sky-950/30 rounded-3xl p-4 border border-sky-200 dark:border-sky-800/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-sky-300">
                {isBengali ? 'টিউটর প্রোফাইল (স্ব-ঘোষিত)' : 'Tutor Profile (Self-Declared)'}
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-slate-600 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                {isBengali ? 'স্ব-নিবন্ধিত টিউটর' : 'Self-registered tutor'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelBaseClass}>{isBengali ? 'বিষয়সমূহ (কমা দিয়ে)' : 'Subjects (comma-separated)'}</label>
                <input
                  type="text"
                  value={tutorSubjects}
                  onChange={(e) => setTutorSubjects(e.target.value)}
                  placeholder="Mathematics, Physics, English"
                  className={inputBaseClass}
                />
              </div>
              <div>
                <label className={labelBaseClass}>{isBengali ? 'শ্রেণী / স্তর' : 'Class Levels'}</label>
                <input
                  type="text"
                  value={tutorClasses}
                  onChange={(e) => setTutorClasses(e.target.value)}
                  placeholder="Class 6-10, HS 11-12"
                  className={inputBaseClass}
                />
              </div>
              <div>
                <label className={labelBaseClass}>{isBengali ? 'বোর্ড' : 'Board'}</label>
                <input
                  type="text"
                  value={tutorBoard}
                  onChange={(e) => setTutorBoard(e.target.value)}
                  placeholder="WBBSE / WBCHSE / CBSE / ICSE"
                  className={inputBaseClass}
                />
              </div>
              <div>
                <label className={labelBaseClass}>{isBengali ? 'টিউশন ফি পরিসর' : 'Monthly Fee Range'}</label>
                <input
                  type="text"
                  value={tutorFeeRange}
                  onChange={(e) => setTutorFeeRange(e.target.value)}
                  placeholder="₹800-₹1,500/month"
                  className={inputBaseClass}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {(['Offline', 'Online', 'Both'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTutorMode(m)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    tutorMode === m
                      ? 'bg-[#007AFF] text-white border-[#007AFF]'
                      : 'bg-white dark:bg-[#0F172A] text-slate-700 dark:text-slate-200 border-[#D2CEBE] dark:border-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
              <label className="ml-auto flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={tutorHomeTuition}
                  onChange={(e) => setTutorHomeTuition(e.target.checked)}
                  className="w-4 h-4 accent-[#007AFF]"
                />
                <span>{isBengali ? 'হোম টিউশন উপলব্ধ' : 'Home Tuition Available'}</span>
              </label>
            </div>
          </div>
        )}

        {/* 5. CONTACT PREFERENCE & WORK PORTFOLIO */}
        <div className="bg-white dark:bg-[#111A2E] rounded-3xl p-4 border border-[#E8E4DA] dark:border-slate-800 shadow-xs space-y-3 transition-colors">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelBaseClass}>
                {isBengali ? 'পছন্দের যোগাযোগ মাধ্যম' : 'Preferred Contact Mode'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'call', label: isBengali ? 'কল' : 'Call' },
                  { id: 'whatsapp', label: 'WhatsApp' },
                  { id: 'in_app', label: isBengali ? 'ইন-অ্যাপ' : 'In-App Chat' }
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setContactPreference(opt.id)}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      contactPreference === opt.id
                        ? 'bg-[#007AFF] text-white border-[#007AFF]'
                        : 'bg-[#FAF8F5] dark:bg-[#0B1224] text-slate-700 dark:text-slate-300 border-[#D2CEBE] dark:border-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className={labelBaseClass}>
                {isBengali ? 'কাজের নমুনা ছবি (সর্বোচ্চ ৩টি)' : 'Portfolio Photos (Up to 3)'}
              </label>
              <input
                ref={portfolioInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handlePortfolioUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => portfolioInputRef.current?.click()}
                disabled={portfolioPhotos.length >= 3}
                className="w-full py-2 px-3 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/60 text-xs font-bold text-[#0284C7] dark:text-sky-300 cursor-pointer disabled:opacity-50"
              >
                {portfolioPhotos.length >= 3
                  ? (isBengali ? '৩টি ছবি যুক্ত হয়েছে' : '3 Photos Added')
                  : (isBengali ? '+ কাজের ছবি যোগ করুন' : `+ Add Work Photos (${portfolioPhotos.length}/3)`)}
              </button>
            </div>
          </div>

          {portfolioPhotos.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pt-1">
              {portfolioPhotos.map((src, idx) => (
                <div key={idx} className="relative w-20 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                  <img src={src} alt={`Work sample ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPortfolioPhotos((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <label className={`${labelBaseClass} pt-1`}>
            {isBengali ? 'আপনার কাজ ও অভিজ্ঞতা সম্পর্কে' : 'About Your Work & Experience'}
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={resolvedDescriptionPlaceholder}
            className={inputBaseClass}
          />
        </div>

        {/* SUBMIT BUTTON */}
        <button
          type="submit"
          className="w-full py-4 rounded-2xl bg-[#007AFF] text-white font-extrabold text-sm shadow-md hover:bg-blue-700 active:scale-98 transition-all cursor-pointer flex items-center justify-center gap-2"
        >
          <CheckCircle2 className="w-5 h-5" />
          <span>{isBengali ? 'আমার কর্মী প্রোফাইল প্রকাশ করুন' : 'Publish My Worker Profile'}</span>
        </button>
      </form>
    </div>
  );
};
