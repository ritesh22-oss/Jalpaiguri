import React from 'react';

export type CategoryIllustrationId =
  | 'krishi_paddy_sunrise'
  | 'krishi_tea_garden'
  | 'krishi_harvest_basket'
  | 'lost_found_wallet_keys'
  | 'lost_found_bag_phone'
  | 'jobs_work_desk'
  | 'jobs_briefcase_office'
  | 'transport_bus_highway'
  | 'transport_toto_avenue'
  | 'medical_pharmacy_shelves'
  | 'medical_consultation_desk'
  | 'government_service_desk'
  | 'government_civic_hall'
  | 'government_certificate'
  | 'scholarships_study_desk'
  | 'civic_street_lights'
  | 'civic_road_care'
  | 'workers_workbench'
  | 'workers_toolbox'
  | 'shops_local_storefront'
  | 'shops_market_shelves'
  | 'vehicle_repair_garage'
  | 'rentals_sunny_room'
  | 'pets_planted_aquarium'
  | 'banks_portico'
  | 'courier_parcels'
  | 'community_park_adda'
  | 'events_marigold_lanterns';

/**
 * 27 semi-realistic small-town North Bengal (Jalpaiguri) editorial 16:9 SVG scenes
 * for non-food, non-education MYJPG categories.
 * Colorful, layered depth, recognizable local vehicles/buildings/objects.
 * Zero embedded text elements, zero external URLs, zero base64 rasters.
 */
