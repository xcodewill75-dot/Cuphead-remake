import type { Difficulty, StageId, WeaponId } from './types';

export type AiCommand =
  | 'MOVE_LEFT'
  | 'MOVE_RIGHT'
  | 'JUMP'
  | 'SHOOT'
  | 'DASH'
  | 'IDLE';

export const ALLOWED_AI_COMMANDS: ReadonlySet<AiCommand> = new Set<AiCommand>([
  'MOVE_LEFT',
  'MOVE_RIGHT',
  'JUMP',
  'SHOOT',
  'DASH',
  'IDLE',
]);

export interface AiPlayerTelemetry {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  onGround: boolean;
  ducking?: boolean;
  hp: number;
  maxHp: number;
  exCharge: number;
  isGhost: boolean;
  ghostX: number;
  ghostY: number;
  dashReady?: boolean;
  activeWeapon?: WeaponId;
}

export interface AiBossTelemetry {
  id: StageId;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  hpPercent: number;
  phase: number;
  totalPhases: number;
  shootAnim: number;
  isAttacking: boolean;
  isDead: boolean;
  isPlane: boolean;
  stateLabel: string;
}

export interface AiAttackTelemetry {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  kind: string;
  parryable: boolean;
  warnTimer: number;
  life: number;
}

export interface AiPlatformTelemetry {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AiObstacleTelemetry {
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AiCompanionGameState {
  sessionId: string;
  timestamp: number;
  stageId: StageId;
  difficulty: Difficulty;
  arena: {
    width: number;
    height: number;
    groundY: number;
    isPlane: boolean;
  };
  player: AiPlayerTelemetry;
  companion: AiPlayerTelemetry;
  boss: AiBossTelemetry;
  attacks: AiAttackTelemetry[];
  platforms: AiPlatformTelemetry[];
  obstacles: AiObstacleTelemetry[];
}

export interface AiCommandPayload {
  type: 'ai:command';
  sessionId?: string;
  command?: AiCommand;
  commands?: AiCommand[];
  aimY?: number;
  durationMs?: number;
  source?: 'external' | 'server';
  reason?: string;
}

export type AiGameToServerMsg =
  | { type: 'ai:game_hello'; sessionId: string }
  | { type: 'ai:state'; sessionId: string; state: AiCompanionGameState }
  | { type: 'ai:bye'; sessionId: string }
  | { type: 'ai:agent_hello'; name?: string; apiKey?: string; sessionId?: string }
  | AiCommandPayload;

export type AiServerToGameMsg =
  | { type: 'ai:ready'; sessionId: string; externalConnected: boolean }
  | { type: 'ai:agent_ack'; ok: boolean; error?: string }
  | { type: 'ai:state'; sessionId: string; state: AiCompanionGameState }
  | AiCommandPayload;
