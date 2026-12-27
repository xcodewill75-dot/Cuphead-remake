import React from 'react';

interface AvatarProps {
  className?: string;
}

/** 1930s Disney monochrome rubber-hose Cuphead portrait */
export const CupheadAvatar: React.FC<AvatarProps> = ({ className = 'h-16 w-16' }) => (
  <svg viewBox="0 0 120 120" className={className} aria-label="Капхед">
    {/* Striped bent straw */}
    <path
      d="M52 34 L42 12 L22 18"
      fill="none"
      stroke="#131311"
      strokeWidth="15"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M52 34 L42 12 L22 18"
      fill="none"
      stroke="#f2efe7"
      strokeWidth="9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M52 34 L42 12 L22 18"
      fill="none"
      stroke="#383631"
      strokeWidth="9"
      strokeDasharray="6 6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Cup handle */}
    <path
      d="M34 52 C14 50, 12 84, 38 82"
      fill="none"
      stroke="#131311"
      strokeWidth="13"
      strokeLinecap="round"
    />
    <path
      d="M34 52 C14 50, 12 84, 38 82"
      fill="none"
      stroke="#e6e2d8"
      strokeWidth="6.5"
      strokeLinecap="round"
    />
    {/* Ceramic cup head */}
    <path
      d="M30 34 Q28 92 60 92 Q92 92 90 34 Z"
      fill="#f2efe7"
      stroke="#131311"
      strokeWidth="4.8"
      strokeLinejoin="round"
    />
    {/* Hand-shaded crescent */}
    <path
      d="M34 38 Q33 86 58 89 Q44 74 44 38 Z"
      fill="#cac6bc"
    />
    {/* Top rim */}
    <ellipse cx="60" cy="34" rx="30" ry="7.5" fill="#e6e2d8" stroke="#131311" strokeWidth="4" />
    {/* Classic 1928 solid black oval pie-cut eyes */}
    <ellipse cx="52" cy="56" rx="7" ry="13.5" fill="#131311" />
    <ellipse cx="73" cy="56" rx="6.5" ry="13" fill="#131311" />
    <polygon points="54,56 60,52 60,60" fill="#f2efe7" />
    <polygon points="75,56 80,52 80,60" fill="#f2efe7" />
    {/* Dark button nose */}
    <ellipse cx="81" cy="69" rx="6.2" ry="4.5" fill="#131311" />
    {/* Happy grin */}
    <path d="M40 72 Q60 88 80 71 Q68 92 46 86 Z" fill="#131311" />
    <ellipse cx="58" cy="82" rx="8" ry="4.2" fill="#97938a" />
    {/* Vintage button shorts badge */}
    <rect x="42" y="92" width="36" height="16" rx="6" fill="#e6e2d8" stroke="#131311" strokeWidth="4" />
    <ellipse cx="53" cy="100" rx="3.4" ry="4.2" fill="#131311" />
    <ellipse cx="67" cy="100" rx="3.4" ry="4.2" fill="#131311" />
  </svg>
);

