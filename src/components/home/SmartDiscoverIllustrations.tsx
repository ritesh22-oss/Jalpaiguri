import React from 'react';
import { motion } from 'motion/react';
import { DiscoverCategoryId } from '../../types/discover';

interface IllustrationProps {
  category: DiscoverCategoryId;
  prefersReducedMotion?: boolean;
  className?: string;
}

export const CATEGORY_THEME_SURFACES: Record<
  DiscoverCategoryId,
  {
    cardLight: string;
    cardDark: string;
    borderLight: string;
    borderDark: string;
    accentTextLight: string;
    accentTextDark: string;
    decorCircleLight: string;
    decorCircleDark: string;
    ctaGradient: string;
  }
> = {
  dining: {
    cardLight: 'from-[#EFF8FF] via-[#FFF9F2] to-[#E6F7FF]',
    cardDark: 'dark:from-[#0C1D36] dark:via-[#122038] dark:to-[#0C263B]',
    borderLight: 'border-sky-200/85',
    borderDark: 'dark:border-sky-800/50',
    accentTextLight: 'text-[#0284C7]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-sky-200/35',
    decorCircleDark: 'dark:bg-sky-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  street_food: {
    cardLight: 'from-[#ECFEFF] via-[#FFFDF6] to-[#E0F2FE]',
    cardDark: 'dark:from-[#0B1F35] dark:via-[#101C32] dark:to-[#0A293A]',
    borderLight: 'border-cyan-200/85',
    borderDark: 'dark:border-cyan-800/50',
    accentTextLight: 'text-[#0369A1]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-cyan-200/35',
    decorCircleDark: 'dark:bg-cyan-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  vehicle_repair: {
    cardLight: 'from-[#F0F7FF] via-[#FFFFFF] to-[#E6F2FF]',
    cardDark: 'dark:from-[#0D1A30] dark:via-[#101A2C] dark:to-[#0B233C]',
    borderLight: 'border-blue-200/85',
    borderDark: 'dark:border-blue-800/50',
    accentTextLight: 'text-[#0369A1]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-blue-200/30',
    decorCircleDark: 'dark:bg-blue-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  rentals: {
    cardLight: 'from-[#F0F9FF] via-[#FFFFFF] to-[#ECFEFF]',
    cardDark: 'dark:from-[#0B1B32] dark:via-[#101A2C] dark:to-[#0A2538]',
    borderLight: 'border-sky-200/85',
    borderDark: 'dark:border-sky-800/50',
    accentTextLight: 'text-[#0284C7]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-sky-200/30',
    decorCircleDark: 'dark:bg-sky-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  pets_aquarium: {
    cardLight: 'from-[#ECFEFF] via-[#FFFFFF] to-[#F0FDF9]',
    cardDark: 'dark:from-[#0A1F33] dark:via-[#101A2C] dark:to-[#0A2934]',
    borderLight: 'border-cyan-200/85',
    borderDark: 'dark:border-cyan-800/50',
    accentTextLight: 'text-[#0E7490]',
    accentTextDark: 'dark:text-[#22D3EE]',
    decorCircleLight: 'bg-teal-200/30',
    decorCircleDark: 'dark:bg-teal-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  workers: {
    cardLight: 'from-[#EFF6FF] via-[#FFFFFF] to-[#E0F2FE]',
    cardDark: 'dark:from-[#0C192E] dark:via-[#101A2C] dark:to-[#0A2339]',
    borderLight: 'border-sky-200/85',
    borderDark: 'dark:border-sky-800/50',
    accentTextLight: 'text-[#0369A1]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-blue-200/30',
    decorCircleDark: 'dark:bg-sky-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  jobs: {
    cardLight: 'from-[#F0F7FF] via-[#FFFFFF] to-[#EEF2FF]',
    cardDark: 'dark:from-[#0C1A33] dark:via-[#101A2C] dark:to-[#111E3A]',
    borderLight: 'border-sky-200/85',
    borderDark: 'dark:border-indigo-800/45',
    accentTextLight: 'text-[#0369A1]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-indigo-200/25',
    decorCircleDark: 'dark:bg-indigo-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  education: {
    cardLight: 'from-[#EEF6FF] via-[#FFFFFF] to-[#E0F2FE]',
    cardDark: 'dark:from-[#0C1B34] dark:via-[#101A2C] dark:to-[#0F223D]',
    borderLight: 'border-sky-200/85',
    borderDark: 'dark:border-sky-800/50',
    accentTextLight: 'text-[#0369A1]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-sky-200/35',
    decorCircleDark: 'dark:bg-sky-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  scholarships: {
    cardLight: 'from-[#ECFEFF] via-[#FFFFFF] to-[#EBF5FF]',
    cardDark: 'dark:from-[#0A1D33] dark:via-[#101A2C] dark:to-[#0C253A]',
    borderLight: 'border-cyan-200/85',
    borderDark: 'dark:border-cyan-800/50',
    accentTextLight: 'text-[#0284C7]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-cyan-200/30',
    decorCircleDark: 'dark:bg-cyan-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  shops: {
    cardLight: 'from-[#F0F9FF] via-[#FFFFFF] to-[#E6FAFE]',
    cardDark: 'dark:from-[#0B1C34] dark:via-[#101A2C] dark:to-[#092438]',
    borderLight: 'border-sky-200/85',
    borderDark: 'dark:border-sky-800/50',
    accentTextLight: 'text-[#0284C7]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-sky-200/35',
    decorCircleDark: 'dark:bg-sky-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  government: {
    cardLight: 'from-[#EFF6FF] via-[#FFFFFF] to-[#ECFEFF]',
    cardDark: 'dark:from-[#0C192F] dark:via-[#101A2C] dark:to-[#0A2237]',
    borderLight: 'border-sky-200/85',
    borderDark: 'dark:border-sky-800/50',
    accentTextLight: 'text-[#0369A1]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-blue-200/25',
    decorCircleDark: 'dark:bg-sky-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  transport: {
    cardLight: 'from-[#ECFEFF] via-[#FFFFFF] to-[#E0F2FE]',
    cardDark: 'dark:from-[#0A1E33] dark:via-[#101A2C] dark:to-[#0A253A]',
    borderLight: 'border-cyan-200/85',
    borderDark: 'dark:border-cyan-800/50',
    accentTextLight: 'text-[#0E7490]',
    accentTextDark: 'dark:text-[#22D3EE]',
    decorCircleLight: 'bg-cyan-200/30',
    decorCircleDark: 'dark:bg-cyan-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  courier: {
    cardLight: 'from-[#F0F9FF] via-[#FFFFFF] to-[#E0F7FF]',
    cardDark: 'dark:from-[#0B1B32] dark:via-[#101A2C] dark:to-[#0A2338]',
    borderLight: 'border-sky-200/85',
    borderDark: 'dark:border-sky-800/50',
    accentTextLight: 'text-[#0284C7]',
    accentTextDark: 'dark:text-[#38BDF8]',
    decorCircleLight: 'bg-sky-200/30',
    decorCircleDark: 'dark:bg-sky-500/10',
    ctaGradient: 'from-[#0284C7] to-[#06B6D4]'
  },
  banks_atms: {
    cardLight: 'from-[#F4F8FD] via-[#FFFFFF] to-[#EDF5FC]',
    cardDark: 'dark:from-[#0D1729] dark:via-[#101A2C] dark:to-[#0D1E31]',
    borderLight: 'border-slate-200/90',
    borderDark: 'dark:border-slate-700/60',
    accentTextLight: 'text-[#0369A1]',
    accentTextDark: 'dark:text-sky-300',
    decorCircleLight: 'bg-slate-200/35',
    decorCircleDark: 'dark:bg-slate-600/15',
    ctaGradient: 'from-[#0284C7] to-[#0891B2]'
  }
};

