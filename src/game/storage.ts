import { ACHIEVEMENTS, BOSS_IDS, ISLAND1_BOSS_IDS, isIsland2Unlocked, isIsland3Unlocked } from './catalog';
import { BossId, BossRecord, Grade, PlayerInventory, RunGunRecord, SaveData, SaveSlotId, SuperArtId, WeaponId } from './types';

const LEGACY_STORAGE_KEY = 'cuphead_remake_save_v1';
const SLOT_KEYS: Record<SaveSlotId, string> = {
  A: 'cuphead_remake_slot_A_v2',
  B: 'cuphead_remake_slot_B_v2',
  K: 'cuphead_remake_slot_K_v2',
};

export const SAVE_SLOTS: Array<{ id: SaveSlotId; label: string }> = [
  { id: 'A', label: 'Сохранение А' },
  { id: 'B', label: 'Сохранение Б' },
  { id: 'K', label: 'Сохранение К' },
];

const EMPTY_RECORD = (): BossRecord => ({
  simple: false,
  regular: false,
  expert: false,
  bestGrade: null,
  bestTime: null,
  noDamage: false,
});

const EMPTY_RUN_GUN = (): RunGunRecord => ({
  cleared: false,
  pacifist: false,
  bestGrade: null,
  bestTime: null,
  coinsCollected: 0,
});

export function createDefaultSave(): SaveData {
  return {
    version: 2,
    coins: 0, // Start with 0 coins: +1 from Tutorial, +3 from Corn NPC!
    ownedWeapons: ['peashooter'],
    equippedPrimary: 'peashooter',
    equippedSecondary: null,
    ownedCharms: [],
    equippedCharm: null,
    p2: {
      ownedWeapons: ['peashooter'],
      equippedPrimary: 'peashooter',
      equippedSecondary: null,
      ownedCharms: [],
      equippedCharm: null,
    },
    bosses: {
      volt_diva: EMPTY_RECORD(),
      chrono_titan: EMPTY_RECORD(),
      nitro_kraken: EMPTY_RECORD(),
      astra_sphinx: EMPTY_RECORD(),
      sky_baron: EMPTY_RECORD(),
      neon_clown: EMPTY_RECORD(),
      magma_golem: EMPTY_RECORD(),
      vortex_bird: EMPTY_RECORD(),
      cyber_queen: EMPTY_RECORD(),
      metal_dragon: EMPTY_RECORD(),
      veggie_gang: EMPTY_RECORD(),
      ghost_conductor: EMPTY_RECORD(),
      clockwork_reaper: EMPTY_RECORD(),
      candy_baron: EMPTY_RECORD(),
      ember_pharaoh: EMPTY_RECORD(),
      the_devil: EMPTY_RECORD(),
    },
    runGun: EMPTY_RUN_GUN(),
    runGun2: EMPTY_RUN_GUN(),
    runGun3: EMPTY_RUN_GUN(),
    runGun4: EMPTY_RUN_GUN(),
    mausoleums: { 1: false, 2: false, 3: false },
    unlockedSupers: [],
    equippedSuper: null,
    introSeen: false,
    devilDefeated: false,
    achievements: [],
    stats: {
      totalParries: 0,
      totalWins: 0,
      totalDeaths: 0,
      coinsSpent: 0,
      totalExUsed: 0,
      tutorialCompleted: false,
      cornNpcClaimed: false,
    },
    settings: {
      sfxEnabled: true,
      sfxVolume: 0.75,
      musicEnabled: true,
      musicVolume: 0.45,
      graphics: 'high',
      touchMode: 'auto',
      autoFire: true,
      aiCompanionEnabled: false,
    },
    currentIsland: 1,
    playerMapPos: { x: 0.14, y: 0.56 },
    updatedAt: Date.now(),
  };
}

