import React, { useEffect, useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { computeCompletionPercent } from '../game/catalog';
import { gamepadReader } from '../game/gamepad';
import { SAVE_SLOTS, hasSlotData, loadSave } from '../game/storage';
import { SaveData, SaveSlotId } from '../game/types';

interface TitleScreenProps {
  onSelectSlot: (slot: SaveSlotId, data: SaveData) => void;
  onDeleteSlot: (slot: SaveSlotId) => void;
  onOpenSettings: () => void;
  onOpenMultiplayer?: () => void;
  onOpenStory?: () => void;
  onUnlockAudio: () => void;
}

type MenuStage = 'intro' | 'menu' | 'slots' | 'exited';

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onSelectSlot,
  onDeleteSlot,
  onOpenSettings,
  onOpenMultiplayer,
  onOpenStory,
  onUnlockAudio,
}) => {
  const [stage, setStage] = useState<MenuStage>('intro');
  const [menuIndex, setMenuIndex] = useState(0);
  const [slotIndex, setSlotIndex] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState<SaveSlotId | null>(null);
  const [slotsRefresh, setSlotsRefresh] = useState(0);

  // Load slot summaries cleanly whenever slots view is shown or updated
  const slotSummaries = SAVE_SLOTS.map((s) => {
    void slotsRefresh;
    const data = loadSave(s.id);
    const hasData = hasSlotData(s.id);
    const pct = computeCompletionPercent(data);
    return {
      ...s,
      data,
      hasData,
      pct,
    };
  });

  // Press any key on intro to enter the gray Cuphead main menu
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      onUnlockAudio();
      if (stage === 'intro') {
        e.preventDefault();
        setStage('menu');
        return;
      }
      if (stage === 'menu') {
        if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          setMenuIndex((i) => (i + 2) % 3);
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          setMenuIndex((i) => (i + 1) % 3);
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          if (menuIndex === 0) setStage('slots');
          else if (menuIndex === 1) onOpenSettings();
          else handleExit();
        }
      } else if (stage === 'slots') {
        if (e.code === 'Escape') {
          setConfirmDelete(null);
          setStage('menu');
        } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          setSlotIndex((i) => (i + 2) % 3);
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          setSlotIndex((i) => (i + 1) % 3);
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          const chosen = slotSummaries[slotIndex];
          if (chosen) onSelectSlot(chosen.id, chosen.data);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Gamepad navigation on title screen (any button enters menu; D-Pad/Stick + A/B navigate)
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const gp = gamepadReader.poll();
      if (gp.connected) {
        if (stage === 'intro' && gp.anyButtonPressed) {
          onUnlockAudio();
          setStage('menu');
        } else if (stage === 'menu') {
          if (gp.upPressed) setMenuIndex((i) => (i + 2) % 3);
          else if (gp.downPressed) setMenuIndex((i) => (i + 1) % 3);
          else if (gp.confirmPressed) {
            onUnlockAudio();
            if (menuIndex === 0) setStage('slots');
            else if (menuIndex === 1) onOpenSettings();
            else handleExit();
          }
        } else if (stage === 'slots') {
          if (gp.backPressed) {
            setConfirmDelete(null);
            setStage('menu');
          } else if (gp.upPressed || gp.leftPressed) {
            setSlotIndex((i) => (i + 2) % 3);
          } else if (gp.downPressed || gp.rightPressed) {
            setSlotIndex((i) => (i + 1) % 3);
          } else if (gp.confirmPressed) {
            const chosen = slotSummaries[slotIndex];
            if (chosen) {
              onUnlockAudio();
              onSelectSlot(chosen.id, chosen.data);
            }
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  const handleExit = () => {
    setStage('exited');
    try {
      window.close();
    } catch {
      // Browsers may block closing non-script tabs; keep the curtain screen
    }
  };

  if (stage === 'exited') {
    return (
      <div className="relative flex h-[100dvh] w-full flex-col items-center justify-center bg-[#1c0707] px-6 text-center text-[#f3e5ab]">
        <h1 className="font-display text-3xl sm:text-5xl font-black tracking-tight text-[#eab308]">
          До встречи!
        </h1>
        <p className="mt-3 max-w-sm text-sm sm:text-base font-medium text-[#fef3c7]/80">
          Игра закрыта. Вы можете закрыть эту вкладку браузера или вернуться в меню.
        </p>
        <button
          type="button"
          onClick={() => setStage('intro')}
          className="mt-7 rounded-xl border-2 border-[#f3e5ab]/70 bg-transparent px-6 py-2.5 text-sm font-bold text-[#f3e5ab] transition hover:bg-[#f3e5ab]/15"
        >
          Вернуться на заставку
        </button>
      </div>
    );
  }

  return (
    <div
      className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#0c0c0a]"
      onPointerDown={() => {
        onUnlockAudio();
        if (stage === 'intro') setStage('menu');
      }}
    >
      {/* Rounded 1928–1930 Steamboat Willie silver-gelatin film gate frame */}
      <div className="disney-1930-film relative flex h-full w-full items-center justify-center overflow-hidden rounded-[2.2rem] sm:rounded-[3.2rem] border-[6px] sm:border-[10px] border-[#0c0c0a] bg-[#2a2926]">
        {/* Rotating Monochrome Silver-Gelatin Sunburst Rays */}
        <div
          aria-hidden="true"
          className="animate-sunburst pointer-events-none absolute left-1/2 top-[62%] h-[240vmax] w-[240vmax] opacity-90"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, #b8b5ac 0deg 9deg, #4b4944 9deg 18deg, #8e8b82 18deg 27deg, #32312d 27deg 36deg)',
          }}
        />

        {/* Soft ivory projector center glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 68%, rgba(242, 239, 231, 0.88) 0%, rgba(190, 187, 178, 0.32) 32%, rgba(26, 26, 23, 0.72) 78%, rgba(12, 12, 10, 0.96) 100%)',
          }}
        />

        {/* Subtle animated celluloid grain & projector hair scratches */}
        <div
          aria-hidden="true"
          className="animate-vintage-grain pointer-events-none absolute inset-0 mix-blend-overlay"
          style={{
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px), radial-gradient(rgba(0,0,0,0.55) 1px, transparent 1px), linear-gradient(90deg, transparent 22%, rgba(20,20,18,0.26) 22.15%, transparent 22.3%, transparent 74%, rgba(245,243,235,0.22) 74.12%, transparent 74.25%)',
            backgroundSize: '18px 18px, 18px 18px, 100% 100%',
            backgroundPosition: '0 0, 9px 9px, 0 0',
          }}
        />

      {/* Full vector Cuphead Remake title illustration */}
      <svg
        viewBox="0 0 1280 720"
        className="relative z-10 h-full w-full max-w-[1440px] select-none"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="CupHead Remake заставка с танцующими героями"
      >
        <defs>
          <linearGradient id="goldTitle" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="52%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#ca8a04" />
          </linearGradient>
          <linearGradient id="drumRed" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#b91c1c" />
            <stop offset="50%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </linearGradient>
          <linearGradient id="drumBlue" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0369a1" />
            <stop offset="50%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#0c4a6e" />
          </linearGradient>
          <filter id="inkDrop" x="-10%" y="-10%" width="120%" height="125%">
            <feDropShadow dx="0" dy="8" stdDeviation="0" floodColor="#1c0707" floodOpacity="0.9" />
          </filter>
        </defs>

          {/* HUGE arched 1930s monochrome CUPHEAD title */}
          <g filter="url(#inkDrop)">
            <text
              x="640"
              y="245"
              textAnchor="middle"
              fontFamily="'Unbounded', Georgia, serif"
              fontWeight="900"
              fontSize="162"
              letterSpacing="4"
              fill="#f2efe7"
              stroke="#131311"
              strokeWidth="12"
              paintOrder="stroke fill"
              transform="scale(1, 1.18) translate(0, -28)"
            >
              CUPHEAD
            </text>
          </g>

          {/* Classic angled REMAKE subtitle */}
          <g transform="translate(612, 312) rotate(-8)">
            <text
              x="0"
              y="0"
              textAnchor="middle"
              fontFamily="'Unbounded', sans-serif"
              fontWeight="900"
              fontSize="44"
              letterSpacing="2"
              fill="#e6e2d8"
              stroke="#131311"
              strokeWidth="11"
              paintOrder="stroke fill"
            >
              REMAKE · 1930
            </text>
          </g>

        {/* Carnival striped cylinder drums at the bottom */}
        <g stroke="#1c0707" strokeWidth="7" strokeLinejoin="round">
          {/* Far left low drum rim */}
          <path d="M120 720 L185 650 L315 650 L350 720 Z" fill="#f8fafc" />
          <path d="M170 720 L215 650 L275 650 L290 720 Z" fill="url(#drumBlue)" />

          {/* Far right low drum rim */}
          <path d="M1040 720 L1080 650 L1210 650 L1255 720 Z" fill="url(#drumRed)" />
          <path d="M1105 720 L1130 650 L1175 650 L1195 720 Z" fill="#f8fafc" />

          {/* Center foreground curved carnival drum */}
          <path d="M510 720 Q650 560 830 720 Z" fill="#f8fafc" />
          <path d="M565 720 Q625 610 665 610 L665 720 Z" fill="url(#drumRed)" />
          <path d="M695 720 L695 612 Q738 616 785 720 Z" fill="url(#drumBlue)" />
          <path d="M540 720 Q650 582 795 720" fill="none" stroke="#1c0707" strokeWidth="8" />

          {/* Left tall striped pedestal under Cuphead */}
          <g>
            <path d="M270 720 L288 575 L560 565 L580 720 Z" fill="#f8fafc" />
            <path d="M312 720 L326 574 L394 571 L386 720 Z" fill="url(#drumRed)" />
            <path d="M446 720 L452 569 L516 567 L522 720 Z" fill="url(#drumBlue)" />
            <ellipse cx="424" cy="570" rx="138" ry="26" fill="#fef2f2" />
            <ellipse cx="424" cy="570" rx="112" ry="18" fill="none" stroke="#dc2626" strokeWidth="8" strokeDasharray="24 22" />
          </g>

          {/* Right tall striped pedestal under Ms. Chalice */}
          <g>
            <path d="M700 720 L718 575 L990 570 L1010 720 Z" fill="#f8fafc" />
            <path d="M742 720 L756 574 L824 573 L818 720 Z" fill="url(#drumBlue)" />
            <path d="M876 720 L884 572 L948 571 L954 720 Z" fill="url(#drumRed)" />
            <ellipse cx="854" cy="572" rx="138" ry="26" fill="#f0f9ff" />
            <ellipse cx="854" cy="572" rx="112" ry="18" fill="none" stroke="#0284c7" strokeWidth="8" strokeDasharray="24 22" />
          </g>
        </g>

        {/* Dancing Hero 1: Cuphead (left) */}
        <g transform="translate(415, 560)">
          <g className="animate-dance-left">
            {/* Soft contact shadow on pedestal */}
            <ellipse cx="0" cy="4" rx="92" ry="18" fill="#1c0707" opacity="0.28" />

            {/* White stick legs */}
            <line x1="-26" y1="-118" x2="-48" y2="-40" stroke="#1c0707" strokeWidth="26" strokeLinecap="round" />
            <line x1="-26" y1="-118" x2="-48" y2="-40" stroke="#f1f5f9" strokeWidth="14" strokeLinecap="round" />
            <line x1="28" y1="-118" x2="54" y2="-36" stroke="#1c0707" strokeWidth="26" strokeLinecap="round" />
            <line x1="28" y1="-118" x2="54" y2="-36" stroke="#f1f5f9" strokeWidth="14" strokeLinecap="round" />

            {/* Chunky brown shoes */}
            <g stroke="#1c0707" strokeWidth="8" strokeLinejoin="round">
              <path d="M-112 -26 Q-112 -64 -58 -60 Q-16 -56 -16 -22 Q-16 0 -70 0 Q-112 0 -112 -26 Z" fill="#92400e" />
              <path d="M-98 -32 Q-76 -46 -40 -42" fill="none" stroke="#b45309" strokeWidth="6" strokeLinecap="round" />
              <path d="M16 -18 Q16 -56 68 -56 Q116 -56 116 -20 Q116 4 64 4 Q16 4 16 -18 Z" fill="#a16207" />
              <path d="M36 -30 Q62 -44 96 -36" fill="none" stroke="#ca8a04" strokeWidth="6" strokeLinecap="round" />
            </g>

            {/* White Steamboat Willie button shorts */}
            <path
              d="M-56 -180 L58 -180 Q70 -122 50 -106 L12 -106 L0 -128 L-12 -106 L-52 -106 Q-70 -124 -56 -180 Z"
              fill="#f2efe7"
              stroke="#131311"
              strokeWidth="8"
              strokeLinejoin="round"
            />
            <ellipse cx="-22" cy="-148" rx="11" ry="15" fill="#131311" />
            <ellipse cx="22" cy="-148" rx="11" ry="15" fill="#131311" />

            {/* Rubber-hose arms hands-on-hips */}
            <path
              d="M-46 -224 C-118 -232 -118 -164 -68 -144"
              fill="none"
              stroke="#1c0707"
              strokeWidth="26"
              strokeLinecap="round"
            />
            <path
              d="M46 -224 C118 -232 118 -164 68 -144"
              fill="none"
              stroke="#1c0707"
              strokeWidth="26"
              strokeLinecap="round"
            />

            {/* Black torso */}
            <rect x="-54" y="-238" width="108" height="68" rx="22" fill="#0f172a" stroke="#1c0707" strokeWidth="8" />

            {/* White cartoon gloves resting on hips */}
            <g fill="#ffffff" stroke="#1c0707" strokeWidth="7">
              <circle cx="-68" cy="-148" r="24" />
              <circle cx="68" cy="-148" r="24" />
              <path d="M-76 -156 L-64 -144 M64 -144 L76 -156" stroke="#1c0707" strokeWidth="4" strokeLinecap="round" />
            </g>

            {/* Back cup handle */}
            <path
              d="M-84 -338 C-146 -344 -146 -250 -78 -254"
              fill="none"
              stroke="#1c0707"
              strokeWidth="30"
              strokeLinecap="round"
            />
            <path
              d="M-84 -338 C-146 -344 -146 -250 -78 -254"
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="15"
              strokeLinecap="round"
            />

            {/* Red & white striped bendy straw */}
            <path
              d="M-26 -372 L-48 -424 L-112 -440"
              fill="none"
              stroke="#1c0707"
              strokeWidth="42"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M-26 -372 L-48 -424 L-112 -440"
              fill="none"
              stroke="#ffffff"
              strokeWidth="26"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M-26 -372 L-48 -424 L-112 -440"
              fill="none"
              stroke="#dc2626"
              strokeWidth="26"
              strokeDasharray="18 18"
              strokeLinecap="butt"
              strokeLinejoin="round"
            />

            {/* White ceramic cup head */}
            <path
              d="M-92 -376 Q-96 -228 0 -224 Q96 -228 96 -376 Z"
              fill="#f8fafc"
              stroke="#1c0707"
              strokeWidth="9"
              strokeLinejoin="round"
            />
            {/* Cool cel shadow */}
            <path
              d="M-86 -368 Q-86 -240 -22 -232 Q-52 -280 -50 -368 Z"
              fill="#cbd5e1"
            />
            {/* Top rim opening */}
            <ellipse cx="2" cy="-376" rx="94" ry="20" fill="#e2e8f0" stroke="#1c0707" strokeWidth="8" />

            {/* Huge 1928 Steamboat Willie solid black oval pie-cut eyes */}
            <ellipse cx="-22" cy="-320" rx="22" ry="40" fill="#131311" />
            <ellipse cx="42" cy="-320" rx="19" ry="38" fill="#131311" />
            <polygon points="-14,-322 4,-336 4,-308" fill="#f2efe7" />
            <polygon points="48,-322 63,-335 63,-309" fill="#f2efe7" />

            {/* Dark button nose */}
            <ellipse cx="14" cy="-296" rx="18" ry="12" fill="#131311" stroke="#131311" strokeWidth="6" />

            {/* Confident smirk */}
            <path
              d="M-40 -276 Q10 -248 56 -272"
              fill="none"
              stroke="#1c0707"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path d="M-43 -272 L-35 -282" stroke="#1c0707" strokeWidth="6" strokeLinecap="round" />
          </g>
        </g>

        {/* Dancing Hero 2: Ms. Chalice (right) */}
        <g transform="translate(862, 560)">
          <g className="animate-dance-right">
            {/* Soft contact shadow */}
            <ellipse cx="0" cy="4" rx="90" ry="18" fill="#1c0707" opacity="0.28" />

            {/* Pale-yellow legs */}
            <line x1="-24" y1="-112" x2="-46" y2="-38" stroke="#1c0707" strokeWidth="24" strokeLinecap="round" />
            <line x1="-24" y1="-112" x2="-46" y2="-38" stroke="#fef08a" strokeWidth="12" strokeLinecap="round" />
            <line x1="28" y1="-112" x2="52" y2="-38" stroke="#1c0707" strokeWidth="24" strokeLinecap="round" />
            <line x1="28" y1="-112" x2="52" y2="-38" stroke="#fef08a" strokeWidth="12" strokeLinecap="round" />

            {/* Golden rounded flat shoes */}
            <g stroke="#1c0707" strokeWidth="8">
              <ellipse cx="-66" cy="-18" rx="44" ry="20" fill="#eab308" />
              <ellipse cx="66" cy="-18" rx="44" ry="20" fill="#f59e0b" />
            </g>

            {/* Ruffled white lace under-skirt */}
            <path
              d="M-64 -116 Q-46 -96 -28 -110 Q-10 -94 10 -110 Q30 -94 48 -110 Q66 -98 68 -118 L-64 -118 Z"
              fill="#f8fafc"
              stroke="#1c0707"
              strokeWidth="6"
            />
            {/* Sky-blue skirt */}
            <path
              d="M-56 -178 L56 -178 Q88 -136 74 -112 Q40 -100 0 -110 Q-40 -100 -74 -112 Q-88 -136 -56 -178 Z"
              fill="#7dd3fc"
              stroke="#1c0707"
              strokeWidth="8"
              strokeLinejoin="round"
            />

            {/* Rubber-hose arms hands-on-hips */}
            <path
              d="M-46 -218 C-112 -224 -110 -164 -66 -144"
              fill="none"
              stroke="#1c0707"
              strokeWidth="25"
              strokeLinecap="round"
            />
            <path
              d="M46 -218 C112 -224 110 -164 66 -144"
              fill="none"
              stroke="#1c0707"
              strokeWidth="25"
              strokeLinecap="round"
            />

            {/* Black torso */}
            <rect x="-50" y="-232" width="100" height="62" rx="22" fill="#0f172a" stroke="#1c0707" strokeWidth="8" />

            {/* White gloves */}
            <g fill="#ffffff" stroke="#1c0707" strokeWidth="7">
              <circle cx="-66" cy="-148" r="22" />
              <circle cx="66" cy="-148" r="22" />
            </g>

            {/* Twin ornate golden chalice curl handles */}
            <g fill="none" strokeLinecap="round">
              <path d="M-84 -352 C-152 -376 -146 -272 -84 -280" stroke="#1c0707" strokeWidth="28" />
              <path d="M-84 -352 C-152 -376 -146 -272 -84 -280" stroke="#f59e0b" strokeWidth="14" />
              <path d="M84 -352 C152 -376 146 -272 84 -280" stroke="#1c0707" strokeWidth="28" />
              <path d="M84 -352 C152 -376 146 -272 84 -280" stroke="#f59e0b" strokeWidth="14" />
            </g>

            {/* Gold & white striped straw */}
            <path
              d="M44 -384 L74 -444"
              fill="none"
              stroke="#1c0707"
              strokeWidth="36"
              strokeLinecap="round"
            />
            <path
              d="M44 -384 L74 -444"
              fill="none"
              stroke="#fefce8"
              strokeWidth="22"
              strokeLinecap="round"
            />
            <path
              d="M44 -384 L74 -444"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="22"
              strokeDasharray="16 14"
            />

            {/* Cream-yellow chalice head */}
            <path
              d="M-88 -372 Q-92 -224 0 -222 Q92 -224 88 -372 Z"
              fill="#fef08a"
              stroke="#1c0707"
              strokeWidth="9"
            />
            {/* Warm golden rim band */}
            <rect x="-98" y="-392" width="196" height="28" rx="12" fill="#f59e0b" stroke="#1c0707" strokeWidth="8" />

            {/* 1928 solid black oval pie-cut eyes + lashes */}
            <ellipse cx="-32" cy="-316" rx="18" ry="34" fill="#131311" />
            <ellipse cx="32" cy="-316" rx="18" ry="34" fill="#131311" />
            <polygon points="-26,-318 -11,-330 -11,-306" fill="#f2efe7" />
            <polygon points="38,-318 52,-330 52,-306" fill="#f2efe7" />
            {/* Lashes */}
            <g stroke="#131311" strokeWidth="5.5" strokeLinecap="round">
              <line x1="-50" y1="-336" x2="-68" y2="-350" />
              <line x1="-52" y1="-320" x2="-72" y2="-326" />
              <line x1="50" y1="-336" x2="68" y2="-350" />
              <line x1="52" y1="-320" x2="72" y2="-326" />
            </g>

            {/* Golden button nose & tiny cheek mole */}
            <ellipse cx="-4" cy="-296" rx="15" ry="11" fill="#f59e0b" stroke="#1c0707" strokeWidth="5.5" />
            <circle cx="-62" cy="-276" r="4" fill="#1c0707" />

            {/* Joyful open grin with red tongue */}
            <path
              d="M-38 -276 Q0 -256 38 -276 Q22 -236 -4 -236 Q-28 -236 -38 -276 Z"
              fill="#1c0707"
            />
            <ellipse cx="0" cy="-248" rx="18" ry="10" fill="#ef4444" />
          </g>
        </g>
      </svg>
      </div>

      {/* Bottom Press Any Button prompt on intro */}
      {stage === 'intro' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-8 z-20 flex justify-center px-4">
          <div
            className="animate-press-blink font-display text-center text-base sm:text-2xl font-black tracking-wide text-[#f2efe7]"
            style={{
              textShadow: '0 4px 0 #131311, 0 0 18px rgba(0,0,0,0.8)',
              WebkitTextStroke: '1px #131311',
            }}
          >
            Нажми любую кнопку
          </div>
        </div>
      )}

      {/* Grayish Semi-Transparent Classic Main Menu with 3 White Buttons */}
      {stage === 'menu' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#1f242c]/62 p-4 backdrop-blur-[2px]"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="animate-pop-in flex w-full max-w-xs flex-col items-center gap-3 rounded-2xl border border-white/15 bg-[#373c44]/88 px-8 py-9 shadow-2xl">
            <button
              type="button"
              onMouseEnter={() => setMenuIndex(0)}
              onClick={() => setStage('slots')}
              className={`w-full rounded-lg py-2.5 text-center font-display text-xl sm:text-2xl font-extrabold tracking-wide transition ${
                menuIndex === 0
                  ? 'scale-105 text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.45)]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Играть
            </button>

            {onOpenMultiplayer && (
              <button
                type="button"
                onClick={onOpenMultiplayer}
                className="w-full rounded-lg py-2 text-center font-display text-lg sm:text-xl font-extrabold tracking-wide text-sky-300 transition hover:scale-105 hover:text-sky-200"
              >
                Онлайн (2 игрока)
              </button>
            )}

            {onOpenStory && (
              <button
                type="button"
                onClick={onOpenStory}
                className="w-full rounded-lg py-2 text-center font-display text-lg sm:text-xl font-extrabold tracking-wide text-amber-300 transition hover:scale-105 hover:text-amber-200"
              >
                История
              </button>
            )}

            <button
              type="button"
              onMouseEnter={() => setMenuIndex(1)}
              onClick={onOpenSettings}
              className={`w-full rounded-lg py-2.5 text-center font-display text-xl sm:text-2xl font-extrabold tracking-wide transition ${
                menuIndex === 1
                  ? 'scale-105 text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.45)]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Настройки
            </button>

            <button
              type="button"
              onMouseEnter={() => setMenuIndex(2)}
              onClick={handleExit}
              className={`w-full rounded-lg py-2.5 text-center font-display text-xl sm:text-2xl font-extrabold tracking-wide transition ${
                menuIndex === 2
                  ? 'scale-105 text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.45)]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Выйти
            </button>
          </div>
        </div>
      )}

      {/* 3 Save Slots Selector: Сохранение А / Б / К with exact % */}
      {stage === 'slots' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#1f242c]/72 p-4 backdrop-blur-sm"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="animate-pop-in w-full max-w-lg rounded-2xl border border-white/20 bg-[#2d323a]/95 p-5 sm:p-7 text-white shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-xl sm:text-2xl font-black tracking-tight text-white">
                Выбор сохранения
              </h2>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(null);
                  setStage('menu');
                }}
                className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Назад</span>
              </button>
            </div>

            <div className="flex flex-col gap-3">
              {slotSummaries.map((slot, idx) => (
                <div
                  key={slot.id}
                  onMouseEnter={() => setSlotIndex(idx)}
                  className={`flex items-center gap-2 rounded-xl border p-1.5 transition ${
                    slotIndex === idx
                      ? 'border-[#facc15] bg-[#49505c] shadow-[0_0_16px_rgba(250,204,21,0.3)]'
                      : 'border-white/15 bg-[#3e444e]/90 hover:border-[#facc15]/80 hover:bg-[#49505c]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSlot(slot.id, slot.data)}
                    className="flex flex-1 items-center justify-between rounded-lg px-4 py-3 text-left"
                  >
                    <div>
                      <div className="font-display text-base sm:text-lg font-extrabold text-white">
                        {slot.label}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-white/65">
                        {slot.hasData
                          ? `Остров ${slot.data.currentIsland} · Монет: ${slot.data.coins}${
                              slot.data.runGun?.pacifist ? ' · Run&Gun: P' : ''
                            }`
                          : 'Новое сохранение'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`font-mono-num text-xl sm:text-2xl font-black ${
                          slot.pct >= 200
                            ? 'text-[#facc15]'
                            : slot.pct >= 100
                              ? 'text-emerald-300'
                              : slot.pct > 0
                                ? 'text-sky-300'
                                : 'text-white/50'
                        }`}
                      >
                        {slot.pct}%
                      </div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-white/45">
                        из 300%
                      </div>
                    </div>
                  </button>

                  {slot.hasData && (
                    confirmDelete === slot.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteSlot(slot.id);
                          setConfirmDelete(null);
                          setSlotsRefresh((n) => n + 1);
                        }}
                        className="mr-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-500"
                      >
                        Удалить
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Удалить ${slot.label}`}
                        onClick={() => setConfirmDelete(slot.id)}
                        className="mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white/55 transition hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
