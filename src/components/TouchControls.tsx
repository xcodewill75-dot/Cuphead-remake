import React, { useRef, useState } from 'react';
import { Crosshair, Repeat, Sparkles, Wind, ArrowUp } from 'lucide-react';

interface TouchControlsProps {
  mode: 'battle' | 'map';
  canSwap?: boolean;
  exReady?: boolean;
  superReady?: boolean;
  autoFire?: boolean;
  onVector: (x: number, y: number) => void;
  onJumpChange?: (held: boolean, pressedEdge: boolean) => void;
  onShootChange?: (held: boolean) => void;
  onDash?: () => void;
  onEx?: () => void;
  onSwap?: () => void;
}

const MAX_STICK_R = 44;

export const TouchControls: React.FC<TouchControlsProps> = ({
  mode,
  canSwap = false,
  exReady = false,
  superReady = false,
  autoFire = true,
  onVector,
  onJumpChange,
  onShootChange,
  onDash,
  onEx,
  onSwap,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_STICK_R) {
      dx = (dx / dist) * MAX_STICK_R;
      dy = (dy / dist) * MAX_STICK_R;
    }
    setKnob({ x: dx, y: dy });
    onVector(dx / MAX_STICK_R, dy / MAX_STICK_R);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onVector(0, 0);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    resetStick();
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between safe-px safe-pb pb-4 select-none">
      {/* Left virtual thumbstick */}
      <div
        ref={padRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className={`pointer-events-auto relative flex h-32 w-32 touch-none items-center justify-center rounded-full border-[3px] border-[#0e1117] transition-opacity ${
          active ? 'bg-white/45 opacity-100' : 'bg-white/25 opacity-80'
        } backdrop-blur-sm`}
        style={{ boxShadow: '0 4px 0 rgba(14,17,23,0.45)' }}
      >
        {/* Cross direction ticks */}
        <div className="absolute inset-3 rounded-full border-2 border-dashed border-[#0e1117]/25" />
        <div
          className="h-14 w-14 rounded-full border-[3px] border-[#0e1117] bg-white shadow-[0_3px_0_#0e1117]"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
            transition: active ? 'none' : 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <div className="m-2 h-8 w-8 rounded-full bg-[#ff4d4f]/90" />
        </div>
      </div>

      {/* Right arcade buttons (only during battle) */}
      {mode === 'battle' && (
        <div className="pointer-events-auto flex flex-col items-end gap-2.5">
          {/* Top utility row: EX & Swap */}
          <div className="flex items-center gap-2.5">
            {canSwap && (
              <button
                type="button"
                aria-label="Сменить оружие"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSwap?.();
                }}
                className="flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-[#0e1117] bg-white/90 text-[#0e1117] shadow-[0_3px_0_#0e1117] active:translate-y-0.5"
              >
                <Repeat className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              aria-label="Супер удар"
              disabled={!exReady}
              onPointerDown={(e) => {
                e.stopPropagation();
                onEx?.();
              }}
              className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border-[3px] border-[#0e1117] font-bold shadow-[0_4px_0_#0e1117] active:translate-y-0.5 ${
                superReady
                  ? 'bg-gradient-to-br from-amber-300 to-pink-500 text-[#0e1117] scale-105'
                  : exReady
                    ? 'bg-amber-400 text-[#0e1117]'
                    : 'bg-slate-200/70 text-slate-500 opacity-60'
              }`}
            >
              <Sparkles className="h-5 w-5" />
              <span className="text-[10px] leading-none font-extrabold">EX</span>
            </button>
          </div>

          {/* Main thumb row: Dash, Fire, Jump/Parry */}
          <div className="flex items-end gap-2.5">
            <button
              type="button"
              aria-label="Рывок"
              onPointerDown={(e) => {
                e.stopPropagation();
                onDash?.();
              }}
              className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-[3px] border-[#0e1117] bg-sky-400/95 text-[#0e1117] shadow-[0_4px_0_#0e1117] active:translate-y-0.5"
            >
              <Wind className="h-5 w-5" />
              <span className="text-[9px] leading-none font-extrabold">Рывок</span>
            </button>

            <button
              type="button"
              aria-label="Огонь"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onShootChange?.(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onShootChange?.(false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                onShootChange?.(false);
              }}
              className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-[3px] border-[#0e1117] text-white shadow-[0_4px_0_#0e1117] active:translate-y-0.5 ${
                autoFire ? 'bg-rose-500/80' : 'bg-rose-500/95'
              }`}
            >
              <Crosshair className="h-6 w-6" />
              <span className="text-[9px] leading-none font-extrabold">
                {autoFire ? 'Авто' : 'Огонь'}
              </span>
            </button>

            <button
              type="button"
              aria-label="Прыжок и парирование"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onJumpChange?.(true, true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onJumpChange?.(false, false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                onJumpChange?.(false, false);
              }}
              className="flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-[3px] border-[#0e1117] bg-emerald-400/95 text-[#0e1117] shadow-[0_5px_0_#0e1117] active:translate-y-1"
            >
              <ArrowUp className="h-7 w-7 stroke-[2.8]" />
              <span className="text-[9px] leading-none font-extrabold">Прыг</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
