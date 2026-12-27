import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Coins,
  Heart,
  Map,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Trophy,
  Zap,
} from 'lucide-react';
import { arcadeAudio } from '../game/audio';
import { AICompanionController, AiControllerStatus } from '../game/aiCompanionController';
import { BattleEngine } from '../game/battleEngine';
import { MausoleumEngine } from '../game/mausoleumEngine';
import { RunGunEngine } from '../game/runGunEngine';
import { gamepadReader } from '../game/gamepad';
import { mpClient } from '../game/mpClient';
import { DIFFICULTY_META, getWeapon } from '../game/catalog';
import {
  BattleHudSnapshot,
  BattleResult,
  Difficulty,
  Grade,
  InputState,
  MausoleumId,
  PlayerInventory,
  SaveData,
  StageId,
} from '../game/types';
import { CupheadAvatar, MugmanAvatar } from './CharacterArt';
import { MultiplayerChat } from './MultiplayerChat';
import { TouchControls } from './TouchControls';

const ROULETTE_GRADES: Grade[] = ['C', 'B', 'A', 'A+', 'S'];

function gradeStyle(g: Grade): string {
  if (g === 'P') return 'bg-gradient-to-br from-purple-500 via-fuchsia-500 to-amber-300 text-white';
  if (g === 'S') return 'bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-400 text-[#0e1117]';
  if (g === 'A+' || g === 'A') return 'bg-emerald-400 text-[#0e1117]';
  if (g === 'B') return 'bg-sky-400 text-[#0e1117]';
  return 'bg-slate-200 text-[#0e1117]';
}

interface BattleViewProps {
  stageId: StageId;
  difficulty: Difficulty;
  save: SaveData;
  showTouch: boolean;
  gamepadConnected?: boolean;
  coopActive?: boolean;
  netRole?: 'local' | 'host' | 'guest';
  mpRoomCode?: string | null;
  p2InventoryOverride?: PlayerInventory | null;
  aiCompanionEnabled?: boolean;
  onToggleAiCompanion?: () => void;
  onFinish: (result: BattleResult) => BattleResult;
  onRetry: () => void;
  onBackToMap: () => void;
  onOpenSettings: () => void;
}

