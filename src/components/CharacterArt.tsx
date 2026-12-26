import React from 'react';

interface AvatarProps {
  className?: string;
}

/** Red Cuphead bust/portrait matching the classic yellow cover art */
export const CupheadAvatar: React.FC<AvatarProps> = ({ className = 'h-16 w-16' }) => (
  <svg viewBox="0 0 120 120" className={className} aria-label="Капхед">
    {/* Striped bent red-and-white straw */}
    <path
      d="M52 34 L42 12 L22 18"
      fill="none"
      stroke="#0e1117"
      strokeWidth="15"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M52 34 L42 12 L22 18"
      fill="none"
      stroke="#ffffff"
      strokeWidth="9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M52 34 L42 12 L22 18"
      fill="none"
      stroke="#dc2626"
      strokeWidth="9"
      strokeDasharray="6 6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Cup handle */}
    <path
      d="M34 52 C14 50, 12 84, 38 82"
      fill="none"
      stroke="#0e1117"
      strokeWidth="13"
      strokeLinecap="round"
    />
    <path
      d="M34 52 C14 50, 12 84, 38 82"
      fill="none"
      stroke="#f8fafc"
      strokeWidth="6.5"
      strokeLinecap="round"
    />
    {/* Ceramic cup head */}
    <path
      d="M30 34 Q28 92 60 92 Q92 92 90 34 Z"
      fill="#f8fafc"
      stroke="#0e1117"
      strokeWidth="4.8"
      strokeLinejoin="round"
    />
    {/* Top rim */}
    <ellipse cx="60" cy="34" rx="30" ry="7.5" fill="#f1f5f9" stroke="#0e1117" strokeWidth="4" />
    {/* Adjoining pie-cut eyes */}
    <ellipse cx="52" cy="56" rx="11" ry="14" fill="#ffffff" stroke="#0e1117" strokeWidth="3.2" />
    <ellipse cx="72" cy="56" rx="10" ry="13.5" fill="#ffffff" stroke="#0e1117" strokeWidth="3.2" />
    <ellipse cx="56" cy="57" rx="4.5" ry="8.5" fill="#0e1117" />
    <ellipse cx="74" cy="57" rx="4.2" ry="8" fill="#0e1117" />
    <polygon points="56,57 61,54 61,60" fill="#ffffff" />
    <polygon points="74,57 79,54 79,60" fill="#ffffff" />
    {/* Small red button nose */}
    <ellipse cx="81" cy="69" rx="6" ry="4.5" fill="#dc2626" stroke="#0e1117" strokeWidth="2.8" />
    {/* Happy grin with tongue */}
    <path d="M40 72 Q60 88 80 71 Q68 92 46 86 Z" fill="#0e1117" />
    <ellipse cx="58" cy="82" rx="8" ry="4.5" fill="#ef4444" />
    {/* Tiny red shorts collar badge */}
    <rect x="44" y="92" width="32" height="14" rx="5" fill="#dc2626" stroke="#0e1117" strokeWidth="4" />
  </svg>
);

