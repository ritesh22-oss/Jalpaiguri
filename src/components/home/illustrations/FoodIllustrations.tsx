import React from 'react';

export type FoodIllustrationId =
  | 'food_morning_coffee_croissant'
  | 'food_clay_chai_singara'
  | 'food_bakery_pastries'
  | 'food_bengali_breakfast_luchi'
  | 'food_biryani_handi'
  | 'food_bengali_lunch_thali'
  | 'food_dhaba_tandoor'
  | 'food_evening_cafe_adda'
  | 'food_momos_chutney'
  | 'food_bengali_sweets'
  | 'food_street_snacks_roll'
  | 'food_night_dinner_lantern';

export const FOOD_ILLUSTRATION_IDS: FoodIllustrationId[] = [
  'food_morning_coffee_croissant',
  'food_clay_chai_singara',
  'food_bakery_pastries',
  'food_bengali_breakfast_luchi',
  'food_biryani_handi',
  'food_bengali_lunch_thali',
  'food_dhaba_tandoor',
  'food_evening_cafe_adda',
  'food_momos_chutney',
  'food_bengali_sweets',
  'food_street_snacks_roll',
  'food_night_dinner_lantern'
];

/**
 * 12 semi-realistic small-town Jalpaiguri editorial 16:9 SVG scenes for Food & Cafés.
 * Warm orange, cream, brown, forest green, and terracotta compositions with layered depth.
 * Zero embedded text elements, zero external URLs, zero metallic white glare.
 */