export const BattleView: React.FC<BattleViewProps> = ({
  stageId,
  difficulty,
  save,
  showTouch,
  gamepadConnected = false,
  coopActive = false,
  netRole = 'local',
  mpRoomCode = null,
  p2InventoryOverride = null,
  aiCompanionEnabled = false,
  onToggleAiCompanion,
  onFinish,
  onRetry,
  onBackToMap,
  onOpenSettings,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BattleEngine | RunGunEngine | MausoleumEngine | null>(null);
  const aiControllerRef = useRef<AICompanionController | null>(null);
  const [aiStatus, setAiStatus] = useState<AiControllerStatus | null>(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<BattleResult | null>(null);
  const [displayedGrade, setDisplayedGrade] = useState<Grade>('C');
  const [gradeLocked, setGradeLocked] = useState(false);
  const [hud, setHud] = useState<BattleHudSnapshot>({
    stageId,
    difficulty,
    playerHp:
      save.equippedCharm === 'extra_heart' || save.equippedCharm === 'astral_cookie' ? 4 : 3,
    playerMaxHp:
      save.equippedCharm === 'extra_heart' || save.equippedCharm === 'astral_cookie' ? 4 : 3,
    exCharge: 0,
    activeWeapon: save.equippedPrimary,
    secondaryWeapon: save.equippedSecondary,
    bossName: '',
    bossHp: 1,
    bossMaxHp: 1,
    bossPhase: 1,
    bossTotalPhases: 3,
    timeSec: 0,
    parries: 0,
  });

  // Combined keyboard + touch input ref
  const kbRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
    jumpHeld: false,
    shootHeld: false,
  });
  const touchRef = useRef({
    x: 0,
    y: 0,
    jumpHeld: false,
    shootHeld: false,
  });
  const edgesRef = useRef({
    jump: false,
    dash: false,
    ex: false,
    swap: false,
  });

  const coopActiveRef = useRef(coopActive);
  coopActiveRef.current = coopActive;
  const netRoleRef = useRef(netRole);
  netRoleRef.current = netRole;
  const saveRef = useRef(save);
  saveRef.current = save;
  const p2OverrideRef = useRef(p2InventoryOverride);
  p2OverrideRef.current = p2InventoryOverride;
  const guestSendTsRef = useRef(0);
  const lastGuestInputRef = useRef<{
    mx: number;
    my: number;
    jumpHeld: boolean;
    shootHeld: boolean;
    duckHeld: boolean;
  } | null>(null);

  const gpRef = useRef({
    x: 0,
    y: 0,
    jumpHeld: false,
    shootHeld: false,
    duckHeld: false,
  });

  const pushInput = () => {
    const k = kbRef.current;
    const t = touchRef.current;
    // In local co-op, Gamepad belongs to Mugman (P2) and Keyboard belongs to Cuphead (P1).
    // In online mode, each player uses their own Keyboard + Touch + Gamepad!
    const useLocalGpForP1 = netRoleRef.current !== 'local' || !coopActiveRef.current;
    const g = useLocalGpForP1
      ? gpRef.current
      : { x: 0, y: 0, jumpHeld: false, shootHeld: false, duckHeld: false };
    const mx =
      Math.abs(g.x) > 0.14
        ? g.x
        : Math.abs(t.x) > 0.14
          ? t.x
          : (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const my =
      Math.abs(g.y) > 0.14
        ? g.y
        : Math.abs(t.y) > 0.14
          ? t.y
          : (k.down ? 1 : 0) - (k.up ? 1 : 0);

    const payload: InputState = {
      moveX: mx,
      moveY: my,
      jumpHeld: k.jumpHeld || t.jumpHeld || g.jumpHeld,
      jumpPressed: edgesRef.current.jump,
      shootHeld: k.shootHeld || t.shootHeld || g.shootHeld,
      dashPressed: edgesRef.current.dash,
      exPressed: edgesRef.current.ex,
      swapPressed: edgesRef.current.swap,
      duckHeld: k.down || t.y > 0.62 || g.duckHeld,
    };
    const hasEdge =
      payload.jumpPressed || payload.dashPressed || payload.exPressed || payload.swapPressed;
    edgesRef.current = { jump: false, dash: false, ex: false, swap: false };

    if (netRoleRef.current === 'guest') {
      engineRef.current?.setInput(payload);
      const qx = Math.round(payload.moveX * 20) / 20;
      const qy = Math.round(payload.moveY * 20) / 20;
      const prev = lastGuestInputRef.current;
      const changed =
        !prev ||
        prev.mx !== qx ||
        prev.my !== qy ||
        prev.jumpHeld !== payload.jumpHeld ||
        prev.shootHeld !== payload.shootHeld ||
        prev.duckHeld !== payload.duckHeld;
      const active =
        qx !== 0 || qy !== 0 || payload.jumpHeld || payload.shootHeld || payload.duckHeld;
      const now = performance.now();
      if (hasEdge || changed || (active && now - guestSendTsRef.current >= 33)) {
        guestSendTsRef.current = now;
        lastGuestInputRef.current = {
          mx: qx,
          my: qy,
          jumpHeld: payload.jumpHeld,
          shootHeld: payload.shootHeld,
          duckHeld: payload.duckHeld,
        };
        mpClient.sendBattleInput({ ...payload, moveX: qx, moveY: qy });
      }
      return;
    }

    engineRef.current?.setInput(payload);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPaused(false);
    setResult(null);
    arcadeAudio.restartTrack();

    const engineOpts = {
      stageId,
      difficulty,
      primaryWeapon: save.equippedPrimary,
      secondaryWeapon: save.equippedSecondary,
      equippedCharm: save.equippedCharm,
      graphics: save.settings.graphics,
      autoFire: save.settings.autoFire,
      onHudUpdate: (snap: BattleHudSnapshot) => setHud(snap),
      onFinish: (rawRes: BattleResult) => {
        const enriched = onFinish(rawRes);
        setResult(enriched);
      },
    };
    const useMausoleumEngine =
      stageId === 'mausoleum_1' || stageId === 'mausoleum_2' || stageId === 'mausoleum_3';
    const useSideScrollEngine =
      stageId === 'tutorial' ||
      stageId === 'run_gun' ||
      stageId === 'run_gun_2' ||
      stageId === 'run_gun_3' ||
      stageId === 'run_gun_4';
    const engine: BattleEngine | RunGunEngine | MausoleumEngine = useMausoleumEngine
      ? new MausoleumEngine(canvas, {
          stageId: stageId as MausoleumId,
          primaryWeapon: save.equippedPrimary,
          secondaryWeapon: save.equippedSecondary,
          equippedCharm: save.equippedCharm,
          graphics: save.settings.graphics,
          onHudUpdate: (snap: BattleHudSnapshot) => setHud(snap),
          onFinish: (rawRes: BattleResult) => {
            const enriched = onFinish(rawRes);
            setResult(enriched);
          },
        })
      : useSideScrollEngine
        ? new RunGunEngine(canvas, engineOpts)
        : new BattleEngine(canvas, {
              ...engineOpts,
              equippedSuper: saveRef.current.equippedSuper ?? null,
              coopActive: netRoleRef.current !== 'local' || coopActiveRef.current,
              aiCompanionActive: Boolean(aiCompanionEnabled && netRoleRef.current === 'local' && !coopActiveRef.current),
              p2Inventory: p2OverrideRef.current ?? saveRef.current.p2,
              netRole: netRoleRef.current,
              onNetSnapshot:
                netRoleRef.current === 'host'
                  ? (snap) => mpClient.sendBattleState(snap)
                  : undefined,
              onNetFinish:
                netRoleRef.current === 'host'
                  ? (res) => mpClient.sendBattleFinish(res)
                  : undefined,
            });
    engineRef.current = engine;
    engine.start();

    // Online WebSocket sync subscription inside BattleView
    const unsubNet =
      netRoleRef.current !== 'local'
        ? mpClient.subscribe((msg) => {
            if (netRoleRef.current === 'host' && msg.type === 'battle:input') {
              if (engine instanceof BattleEngine) {
                engine.setInput2(msg.input);
              }
            } else if (netRoleRef.current === 'guest' && msg.type === 'battle:state') {
              if (engine instanceof BattleEngine) {
                engine.applyNetSnapshot(msg.state);
              }
            } else if (netRoleRef.current === 'guest' && msg.type === 'battle:finish') {
              if (engine instanceof BattleEngine) {
                engine.applyNetFinish(msg.result);
              }
            } else if (msg.type === 'battle:pause') {
              setPaused(msg.paused);
              engine.setPaused(msg.paused);
              arcadeAudio.setMusicPaused(msg.paused);
            }
          })
        : () => {};

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        setPaused((prev) => {
          const next = !prev;
          engine.setPaused(next);
          aiControllerRef.current?.setPaused(next);
          arcadeAudio.setMusicPaused(next);
          return next;
        });
        return;
      }

      const k = kbRef.current;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') k.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') k.right = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') k.up = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') k.down = true;
      if (e.code === 'Space' || e.code === 'KeyX' || e.code === 'KeyK') {
        if (!k.jumpHeld) edgesRef.current.jump = true;
        k.jumpHeld = true;
      }
      if (e.code === 'KeyZ' || e.code === 'KeyJ') k.shootHeld = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC' || e.code === 'KeyL') {
        if (!e.repeat) edgesRef.current.dash = true;
      }
      if (e.code === 'KeyV' || e.code === 'KeyE') {
        if (!e.repeat) edgesRef.current.ex = true;
      }
      if (e.code === 'KeyQ' || e.code === 'Tab') {
        e.preventDefault();
        if (!e.repeat) edgesRef.current.swap = true;
      }
      pushInput();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = kbRef.current;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') k.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') k.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') k.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') k.down = false;
      if (e.code === 'Space' || e.code === 'KeyX' || e.code === 'KeyK') k.jumpHeld = false;
      if (e.code === 'KeyZ' || e.code === 'KeyJ') k.shootHeld = false;
      pushInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Continuous Gamepad polling loop (original Cuphead button layout!)
    const pausedStateRef = { current: false };
    const resultStateRef = { current: false };
    let gpRaf = 0;
    const pollGp = () => {
      const gp = gamepadReader.poll();
      if (gp.connected) {
        if (resultStateRef.current) {
          if (gp.confirmPressed) {
            onRetry();
            return;
          }
          if (gp.backPressed) {
            onBackToMap();
            return;
          }
        } else if (gp.pausePressed) {
          setPaused((prev) => {
            const next = !prev;
            pausedStateRef.current = next;
            engine.setPaused(next);
            aiControllerRef.current?.setPaused(next);
            arcadeAudio.setMusicPaused(next);
            return next;
          });
        } else if (pausedStateRef.current) {
          if (gp.backPressed || gp.confirmPressed) {
            pausedStateRef.current = false;
            setPaused(false);
            engine.setPaused(false);
            aiControllerRef.current?.setPaused(false);
            arcadeAudio.setMusicPaused(false);
          } else if (gp.swapPressed) {
            onBackToMap();
            return;
          }
        } else if (netRoleRef.current === 'local' && coopActiveRef.current) {
          // Local Co-op mode: route Gamepad strictly to Mugman (P2) and keep Cuphead (P1) on Keyboard
          if (
            gpRef.current.x !== 0 ||
            gpRef.current.y !== 0 ||
            gpRef.current.jumpHeld ||
            gpRef.current.shootHeld ||
            gpRef.current.duckHeld
          ) {
            gpRef.current = { x: 0, y: 0, jumpHeld: false, shootHeld: false, duckHeld: false };
            pushInput();
          }
          if (engine instanceof BattleEngine) {
            engine.setInput2({
              moveX: gp.moveX,
              moveY: gp.moveY,
              jumpHeld: gp.jumpHeld,
              jumpPressed: gp.jumpPressed,
              shootHeld: gp.shootHeld,
              dashPressed: gp.dashPressed,
              exPressed: gp.exPressed,
              swapPressed: gp.swapPressed,
              duckHeld: gp.duckHeld,
            });
          }
        } else {
          gpRef.current.x = gp.moveX;
          gpRef.current.y = gp.moveY;
          gpRef.current.jumpHeld = gp.jumpHeld;
          gpRef.current.shootHeld = gp.shootHeld;
          gpRef.current.duckHeld = gp.duckHeld;
          if (gp.jumpPressed) edgesRef.current.jump = true;
          if (gp.dashPressed) edgesRef.current.dash = true;
          if (gp.exPressed) edgesRef.current.ex = true;
          if (gp.swapPressed) edgesRef.current.swap = true;
          pushInput();
        }
      } else if (
        gpRef.current.x !== 0 ||
        gpRef.current.y !== 0 ||
        gpRef.current.jumpHeld ||
        gpRef.current.shootHeld ||
        gpRef.current.duckHeld
      ) {
        gpRef.current = { x: 0, y: 0, jumpHeld: false, shootHeld: false, duckHeld: false };
        pushInput();
      }
      gpRaf = requestAnimationFrame(pollGp);
    };
    // Keep refs aligned with React overlay state
    const syncOverlay = window.setInterval(() => {
      const pauseEl = document.querySelector('[data-battle-overlay="pause"]');
      const resultEl = document.querySelector('[data-battle-overlay="result"]');
      pausedStateRef.current = Boolean(pauseEl);
      resultStateRef.current = Boolean(resultEl);
    }, 100);
    gpRaf = requestAnimationFrame(pollGp);

    return () => {
      cancelAnimationFrame(gpRaf);
      window.clearInterval(syncOverlay);
      unsubNet();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      engine.destroy();
      engineRef.current = null;
      arcadeAudio.stopShootingLoop();
      arcadeAudio.setMusicPaused(false);
    };
    // Intentionally reset only when battle stage/difficulty changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageId, difficulty]);

  useEffect(() => {
    const eng = engineRef.current;
    if (eng && !(eng instanceof MausoleumEngine)) {
      eng.setGraphics(save.settings.graphics);
      eng.setAutoFire(save.settings.autoFire);
    }
  }, [save.settings.graphics, save.settings.autoFire]);

  // Spawn Mugman immediately if Player 2 joins mid-battle
  useEffect(() => {
    if (coopActive && engineRef.current instanceof BattleEngine) {
      aiControllerRef.current?.stop();
      aiControllerRef.current = null;
      engineRef.current.activateCoop(saveRef.current.p2);
      gpRef.current = { x: 0, y: 0, jumpHeld: false, shootHeld: false, duckHeld: false };
      pushInput();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coopActive]);

  // Manage AI Companion WebSocket Controller lifecycle (only in local mode when no human P2 is active)
  useEffect(() => {
    const engine = engineRef.current;
    const isBossBattle = engine instanceof BattleEngine;
    const shouldRunAi = Boolean(aiCompanionEnabled && netRole === 'local' && !coopActive && isBossBattle);

    if (!shouldRunAi || !isBossBattle) {
      if (aiControllerRef.current) {
        aiControllerRef.current.stop();
        aiControllerRef.current = null;
      }
      setAiStatus(null);
      if (isBossBattle && netRole === 'local' && !coopActive) {
        engine.setAiCompanion(false);
      }
      return;
    }

    engine.setAiCompanion(true, saveRef.current.p2);
    const controller = new AICompanionController({
      getState: () => engine.getAiTelemetry(),
      onInput: (input) => engine.setInput2(input),
      onStatusChange: (status) => setAiStatus(status),
    });
    aiControllerRef.current = controller;
    controller.start();
    controller.setPaused(paused);

    return () => {
      controller.stop();
      if (aiControllerRef.current === controller) {
        aiControllerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiCompanionEnabled, coopActive, netRole, stageId, difficulty]);

  useEffect(() => {
    aiControllerRef.current?.setPaused(paused || Boolean(result));
  }, [paused, result]);

  // Smooth spinning grade roulette on victory before slamming onto the real earned grade
  useEffect(() => {
    if (!result) {
      setGradeLocked(false);
      return;
    }
    if (!result.won) {
      setDisplayedGrade(result.grade);
      setGradeLocked(true);
      return;
    }

    setGradeLocked(false);
    let cancelled = false;
    let step = 0;
    const totalSteps = 18;
    const timeouts: number[] = [];

    const tick = () => {
      if (cancelled) return;
      if (step >= totalSteps) {
        setDisplayedGrade(result.grade);
        setGradeLocked(true);
        arcadeAudio.achievement();
        return;
      }
      const pool: Grade[] =
        result.grade === 'P' ? [...ROULETTE_GRADES, 'P'] : ROULETTE_GRADES;
      setDisplayedGrade(pool[step % pool.length]);
      if (step % 2 === 0) arcadeAudio.click();
      step += 1;
      // Smoothly decelerate near the end
      const progress = step / totalSteps;
      const delay = 55 + Math.pow(progress, 2.2) * 185;
      timeouts.push(window.setTimeout(tick, delay));
    };

    // Start spinning right after stats begin appearing
    timeouts.push(window.setTimeout(tick, 420));

    return () => {
      cancelled = true;
      timeouts.forEach((id) => window.clearTimeout(id));
    };
  }, [result]);

  const togglePause = () => {
    if (result) return;
    setPaused((prev) => {
      const next = !prev;
      engineRef.current?.setPaused(next);
      aiControllerRef.current?.setPaused(next);
      arcadeAudio.setMusicPaused(next);
      if (netRoleRef.current !== 'local') {
        mpClient.sendBattlePause(next);
      }
      return next;
    });
  };

  const exCards = Math.floor(hud.exCharge / 100);
  const p2ExCards = Math.floor((hud.p2ExCharge ?? 0) / 100);
  const bossPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));
  const activeW = getWeapon(hud.activeWeapon);
  const p2ActiveW = getWeapon(hud.p2ActiveWeapon ?? 'peashooter');
  const p1Inactive = Boolean(hud.p1Ghost || hud.p1Dead);
  const p2Inactive = Boolean(hud.p2Ghost || hud.p2Dead);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#0c0c0a]">
      <canvas ref={canvasRef} className="disney-1930-canvas h-full w-full" />

      {/* Top Combat HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 safe-px safe-pt">
        {/* Left: Cuphead (Red) HP hearts & EX cards */}
        <div className={`flex flex-col gap-1 transition-opacity ${p1Inactive ? 'opacity-70' : ''}`}>
          <div className="ink-panel-sm flex items-center gap-1.5 rounded-xl border-rose-700 bg-rose-50/95 px-2 py-1">
            {hud.coopActive && (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-[#0e1117] bg-rose-500 p-0.5">
                <CupheadAvatar className="h-full w-full" />
              </div>
            )}
            <div className="flex items-center gap-1">
              {Array.from({ length: hud.playerMaxHp }).map((_, i) => (
                <Heart
                  key={i}
                  className={`h-4 w-4 sm:h-5 sm:w-5 transition-transform ${
                    i < hud.playerHp
                      ? 'fill-rose-500 text-[#0e1117] scale-100'
                      : 'fill-slate-200 text-slate-400 scale-90'
                  }`}
                />
              ))}
            </div>
            <span aria-hidden="true" className="hidden sm:inline mx-0.5 text-rose-200">|</span>
            <span
              className="hidden sm:inline text-xs font-extrabold whitespace-nowrap"
              style={{ color: hud.p1Ghost ? '#db2777' : hud.p1Dead ? '#64748b' : activeW.color }}
            >
              {hud.p1Ghost ? 'ДУША' : hud.p1Dead ? 'ВЫБЫЛ' : activeW.name}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {Array.from({ length: 5 }).map((_, i) => {
              const fill = Math.max(0, Math.min(1, (hud.exCharge - i * 100) / 100));
              return (
                <div
                  key={i}
                  className="relative h-4 w-6 sm:h-5 sm:w-7 overflow-hidden rounded-md border-2 border-[#0e1117] bg-white/80"
                >
                  <div
                    className={`h-full transition-all duration-100 ${
                      exCards >= 5 ? 'bg-gradient-to-r from-rose-400 to-amber-300' : 'bg-rose-500'
                    }`}
                    style={{ width: `${fill * 100}%` }}
                  />
                  {fill >= 1 && (
                    <Zap className="absolute inset-0 m-auto h-3 w-3 fill-white text-[#0e1117]" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Center: Boss Health Bar or Tutorial Prompt */}
        <div className="flex-1 max-w-md px-1 min-w-0">
          {stageId === 'tutorial' ? (
            <div className="ink-panel-sm mx-auto w-full rounded-xl bg-white/95 px-3 py-2 text-center">
              <div className="text-[11px] font-extrabold text-emerald-600">
                Обучение · {hud.tutorialProgress ?? '1/5'}
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#0e1117]">
                {hud.tutorialText ?? 'Двигайся влево или вправо'}
              </div>
            </div>
          ) : stageId === 'run_gun' ||
            stageId === 'run_gun_2' ||
            stageId === 'run_gun_3' ||
            stageId === 'run_gun_4' ? (
            <div className="space-y-1.5">
              <div className="ink-panel-sm mx-auto w-full rounded-xl bg-white/95 px-3 py-1.5">
                <div className="mb-1 flex items-center justify-between text-xs font-extrabold text-[#0e1117]">
                  <span className="truncate">
                    {stageId === 'run_gun_4'
                      ? 'Run & Gun 4'
                      : stageId === 'run_gun_3'
                        ? 'Run & Gun 3'
                        : stageId === 'run_gun_2'
                          ? 'Run & Gun 2'
                          : 'Run & Gun 1'}{' '}
                    · Монет: {hud.runGunCoins ?? 0}/5
                  </span>
                  <span
                    className={`font-mono-num text-[11px] whitespace-nowrap ${
                      hud.pacifistIntact ? 'text-purple-700' : 'text-slate-500'
                    }`}
                  >
                    {hud.pacifistIntact ? 'Пацифист: P' : 'Обычный'}
                  </span>
                </div>
                <div className="relative h-3 w-full overflow-hidden rounded-full border-2 border-[#0e1117] bg-slate-200">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-purple-500 transition-[width] duration-75"
                    style={{ width: `${Math.max(0, Math.min(100, hud.runGunProgress ?? 0))}%` }}
                  />
                </div>
              </div>
              {hud.miniBossName && hud.miniBossMaxHp && hud.miniBossHp !== undefined && hud.miniBossHp > 0 && (
                <div className="ink-panel-sm mx-auto w-full rounded-xl bg-amber-50/95 px-3 py-1">
                  <div className="mb-0.5 flex items-center justify-between text-[11px] font-black text-rose-700">
                    <span className="truncate">Мини-босс: {hud.miniBossName}</span>
                    <span className="font-mono-num">{Math.ceil(hud.miniBossHp)}</span>
                  </div>
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full border-2 border-[#0e1117] bg-slate-200">
                    <div
                      className="h-full bg-gradient-to-r from-orange-500 to-rose-600 transition-[width] duration-75"
                      style={{ width: `${Math.max(0, Math.min(100, (hud.miniBossHp / hud.miniBossMaxHp) * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="ink-panel-sm mx-auto w-full rounded-xl bg-white/95 px-3 py-1.5">
              <div className="mb-1 flex items-center justify-between text-xs font-extrabold text-[#0e1117]">
                <span className="truncate">{hud.bossName}</span>
                <span className="font-mono-num text-[11px] text-slate-600 whitespace-nowrap">
                  {DIFFICULTY_META[difficulty].label} · Ф{hud.bossPhase}/{hud.bossTotalPhases}
                </span>
              </div>
              <div className="relative h-3 w-full overflow-hidden rounded-full border-2 border-[#0e1117] bg-slate-200">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-[width] duration-75"
                  style={{ width: `${bossPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Right: Mugman (Blue) HUD (in Co-op) + Timer & Pause */}
        <div className="pointer-events-auto flex items-start gap-2">
          {hud.coopActive && (
            <div className={`pointer-events-none flex flex-col items-end gap-1 transition-opacity ${p2Inactive ? 'opacity-70' : ''}`}>
              <div className="ink-panel-sm flex items-center gap-1.5 rounded-xl border-blue-700 bg-sky-50/95 px-2 py-1">
                <span
                  className="hidden sm:inline text-xs font-extrabold whitespace-nowrap"
                  style={{ color: hud.p2Ghost ? '#db2777' : hud.p2Dead ? '#64748b' : p2ActiveW.color }}
                >
                  {hud.p2Ghost ? 'ДУША' : hud.p2Dead ? 'ВЫБЫЛ' : p2ActiveW.name}
                </span>
                <span aria-hidden="true" className="hidden sm:inline mx-0.5 text-sky-200">|</span>
                <div className="flex items-center gap-1">
                  {Array.from({ length: hud.p2MaxHp ?? 3 }).map((_, i) => (
                    <Heart
                      key={i}
                      className={`h-4 w-4 sm:h-5 sm:w-5 transition-transform ${
                        i < (hud.p2Hp ?? 0)
                          ? 'fill-sky-500 text-[#0e1117] scale-100'
                          : 'fill-slate-200 text-slate-400 scale-90'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-[#0e1117] bg-blue-600 p-0.5">
                  <MugmanAvatar className="h-full w-full" />
                </div>
                {hud.aiCompanion && (
                  <span
                    className="rounded-md border border-[#0e1117] bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black leading-none text-[#0e1117]"
                    title={aiStatus?.externalAiConnected ? 'Внешний ИИ (WebSocket)' : 'Серверный ИИ (WebSocket)'}
                  >
                    AI
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {Array.from({ length: 5 }).map((_, i) => {
                  const fill = Math.max(0, Math.min(1, ((hud.p2ExCharge ?? 0) - i * 100) / 100));
                  return (
                    <div
                      key={i}
                      className="relative h-4 w-6 sm:h-5 sm:w-7 overflow-hidden rounded-md border-2 border-[#0e1117] bg-white/80"
                    >
                      <div
                        className={`h-full transition-all duration-100 ${
                          p2ExCards >= 5 ? 'bg-gradient-to-r from-sky-400 to-cyan-200' : 'bg-blue-500'
                        }`}
                        style={{ width: `${fill * 100}%` }}
                      />
                      {fill >= 1 && (
                        <Zap className="absolute inset-0 m-auto h-3 w-3 fill-white text-[#0e1117]" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!hud.coopActive && (
            <div className="ink-panel-sm hidden sm:flex items-center gap-1.5 rounded-xl bg-white/95 px-2.5 py-2 text-xs font-extrabold text-[#0e1117]">
              <span className="font-mono-num">{hud.timeSec.toFixed(1)}с</span>
            </div>
          )}
          {onToggleAiCompanion &&
            netRole === 'local' &&
            !coopActive &&
            !stageId.startsWith('mausoleum_') &&
            stageId !== 'tutorial' &&
            !stageId.startsWith('run_gun') && (
              <button
                type="button"
                onClick={onToggleAiCompanion}
                aria-label="Переключить AI-компаньона"
                title={aiCompanionEnabled ? 'Выключить AI-компаньона' : 'Включить AI-компаньона'}
                className={`ink-btn flex h-11 items-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold whitespace-nowrap ${
                  aiCompanionEnabled ? 'bg-emerald-400 text-[#0e1117]' : 'bg-white text-[#0e1117]'
                }`}
              >
                <Bot className="h-4 w-4 shrink-0" />
                <span className="hidden md:inline">{aiCompanionEnabled ? 'ИИ Вкл' : 'ИИ'}</span>
              </button>
            )}
          <button
            type="button"
            onClick={togglePause}
            aria-label="Пауза"
            className="ink-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#0e1117]"
          >
            <Pause className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Center Action Banner (READY / PHASE / KNOCKOUT) */}
      {hud.statusBanner && !result && !paused && (
        <div className="pointer-events-none fixed inset-x-0 top-24 z-20 flex justify-center px-4">
          <div
            className="font-display animate-pop-in text-center text-2xl sm:text-4xl font-black text-[#facc15]"
            style={{
              textShadow: '0 5px 0 #0e1117',
              WebkitTextStroke: '1.8px #0e1117',
            }}
          >
            {hud.statusBanner}
          </div>
        </div>
      )}

      {/* Subtle desktop / gamepad keybind hint */}
      {!showTouch && !result && !paused && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 z-10 hidden -translate-x-1/2 md:block rounded-lg bg-[#0e1117]/65 px-3 py-1 text-[11px] font-medium text-white/90 whitespace-nowrap">
          {netRole !== 'local' && mpRoomCode
            ? `Онлайн (${mpRoomCode}) · Ты: ${netRole === 'host' ? 'Капхед (красный)' : 'Магмэн (синий)'} · Парируй розовую душу брата!`
            : hud.aiCompanion
              ? `AI-Компаньон (Магмэн) · ${aiStatus?.externalAiConnected ? 'Внешний ИИ' : 'Серверный ИИ'} · WASD/Стрелки · Z огонь · Space прыжок · Shift рывок`
              : hud.coopActive
                ? 'Клавиатура: Капхед (красный) · Геймпад: Магмэн (синий) · Парируй розовую душу брата!'
            : gamepadConnected
              ? 'Стик/D-Pad движение · A прыжок/пари · X/RT огонь · Y/RB рывок · B супер · LB оружие · Start пауза'
              : stageId === 'sky_baron'
                ? save.equippedCharm === 'astral_cookie'
                  ? 'WASD/Стрелки полёт · Z огонь · Shift бочка-пари · V/E авиабомба'
                  : 'WASD/Стрелки полёт · Z огонь · Shift уклонение · V/E авиабомба'
                : save.equippedCharm === 'astral_cookie'
                  ? 'WASD/Стрелки · Z огонь · Space 2× прыжок · Shift рывок-пари · V/E супер · Q смена оружия'
                  : 'WASD/Стрелки · Z огонь · Space/X прыжок и пари · Shift рывок · V/E супер · Q смена оружия'}
        </div>
      )}

      {/* Mobile Touch Controls */}
      {showTouch && !paused && !result && (
        <TouchControls
          mode="battle"
          canSwap={Boolean(save.equippedSecondary)}
          exReady={exCards >= 1}
          superReady={exCards >= 5}
          autoFire={save.settings.autoFire}
          onVector={(x, y) => {
            touchRef.current.x = x;
            touchRef.current.y = y;
            pushInput();
          }}
          onJumpChange={(held, pressedEdge) => {
            touchRef.current.jumpHeld = held;
            if (pressedEdge) edgesRef.current.jump = true;
            pushInput();
          }}
          onShootChange={(held) => {
            touchRef.current.shootHeld = held;
            pushInput();
          }}
          onDash={() => {
            edgesRef.current.dash = true;
            pushInput();
          }}
          onEx={() => {
            edgesRef.current.ex = true;
            pushInput();
          }}
          onSwap={() => {
            edgesRef.current.swap = true;
            pushInput();
          }}
        />
      )}

      {/* Pause Overlay */}
      {paused && !result && (
        <div
          data-battle-overlay="pause"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0e1525]/65 p-4 backdrop-blur-sm"
        >
          <div className="ink-panel animate-pop-in w-full max-w-sm rounded-3xl bg-white p-6 text-center space-y-4">
            <h2 className="font-display text-2xl font-black text-[#0e1117]">Пауза</h2>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="ink-btn flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-emerald-400 text-base font-extrabold text-[#0e1117]"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Продолжить</span>
              </button>
              <button
                type="button"
                onClick={onRetry}
                className="ink-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-300 text-sm font-extrabold text-[#0e1117]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Начать заново</span>
              </button>
              {onToggleAiCompanion &&
                netRole === 'local' &&
                !coopActive &&
                !stageId.startsWith('mausoleum_') &&
                stageId !== 'tutorial' &&
                !stageId.startsWith('run_gun') && (
                  <button
                    type="button"
                    onClick={onToggleAiCompanion}
                    className={`ink-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-sm font-extrabold ${
                      aiCompanionEnabled
                        ? 'bg-emerald-400 text-[#0e1117]'
                        : 'bg-sky-100 text-[#0e1117]'
                    }`}
                  >
                    <Bot className="h-4 w-4" />
                    <span>
                      {aiCompanionEnabled ? 'AI-Компаньон: Вкл' : 'AI-Компаньон: Выкл'}
                    </span>
                  </button>
                )}
              <button
                type="button"
                onClick={onOpenSettings}
                className="ink-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-slate-100 text-sm font-extrabold text-[#0e1117]"
              >
                <Settings className="h-4 w-4" />
                <span>Настройки</span>
              </button>
              <button
                type="button"
                onClick={onBackToMap}
                className="ink-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white text-sm font-extrabold text-[#0e1117]"
              >
                <Map className="h-4 w-4" />
                <span>Выйти на карту</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Result Summary */}
      {result && (
        <div
          data-battle-overlay="result"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0e1525]/72 p-3 sm:p-4 backdrop-blur-sm"
        >
          <div className="ink-panel animate-pop-in max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-4 sm:p-6 text-center space-y-3 sm:space-y-4">
            <div className="flex flex-col items-center gap-1.5 sm:gap-2">
              <div
                className={`flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center rounded-2xl border-[3px] border-[#0e1117] shadow-[0_4px_0_#0e1117] ${
                  result.won ? 'bg-[#facc15]' : 'bg-rose-500 text-white'
                }`}
              >
                <Trophy className="h-6 w-6 sm:h-8 sm:w-8" />
              </div>
              <h2 className="font-display text-xl sm:text-3xl font-black text-[#0e1117]">
                {result.won ? 'Победа!' : 'Поражение'}
              </h2>
              {result.expertJustUnlocked && (
                <div className="animate-stat-reveal text-xs font-extrabold text-rose-600" style={{ animationDelay: '180ms' }}>
                  Открыта сложность Expert для этого босса!
                </div>
              )}
            </div>

            {/* Spinning / Roulette Grade Stamp */}
            {result.won && (
              <div className="relative mx-auto flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center">
                {gradeLocked && (
                  <div
                    aria-hidden="true"
                    className="animate-burst-ring pointer-events-none absolute inset-0 rounded-full border-4 border-amber-400"
                  />
                )}
                <div
                  className={`flex h-20 w-20 sm:h-24 sm:w-24 flex-col items-center justify-center rounded-full border-[4px] border-[#0e1117] shadow-[0_5px_0_#0e1117] transition-colors duration-150 ${
                    gradeLocked
                      ? `${gradeStyle(displayedGrade)} animate-grade-slam`
                      : 'bg-slate-100 text-[#0e1117] animate-grade-spin'
                  }`}
                >
                  <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider opacity-75">
                    Оценка
                  </span>
                  <span className="font-display text-2xl sm:text-3xl font-black leading-none">
                    {displayedGrade}
                  </span>
                </div>
              </div>
            )}

            {/* Staggered Smooth Stats */}
            <div className="grid grid-cols-3 gap-2 rounded-2xl border-[2.5px] border-[#0e1117] bg-slate-50 p-2.5 sm:p-3">
              <div className="animate-stat-reveal" style={{ animationDelay: '120ms' }}>
                <div className="text-[10px] sm:text-[11px] font-bold text-slate-500">Время</div>
                <div className="font-mono-num text-base sm:text-lg font-extrabold text-[#0e1117]">
                  {result.timeSec.toFixed(1)}с
                </div>
              </div>
              <div className="animate-stat-reveal" style={{ animationDelay: '260ms' }}>
                <div className="text-[10px] sm:text-[11px] font-bold text-slate-500">Пари</div>
                <div className="font-mono-num text-base sm:text-lg font-extrabold text-pink-600">
                  {result.parries}
                </div>
              </div>
              <div className="animate-stat-reveal" style={{ animationDelay: '400ms' }}>
                <div className="text-[10px] sm:text-[11px] font-bold text-slate-500">
                  {result.won ? 'Урон' : 'Ранг'}
                </div>
                <div className="font-mono-num text-base sm:text-lg font-extrabold text-emerald-600">
                  {result.won ? result.damageTaken : result.grade}
                </div>
              </div>
            </div>

            {result.won ? (
              <div className="space-y-1">
                {result.isPacifist && (
                  <div className="animate-stat-reveal text-xs sm:text-sm font-black text-purple-700" style={{ animationDelay: '360ms' }}>
                    Ранг P — Пацифист! Ни одного удара по врагам!
                  </div>
                )}
                {result.coinsEarned > 0 ? (
                  <div
                    className="animate-stat-reveal flex items-center justify-center gap-2 text-sm sm:text-base font-extrabold text-amber-600"
                    style={{ animationDelay: '520ms' }}
                  >
                    <Coins className="h-5 w-5" />
                    <span className="font-mono-num">+{result.coinsEarned} монет</span>
                  </div>
                ) : (
                  <div className="animate-stat-reveal text-xs font-semibold text-slate-500" style={{ animationDelay: '480ms' }}>
                    {stageId.startsWith('mausoleum_')
                      ? 'Супер-приём (Ульта) разблокирован! Выбери его в экипировке.'
                      : stageId.startsWith('run_gun')
                        ? 'Все монеты уже собраны'
                        : stageId === 'tutorial'
                          ? 'Награда за обучение уже получена'
                          : 'Монеты даются только за первую победу на Expert (+2)'}
                  </div>
                )}
              </div>
            ) : (
              <div className="animate-stat-reveal text-xs sm:text-sm font-semibold text-slate-600" style={{ animationDelay: '240ms' }}>
                {stageId.startsWith('mausoleum_')
                  ? `Урна разбита! Осталось призраков: ${result.bossHpPercentLeft}%`
                  : stageId.startsWith('run_gun')
                    ? `Пройдено ${100 - result.bossHpPercentLeft}% дистанции`
                    : <>У босса осталось <span className="font-mono-num font-extrabold">{result.bossHpPercentLeft}%</span> здоровья</>}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={onRetry}
                className="ink-btn flex min-h-[48px] sm:min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-amber-300 px-4 py-2 text-sm font-extrabold text-[#0e1117]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Ещё раз</span>
              </button>
              <button
                type="button"
                onClick={onBackToMap}
                className="ink-btn flex min-h-[48px] sm:min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[#ff4d4f] px-4 py-2 text-sm font-extrabold text-white"
              >
                <Map className="h-4 w-4" />
                <span>На карту</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Multiplayer Chat during online battles */}
      {mpRoomCode && !result && (
        <MultiplayerChat
          variant="floating"
          role={netRole === 'local' ? null : netRole}
          roomCode={mpRoomCode}
          floatingClassName={showTouch ? 'top-20 right-3' : 'bottom-4 right-4 safe-pb'}
        />
      )}
    </div>
  );
};
