export type Screen = 'title' | 'overworld' | 'shop' | 'battle';

export type Difficulty = 'simple' | 'regular' | 'expert';

export type BossId =
  | 'volt_diva'
  | 'chrono_titan'
  | 'nitro_kraken'
  | 'astra_sphinx'
  | 'sky_baron'
  | 'neon_clown'
  | 'magma_golem'
  | 'vortex_bird'
  | 'cyber_queen'
  | 'metal_dragon'
  | 'veggie_gang'
  | 'ghost_conductor'
  | 'clockwork_reaper'
  | 'candy_baron'
  | 'ember_pharaoh'
  | 'the_devil';

export type SaveSlotId = 'A' | 'B' | 'K';

export type MausoleumId = 'mausoleum_1' | 'mausoleum_2' | 'mausoleum_3';

export type SuperArtId = 'super_beam' | 'super_shield' | 'super_giant';

export type StageId =
  | 'tutorial'
  | 'run_gun'
  | 'run_gun_2'
  | 'run_gun_3'
  | 'run_gun_4'
  | MausoleumId
  | BossId;

export type WeaponId =
  | 'peashooter'
  | 'spread'
  | 'chaser'
  | 'roundabout'
  | 'charge'
  | 'lobber';

export type CharmId =
  | 'astral_cookie'
  | 'extra_heart'
  | 'smoke_dash'
  | 'auto_parry'
  | 'coffee_ex';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type TouchMode = 'auto' | 'on' | 'off';

export type Grade = 'P' | 'S' | 'A+' | 'A' | 'B' | 'C';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortTag: string;
  description: string;
  price: number;
  color: string;
  accent: string;
  damage: number;
  fireRate: number; // seconds per shot
}

export interface CharmDef {
  id: CharmId;
  name: string;
  shortTag: string;
  description: string;
  price: number;
  color: string;
  accent: string;
}

export interface SuperArtDef {
  id: SuperArtId;
  name: string;
  shortTag: string;
  description: string;
  color: string;
  accent: string;
  mausoleumNum: 1 | 2 | 3;
}

export interface BossDef {
  id: BossId;
  island: 1 | 2 | 3;
  isFinal?: boolean;
  isDevil?: boolean;
  isPlane?: boolean;
  name: string;
  arenaName: string;
  subtitle: string;
  portrait: string;
  primaryColor: string;
  secondaryColor: string;
  skyTop: string;
  skyBottom: string;
  floorColor: string;
  floorAccent: string;
  baseHp: number;
  rewardCoins: Record<Difficulty, number>;
  mapPos: { x: number; y: number }; // normalized 0..1 on overworld island
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  rewardCoins: number;
  target: number;
  kind:
    | 'tutorial'
    | 'boss_any'
    | 'boss_regular'
    | 'boss_expert'
    | 'all_regular'
    | 'all_expert'
    | 'parries'
    | 'no_damage'
    | 'weapons'
    | 'shop_spend'
    | 'island2_unlock'
    | 'metal_dragon'
    | 'mausoleum_any'
    | 'devil_defeated';
}

export interface BossRecord {
  simple: boolean;
  regular: boolean;
  expert: boolean;
  bestGrade: Grade | null;
  bestTime: number | null;
  noDamage: boolean;
}

export interface GameSettings {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  musicEnabled: boolean;
  musicVolume: number; // 0..1
  graphics: GraphicsQuality;
  touchMode: TouchMode;
  autoFire: boolean;
  aiCompanionEnabled?: boolean;
}

export interface SaveStats {
  totalParries: number;
  totalWins: number;
  totalDeaths: number;
  coinsSpent: number;
  totalExUsed: number;
  tutorialCompleted: boolean;
  cornNpcClaimed: boolean;
}

export interface RunGunRecord {
  cleared: boolean;
  pacifist: boolean;
  bestGrade: Grade | null;
  bestTime: number | null;
  coinsCollected: number;
}

export interface PlayerInventory {
  ownedWeapons: WeaponId[];
  equippedPrimary: WeaponId;
  equippedSecondary: WeaponId | null;
  ownedCharms: CharmId[];
  equippedCharm: CharmId | null;
}

export interface SaveData {
  version: number;
  coins: number;
  ownedWeapons: WeaponId[];
  equippedPrimary: WeaponId;
  equippedSecondary: WeaponId | null;
  ownedCharms: CharmId[];
  equippedCharm: CharmId | null;
  p2?: PlayerInventory;
  bosses: Record<BossId, BossRecord>;
  runGun: RunGunRecord;
  runGun2?: RunGunRecord;
  runGun3?: RunGunRecord;
  runGun4?: RunGunRecord;
  mausoleums?: { 1: boolean; 2: boolean; 3: boolean };
  unlockedSupers?: SuperArtId[];
  equippedSuper?: SuperArtId | null;
  introSeen?: boolean;
  devilDefeated?: boolean;
  achievements: string[];
  stats: SaveStats;
  settings: GameSettings;
  currentIsland: 1 | 2 | 3;
  playerMapPos: { x: number; y: number };
  updatedAt: number;
}

export interface InputState {
  moveX: number; // -1..1
  moveY: number; // -1..1
  jumpHeld: boolean;
  jumpPressed: boolean; // edge trigger
  shootHeld: boolean;
  dashPressed: boolean; // edge trigger
  exPressed: boolean; // edge trigger
  swapPressed: boolean; // edge trigger
  duckHeld: boolean;
}

export interface BattleResult {
  stageId: StageId;
  difficulty: Difficulty;
  won: boolean;
  timeSec: number;
  parries: number;
  damageTaken: number;
  maxHp: number;
  exUsed: number;
  bossHpPercentLeft: number;
  grade: Grade;
  coinsEarned: number;
  firstTimeClear: boolean;
  expertJustUnlocked: boolean;
  enemiesKilled?: number;
  enemiesHit?: number;
  coinsCollected?: number;
  isPacifist?: boolean;
}

export interface BattleHudSnapshot {
  stageId: StageId;
  difficulty: Difficulty;
  playerHp: number;
  playerMaxHp: number;
  exCharge: number; // 0..500 (each 100 = 1 card)
  activeWeapon: WeaponId;
  secondaryWeapon: WeaponId | null;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  bossTotalPhases: number;
  timeSec: number;
  parries: number;
  tutorialStep?: number;
  tutorialText?: string;
  tutorialProgress?: string;
  chargeRatio?: number;
  statusBanner?: string;
  runGunProgress?: number; // 0..100
  runGunCoins?: number;
  pacifistIntact?: boolean;
  miniBossName?: string;
  miniBossHp?: number;
  miniBossMaxHp?: number;
  // Two-Player Co-op (Mugman) HUD state
  coopActive?: boolean;
  p1Dead?: boolean;
  p1Ghost?: boolean;
  p2Hp?: number;
  p2MaxHp?: number;
  p2ExCharge?: number;
  p2ActiveWeapon?: WeaponId;
  p2SecondaryWeapon?: WeaponId | null;
  p2Dead?: boolean;
  p2Ghost?: boolean;
  aiCompanion?: boolean;
}