/** Blue Mugman bust/portrait matching the attached cover image (big round blue nose, blue straw, blue shorts!) */
export const MugmanAvatar: React.FC<AvatarProps> = ({ className = 'h-16 w-16' }) => (
  <svg viewBox="0 0 120 120" className={className} aria-label="Магмэн">
    {/* Short straight blue-and-white striped straw */}
    <path
      d="M72 34 L82 14"
      fill="none"
      stroke="#0e1117"
      strokeWidth="15"
      strokeLinecap="round"
    />
    <path
      d="M72 34 L82 14"
      fill="none"
      stroke="#ffffff"
      strokeWidth="9"
      strokeLinecap="round"
    />
    <path
      d="M72 34 L82 14"
      fill="none"
      stroke="#2563eb"
      strokeWidth="9"
      strokeDasharray="6 6"
      strokeLinecap="round"
    />
    {/* Cup handle (right side for symmetry with Cuphead cover!) */}
    <path
      d="M86 52 C106 50, 108 84, 82 82"
      fill="none"
      stroke="#0e1117"
      strokeWidth="13"
      strokeLinecap="round"
    />
    <path
      d="M86 52 C106 50, 108 84, 82 82"
      fill="none"
      stroke="#f8fafc"
      strokeWidth="6.5"
      strokeLinecap="round"
    />
    {/* Ceramic mug head */}
    <path
      d="M30 34 Q28 92 60 92 Q92 92 90 34 Z"
      fill="#f8fafc"
      stroke="#0e1117"
      strokeWidth="4.8"
      strokeLinejoin="round"
    />
    {/* Top rim */}
    <ellipse cx="60" cy="34" rx="30" ry="7.5" fill="#e0f2fe" stroke="#0e1117" strokeWidth="4" />
    {/* Big round pie-cut eyes */}
    <ellipse cx="47" cy="56" rx="11" ry="14" fill="#ffffff" stroke="#0e1117" strokeWidth="3.2" />
    <ellipse cx="69" cy="56" rx="11.5" ry="14" fill="#ffffff" stroke="#0e1117" strokeWidth="3.2" />
    <ellipse cx="45" cy="57" rx="4.2" ry="8.5" fill="#0e1117" />
    <ellipse cx="65" cy="57" rx="4.5" ry="8.5" fill="#0e1117" />
    <polygon points="45,57 40,54 40,60" fill="#ffffff" />
    <polygon points="65,57 60,54 60,60" fill="#ffffff" />
    {/* Cheerful grin with red tongue */}
    <path d="M38 72 Q60 88 80 72 Q68 92 44 86 Z" fill="#0e1117" />
    <ellipse cx="56" cy="82" rx="8" ry="4.5" fill="#ef4444" />
    {/* Iconic BIG round sky-blue nose */}
    <ellipse cx="37" cy="65" rx="13.5" ry="10.5" fill="#38bdf8" stroke="#0e1117" strokeWidth="3.8" />
    <ellipse cx="33" cy="61" rx="4" ry="2.2" fill="#bae6fd" />
    {/* Blue shorts collar badge */}
    <rect x="44" y="92" width="32" height="14" rx="5" fill="#2563eb" stroke="#0e1117" strokeWidth="4" />
  </svg>
);

