import React from 'react';
import { Award, Play, Settings, Target } from 'lucide-react';
import { ASSETS } from '../game/catalog';

interface TitleScreenProps {
  hasProgress: boolean;
  coins: number;
  unlockedAchievements: number;
  totalAchievements: number;
  onPlay: () => void;
  onTutorial: () => void;
  onOpenAchievements: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasProgress,
  coins,
  unlockedAchievements,
  totalAchievements,
  onPlay,
  onTutorial,
  onOpenAchievements,
  onOpenSettings,
}) => {
  return (
    <div className="relative flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-sky-400">
      {/* Generated 2026 Key Art Backdrop */}
      <img
        src={ASSETS.titleBg}
        alt="Парящий аркадный остров CupHead Remake"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Contrast scrim ensuring crisp WCAG readability */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0f172a]/35 via-transparent to-[#0f172a]/70" />

      {/* Top utility row */}
      <div className="relative z-10 flex items-center justify-between safe-px safe-pt">
        <div className="ink-panel-sm flex items-center gap-3 rounded-xl bg-white/95 px-3.5 py-2 text-sm font-bold text-[#0e1117]">
          <span>Монеты</span>
          <span className="font-mono-num text-amber-600">{coins}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Трофеи</span>
          <span className="font-mono-num text-emerald-600">
            {unlockedAchievements}/{totalAchievements}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-mono-num text-sky-700">v2.5</span>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Настройки"
          className="ink-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white/95 text-[#0e1117]"
        >
          <Settings className="h-5 w-5" />
        </button>
      </div>

      {/* Center Hero Title & Primary CTA */}
      <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center px-4 sm:px-5 pb-4 sm:pb-8 safe-pb text-center">
        <div className="animate-float-slow mb-2 sm:mb-4">
          <h1
            className="font-display text-[clamp(2.2rem,8vw,4rem)] font-black tracking-tight text-white leading-[1.02]"
            style={{
              textShadow: '0 6px 0 #0e1117, 0 0 28px rgba(14,17,23,0.45)',
              WebkitTextStroke: '2.5px #0e1117',
            }}
          >
            CupHead
            <span className="block text-[#facc15]">Remake</span>
          </h1>
        </div>

        <p className="mb-4 sm:mb-7 max-w-md text-xs sm:text-base font-medium text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
          2 острова, 10 уникальных боссов, воздушный бой на самолёте, Астральная печенька (4 HP, 2× прыжок) и Металлический Дракон.
        </p>

        <div className="flex w-full max-w-sm flex-col gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onPlay}
            className="ink-btn flex min-h-[50px] sm:min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#ff4d4f] px-6 sm:px-8 py-3 text-base sm:text-lg font-extrabold text-white whitespace-nowrap"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>{hasProgress ? 'Продолжить игру' : 'Начать игру'}</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onTutorial}
              className="ink-btn flex min-h-[44px] sm:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#22c55e] px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold text-[#0e1117] whitespace-nowrap"
            >
              <Target className="h-4 w-4" />
              <span>Обучение</span>
            </button>
            <button
              type="button"
              onClick={onOpenAchievements}
              className="ink-btn flex min-h-[44px] sm:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#facc15] px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold text-[#0e1117] whitespace-nowrap"
            >
              <Award className="h-4 w-4" />
              <span>Достижения</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