function normalizeSave(raw: Partial<SaveData> | null | undefined): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;

  const bosses = { ...base.bosses };
  for (const id of BOSS_IDS) {
    const rec = raw.bosses?.[id];
    if (rec && typeof rec === 'object') {
      bosses[id] = {
        simple: Boolean(rec.simple),
        regular: Boolean(rec.regular),
        expert: Boolean(rec.expert),
        bestGrade: (rec.bestGrade as Grade | null) ?? null,
        bestTime: typeof rec.bestTime === 'number' ? rec.bestTime : null,
        noDamage: Boolean(rec.noDamage),
      };
    }
  }

  const ownedWeapons: WeaponId[] = Array.isArray(raw.ownedWeapons)
    ? Array.from(new Set(['peashooter', ...raw.ownedWeapons])) as WeaponId[]
    : base.ownedWeapons;

  const equippedPrimary = ownedWeapons.includes(raw.equippedPrimary as WeaponId)
    ? (raw.equippedPrimary as WeaponId)
    : 'peashooter';

  const equippedSecondary =
    raw.equippedSecondary &&
    raw.equippedSecondary !== equippedPrimary &&
    ownedWeapons.includes(raw.equippedSecondary as WeaponId)
      ? (raw.equippedSecondary as WeaponId)
      : null;

  const ownedCharms = Array.isArray(raw.ownedCharms)
    ? Array.from(new Set(raw.ownedCharms))
    : [];

  const equippedCharm =
    raw.equippedCharm && ownedCharms.includes(raw.equippedCharm)
      ? raw.equippedCharm
      : null;

  const rawP2 = raw.p2;
  const p2OwnedWeapons: WeaponId[] = Array.isArray(rawP2?.ownedWeapons)
    ? (Array.from(new Set(['peashooter', ...rawP2!.ownedWeapons])) as WeaponId[])
    : ['peashooter'];
  const p2Primary = p2OwnedWeapons.includes(rawP2?.equippedPrimary as WeaponId)
    ? (rawP2!.equippedPrimary as WeaponId)
    : 'peashooter';
  const p2Secondary =
    rawP2?.equippedSecondary &&
    rawP2.equippedSecondary !== p2Primary &&
    p2OwnedWeapons.includes(rawP2.equippedSecondary as WeaponId)
      ? (rawP2.equippedSecondary as WeaponId)
      : null;
  const p2OwnedCharms = Array.isArray(rawP2?.ownedCharms)
    ? Array.from(new Set(rawP2!.ownedCharms))
    : [];
  const p2EquippedCharm =
    rawP2?.equippedCharm && p2OwnedCharms.includes(rawP2.equippedCharm)
      ? rawP2.equippedCharm
      : null;
  const p2: PlayerInventory = {
    ownedWeapons: p2OwnedWeapons,
    equippedPrimary: p2Primary,
    equippedSecondary: p2Secondary,
    ownedCharms: p2OwnedCharms,
    equippedCharm: p2EquippedCharm,
  };

  return {
    version: 2,
    coins: typeof raw.coins === 'number' && Number.isFinite(raw.coins) ? Math.max(0, Math.floor(raw.coins)) : base.coins,
    ownedWeapons,
    equippedPrimary,
    equippedSecondary,
    ownedCharms,
    equippedCharm,
    p2,
    bosses,
    runGun: {
      cleared: Boolean(raw.runGun?.cleared),
      pacifist: Boolean(raw.runGun?.pacifist),
      bestGrade: (raw.runGun?.bestGrade as Grade | null) ?? null,
      bestTime: typeof raw.runGun?.bestTime === 'number' ? raw.runGun.bestTime : null,
      coinsCollected: Math.max(0, Math.floor(raw.runGun?.coinsCollected ?? 0)),
    },
    runGun2: {
      cleared: Boolean(raw.runGun2?.cleared),
      pacifist: Boolean(raw.runGun2?.pacifist),
      bestGrade: (raw.runGun2?.bestGrade as Grade | null) ?? null,
      bestTime: typeof raw.runGun2?.bestTime === 'number' ? raw.runGun2.bestTime : null,
      coinsCollected: Math.max(0, Math.floor(raw.runGun2?.coinsCollected ?? 0)),
    },
    runGun3: {
      cleared: Boolean(raw.runGun3?.cleared),
      pacifist: Boolean(raw.runGun3?.pacifist),
      bestGrade: (raw.runGun3?.bestGrade as Grade | null) ?? null,
      bestTime: typeof raw.runGun3?.bestTime === 'number' ? raw.runGun3.bestTime : null,
      coinsCollected: Math.max(0, Math.floor(raw.runGun3?.coinsCollected ?? 0)),
    },
    runGun4: {
      cleared: Boolean(raw.runGun4?.cleared),
      pacifist: Boolean(raw.runGun4?.pacifist),
      bestGrade: (raw.runGun4?.bestGrade as Grade | null) ?? null,
      bestTime: typeof raw.runGun4?.bestTime === 'number' ? raw.runGun4.bestTime : null,
      coinsCollected: Math.max(0, Math.floor(raw.runGun4?.coinsCollected ?? 0)),
    },
    mausoleums: {
      1: Boolean(raw.mausoleums?.[1]),
      2: Boolean(raw.mausoleums?.[2]),
      3: Boolean(raw.mausoleums?.[3]),
    },
    unlockedSupers: Array.isArray(raw.unlockedSupers)
      ? (Array.from(
          new Set(
            raw.unlockedSupers.filter(
              (s): s is SuperArtId => s === 'super_beam' || s === 'super_shield' || s === 'super_giant'
            )
          )
        ) as SuperArtId[])
      : [],
    equippedSuper:
      raw.equippedSuper &&
      Array.isArray(raw.unlockedSupers) &&
      raw.unlockedSupers.includes(raw.equippedSuper)
        ? raw.equippedSuper
        : Array.isArray(raw.unlockedSupers) && raw.unlockedSupers.length > 0
          ? raw.unlockedSupers[0]
          : null,
    introSeen: Boolean(raw.introSeen),
    devilDefeated: Boolean(raw.devilDefeated || bosses.the_devil?.simple || bosses.the_devil?.regular || bosses.the_devil?.expert),
    achievements: Array.isArray(raw.achievements) ? Array.from(new Set(raw.achievements)) : [],
    stats: {
      totalParries: Math.max(0, Math.floor(raw.stats?.totalParries ?? 0)),
      totalWins: Math.max(0, Math.floor(raw.stats?.totalWins ?? 0)),
      totalDeaths: Math.max(0, Math.floor(raw.stats?.totalDeaths ?? 0)),
      coinsSpent: Math.max(0, Math.floor(raw.stats?.coinsSpent ?? 0)),
      totalExUsed: Math.max(0, Math.floor(raw.stats?.totalExUsed ?? 0)),
      tutorialCompleted: Boolean(raw.stats?.tutorialCompleted),
      cornNpcClaimed: Boolean(raw.stats?.cornNpcClaimed),
    },
    settings: {
      sfxEnabled: raw.settings?.sfxEnabled ?? base.settings.sfxEnabled,
      sfxVolume: clamp01(raw.settings?.sfxVolume ?? base.settings.sfxVolume),
      musicEnabled: raw.settings?.musicEnabled ?? base.settings.musicEnabled,
      musicVolume: clamp01(raw.settings?.musicVolume ?? base.settings.musicVolume),
      graphics:
        raw.settings?.graphics === 'low' ||
        raw.settings?.graphics === 'medium' ||
        raw.settings?.graphics === 'high'
          ? raw.settings.graphics
          : base.settings.graphics,
      touchMode:
        raw.settings?.touchMode === 'auto' ||
        raw.settings?.touchMode === 'on' ||
        raw.settings?.touchMode === 'off'
          ? raw.settings.touchMode
          : base.settings.touchMode,
      autoFire: raw.settings?.autoFire ?? base.settings.autoFire,
      aiCompanionEnabled: Boolean(raw.settings?.aiCompanionEnabled),
    },
    currentIsland:
      raw.currentIsland === 3 && isIsland3Unlocked({ ...base, bosses })
        ? 3
        : raw.currentIsland === 2 && isIsland2Unlocked({ ...base, bosses })
          ? 2
          : 1,
    playerMapPos: {
      x:
        typeof raw.playerMapPos?.x === 'number'
          ? Math.max(0.08, Math.min(0.92, raw.playerMapPos.x))
          : base.playerMapPos.x,
      y:
        typeof raw.playerMapPos?.y === 'number'
          ? Math.max(0.14, Math.min(0.86, raw.playerMapPos.y))
          : base.playerMapPos.y,
    },
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.5));
}