export const SmartDiscoverIllustration: React.FC<IllustrationProps> = ({
  category,
  prefersReducedMotion = false,
  className = ''
}) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const floatProps = prefersReducedMotion
    ? {}
    : {
        animate: { y: [0, -2.5, 0] },
        transition: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' as const }
      };

  const renderArtwork = () => {
    switch (category) {
      case 'dining':
        return (
          <g>
            {/* Ambient backdrop */}
            <circle cx="72" cy="58" r="44" fill={`url(#${uid}-soft)`} />
            <circle cx="110" cy="26" r="10" fill="#BAE6FD" fillOpacity="0.45" />
            {/* Steaming bowl / plate */}
            <ellipse cx="70" cy="86" rx="38" ry="8" fill="#0284C7" fillOpacity="0.14" />
            <path
              d="M34 56 C34 78 50 86 70 86 C90 86 106 78 106 56 Z"
              fill={`url(#${uid}-primary)`}
            />
            <ellipse cx="70" cy="56" rx="36" ry="9" fill="#FFF7ED" stroke="#0284C7" strokeWidth="2.2" />
            {/* Rice / warm curry garnishes */}
            <ellipse cx="64" cy="56" rx="19" ry="5" fill="#FDBA74" />
            <circle cx="84" cy="55" r="5" fill="#34D399" fillOpacity="0.85" />
            <circle cx="60" cy="54" r="3" fill="#FB923C" />
            {/* Side spice cup */}
            <rect x="96" y="64" width="18" height="14" rx="5" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.6" />
            {/* Fork & spoon silhouette */}
            <path d="M26 36 L26 78" stroke="#0EA5E9" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M22 36 L22 46 M26 36 L26 46 M30 36 L30 46" stroke="#0EA5E9" strokeWidth="1.8" strokeLinecap="round" />
            {/* Rising steam */}
            <motion.g {...floatProps}>
              <path
                d="M58 40 C55 34 61 29 58 22 M70 38 C67 31 74 26 70 19 M82 41 C79 35 85 30 82 24"
                fill="none"
                stroke="#06B6D4"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </motion.g>
          </g>
        );

      case 'street_food':
        return (
          <g>
            <circle cx="72" cy="58" r="44" fill={`url(#${uid}-soft)`} />
            <circle cx="30" cy="30" r="9" fill="#67E8F9" fillOpacity="0.35" />
            {/* Saucer */}
            <ellipse cx="66" cy="86" rx="34" ry="7" fill="#0284C7" fillOpacity="0.16" />
            {/* Cafe Cup */}
            <path
              d="M44 46 H86 L81 79 C80 83 75 85 65 85 C55 85 50 83 49 79 Z"
              fill={`url(#${uid}-primary)`}
            />
            <path
              d="M85 53 C95 53 96 68 83 70"
              fill="none"
              stroke="#0284C7"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <ellipse cx="65" cy="46" rx="21" ry="5.5" fill="#FDE68A" stroke="#0284C7" strokeWidth="2" />
            {/* Latte leaf */}
            <circle cx="65" cy="46" r="2.8" fill="#B45309" fillOpacity="0.65" />
            {/* Plate of snack / momo */}
            <ellipse cx="101" cy="79" rx="18" ry="6" fill="#E0F2FE" stroke="#06B6D4" strokeWidth="1.8" />
            <path d="M92 77 C94 69 102 68 106 77 Z" fill="#FDBA74" stroke="#EA580C" strokeWidth="1.4" />
            <path d="M100 77 C102 70 110 70 112 77 Z" fill="#FED7AA" stroke="#EA580C" strokeWidth="1.4" />
            {/* Aroma swirls */}
            <motion.g {...floatProps}>
              <path
                d="M55 34 C53 27 59 23 56 17 M67 32 C64 25 71 21 68 14 M78 35 C76 28 82 24 79 18"
                fill="none"
                stroke="#06B6D4"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </motion.g>
          </g>
        );

      case 'vehicle_repair':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Gear background */}
            <circle cx="96" cy="34" r="14" fill="#BAE6FD" fillOpacity="0.55" stroke="#0284C7" strokeWidth="2" strokeDasharray="4 3" />
            <circle cx="96" cy="34" r="5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" />
            {/* Motorbike wheels */}
            <circle cx="38" cy="78" r="14" fill="#FFFFFF" stroke="#0284C7" strokeWidth="4.2" />
            <circle cx="38" cy="78" r="5" fill="#38BDF8" />
            <circle cx="100" cy="78" r="14" fill="#FFFFFF" stroke="#0284C7" strokeWidth="4.2" />
            <circle cx="100" cy="78" r="5" fill="#38BDF8" />
            {/* Bike chassis */}
            <path
              d="M38 78 L58 55 H81 L100 78 M58 55 L49 43 H41 M79 55 L86 43 L97 46"
              fill="none"
              stroke={`url(#${uid}-primary)`}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M56 51 H75 C78 51 80 55 76 58 H58 Z" fill="#06B6D4" />
            {/* Precision wrench */}
            <motion.g {...floatProps}>
              <path
                d="M34 33 L49 48"
                stroke="#0369A1"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <circle cx="31" cy="30" r="6" fill="#E0F2FE" stroke="#0369A1" strokeWidth="2.2" />
            </motion.g>
          </g>
        );

      case 'rentals':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Location path arc */}
            <path
              d="M26 84 C44 62 94 74 114 44"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.2"
              strokeDasharray="4 4"
            />
            {/* Compact Rental Vehicle + Key badge */}
            <rect x="34" y="48" width="56" height="28" rx="11" fill={`url(#${uid}-primary)`} />
            <path d="M44 48 L51 35 H76 L83 48 Z" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2" />
            <circle cx="48" cy="76" r="8" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2.5" />
            <circle cx="78" cy="76" r="8" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2.5" />
            {/* Floating Key */}
            <motion.g {...floatProps}>
              <circle cx="106" cy="34" r="10" fill="#ECFEFF" stroke="#06B6D4" strokeWidth="2.5" />
              <circle cx="106" cy="34" r="3" fill="#0284C7" />
              <path d="M106 44 V61 H112 M106 55 H111" stroke="#0284C7" strokeWidth="3" strokeLinecap="round" />
            </motion.g>
          </g>
        );

      case 'pets_aquarium':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Aquarium bowl */}
            <circle cx="94" cy="64" r="24" fill="#E0F7FF" stroke="#06B6D4" strokeWidth="2.4" />
            <path d="M72 64 C80 60 88 68 96 64 C104 60 110 66 116 64 C115 78 106 87 94 87 C82 87 73 78 72 64 Z" fill="#67E8F9" fillOpacity="0.55" />
            <ellipse cx="94" cy="40" rx="13" ry="3.5" fill="#FFFFFF" stroke="#06B6D4" strokeWidth="2" />
            {/* Goldfish inside bowl */}
            <ellipse cx="95" cy="70" rx="6" ry="3.5" fill="#FB923C" />
            <path d="M89 70 L84 66 V74 Z" fill="#F97316" />
            {/* Curled Pet silhouette */}
            <path
              d="M32 82 C30 66 40 52 51 54 C59 56 64 68 62 82 Z"
              fill={`url(#${uid}-primary)`}
            />
            <circle cx="48" cy="45" r="10" fill="#0284C7" />
            <path d="M40 39 L42 30 L48 37 M50 37 L55 30 L57 39" fill="#0284C7" />
            <circle cx="45" cy="44" r="1.4" fill="#FFFFFF" />
            <circle cx="51" cy="44" r="1.4" fill="#FFFFFF" />
            {/* Floating paw */}
            <motion.g {...floatProps}>
              <circle cx="30" cy="30" r="3" fill="#06B6D4" />
              <circle cx="24" cy="25" r="1.6" fill="#06B6D4" />
              <circle cx="30" cy="23" r="1.6" fill="#06B6D4" />
              <circle cx="36" cy="25" r="1.6" fill="#06B6D4" />
            </motion.g>
          </g>
        );

      case 'education':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Stack of books */}
            <rect x="34" y="72" width="68" height="14" rx="4" fill="#0369A1" />
            <rect x="38" y="75" width="58" height="8" rx="2" fill="#E0F2FE" />
            <rect x="40" y="56" width="62" height="14" rx="4" fill="#06B6D4" />
            <rect x="44" y="59" width="52" height="8" rx="2" fill="#FFFFFF" />
            {/* Graduation cap */}
            <motion.g {...floatProps}>
              <path d="M70 22 L106 36 L70 50 L34 36 Z" fill={`url(#${uid}-primary)`} />
              <path d="M50 42 V54 C58 58 82 58 90 54 V42" fill="#0369A1" />
              <path d="M98 39 V54" stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="98" cy="55" r="2.8" fill="#F59E0B" />
            </motion.g>
          </g>
        );

      case 'scholarships':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Certificate scroll */}
            <rect x="34" y="42" width="66" height="44" rx="8" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.4" />
            <path d="M46 55 H84 M46 65 H74 M46 75 H66" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
            {/* Seal & Cap */}
            <motion.g {...floatProps}>
              <circle cx="98" cy="40" r="14" fill={`url(#${uid}-primary)`} />
              <path d="M93 52 L90 66 L98 61 L106 66 L103 52" fill="#06B6D4" />
              <path
                d="M98 32 L100.5 37.5 L106 38 L101.8 42 L103 47.5 L98 44.5 L93 47.5 L94.2 42 L90 38 L95.5 37.5 Z"
                fill="#FDE047"
              />
            </motion.g>
          </g>
        );

      case 'jobs':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Sleek Laptop */}
            <rect x="34" y="34" width="68" height="42" rx="6" fill="#0F172A" stroke="#38BDF8" strokeWidth="2" />
            <rect x="39" y="39" width="58" height="32" rx="3" fill="#E0F2FE" />
            {/* Mini dashboard bars inside screen */}
            <rect x="46" y="54" width="8" height="12" rx="2" fill="#0284C7" />
            <rect x="58" y="48" width="8" height="18" rx="2" fill="#06B6D4" />
            <rect x="70" y="44" width="8" height="22" rx="2" fill="#38BDF8" />
            <path d="M26 78 H110 C108 84 103 86 96 86 H40 C33 86 28 84 26 78 Z" fill={`url(#${uid}-primary)`} />
            {/* Briefcase accent */}
            <motion.g {...floatProps}>
              <rect x="86" y="52" width="28" height="22" rx="5" fill="#0284C7" stroke="#FFFFFF" strokeWidth="2" />
              <path d="M95 52 V48 C95 46.5 96.5 46 100 46 C103.5 46 105 46.5 105 48 V52" fill="none" stroke="#0369A1" strokeWidth="2.4" />
            </motion.g>
          </g>
        );

      case 'workers':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Toolbox */}
            <rect x="34" y="48" width="68" height="38" rx="8" fill={`url(#${uid}-primary)`} />
            <path d="M54 48 V40 C54 37 56 36 68 36 C80 36 82 37 82 40 V48" fill="none" stroke="#0369A1" strokeWidth="4" />
            <rect x="34" y="61" width="68" height="5" fill="#BAE6FD" fillOpacity="0.6" />
            <rect x="63" y="58" width="10" height="10" rx="2" fill="#FFFFFF" />
            {/* Wrench + Spark badge */}
            <motion.g {...floatProps}>
              <circle cx="100" cy="36" r="13" fill="#ECFEFF" stroke="#06B6D4" strokeWidth="2.2" />
              <path d="M101 27 L95 37 H100 L98 45 L106 34 H101 Z" fill="#0284C7" />
            </motion.g>
          </g>
        );

      case 'shops':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Neighbourhood storefront */}
            <rect x="36" y="46" width="64" height="40" rx="6" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.2" />
            {/* Striped awning */}
            <path d="M32 46 L38 30 H98 L104 46 Z" fill={`url(#${uid}-primary)`} />
            <path d="M48 30 L45 46 M68 30 V46 M88 30 L91 46" stroke="#FFFFFF" strokeWidth="3" strokeOpacity="0.65" />
            {/* Shop window & door */}
            <rect x="44" y="54" width="24" height="20" rx="3" fill="#E0F2FE" stroke="#38BDF8" strokeWidth="1.5" />
            <rect x="74" y="54" width="18" height="32" rx="3" fill="#0284C7" />
            {/* Shopping bag */}
            <motion.g {...floatProps}>
              <rect x="92" y="54" width="24" height="28" rx="5" fill="#06B6D4" stroke="#FFFFFF" strokeWidth="2" />
              <path d="M99 54 V49 C99 46 109 46 109 49 V54" fill="none" stroke="#0369A1" strokeWidth="2.2" />
            </motion.g>
          </g>
        );

      case 'government':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Civic Pavilion */}
            <path d="M50 42 C50 28 90 28 90 42 Z" fill={`url(#${uid}-primary)`} />
            <rect x="36" y="42" width="68" height="7" rx="2" fill="#0369A1" />
            <rect x="42" y="49" width="7" height="28" rx="1.5" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" />
            <rect x="57" y="49" width="7" height="28" rx="1.5" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" />
            <rect x="72" y="49" width="7" height="28" rx="1.5" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" />
            <rect x="87" y="49" width="7" height="28" rx="1.5" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" />
            <rect x="32" y="77" width="76" height="8" rx="3" fill="#0284C7" />
            {/* Document verified badge */}
            <motion.g {...floatProps}>
              <circle cx="105" cy="36" r="11" fill="#FFFFFF" stroke="#06B6D4" strokeWidth="2.2" />
              <path d="M100 36 L103.5 39.5 L110.5 32.5" fill="none" stroke="#0284C7" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </motion.g>
          </g>
        );

      case 'transport':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Clean road track */}
            <path d="M24 85 H116" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
            {/* City bus */}
            <rect x="32" y="34" width="74" height="42" rx="10" fill={`url(#${uid}-primary)`} />
            <rect x="39" y="41" width="22" height="15" rx="3" fill="#E0F2FE" />
            <rect x="65" y="41" width="20" height="15" rx="3" fill="#E0F2FE" />
            <rect x="89" y="41" width="12" height="23" rx="3" fill="#BAE6FD" />
            <circle cx="48" cy="78" r="8" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2.2" />
            <circle cx="88" cy="78" r="8" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2.2" />
            {/* Route pin */}
            <motion.g {...floatProps}>
              <circle cx="108" cy="28" r="7" fill="#06B6D4" />
              <circle cx="108" cy="28" r="2.5" fill="#FFFFFF" />
            </motion.g>
          </g>
        );

      case 'courier':
        return (
          <g>
            <circle cx="72" cy="56" r="44" fill={`url(#${uid}-soft)`} />
            {/* Delivery box */}
            <rect x="44" y="42" width="52" height="42" rx="8" fill={`url(#${uid}-primary)`} />
            <path d="M44 55 H96" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="2.5" />
            <rect x="64" y="42" width="12" height="19" rx="2" fill="#BAE6FD" />
            {/* Speed lines */}
            <motion.g {...floatProps}>
              <path d="M22 48 H36 M18 58 H34 M25 68 H37" stroke="#06B6D4" strokeWidth="2.8" strokeLinecap="round" />
              <circle cx="105" cy="34" r="9" fill="#ECFEFF" stroke="#0284C7" strokeWidth="2" />
              <path d="M101 34 L104 37 L110 31" fill="none" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" />
            </motion.g>
          </g>
        );

      case 'banks_atms':
      default:
        return (
          <g>
            <circle cx="72" cy="56" r="42" fill={`url(#${uid}-soft)`} />
            {/* Serene minimalist bank facade */}
            <path d="M40 44 L72 28 L104 44 Z" fill={`url(#${uid}-primary)`} />
            <rect x="44" y="46" width="8" height="28" rx="2" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.4" />
            <rect x="68" y="46" width="8" height="28" rx="2" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.4" />
            <rect x="92" y="46" width="8" height="28" rx="2" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.4" />
            <rect x="36" y="75" width="72" height="7" rx="3" fill="#0369A1" />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 140 104"
      role="img"
      aria-hidden="true"
      className={`select-none ${className}`}
    >
      <defs>
        <linearGradient id={`${uid}-primary`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
        <linearGradient id={`${uid}-soft`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#A5F3FC" stopOpacity="0.28" />
        </linearGradient>
      </defs>
      {renderArtwork()}
    </svg>
  );
};
