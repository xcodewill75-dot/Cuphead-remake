import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronRight, Flame, ShieldAlert, Skull, Sparkles, Trophy } from 'lucide-react';
import { arcadeAudio } from '../game/audio';
import { ASSETS } from '../game/catalog';

interface StoryPage {
  title: string;
  text: string;
  image: string;
  caption: string;
}

const INTRO_PAGES: StoryPage[] = [
  {
    title: 'Глава I · Двор двух друзей',
    text: 'Жили-были два друга — Илья и Алфей. Они весело играли у себя во дворе, но однажды забрели слишком далеко по дороге… прямо к казино самого Дьявола!',
    image: ASSETS.storyYard,
    caption: 'Страница 1 из 4',
  },
  {
    title: 'Глава II · Сделка в казино',
    text: 'Двум братьям всегда везло в играх! И тогда Дьявол предложил сделку: если они выиграют — станут самыми богатыми на свете. А если проиграют — их души станут его собственностью.',
    image: ASSETS.storyCasino,
    caption: 'Страница 2 из 4',
  },
  {
    title: 'Глава III · Один и два!',
    text: 'Два брата сразу кинули кубики… и проиграли! Дьявол усмехнулся: «Один и два! Вы проиграли!» Братья умоляли пощадить их, дрожа от страха.',
    image: ASSETS.storyDice,
    caption: 'Страница 3 из 4',
  },
  {
    title: 'Глава IV · Список должников',
    text: 'Дьявол протянул им свиток: «Вот вам список должников! Соберите их контракты на душу, и тогда я ваши души не заберу!» — и с грохотом пнул их из казино.',
    image: ASSETS.storyKick,
    caption: 'Страница 4 из 4',
  },
];

interface IntroStorybookProps {
  onFinish: () => void;
}

