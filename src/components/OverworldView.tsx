import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Award,
  Backpack,
  Coins,
  Crown,
  Flag,
  Home,
  Lock,
  Plane,
  Play,
  Settings,
  ShoppingBag,
  Sparkles,
  Target,
  Users,
  X,
} from 'lucide-react';
import { BOSSES, DIFFICULTY_META, computeCompletionPercent, getBoss, getWeapon } from '../game/catalog';
import { gamepadReader } from '../game/gamepad';
import { MapNode, OverworldEngine } from '../game/mapEngine';
import { NetMapPos, NetRole } from '../game/netTypes';
import { isExpertUnlocked } from '../game/storage';
import { BossId, CharmId, Difficulty, SaveData, WeaponId } from '../game/types';
import { EquipModal } from './Modals';
import { TouchControls } from './TouchControls';

interface OverworldViewProps {
  save: SaveData;
  showTouch: boolean;
  coopActive?: boolean;
  mpRoomCode?: string | null;
  mpRole?: NetRole | null;
  mpPeerConnected?: boolean;
  remoteMapPos?: NetMapPos | null;
  onOpenMultiplayer?: () => void;
  onLiveMapPos?: (pos: NetMapPos) => void;
  onSaveMapPos: (pos: { x: number; y: number }) => void;
  onOpenShop: () => void;
  onEquipWeapon: (id: WeaponId, slot: 'primary' | 'secondary') => void;
  onToggleCharm: (id: CharmId) => void;
  onEquipWeaponP2?: (id: WeaponId, slot: 'primary' | 'secondary') => void;
  onToggleCharmP2?: (id: CharmId) => void;
  onStartTutorial: () => void;
  onStartRunGun: () => void;
  onStartBoss: (bossId: BossId, difficulty: Difficulty) => void;
  onSailToIsland: (island: 1 | 2) => void;
  onOpenAchievements: () => void;
  onOpenSettings: () => void;
  onGoTitle: () => void;
}