/** 1930s Disney monochrome rubber-hose Mugman portrait */
export const MugmanAvatar: React.FC<AvatarProps> = ({ className = 'h-16 w-16' }) => (
  <svg viewBox="0 0 120 120" className={className} aria-label="Магмэн">
    {/* Short straight striped straw */}
    <path d="M72 34 L82 14" fill="none" stroke="#131311" strokeWidth="15" strokeLinecap="round" />
    <path d="M72 34 L82 14" fill="none" stroke="#f2efe7" strokeWidth="9" strokeLinecap="round" />
    <path
      d="M72 34 L82 14"
      fill="none"
      stroke="#8d8980"
      strokeWidth="9"
      strokeDasharray="6 6"
      strokeLinecap="round"
    />
    {/* Cup handle */}
    <path d="M86 52 C106 50, 108 84, 82 82" fill="none" stroke="#131311" strokeWidth="13" strokeLinecap="round" />
    <path d="M86 52 C106 50, 108 84, 82 82" fill="none" stroke="#e6e2d8" strokeWidth="6.5" strokeLinecap="round" />
    {/* Ceramic mug head */}
    <path
      d="M30 34 Q28 92 60 92 Q92 92 90 34 Z"
      fill="#f2efe7"
      stroke="#131311"
      strokeWidth="4.8"
      strokeLinejoin="round"
    />
    <path d="M86 38 Q87 86 62 89 Q76 74 76 38 Z" fill="#cac6bc" />
    {/* Top rim */}
    <ellipse cx="60" cy="34" rx="30" ry="7.5" fill="#e6e2d8" stroke="#131311" strokeWidth="4" />
    {/* Classic 1928 solid black oval pie-cut eyes */}
    <ellipse cx="47" cy="56" rx="6.8" ry="13.5" fill="#131311" />
    <ellipse cx="68" cy="56" rx="7.2" ry="13.5" fill="#131311" />
    <polygon points="45,56 39,52 39,60" fill="#f2efe7" />
    <polygon points="66,56 60,52 60,60" fill="#f2efe7" />
    {/* Cheerful grin */}
    <path d="M38 72 Q60 88 80 72 Q68 92 44 86 Z" fill="#131311" />
    <ellipse cx="56" cy="82" rx="8" ry="4.2" fill="#97938a" />
    {/* Iconic BIG round vintage nose */}
    <ellipse cx="37" cy="65" rx="13.5" ry="10.5" fill="#cac6bc" stroke="#131311" strokeWidth="3.8" />
    <ellipse cx="33" cy="61" rx="4" ry="2.2" fill="#f2efe7" />
    {/* White button shorts badge */}
    <rect x="42" y="92" width="36" height="16" rx="6" fill="#f2efe7" stroke="#131311" strokeWidth="4" />
    <ellipse cx="53" cy="100" rx="3.4" ry="4.2" fill="#131311" />
    <ellipse cx="67" cy="100" rx="3.4" ry="4.2" fill="#131311" />
  </svg>
);