export const FoodIllustrationSvg: React.FC<{ id: FoodIllustrationId; className?: string }> = ({
  id,
  className = 'w-full h-full'
}) => {
  switch (id) {
    case 'food_morning_coffee_croissant':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fmc-wall" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE7C8" />
              <stop offset="60%" stopColor="#F2C89C" />
              <stop offset="100%" stopColor="#DF9D72" />
            </linearGradient>
            <linearGradient id="fmc-table" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#855236" />
              <stop offset="100%" stopColor="#4F2E1C" />
            </linearGradient>
            <linearGradient id="fmc-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9ED4EC" />
              <stop offset="100%" stopColor="#FFF0CF" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fmc-wall)" />
          {/* Sunlit wooden café window showing green street trees outside */}
          <rect x="44" y="28" width="266" height="196" rx="6" fill="url(#fmc-sky)" />
          <circle cx="96" cy="146" r="64" fill="#4E8A49" opacity="0.88" />
          <circle cx="176" cy="168" r="56" fill="#3B723A" opacity="0.82" />
          <circle cx="258" cy="138" r="52" fill="#63A659" opacity="0.85" />
          <rect x="44" y="28" width="266" height="196" rx="6" fill="none" stroke="#6E442A" strokeWidth="10" />
          <line x1="176" y1="28" x2="176" y2="224" stroke="#6E442A" strokeWidth="7" />
          <line x1="44" y1="126" x2="310" y2="126" stroke="#6E442A" strokeWidth="6" />
          {/* Café brick wainscot accent & wooden menu shelf (no text) */}
          <rect x="356" y="72" width="114" height="84" rx="4" fill="#36424A" stroke="#7A4C30" strokeWidth="6" />
          <line x1="376" y1="98" x2="450" y2="98" stroke="#EEDBC2" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
          <line x1="376" y1="116" x2="438" y2="116" stroke="#EEDBC2" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
          <line x1="376" y1="134" x2="444" y2="134" stroke="#F0A545" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
          {/* Hanging wicker pendant lamp */}
          <line x1="538" y1="0" x2="538" y2="68" stroke="#4D2E1E" strokeWidth="3.5" />
          <path d="M492 106C492 66 584 66 584 106Z" fill="#B67C46" />
          <path d="M500 94H576M508 82H568" stroke="#7A4E28" strokeWidth="2.5" opacity="0.65" />
          <circle cx="538" cy="110" r="11" fill="#FFE6A3" />
          <ellipse cx="538" cy="146" rx="84" ry="52" fill="#FFE7AE" opacity="0.22" />
          {/* Potted monstera plant on left window sill */}
          <rect x="34" y="218" width="286" height="10" rx="2" fill="#6E442A" />
          <path d="M62 218L70 182H106L114 218Z" fill="#C96A44" />
          <path d="M88 184C60 156 54 128 76 116C92 128 96 154 88 184Z" fill="#3C7A42" />
          <path d="M90 184C98 148 122 126 138 134C132 158 112 176 90 184Z" fill="#599E54" />
          <path d="M84 182C76 146 88 112 106 104C112 132 102 162 84 182Z" fill="#2E6334" />
          {/* Teak wooden café table with grain lines & sunlight shafts */}
          <rect y="232" width="640" height="128" fill="url(#fmc-table)" />
          <rect y="232" width="640" height="7" fill="#A66D48" opacity="0.7" />
          <path d="M0 264H640M0 302H640M0 338H640" stroke="#5A3622" strokeWidth="1.5" opacity="0.4" />
          <polygon points="40,232 230,232 136,360 -20,360" fill="#FFD9A8" opacity="0.16" />
          {/* Flaky croissant & toasted sourdough on stoneware plate */}
          <ellipse cx="428" cy="306" rx="126" ry="26" fill="#2E1A10" opacity="0.44" />
          <ellipse cx="424" cy="296" rx="120" ry="23" fill="#EAE0D1" />
          <ellipse cx="424" cy="292" rx="100" ry="17" fill="#FFFDF8" />
          <path d="M352 288C346 254 380 226 424 228C468 230 500 256 494 288C474 286 460 274 424 274C388 274 374 286 352 288Z" fill="#D57D27" />
          <path d="M366 284C364 256 392 236 424 236C456 236 482 256 480 284" fill="#F0A545" />
          <path d="M394 235C388 252 388 268 392 278M424 231C420 248 420 264 424 274M452 235C458 252 458 268 454 278" stroke="#A85716" strokeWidth="3.8" strokeLinecap="round" fill="none" />
          {/* Butter knife resting on plate edge */}
          <path d="M488 308L546 290" stroke="#CBD5DC" strokeWidth="5" strokeLinecap="round" />
          <path d="M524 297L552 288" stroke="#7A4C30" strokeWidth="6" strokeLinecap="round" />
          {/* Ceramic latte cup, saucer, spoon & steam */}
          <ellipse cx="222" cy="306" rx="94" ry="21" fill="#2E1A10" opacity="0.46" />
          <ellipse cx="218" cy="296" rx="90" ry="19" fill="#E6D5C0" />
          <ellipse cx="218" cy="291" rx="70" ry="13" fill="#FFFBF4" />
          <path d="M276 226C308 224 314 266 272 272" stroke="#F0E2D0" strokeWidth="14" fill="none" strokeLinecap="round" />
          <path d="M150 206H286L274 274C270 294 166 294 162 274Z" fill="#FFFBF4" />
          <path d="M234 206H286L274 274C268 286 244 290 228 290Z" fill="#E5D5C0" opacity="0.55" />
          <ellipse cx="218" cy="206" rx="68" ry="17" fill="#6F4126" />
          <ellipse cx="218" cy="206" rx="62" ry="14" fill="#99613B" />
          <path d="M218 212C204 203 202 195 210 195C215 195 218 199 218 199C218 199 221 195 226 195C234 195 232 203 218 212Z" fill="#FFF8EB" opacity="0.92" />
          <path d="M196 184C186 164 204 148 196 128M224 180C214 154 234 138 224 112M250 184C242 164 258 150 250 132" stroke="#FFF9EE" strokeWidth="4.5" strokeLinecap="round" fill="none" opacity="0.72" />
          {/* Coffee beans & sugar jar */}
          <ellipse cx="108" cy="316" rx="10" ry="6" transform="rotate(-18 108 316)" fill="#4A2717" />
          <ellipse cx="132" cy="328" rx="8.5" ry="5" transform="rotate(24 132 328)" fill="#5C321E" />
          <path d="M542 224H598C598 252 584 260 570 260C556 260 542 252 542 224Z" fill="#EFE4D6" />
          <path d="M546 224C548 208 592 208 594 224Z" fill="#C96A44" />
        </svg>
      );

    case 'food_clay_chai_singara':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fcs-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE2B8" />
              <stop offset="58%" stopColor="#F3B87A" />
              <stop offset="100%" stopColor="#D97E4C" />
            </linearGradient>
            <linearGradient id="fcs-wood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#724429" />
              <stop offset="100%" stopColor="#422515" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fcs-sky)" />
          <circle cx="516" cy="84" r="52" fill="#FFF3D1" opacity="0.78" />
          {/* Roadside North Bengal greenery & tea stall corrugated awning */}
          <path d="M0 198Q96 146 210 180T436 168Q540 148 640 182V238H0Z" fill="#4E7C44" opacity="0.65" />
          <polygon points="0,0 640,0 640,56 0,88" fill="#5D6B73" />
          {[40, 120, 200, 280, 360, 440, 520, 600].map((cx) => (
            <line key={cx} x1={cx} y1="0" x2={cx - 12} y2="84" stroke="#3F4B52" strokeWidth="4" opacity="0.45" />
          ))}
          {/* Hanging brass kettle & biscuit glass jar on wooden stall shelf */}
          <rect x="20" y="138" width="166" height="10" rx="2" fill="#5A3620" />
          <rect x="44" y="92" width="44" height="46" rx="6" fill="#E3EFF2" opacity="0.78" stroke="#6E828C" strokeWidth="2" />
          {[104, 114, 124].map((by) => (
            <rect key={by} x="50" y={by} width="32" height="7" rx="2" fill="#D59A54" />
          ))}
          <rect x="48" y="86" width="36" height="8" rx="2" fill="#B54B30" />
          {/* Tea kettle pouring/resting right shelf */}
          <path d="M114 138V110H156V138Z" fill="#B0BEC5" />
          <path d="M156 122L172 110" stroke="#90A4AE" strokeWidth="5" strokeLinecap="round" />
          <path d="M114 114Q98 124 114 134" stroke="#5D4037" strokeWidth="4" fill="none" />
          {/* Rustic wooden tea-stall counter */}
          <rect y="228" width="640" height="132" fill="url(#fcs-wood)" />
          <rect y="228" width="640" height="7" fill="#A66D48" opacity="0.75" />
          <rect x="274" y="250" width="324" height="88" rx="14" fill="#BA8E56" opacity="0.42" />
          {/* Clay bhar (kulhad) overflowing with frothy masala chai */}
          <ellipse cx="196" cy="306" rx="74" ry="18" fill="#2A150B" opacity="0.46" />
          <path d="M132 192H260L242 292C236 306 156 306 150 292Z" fill="#C96F46" />
          <path d="M214 192H260L242 292C236 302 214 304 202 302Z" fill="#994726" opacity="0.48" />
          <path d="M140 226Q196 238 252 226M145 256Q196 266 247 256" stroke="#8C3E21" strokeWidth="2.5" fill="none" opacity="0.4" />
          <ellipse cx="196" cy="192" rx="64" ry="16" fill="#E39368" />
          <ellipse cx="196" cy="192" rx="55" ry="12" fill="#B56E3E" />
          <circle cx="176" cy="190" r="6" fill="#F7E4C6" opacity="0.7" />
          <circle cx="214" cy="194" r="5" fill="#F7E4C6" opacity="0.65" />
          <path d="M174 170C164 148 184 134 174 114M204 166C194 140 218 122 204 96M230 172C222 152 238 138 230 118" stroke="#FFF8EB" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.75" />
          {/* Banana-leaf lined plate with crispy triangular singaras & green chutney */}
          <ellipse cx="442" cy="306" rx="146" ry="26" fill="#2A150B" opacity="0.44" />
          <ellipse cx="438" cy="294" rx="138" ry="24" fill="#3B6E3A" />
          <ellipse cx="438" cy="292" rx="124" ry="18" fill="#52914C" />
          <line x1="322" y1="292" x2="554" y2="292" stroke="#366334" strokeWidth="2" opacity="0.6" />
          {/* Singara 1 */}
          <path d="M342 292L398 206L454 292Z" fill="#D57D27" />
          <path d="M398 206L454 292L410 294Z" fill="#B05B15" />
          <path d="M354 282L396 220L408 286Z" fill="#F0A545" opacity="0.58" />
          {/* Singara 2 */}
          <path d="M404 296L458 216L514 296Z" fill="#E38D32" />
          <path d="M458 216L514 296L468 298Z" fill="#BF661A" />
          <path d="M416 286L456 228L466 288Z" fill="#F7BA60" opacity="0.6" />
          {/* Crispy blister details */}
          <circle cx="386" cy="264" r="3" fill="#9E4F12" opacity="0.6" />
          <circle cx="448" cy="266" r="3.2" fill="#9E4F12" opacity="0.55" />
          {/* Mint chutney ceramic bowl */}
          <ellipse cx="536" cy="288" rx="34" ry="10" fill="#1F3A1D" opacity="0.4" />
          <path d="M504 256H568L562 284C558 294 514 294 510 284Z" fill="#F4E7D3" />
          <ellipse cx="536" cy="256" rx="32" ry="9" fill="#529B44" />
        </svg>
      );

    case 'food_bakery_pastries':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fbp-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDF1DF" />
              <stop offset="100%" stopColor="#EAD2B4" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fbp-bg)" />
          {/* Striped bakery awning valance */}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <path key={i} d={`M${i * 64} 0H${i * 64 + 64}V48Q${i * 64 + 32} 66 ${i * 64} 48Z`} fill={i % 2 === 0 ? '#C95E46' : '#FFF7EE'} />
          ))}
          {/* Warm pendant lamps */}
          {[184, 456].map((lx) => (
            <g key={lx}>
              <line x1={lx} y1="48" x2={lx} y2="94" stroke="#5C3A24" strokeWidth="3" />
              <path d={`M${lx - 24} 112C${lx - 24} 90 ${lx + 24} 90 ${lx + 24} 112Z`} fill="#3E281C" />
              <circle cx={lx} cy="116" r="10" fill="#FFE6A3" />
            </g>
          ))}
          {/* Wooden display counter */}
          <rect x="44" y="168" width="552" height="192" rx="8" fill="#8C5A38" />
          <rect x="44" y="168" width="552" height="10" fill="#B57E54" />
          <rect x="64" y="188" width="512" height="132" rx="4" fill="#DDF0F5" opacity="0.48" />
          {/* Tiered shelves inside display */}
          <rect x="64" y="248" width="512" height="8" fill="#6E442A" />
          <rect x="64" y="314" width="512" height="10" fill="#6E442A" />
          {/* Top shelf: Layered celebration cake, fruit pastries & cream rolls */}
          {/* Chocolate truffle cake */}
          <ellipse cx="164" cy="242" rx="64" ry="12" fill="#FFFDF8" />
          <rect x="114" y="198" width="100" height="44" rx="6" fill="#593221" />
          <path d="M114 206Q134 220 154 206T194 206T214 206V194H114Z" fill="#FFF5E6" />
          <circle cx="138" cy="192" r="7" fill="#D94545" />
          <circle cx="164" cy="190" r="8" fill="#D94545" />
          <circle cx="190" cy="192" r="7" fill="#D94545" />
          {/* Strawberry & pineapple pastries */}
          <g transform="translate(278, 200)">
            <rect x="0" y="16" width="66" height="30" rx="4" fill="#F2C88B" />
            <rect x="0" y="26" width="66" height="8" fill="#D95D6E" />
            <path d="M0 16H66L58 6H8Z" fill="#FFF5E6" />
            <circle cx="32" cy="4" r="6" fill="#C93B4B" />
          </g>
          <g transform="translate(362, 202)">
            <rect x="0" y="14" width="66" height="30" rx="4" fill="#F2C88B" />
            <rect x="0" y="24" width="66" height="8" fill="#E8A938" />
            <path d="M0 14H66L58 4H8Z" fill="#FFF8EC" />
            <circle cx="32" cy="2" r="6" fill="#E8A938" />
          </g>
          {/* Cupcakes with swirl frosting */}
          {[472, 524].map((cx, i) => (
            <g key={cx} transform={`translate(${cx}, 206)`}>
              <path d="M-20 18H20L14 42H-14Z" fill="#C96A44" />
              <path d="M-22 18C-22 2 -10 -4 0 -4C10 -4 22 2 22 18Z" fill={i === 0 ? '#F29DAA' : '#FFF7EE'} />
              <circle cx="0" cy="-6" r="5" fill="#C93B4B" />
            </g>
          ))}
          {/* Bottom shelf: Golden bread loaves, buns & flaky cream rolls */}
          <path d="M98 312C96 276 122 262 162 262C202 262 228 276 226 312Z" fill="#D98B38" />
          <path d="M126 266L138 294M156 264L168 294M186 266L196 294" stroke="#A65E1B" strokeWidth="3.5" strokeLinecap="round" />
          {[286, 336, 386].map((bx) => (
            <path key={bx} d={`M${bx - 24} 312C${bx - 24} 280 ${bx + 24} 280 ${bx + 24} 312Z`} fill="#E39A44" />
          ))}
          <g transform="translate(466, 286)">
            <polygon points="0,24 88,6 92,24 4,30" fill="#E8A84E" />
            <ellipse cx="90" cy="15" rx="7" ry="9" fill="#FFFDF8" />
          </g>
          {/* Subtle glass reflection streak */}
          <polygon points="100,188 158,188 118,314 68,314" fill="#FFFFFF" opacity="0.16" />
        </svg>
      );

    case 'food_bengali_breakfast_luchi':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fbl-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF0CF" />
              <stop offset="100%" stopColor="#F2C894" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fbl-bg)" />
          {/* Sunlit veranda railing & green courtyard trees */}
          <rect y="148" width="640" height="12" fill="#8C5938" />
          {[60, 140, 220, 300, 380, 460, 540].map((rx) => (
            <rect key={rx} x={rx} y="0" width="8" height="148" fill="#A66D46" opacity="0.32" />
          ))}
          <circle cx="524" cy="68" r="78" fill="#5A9A52" opacity="0.35" />
          {/* Wooden table & woven bamboo mat */}
          <rect y="180" width="640" height="180" fill="#7D4E32" />
          <rect y="180" width="640" height="7" fill="#A87049" opacity="0.7" />
          <rect x="66" y="206" width="508" height="132" rx="18" fill="#C9A066" opacity="0.52" />
          {/* Brass/kansa thali with puffed golden luchis */}
          <ellipse cx="268" cy="284" rx="146" ry="44" fill="#3B2314" opacity="0.45" />
          <ellipse cx="264" cy="272" rx="140" ry="40" fill="#C99A44" />
          <ellipse cx="264" cy="270" rx="124" ry="33" fill="#E8BE63" />
          {/* Stack of puffed golden luchis */}
          <ellipse cx="218" cy="272" rx="54" ry="24" fill="#D58A32" />
          <ellipse cx="218" cy="264" rx="52" ry="22" fill="#F0B14B" />
          <ellipse cx="256" cy="258" rx="50" ry="21" fill="#E69E3B" />
          <ellipse cx="256" cy="252" rx="48" ry="19" fill="#FAD07A" />
          <ellipse cx="242" cy="246" rx="34" ry="10" fill="#FFE6A8" opacity="0.6" />
          {/* Aloo dum bowl with coriander garnish */}
          <path d="M300 250H378L370 282C364 294 314 294 308 282Z" fill="#C99A44" />
          <ellipse cx="339" cy="250" rx="39" ry="12" fill="#B84B2A" />
          <circle cx="326" cy="248" r="7" fill="#E39A42" />
          <circle cx="348" cy="251" r="6.5" fill="#E39A42" />
          <circle cx="336" cy="245" r="2.5" fill="#4E9448" />
          <circle cx="352" cy="247" r="2.5" fill="#4E9448" />
          {/* Cholar dal katori */}
          <path d="M416 218H494L486 250C480 260 430 260 424 250Z" fill="#C99A44" />
          <ellipse cx="455" cy="218" rx="39" ry="12" fill="#E3A328" />
          <ellipse cx="446" cy="216" rx="5" ry="3" fill="#FFFDF8" opacity="0.8" />
          {/* Porcelain morning chai cup & saucer */}
          <ellipse cx="520" cy="296" rx="56" ry="16" fill="#3B2314" opacity="0.4" />
          <ellipse cx="516" cy="288" rx="52" ry="14" fill="#EFE4D6" />
          <path d="M478 238H554L546 284C542 294 490 294 486 284Z" fill="#FFFDF8" />
          <ellipse cx="516" cy="238" rx="38" ry="10" fill="#B86B3B" />
          <path d="M506 218C498 202 512 190 506 172M528 216C520 198 534 186 528 168" stroke="#FFF9EE" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.7" />
        </svg>
      );

    case 'food_biryani_handi':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fbh-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4A271E" />
              <stop offset="55%" stopColor="#7A3C2A" />
              <stop offset="100%" stopColor="#3B1E16" />
            </linearGradient>
            <radialGradient id="fbh-glow" cx="0.45" cy="0.32" r="0.58">
              <stop offset="0%" stopColor="#FFE0A3" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#FFE0A3" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fbh-bg)" />
          <rect width="640" height="360" fill="url(#fbh-glow)" />
          {/* Arched restaurant alcove */}
          <path d="M110 236V88C110 24 530 24 530 88V236Z" fill="#5E2D22" opacity="0.72" />
          {/* Teak dining table */}
          <rect y="232" width="640" height="128" fill="#593320" />
          <rect y="232" width="640" height="7" fill="#8C5938" opacity="0.65" />
          {/* Clay biryani handi */}
          <ellipse cx="290" cy="306" rx="146" ry="26" fill="#210F0A" opacity="0.55" />
          <path d="M156 206H424C446 254 412 308 290 308C168 308 134 254 156 206Z" fill="#C2643D" />
          <path d="M290 206H424C444 252 410 306 290 308Z" fill="#8E3F22" opacity="0.42" />
          <path d="M154 242Q290 264 426 242" stroke="#F0B866" strokeWidth="3.5" fill="none" opacity="0.48" />
          {/* Fluffy layered saffron & white basmati rice mound */}
          <ellipse cx="290" cy="206" rx="134" ry="30" fill="#E39368" />
          <path d="M168 206C188 156 392 156 412 206Z" fill="#FFF8E6" />
          <path d="M204 200C226 168 310 166 340 198Z" fill="#F2B84B" opacity="0.88" />
          <path d="M280 206C312 178 370 178 398 204Z" fill="#E89A34" opacity="0.85" />
          {/* Boiled egg half & caramelized onion/mint flecks */}
          <ellipse cx="242" cy="186" rx="18" ry="12" fill="#FFFDF8" />
          <ellipse cx="242" cy="186" rx="9" ry="6" fill="#F0B838" />
          <circle cx="316" cy="182" r="5" fill="#468C48" />
          <circle cx="352" cy="192" r="4" fill="#468C48" />
          <path d="M276 176Q288 170 296 180" stroke="#7A3C1E" strokeWidth="3" fill="none" />
          <path d="M332 174Q346 168 354 178" stroke="#7A3C1E" strokeWidth="3" fill="none" />
          {/* Steam wisps */}
          <path d="M244 150C234 128 254 114 244 92M292 146C282 118 308 102 292 74M342 150C332 128 352 112 342 90" stroke="#FFF3DA" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.6" />
          {/* Raita ceramic bowl */}
          <ellipse cx="508" cy="296" rx="58" ry="16" fill="#210F0A" opacity="0.48" />
          <path d="M456 254H560L550 288C544 300 472 300 466 288Z" fill="#EFE4D6" />
          <ellipse cx="508" cy="254" rx="52" ry="13" fill="#FFFDF8" />
          <circle cx="496" cy="252" r="2.5" fill="#4E9448" />
          <circle cx="520" cy="255" r="2.5" fill="#4E9448" />
          {/* Copper water tumbler */}
          <path d="M78 214H126L120 284C118 292 86 292 84 284Z" fill="#D57D4C" />
          <ellipse cx="102" cy="214" rx="24" ry="6" fill="#F0B184" />
        </svg>
      );

    case 'food_bengali_lunch_thali':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#E8C9A4" />
          <rect y="168" width="640" height="192" fill="#6E442A" />
          <rect y="168" width="640" height="6" fill="#9E6A44" opacity="0.65" />
          {/* Terracotta restaurant arch hint & hanging cane lamp */}
          <path d="M42 168V64C42 20 218 20 218 64V168Z" fill="#C9744E" opacity="0.32" />
          <line x1="518" y1="0" x2="518" y2="62" stroke="#4D2E1E" strokeWidth="3" />
          <path d="M482 94C482 60 554 60 554 94Z" fill="#B67C46" />
          <circle cx="518" cy="96" r="9" fill="#FFE6A3" />
          {/* Banana leaf base */}
          <ellipse cx="320" cy="268" rx="236" ry="74" fill="#2A4D2A" />
          <ellipse cx="320" cy="264" rx="224" ry="66" fill="#468A47" />
          <line x1="106" y1="264" x2="534" y2="264" stroke="#2F6632" strokeWidth="2.5" opacity="0.55" />
          {/* Kansa/steel thali platter */}
          <ellipse cx="320" cy="260" rx="164" ry="52" fill="#B8C2C8" />
          <ellipse cx="320" cy="256" rx="150" ry="44" fill="#E3EAEF" />
          {/* Fluffy white steamed rice dome */}
          <ellipse cx="268" cy="264" rx="64" ry="30" fill="#FFFDF8" />
          <ellipse cx="264" cy="254" rx="44" ry="18" fill="#FFFFFF" />
          {/* Katori bowls: dal, fish curry, green saag */}
          <g transform="translate(378, 224)">
            <ellipse cx="0" cy="14" rx="28" ry="11" fill="#A0ADB5" />
            <ellipse cx="0" cy="10" rx="24" ry="9" fill="#E8B038" />
          </g>
          <g transform="translate(418, 260)">
            <ellipse cx="0" cy="14" rx="30" ry="12" fill="#A0ADB5" />
            <ellipse cx="0" cy="10" rx="26" ry="10" fill="#C4532E" />
            <circle cx="6" cy="10" r="4" fill="#E8A938" />
          </g>
          <g transform="translate(352, 286)">
            <ellipse cx="0" cy="12" rx="26" ry="10" fill="#A0ADB5" />
            <ellipse cx="0" cy="8" rx="22" ry="8" fill="#468A3E" />
          </g>
          {/* Crispy begun bhaja & lime wedge */}
          <ellipse cx="204" cy="236" rx="22" ry="10" fill="#7A3E1E" />
          <ellipse cx="204" cy="234" rx="17" ry="7" fill="#B5652E" />
          <path d="M192 288C192 276 216 276 216 288Z" fill="#9AE054" />
          <path d="M524 214H568L562 276C560 284 532 284 530 276Z" fill="#CBD5DC" />
        </svg>
      );

    case 'food_dhaba_tandoor':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fdt-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B4263" />
              <stop offset="60%" stopColor="#8C4E4C" />
              <stop offset="100%" stopColor="#E68B50" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fdt-sky)" />
          {/* Roadside shade trees silhouette */}
          <path d="M0 198Q110 156 230 186T480 170Q570 156 640 184V238H0Z" fill="#2A3236" opacity="0.72" />
          {/* Festoon string lights overhead */}
          <path d="M0 44Q160 92 320 50T640 48" stroke="#2D2424" strokeWidth="2.5" fill="none" />
          {[76, 156, 236, 316, 396, 476, 556].map((bx) => (
            <g key={bx}>
              <circle cx={bx} cy="64" r="14" fill="#FFD98C" opacity="0.32" />
              <circle cx={bx} cy="64" r="5" fill="#FFF3C4" />
            </g>
          ))}
          {/* Rustic wooden dhaba table */}
          <rect y="226" width="640" height="134" fill="#593522" />
          <rect y="226" width="640" height="6" fill="#8C5938" opacity="0.65" />
          {/* Glowing clay tandoor mouth on left */}
          <ellipse cx="146" cy="240" rx="76" ry="30" fill="#B55A38" />
          <ellipse cx="146" cy="240" rx="58" ry="20" fill="#3B1A10" />
          <ellipse cx="146" cy="244" rx="42" ry="12" fill="#F27D2C" opacity="0.88" />
          <ellipse cx="146" cy="244" rx="22" ry="6" fill="#FFE07D" />
          {/* Platter of blistered naan & charred skewers */}
          <ellipse cx="422" cy="296" rx="146" ry="28" fill="#24120B" opacity="0.48" />
          <ellipse cx="418" cy="286" rx="138" ry="25" fill="#C99A44" />
          <path d="M312 280C328 242 406 230 434 264C444 282 328 296 312 280Z" fill="#F0C778" />
          <circle cx="352" cy="264" r="6" fill="#A65E24" opacity="0.65" />
          <circle cx="388" cy="256" r="5" fill="#A65E24" opacity="0.65" />
          {/* Tikka skewer */}
          <line x1="398" y1="226" x2="528" y2="278" stroke="#CBD5DC" strokeWidth="3.5" />
          {[424, 456, 488].map((sx, i) => (
            <circle key={sx} cx={sx} cy={236 + i * 13} r="13" fill={i % 2 === 0 ? '#D55A2A' : '#E88A38'} />
          ))}
        </svg>
      );

    case 'food_evening_cafe_adda':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fea-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B4D70" />
              <stop offset="56%" stopColor="#D67C5E" />
              <stop offset="100%" stopColor="#F8C88E" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fea-sky)" />
          {/* Small-town two-storey Bengali café building & compound */}
          <rect x="92" y="76" width="388" height="186" fill="#F6E6D0" />
          <rect x="84" y="66" width="404" height="12" fill="#9E4831" />
          {/* Upper floor veranda shuttered windows */}
          {[126, 214, 302, 390].map((wx) => (
            <g key={wx}>
              <rect x={wx} y="96" width="42" height="50" rx="3" fill="#3B5B6E" />
              <rect x={wx + 4} y="100" width="34" height="42" fill="#FFE0A3" opacity="0.55" />
              <rect x={wx - 4} y="96" width="4" height="50" fill="#3D7053" />
              <rect x={wx + 42} y="96" width="4" height="50" fill="#3D7053" />
            </g>
          ))}
          {/* Striped terracotta cafe awning */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <path key={i} d={`M${104 + i * 46} 166H${150 + i * 46}L${150 + i * 46} 198Q${127 + i * 46} 210 ${104 + i * 46} 198Z`} fill={i % 2 === 0 ? '#C9593E' : '#FFF7EE'} />
          ))}
          {/* Warm glowing arched café window & doorway */}
          <path d="M138 262V222C138 208 268 208 268 222V262Z" fill="#FFE2A3" opacity="0.88" />
          <path d="M138 262V222C138 208 268 208 268 222V262Z" fill="none" stroke="#6E442A" strokeWidth="6" />
          <rect x="330" y="210" width="70" height="52" rx="4" fill="#4A3428" />
          <rect x="342" y="218" width="46" height="28" fill="#FFE2A3" opacity="0.72" />
          {/* Pavement & outdoor patio */}
          <rect y="262" width="640" height="98" fill="#8C8078" />
          <rect y="262" width="640" height="7" fill="#B5A69B" />
          {/* Hanging outdoor potted bougainvillea */}
          <circle cx="524" cy="144" r="54" fill="#3B703E" />
          <circle cx="508" cy="134" r="10" fill="#DE5E78" />
          <circle cx="542" cy="148" r="12" fill="#EC788E" />
          <rect x="518" y="182" width="14" height="80" fill="#5D3E28" />
          {/* Outdoor patio bistro table with two steaming coffee mugs */}
          <ellipse cx="220" cy="316" rx="76" ry="12" fill="#3D342E" opacity="0.45" />
          <rect x="214" y="268" width="12" height="48" fill="#2D3742" />
          <ellipse cx="220" cy="268" rx="68" ry="12" fill="#7D4E32" />
          <rect x="184" y="246" width="22" height="20" rx="4" fill="#FFFDF8" />
          <rect x="234" y="246" width="22" height="20" rx="4" fill="#FFFDF8" />
          <path d="M194 242C190 230 198 224 194 214M244 242C240 230 248 224 244 214" stroke="#FFF9EE" strokeWidth="2.8" fill="none" opacity="0.7" />
          {/* Parked bicycle right */}
          <g transform="translate(466, 258)">
            <circle cx="14" cy="26" r="16" fill="none" stroke="#2D3742" strokeWidth="3" />
            <circle cx="64" cy="26" r="16" fill="none" stroke="#2D3742" strokeWidth="3" />
            <path d="M14 26L36 26L50 10L30 10ZM36 26L30 10M50 10L64 26" stroke="#1E6B7B" strokeWidth="3" fill="none" />
          </g>
        </svg>
      );

    case 'food_momos_chutney':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fmm-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E3A4C" />
              <stop offset="60%" stopColor="#3B6B7D" />
              <stop offset="100%" stopColor="#E69B6A" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fmm-sky)" />
          {/* Striped momo stall tarpaulin & hanging warm bulb */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <path key={i} d={`M${i * 80} 0H${i * 80 + 80}V42Q${i * 80 + 40} 58 ${i * 80} 42Z`} fill={i % 2 === 0 ? '#D95D43' : '#FFF4E2'} />
          ))}
          <line x1="320" y1="44" x2="320" y2="86" stroke="#2B1C14" strokeWidth="3" />
          <circle cx="320" cy="92" r="12" fill="#FFE6A3" />
          <circle cx="320" cy="92" r="46" fill="#FFE6A3" opacity="0.2" />
          {/* Wooden stall counter */}
          <rect y="226" width="640" height="134" fill="#6E442A" />
          <rect y="226" width="640" height="6" fill="#A66D48" opacity="0.65" />
          {/* Woven two-tier bamboo steamer basket with pleated steamed momos */}
          <ellipse cx="268" cy="306" rx="146" ry="26" fill="#2A150B" opacity="0.46" />
          <rect x="134" y="232" width="268" height="68" rx="12" fill="#C98E4B" />
          <path d="M134 256H402M134 278H402" stroke="#99642A" strokeWidth="3.5" opacity="0.55" />
          <ellipse cx="268" cy="232" rx="134" ry="28" fill="#E3AD66" />
          <ellipse cx="268" cy="232" rx="120" ry="22" fill="#593B22" />
          {/* Steamed pleated momos */}
          {[[216, 224], [268, 214], [322, 226], [244, 240], [296, 242]].map(([mx, my]) => (
            <g key={`${mx}-${my}`} transform={`translate(${mx}, ${my})`}>
              <ellipse cx="0" cy="4" rx="28" ry="15" fill="#EDE0CC" />
              <path d="M-24 2C-22 -14 22 -14 24 2C12 10 -12 10 -24 2Z" fill="#FFFDF8" />
              <path d="M-12 -8Q-6 2 0 -2M0 -10Q6 0 12 -2" stroke="#D9C8B0" strokeWidth="2" fill="none" />
            </g>
          ))}
          {/* Steam plumes */}
          <path d="M220 184C210 162 230 146 220 122M268 178C258 152 284 134 268 106M316 184C306 160 326 144 316 120" stroke="#FFF9EE" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.65" />
          {/* Fiery red chili-tomato chutney bowl */}
          <ellipse cx="486" cy="298" rx="58" ry="15" fill="#2A150B" opacity="0.44" />
          <path d="M432 252H540L530 288C524 300 448 300 442 288Z" fill="#FFFDF8" />
          <ellipse cx="486" cy="252" rx="54" ry="13" fill="#D93B2B" />
          <ellipse cx="476" cy="250" rx="20" ry="5" fill="#F26B54" opacity="0.6" />
          {/* Clear soup bowl behind */}
          <path d="M466 208H552L546 236C542 244 476 244 472 236Z" fill="#EFE4D6" />
          <ellipse cx="509" cy="208" rx="43" ry="10" fill="#E6C27C" />
          <circle cx="502" cy="208" r="2.5" fill="#468C48" />
          <circle cx="518" cy="206" r="2.5" fill="#468C48" />
        </svg>
      );

    case 'food_bengali_sweets':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#FCE9CE" />
          {/* Festive marigold garland across mishti dokan backdrop */}
          <path d="M0 32Q160 92 320 32Q480 92 640 32" stroke="#E89A24" strokeWidth="14" strokeDasharray="1 18" strokeLinecap="round" fill="none" />
          <rect y="182" width="640" height="178" fill="#8C5A38" />
          <rect y="182" width="640" height="8" fill="#C99A44" />
          {/* Brass bowl of glossy white rosogolla in syrup */}
          <ellipse cx="192" cy="288" rx="112" ry="26" fill="#3B2314" opacity="0.45" />
          <path d="M90 218H294L276 278C268 296 116 296 108 278Z" fill="#D9A844" />
          <ellipse cx="192" cy="218" rx="102" ry="22" fill="#F2E2C2" />
          {[[148, 212], [192, 206], [236, 214], [170, 224], [216, 224]].map(([rx, ry]) => (
            <g key={`${rx}-${ry}`}>
              <circle cx={rx} cy={ry} r="22" fill="#FFFDF8" />
              <circle cx={rx - 6} cy={ry - 6} r="7" fill="#FFFFFF" opacity="0.85" />
            </g>
          ))}
          {/* Silver-lined tray of diamond sandesh, golden pantua & laddus */}
          <ellipse cx="456" cy="296" rx="136" ry="26" fill="#3B2314" opacity="0.44" />
          <ellipse cx="452" cy="284" rx="132" ry="24" fill="#CBD5DC" />
          {/* Golden pantua / gulab jamun */}
          {[[378, 272], [412, 258], [446, 274]].map(([gx, gy]) => (
            <circle key={`${gx}-${gy}`} cx={gx} cy={gy} r="20" fill="#8C3E1E" />
          ))}
          {/* Diamond sandesh with pistachio flecks */}
          <polygon points="468,266 502,248 536,266 502,284" fill="#F5E4C3" />
          <circle cx="502" cy="266" r="3" fill="#468C48" />
          {/* Bright saffron laddus */}
          <circle cx="518" cy="236" r="18" fill="#F2A324" />
          <circle cx="548" cy="264" r="18" fill="#E88B1C" />
        </svg>
      );

    case 'food_street_snacks_roll':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fsr-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2B425E" />
              <stop offset="65%" stopColor="#C96B52" />
              <stop offset="100%" stopColor="#F5C489" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fsr-sky)" />
          {/* Striped stall canopy & warm hanging light */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <path key={i} d={`M${i * 80} 0H${i * 80 + 80}V38Q${i * 80 + 40} 54 ${i * 80} 38Z`} fill={i % 2 === 0 ? '#E8A938' : '#FFF7EE'} />
          ))}
          <rect y="220" width="640" height="140" fill="#5D3A24" />
          <rect y="220" width="640" height="6" fill="#9E6A44" opacity="0.65" />
          {/* Paper-wrapped flaky Kolkata egg/kathi roll sliced diagonally */}
          <ellipse cx="268" cy="304" rx="154" ry="26" fill="#2A150B" opacity="0.45" />
          <g transform="translate(128, 224) rotate(-8)">
            {/* Flaky golden paratha cylinder */}
            <rect x="0" y="0" width="234" height="68" rx="34" fill="#D5822E" />
            <path d="M18 14H158M26 36H150M22 54H164" stroke="#9E5216" strokeWidth="3.5" strokeLinecap="round" opacity="0.55" />
            {/* Crisp paper sleeve */}
            <rect x="0" y="-2" width="128" height="72" rx="14" fill="#FFFDF8" />
            <path d="M22 -2L14 70M52 -2L44 70" stroke="#D95D43" strokeWidth="3" opacity="0.4" />
            {/* Open diagonal filling: onions, cucumber & green chutney */}
            <ellipse cx="222" cy="34" rx="22" ry="30" fill="#4E2B18" />
            <circle cx="216" cy="24" r="9" fill="#E8909C" />
            <circle cx="226" cy="42" r="8" fill="#6BB55E" />
            <circle cx="214" cy="44" r="6" fill="#F2C84B" />
          </g>
          {/* Fuchka plate & tamarind water bowl */}
          <ellipse cx="486" cy="296" rx="88" ry="18" fill="#2A150B" opacity="0.4" />
          <ellipse cx="482" cy="288" rx="82" ry="16" fill="#3B6E3A" />
          {[[448, 266], [486, 258], [520, 268], [468, 280], [504, 280]].map(([fx, fy]) => (
            <circle key={`${fx}-${fy}`} cx={fx} cy={fy} r="17" fill="#D98B38" />
          ))}
        </svg>
      );

    case 'food_night_dinner_lantern':
    default:
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fnd-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1B2A42" />
              <stop offset="65%" stopColor="#3B3A5E" />
              <stop offset="100%" stopColor="#6E4E5E" />
            </linearGradient>
            <radialGradient id="fnd-glow" cx="0.5" cy="0.32" r="0.48">
              <stop offset="0%" stopColor="#FFE299" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#FFE299" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="640" height="360" fill="url(#fnd-sky)" />
          <rect width="640" height="360" fill="url(#fnd-glow)" />
          {/* Quiet stars & jasmine-draped veranda arch */}
          {[[86, 46], [142, 82], [516, 48], [568, 92], [442, 62]].map(([sx, sy]) => (
            <circle key={`${sx}-${sy}`} cx={sx} cy={sy} r="2.2" fill="#FFF7D6" opacity="0.85" />
          ))}
          <path d="M168 236V102C168 38 472 38 472 102V236Z" fill="#7D3E2E" opacity="0.62" />
          {/* Hanging brass veranda lantern */}
          <line x1="320" y1="0" x2="320" y2="66" stroke="#2D1E16" strokeWidth="3.5" />
          <path d="M294 98L320 66L346 98L338 144H302Z" fill="#C99A44" />
          <rect x="308" y="96" width="24" height="36" rx="4" fill="#FFE6A3" />
          {/* Dinner table with covered curry handi, woven roti basket & carafe */}
          <rect y="232" width="640" height="128" fill="#4F2E1E" />
          <rect y="232" width="640" height="6" fill="#8C5938" opacity="0.65" />
          {/* Curry handi */}
          <ellipse cx="268" cy="296" rx="92" ry="20" fill="#210F0A" opacity="0.52" />
          <path d="M190 242H346L334 288C326 300 210 300 202 288Z" fill="#C9643E" />
          <ellipse cx="268" cy="242" rx="78" ry="15" fill="#E39368" />
          <path d="M194 240C208 214 328 214 342 240Z" fill="#C99A44" />
          <circle cx="268" cy="214" r="7" fill="#A67428" />
          {/* Woven roti basket */}
          <ellipse cx="436" cy="294" rx="68" ry="16" fill="#210F0A" opacity="0.46" />
          <path d="M376 262H496L486 290H386Z" fill="#C98E4B" />
          <ellipse cx="436" cy="256" rx="50" ry="15" fill="#F0C778" />
          {/* Glass water carafe */}
          <path d="M108 206H134L144 278C144 286 98 286 98 278Z" fill="#CBE8F5" opacity="0.65" />
        </svg>
      );
  }
};