export const OverworldView: React.FC<OverworldViewProps> = ({
  save,
  showTouch,
  coopActive = false,
  mpRoomCode = null,
  mpRole = null,
  mpPeerConnected = false,
  remoteMapPos = null,
  onOpenMultiplayer,
  onLiveMapPos,
  onSaveMapPos,
  onOpenShop,
  onEquipWeapon,
  onToggleCharm,
  onEquipWeaponP2,
  onToggleCharmP2,
  onStartTutorial,
  onStartRunGun,
  onStartBoss,
  onSailToIsland,
  onOpenAchievements,
  onOpenSettings,
  onGoTitle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<OverworldEngine | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  const onLiveMapPosRef = useRef(onLiveMapPos);
  onLiveMapPosRef.current = onLiveMapPos;

  const [nearbyNode, setNearbyNode] = useState<MapNode | null>(null);
  const [selectedBossId, setSelectedBossId] = useState<BossId | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('regular');
  const [equipOpen, setEquipOpen] = useState(false);
  const [sailingTo, setSailingTo] = useState<1 | 2 | null>(null);
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new OverworldEngine(
      canvas,
      saveRef.current,
      (node) => setNearbyNode(node),
      onSaveMapPos,
      (pos) => onLiveMapPosRef.current?.(pos)
    );
    engineRef.current = engine;
    engine.start();

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    // Keyboard WASD / Arrows walking
    const keys = new Set<string>();
    const syncKeys = () => {
      let mx = 0;
      let my = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) mx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) mx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) my -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) my += 1;
      engine.setMoveVector(mx, my);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Enter' || e.code === 'Space') {
        return;
      }
      keys.add(e.code);
      syncKeys();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      syncKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      engine.destroy();
      engineRef.current = null;
    };
  }, [onSaveMapPos]);

  useEffect(() => {
    engineRef.current?.updateSave(save);
  }, [save]);

  useEffect(() => {
    if (!engineRef.current) return;
    if (mpRoomCode && mpPeerConnected && remoteMapPos && mpRole) {
      engineRef.current.setRemotePlayer({
        ...remoteMapPos,
        role: mpRole === 'host' ? 'guest' : 'host',
      });
    } else {
      engineRef.current.setRemotePlayer(null);
    }
  }, [mpRoomCode, mpPeerConnected, remoteMapPos, mpRole]);

  const openNode = (node: MapNode) => {
    if (node.kind === 'tutorial') {
      onStartTutorial();
    } else if (node.kind === 'run_gun') {
      onStartRunGun();
    } else if (node.kind === 'shop') {
      onOpenShop();
    } else if (node.kind === 'ship') {
      if (node.locked) {
        setLockNotice('Пройди всех 4 боссов 1 острова на Regular или выше!');
        window.setTimeout(() => setLockNotice(null), 2800);
        return;
      }
      const target = node.targetIsland ?? 2;
      setSailingTo(target);
      window.setTimeout(() => {
        onSailToIsland(target);
      }, 360);
      window.setTimeout(() => {
        setSailingTo(null);
      }, 760);
    } else {
      const id = node.id as BossId;
      setSelectedBossId(id);
      setDifficulty(isExpertUnlocked(save, id) ? 'regular' : 'regular');
    }
  };

  // Enter / Space trigger for nearby node
  useEffect(() => {
    const onEnter = (e: KeyboardEvent) => {
      if (selectedBossId || equipOpen) return;
      if ((e.code === 'Enter' || e.code === 'Space') && nearbyNode) {
        e.preventDefault();
        openNode(nearbyNode);
      }
    };
    window.addEventListener('keydown', onEnter);
    return () => window.removeEventListener('keydown', onEnter);
  });

  // Gamepad walking & A/B controls on overworld map
  const nearbyNodeRef = useRef<MapNode | null>(null);
  nearbyNodeRef.current = nearbyNode;
  const modalOpenRef = useRef({ boss: Boolean(selectedBossId), equip: equipOpen });
  modalOpenRef.current = { boss: Boolean(selectedBossId), equip: equipOpen };
  const openNodeRef = useRef(openNode);
  openNodeRef.current = openNode;
  const selectedBossIdRef = useRef<BossId | null>(null);
  selectedBossIdRef.current = selectedBossId;
  const difficultyRef = useRef<Difficulty>(difficulty);
  difficultyRef.current = difficulty;

  useEffect(() => {
    let raf = 0;
    let wasMoving = false;
    const loop = () => {
      const gp = gamepadReader.poll();
      if (gp.connected && engineRef.current) {
        if (modalOpenRef.current.boss || modalOpenRef.current.equip) {
          engineRef.current.setMoveVector(0, 0);
          if (gp.backPressed || (modalOpenRef.current.equip && gp.dashPressed)) {
            setSelectedBossId(null);
            setEquipOpen(false);
          } else if (modalOpenRef.current.boss && selectedBossIdRef.current) {
            if (gp.leftPressed || gp.rightPressed) {
              const unlocked = isExpertUnlocked(saveRef.current, selectedBossIdRef.current);
              const order: Difficulty[] = unlocked
                ? ['simple', 'regular', 'expert']
                : ['simple', 'regular'];
              const curIdx = Math.max(0, order.indexOf(difficultyRef.current));
              const nextIdx = gp.rightPressed
                ? (curIdx + 1) % order.length
                : (curIdx + order.length - 1) % order.length;
              setDifficulty(order[nextIdx]);
            } else if (gp.confirmPressed) {
              const id = selectedBossIdRef.current;
              setSelectedBossId(null);
              onStartBoss(id, difficultyRef.current);
            }
          }
        } else {
          if (Math.abs(gp.moveX) > 0.08 || Math.abs(gp.moveY) > 0.08) {
            engineRef.current.setMoveVector(gp.moveX, gp.moveY);
            wasMoving = true;
          } else if (wasMoving) {
            engineRef.current.setMoveVector(0, 0);
            wasMoving = false;
          }
          if (gp.dashPressed) {
            engineRef.current.setMoveVector(0, 0);
            setEquipOpen(true);
          } else if (gp.confirmPressed && nearbyNodeRef.current) {
            openNodeRef.current(nearbyNodeRef.current);
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!engineRef.current || selectedBossId || equipOpen) return;
    const direct = engineRef.current.walkToClientPoint(e.clientX, e.clientY);
    if (direct) openNode(direct);
  };

  const selectedBoss = selectedBossId ? getBoss(selectedBossId) : null;
  const selectedRec = selectedBossId ? save.bosses[selectedBossId] : null;
  const expertOpen = selectedBossId ? isExpertUnlocked(save, selectedBossId) : false;

  const islandBosses = BOSSES.filter((b) => b.island === save.currentIsland && !b.isPlane);
  const clearedRegular = islandBosses.filter((b) => save.bosses[b.id].regular).length;
  const clearedExpert = islandBosses.filter((b) => save.bosses[b.id].expert).length;
  const totalIslandBosses = islandBosses.length;

  return (
    <div className={`relative h-[100dvh] w-full overflow-hidden ${save.currentIsland === 2 ? 'bg-indigo-950' : 'bg-sky-400'}`}>
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointer}
        className="h-full w-full cursor-pointer"
      />

      {/* Top HUD Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 safe-px safe-pt">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onGoTitle}
            aria-label="На главную"
            className="ink-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#0e1117]"
          >
            <Home className="h-5 w-5" />
          </button>

          <div className="ink-panel-sm flex items-center gap-2.5 rounded-xl bg-white/95 px-3 py-2 text-xs sm:text-sm font-bold text-[#0e1117]">
            <span className="flex items-center gap-1 text-amber-600">
              <Coins className="h-4 w-4" />
              <span className="font-mono-num">{save.coins}</span>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-extrabold text-indigo-700">
              Остров {save.currentIsland}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-300">·</span>
            <span className="hidden lg:inline font-extrabold text-amber-600">
              {save.equippedCharm === 'astral_cookie' ? 'Печенька · 4 HP' : 'Герой · ' + (save.equippedCharm === 'extra_heart' ? '4 HP' : '3 HP')}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-300">·</span>
            <span className="hidden sm:inline text-slate-600">
              {getWeapon(save.equippedPrimary).name}
              {save.equippedSecondary ? ` / ${getWeapon(save.equippedSecondary).name}` : ''}
            </span>
            <span className="sm:hidden font-mono-num text-slate-700">
              {clearedRegular}/{totalIslandBosses}
            </span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          {onOpenMultiplayer && (
            <button
              type="button"
              onClick={onOpenMultiplayer}
              aria-label="Онлайн-мультиплеер"
              className={`ink-btn flex h-11 items-center gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs sm:text-sm font-extrabold whitespace-nowrap ${
                mpRoomCode
                  ? mpPeerConnected
                    ? 'bg-emerald-400 text-[#0e1117]'
                    : 'bg-sky-400 text-[#0e1117]'
                  : 'bg-indigo-500 text-white'
              }`}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span className="hidden md:inline font-mono-num">
                {mpRoomCode ? mpRoomCode : 'Онлайн'}
              </span>
              {mpRoomCode && (
                <span
                  className={`h-2.5 w-2.5 rounded-full border border-[#0e1117] ${
                    mpPeerConnected ? 'bg-white' : 'bg-amber-300 animate-pulse'
                  }`}
                />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setEquipOpen(true)}
            aria-label="Экипировка"
            className={`ink-btn flex h-11 items-center gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs sm:text-sm font-extrabold text-[#0e1117] whitespace-nowrap ${
              save.equippedCharm === 'astral_cookie' ? 'bg-amber-300' : 'bg-sky-300'
            }`}
          >
            {save.equippedCharm === 'astral_cookie' ? (
              <Sparkles className="h-4 w-4 shrink-0" />
            ) : (
              <Backpack className="h-4 w-4 shrink-0" />
            )}
            <span className="hidden md:inline">Экипировка</span>
          </button>
          <button
            type="button"
            onClick={onOpenShop}
            aria-label="Магазин"
            className="ink-btn flex h-11 items-center gap-1.5 rounded-xl bg-orange-400 px-2.5 sm:px-3 text-xs sm:text-sm font-extrabold text-[#0e1117] whitespace-nowrap"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span className="hidden md:inline">Магазин</span>
          </button>
          <button
            type="button"
            onClick={onOpenAchievements}
            aria-label="Достижения"
            className="ink-btn flex h-11 w-11 items-center justify-center rounded-xl bg-amber-300 text-[#0e1117]"
          >
            <Award className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Настройки"
            className="ink-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#0e1117]"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Progress readout on desktop bottom-left */}
      <div className="pointer-events-none fixed bottom-4 left-4 z-10 hidden md:flex items-center gap-3 rounded-xl border-[2.5px] border-[#0e1117] bg-white/90 px-3.5 py-2 text-xs font-bold text-[#0e1117] shadow-[0_3px_0_#0e1117]">
        <span className="font-mono-num text-purple-700 font-black">{computeCompletionPercent(save)}%</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span>Остров {save.currentIsland}</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span>Regular</span>
        <span className="font-mono-num text-amber-600">{clearedRegular}/{totalIslandBosses}</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span>Expert</span>
        <span className="font-mono-num text-rose-600">{clearedExpert}/{totalIslandBosses}</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span className="text-slate-500">WASD или тап по острову</span>
      </div>

      {/* Locked Ship Notice */}
      {lockNotice && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-30 -translate-x-1/2">
          <div className="ink-panel-sm animate-pop-in flex items-center gap-2 rounded-xl bg-amber-300 px-4 py-2 text-xs sm:text-sm font-extrabold text-[#0e1117] whitespace-nowrap">
            <Lock className="h-4 w-4 shrink-0" />
            <span>{lockNotice}</span>
          </div>
        </div>
      )}

      {/* Floating Proximity Action Button */}
      {nearbyNode && !selectedBossId && !equipOpen && !sailingTo && (
        <div className="pointer-events-auto fixed bottom-6 left-1/2 z-20 -translate-x-1/2 safe-pb">
          <button
            type="button"
            onClick={() => openNode(nearbyNode)}
            className={`ink-btn animate-pop-in flex min-h-[54px] items-center gap-2.5 rounded-2xl px-6 py-3 text-base font-extrabold whitespace-nowrap ${
              nearbyNode.kind === 'ship'
                ? nearbyNode.locked
                  ? 'bg-slate-600 text-white'
                  : 'bg-amber-400 text-[#0e1117]'
                : 'bg-[#ff4d4f] text-white'
            }`}
          >
            {nearbyNode.kind === 'tutorial' ? (
              <Target className="h-5 w-5" />
            ) : nearbyNode.kind === 'run_gun' ? (
              <Flag className="h-5 w-5" />
            ) : nearbyNode.kind === 'shop' ? (
              <ShoppingBag className="h-5 w-5" />
            ) : nearbyNode.kind === 'ship' ? (
              nearbyNode.locked ? <Lock className="h-5 w-5" /> : <Anchor className="h-5 w-5" />
            ) : (
              <Play className="h-5 w-5 fill-current" />
            )}
            <span>
              {nearbyNode.kind === 'boss'
                ? `Бой: ${nearbyNode.label}`
                : nearbyNode.kind === 'ship'
                  ? nearbyNode.locked
                    ? `${nearbyNode.label} · Закрыто`
                    : nearbyNode.targetIsland === 2
                      ? 'Отплыть на 2 остров'
                      : 'Вернуться на 1 остров'
                  : nearbyNode.label}
            </span>
          </button>
        </div>
      )}

      {/* Optional Mobile Joystick on Map */}
      {showTouch && !selectedBossId && !equipOpen && (
        <TouchControls
          mode="map"
          onVector={(x, y) => engineRef.current?.setMoveVector(x, y)}
        />
      )}

      {/* Boss Difficulty Select Modal */}
      {selectedBoss && selectedRec && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0e1525]/65 p-4 backdrop-blur-sm"
          onClick={() => setSelectedBossId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ink-panel animate-pop-in relative w-full max-w-md overflow-hidden rounded-3xl bg-white"
          >
            <button
              type="button"
              onClick={() => setSelectedBossId(null)}
              aria-label="Закрыть"
              className="ink-btn absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0e1117]"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="relative h-48 w-full overflow-hidden border-b-[3px] border-[#0e1117]">
              <img
                src={selectedBoss.portrait}
                alt={selectedBoss.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0e1117]/85 via-[#0e1117]/20 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 text-white">
                {selectedBoss.isFinal && (
                  <div className="mb-1 inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-[#0e1117]">
                    <Crown className="h-3 w-3" />
                    <span>Финальный босс</span>
                  </div>
                )}
                {selectedBoss.isPlane && (
                  <div className="mb-1 inline-flex items-center gap-1 rounded-md bg-sky-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-[#0e1117]">
                    <Plane className="h-3 w-3" />
                    <span>Бой на самолёте</span>
                  </div>
                )}
                <div className="text-xs font-semibold text-white/85">{selectedBoss.arenaName}</div>
                <h2 className="font-display text-2xl font-black leading-tight">
                  {selectedBoss.name}
                </h2>
              </div>
            </div>

            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>{selectedBoss.subtitle}</span>
                {selectedRec.bestGrade && (
                  <span className="font-mono-num font-extrabold text-emerald-600">
                    Ранг {selectedRec.bestGrade}
                  </span>
                )}
              </div>

              {/* 3 Difficulty Selectors */}
              <div className="grid grid-cols-3 gap-2">
                {(['simple', 'regular', 'expert'] as Difficulty[]).map((d) => {
                  const meta = DIFFICULTY_META[d];
                  const locked = d === 'expert' && !expertOpen;
                  const active = difficulty === d && !locked;
                  const cleared = selectedRec[d];

                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={locked}
                      onClick={() => setDifficulty(d)}
                      className={`ink-btn flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-center ${
                        locked
                          ? 'bg-slate-200 text-slate-500'
                          : active
                            ? 'bg-[#0e1117] text-white'
                            : 'bg-slate-50 text-[#0e1117]'
                      }`}
                    >
                      <div className="flex items-center gap-1 text-xs sm:text-sm font-extrabold">
                        {locked && <Lock className="h-3.5 w-3.5" />}
                        <span>{meta.label}</span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold ${
                          active ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {locked
                          ? 'Нужен Regular'
                          : cleared
                            ? 'Пройдено ✓'
                            : selectedBoss.rewardCoins[d] > 0
                              ? `+${selectedBoss.rewardCoins[d]} мон.`
                              : 'Без монет'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-slate-500 text-center">
                {DIFFICULTY_META[difficulty].subtitle}
                {!expertOpen && ' · Пройди Regular, чтобы открыть Expert.'}
              </p>

              {mpRole === 'guest' && mpRoomCode ? (
                <div className="rounded-2xl border-[2.5px] border-[#0e1117] bg-sky-100 px-4 py-3 text-center text-xs sm:text-sm font-extrabold text-blue-900">
                  Босс выбирается хостом (Капхед). Ждём старта…
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedBoss.id;
                    setSelectedBossId(null);
                    onStartBoss(id, difficulty);
                  }}
                  className="ink-btn flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#ff4d4f] px-6 py-3 text-base font-extrabold text-white"
                >
                  <Sparkles className="h-5 w-5" />
                  <span>Начать бой · {DIFFICULTY_META[difficulty].label}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {equipOpen && (
        <EquipModal
          save={save}
          coopActive={coopActive}
          onEquipWeapon={onEquipWeapon}
          onToggleCharm={onToggleCharm}
          onEquipWeaponP2={onEquipWeaponP2}
          onToggleCharmP2={onToggleCharmP2}
          onClose={() => setEquipOpen(false)}
        />
      )}

      {/* Smooth Sailing Transition Overlay */}
      {sailingTo && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#0e1525]/95 text-white backdrop-blur-sm animate-pop-in">
          <Anchor className="h-12 w-12 text-amber-400 animate-bounce" />
          <p className="font-display text-2xl font-black tracking-tight">
            {sailingTo === 2 ? 'Плывём на 2 остров…' : 'Возвращаемся на 1 остров…'}
          </p>
        </div>
      )}
    </div>
  );
};