/** Full-body 1930s monochrome Mugman Join Card shown briefly when Player 2 enters! */
export const MugmanJoinCard: React.FC = () => (
  <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center p-4">
    <div className="animate-pop-in relative flex flex-col items-center overflow-hidden rounded-[2rem] border-[5px] border-[#131311] bg-gradient-to-b from-[#d8d4ca] via-[#b8b4aa] to-[#7c7970] px-8 py-6 shadow-[0_10px_0_#131311]">
      {/* Vintage spinning film sunburst behind Mugman */}
      <svg
        viewBox="0 0 240 240"
        className="pointer-events-none absolute -top-12 h-72 w-72 opacity-25 animate-[spin_10s_linear_infinite]"
        aria-hidden="true"
      >
        {Array.from({ length: 12 }).map((_, i) => (
          <polygon
            key={i}
            points="120,120 105,0 135,0"
            fill="#f2efe7"
            transform={`rotate(${i * 30} 120 120)`}
          />
        ))}
      </svg>

      <div className="relative z-10 rounded-xl border-[3px] border-[#131311] bg-[#f2efe7] px-4 py-1 text-xs font-black uppercase tracking-wider text-[#131311] shadow-[0_3px_0_#131311]">
        Игрок 2 присоединился!
      </div>

      {/* Full-body 1930s Steamboat Willie rubber-hose Mugman */}
      <svg viewBox="0 0 200 220" className="relative z-10 my-2 h-44 w-44 drop-shadow-[0_6px_0_rgba(19,19,17,0.45)]" aria-label="Магмэн">
        <ellipse cx="100" cy="204" rx="54" ry="10" fill="#131311" opacity="0.32" />
        {/* Curved rubber-hose legs */}
        <path d="M84 148 Q74 166 78 184" fill="none" stroke="#131311" strokeWidth="12" strokeLinecap="round" />
        <path d="M116 148 Q126 166 122 184" fill="none" stroke="#131311" strokeWidth="12" strokeLinecap="round" />
        {/* Oversized rounded vintage boots */}
        <path d="M44 198 C42 174, 82 172, 90 186 L90 202 Z" fill="#f2efe7" stroke="#131311" strokeWidth="4.5" strokeLinejoin="round" />
        <path d="M108 202 L108 186 C118 172, 160 174, 158 198 Z" fill="#f2efe7" stroke="#131311" strokeWidth="4.5" strokeLinejoin="round" />
        {/* White Steamboat Willie button shorts */}
        <path d="M66 132 L134 132 L140 160 Q116 168 100 154 Q84 168 60 160 Z" fill="#f2efe7" stroke="#131311" strokeWidth="4.8" strokeLinejoin="round" />
        <ellipse cx="86" cy="147" rx="5.5" ry="7.2" fill="#131311" />
        <ellipse cx="114" cy="147" rx="5.5" ry="7.2" fill="#131311" />
        {/* Solid ink upper torso */}
        <rect x="74" y="102" width="52" height="36" rx="14" fill="#131311" stroke="#131311" strokeWidth="4" />
        {/* Rubber-hose arms with puffy vintage gloves */}
        <path d="M74 114 Q44 116 56 138" fill="none" stroke="#131311" strokeWidth="12" strokeLinecap="round" />
        <path d="M126 114 Q156 116 144 138" fill="none" stroke="#131311" strokeWidth="12" strokeLinecap="round" />
        <circle cx="58" cy="142" r="14" fill="#f2efe7" stroke="#131311" strokeWidth="4.2" />
        <circle cx="142" cy="142" r="14" fill="#f2efe7" stroke="#131311" strokeWidth="4.2" />
        {/* Straight striped straw */}
        <path d="M116 40 L128 10" stroke="#131311" strokeWidth="19" strokeLinecap="round" />
        <path d="M116 40 L128 10" stroke="#f2efe7" strokeWidth="12" strokeLinecap="round" />
        <path d="M116 40 L128 10" stroke="#8d8980" strokeWidth="12" strokeDasharray="8 8" strokeLinecap="round" />
        {/* Handle */}
        <path d="M138 62 C164 60, 166 102, 134 100" fill="none" stroke="#131311" strokeWidth="16" strokeLinecap="round" />
        <path d="M138 62 C164 60, 166 102, 134 100" fill="none" stroke="#e6e2d8" strokeWidth="8.5" strokeLinecap="round" />
        {/* Mug head */}
        <path d="M58 40 Q56 110 100 110 Q144 110 142 40 Z" fill="#f2efe7" stroke="#131311" strokeWidth="5.2" strokeLinejoin="round" />
        <ellipse cx="100" cy="40" rx="42" ry="9" fill="#e6e2d8" stroke="#131311" strokeWidth="4.5" />
        {/* Solid black oval pie-cut eyes */}
        <ellipse cx="83" cy="68" rx="9" ry="17" fill="#131311" />
        <ellipse cx="111" cy="68" rx="9.5" ry="17" fill="#131311" />
        <polygon points="80,68 72,63 72,73" fill="#f2efe7" />
        <polygon points="108,68 100,63 100,73" fill="#f2efe7" />
        {/* Grin */}
        <path d="M72 86 Q100 106 126 86 Q112 108 78 102 Z" fill="#131311" />
        <ellipse cx="95" cy="98" rx="10" ry="5.5" fill="#97938a" />
        {/* Big round nose */}
        <ellipse cx="67" cy="79" rx="18" ry="13.5" fill="#cac6bc" stroke="#131311" strokeWidth="4.5" />
        <ellipse cx="62" cy="74" rx="5" ry="3" fill="#f2efe7" />
      </svg>

      <div
        className="relative z-10 font-display text-3xl sm:text-4xl font-black tracking-wide text-[#f2efe7]"
        style={{
          textShadow: '0 4px 0 #131311',
          WebkitTextStroke: '1.8px #131311',
        }}
      >
        МАГМЭН
      </div>
      <div className="relative z-10 mt-1 text-xs font-extrabold text-[#131311]">
        Геймпад — Магмэн · Клавиатура — Капхед
      </div>
    </div>
  </div>
);
