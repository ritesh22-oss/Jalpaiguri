import React, { useId } from 'react';

interface HealthHeroAnimatedIllustrationProps {
  isBengali: boolean;
}

export const HealthHeroAnimatedIllustration: React.FC<HealthHeroAnimatedIllustrationProps> = ({
  isBengali
}) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const label = isBengali
    ? 'জলপাইগুড়ি স্বাস্থ্য সেবা ও কমিউনিটি ক্যাম্প'
    : 'Jalpaiguri healthcare and community camp discovery';

  return (
    <svg
      viewBox="0 0 240 180"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={label}
      className="health-hero-svg w-full h-full block select-none"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="var(--hh-sky-top)" />
          <stop offset="65%" stopColor="var(--hh-sky-mid)" />
          <stop offset="100%" stopColor="var(--hh-sky-bot)" />
        </linearGradient>

        <radialGradient id={`${id}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--hh-halo)" stopOpacity="0.85" />
          <stop offset="100%" stopColor="var(--hh-halo)" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={`${id}-hills`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--hh-hill-top)" />
          <stop offset="100%" stopColor="var(--hh-hill-bot)" />
        </linearGradient>

        <linearGradient id={`${id}-river`} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0%" stopColor="var(--hh-river-a)" />
          <stop offset="100%" stopColor="var(--hh-river-b)" />
        </linearGradient>

        <linearGradient id={`${id}-clinic`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--hh-clinic-top)" />
          <stop offset="100%" stopColor="var(--hh-clinic-bot)" />
        </linearGradient>

        <linearGradient id={`${id}-roof`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>

        <linearGradient id={`${id}-coat`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="var(--hh-coat-top)" />
          <stop offset="100%" stopColor="var(--hh-coat-bot)" />
        </linearGradient>

        <linearGradient id={`${id}-saree`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>

        <linearGradient id={`${id}-leaf-a`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>

        <linearGradient id={`${id}-leaf-b`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#2DD4BF" />
        </linearGradient>

        <linearGradient id={`${id}-badge`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>

        <linearGradient id={`${id}-card`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--hh-card-top)" />
          <stop offset="100%" stopColor="var(--hh-card-bot)" />
        </linearGradient>

        <filter id={`${id}-shadow`} x="-15%" y="-15%" width="130%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="var(--hh-shadow)" floodOpacity="0.22" />
        </filter>

        <clipPath id={`${id}-window`}>
          <rect x="44" y="54" width="60" height="44" rx="10" />
        </clipPath>
      </defs>

      {/* Atmospheric Sky Backdrop */}
      <rect x="0" y="0" width="240" height="180" fill={`url(#${id}-sky)`} />

      {/* Warm Sunlit Halo */}
      <circle cx="152" cy="58" r="68" fill={`url(#${id}-halo)`} />

      {/* Soft Drifting Clouds */}
      <g className="hh-drift" opacity="0.65">
        <path
          d="M28 36 C28 30 34 26 40 28 C43 22 53 22 56 28 C61 28 65 32 64 36 Z"
          fill="var(--hh-cloud)"
        />
      </g>
      <g className="hh-drift-slow" opacity="0.52">
        <path
          d="M174 28 C174 24 179 21 183 22 C186 17 194 17 196 22 C200 22 203 25 202 28 Z"
          fill="var(--hh-cloud)"
        />
      </g>

      {/* Expanding Vitality Pulse Rings Behind Focal Care Emblem */}
      <circle
        cx="148"
        cy="96"
        r="34"
        fill="none"
        stroke="var(--hh-ring)"
        strokeWidth="1.5"
        className="hh-pulse-ring"
      />
      <circle
        cx="148"
        cy="96"
        r="34"
        fill="none"
        stroke="var(--hh-ring)"
        strokeWidth="1.2"
        className="hh-pulse-ring hh-delay-ring"
      />

      {/* Distant Dooars Hills */}
      <path
        d="M-4 132 Q42 96 92 120 T184 106 Q216 98 244 124 L244 182 L-4 182 Z"
        fill={`url(#${id}-hills)`}
      />

      {/* Subtle Teesta River Horizon & Distant Steel Arch Bridge */}
      <path
        d="M-4 146 Q68 134 140 144 T244 140 L244 182 L-4 182 Z"
        fill={`url(#${id}-river)`}
      />
      <g opacity="0.45" stroke="var(--hh-bridge)" fill="none" strokeLinecap="round">
        <path d="M16 141 Q44 118 72 140" strokeWidth="1.8" />
        <line x1="12" y1="140" x2="76" y2="140" strokeWidth="1.4" />
        <line x1="28" y1="133" x2="28" y2="140" strokeWidth="0.9" />
        <line x1="36" y1="129" x2="36" y2="140" strokeWidth="0.9" />
        <line x1="44" y1="127" x2="44" y2="140" strokeWidth="0.9" />
        <line x1="52" y1="129" x2="52" y2="140" strokeWidth="0.9" />
        <line x1="60" y1="133" x2="60" y2="140" strokeWidth="0.9" />
      </g>

      {/* Soft Curved Riverbank Foreground */}
      <path
        d="M-4 156 Q80 144 156 155 T244 150 L244 182 L-4 182 Z"
        fill="var(--hh-ground)"
      />

      {/* Swaying Botanical Tea-Leaf Sprig (Left Back) */}
      <g className="hh-sway-left" style={{ transformOrigin: '36px 148px' }}>
        <path d="M36 148 Q26 122 30 96" stroke="#059669" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M30 128 C18 124 14 112 22 106 C28 112 31 120 30 128 Z" fill={`url(#${id}-leaf-a)`} />
        <path d="M31 114 C40 107 46 98 38 92 C32 97 30 106 31 114 Z" fill={`url(#${id}-leaf-b)`} />
        <path d="M29 102 C22 93 24 83 31 82 C34 89 33 96 29 102 Z" fill={`url(#${id}-leaf-a)`} />
      </g>

      {/* Neighborhood Clinic Building Card (Left-Center) */}
      <g filter={`url(#${id}-shadow)`}>
        {/* Clinic Base */}
        <rect
          x="38"
          y="46"
          width="74"
          height="92"
          rx="14"
          fill={`url(#${id}-clinic)`}
          stroke="var(--hh-clinic-stroke)"
          strokeWidth="1.2"
        />
        {/* Clinic Roof Band */}
        <path
          d="M34 52 C34 44 40 38 48 38 L102 38 C110 38 116 44 116 52 L116 54 L34 54 Z"
          fill={`url(#${id}-roof)`}
        />
        {/* Roof Medical Cross Medallion */}
        <circle cx="75" cy="40" r="10" fill="var(--hh-card-top)" stroke="#0284C7" strokeWidth="1.5" />
        <path d="M75 35 V45 M70 40 H80" stroke="#0EA5E9" strokeWidth="2.8" strokeLinecap="round" />

        {/* Clinic Window Showing Morning Sky & Arch Reflection */}
        <g clipPath={`url(#${id}-window)`}>
          <rect x="44" y="54" width="60" height="44" fill="var(--hh-win-bg)" />
          <path d="M44 98 L68 54 L82 54 L58 98 Z" fill="#FFFFFF" opacity="0.24" />
          <path d="M44 82 Q60 72 78 82 T108 78 L108 98 L44 98 Z" fill="var(--hh-win-hill)" opacity="0.5" />
          <rect x="44" y="88" width="60" height="10" fill="var(--hh-win-sill)" opacity="0.55" />
        </g>
        <rect x="44" y="54" width="60" height="44" rx="10" fill="none" stroke="var(--hh-clinic-stroke)" strokeWidth="1.2" />
        {/* Window Mullion */}
        <line x1="74" y1="54" x2="74" y2="98" stroke="var(--hh-clinic-stroke)" strokeWidth="1.1" />
        <line x1="44" y1="76" x2="104" y2="76" stroke="var(--hh-clinic-stroke)" strokeWidth="1.1" />

        {/* Clean Clinic Door & Awning Accent */}
        <rect x="64" y="106" width="22" height="32" rx="6" fill="var(--hh-door)" />
        <circle cx="81" cy="122" r="1.7" fill="#FFFFFF" opacity="0.9" />
        <rect x="49" y="108" width="10" height="14" rx="3" fill="var(--hh-win-bg)" opacity="0.85" />
        <rect x="91" y="108" width="10" height="14" rx="3" fill="var(--hh-win-bg)" opacity="0.85" />
      </g>

      {/* Swaying Botanical Leaf Sprig (Right Back) */}
      <g className="hh-sway-right" style={{ transformOrigin: '204px 150px' }}>
        <path d="M204 150 Q212 126 206 98" stroke="#0D9488" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M208 132 C218 128 224 117 216 111 C210 116 207 124 208 132 Z" fill={`url(#${id}-leaf-b)`} />
        <path d="M207 116 C198 110 194 101 201 95 C206 100 208 109 207 116 Z" fill={`url(#${id}-leaf-a)`} />
        <path d="M206 102 C213 94 212 85 206 83 C202 90 203 97 206 102 Z" fill={`url(#${id}-leaf-b)`} />
      </g>

      {/* Friendly Illustrated Doctor Bust (Right-Center Foreground) */}
      <g filter={`url(#${id}-shadow)`}>
        {/* Hair Back */}
        <path
          d="M126 78 C124 54 139 43 156 45 C172 47 180 61 177 82 C175 94 172 104 168 106 L128 106 C125 99 124 89 126 78 Z"
          fill="#1E293B"
        />
        {/* Crisp Soft Hair Highlight */}
        <path
          d="M133 60 C138 50 152 48 162 52"
          stroke="#475569"
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
          opacity="0.7"
        />

        {/* Shoulders & Sky-Blue Saree / Inner Top */}
        <path
          d="M107 156 C109 124 126 108 152 108 C178 108 194 125 196 156 Z"
          fill={`url(#${id}-saree)`}
        />

        {/* White Lab Coat Left & Right Panels */}
        <path
          d="M105 158 C108 126 122 109 140 106 L145 138 L143 158 Z"
          fill={`url(#${id}-coat)`}
        />
        <path
          d="M198 158 C195 126 181 109 163 106 L158 138 L160 158 Z"
          fill={`url(#${id}-coat)`}
        />
        {/* Coat Lapel Accents */}
        <path
          d="M139 106 L133 123 L143 134"
          fill="none"
          stroke="var(--hh-lapel)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M164 106 L170 123 L160 134"
          fill="none"
          stroke="var(--hh-lapel)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* Saree Diagonal Drape Detail */}
        <path
          d="M142 118 L158 156"
          stroke="#E0F2FE"
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.45"
        />

        {/* Neck */}
        <path
          d="M144 92 L144 111 C144 115 159 115 159 111 L159 92 Z"
          fill="#DDA17C"
        />
        {/* Neck Shadow */}
        <path
          d="M144 95 Q151.5 103 159 95 L159 92 L144 92 Z"
          fill="#C5825E"
          opacity="0.6"
        />

        {/* Warm Face */}
        <path
          d="M134 74 C134 59 143 54 152 54 C161 54 169 60 169 75 C169 89 161 98 152 98 C142 98 134 89 134 74 Z"
          fill="#E8B08C"
        />
        {/* Ear & Subtle Earring */}
        <circle cx="133.5" cy="77" r="4" fill="#E1A27B" />
        <circle cx="133.5" cy="82" r="1.4" fill="#FDE047" />
        <circle cx="170" cy="77" r="3.6" fill="#E1A27B" />

        {/* Hair Front Sweep */}
        <path
          d="M133 70 C134 55 147 51 160 54 C168 56 171 64 170 72 C164 62 153 59 145 63 C140 66 137 69 133 70 Z"
          fill="#1E293B"
        />

        {/* Small Traditional Bindi */}
        <circle cx="152" cy="66.5" r="1.3" fill="#E11D48" />

        {/* Soft Brows */}
        <path d="M140.5 70.5 Q144.5 68.5 148 70.3" stroke="#1E293B" strokeWidth="1.35" strokeLinecap="round" fill="none" />
        <path d="M156 70.3 Q159.5 68.5 163.5 70.5" stroke="#1E293B" strokeWidth="1.35" strokeLinecap="round" fill="none" />

        {/* Kind Smiling Eyes */}
        <ellipse cx="144.5" cy="75" rx="2.1" ry="2.3" fill="#1E293B" />
        <circle cx="145.3" cy="74.2" r="0.7" fill="#FFFFFF" />
        <ellipse cx="159.5" cy="75" rx="2.1" ry="2.3" fill="#1E293B" />
        <circle cx="160.3" cy="74.2" r="0.7" fill="#FFFFFF" />

        {/* Soft Warm Cheeks */}
        <ellipse cx="140" cy="81" rx="3.4" ry="1.8" fill="#F472B6" opacity="0.22" />
        <ellipse cx="164" cy="81" rx="3.4" ry="1.8" fill="#F472B6" opacity="0.22" />

        {/* Nose */}
        <path d="M152 75.5 Q150.2 80.5 153.2 81.2" stroke="#B97B57" strokeWidth="1.15" strokeLinecap="round" fill="none" />

        {/* Warm Smile */}
        <path
          d="M145.8 86.2 Q152 91.5 158.2 86.2"
          stroke="#9F1239"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
        />

        {/* Stethoscope Around Shoulders */}
        <path
          d="M137 104 C131 116 128 128 134 140 C138 147 148 148 153 142"
          fill="none"
          stroke="#0F172A"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M167 104 C174 116 177 129 171 140 C168 145 162 146 158 142"
          fill="none"
          stroke="#0F172A"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Stethoscope Metallic Diaphragm */}
        <circle cx="155.5" cy="143" r="6.2" fill="#E2E8F0" stroke="#334155" strokeWidth="1.6" />
        <circle cx="155.5" cy="143" r="2.8" fill="#0EA5E9" className="hh-heart-dot" />

        {/* Pocket Clip / Badge Detail */}
        <rect x="172" y="132" width="10" height="8" rx="2" fill="var(--hh-win-bg)" stroke="var(--hh-lapel)" strokeWidth="0.9" />
        <line x1="174.5" y1="136" x2="179.5" y2="136" stroke="#0284C7" strokeWidth="1.2" strokeLinecap="round" />
      </g>

      {/* Floating Glassmorphic Live ECG Pulse Card (Lower Left) */}
      <g className="hh-float-card" filter={`url(#${id}-shadow)`}>
        <rect
          x="18"
          y="112"
          width="84"
          height="38"
          rx="12"
          fill={`url(#${id}-card)`}
          stroke="var(--hh-card-stroke)"
          strokeWidth="1.2"
        />
        {/* Heartbeat Icon Pill */}
        <rect x="26" y="121" width="20" height="20" rx="6" fill="var(--hh-heart-bg)" />
        <path
          d="M36 135.2 L32.2 131.6 C30.8 130.3 30.8 128 32.3 126.9 C33.5 126 35 126.4 36 127.6 C37 126.4 38.5 126 39.7 126.9 C41.2 128 41.2 130.3 39.8 131.6 Z"
          fill="#0EA5E9"
          className="hh-heart-dot"
        />
        {/* ECG Baseline */}
        <path
          d="M52 131 H59 L63 124 L67 137 L71 121 L75 134 L79 131 H94"
          fill="none"
          stroke="var(--hh-ecg-track)"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Animated Travelling ECG Pulse */}
        <path
          d="M52 131 H59 L63 124 L67 137 L71 121 L75 134 L79 131 H94"
          fill="none"
          stroke="#0EA5E9"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="hh-ecg-line"
        />
      </g>

      {/* Floating Care Shield Badge (Top Right) */}
      <g className="hh-float-badge" filter={`url(#${id}-shadow)`}>
        <circle cx="192" cy="48" r="14" fill={`url(#${id}-badge)`} />
        <circle cx="192" cy="48" r="11.5" fill="none" stroke="#BAE6FD" strokeWidth="1" opacity="0.55" />
        <path d="M192 42.5 V53.5 M186.5 48 H197.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
      </g>

      {/* Gentle Rising Wellness Accent Particles */}
      <g className="hh-rise-a">
        <path d="M116 40 V46 M113 43 H119" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <g className="hh-rise-b">
        <circle cx="182" cy="86" r="2.6" fill="#2DD4BF" />
      </g>
      <g className="hh-rise-c">
        <circle cx="96" cy="28" r="2" fill="#0EA5E9" opacity="0.7" />
      </g>
    </svg>
  );
};