export const IntroStorybook: React.FC<IntroStorybookProps> = ({ onFinish }) => {
  const [pageIdx, setPageIdx] = useState(0);
  const page = INTRO_PAGES[pageIdx];
  const isLast = pageIdx >= INTRO_PAGES.length - 1;

  const handleNext = () => {
    arcadeAudio.unlock();
    arcadeAudio.storybookPage();
    if (isLast) {
      onFinish();
    } else {
      setPageIdx((i) => i + 1);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'Escape') {
        onFinish();
      } else if (e.code === 'ArrowLeft' && pageIdx > 0) {
        setPageIdx((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c0a06]/95 p-3 sm:p-6">
      <div className="ink-panel flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#f7ebd2] text-[#1c1008] shadow-2xl">
        {/* Book header */}
        <div className="flex items-center justify-between border-b-[3px] border-[#0e1117] bg-[#e9d5a8] px-4 py-2.5 sm:px-6 sm:py-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#7f1d1d]" />
            <span className="font-display text-sm sm:text-base font-black text-[#1c1008]">
              {page.title}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-bold text-[#78350f]">
              {page.caption}
            </span>
            <button
              type="button"
              onClick={onFinish}
              className="rounded-lg border-2 border-[#0e1117] bg-white/80 px-3 py-1 text-xs font-extrabold text-[#1c1008] hover:bg-white cursor-pointer"
            >
              Пропустить
            </button>
          </div>
        </div>

        {/* Storybook illustration */}
        <div className="relative flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 sm:space-y-4">
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border-[4px] border-[#0e1117] bg-[#3b1c0e] shadow-inner">
            <img
              key={page.image}
              src={page.image}
              alt={page.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>

          <p className="mx-auto max-w-2xl text-center text-sm sm:text-lg font-bold leading-relaxed text-[#2c1808]">
            {page.text}
          </p>
        </div>

        {/* Navigation footer */}
        <div className="flex items-center justify-between border-t-[3px] border-[#0e1117] bg-[#e9d5a8] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-1.5">
            {INTRO_PAGES.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Страница ${i + 1}`}
                onClick={() => {
                  arcadeAudio.storybookPage();
                  setPageIdx(i);
                }}
                className={`h-2.5 rounded-full border border-[#0e1117] transition-all cursor-pointer ${
                  i === pageIdx ? 'w-7 bg-[#b91c1c]' : 'w-2.5 bg-[#f7ebd2]'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="ink-btn flex items-center gap-2 rounded-xl bg-[#b91c1c] px-5 py-2.5 text-sm sm:text-base font-black text-[#fef08a] hover:bg-[#dc2626] cursor-pointer"
          >
            <span>{isLast ? 'В путь!' : 'Далее'}</span>
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface DevilIntroCutsceneProps {
  onAcceptBadEnding: () => void;
  onRefuseFight: () => void;
  onBackToMap: () => void;
}

export const DevilIntroCutscene: React.FC<DevilIntroCutsceneProps> = ({
  onAcceptBadEnding,
  onRefuseFight,
  onBackToMap,
}) => {
  const [badEnding, setBadEnding] = useState(false);

  useEffect(() => {
    arcadeAudio.devilLaugh();
  }, []);

  if (badEnding) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#140000] p-4">
        <div className="ink-panel flex max-w-2xl flex-col items-center gap-4 rounded-3xl border-[4px] border-[#ef4444] bg-[#2a0404] p-6 sm:p-8 text-center text-white shadow-2xl">
          <div className="relative h-40 w-40 overflow-hidden rounded-full border-[4px] border-[#facc15] shadow-lg">
            <img
              src={ASSETS.devilPortrait}
              alt="Дьявол"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex items-center gap-2 text-[#facc15]">
            <Skull className="h-6 w-6" />
            <h2 className="font-display text-2xl sm:text-3xl font-black">Плохая концовка</h2>
          </div>
          <p className="max-w-lg text-sm sm:text-base font-bold leading-relaxed text-red-100">
            «Отлично, глупцы! Теперь ваши души принадлежат мне навсегда!»
            Дьявол забрал контракты, а Илья и Алфей стали слугами его казино…
          </p>
          <p className="text-xs font-semibold text-amber-200/85">
            Сохранение НЕ удалено — ты можешь снова зайти к Дьяволу и выбрать «Нет»!
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onAcceptBadEnding}
              className="ink-btn rounded-xl bg-[#facc15] px-5 py-2.5 text-sm font-black text-[#0e1117] hover:bg-[#fde047] cursor-pointer"
            >
              На карту (переиграть выбор)
            </button>
            <button
              type="button"
              onClick={() => {
                setBadEnding(false);
                arcadeAudio.click();
              }}
              className="ink-btn rounded-xl bg-white/15 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/25 cursor-pointer"
            >
              Передумать сейчас
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#180202]/95 p-4">
      <div className="ink-panel flex w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-[4px] border-[#0e1117] bg-[#2a0707] text-white shadow-2xl">
        <div className="flex items-center justify-between border-b-[3px] border-[#0e1117] bg-[#450a0a] px-5 py-3">
          <div className="flex items-center gap-2 text-[#facc15]">
            <Flame className="h-5 w-5" />
            <span className="font-display text-sm sm:text-base font-black">
              Казино Преисподней · Дьявол
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToMap}
            className="rounded-lg bg-white/15 px-3 py-1 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
          >
            На карту
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-5 p-5 sm:p-7">
          <div className="relative h-44 w-44 sm:h-52 sm:w-52 shrink-0 overflow-hidden rounded-2xl border-[4px] border-[#facc15] bg-[#140000] shadow-xl">
            <img
              src={ASSETS.devilPortrait}
              alt="Дьявол смотрит на игроков"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex-1 space-y-4 text-center sm:text-left">
            <div className="rounded-2xl border-[3px] border-[#facc15] bg-[#f7ebd2] px-5 py-4 text-[#1c1008] shadow-md">
              <p className="text-base sm:text-xl font-black leading-snug">
                «Ну что вы, Илья и Алфей, принесли договоры? А теперь давайте их сюда!»
              </p>
            </div>

            <p className="text-xs sm:text-sm font-semibold text-red-200">
              Отдадите ли вы контракты на душу?
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => {
                  arcadeAudio.devilLaugh();
                  setBadEnding(true);
                }}
                className="ink-btn flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-200 px-5 py-3 text-sm sm:text-base font-black text-[#0e1117] hover:bg-white cursor-pointer"
              >
                <ShieldAlert className="h-5 w-5 text-rose-600" />
                <span>Да (отдать)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  arcadeAudio.bossHeavy();
                  onRefuseFight();
                }}
                className="ink-btn flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ef4444] px-5 py-3 text-sm sm:text-base font-black text-[#fef08a] hover:bg-[#dc2626] cursor-pointer"
              >
                <Flame className="h-5 w-5" />
                <span>Нет! (В бой!)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface DevilVictoryCutsceneProps {
  onDone: () => void;
}

export const DevilVictoryCutscene: React.FC<DevilVictoryCutsceneProps> = ({ onDone }) => {
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);

  useEffect(() => {
    if (step === 0) {
      arcadeAudio.devilLaugh();
    } else if (step === 2) {
      arcadeAudio.knightStampede();
    } else if (step === 3) {
      arcadeAudio.mausoleumWin();
    }
  }, [step]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#180303]/95 p-3 sm:p-6">
      <div className="ink-panel flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-[4px] border-[#0e1117] bg-[#f7ebd2] text-[#1c1008] shadow-2xl">
        <div className="flex items-center justify-between border-b-[3px] border-[#0e1117] bg-[#e9d5a8] px-5 py-3">
          <div className="flex items-center gap-2 font-display text-sm sm:text-base font-black text-[#7f1d1d]">
            {step === 3 ? <Trophy className="h-5 w-5 text-amber-600" /> : <Sparkles className="h-5 w-5" />}
            <span>{step === 3 ? 'ФИНАЛ — ИГРА ПРОЙДЕНА!' : 'Финальная катсцена'}</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 text-center space-y-4">
          {step === 0 && (
            <>
              <div className="mx-auto h-48 w-48 overflow-hidden rounded-2xl border-[4px] border-[#0e1117] shadow-lg">
                <img
                  src={ASSETS.devilPortrait}
                  alt="Поверженный Дьявол"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="mx-auto max-w-xl text-lg sm:text-2xl font-black text-[#7f1d1d]">
                Дьявол: «Ах вы, два мерзавца! Всё равно меня не убьёте!!»
              </p>
            </>
          )}

          {step === 1 && (
            <>
              <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-full border-[4px] border-[#0e1117] bg-sky-400 text-7xl shadow-xl">
                ♞
              </div>
              <p className="mx-auto max-w-2xl font-display text-xl sm:text-3xl font-black leading-tight text-[#1e3a8a]">
                Алфей: «КОНИ ЧИНГИСХАНА, В АТАКУ В ЧЕСТЬ ТОТИ!!»
              </p>
            </>
          )}

          {(step === 2 || step === 3) && (
            <>
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border-[4px] border-[#0e1117] bg-[#2a0707] shadow-inner">
                <img
                  src={ASSETS.devilEnding}
                  alt="Огромные шахматные кони заваливают Дьявола"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              {step === 2 ? (
                <p className="mx-auto max-w-2xl text-base sm:text-xl font-black text-[#7f1d1d]">
                  ТЫСЯЧА ОГРОМНЫХ ШАХМАТНЫХ КОНЕЙ С ГРОХОТОМ ЗАВАЛИЛИ ДЬЯВОЛА!!
                </p>
              ) : (
                <div className="space-y-2">
                  <h2 className="font-display text-2xl sm:text-4xl font-black text-[#b91c1c]">
                    ИГРА ПРОЙДЕНА!
                  </h2>
                  <p className="mx-auto max-w-xl text-sm sm:text-base font-bold text-[#3f2108]">
                    Илья и Алфей спасли свои души, вернули контракты и победили самого Дьявола!
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex justify-center border-t-[3px] border-[#0e1117] bg-[#e9d5a8] px-5 py-3">
          <button
            type="button"
            onClick={() => {
              arcadeAudio.click();
              if (step < 3) setStep((s) => (s + 1) as 0 | 1 | 2 | 3);
              else onDone();
            }}
            className="ink-btn flex items-center gap-2 rounded-xl bg-[#b91c1c] px-6 py-2.5 text-sm sm:text-base font-black text-[#fef08a] hover:bg-[#dc2626] cursor-pointer"
          >
            <span>{step < 3 ? 'Далее' : 'На карту (победа!)'}</span>
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
