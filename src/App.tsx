import React, { useCallback, useEffect, useState } from 'react';
import { BattleView } from './components/BattleView';
import { MugmanJoinCard } from './components/CharacterArt';
import { AchievementsModal, SettingsModal } from './components/Modals';
import { MultiplayerModal } from './components/MultiplayerModal';
import { OverworldView } from './components/OverworldView';
import { ShopView } from './components/ShopView';
import { DevilIntroCutscene, DevilVictoryCutscene, IntroStorybook } from './components/StoryCutscenes';
import { TitleScreen } from './components/TitleScreen';
import { ToastBanner } from './components/ToastBanner';
import { arcadeAudio } from './game/audio';
import { ACHIEVEMENTS, getCharm, getSuperArt, getWeapon } from './game/catalog';
import { gamepadReader } from './game/gamepad';
import { mpClient } from './game/mpClient';
import { NetMapPos, NetRole, NetRoomSnapshot } from './game/netTypes';
import {
  createDefaultSave,
  deleteSlotSave,
  evaluateNewAchievements,
  loadSave,
  persistSave,
  pickBetterGrade,
} from './game/storage';
import {
  BattleResult,
  BossId,
  CharmId,
  Difficulty,
  GameSettings,
  MausoleumId,
  PlayerInventory,
  SaveData,
  SaveSlotId,
  Screen,
  StageId,
  SuperArtId,
  WeaponId,
} from './game/types';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export default function App() {
  const [activeSlot, setActiveSlot] = useState<SaveSlotId>('A');
  const [save, setSave] = useState<SaveData>(() => loadSave('A'));
  const [screen, setScreen] = useState<Screen>('title');
  const [battleStage, setBattleStage] = useState<{ stageId: StageId; difficulty: Difficulty }>({
    stageId: 'volt_diva',
    difficulty: 'regular',
  });
  const [battleNonce, setBattleNonce] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const [toast, setToast] = useState<{ key: number; title: string; subtitle: string } | null>(null);
  const [isTouch, setIsTouch] = useState(() => detectTouchDevice());
  const [gamepadConnected, setGamepadConnected] = useState(() => gamepadReader.isAnyConnected());
  const [keyboardActive, setKeyboardActive] = useState(false);
  const [coopActive, setCoopActive] = useState(false);
  const [showMugmanCard, setShowMugmanCard] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [devilIntroOpen, setDevilIntroOpen] = useState(false);
  const [devilVictoryOpen, setDevilVictoryOpen] = useState(false);
  const [pendingDevilDiff, setPendingDevilDiff] = useState<Difficulty>('regular');

  // Online WebSocket multiplayer state
  const [mpOpen, setMpOpen] = useState(false);
  const [mpBusy, setMpBusy] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpRoomCode, setMpRoomCode] = useState<string | null>(null);
  const [mpRole, setMpRole] = useState<NetRole | null>(null);
  const [mpRoom, setMpRoom] = useState<NetRoomSnapshot | null>(null);
  const [remoteMapPos, setRemoteMapPos] = useState<NetMapPos | null>(null);
  const [inviteCode, setInviteCode] = useState('');

  useEffect(() => {
    const check = () => setIsTouch(detectTouchDevice());
    const onGpConnect = () => {
      setGamepadConnected(true);
      arcadeAudio.unlock();
    };
    const onGpDisconnect = () => {
      setGamepadConnected(gamepadReader.isAnyConnected());
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      setKeyboardActive(true);
    };
    const onTouchStart = () => {
      if (!gamepadReader.isAnyConnected()) {
        setKeyboardActive(false);
      }
    };
    window.addEventListener('resize', check);
    window.addEventListener('gamepadconnected', onGpConnect);
    window.addEventListener('gamepaddisconnected', onGpDisconnect);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    // Also detect already-connected pads that only wake up on button press
    const pollId = window.setInterval(() => {
      const nowConn = gamepadReader.isAnyConnected();
      setGamepadConnected((prev) => (prev === nowConn ? prev : nowConn));
    }, 1000);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('gamepadconnected', onGpConnect);
      window.removeEventListener('gamepaddisconnected', onGpDisconnect);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('touchstart', onTouchStart);
      window.clearInterval(pollId);
    };
  }, []);

  // Configure audio engine & persist save automatically to the active slot
  useEffect(() => {
    arcadeAudio.configure(save.settings);
    persistSave(save, activeSlot);
  }, [save, activeSlot]);

  // Switch music track dynamically by screen / boss
  useEffect(() => {
    if (screen === 'title') arcadeAudio.setTrack('title');
    else if (screen === 'overworld') arcadeAudio.setTrack('overworld');
    else if (screen === 'shop') arcadeAudio.setTrack('shop');
    else arcadeAudio.setTrack(battleStage.stageId);
  }, [screen, battleStage.stageId]);

  // Unlock & keep retrying audio on PC/iOS whenever the browser paused autoplay
  useEffect(() => {
    const wakeAudio = () => {
      arcadeAudio.ensurePlaying();
    };
    window.addEventListener('pointerdown', wakeAudio, { passive: true });
    window.addEventListener('click', wakeAudio, { passive: true });
    window.addEventListener('touchstart', wakeAudio, { passive: true });
    window.addEventListener('keydown', wakeAudio);
    const gpAudioCheck = window.setInterval(() => {
      if (gamepadReader.isAnyConnected()) {
        const gp = gamepadReader.poll();
        if (gp.anyButtonPressed) arcadeAudio.ensurePlaying();
      }
    }, 150);
    return () => {
      window.removeEventListener('pointerdown', wakeAudio);
      window.removeEventListener('click', wakeAudio);
      window.removeEventListener('touchstart', wakeAudio);
      window.removeEventListener('keydown', wakeAudio);
      window.clearInterval(gpAudioCheck);
    };
  }, []);

  // Two-Player Mode: pressing Keyboard AND Gamepad simultaneously spawns Mugman (P2)
  useEffect(() => {
    if (coopActive) return;
    let lastKbTs = 0;
    let lastGpTs = 0;
    let hideTimer: number | null = null;
    let triggered = false;
    const WINDOW_MS = 650;

    const triggerJoin = () => {
      if (triggered) return;
      triggered = true;
      setCoopActive(true);
      setShowMugmanCard(true);
      hideTimer = window.setTimeout(() => {
        setShowMugmanCard(false);
      }, 2000);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      lastKbTs = performance.now();
      if (lastGpTs > 0 && lastKbTs - lastGpTs <= WINDOW_MS) {
        triggerJoin();
      }
    };

    let raf = 0;
    const poll = () => {
      if (triggered) return;
      if (gamepadReader.isAnyConnected()) {
        const gp = gamepadReader.poll();
        if (gp.anyButtonPressed || Math.abs(gp.moveX) > 0.45 || Math.abs(gp.moveY) > 0.45) {
          lastGpTs = performance.now();
          if (lastKbTs > 0 && lastGpTs - lastKbTs <= WINDOW_MS) {
            triggerJoin();
            return;
          }
        }
      }
      raf = requestAnimationFrame(poll);
    };

    window.addEventListener('keydown', onKeyDown);
    raf = requestAnimationFrame(poll);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      cancelAnimationFrame(raf);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, [coopActive]);

  const showToast = useCallback((title: string, subtitle: string) => {
    setToast({ key: Date.now(), title, subtitle });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  // Auto-open invite modal when opening a shared link with ?room=CODE
  useEffect(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('room')?.toUpperCase().trim();
      if (code && code.length >= 4) {
        setInviteCode(code.slice(0, 6));
        setMpOpen(true);
      }
    } catch {
      // ignore invalid URL
    }
  }, []);

  // Subscribe to WebSocket multiplayer events
  useEffect(() => {
    let joinCardTimer: number | null = null;
    const unsub = mpClient.subscribe((msg) => {
      switch (msg.type) {
        case 'room:created':
          setMpBusy(false);
          setMpError(null);
          setMpRoomCode(msg.code);
          setMpRole('host');
          setMpRoom(msg.room);
          setScreen((prev) => (prev === 'title' ? 'overworld' : prev));
          showToast(`Комната ${msg.code}`, 'Отправь код или ссылку другу!');
          break;
        case 'room:joined':
          setMpBusy(false);
          setMpError(null);
          setMpRoomCode(msg.code);
          setMpRole('guest');
          setMpRoom(msg.room);
          setRemoteMapPos(msg.room.host.mapPos);
          setSave((prev) => ({ ...prev, currentIsland: msg.room.island }));
          setScreen((prev) => (prev === 'title' ? 'overworld' : prev));
          setMpOpen(false);
          showToast(`В комнате ${msg.code}`, 'Ты играешь за Магмэна (синий)');
          break;
        case 'room:rejoined':
          setMpRoomCode(msg.code);
          setMpRole(msg.role);
          setMpRoom(msg.room);
          setMpError(null);
          break;
        case 'room:state':
          setMpRoom(msg.room);
          break;
        case 'peer:joined':
          setMpRoom(msg.room);
          if (msg.role === 'guest') {
            setRemoteMapPos(msg.room.guest?.mapPos ?? null);
            setShowMugmanCard(true);
            if (joinCardTimer !== null) window.clearTimeout(joinCardTimer);
            joinCardTimer = window.setTimeout(() => setShowMugmanCard(false), 2000);
            showToast('Магмэн подключился!', 'Выберите босса для боя вдвоём.');
          } else {
            setRemoteMapPos(msg.room.host.mapPos);
          }
          break;
        case 'peer:left':
          setMpRoom(msg.room);
          setRemoteMapPos(null);
          showToast(
            msg.role === 'guest' ? 'Магмэн вышел' : 'Хост отключился',
            'Ждём переподключения…'
          );
          break;
        case 'room:error':
          setMpBusy(false);
          setMpError(msg.message);
          if (msg.message.includes('закрыл') || msg.message.includes('не существует')) {
            setMpRoomCode(null);
            setMpRole(null);
            setMpRoom(null);
            setRemoteMapPos(null);
          }
          break;
        case 'map:move':
          setRemoteMapPos(msg.pos);
          break;
        case 'map:island':
          setSave((prev) => ({
            ...prev,
            currentIsland: msg.island,
            playerMapPos:
              msg.island === 3
                ? { x: 0.14, y: 0.50 }
                : msg.island === 2
                  ? { x: 0.19, y: 0.57 }
                  : { x: 0.80, y: 0.62 },
          }));
          break;
        case 'battle:start':
          setBattleStage({ stageId: msg.stageId, difficulty: msg.difficulty });
          setBattleNonce((n) => n + 1);
          setMpOpen(false);
          setSettingsOpen(false);
          setAchievementsOpen(false);
          setStoryOpen(false);
          setDevilIntroOpen(false);
          setDevilVictoryOpen(false);
          setScreen('battle');
          break;
        case 'battle:retry':
          setBattleNonce((n) => n + 1);
          setScreen('battle');
          break;
        case 'battle:back':
          setScreen('overworld');
          break;
      }
    });
    return () => {
      unsub();
      if (joinCardTimer !== null) window.clearTimeout(joinCardTimer);
    };
  }, [showToast]);

  // Keep local inventory synced to room when weapons/charms change
  useEffect(() => {
    if (!mpRoomCode) return;
    mpClient.sendInventory({
      ownedWeapons: save.ownedWeapons,
      equippedPrimary: save.equippedPrimary,
      equippedSecondary: save.equippedSecondary,
      ownedCharms: save.ownedCharms,
      equippedCharm: save.equippedCharm,
    });
  }, [
    mpRoomCode,
    save.ownedWeapons,
    save.equippedPrimary,
    save.equippedSecondary,
    save.ownedCharms,
    save.equippedCharm,
  ]);

  const commitSaveWithAchievements = useCallback(
    (updater: (prev: SaveData) => SaveData) => {
      setSave((prev) => {
        const draft = updater(prev);
        const { unlockedIds, bonusCoins } = evaluateNewAchievements(draft);
        if (unlockedIds.length === 0) return draft;
        arcadeAudio.achievement();
        const firstDef = ACHIEVEMENTS.find((a) => a.id === unlockedIds[0]);
        if (firstDef) {
          showToast(firstDef.name, `Награда: +${bonusCoins} мон.`);
        }
        return {
          ...draft,
          coins: draft.coins + bonusCoins,
          achievements: [...draft.achievements, ...unlockedIds],
        };
      });
    },
    [showToast]
  );

  const handleSaveMapPos = useCallback((pos: { x: number; y: number }) => {
    setSave((prev) => ({ ...prev, playerMapPos: pos }));
  }, []);

  const handleSailToIsland = useCallback((island: 1 | 2 | 3) => {
    arcadeAudio.click();
    const pos =
      island === 3
        ? { x: 0.14, y: 0.50 }
        : island === 2
          ? { x: 0.19, y: 0.57 }
          : { x: 0.80, y: 0.62 };
    setSave((prev) => ({
      ...prev,
      currentIsland: island,
      playerMapPos: pos,
    }));
    if (mpClient.role === 'host') {
      mpClient.sendIsland(island, pos);
    }
  }, []);

  const handleUpdateSettings = (next: GameSettings) => {
    arcadeAudio.click();
    setSave((prev) => ({ ...prev, settings: next }));
  };

  const handleToggleAiCompanion = useCallback(() => {
    arcadeAudio.click();
    setSave((prev) => {
      const nextEnabled = !prev.settings.aiCompanionEnabled;
      showToast(
        nextEnabled ? 'AI-Компаньон включён' : 'AI-Компаньон выключен',
        nextEnabled
          ? 'Магмэн подключится к боям с боссами через WebSocket'
          : 'Магмэн-бот отключён'
      );
      return {
        ...prev,
        settings: { ...prev.settings, aiCompanionEnabled: nextEnabled },
      };
    });
  }, [showToast]);

  const handleBuyWeapon = (id: WeaponId) => {
    const w = getWeapon(id);
    if (save.ownedWeapons.includes(id) || save.coins < w.price) return;
    arcadeAudio.buy();
    commitSaveWithAchievements((prev) => ({
      ...prev,
      coins: prev.coins - w.price,
      ownedWeapons: [...prev.ownedWeapons, id],
      equippedSecondary: prev.equippedSecondary ?? id,
      stats: { ...prev.stats, coinsSpent: prev.stats.coinsSpent + w.price },
    }));
  };

  const handleEquipWeapon = (id: WeaponId, slot: 'primary' | 'secondary') => {
    arcadeAudio.click();
    setSave((prev) => {
      if (slot === 'primary') {
        return {
          ...prev,
          equippedPrimary: id,
          equippedSecondary: prev.equippedSecondary === id ? prev.equippedPrimary : prev.equippedSecondary,
        };
      }
      return {
        ...prev,
        equippedSecondary: prev.equippedPrimary === id ? prev.equippedSecondary : id,
      };
    });
  };

  const handleBuyCharm = (id: CharmId) => {
    const c = getCharm(id);
    if (!c || save.ownedCharms.includes(id) || save.coins < c.price) return;
    arcadeAudio.buy();
    commitSaveWithAchievements((prev) => ({
      ...prev,
      coins: prev.coins - c.price,
      ownedCharms: [...prev.ownedCharms, id],
      equippedCharm: prev.equippedCharm ?? id,
      stats: { ...prev.stats, coinsSpent: prev.stats.coinsSpent + c.price },
    }));
  };

  const handleToggleCharm = (id: CharmId) => {
    arcadeAudio.click();
    setSave((prev) => ({
      ...prev,
      equippedCharm: prev.equippedCharm === id ? null : id,
    }));
  };

  const handleSelectSuper = (id: SuperArtId) => {
    arcadeAudio.click();
    setSave((prev) => ({
      ...prev,
      equippedSuper: id,
    }));
  };

  const ensureP2 = (prev: SaveData): PlayerInventory =>
    prev.p2 ?? {
      ownedWeapons: ['peashooter'],
      equippedPrimary: 'peashooter',
      equippedSecondary: null,
      ownedCharms: [],
      equippedCharm: null,
    };

  const handleBuyWeaponP2 = (id: WeaponId) => {
    const w = getWeapon(id);
    const p2Owned = save.p2?.ownedWeapons ?? ['peashooter'];
    if (p2Owned.includes(id) || save.coins < w.price) return;
    arcadeAudio.buy();
    commitSaveWithAchievements((prev) => {
      const p2 = ensureP2(prev);
      if (p2.ownedWeapons.includes(id) || prev.coins < w.price) return prev;
      return {
        ...prev,
        coins: prev.coins - w.price,
        p2: {
          ...p2,
          ownedWeapons: [...p2.ownedWeapons, id],
          equippedSecondary: p2.equippedSecondary ?? id,
        },
        stats: { ...prev.stats, coinsSpent: prev.stats.coinsSpent + w.price },
      };
    });
  };

  const handleEquipWeaponP2 = (id: WeaponId, slot: 'primary' | 'secondary') => {
    arcadeAudio.click();
    setSave((prev) => {
      const p2 = ensureP2(prev);
      if (slot === 'primary') {
        return {
          ...prev,
          p2: {
            ...p2,
            equippedPrimary: id,
            equippedSecondary: p2.equippedSecondary === id ? p2.equippedPrimary : p2.equippedSecondary,
          },
        };
      }
      return {
        ...prev,
        p2: {
          ...p2,
          equippedSecondary: p2.equippedPrimary === id ? p2.equippedSecondary : id,
        },
      };
    });
  };

  const handleBuyCharmP2 = (id: CharmId) => {
    const c = getCharm(id);
    const p2Owned = save.p2?.ownedCharms ?? [];
    if (!c || p2Owned.includes(id) || save.coins < c.price) return;
    arcadeAudio.buy();
    commitSaveWithAchievements((prev) => {
      const p2 = ensureP2(prev);
      if (p2.ownedCharms.includes(id) || prev.coins < c.price) return prev;
      return {
        ...prev,
        coins: prev.coins - c.price,
        p2: {
          ...p2,
          ownedCharms: [...p2.ownedCharms, id],
          equippedCharm: p2.equippedCharm ?? id,
        },
        stats: { ...prev.stats, coinsSpent: prev.stats.coinsSpent + c.price },
      };
    });
  };

  const handleToggleCharmP2 = (id: CharmId) => {
    arcadeAudio.click();
    setSave((prev) => {
      const p2 = ensureP2(prev);
      return {
        ...prev,
        p2: {
          ...p2,
          equippedCharm: p2.equippedCharm === id ? null : id,
        },
      };
    });
  };

  const handleBattleFinish = useCallback(
    (raw: BattleResult): BattleResult => {
      let expertJustUnlocked = false;
      let firstTimeClear = false;
      let actualCoins = 0;

      commitSaveWithAchievements((prev) => {
        const nextStats = {
          ...prev.stats,
          totalParries: prev.stats.totalParries + raw.parries,
          totalExUsed: prev.stats.totalExUsed + raw.exUsed,
          totalWins: prev.stats.totalWins + (raw.won ? 1 : 0),
          totalDeaths: prev.stats.totalDeaths + (raw.won ? 0 : 1),
          tutorialCompleted:
            prev.stats.tutorialCompleted || (raw.stageId === 'tutorial' && raw.won),
        };

        if (raw.stageId === 'tutorial') {
          actualCoins = raw.won && !prev.stats.tutorialCompleted ? raw.coinsEarned : 0;
          firstTimeClear = raw.won && !prev.stats.tutorialCompleted;
          return {
            ...prev,
            coins: prev.coins + actualCoins,
            stats: nextStats,
          };
        }

        if (
          raw.stageId === 'mausoleum_1' ||
          raw.stageId === 'mausoleum_2' ||
          raw.stageId === 'mausoleum_3'
        ) {
          if (!raw.won) {
            return { ...prev, stats: nextStats };
          }
          const num: 1 | 2 | 3 =
            raw.stageId === 'mausoleum_3' ? 3 : raw.stageId === 'mausoleum_2' ? 2 : 1;
          const rewardSuper: SuperArtId =
            num === 1 ? 'super_beam' : num === 2 ? 'super_shield' : 'super_giant';
          const alreadyCleared = Boolean(prev.mausoleums?.[num]);
          firstTimeClear = !alreadyCleared;
          const nextSupers = prev.unlockedSupers?.includes(rewardSuper)
            ? prev.unlockedSupers
            : [...(prev.unlockedSupers ?? []), rewardSuper];
          if (firstTimeClear) {
            const sa = getSuperArt(rewardSuper);
            showToast(`Открыта ${sa?.name ?? 'Ульта'}!`, sa?.description ?? 'Используй на 5 карт EX!');
          }
          return {
            ...prev,
            mausoleums: {
              ...(prev.mausoleums ?? { 1: false, 2: false, 3: false }),
              [num]: true,
            },
            unlockedSupers: nextSupers,
            equippedSuper: prev.equippedSuper ?? rewardSuper,
            stats: nextStats,
          };
        }

        if (
          raw.stageId === 'run_gun' ||
          raw.stageId === 'run_gun_2' ||
          raw.stageId === 'run_gun_3' ||
          raw.stageId === 'run_gun_4'
        ) {
          if (!raw.won) {
            return { ...prev, stats: nextStats };
          }
          const key: 'runGun' | 'runGun2' | 'runGun3' | 'runGun4' =
            raw.stageId === 'run_gun_4'
              ? 'runGun4'
              : raw.stageId === 'run_gun_3'
                ? 'runGun3'
                : raw.stageId === 'run_gun_2'
                  ? 'runGun2'
                  : 'runGun';
          const prevRec = prev[key];
          const collected = raw.coinsCollected ?? 0;
          const prevCollected = prevRec?.coinsCollected ?? 0;
          actualCoins = Math.max(0, collected - prevCollected);
          firstTimeClear = !prevRec?.cleared;
          const nextRec = {
            cleared: true,
            pacifist: Boolean(prevRec?.pacifist || raw.isPacifist),
            bestGrade: pickBetterGrade(prevRec?.bestGrade ?? null, raw.grade),
            bestTime:
              prevRec?.bestTime == null ? raw.timeSec : Math.min(prevRec.bestTime, raw.timeSec),
            coinsCollected: Math.max(prevCollected, collected),
          };
          return {
            ...prev,
            coins: prev.coins + actualCoins,
            [key]: nextRec,
            stats: nextStats,
          };
        }

        const bossId = raw.stageId as BossId;
        const oldRec = prev.bosses[bossId] ?? {
          simple: false,
          regular: false,
          expert: false,
          bestGrade: null,
          bestTimeSec: null,
        };
        if (!raw.won) {
          return { ...prev, stats: nextStats };
        }

        firstTimeClear = !oldRec[raw.difficulty];
        expertJustUnlocked = raw.difficulty === 'regular' && !oldRec.regular;

        // First-clear-only rewards: max 2 coins on Expert, 0 on Simple/Regular or repeats
        actualCoins = firstTimeClear && raw.difficulty === 'expert' ? Math.min(2, raw.coinsEarned) : 0;

        const updatedRec = {
          simple: oldRec.simple || raw.difficulty === 'simple',
          regular: oldRec.regular || raw.difficulty === 'regular',
          expert: oldRec.expert || raw.difficulty === 'expert',
          bestGrade: pickBetterGrade(oldRec.bestGrade, raw.grade),
          bestTime:
            oldRec.bestTime === null
              ? raw.timeSec
              : Math.min(oldRec.bestTime, raw.timeSec),
          noDamage: oldRec.noDamage || raw.damageTaken === 0,
        };

        if (bossId === 'the_devil') {
          window.setTimeout(() => setDevilVictoryOpen(true), 600);
        }

        return {
          ...prev,
          coins: prev.coins + actualCoins,
          devilDefeated: Boolean(prev.devilDefeated || bossId === 'the_devil'),
          bosses: { ...prev.bosses, [bossId]: updatedRec },
          stats: nextStats,
        };
      });

      return { ...raw, coinsEarned: actualCoins, firstTimeClear, expertJustUnlocked };
    },
    [commitSaveWithAchievements]
  );

  // Always hide ALL on-screen touch buttons when a gamepad is connected or a physical keyboard is used
  const showTouch =
    save.settings.touchMode === 'off'
      ? false
      : gamepadConnected || keyboardActive
        ? false
        : save.settings.touchMode === 'on'
          ? true
          : isTouch;

  const launchBossDirect = (bossId: BossId, difficulty: Difficulty) => {
    setBattleStage({ stageId: bossId, difficulty });
    setBattleNonce((n) => n + 1);
    setScreen('battle');
    if (mpClient.role === 'host') {
      mpClient.sendBattleStart(bossId, difficulty);
    }
  };

  const startBoss = (bossId: BossId, difficulty: Difficulty) => {
    arcadeAudio.click();
    if (bossId === 'the_devil') {
      setPendingDevilDiff(difficulty);
      setDevilIntroOpen(true);
      return;
    }
    launchBossDirect(bossId, difficulty);
  };

  const startTutorial = () => {
    arcadeAudio.click();
    setBattleStage({ stageId: 'tutorial', difficulty: 'simple' });
    setBattleNonce((n) => n + 1);
    setScreen('battle');
    if (mpClient.role === 'host') {
      mpClient.sendBattleStart('tutorial', 'simple');
    }
  };

  const startRunGun = (
    stageId: 'run_gun' | 'run_gun_2' | 'run_gun_3' | 'run_gun_4' = 'run_gun'
  ) => {
    arcadeAudio.click();
    setBattleStage({ stageId, difficulty: 'regular' });
    setBattleNonce((n) => n + 1);
    setScreen('battle');
    if (mpClient.role === 'host') {
      mpClient.sendBattleStart(stageId, 'regular');
    }
  };

  const startMausoleum = (id: MausoleumId) => {
    arcadeAudio.click();
    setBattleStage({ stageId: id, difficulty: 'regular' });
    setBattleNonce((n) => n + 1);
    setScreen('battle');
    if (mpClient.role === 'host') {
      mpClient.sendBattleStart(id, 'regular');
    }
  };

  const handleClaimCornCoins = useCallback(() => {
    arcadeAudio.buy();
    setSave((prev) => {
      if (prev.stats.cornNpcClaimed) return prev;
      return {
        ...prev,
        coins: prev.coins + 3,
        stats: { ...prev.stats, cornNpcClaimed: true },
      };
    });
    showToast('Подарок от Кукурузы!', '+3 монеты добавлены в кошелёк');
  }, [showToast]);

  const getLocalInv = (): PlayerInventory => ({
    ownedWeapons: save.ownedWeapons,
    equippedPrimary: save.equippedPrimary,
    equippedSecondary: save.equippedSecondary,
    ownedCharms: save.ownedCharms,
    equippedCharm: save.equippedCharm,
  });

  const handleCreateRoom = async () => {
    arcadeAudio.click();
    setMpBusy(true);
    setMpError(null);
    const ok = await mpClient.createRoom(
      'Капхед',
      getLocalInv(),
      save.currentIsland,
      save.playerMapPos
    );
    if (!ok) {
      setMpBusy(false);
      setMpError('Не удалось подключиться к серверу комнат. Проверь соединение.');
    }
  };

  const handleJoinRoom = async (code: string) => {
    arcadeAudio.click();
    setMpBusy(true);
    setMpError(null);
    const ok = await mpClient.joinRoom(code, 'Магмэн', getLocalInv(), save.playerMapPos);
    if (!ok) {
      setMpBusy(false);
      setMpError('Сервер комнат недоступен. Попробуй чуть позже.');
    }
  };

  const handleLeaveRoom = () => {
    arcadeAudio.click();
    mpClient.leaveRoom();
    setMpRoomCode(null);
    setMpRole(null);
    setMpRoom(null);
    setRemoteMapPos(null);
    setMpError(null);
  };

  const mpPeerConnected = Boolean(
    mpRoomCode && (mpRole === 'host' ? mpRoom?.guest?.connected : mpRoom?.host?.connected)
  );
  const effectiveCoop = coopActive || mpPeerConnected;
  const isSideScroll =
    battleStage.stageId === 'tutorial' ||
    battleStage.stageId.startsWith('run_gun') ||
    battleStage.stageId.startsWith('mausoleum_');
  const battleNetRole: 'local' | 'host' | 'guest' =
    mpRoomCode && mpRole && !isSideScroll ? mpRole : 'local';

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden">
      {screen === 'title' && (
        <TitleScreen
          onSelectSlot={(slot, data) => {
            arcadeAudio.unlock();
            arcadeAudio.click();
            setActiveSlot(slot);
            setSave(data);
            if (!data.introSeen) {
              setStoryOpen(true);
            } else {
              setScreen('overworld');
            }
          }}
          onDeleteSlot={(slot) => {
            arcadeAudio.click();
            deleteSlotSave(slot);
            if (slot === activeSlot) {
              setSave(createDefaultSave());
            }
          }}
          onOpenSettings={() => {
            arcadeAudio.unlock();
            arcadeAudio.click();
            setSettingsOpen(true);
          }}
          onOpenMultiplayer={() => {
            arcadeAudio.unlock();
            arcadeAudio.click();
            setMpError(null);
            setMpOpen(true);
          }}
          onOpenStory={() => {
            arcadeAudio.unlock();
            arcadeAudio.storybookPage();
            setStoryOpen(true);
          }}
          onUnlockAudio={() => arcadeAudio.unlock()}
        />
      )}

      {screen === 'overworld' && (
        <OverworldView
          save={save}
          showTouch={showTouch}
          coopActive={effectiveCoop}
          aiCompanionEnabled={Boolean(save.settings.aiCompanionEnabled)}
          onToggleAiCompanion={handleToggleAiCompanion}
          mpRoomCode={mpRoomCode}
          mpRole={mpRole}
          mpPeerConnected={mpPeerConnected}
          remoteMapPos={remoteMapPos}
          onOpenMultiplayer={() => {
            arcadeAudio.click();
            setMpError(null);
            setMpOpen(true);
          }}
          onLiveMapPos={(pos) => {
            if (mpRoomCode) mpClient.sendMapMove(pos);
          }}
          onSaveMapPos={handleSaveMapPos}
          onOpenShop={() => {
            arcadeAudio.click();
            setScreen('shop');
          }}
          onEquipWeapon={handleEquipWeapon}
          onToggleCharm={handleToggleCharm}
          onSelectSuper={handleSelectSuper}
          onEquipWeaponP2={handleEquipWeaponP2}
          onToggleCharmP2={handleToggleCharmP2}
          onStartTutorial={startTutorial}
          onStartRunGun={startRunGun}
          onStartMausoleum={startMausoleum}
          onClaimCornCoins={handleClaimCornCoins}
          onStartBoss={startBoss}
          onSailToIsland={handleSailToIsland}
          onOpenAchievements={() => {
            arcadeAudio.click();
            setAchievementsOpen(true);
          }}
          onOpenSettings={() => {
            arcadeAudio.click();
            setSettingsOpen(true);
          }}
          onGoTitle={() => {
            arcadeAudio.click();
            setScreen('title');
          }}
        />
      )}

      {screen === 'shop' && (
        <ShopView
          save={save}
          coopActive={effectiveCoop}
          onBack={() => {
            arcadeAudio.click();
            setScreen('overworld');
          }}
          onBuyWeapon={handleBuyWeapon}
          onBuyCharm={handleBuyCharm}
          onBuyWeaponP2={handleBuyWeaponP2}
          onBuyCharmP2={handleBuyCharmP2}
        />
      )}

      {screen === 'battle' && (
        <BattleView
          key={`${battleStage.stageId}-${battleStage.difficulty}-${battleNonce}`}
          stageId={battleStage.stageId}
          difficulty={battleStage.difficulty}
          save={save}
          showTouch={showTouch}
          gamepadConnected={gamepadConnected}
          coopActive={effectiveCoop}
          netRole={battleNetRole}
          mpRoomCode={mpRoomCode}
          p2InventoryOverride={mpRole === 'host' ? (mpRoom?.guest?.inventory ?? null) : null}
          aiCompanionEnabled={Boolean(save.settings.aiCompanionEnabled)}
          onToggleAiCompanion={handleToggleAiCompanion}
          onFinish={handleBattleFinish}
          onRetry={() => {
            arcadeAudio.click();
            setBattleNonce((n) => n + 1);
            if (mpClient.role === 'host') mpClient.sendBattleRetry();
          }}
          onBackToMap={() => {
            arcadeAudio.click();
            setScreen('overworld');
            if (mpClient.role === 'host') mpClient.sendBattleBack();
          }}
          onOpenSettings={() => {
            arcadeAudio.click();
            setSettingsOpen(true);
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          save={save}
          coopActive={coopActive}
          onDisconnectP2={() => {
            arcadeAudio.click();
            setCoopActive(false);
            setShowMugmanCard(false);
          }}
          onChangeSettings={handleUpdateSettings}
          onImportSave={(data) => {
            setSave(data);
            showToast('Сохранение загружено', 'Прогресс перенесён успешно.');
          }}
          onResetSave={() => {
            setSave(createDefaultSave());
            setCoopActive(false);
            setShowMugmanCard(false);
            setScreen('title');
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {achievementsOpen && (
        <AchievementsModal save={save} onClose={() => setAchievementsOpen(false)} />
      )}

      {mpOpen && (
        <MultiplayerModal
          roomCode={mpRoomCode}
          role={mpRole}
          room={mpRoom}
          busy={mpBusy}
          error={mpError}
          initialCode={inviteCode}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onClose={() => setMpOpen(false)}
        />
      )}

      {storyOpen && (
        <IntroStorybook
          onFinish={() => {
            setStoryOpen(false);
            setSave((prev) => ({ ...prev, introSeen: true }));
            if (screen === 'title') setScreen('overworld');
          }}
        />
      )}

      {devilIntroOpen && (
        <DevilIntroCutscene
          onAcceptBadEnding={() => {
            setDevilIntroOpen(false);
            showToast('Души забраны Дьяволом...', 'Можно вернуться и выбрать «НЕТ» в любой момент!');
          }}
          onRefuseFight={() => {
            setDevilIntroOpen(false);
            launchBossDirect('the_devil', pendingDevilDiff);
          }}
          onBackToMap={() => setDevilIntroOpen(false)}
        />
      )}

      {devilVictoryOpen && (
        <DevilVictoryCutscene
          onDone={() => {
            setDevilVictoryOpen(false);
            setScreen('overworld');
            showToast('ПОЗДРАВЛЯЕМ!', 'Игра пройдена! Илья и Алфей победили Дьявола!');
          }}
        />
      )}

      {showMugmanCard && <MugmanJoinCard />}

      {toast && (
        <ToastBanner key={toast.key} title={toast.title} subtitle={toast.subtitle} />
      )}
    </main>
  );
}