export function loadSave(slot: SaveSlotId = 'A'): SaveData {
  try {
    const key = SLOT_KEYS[slot];
    const raw = window.localStorage.getItem(key);
    if (raw) {
      return normalizeSave(JSON.parse(raw) as Partial<SaveData>);
    }
    // Migrate legacy single-slot save into Slot A once
    if (slot === 'A') {
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        const migrated = normalizeSave(JSON.parse(legacy) as Partial<SaveData>);
        window.localStorage.setItem(key, JSON.stringify(migrated));
        return migrated;
      }
    }
    return createDefaultSave();
  } catch {
    return createDefaultSave();
  }
}

export function hasSlotData(slot: SaveSlotId): boolean {
  try {
    const raw = window.localStorage.getItem(SLOT_KEYS[slot]);
    if (raw) {
      return hasAnySaveProgress(normalizeSave(JSON.parse(raw) as Partial<SaveData>));
    }
    if (slot === 'A') {
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) return hasAnySaveProgress(normalizeSave(JSON.parse(legacy) as Partial<SaveData>));
    }
    return false;
  } catch {
    return false;
  }
}

export function persistSave(data: SaveData, slot: SaveSlotId = 'A'): void {
  try {
    const next = { ...data, updatedAt: Date.now() };
    window.localStorage.setItem(SLOT_KEYS[slot], JSON.stringify(next));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function deleteSlotSave(slot: SaveSlotId): void {
  try {
    window.localStorage.removeItem(SLOT_KEYS[slot]);
    if (slot === 'A') {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function exportSaveCode(data: SaveData): string {
  const json = JSON.stringify(data);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `CH26-${btoa(binary)}`;
}

export function importSaveCode(code: string): SaveData | null {
  try {
    const clean = code.trim();
    const base64 = clean.startsWith('CH26-') ? clean.slice(5) : clean;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SaveData>;
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizeSave(parsed);
  } catch {
    return null;
  }
}

export function hasAnySaveProgress(data: SaveData): boolean {
  if (data.stats.tutorialCompleted || data.stats.cornNpcClaimed) return true;
  if (data.runGun?.cleared || data.runGun2?.cleared || data.runGun3?.cleared || data.runGun4?.cleared) return true;
  if (data.mausoleums?.[1] || data.mausoleums?.[2] || data.mausoleums?.[3]) return true;
  if (data.stats.totalWins > 0) return true;
  if (data.ownedWeapons.length > 1) return true;
  if (data.ownedCharms.length > 0) return true;
  return BOSS_IDS.some((id) => {
    const b = data.bosses[id];
    return b.simple || b.regular || b.expert;
  });
}

export function getAchievementProgress(data: SaveData, achId: string): { current: number; target: number } {
  const def = ACHIEVEMENTS.find((a) => a.id === achId);
  if (!def) return { current: 0, target: 1 };

  const regCount = BOSS_IDS.filter((id) => data.bosses[id]?.regular).length;
  const i1RegCount = ISLAND1_BOSS_IDS.filter((id) => data.bosses[id]?.regular).length;
  const expCount = BOSS_IDS.filter((id) => data.bosses[id]?.expert).length;
  const i1ExpCount = ISLAND1_BOSS_IDS.filter((id) => data.bosses[id]?.expert).length;
  const anyCount = BOSS_IDS.filter(
    (id) => data.bosses[id]?.simple || data.bosses[id]?.regular || data.bosses[id]?.expert
  ).length;
  const noDmgCount = BOSS_IDS.filter((id) => data.bosses[id]?.noDamage).length;
  const dragon = data.bosses.metal_dragon;

  let current = 0;
  switch (def.kind) {
    case 'tutorial':
      current = data.stats.tutorialCompleted ? 1 : 0;
      break;
    case 'boss_any':
      current = anyCount;
      break;
    case 'boss_regular':
      current = regCount;
      break;
    case 'all_regular':
      current = i1RegCount;
      break;
    case 'boss_expert':
      current = expCount;
      break;
    case 'all_expert':
      current = i1ExpCount;
      break;
    case 'island2_unlock':
      current = isIsland2Unlocked(data) ? 1 : 0;
      break;
    case 'metal_dragon':
      current = dragon && (dragon.simple || dragon.regular || dragon.expert) ? 1 : 0;
      break;
    case 'parries':
      current = data.stats.totalParries;
      break;
    case 'no_damage':
      current = noDmgCount;
      break;
    case 'weapons':
      current = data.ownedWeapons.length;
      break;
    case 'shop_spend':
      current = data.stats.coinsSpent;
      break;
    case 'mausoleum_any':
      current = data.mausoleums?.[1] || data.mausoleums?.[2] || data.mausoleums?.[3] ? 1 : 0;
      break;
    case 'devil_defeated':
      current =
        data.devilDefeated ||
        data.bosses.the_devil?.simple ||
        data.bosses.the_devil?.regular ||
        data.bosses.the_devil?.expert
          ? 1
          : 0;
      break;
  }

  return { current: Math.min(current, def.target), target: def.target };
}

export function evaluateNewAchievements(data: SaveData): {
  unlockedIds: string[];
  bonusCoins: number;
} {
  const unlockedIds: string[] = [];
  let bonusCoins = 0;

  for (const ach of ACHIEVEMENTS) {
    if (data.achievements.includes(ach.id)) continue;
    const { current, target } = getAchievementProgress(data, ach.id);
    if (current >= target) {
      unlockedIds.push(ach.id);
      bonusCoins += ach.rewardCoins;
    }
  }

  return { unlockedIds, bonusCoins };
}

export function isExpertUnlocked(data: SaveData, bossId: BossId): boolean {
  return Boolean(data.bosses[bossId]?.regular);
}

const GRADE_RANK: Record<Grade, number> = {
  C: 1,
  B: 2,
  A: 3,
  'A+': 4,
  S: 5,
  P: 6,
};

export function pickBetterGrade(a: Grade | null, b: Grade): Grade {
  if (!a) return b;
  return GRADE_RANK[b] > GRADE_RANK[a] ? b : a;
}