export const CategoryIllustrationSvg: React.FC<{ id: CategoryIllustrationId; className?: string }> = ({
  id,
  className = 'w-full h-full'
}) => {
  switch (id) {
    /* ── KRISHI (3) ─────────────────────────────────────────────── */
    case 'krishi_paddy_sunrise':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="kps-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE2AE" />
              <stop offset="56%" stopColor="#F7C77C" />
              <stop offset="100%" stopColor="#DCE8B0" />
            </linearGradient>
            <linearGradient id="kps-field" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6DB54C" />
              <stop offset="100%" stopColor="#326E2B" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#kps-sky)" />
          <circle cx="478" cy="108" r="50" fill="#FFF7D6" opacity="0.92" />
          <circle cx="478" cy="108" r="88" fill="#FFF2B8" opacity="0.28" />
          {/* Distant Dooars foothills & North Bengal treeline */}
          <path d="M0 174Q160 116 330 160T640 138V218H0Z" fill="#7CA872" opacity="0.48" />
          <path d="M0 198Q90 164 190 184T420 176Q530 158 640 184V228H0Z" fill="#3E7340" opacity="0.72" />
          {/* Small tin-roof Bengal farmhouse nestled in banana grove */}
          <g transform="translate(88, 166)">
            <rect x="0" y="18" width="56" height="30" fill="#F2E2C4" />
            <polygon points="-8,20 28,2 64,20" fill="#8C5A38" />
            <rect x="20" y="28" width="14" height="20" fill="#593A24" />
            <rect x="6" y="26" width="10" height="10" fill="#3B6170" />
          </g>
          {/* Layered paddy fields & raised mud bunds (ail) */}
          <path d="M0 214Q180 188 380 212T640 198V360H0Z" fill="url(#kps-field)" />
          <path d="M0 264Q200 236 420 260T640 246V360H0Z" fill="#4E943C" />
          <path d="M0 308Q220 284 440 310T640 296V360H0Z" fill="#2F6A28" />
          <path d="M120 216L40 360M360 214L448 360" stroke="#9C7846" strokeWidth="7" opacity="0.55" />
          {[242, 274, 304, 336].map((y, idx) => (
            <path key={y} d={`M-10 ${y}Q220 ${y - 20} 440 ${y + 4}T650 ${y - 8}`} stroke={idx % 2 === 0 ? '#97CF6A' : '#80BA54'} strokeWidth="3.5" fill="none" opacity="0.65" />
          ))}
          {/* Farmer with bamboo hat (tupi) carrying paddy bundle */}
          <g transform="translate(248, 174)">
            <ellipse cx="0" cy="82" rx="34" ry="8" fill="#1F451A" opacity="0.34" />
            <path d="M-12 38L-19 78H20L12 38Z" fill="#2B5232" />
            <path d="M-14 26C-6 18 14 20 18 32L24 54L12 56L4 36L-12 40Z" fill="#F2EDE0" />
            <circle cx="0" cy="18" r="10" fill="#8E5B3A" />
            <path d="M-28 16L0 -2L28 16Z" fill="#D9A85B" />
            <path d="M-28 16H28" stroke="#9C6E2E" strokeWidth="3" />
          </g>
          {/* Second farmer right */}
          <g transform="translate(454, 198) scale(0.8)">
            <path d="M-10 34L-18 68H18L10 34Z" fill="#3B6E4C" />
            <path d="M-12 24C-4 18 12 20 16 30L20 50L10 52L2 34L-10 38Z" fill="#E69A52" />
            <circle cx="0" cy="16" r="9" fill="#7D4E32" />
            <path d="M-24 14L0 -2L24 14Z" fill="#E6BB6C" />
          </g>
          {/* Golden paddy stalks foreground */}
          <g stroke="#F2CA58" strokeWidth="4" strokeLinecap="round" fill="none">
            <path d="M36 360Q34 304 68 276M56 360Q64 300 102 272" />
            <path d="M582 360Q576 306 544 280M602 360Q592 298 558 274" />
          </g>
        </svg>
      );

    case 'krishi_tea_garden':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ktg-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9ED4EC" />
              <stop offset="56%" stopColor="#DFF2E6" />
              <stop offset="100%" stopColor="#B8E0A0" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#ktg-sky)" />
          <circle cx="128" cy="76" r="40" fill="#FFF7D4" opacity="0.88" />
          <path d="M0 156Q150 96 320 138T640 108V200H0Z" fill="#6F9EA8" opacity="0.34" />
          {/* Rolling Dooars tea garden slopes */}
          <path d="M0 164Q160 104 320 146T640 120V360H0Z" fill="#5D9B59" />
          <path d="M0 206Q180 150 360 194T640 168V360H0Z" fill="#468544" />
          <path d="M0 250Q210 206 410 246T640 220V360H0Z" fill="#326E35" />
          <path d="M0 296Q220 264 430 298T640 274V360H0Z" fill="#235428" />
          <path d="M0 222Q180 168 360 212T640 186" stroke="#7CC26E" strokeWidth="7" fill="none" opacity="0.58" />
          <path d="M0 268Q210 224 410 264T640 238" stroke="#64AE59" strokeWidth="8" fill="none" opacity="0.5" />
          {/* Tall shade trees */}
          {[[136, 146], [516, 134]].map(([x, y]) => (
            <g key={x}>
              <rect x={x - 5} y={y} width="10" height="58" fill="#5D422A" />
              <ellipse cx={x} cy={y - 6} rx="52" ry="18" fill="#2F6632" />
              <ellipse cx={x + 12} cy={y - 16} rx="34" ry="13" fill="#4B8B46" />
            </g>
          ))}
          {/* Tea worker with woven bamboo plucking basket */}
          <g transform="translate(314, 182)">
            <ellipse cx="0" cy="70" rx="24" ry="6" fill="#1B421E" opacity="0.34" />
            <path d="M-18 14H14L10 46H-14Z" fill="#C98E4B" />
            <path d="M-8 36L-12 68H14L10 36Z" fill="#C95944" />
            <path d="M-12 20C-2 16 14 18 18 28L22 44H-10Z" fill="#F2EDE0" />
            <circle cx="4" cy="12" r="8.5" fill="#8C593C" />
            <path d="M-5 8C-4 1 11 1 12 9Z" fill="#231B18" />
          </g>
          {/* Fresh two-leaves-and-a-bud sprig foreground */}
          <g transform="translate(520, 294) rotate(-18)">
            <path d="M0 70Q4 20 0 -30" stroke="#7EC262" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path d="M0 20C-38 4 -48 -28 -26 -38C-8 -28 -2 0 0 20Z" fill="#9EE079" />
            <path d="M2 10C38 -6 50 -36 28 -46C10 -34 4 -6 2 10Z" fill="#7EC262" />
          </g>
        </svg>
      );

    case 'krishi_harvest_basket':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="khb-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F8EED8" />
              <stop offset="100%" stopColor="#D7E6BE" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#khb-bg)" />
          {/* Rural veranda posts & hanging burlap sack */}
          <rect x="34" y="0" width="22" height="240" fill="#7A4C2D" />
          <rect x="584" y="0" width="22" height="240" fill="#7A4C2D" />
          <rect y="228" width="640" height="132" fill="#7D4E32" />
          <rect y="228" width="640" height="7" fill="#B57E54" opacity="0.7" />
          {/* Woven bamboo basket overflowing with realistic North Bengal produce */}
          <ellipse cx="290" cy="306" rx="176" ry="26" fill="#3B2314" opacity="0.44" />
          <path d="M126 198H454L418 294C410 310 170 310 162 294Z" fill="#C98E4B" />
          <path d="M126 226H454M138 256H442M152 282H428" stroke="#8F5B24" strokeWidth="3.5" opacity="0.6" />
          <path d="M174 198L198 302M232 198L244 306M290 198V306M348 198L336 306M406 198L382 302" stroke="#9E682E" strokeWidth="2.5" opacity="0.45" />
          <ellipse cx="290" cy="198" rx="164" ry="24" fill="#E3AD66" />
          {/* Brinjals, tomatoes, cauliflower, gourds, chilies */}
          <path d="M176 196C166 154 202 138 228 158C242 172 224 200 176 196Z" fill="#6D3F8C" />
          <path d="M196 152L204 134" stroke="#468A42" strokeWidth="5" strokeLinecap="round" />
          <circle cx="256" cy="180" r="32" fill="#D94534" />
          <circle cx="246" cy="170" r="10" fill="#F27261" opacity="0.65" />
          <path d="M256 150L254 140" stroke="#3B7A2D" strokeWidth="4" strokeLinecap="round" />
          {/* Cauliflower */}
          <g transform="translate(322, 166)">
            <circle cx="0" cy="0" r="26" fill="#F7F2E2" />
            <circle cx="-18" cy="10" r="16" fill="#F2EBD4" />
            <circle cx="18" cy="10" r="16" fill="#F2EBD4" />
            <path d="M-32 24Q0 4 32 24Z" fill="#468C48" />
          </g>
          {/* Pumpkin right */}
          <ellipse cx="386" cy="184" rx="36" ry="28" fill="#E8842C" />
          <path d="M386 156C374 176 374 196 386 212M386 156C398 176 398 196 386 212" stroke="#BF621B" strokeWidth="2.5" fill="none" />
          {/* Fresh leafy coriander & golden paddy sheaf right */}
          <path d="M484 294L532 132M508 294L560 144M532 294L582 158" stroke="#EAB844" strokeWidth="6" strokeLinecap="round" />
          <rect x="492" y="232" width="60" height="10" rx="3" fill="#B56E3E" />
        </svg>
      );

    /* ── NEARBY SHOPS (2) ───────────────────────────────────────── */
    case 'shops_local_storefront':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sls-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9ED4EC" />
              <stop offset="100%" stopColor="#EAF4EE" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#sls-sky)" />
          {/* Two-storey Jalpaiguri neighborhood grocery shop (mudir dokan) */}
          <rect x="78" y="42" width="446" height="232" fill="#F8EBD6" />
          <rect x="72" y="34" width="458" height="12" fill="#A65438" />
          <rect x="78" y="138" width="446" height="6" fill="#D4B591" />
          {/* Upper residence veranda & shuttered windows */}
          {[116, 224, 332, 434].map((wx) => (
            <g key={wx}>
              <rect x={wx} y="62" width="40" height="52" rx="3" fill="#3B5B6E" />
              <rect x={wx - 4} y="62" width="4" height="52" fill="#3D7554" />
              <rect x={wx + 40} y="62" width="4" height="52" fill="#3D7554" />
              <rect x={wx - 2} y="114" width="44" height="5" fill="#A65438" />
            </g>
          ))}
          {/* Striped awning */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <path key={i} d={`M${90 + i * 52} 146H${142 + i * 52}L${142 + i * 52} 178Q${116 + i * 52} 194 ${90 + i * 52} 178Z`} fill={i % 2 === 0 ? '#C9593E' : '#FFF7EE'} />
          ))}
          {/* Open shop interior & shelves */}
          <rect x="108" y="182" width="386" height="92" fill="#4E3829" />
          <rect x="122" y="196" width="358" height="8" fill="#8C5F3B" />
          <rect x="122" y="220" width="358" height="8" fill="#8C5F3B" />
          {/* Colorful grocery jars & boxes on shelves */}
          {[132, 168, 204, 240, 356, 392, 428].map((jx, i) => (
            <rect key={jx} x={jx} y={178} width="26" height="18" rx="3" fill={['#E8A938', '#529E6E', '#D96B52', '#4D80A8'][i % 4]} />
          ))}
          {/* Friendly shopkeeper behind counter */}
          <g transform="translate(302, 198)">
            <circle cx="0" cy="12" r="10" fill="#8E5B3A" />
            <path d="M-16 24C-14 20 14 20 16 24L18 46H-18Z" fill="#FFF7EE" />
          </g>
          <rect x="116" y="236" width="370" height="38" fill="#A66D46" />
          {/* Rice/dal burlap sacks & vegetable crates at doorway */}
          <path d="M126 286C124 252 162 252 160 286Z" fill="#C9A066" />
          <path d="M162 288C160 258 196 258 194 288Z" fill="#B68B54" />
          <rect x="404" y="256" width="66" height="30" rx="3" fill="#8C5A38" />
          <circle cx="420" cy="256" r="10" fill="#D94534" />
          <circle cx="440" cy="256" r="10" fill="#4E9A48" />
          <circle cx="456" cy="258" r="9" fill="#E8A938" />
          {/* Sidewalk & street edge */}
          <rect y="274" width="640" height="86" fill="#9E948A" />
          <rect y="274" width="640" height="8" fill="#C4BAB0" />
          {/* Right neem tree & parked bicycle */}
          <g>
            <rect x="570" y="138" width="16" height="142" fill="#5D3E28" />
            <circle cx="578" cy="112" r="56" fill="#2F6B36" />
            <circle cx="546" cy="128" r="36" fill="#4B944B" />
          </g>
          <g transform="translate(46, 266)">
            <circle cx="12" cy="22" r="15" fill="none" stroke="#2D3E4E" strokeWidth="3" />
            <circle cx="58" cy="22" r="15" fill="none" stroke="#2D3E4E" strokeWidth="3" />
            <path d="M12 22L32 22L44 8L26 8ZM32 22L26 8M44 8L58 22" stroke="#2C8288" strokeWidth="3" fill="none" />
          </g>
        </svg>
      );

    case 'shops_market_shelves':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#F4E7D4" />
          {/* Overhead terracotta market awning */}
          <polygon points="0,0 640,0 640,62 0,88" fill="#B8563E" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <path key={i} d={`M${i * 80} 58H${i * 80 + 80}V78Q${i * 80 + 40} 92 ${i * 80} 78Z`} fill={i % 2 === 0 ? '#D96B4E' : '#FFF4E2'} />
          ))}
          {/* Hanging brass weighing scale */}
          <line x1="320" y1="74" x2="320" y2="122" stroke="#4D3624" strokeWidth="3" />
          <line x1="274" y1="122" x2="366" y2="122" stroke="#C99A44" strokeWidth="4" />
          <path d="M274 122L262 154H286Z" fill="#D9A844" opacity="0.88" />
          <path d="M366 122L354 154H378Z" fill="#D9A844" opacity="0.88" />
          {/* Tiered wooden vegetable crates */}
          <rect x="44" y="182" width="552" height="178" fill="#7D4E32" />
          {[68, 224, 380, 504].map((cx, i) => (
            <g key={cx}>
              <rect x={cx} y="206" width="112" height="68" rx="4" fill="#9E6A44" />
              <circle cx={cx + 28} cy="206" r="18" fill={['#D94534', '#4E9A48', '#E88B24', '#7E4AA6'][i]} />
              <circle cx={cx + 58} cy="202" r="20" fill={['#E35B48', '#68B55B', '#F0A938', '#8E5CB8'][i]} />
              <circle cx={cx + 86} cy="208" r="17" fill={['#C93B2B', '#3E823C', '#D97B1C', '#6A3B8F'][i]} />
            </g>
          ))}
          {/* Cloth shopping tote foreground */}
          <path d="M256 266H384L374 338H266Z" fill="#2C8288" />
          <path d="M286 266Q320 218 354 266" stroke="#1B565B" strokeWidth="7" fill="none" />
          <path d="M276 266L284 242M310 266L318 238" stroke="#52A34B" strokeWidth="6" strokeLinecap="round" />
        </svg>
      );

    /* ── MEDICAL (2) ────────────────────────────────────────────── */
    case 'medical_pharmacy_shelves':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="mps-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E6F5F3" />
              <stop offset="100%" stopColor="#CBE5E2" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#mps-bg)" />
          {/* Clean neat shelves with medicine cartons & amber bottles */}
          {[78, 134, 190].map((sy) => (
            <g key={sy}>
              <rect x="44" y={sy} width="414" height="8" rx="2" fill="#8CB3B0" />
              {[58, 108, 162, 224, 286, 344, 398].map((bx, i) => (
                <rect key={`${sy}-${bx}`} x={bx} y={sy - 28} width={i % 2 === 0 ? 32 : 22} height="28" rx="3" fill={['#FFFFFF', '#4CA39C', '#E8A938', '#3B8296', '#D96B52'][(i + sy) % 5]} />
              ))}
            </g>
          ))}
          {/* Green pharmacy cross crest (no text) */}
          <rect x="498" y="48" width="94" height="94" rx="14" fill="#FFFFFF" />
          <rect x="534" y="66" width="22" height="58" rx="4" fill="#1F8A70" />
          <rect x="516" y="84" width="58" height="22" rx="4" fill="#1F8A70" />
          {/* Caring pharmacist behind glass counter */}
          <g transform="translate(362, 162)">
            <circle cx="0" cy="14" r="14" fill="#8E5B3A" />
            <path d="M-24 32C-22 24 22 24 24 32L28 74H-28Z" fill="#FFFFFF" />
            <path d="M-6 30L0 52L6 30" fill="#2A918C" />
          </g>
          {/* Glass medicine counter & paper bag */}
          <rect x="0" y="230" width="640" height="130" fill="#2A7A76" />
          <rect x="0" y="226" width="640" height="10" fill="#E6F5F3" />
          <rect x="116" y="180" width="62" height="46" rx="4" fill="#E3C498" />
          <rect x="134" y="196" width="26" height="8" rx="2" fill="#1F8A70" />
          <rect x="143" y="187" width="8" height="26" rx="2" fill="#1F8A70" />
          {/* First aid kit on counter */}
          <rect x="216" y="196" width="58" height="30" rx="5" fill="#FFFFFF" stroke="#1F8A70" strokeWidth="2.5" />
          <rect x="241" y="203" width="8" height="16" fill="#D94534" />
          <rect x="237" y="207" width="16" height="8" fill="#D94534" />
        </svg>
      );

    case 'medical_consultation_desk':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="mcd-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9BD4E8" />
              <stop offset="100%" stopColor="#E6F5F3" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#mcd-sky)" />
          {/* Two-storey calm small-town clinic/hospital building */}
          <rect x="96" y="96" width="448" height="160" fill="#F8FBFA" />
          <rect x="88" y="88" width="464" height="12" fill="#1E7C77" />
          {/* Central entrance porch & cross emblem */}
          <rect x="268" y="168" width="104" height="88" fill="#E6F2F0" />
          <rect x="260" y="158" width="120" height="12" rx="2" fill="#1E7C77" />
          <circle cx="320" cy="126" r="20" fill="#FFFFFF" stroke="#1E7C77" strokeWidth="3" />
          <rect x="315" y="114" width="10" height="24" rx="2" fill="#D94B43" />
          <rect x="308" y="121" width="24" height="10" rx="2" fill="#D94B43" />
          <rect x="296" y="196" width="48" height="60" rx="4" fill="#2A5866" />
          {/* Clean clinic windows */}
          {[126, 178, 224, 392, 442, 492].map((wx) => (
            <g key={wx}>
              <rect x={wx} y="118" width="28" height="30" rx="3" fill="#7AB8C2" />
              <rect x={wx} y="182" width="28" height="34" rx="3" fill="#7AB8C2" />
            </g>
          ))}
          {/* Courtyard lawn, walkway & trees */}
          <rect y="256" width="640" height="104" fill="#68A866" />
          <path d="M272 256H368L418 360H222Z" fill="#E0E6E8" />
          <circle cx="52" cy="168" r="46" fill="#367A44" />
          <rect x="44" y="206" width="16" height="64" fill="#5D3E28" />
          <circle cx="592" cy="176" r="48" fill="#367A44" />
          <rect x="584" y="214" width="16" height="58" fill="#5D3E28" />
        </svg>
      );

    /* ── TRANSPORT (2) ──────────────────────────────────────────── */
    case 'transport_toto_avenue':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="tta-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#89C9EB" />
              <stop offset="100%" stopColor="#EAF4EE" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#tta-sky)" />
          {/* Two-storey Jalpaiguri neighborhood shops & greenery behind road */}
          <rect x="40" y="138" width="136" height="118" fill="#F6E6D0" />
          <rect x="40" y="134" width="136" height="8" fill="#B55A3E" />
          <rect x="464" y="128" width="144" height="128" fill="#E6EEF0" />
          <rect x="464" y="124" width="144" height="8" fill="#2A6B78" />
          {/* Lush avenue trees */}
          <path d="M0 240Q140 162 280 218T540 198T640 216V260H0Z" fill="#3E7A42" opacity="0.72" />
          <circle cx="236" cy="176" r="46" fill="#2E6B38" />
          <circle cx="408" cy="166" r="44" fill="#468C48" />
          {/* Asphalt local road & dashed divider */}
          <rect y="252" width="640" height="108" fill="#46525C" />
          <rect y="252" width="640" height="7" fill="#C4BAB0" />
          <line x1="0" y1="312" x2="640" y2="312" stroke="#F7D87C" strokeWidth="4" strokeDasharray="34 26" opacity="0.85" />
          {/* Iconic Jalpaiguri electric Toto (open yellow & sky-blue canopy e-rickshaw) */}
          <g transform="translate(194, 152)">
            <ellipse cx="122" cy="144" rx="126" ry="16" fill="#232B33" opacity="0.5" />
            {/* Wheels */}
            <circle cx="46" cy="128" r="24" fill="#232B33" />
            <circle cx="46" cy="128" r="11" fill="#CBD5DC" />
            <circle cx="192" cy="128" r="24" fill="#232B33" />
            <circle cx="192" cy="128" r="11" fill="#CBD5DC" />
            {/* Canopy roof & steel poles */}
            <path d="M22 14Q122 2 224 14L232 28H12Z" fill="#1D6FA5" />
            <line x1="36" y1="28" x2="28" y2="96" stroke="#CBD5DC" strokeWidth="4" />
            <line x1="128" y1="28" x2="128" y2="96" stroke="#CBD5DC" strokeWidth="4" />
            <line x1="208" y1="28" x2="218" y2="90" stroke="#CBD5DC" strokeWidth="4" />
            {/* Curved windshield */}
            <path d="M208 32L232 82L214 82L198 32Z" fill="#BFE4F5" opacity="0.85" />
            {/* Bright yellow-teal body & seats */}
            <path d="M24 94H218L228 124H14Z" fill="#F2B838" />
            <rect x="28" y="102" width="184" height="10" fill="#1D6FA5" />
            <rect x="42" y="74" width="66" height="22" rx="4" fill="#5D3A24" />
            <rect x="136" y="78" width="44" height="18" rx="4" fill="#5D3A24" />
            {/* Headlight */}
            <circle cx="228" cy="108" r="7" fill="#FFF3C4" />
          </g>
        </svg>
      );

    case 'transport_bus_highway':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="tbh-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#82C4E8" />
              <stop offset="100%" stopColor="#E6F4EE" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#tbh-sky)" />
          <path d="M0 172Q160 112 330 156T640 132V226H0Z" fill="#6F9EA8" opacity="0.4" />
          <path d="M0 206Q110 172 240 198T520 182T640 202V256H0Z" fill="#326E35" opacity="0.78" />
          {/* Shaded highway & dashed center line */}
          <rect y="252" width="640" height="108" fill="#46525C" />
          <line x1="0" y1="316" x2="640" y2="316" stroke="#F7D87C" strokeWidth="4" strokeDasharray="36 28" />
          {/* Classic regional blue-and-yellow WB bus */}
          <g transform="translate(116, 138)">
            <ellipse cx="198" cy="150" rx="196" ry="16" fill="#232B33" opacity="0.52" />
            <rect x="6" y="16" width="388" height="118" rx="18" fill="#F2C23E" />
            <rect x="6" y="84" width="388" height="34" fill="#1D6FA5" />
            {/* Bus windows */}
            {[26, 86, 146, 206, 266, 326].map((wx) => (
              <rect key={wx} x={wx} y="32" width="48" height="42" rx="6" fill="#BFE4F5" />
            ))}
            <circle cx="88" cy="134" r="24" fill="#232B33" />
            <circle cx="88" cy="134" r="11" fill="#CBD5DC" />
            <circle cx="310" cy="134" r="24" fill="#232B33" />
            <circle cx="310" cy="134" r="11" fill="#CBD5DC" />
          </g>
        </svg>
      );

    /* ── JOBS (2) ───────────────────────────────────────────────── */
    case 'jobs_work_desk':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#EDF4F4" />
          {/* Sunlit small-town office window showing trees outside */}
          <rect x="424" y="42" width="172" height="152" rx="6" fill="#BFE4F5" stroke="#6E4E34" strokeWidth="8" />
          <circle cx="512" cy="126" r="46" fill="#4E944B" opacity="0.86" />
          {/* Corkboard left with pinned notes */}
          <rect x="52" y="56" width="166" height="106" rx="6" fill="#C99864" stroke="#8C5F3B" strokeWidth="6" />
          <rect x="74" y="76" width="34" height="30" rx="2" fill="#FFF7D6" />
          <rect x="122" y="84" width="42" height="34" rx="2" fill="#CBE8F5" />
          <rect x="172" y="74" width="28" height="38" rx="2" fill="#FCE0D6" />
          {/* Teak office desk */}
          <rect y="226" width="640" height="134" fill="#7D5236" />
          <rect y="226" width="640" height="7" fill="#A8744E" opacity="0.7" />
          {/* Open laptop */}
          <rect x="218" y="138" width="168" height="104" rx="8" fill="#2A3E4D" />
          <rect x="228" y="148" width="148" height="84" rx="4" fill="#89C7D6" />
          <rect x="242" y="162" width="64" height="10" rx="2" fill="#FFFFFF" opacity="0.82" />
          <rect x="242" y="182" width="118" height="8" rx="2" fill="#FFFFFF" opacity="0.5" />
          <rect x="242" y="198" width="96" height="8" rx="2" fill="#FFFFFF" opacity="0.5" />
          <polygon points="186,242 418,242 442,270 162,270" fill="#B8C4CC" />
          {/* Notebook, pen cup, tea mug & desk lamp */}
          <rect x="92" y="246" width="66" height="44" rx="3" fill="#FFFDF8" />
          <rect x="468" y="222" width="34" height="44" rx="6" fill="#2C8288" />
          <path d="M518 232H556L550 264C546 272 528 272 524 264Z" fill="#FFFDF8" />
        </svg>
      );

    case 'jobs_briefcase_office':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#C9E6F2" />
          {/* Tidy two-storey small-town office street */}
          <rect x="86" y="76" width="468" height="190" fill="#F8F4EC" />
          <rect x="78" y="68" width="484" height="12" fill="#2A6B78" />
          {[126, 224, 344, 442].map((wx) => (
            <rect key={wx} x={wx} y="102" width="52" height="58" rx="3" fill="#7AB8C2" />
          ))}
          <rect x="278" y="182" width="84" height="84" rx="4" fill="#2A5866" />
          <rect y="266" width="640" height="94" fill="#8C9A9E" />
          {/* Leather briefcase foreground bench */}
          <rect x="196" y="238" width="248" height="18" rx="4" fill="#8C5938" />
          <rect x="242" y="168" width="156" height="102" rx="12" fill="#7A4424" />
          <path d="M292 168V152C292 142 348 142 348 152V168" stroke="#592F17" strokeWidth="10" fill="none" />
          <rect x="308" y="206" width="24" height="16" rx="3" fill="#E8B848" />
        </svg>
      );

    /* ── WORKERS & VEHICLE REPAIR (3) ───────────────────────────── */
    case 'workers_workbench':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#F0E8DC" />
          {/* Pegboard wall holding organized tools */}
          <rect x="52" y="34" width="536" height="172" rx="8" fill="#C9A882" stroke="#7D5236" strokeWidth="8" />
          {/* Wrenches, pliers & screwdrivers */}
          <g fill="#465C6E">
            <rect x="106" y="68" width="14" height="94" rx="6" />
            <circle cx="113" cy="66" r="16" />
            <rect x="109" y="50" width="8" height="16" fill="#C9A882" />
            <rect x="166" y="76" width="12" height="86" rx="5" />
          </g>
          <rect x="226" y="82" width="18" height="44" rx="6" fill="#D95D43" />
          <rect x="232" y="124" width="6" height="48" fill="#6E7F8C" />
          <rect x="268" y="82" width="18" height="44" rx="6" fill="#E8A938" />
          <rect x="274" y="124" width="6" height="48" fill="#6E7F8C" />
          {/* Multimeter & coiled copper wire */}
          <rect x="356" y="68" width="66" height="98" rx="8" fill="#E8A938" stroke="#32414D" strokeWidth="3" />
          <rect x="368" y="80" width="42" height="28" rx="3" fill="#B8D4C2" />
          <circle cx="389" cy="136" r="16" fill="#32414D" />
          <circle cx="508" cy="118" r="36" fill="none" stroke="#C96F44" strokeWidth="10" />
          {/* Wooden workbench & toolbox */}
          <rect y="232" width="640" height="128" fill="#7D4E32" />
          <rect x="116" y="218" width="188" height="86" rx="8" fill="#C94B38" />
          <rect x="116" y="254" width="188" height="8" fill="#993222" />
          <rect x="184" y="204" width="52" height="14" rx="4" fill="#32414D" />
        </svg>
      );

    case 'workers_toolbox':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#E6EEF2" />
          <rect y="246" width="640" height="114" fill="#9E948A" />
          {/* Red steel toolbox open with tools & brass pipe fittings */}
          <ellipse cx="290" cy="306" rx="164" ry="20" fill="#4E463F" opacity="0.4" />
          <rect x="136" y="182" width="308" height="118" rx="12" fill="#C94B38" />
          <rect x="136" y="232" width="308" height="12" fill="#993222" />
          <path d="M242 182V152C242 138 338 138 338 152V182" stroke="#32414D" strokeWidth="14" fill="none" />
          {/* Yellow utility helmet */}
          <path d="M466 254C466 196 566 196 566 254Z" fill="#F2B838" />
          <rect x="456" y="252" width="120" height="12" rx="4" fill="#D99824" />
          {/* Wrench protruding */}
          <rect x="176" y="114" width="22" height="80" rx="8" fill="#5D7487" transform="rotate(-14 176 114)" />
        </svg>
      );

    case 'vehicle_repair_garage':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#CFE4F0" />
          {/* Open corrugated-sheet small-town mechanic garage */}
          <rect x="64" y="64" width="512" height="202" fill="#5D6B73" />
          <polygon points="44,68 596,68 576,34 64,34" fill="#3B4850" />
          <rect x="92" y="102" width="456" height="164" fill="#3A4247" />
          {/* Stacked rubber tires left */}
          {[246, 218, 190].map((ty) => (
            <ellipse key={ty} cx="152" cy={ty} rx="42" ry="15" fill="#23292E" stroke="#46525C" strokeWidth="3" />
          ))}
          {/* Parked commuter scooter center */}
          <g transform="translate(238, 148)">
            <circle cx="34" cy="106" r="26" fill="#23292E" />
            <circle cx="34" cy="106" r="12" fill="#CBD5DC" />
            <circle cx="176" cy="106" r="26" fill="#23292E" />
            <circle cx="176" cy="106" r="12" fill="#CBD5DC" />
            <path d="M26 78H116L138 38H156L146 96H18Z" fill="#2A82A8" />
            <rect x="38" y="64" width="66" height="16" rx="6" fill="#2B1E18" />
            <line x1="146" y1="38" x2="176" y2="32" stroke="#CBD5DC" strokeWidth="6" strokeLinecap="round" />
          </g>
          {/* Red oil drum right */}
          <rect x="466" y="176" width="66" height="90" rx="6" fill="#C94B38" />
          <rect x="462" y="198" width="74" height="5" fill="#993222" />
          <rect x="462" y="236" width="74" height="5" fill="#993222" />
          {/* Concrete driveway */}
          <rect y="266" width="640" height="94" fill="#9E9A94" />
        </svg>
      );

    /* ── LOST & FOUND (2) ───────────────────────────────────────── */
    case 'lost_found_wallet_keys':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#E8E4F6" />
          <rect y="216" width="640" height="144" fill="#8C6244" />
          <rect y="216" width="640" height="6" fill="#B88B68" opacity="0.7" />
          {/* Stitched tan leather wallet */}
          <ellipse cx="222" cy="276" rx="112" ry="18" fill="#462F1E" opacity="0.4" />
          <rect x="118" y="176" width="206" height="106" rx="14" fill="#A66238" />
          <rect x="130" y="188" width="182" height="82" rx="10" fill="none" stroke="#E8B878" strokeWidth="2.5" strokeDasharray="6 6" />
          <rect x="278" y="212" width="54" height="34" rx="8" fill="#844A26" />
          <circle cx="300" cy="229" r="6" fill="#E8B848" />
          {/* Brass keys & ring */}
          <g transform="translate(432, 224)">
            <circle cx="0" cy="0" r="32" fill="none" stroke="#CBD5DC" strokeWidth="8" />
            <g transform="translate(18, 22) rotate(32)">
              <rect x="0" y="-8" width="84" height="16" rx="4" fill="#D9A844" />
              <rect x="54" y="6" width="10" height="16" fill="#D9A844" />
              <rect x="70" y="6" width="10" height="12" fill="#D9A844" />
            </g>
          </g>
          {/* Compact folded umbrella resting diagonally */}
          <g transform="translate(150, 128) rotate(-14)">
            <rect x="0" y="0" width="320" height="24" rx="12" fill="#5D4E8C" />
            <path d="M320 12H352C368 12 368 38 352 38" stroke="#7D4E32" strokeWidth="9" fill="none" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'lost_found_bag_phone':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#DDE8F0" />
          <path d="M0 164Q180 116 360 156T640 132V226H0Z" fill="#5D9459" opacity="0.58" />
          {/* Town park stone bench */}
          <rect y="228" width="640" height="132" fill="#B8B2A8" />
          <rect y="228" width="640" height="8" fill="#DCD6CE" />
          {/* Canvas olive backpack */}
          <ellipse cx="222" cy="288" rx="92" ry="18" fill="#5C5852" opacity="0.4" />
          <rect x="144" y="106" width="156" height="182" rx="34" fill="#4E7358" />
          <rect x="166" y="196" width="112" height="72" rx="14" fill="#3B5943" />
          <rect x="184" y="210" width="76" height="6" rx="3" fill="#CBD5DC" />
          <path d="M196 106V88C196 76 248 76 248 88V106" stroke="#3B5943" strokeWidth="9" fill="none" />
          {/* Smartphone face-up beside backpack */}
          <rect x="356" y="172" width="84" height="122" rx="14" fill="#232E38" transform="rotate(8 356 172)" />
          <rect x="364" y="180" width="68" height="102" rx="9" fill="#529EB8" transform="rotate(8 364 180)" />
          {/* Water bottle */}
          <rect x="492" y="168" width="46" height="118" rx="14" fill="#3B8296" />
          <rect x="502" y="150" width="26" height="18" rx="4" fill="#232E38" />
        </svg>
      );

    /* ── GOVERNMENT & SCHOLARSHIPS (3) ──────────────────────────── */
    case 'government_certificate':
      return <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <rect width="640" height="360" fill="#d6edf2"/>
        <path d="M0 253Q165 213 349 229T640 188V360H0Z" fill="#99c9d4"/>
        <path d="M110 83 385 50 441 284 169 316Z" fill="#37627b" opacity=".23"/>
        <path d="M171 46h282l39 42v241H171Z" fill="#fff5db"/>
        <path d="M453 46v42h39" fill="#dfc894"/>
        <rect x="195" y="76" width="247" height="224" rx="12" fill="none" stroke="#b69457" strokeWidth="4"/>
        <path d="M219 121h174m-174 24h114m-114 46h164m-164 20h142" stroke="#627a84" strokeWidth="8" strokeLinecap="round"/>
        <path d="m343 251-14 45 23-10 17 11 11-44" fill="#335e87"/>
        <circle cx="361" cy="246" r="27" fill="#a95040"/><circle cx="361" cy="246" r="17" fill="none" stroke="#f4cd98" strokeWidth="3"/>
        <path d="M247 267q18-31 25-12t28-10" fill="none" stroke="#335e87" strokeWidth="4" strokeLinecap="round"/>
        <path d="m455 265 89-125 12 9-86 127-22 17Z" fill="#294a67"/><path d="m448 293 22-17-15-11Z" fill="#b48754"/>
      </svg>;

    case 'government_service_desk':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#E8F0F8" />
          {/* Glass service counter partition */}
          <rect x="44" y="64" width="552" height="164" fill="#CBE0F0" opacity="0.58" />
          <rect x="44" y="64" width="552" height="164" fill="none" stroke="#285A8A" strokeWidth="8" />
          {/* Wooden service counter */}
          <rect y="228" width="640" height="132" fill="#7D5236" />
          <rect y="228" width="640" height="7" fill="#B5835A" opacity="0.7" />
          {/* Neat official document folders with ribbon ties */}
          <rect x="116" y="172" width="156" height="84" rx="6" fill="#3B6B9E" />
          <rect x="128" y="184" width="144" height="84" rx="6" fill="#F8F1E2" />
          <line x1="152" y1="208" x2="248" y2="208" stroke="#9EB0C2" strokeWidth="4" strokeLinecap="round" />
          <line x1="152" y1="226" x2="232" y2="226" stroke="#9EB0C2" strokeWidth="4" strokeLinecap="round" />
          <line x1="152" y1="244" x2="242" y2="244" stroke="#9EB0C2" strokeWidth="4" strokeLinecap="round" />
          {/* Brass desk bell & rubber stamp */}
          <path d="M356 266C356 236 424 236 424 266Z" fill="#D9A844" />
          <rect x="348" y="264" width="84" height="8" rx="3" fill="#46525C" />
          <rect x="478" y="238" width="54" height="28" rx="4" fill="#32414D" />
          <circle cx="505" cy="214" r="16" fill="#7D4E32" />
          <rect x="498" y="224" width="14" height="18" fill="#593620" />
        </svg>
      );

    case 'government_civic_hall':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gch-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#89C7E8" />
              <stop offset="100%" stopColor="#E6F0F8" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#gch-sky)" />
          {/* Dignified two-storey Bengal municipal/district building */}
          <rect x="108" y="128" width="424" height="128" fill="#F8EFE2" />
          <polygon points="94,132 320,62 546,132" fill="#B55A3E" />
          {[148, 224, 300, 376, 452].map((cx) => (
            <rect key={cx} x={cx} y="140" width="22" height="116" fill="#E6D5BE" />
          ))}
          <rect x="100" y="248" width="440" height="12" fill="#C9B092" />
          {/* Flagpole */}
          <line x1="320" y1="18" x2="320" y2="66" stroke="#32414D" strokeWidth="3" />
          <polygon points="320,20 352,28 320,36" fill="#E88B24" />
          {/* Lawn, brick walkway & shade trees */}
          <rect y="260" width="640" height="100" fill="#6AA85E" />
          <path d="M276 260H364L416 360H224Z" fill="#DFC8A6" />
          <circle cx="54" cy="176" r="48" fill="#326E35" />
          <rect x="46" y="216" width="16" height="58" fill="#5D3E28" />
          <circle cx="586" cy="178" r="46" fill="#326E35" />
          <rect x="578" y="216" width="16" height="56" fill="#5D3E28" />
        </svg>
      );

    case 'scholarships_study_desk':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#F8F0E0" />
          <rect x="414" y="40" width="176" height="148" rx="6" fill="#BFE4F5" stroke="#8C5F3B" strokeWidth="8" />
          <circle cx="502" cy="126" r="48" fill="#599B53" opacity="0.86" />
          <rect y="226" width="640" height="134" fill="#7D5236" />
          {/* Stacked textbooks */}
          <rect x="108" y="192" width="164" height="28" rx="4" fill="#2D6282" />
          <rect x="122" y="164" width="150" height="28" rx="4" fill="#C95944" />
          <rect x="134" y="138" width="136" height="26" rx="4" fill="#4E8A52" />
          {/* Graduation cap & tassel */}
          <polygon points="348,144 438,118 528,144 438,170" fill="#1F2D3D" />
          <path d="M390 156V190C390 206 486 206 486 190V156Z" fill="#2B3E52" />
          <line x1="518" y1="144" x2="524" y2="196" stroke="#E8A938" strokeWidth="4" />
          <circle cx="524" cy="200" r="6" fill="#E8A938" />
        </svg>
      );

    /* ── CIVIC REPORTING (2) ────────────────────────────────────── */
    case 'civic_street_lights':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="csl-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#263B59" />
              <stop offset="100%" stopColor="#5C7696" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#csl-sky)" />
          {/* Two-storey neighborhood houses silhouetted warmly */}
          <rect x="44" y="148" width="184" height="114" fill="#3B4856" />
          <rect x="74" y="176" width="32" height="34" fill="#FFE0A3" opacity="0.65" />
          <rect x="148" y="176" width="32" height="34" fill="#FFE0A3" opacity="0.5" />
          <rect x="412" y="138" width="194" height="124" fill="#36424E" />
          <rect x="454" y="168" width="36" height="36" fill="#FFE0A3" opacity="0.6" />
          {/* Local road & roadside drain curb */}
          <rect y="262" width="640" height="98" fill="#2A323A" />
          <rect y="254" width="640" height="12" fill="#8C96A0" />
          {/* Glowing municipal streetlight poles */}
          {[196, 444].map((lx) => (
            <g key={lx}>
              <rect x={lx - 4} y="66" width="8" height="194" fill="#6E7F8C" />
              <path d={`M${lx} 66Q${lx + 30} 48 ${lx + 46} 66`} stroke="#6E7F8C" strokeWidth="6" fill="none" />
              <circle cx={lx + 46} cy="72" r="36" fill="#FFE6A3" opacity="0.22" />
              <circle cx={lx + 46} cy="72" r="9" fill="#FFF3C4" />
            </g>
          ))}
          {/* Orange safety cone near curb */}
          <polygon points="314,254 334,254 328,214 320,214" fill="#E86A2C" />
          <rect x="319" y="232" width="10" height="6" fill="#FFFDF8" />
        </svg>
      );

    case 'civic_road_care':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#BFE4F5" />
          <rect x="0" y="182" width="640" height="72" fill="#E6D2B8" />
          <rect y="254" width="640" height="106" fill="#46525C" />
          <line x1="0" y1="306" x2="640" y2="306" stroke="#F7D87C" strokeWidth="4" strokeDasharray="34 26" />
          {/* Safety barrier cone & neatly stacked paving bricks */}
          <polygon points="168,266 218,266 200,192 186,192" fill="#E86A2C" />
          <rect x="181" y="224" width="24" height="10" fill="#FFFDF8" />
          <rect x="396" y="228" width="44" height="22" rx="2" fill="#C96444" />
          <rect x="444" y="228" width="44" height="22" rx="2" fill="#B55638" />
          <rect x="420" y="206" width="44" height="22" rx="2" fill="#D47452" />
        </svg>
      );

    /* ── RENTALS, PETS, BANKS, COURIER, COMMUNITY, EVENTS ───────── */
    case 'rentals_sunny_room':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#F9EFE2" />
          <rect y="262" width="640" height="98" fill="#C99A6E" />
          {/* Airy louvered window with billowing coral curtains & green tree canopy */}
          <rect x="366" y="38" width="206" height="162" rx="6" fill="#CBE8F7" />
          <circle cx="470" cy="116" r="56" fill="#599B53" opacity="0.82" />
          <rect x="366" y="38" width="206" height="162" rx="6" fill="none" stroke="#8C5F3B" strokeWidth="8" />
          <path d="M358 34H414Q400 128 424 206H358Z" fill="#E89A6D" opacity="0.9" />
          <path d="M580 34H524Q538 128 514 206H580Z" fill="#E89A6D" opacity="0.9" />
          {/* Cozy wooden bed */}
          <rect x="54" y="182" width="276" height="92" rx="14" fill="#FFFFFF" />
          <rect x="54" y="216" width="276" height="68" rx="10" fill="#3D748A" />
          <rect x="78" y="168" width="76" height="32" rx="10" fill="#F7D89C" />
          {/* Room key resting right */}
          <circle cx="496" cy="298" r="18" fill="none" stroke="#8C5B38" strokeWidth="6" />
          <rect x="514" y="292" width="48" height="12" rx="4" fill="#8C5B38" />
        </svg>
      );

    case 'pets_planted_aquarium':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ppa-water" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6EC6CA" />
              <stop offset="60%" stopColor="#2A8C99" />
              <stop offset="100%" stopColor="#1B5D6B" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#ppa-water)" />
          <polygon points="140,0 240,0 320,360 180,360" fill="#B8F0F0" opacity="0.16" />
          <path d="M0 300Q200 280 420 306T640 294V360H0Z" fill="#D9BE8C" />
          <path d="M108 310Q92 222 124 148Q142 226 128 310Z" fill="#3B8F56" />
          <path d="M518 308Q544 214 506 140Q496 226 504 308Z" fill="#3B8F56" />
          <g transform="translate(268, 164)">
            <ellipse cx="0" cy="0" rx="44" ry="26" fill="#F28A38" />
            <polygon points="-38,0 -68,-22 -68,22" fill="#E86424" />
            <rect x="-10" y="-24" width="14" height="48" fill="#FFF7EE" opacity="0.88" />
            <circle cx="24" cy="-6" r="4.5" fill="#1B3038" />
          </g>
          <g transform="translate(418, 224) scale(-0.78, 0.78)">
            <ellipse cx="0" cy="0" rx="38" ry="22" fill="#F7C948" />
            <polygon points="-34,0 -62,-18 -62,18" fill="#E69A28" />
            <circle cx="22" cy="-5" r="4.5" fill="#1B3038" />
          </g>
          {[[216, 108, 9], [462, 118, 8]].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="none" stroke="#E0FAFA" strokeWidth="2.5" opacity="0.68" />
          ))}
        </svg>
      );

    case 'banks_portico':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#CEE4F2" />
          {/* Tidy small-town bank branch & neighboring glass ATM kiosk */}
          <rect x="78" y="88" width="336" height="174" fill="#F8F6F2" />
          <rect x="70" y="78" width="352" height="14" fill="#3B5B7D" />
          {[116, 184, 252, 320].map((cx) => (
            <rect key={cx} x={cx} y="106" width="40" height="50" rx="3" fill="#7CA8C2" />
          ))}
          <rect x="206" y="182" width="80" height="80" rx="4" fill="#2A465C" />
          {/* Adjacent glass ATM kiosk */}
          <rect x="434" y="138" width="126" height="124" rx="6" fill="#E6F0F5" stroke="#2D6282" strokeWidth="6" />
          <rect x="466" y="170" width="62" height="44" rx="4" fill="#22D3EE" opacity="0.55" />
          <rect y="262" width="640" height="98" fill="#9EABB5" />
        </svg>
      );

    case 'courier_parcels':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="640" height="360" fill="#EEF2F5" />
          <rect y="246" width="640" height="114" fill="#9E6E47" />
          {/* Stacked kraft parcel boxes with tape */}
          <rect x="128" y="152" width="186" height="132" rx="8" fill="#D4A36A" />
          <rect x="208" y="152" width="26" height="132" fill="#EBD0A4" opacity="0.82" />
          <rect x="326" y="182" width="154" height="102" rx="8" fill="#C48F54" />
          <rect x="390" y="182" width="24" height="102" fill="#EBD0A4" opacity="0.8" />
          <rect x="198" y="76" width="136" height="82" rx="8" fill="#DFB274" />
          <rect x="254" y="76" width="22" height="82" fill="#F2DEC0" opacity="0.85" />
        </svg>
      );

    case 'community_park_adda':
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cpa-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FCE4C4" />
              <stop offset="60%" stopColor="#F2B896" />
              <stop offset="100%" stopColor="#8DB88C" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#cpa-bg)" />
          <rect y="246" width="640" height="114" fill="#5D9459" />
          {/* Spreading shade tree (banyan/neem) */}
          <path d="M294 268Q298 198 318 148Q334 198 338 268Z" fill="#6D4B32" />
          <circle cx="320" cy="112" r="96" fill="#3B7A43" />
          <circle cx="242" cy="142" r="64" fill="#4E9452" />
          <circle cx="398" cy="140" r="66" fill="#4E9452" />
          {/* Wooden park bench with 2 neighbors chatting */}
          <rect x="196" y="242" width="248" height="20" rx="6" fill="#A66B42" />
          <rect x="216" y="262" width="14" height="44" fill="#4E3422" />
          <rect x="410" y="262" width="14" height="44" fill="#4E3422" />
          <g transform="translate(274, 200)">
            <circle cx="0" cy="0" r="10" fill="#8C593C" />
            <path d="M-12 12H12L14 42H-12Z" fill="#2C8288" />
          </g>
          <g transform="translate(358, 202)">
            <circle cx="0" cy="0" r="10" fill="#9A6444" />
            <path d="M-12 12H12L14 40H-12Z" fill="#E89A3E" />
          </g>
        </svg>
      );

    case 'events_marigold_lanterns':
    default:
      return (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="eml-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B2952" />
              <stop offset="60%" stopColor="#7C4259" />
              <stop offset="100%" stopColor="#D67C4E" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#eml-bg)" />
          <path d="M0 44Q160 116 320 44Q480 116 640 44" stroke="#E89A24" strokeWidth="14" fill="none" strokeLinecap="round" strokeDasharray="1 18" />
          {[[136, 178, 28], [264, 138, 22], [386, 194, 30], [508, 146, 24]].map(([x, y, r]) => (
            <g key={x}>
              <circle cx={x} cy={y} r={r * 1.9} fill="#FFD27D" opacity="0.22" />
              <ellipse cx={x} cy={y} rx={r} ry={r * 1.25} fill="#F29A38" />
              <ellipse cx={x} cy={y} rx={r * 0.55} ry={r * 1.05} fill="#FFE299" opacity="0.82" />
            </g>
          ))}
          <rect y="286" width="640" height="74" fill="#2A1C33" opacity="0.52" />
        </svg>
      );
  }
};
