import type { BattleResult, Difficulty, PlayerInventory, StageId, WeaponId } from './types';

export type NetRole = 'host' | 'guest';
export type NetPhase = 'lobby' | 'overworld' | 'battle' | 'result';

export interface NetMapPos {
  x: number;
  y: number;
  facing: number;
  island: 1 | 2 | 3;
}

export interface NetPlayerInfo {
  role: NetRole;
  name: string;
  connected: boolean;
  inventory: PlayerInventory;
  mapPos: NetMapPos;
}

export interface NetChatMessage {
  id: string;
  role: NetRole;
  sender: string;
  text: string;
  ts: number;
}

export interface NetRoomSnapshot {
  code: string;
  phase: NetPhase;
  island: 1 | 2 | 3;
  stageId: StageId | null;
  difficulty: Difficulty;
  battleNonce: number;
  host: NetPlayerInfo;
  guest: NetPlayerInfo | null;
  paused: boolean;
  chatHistory?: NetChatMessage[];
}

export interface NetPlayerInput {
  moveX: number;
  moveY: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  shootHeld: boolean;
  dashPressed: boolean;
  exPressed: boolean;
  swapPressed: boolean;
  duckHeld: boolean;
}

export interface NetPlayerPose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  aimX: number;
  aimY: number;
  onGround: boolean;
  ducking: boolean;
  planeTilt: number;
  invulnTimer: number;
  hp: number;
  maxHp: number;
  exCharge: number;
  activeWeapon: WeaponId;
  secondaryWeapon: WeaponId | null;
  isChalice: boolean;
  muzzleFlash: number;
  runCycle: number;
  squashX: number;
  squashY: number;
  parryFlash: number;
  hurtRecoil: number;
  shootRecoil: number;
  dashTimer: number;
  chargeTime: number;
  blinkTimer: number;
  ghostActive: boolean;
  ghostGone: boolean;
  ghostX: number;
  ghostY: number;
}

export interface NetBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  accent?: string;
  weapon?: WeaponId;
  isEx?: boolean;
  owner?: 1 | 2;
  parryable?: boolean;
  kind?: string;
  angle?: number;
  w?: number;
  h?: number;
  warnTimer?: number;
  parried?: boolean;
  isTarget?: boolean;
  life: number;
  maxLife: number;
  ox?: number;
  oy?: number;
  tx?: number;
  ty?: number;
  hp?: number;
}

export interface NetPlatform {
  x: number;
  y: number;
  w: number;
}

export interface NetBattleSnapshot {
  seq: number;
  elapsed: number;
  bossAnim: number;
  bx: number;
  by: number;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  totalPhases: number;
  bossHitFlash: number;
  bossShootAnim: number;
  bossShootFlashX: number;
  bossShootFlashY: number;
  bossDeadTimer: number;
  parries: number;
  damageTaken: number;
  exUsed: number;
  statusBanner: string;
  phaseTransTimer: number;
  phaseTransColor: string;
  phaseTransOriginX: number;
  phaseTransOriginY: number;
  phaseTransFlash: number;
  shakeMag: number;
  tutorialStep: number;
  veggieSpitAnim: number;
  veggieTransitionGrace: number;
  onionCrying: boolean;
  carrotMode: 'homing' | 'laser';
  carrotEyeGlow: number;
  carrotEyeWaiting: boolean;
  dragonTongueActive: boolean;
  dragonFlyBgTimer: number;
  p1: NetPlayerPose;
  p2: NetPlayerPose;
  playerBullets: NetBullet[];
  enemyBullets: NetBullet[];
  platforms: NetPlatform[];
  sfxEvents?: string[];
}

export type ClientToServerMsg =
  | { type: 'room:create'; name: string; inventory: PlayerInventory; island: 1 | 2 | 3; mapPos: { x: number; y: number } }
  | { type: 'room:join'; code: string; name: string; inventory: PlayerInventory; mapPos: { x: number; y: number } }
  | { type: 'room:rejoin'; code: string; token: string }
  | { type: 'room:leave' }
  | { type: 'chat:send'; text: string }
  | { type: 'inventory:update'; inventory: PlayerInventory }
  | { type: 'map:move'; pos: NetMapPos }
  | { type: 'map:island'; island: 1 | 2 | 3; pos: { x: number; y: number } }
  | { type: 'battle:start'; stageId: StageId; difficulty: Difficulty }
  | { type: 'battle:input'; input: NetPlayerInput }
  | { type: 'battle:state'; state: NetBattleSnapshot }
  | { type: 'battle:pause'; paused: boolean }
  | { type: 'battle:retry' }
  | { type: 'battle:back' }
  | { type: 'battle:finish'; result: BattleResult };

export type ServerToClientMsg =
  | { type: 'room:created'; code: string; token: string; role: 'host'; room: NetRoomSnapshot }
  | { type: 'room:joined'; code: string; token: string; role: 'guest'; room: NetRoomSnapshot }
  | { type: 'room:rejoined'; code: string; role: NetRole; room: NetRoomSnapshot; lastBattleState: NetBattleSnapshot | null }
  | { type: 'room:state'; room: NetRoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'chat:msg'; message: NetChatMessage }
  | { type: 'peer:joined'; role: NetRole; room: NetRoomSnapshot }
  | { type: 'peer:left'; role: NetRole; room: NetRoomSnapshot }
  | { type: 'map:move'; role: NetRole; pos: NetMapPos }
  | { type: 'map:island'; island: 1 | 2 | 3 }
  | { type: 'battle:start'; stageId: StageId; difficulty: Difficulty; battleNonce: number }
  | { type: 'battle:input'; input: NetPlayerInput }
  | { type: 'battle:state'; state: NetBattleSnapshot }
  | { type: 'battle:pause'; paused: boolean }
  | { type: 'battle:retry'; battleNonce: number }
  | { type: 'battle:back' }
  | { type: 'battle:finish'; result: BattleResult };
