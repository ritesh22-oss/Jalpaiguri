import React from 'react';

export type EducationIllustrationId =
  | 'education_college_campus'
  | 'education_college_science_block'
  | 'education_school_campus'
  | 'education_coaching_classroom';

export const EDUCATION_ILLUSTRATION_IDS: EducationIllustrationId[] = [
  'education_college_campus',
  'education_college_science_block',
  'education_school_campus',
  'education_coaching_classroom'
];

/**
 * 4 original semi-realistic small-town North Bengal editorial vector scenes
 * for Colleges, Schools, and Coaching Centres in Jalpaiguri.
 * Zero embedded text elements, zero external URLs, zero base64 rasters.
 */
export const EducationIllustrationSvg: React.FC<{
  id: EducationIllustrationId;
  className?: string;
}> = ({ id, className = 'w-full h-full' }) => {
  switch (id) {
    case 'education_college_campus':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ecc-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#89C7E8" />
              <stop offset="55%" stopColor="#C8E6F5" />
              <stop offset="100%" stopColor="#EAF4EE" />
            </linearGradient>
            <linearGradient id="ecc-facade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFF5E6" />
              <stop offset="100%" stopColor="#EFE0C6" />
            </linearGradient>
            <linearGradient id="ecc-terracotta" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C86A4B" />
              <stop offset="100%" stopColor="#9E4831" />
            </linearGradient>
            <linearGradient id="ecc-lawn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#77B05E" />
              <stop offset="100%" stopColor="#4E8742" />
            </linearGradient>
            <linearGradient id="ecc-path" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E6CFB0" />
              <stop offset="100%" stopColor="#C7A57E" />
            </linearGradient>
          </defs>

          {/* Sky & soft morning clouds */}
          <rect width="640" height="360" fill="url(#ecc-sky)" />
          <path d="M58 64C70 46 102 44 118 58C136 52 158 60 162 76H48C46 68 50 64 58 64Z" fill="#FFFFFF" opacity="0.82" />
          <path d="M440 48C456 30 494 28 512 44C532 38 560 48 566 64H424C424 54 432 48 440 48Z" fill="#FFFFFF" opacity="0.76" />
          {/* Faint Dooars foothills silhouette */}
          <path d="M0 198Q110 156 230 182T480 168Q568 152 640 178V238H0Z" fill="#89B5B0" opacity="0.35" />

          {/* Background campus tree line */}
          <path d="M0 210Q48 166 96 196T210 188T360 190T520 176T640 198V250H0Z" fill="#3E7344" opacity="0.65" />

          {/* Three-storey North Bengal heritage college building */}
          {/* Rooftop water tank */}
          <rect x="456" y="72" width="38" height="26" rx="3" fill="#4A5D6B" />
          <rect x="452" y="98" width="46" height="6" fill="#354450" />
          {/* Main parapet & wings */}
          <rect x="116" y="114" width="408" height="126" fill="url(#ecc-facade)" />
          <rect x="110" y="102" width="420" height="14" rx="2" fill="url(#ecc-terracotta)" />
          {/* Subtle horizontal cornice bands dividing floors */}
          <rect x="114" y="156" width="412" height="5" fill="#D4B591" />
          <rect x="114" y="196" width="412" height="5" fill="#D4B591" />
          {/* Central entrance tower & pediment */}
          <rect x="256" y="84" width="128" height="156" fill="#FAF0DE" />
          <polygon points="244,86 320,48 396,86" fill="url(#ecc-terracotta)" />
          <polygon points="258,84 320,56 382,84" fill="#F2E2CA" />
          {/* Classic circular medallion clock (no text) */}
          <circle cx="320" cy="72" r="10" fill="#FFFDF8" stroke="#9E4831" strokeWidth="2.5" />
          <line x1="320" y1="72" x2="320" y2="66" stroke="#354450" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="320" y1="72" x2="325" y2="74" stroke="#354450" strokeWidth="1.8" strokeLinecap="round" />
          {/* Terracotta trim & roof finials */}
          <rect x="250" y="84" width="140" height="6" fill="#8C3D28" />
          <rect x="254" y="148" width="132" height="5" fill="#C86A4B" />
          {/* Recessed dark shuttered windows - left & right wings (2 floors + veranda) */}
          {[132, 168, 204, 404, 440, 476].map((wx) => (
            <g key={`w-${wx}`}>
              {/* Top floor arched window */}
              <path d={`M${wx} 148V128C${wx} 118 ${wx + 24} 118 ${wx + 24} 128V148Z`} fill="#36556B" />
              <path d={`M${wx + 2} 148V129C${wx + 2} 121 ${wx + 22} 121 ${wx + 22} 129V148Z`} fill="#6A9AB8" opacity="0.55" />
              <line x1={wx + 12} y1="120" x2={wx + 12} y2="148" stroke="#EFE0C6" strokeWidth="1.5" />
              <rect x={wx - 3} y="147" width="30" height="4" rx="1" fill="#C86A4B" />
              {/* Middle floor shuttered window */}
              <path d={`M${wx} 188V168C${wx} 159 ${wx + 24} 159 ${wx + 24} 168V188Z`} fill="#36556B" />
              <rect x={wx - 4} y="164" width="4" height="24" fill="#3D7053" />
              <rect x={wx + 24} y="164" width="4" height="24" fill="#3D7053" />
              <line x1={wx + 12} y1="162" x2={wx + 12} y2="188" stroke="#EFE0C6" strokeWidth="1.5" />
              <rect x={wx - 3} y="187" width="30" height="4" rx="1" fill="#C86A4B" />
              {/* Ground floor veranda arches */}
              <path d={`M${wx - 2} 240V214C${wx - 2} 202 ${wx + 26} 202 ${wx + 26} 214V240Z`} fill="#634B38" opacity="0.65" />
              <path d={`M${wx + 4} 240V216C${wx + 4} 208 ${wx + 20} 208 ${wx + 20} 216V240Z`} fill="#2C3E4C" opacity="0.45" />
            </g>
          ))}
          {/* Central arched veranda colonnade */}
          <rect x="272" y="102" width="22" height="36" rx="11" fill="#36556B" />
          <rect x="309" y="102" width="22" height="36" rx="11" fill="#36556B" />
          <rect x="346" y="102" width="22" height="36" rx="11" fill="#36556B" />
          <rect x="274" y="160" width="92" height="80" fill="#523E30" opacity="0.28" />
          {/* Grand entrance portico columns & stairs */}
          <rect x="260" y="162" width="12" height="78" fill="#FFF7EB" />
          <rect x="294" y="162" width="10" height="78" fill="#FFF7EB" />
          <rect x="336" y="162" width="10" height="78" fill="#FFF7EB" />
          <rect x="368" y="162" width="12" height="78" fill="#FFF7EB" />
          <rect x="306" y="182" width="28" height="58" rx="14" fill="#2A3E4D" />
          <rect x="256" y="236" width="128" height="8" fill="#D5BE9E" />
          <rect x="246" y="244" width="148" height="7" fill="#BCA282" />

          {/* Grassy campus courtyard */}
          <rect y="244" width="640" height="116" fill="url(#ecc-lawn)" />
          {/* Dappled ground shadows under building & trees */}
          <ellipse cx="100" cy="272" rx="95" ry="18" fill="#2A542B" opacity="0.34" />
          <ellipse cx="556" cy="276" rx="90" ry="18" fill="#2A542B" opacity="0.34" />
          {/* Curved brick entrance walkway */}
          <path d="M254 251H386L470 360H170Z" fill="url(#ecc-path)" />
          <path d="M254 251H266L190 360H170Z" fill="#B57554" opacity="0.55" />
          <path d="M374 251H386L470 360H450Z" fill="#B57554" opacity="0.55" />
          {/* Subtle brick paving courses */}
          <line x1="234" y1="280" x2="406" y2="280" stroke="#B6926C" strokeWidth="1.5" opacity="0.5" />
          <line x1="210" y1="312" x2="430" y2="312" stroke="#B6926C" strokeWidth="1.5" opacity="0.45" />
          <line x1="188" y1="342" x2="452" y2="342" stroke="#B6926C" strokeWidth="1.5" opacity="0.4" />

          {/* Flagpole on lawn */}
          <line x1="216" y1="168" x2="216" y2="256" stroke="#4D5D66" strokeWidth="3" />
          <rect x="206" y="254" width="20" height="6" fill="#B89B7B" />
          <polygon points="216,170 242,178 216,186" fill="#D97A3E" />

          {/* Rich layered shade trees flanking campus (left banyan/rain tree) */}
          <g>
            <path d="M46 270Q52 214 66 168Q72 198 64 270Z" fill="#5D3E28" />
            <path d="M62 200Q90 176 112 162" stroke="#5D3E28" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path d="M56 184Q24 166 10 154" stroke="#5D3E28" strokeWidth="5" fill="none" strokeLinecap="round" />
            <path d="M-12 168C-12 114 38 78 86 92C116 74 166 102 156 146C144 176 106 184 70 182C30 186 -12 184 -12 168Z" fill="#2E6435" />
            <path d="M6 154C12 116 54 90 92 104C118 94 146 116 140 144C122 164 68 166 6 154Z" fill="#468A47" />
            <path d="M24 134C36 108 72 96 102 110C88 122 52 132 24 134Z" fill="#70B55E" opacity="0.72" />
          </g>
          {/* Right gulmohar/shade tree with subtle warm coral blossoms */}
          <g>
            <path d="M584 274Q578 214 568 162Q560 198 568 274Z" fill="#5D3E28" />
            <path d="M570 190Q538 172 522 158" stroke="#5D3E28" strokeWidth="5" fill="none" strokeLinecap="round" />
            <path d="M492 148C486 106 530 78 574 90C616 78 656 112 652 154C638 182 586 188 538 182C508 180 494 168 492 148Z" fill="#2E6435" />
            <path d="M506 140C512 106 548 92 586 104C616 98 642 122 634 148C606 164 544 164 506 140Z" fill="#4E914C" />
            <circle cx="536" cy="118" r="8" fill="#E3674A" opacity="0.88" />
            <circle cx="556" cy="108" r="10" fill="#EC8154" opacity="0.85" />
            <circle cx="586" cy="118" r="9" fill="#E3674A" opacity="0.85" />
            <circle cx="614" cy="130" r="8" fill="#EC8154" opacity="0.8" />
            <circle cx="520" cy="136" r="7" fill="#F0925B" opacity="0.8" />
          </g>

          {/* Parked commuter bicycle near right lawn edge */}
          <g transform="translate(466, 286)">
            <ellipse cx="32" cy="34" rx="42" ry="6" fill="#2A542B" opacity="0.3" />
            <circle cx="10" cy="20" r="13" fill="none" stroke="#2D3E4A" strokeWidth="2.8" />
            <circle cx="54" cy="20" r="13" fill="none" stroke="#2D3E4A" strokeWidth="2.8" />
            <path d="M10 20L28 20L42 6L24 6ZM28 20L24 6M42 6L54 20M42 6L46 -2H52" stroke="#1E6B7B" strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="20" y1="4" x2="29" y2="4" stroke="#3B2A20" strokeWidth="3.5" strokeLinecap="round" />
          </g>

          {/* Low hedges & bougainvillea bush foreground */}
          <path d="M0 320C28 296 70 294 98 312C122 298 158 308 168 332V360H0Z" fill="#2F6634" />
          <path d="M10 318C32 302 68 304 86 318" stroke="#5EA656" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.6" />
          <circle cx="48" cy="316" r="6" fill="#DE6376" />
          <circle cx="76" cy="322" r="5" fill="#F08AA0" />
          <circle cx="118" cy="318" r="5.5" fill="#DE6376" />

          {/* Students walking along campus path with backpacks */}
          {/* Student 1 (female, teal kurti & backpack) */}
          <g transform="translate(268, 254)">
            <ellipse cx="2" cy="64" rx="14" ry="4" fill="#8C6D4E" opacity="0.4" />
            <rect x="-11" y="18" width="10" height="22" rx="4" fill="#D96B43" />
            <path d="M-5 40L-7 62M4 40L7 62" stroke="#283847" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M-8 20L8 20L11 46H-10Z" fill="#2C8288" />
            <circle cx="0" cy="10" r="7.5" fill="#8C593C" />
            <path d="M-7 8C-6 1 7 1 8 9C5 6 -2 6 -7 8Z" fill="#221A18" />
            <path d="M6 22L14 34" stroke="#2C8288" strokeWidth="4" strokeLinecap="round" />
          </g>
          {/* Student 2 (male, cream shirt, slate trousers & navy backpack) */}
          <g transform="translate(322, 260)">
            <ellipse cx="2" cy="68" rx="15" ry="4.5" fill="#8C6D4E" opacity="0.42" />
            <rect x="4" y="18" width="10" height="24" rx="4" fill="#3B5B82" />
            <path d="M-5 42L-9 66M5 42L10 66" stroke="#304152" strokeWidth="4.8" strokeLinecap="round" />
            <path d="M-9 19L9 19L10 43H-9Z" fill="#FFF8EB" />
            <circle cx="0" cy="9" r="8" fill="#9A6444" />
            <path d="M-8 8C-7 0 7 0 8 8Z" fill="#1F1918" />
            <path d="M-7 22L-15 36" stroke="#FFF8EB" strokeWidth="4.2" strokeLinecap="round" />
            <rect x="-20" y="34" width="10" height="12" rx="1.5" fill="#E8A938" />
          </g>
          {/* Student 3 walking ahead near steps */}
          <g transform="translate(362, 240) scale(0.82)">
            <ellipse cx="0" cy="60" rx="12" ry="3.5" fill="#8C6D4E" opacity="0.35" />
            <rect x="-9" y="18" width="8" height="20" rx="3" fill="#5D8753" />
            <path d="M-4 38L-6 58M4 38L6 58" stroke="#2A3A48" strokeWidth="4" strokeLinecap="round" />
            <path d="M-8 19L8 19L9 41H-8Z" fill="#E6B24C" />
            <circle cx="0" cy="10" r="7.2" fill="#855237" />
            <path d="M-7 8C-6 1 6 1 7 8Z" fill="#1F1918" />
          </g>
        </svg>
      );

    case 'education_college_science_block':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ecs-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9ED4EC" />
              <stop offset="62%" stopColor="#DDF0F8" />
              <stop offset="100%" stopColor="#EFF7EC" />
            </linearGradient>
            <linearGradient id="ecs-wall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FAF8F2" />
              <stop offset="100%" stopColor="#E4E9E6" />
            </linearGradient>
            <linearGradient id="ecs-lawn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#72B066" />
              <stop offset="100%" stopColor="#427C41" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#ecs-sky)" />
          <circle cx="536" cy="68" r="36" fill="#FFF7D6" opacity="0.88" />
          <path d="M84 56C100 36 138 36 154 52C176 48 198 58 202 72H68C68 62 76 56 84 56Z" fill="#FFFFFF" opacity="0.85" />
          <path d="M0 198Q180 162 360 190T640 166V250H0Z" fill="#639682" opacity="0.34" />

          {/* Modern-classic 3-storey teal & cream academic block */}
          <rect x="78" y="96" width="464" height="150" fill="url(#ecs-wall)" />
          {/* Roofline fascia */}
          <rect x="70" y="88" width="480" height="12" rx="2" fill="#2A6B78" />
          <rect x="190" y="72" width="260" height="18" fill="#E9EFEA" />
          <rect x="184" y="68" width="272" height="6" fill="#C96F4A" />
          {/* Vertical stair core fins */}
          <rect x="288" y="88" width="64" height="158" fill="#2A6B78" />
          {[104, 134, 164, 194].map((wy) => (
            <rect key={`sc-${wy}`} x="302" y={wy} width="36" height="22" rx="2" fill="#89C7D6" opacity="0.8" />
          ))}
          {/* Horizontal balcony corridors */}
          {[142, 188].map((by) => (
            <g key={`bal-${by}`}>
              <rect x="78" y={by} width="210" height="8" fill="#C96F4A" />
              <rect x="352" y={by} width="190" height="8" fill="#C96F4A" />
              <rect x="78" y={by - 12} width="210" height="12" fill="#DCE4E0" opacity="0.85" />
              <rect x="352" y={by - 12} width="190" height="12" fill="#DCE4E0" opacity="0.85" />
              {/* Vertical rail bars */}
              {Array.from({ length: 12 }).map((_, i) => (
                <line key={`rl-${by}-${i}`} x1={88 + i * 16} y1={by - 12} x2={88 + i * 16} y2={by} stroke="#3B5C63" strokeWidth="1.2" opacity="0.55" />
              ))}
              {Array.from({ length: 11 }).map((_, i) => (
                <line key={`rr-${by}-${i}`} x1={362 + i * 16} y1={by - 12} x2={362 + i * 16} y2={by} stroke="#3B5C63" strokeWidth="1.2" opacity="0.55" />
              ))}
            </g>
          ))}
          {/* Classroom windows behind balconies */}
          {[96, 140, 184, 228, 370, 414, 458, 502].map((wx) => (
            <g key={`cw-${wx}`}>
              <rect x={wx} y="108" width="32" height="22" rx="2" fill="#3B6170" />
              <rect x={wx + 2} y="110" width="13" height="18" fill="#9BD1DE" opacity="0.65" />
              <rect x={wx} y="154" width="32" height="22" rx="2" fill="#3B6170" />
              <rect x={wx + 2} y="156" width="13" height="18" fill="#9BD1DE" opacity="0.65" />
              <rect x={wx} y="200" width="32" height="26" rx="2" fill="#3B6170" />
              <rect x={wx + 2} y="202" width="13" height="22" fill="#9BD1DE" opacity="0.55" />
            </g>
          ))}
          {/* Covered entrance canopy */}
          <rect x="276" y="218" width="88" height="10" rx="2" fill="#C96F4A" />
          <rect x="298" y="226" width="44" height="24" fill="#23414B" />

          {/* Campus courtyard & brick walkway */}
          <rect y="246" width="640" height="114" fill="url(#ecs-lawn)" />
          <path d="M0 326Q220 296 420 318T640 292V360H0Z" fill="#DFC9A8" />
          <path d="M0 326Q220 296 420 318T640 292" stroke="#B58D67" strokeWidth="4" fill="none" />

          {/* Courtyard wooden bench */}
          <g transform="translate(116, 266)">
            <ellipse cx="44" cy="36" rx="48" ry="6" fill="#254A28" opacity="0.32" />
            <rect x="4" y="10" width="80" height="8" rx="2" fill="#A8693E" />
            <rect x="0" y="20" width="88" height="7" rx="2" fill="#8C5330" />
            <rect x="10" y="12" width="6" height="24" fill="#32414D" />
            <rect x="72" y="12" width="6" height="24" fill="#32414D" />
          </g>

          {/* Left palm & lush foliage */}
          <g>
            <path d="M48 268Q42 192 52 126" stroke="#6B4D35" strokeWidth="10" fill="none" strokeLinecap="round" />
            <path d="M52 126Q14 110 -4 134Q26 122 52 126Z" fill="#3D7D43" />
            <path d="M52 126Q18 86 2 84Q32 102 52 126Z" fill="#519E51" />
            <path d="M52 126Q86 84 116 96Q84 106 52 126Z" fill="#3D7D43" />
            <path d="M52 126Q96 120 118 148Q82 134 52 126Z" fill="#5DA858" />
            <path d="M52 126Q56 76 74 66Q64 98 52 126Z" fill="#6BB85F" />
          </g>
          {/* Right lush shade tree */}
          <g>
            <path d="M588 274Q582 214 574 166" stroke="#5C3F28" strokeWidth="14" fill="none" strokeLinecap="round" />
            <path d="M510 156C504 112 544 82 586 94C624 84 658 118 654 156C638 184 580 188 538 180C516 176 510 166 510 156Z" fill="#2F6B36" />
            <path d="M526 146C532 114 568 100 600 112C626 108 646 130 638 152C608 168 556 164 526 146Z" fill="#539A50" />
          </g>

          {/* Students chatting on campus walkway */}
          <g transform="translate(278, 256)">
            <ellipse cx="0" cy="64" rx="14" ry="4" fill="#8C7354" opacity="0.38" />
            <rect x="-10" y="18" width="9" height="22" rx="4" fill="#3C5E87" />
            <path d="M-4 40L-6 62M4 40L7 62" stroke="#2D3E4E" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M-8 19L8 19L9 42H-8Z" fill="#E89A3E" />
            <circle cx="0" cy="10" r="7.5" fill="#9A6444" />
            <path d="M-7 8C-6 1 7 1 8 8Z" fill="#1E1818" />
          </g>
          <g transform="translate(324, 260)">
            <ellipse cx="0" cy="62" rx="14" ry="4" fill="#8C7354" opacity="0.38" />
            <rect x="4" y="18" width="9" height="21" rx="4" fill="#C95944" />
            <path d="M-4 39L-6 60M4 39L6 60" stroke="#253645" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M-8 19L8 19L10 43H-9Z" fill="#3B8296" />
            <circle cx="0" cy="10" r="7.5" fill="#8C593C" />
            <path d="M-7 8C-6 1 6 1 7 9C4 6 -3 6 -7 8Z" fill="#1E1818" />
          </g>
          <g transform="translate(382, 266)">
            <ellipse cx="0" cy="58" rx="13" ry="4" fill="#8C7354" opacity="0.38" />
            <path d="M-4 37L-7 56M4 37L7 56" stroke="#304152" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M-8 18L8 18L9 40H-8Z" fill="#FFF7EE" />
            <circle cx="0" cy="9" r="7.2" fill="#915E40" />
            <path d="M-7 7C-6 0 7 0 7 8Z" fill="#1E1818" />
            <rect x="-15" y="26" width="11" height="14" rx="1.5" fill="#468A47" />
          </g>
        </svg>
      );

    case 'education_school_campus':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="esc-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#89CBEB" />
              <stop offset="60%" stopColor="#D6EEF8" />
              <stop offset="100%" stopColor="#F5F3DF" />
            </linearGradient>
            <linearGradient id="esc-wall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FCE6B4" />
              <stop offset="100%" stopColor="#EDCA85" />
            </linearGradient>
            <linearGradient id="esc-field" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7EB962" />
              <stop offset="100%" stopColor="#4A8C43" />
            </linearGradient>
          </defs>

          <rect width="640" height="360" fill="url(#esc-sky)" />
          <circle cx="114" cy="70" r="34" fill="#FFF8D2" opacity="0.92" />
          <path d="M352 54C368 34 406 34 422 50C444 46 466 56 470 70H334C334 60 344 54 352 54Z" fill="#FFFFFF" opacity="0.86" />
          <path d="M0 188Q140 156 300 180T640 162V230H0Z" fill="#63965B" opacity="0.48" />

          {/* Friendly two-storey local high school building */}
          <rect x="86" y="122" width="448" height="114" fill="url(#esc-wall)" />
          <polygon points="74,124 104,96 516,96 546,124" fill="#C45C3E" />
          <rect x="86" y="176" width="448" height="6" fill="#C98D49" opacity="0.7" />
          {/* Gabled school entrance porch */}
          <rect x="266" y="114" width="88" height="122" fill="#FFF3D6" />
          <polygon points="254,116 310,74 366,116" fill="#B54B30" />
          <polygon points="268,114 310,82 352,114" fill="#FCE6B4" />
          <circle cx="310" cy="100" r="8" fill="#FFFDF8" stroke="#B54B30" strokeWidth="2" />
          <rect x="294" y="182" width="32" height="54" rx="16" fill="#2A4654" />
          {/* Wooden-louvered classroom windows */}
          {[112, 152, 192, 228, 376, 412, 452, 492].map((wx) => (
            <g key={`sw-${wx}`}>
              <rect x={wx} y="136" width="26" height="28" rx="3" fill="#3B6170" />
              <rect x={wx - 4} y="136" width="4" height="28" fill="#3A7554" />
              <rect x={wx + 26} y="136" width="4" height="28" fill="#3A7554" />
              <rect x={wx - 2} y="163" width="30" height="4" fill="#C45C3E" />
              <rect x={wx} y="190" width="26" height="28" rx="3" fill="#3B6170" />
              <rect x={wx - 4} y="190" width="4" height="28" fill="#3A7554" />
              <rect x={wx + 26} y="190" width="4" height="28" fill="#3A7554" />
              <rect x={wx - 2} y="217" width="30" height="4" fill="#C45C3E" />
            </g>
          ))}

          {/* Low boundary wall & open iron gate */}
          <rect x="0" y="226" width="248" height="22" fill="#F2E2C4" />
          <rect x="372" y="226" width="268" height="22" fill="#F2E2C4" />
          <rect x="0" y="222" width="248" height="5" fill="#C45C3E" />
          <rect x="372" y="222" width="268" height="5" fill="#C45C3E" />
          {/* Gate pillars */}
          <rect x="246" y="206" width="16" height="44" fill="#FFF3D6" />
          <rect x="242" y="200" width="24" height="7" fill="#B54B30" />
          <rect x="358" y="206" width="16" height="44" fill="#FFF3D6" />
          <rect x="354" y="200" width="24" height="7" fill="#B54B30" />

          {/* Sunny playground grass */}
          <rect y="246" width="640" height="114" fill="url(#esc-field)" />
          {/* Curved entrance dirt/brick path */}
          <path d="M262 246H358L398 360H222Z" fill="#E3C8A2" />

          {/* Simple football goal post on left playground */}
          <g stroke="#FFFFFF" strokeWidth="4" fill="none" opacity="0.92">
            <path d="M62 296V250H136V296" />
          </g>
          <path d="M62 250L48 296M136 250L122 296M52 272H132M56 286H126" stroke="#FFFFFF" strokeWidth="1" opacity="0.45" />
          {/* Small soccer ball */}
          <circle cx="154" cy="306" r="8" fill="#FFFDF8" stroke="#2D3E4E" strokeWidth="1.8" />

          {/* Trees framing school */}
          <g>
            <rect x="32" y="160" width="16" height="82" fill="#5D3E28" />
            <circle cx="40" cy="140" r="46" fill="#2E6B38" />
            <circle cx="62" cy="152" r="34" fill="#468C48" />
            <circle cx="24" cy="152" r="30" fill="#539E52" />
          </g>
          <g>
            <rect x="572" y="162" width="18" height="84" fill="#5D3E28" />
            <circle cx="580" cy="142" r="50" fill="#2E6B38" />
            <circle cx="550" cy="156" r="34" fill="#4B944B" />
            <circle cx="606" cy="156" r="36" fill="#5AA656" />
          </g>

          {/* Uniformed school students with backpacks */}
          <g transform="translate(284, 268)">
            <ellipse cx="0" cy="54" rx="12" ry="4" fill="#8C7354" opacity="0.38" />
            <rect x="-9" y="14" width="8" height="19" rx="3" fill="#D95D43" />
            <path d="M-4 34L-6 52M4 34L6 52" stroke="#263B54" strokeWidth="4" strokeLinecap="round" />
            <path d="M-7 15L7 15L8 34H-7Z" fill="#FFFDF8" />
            <circle cx="0" cy="7" r="6.8" fill="#8C593C" />
            <path d="M-6 5C-5 -1 6 -1 7 6Z" fill="#1E1818" />
          </g>
          <g transform="translate(328, 274)">
            <ellipse cx="0" cy="50" rx="11" ry="3.8" fill="#8C7354" opacity="0.38" />
            <rect x="3" y="14" width="8" height="18" rx="3" fill="#2C8288" />
            <path d="M-4 32L-6 48M4 32L6 48" stroke="#2B4C73" strokeWidth="4" strokeLinecap="round" />
            <path d="M-7 14L7 14L8 32H-7Z" fill="#FFFDF8" />
            <circle cx="0" cy="6.5" r="6.5" fill="#9A6444" />
            <path d="M-6 5C-5 -1 6 -1 6 5Z" fill="#1E1818" />
          </g>
        </svg>
      );

    case 'education_coaching_classroom':
    default:
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="eco-wall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F8F1E4" />
              <stop offset="100%" stopColor="#EADCCB" />
            </linearGradient>
            <linearGradient id="eco-board" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#265446" />
              <stop offset="100%" stopColor="#1B3F35" />
            </linearGradient>
          </defs>
          {/* Warm classroom wall & tiled floor */}
          <rect width="640" height="360" fill="url(#eco-wall)" />
          <rect y="236" width="640" height="124" fill="#D4C2AE" />
          <rect y="232" width="640" height="7" fill="#B59B82" />
          {/* Ceiling fan */}
          <line x1="340" y1="0" x2="340" y2="30" stroke="#4D5D66" strokeWidth="4" />
          <ellipse cx="340" cy="34" rx="18" ry="6" fill="#3D4C54" />
          <path d="M236 36Q288 30 326 35Q288 42 236 36Z" fill="#5D6F78" />
          <path d="M444 36Q392 30 354 35Q392 42 444 36Z" fill="#5D6F78" />

          {/* Sunlit barred window showing green neem leaves outside */}
          <g>
            <rect x="468" y="64" width="132" height="126" rx="4" fill="#BFE4F5" />
            <circle cx="534" cy="112" r="46" fill="#599B53" opacity="0.88" />
            <circle cx="496" cy="138" r="34" fill="#468542" opacity="0.9" />
            <circle cx="578" cy="146" r="38" fill="#6BB55E" opacity="0.85" />
            {/* Window frame & safety grille */}
            <rect x="468" y="64" width="132" height="126" rx="4" fill="none" stroke="#8C5F3B" strokeWidth="9" />
            {[494, 520, 546, 572].map((gx) => (
              <line key={gx} x1={gx} y1="68" x2={gx} y2="186" stroke="#4A5A63" strokeWidth="2.5" opacity="0.6" />
            ))}
            <line x1="472" y1="126" x2="596" y2="126" stroke="#8C5F3B" strokeWidth="6" />
            {/* Potted plant on window sill */}
            <rect x="460" y="188" width="148" height="10" rx="2" fill="#9E6E47" />
            <path d="M562 188L568 164H590L596 188Z" fill="#C96F4A" />
            <path d="M578 164C562 146 566 130 578 124C590 132 592 148 578 164Z" fill="#3E7D44" />
            <path d="M574 162C554 152 552 138 564 134" fill="#5BA65B" />
          </g>

          {/* Green chalkboard with abstract geometry/graph chalk lines (ZERO text) */}
          <rect x="52" y="64" width="328" height="142" rx="4" fill="url(#eco-board)" stroke="#8C5F3B" strokeWidth="10" />
          <rect x="58" y="202" width="316" height="8" rx="2" fill="#9E6E47" />
          <g stroke="#E6F0E8" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.82">
            {/* Clean triangle diagram */}
            <polygon points="94,166 154,166 124,108" />
            {/* Simple coordinate curve */}
            <path d="M196 170V104M196 170H286" />
            <path d="M202 162Q232 148 252 126T282 108" stroke="#F7D87C" />
            {/* Chalk bullet strokes */}
            <line x1="306" y1="112" x2="352" y2="112" opacity="0.7" />
            <line x1="306" y1="130" x2="342" y2="130" opacity="0.65" />
            <line x1="306" y1="148" x2="356" y2="148" opacity="0.7" />
            <line x1="306" y1="166" x2="334" y2="166" opacity="0.55" />
          </g>
          {/* Round wall clock above board edge */}
          <circle cx="418" cy="86" r="18" fill="#FFFDF8" stroke="#3B5B7D" strokeWidth="3.5" />
          <line x1="418" y1="86" x2="418" y2="75" stroke="#2D3E4E" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="418" y1="86" x2="427" y2="88" stroke="#2D3E4E" strokeWidth="2.2" strokeLinecap="round" />

          {/* Warm standing teacher gesturing toward chalkboard */}
          <g transform="translate(384, 152)">
            <ellipse cx="0" cy="108" rx="22" ry="6" fill="#9E8670" opacity="0.45" />
            <path d="M-8 62L-10 106M8 62L10 106" stroke="#2C3E4D" strokeWidth="7" strokeLinecap="round" />
            <path d="M-16 26C-16 18 16 18 16 26L20 68H-18Z" fill="#3B6B9E" />
            {/* Gesturing arm toward board */}
            <path d="M-14 28L-44 8" stroke="#3B6B9E" strokeWidth="8" strokeLinecap="round" />
            <circle cx="-46" cy="7" r="4.5" fill="#9A6444" />
            <circle cx="0" cy="8" r="12" fill="#9A6444" />
            <path d="M-12 6C-11 -6 11 -6 12 6C8 2 -6 2 -12 6Z" fill="#231B18" />
          </g>

          {/* Teacher's wooden desk */}
          <rect x="424" y="218" width="102" height="10" rx="2" fill="#8C5938" />
          <rect x="434" y="228" width="82" height="46" fill="#A66D46" />
          <rect x="444" y="206" width="32" height="12" rx="2" fill="#FFFDF8" />
          <rect x="444" y="200" width="26" height="6" rx="1" fill="#C95944" />

          {/* Foreground student benches with attentive learners & open notebooks */}
          {/* Left bench row */}
          <g>
            {/* Student 1 */}
            <g transform="translate(116, 206)">
              <path d="M-16 32C-16 22 16 22 16 32L18 76H-18Z" fill="#D9744E" />
              <circle cx="0" cy="12" r="12" fill="#8C593C" />
              <path d="M-12 12C-12 -1 12 -1 12 12C12 18 10 22 8 24H-8C-10 22 -12 18 -12 12Z" fill="#221917" />
            </g>
            {/* Student 2 */}
            <g transform="translate(214, 210)">
              <path d="M-16 30C-16 20 16 20 16 30L18 74H-18Z" fill="#2C8288" />
              <circle cx="0" cy="11" r="11.5" fill="#9A6444" />
              <path d="M-11 10C-11 -2 11 -2 11 10C10 17 8 20 6 22H-6C-8 20 -10 17 -11 10Z" fill="#231B18" />
            </g>
            {/* Student 3 */}
            <g transform="translate(316, 208)">
              <path d="M-16 32C-16 22 16 22 16 32L18 76H-18Z" fill="#5D8753" />
              <circle cx="0" cy="12" r="12" fill="#8E5A3E" />
              <path d="M-12 11C-12 -1 12 -1 12 11C12 18 9 22 7 24H-7C-9 22 -12 18 -12 11Z" fill="#1F1917" />
            </g>
            {/* Long wooden study desk across foreground */}
            <rect x="34" y="276" width="388" height="16" rx="3" fill="#9A633E" />
            <rect x="44" y="292" width="368" height="68" fill="#7D4C2D" />
            {/* Open notebooks & pens on desk */}
            <polygon points="82,276 146,276 154,264 90,264" fill="#FFFDF8" />
            <polygon points="184,276 246,276 254,264 192,264" fill="#FFFDF8" />
            <polygon points="288,276 348,276 356,264 296,264" fill="#FFFDF8" />
            <line x1="118" y1="264" x2="114" y2="276" stroke="#C9B9A2" strokeWidth="2" />
            <line x1="218" y1="264" x2="214" y2="276" stroke="#C9B9A2" strokeWidth="2" />
            <line x1="322" y1="264" x2="318" y2="276" stroke="#C9B9A2" strokeWidth="2" />
          </g>
        </svg>
      );
  }
};