/** Full-body animated Mugman Join Card shown for 2 seconds when Player 2 enters! */
export const MugmanJoinCard: React.FC = () => (
  <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center p-4">
    <div className="animate-pop-in relative flex flex-col items-center overflow-hidden rounded-3xl border-[5px] border-[#0e1117] bg-gradient-to-b from-[#38bdf8] via-[#60a5fa] to-[#1d4ed8] px-8 py-6 shadow-[0_10px_0_#0e1117]">
      {/* Vintage spinning sunburst behind Mugman */}
      <svg
        viewBox="0 0 240 240"
        className="pointer-events-none absolute -top-12 h-72 w-72 opacity-25 animate-[spin_10s_linear_infinite]"
        aria-hidden="true"
      >
        {Array.from({ length: 12 }).map((_, i) => (
          <polygon
            key={i}
            points="120,120 105,0 135,0"
            fill="#fef08a"
            transform={`rotate(${i * 30} 120 120)`}
          />
        ))}
      </svg>

      <div className="relative z-10 rounded-xl border-[3px] border-[#0e1117] bg-[#facc15] px-4 py-1 text-xs font-black uppercase tracking-wider text-[#0e1117] shadow-[0_3px_0_#0e1117]">
        Игрок 2 присоединился!
      </div>

      {/* Full-body classic Mugman matching the attached cover illustration */}
      <svg viewBox="0 0 200 220" className="relative z-10 my-2 h-44 w-44 drop-shadow-[0_6px_0_rgba(14,17,23,0.45)]" aria-label="Магмэн">
        {/* Ground shadow */}
        <ellipse cx="100" cy="204" rx="54" ry="10" fill="#0e1117" opacity="0.35" />
        {/* White legs */}
        <path d="M84 148 L78 182" stroke="#0e1117" strokeWidth="17" strokeLinecap="round" />
        <path d="M84 148 L78 182" stroke="#f8fafc" strokeWidth="10" strokeLinecap="round" />
        <path d="M116 148 L122 182" stroke="#0e1117" strokeWidth="17" strokeLinecap="round" />
        <path d="M116 148 L122 182" stroke="#f8fafc" strokeWidth="10" strokeLinecap="round" />
        {/* Chunky blue shoes */}
        <path d="M46 196 C44 176, 80 174, 88 186 L88 200 Z" fill="#38bdf8" stroke="#0e1117" strokeWidth="4.5" strokeLinejoin="round" />
        <path d="M110 200 L110 186 C120 174, 158 176, 156 196 Z" fill="#38bdf8" stroke="#0e1117" strokeWidth="4.5" strokeLinejoin="round" />
        {/* Blue shorts */}
        <path d="M68 134 L132 134 L138 160 Q116 168 100 154 Q84 168 62 160 Z" fill="#60a5fa" stroke="#0e1117" strokeWidth="4.8" strokeLinejoin="round" />
        {/* Black torso */}
        <rect x="74" y="102" width="52" height="36" rx="14" fill="#0e1117" stroke="#0e1117" strokeWidth="4" />
        {/* Arms akimbo with puffy white gloves */}
        <path d="M74 114 Q46 116 56 138" fill="none" stroke="#0e1117" strokeWidth="14" strokeLinecap="round" />
        <path d="M126 114 Q154 116 144 138" fill="none" stroke="#0e1117" strokeWidth="14" strokeLinecap="round" />
        <circle cx="58" cy="142" r="14" fill="#ffffff" stroke="#0e1117" strokeWidth="4.2" />
        <circle cx="142" cy="142" r="14" fill="#ffffff" stroke="#0e1117" strokeWidth="4.2" />
        {/* Blue-and-white straight straw */}
        <path d="M116 40 L128 10" stroke="#0e1117" strokeWidth="19" strokeLinecap="round" />
        <path d="M116 40 L128 10" stroke="#ffffff" strokeWidth="12" strokeLinecap="round" />
        <path d="M116 40 L128 10" stroke="#2563eb" strokeWidth="12" strokeDasharray="8 8" strokeLinecap="round" />
        {/* Handle */}
        <path d="M138 62 C164 60, 166 102, 134 100" fill="none" stroke="#0e1117" strokeWidth="16" strokeLinecap="round" />
        <path d="M138 62 C164 60, 166 102, 134 100" fill="none" stroke="#f8fafc" strokeWidth="8.5" strokeLinecap="round" />
        {/* Mug head */}
        <path d="M58 40 Q56 110 100 110 Q144 110 142 40 Z" fill="#f8fafc" stroke="#0e1117" strokeWidth="5.2" strokeLinejoin="round" />
        <ellipse cx="100" cy="40" rx="42" ry="9" fill="#e0f2fe" stroke="#0e1117" strokeWidth="4.5" />
        {/* Eyes */}
        <ellipse cx="83" cy="68" rx="14" ry="18" fill="#ffffff" stroke="#0e1117" strokeWidth="3.8" />
        <ellipse cx="111" cy="68" rx="15" ry="18" fill="#ffffff" stroke="#0e1117" strokeWidth="3.8" />
        <ellipse cx="80" cy="70" rx="5.5" ry="10.5" fill="#0e1117" />
        <ellipse cx="106" cy="70" rx="6" ry="10.5" fill="#0e1117" />
        <polygon points="80,70 74,66 74,74" fill="#ffffff" />
        <polygon points="106,70 100,66 100,74" fill="#ffffff" />
        {/* Big open happy grin */}
        <path d="M72 86 Q100 106 126 86 Q112 108 78 102 Z" fill="#0e1117" />
        <ellipse cx="95" cy="98" rx="10" ry="5.5" fill="#ef4444" />
        {/* Big round sky-blue nose */}
        <ellipse cx="67" cy="79" rx="18" ry="13.5" fill="#38bdf8" stroke="#0e1117" strokeWidth="4.5" />
        <ellipse cx="62" cy="74" rx="5" ry="3" fill="#bae6fd" />
      </svg>

      <div
        className="relative z-10 font-display text-3xl sm:text-4xl font-black tracking-wide text-white"
        style={{
          textShadow: '0 4px 0 #0e1117',
          WebkitTextStroke: '1.8px #0e1117',
        }}
      >
        МАГМЭН
      </div>
      <div className="relative z-10 mt-1 text-xs font-extrabold text-white/95 drop-shadow">
        Геймпад — Магмэн · Клавиатура — Капхед
      </div>
    </div>
  </div>
);
