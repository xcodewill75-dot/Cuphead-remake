import {
  ALLOWED_AI_COMMANDS,
  AiCommand,
  AiCommandPayload,
  AiCompanionGameState,
  AiServerToGameMsg,
} from './aiTypes';
import { InputState } from './types';

export interface AiControllerStatus {
  connected: boolean;
  externalAiConnected: boolean;
  source: 'external' | 'server' | 'idle';
  lastCommands: AiCommand[];
}

export interface AiControllerOptions {
  getState: () => AiCompanionGameState | null;
  onInput: (input: InputState) => void;
  onStatusChange?: (status: AiControllerStatus) => void;
  telemetryIntervalMs?: number;
}

const ZERO_INPUT: InputState = {
  moveX: 0,
  moveY: 0,
  jumpHeld: false,
  jumpPressed: false,
  shootHeld: false,
  dashPressed: false,
  exPressed: false,
  swapPressed: false,
  duckHeld: false,
};

/**
 * Separate AI Controller for Player 2 (Mugman / AI Companion).
 * Streams full battle telemetry to the Node.js server via WebSocket and
 * translates incoming AI commands (MOVE_LEFT, MOVE_RIGHT, JUMP, SHOOT, DASH, IDLE)
 * into real-time InputState for the BattleEngine without altering game physics.
 */
export class AICompanionController {
  private opts: AiControllerOptions;
  private ws: WebSocket | null = null;
  private active = false;
  private paused = false;
  private sessionId: string;
  private sendTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private rafId: number | null = null;

  // Real-time command execution state
  private moveX = 0;
  private moveY = 0;
  private jumpHeldUntil = 0;
  private shootUntil = 0;
  private moveUntil = 0;
  private pendingJumpEdge = false;
  private pendingDashEdge = false;
  private pendingExEdge = false;
  private lastCommands: AiCommand[] = ['IDLE'];
  private source: 'external' | 'server' | 'idle' = 'idle';
  private externalConnected = false;

  constructor(opts: AiControllerOptions) {
    this.opts = opts;
    this.sessionId = `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.moveX = 0;
      this.moveY = 0;
      this.jumpHeldUntil = 0;
      this.shootUntil = 0;
      this.opts.onInput({ ...ZERO_INPUT });
    }
  }

  public start(): void {
    if (this.active) return;
    this.active = true;
    this.connect();

    const intervalMs = this.opts.telemetryIntervalMs ?? 80;
    this.sendTimer = window.setInterval(() => {
      this.sendTelemetry();
    }, intervalMs);

    const step = () => {
      if (!this.active) return;
      this.pushCurrentInput();
      this.rafId = window.requestAnimationFrame(step);
    };
    this.rafId = window.requestAnimationFrame(step);
    this.emitStatus();
  }

  public stop(): void {
    if (!this.active) return;
    this.active = false;

    if (this.sendTimer !== null) {
      window.clearInterval(this.sendTimer);
      this.sendTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'ai:bye', sessionId: this.sessionId }));
      } catch {
        // ignore close race
      }
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    this.moveX = 0;
    this.moveY = 0;
    this.jumpHeldUntil = 0;
    this.shootUntil = 0;
    this.pendingJumpEdge = false;
    this.pendingDashEdge = false;
    this.pendingExEdge = false;
    this.lastCommands = ['IDLE'];
    this.source = 'idle';
    this.externalConnected = false;
    this.opts.onInput({ ...ZERO_INPUT });
    this.emitStatus();
  }

  private emitStatus(): void {
    this.opts.onStatusChange?.({
      connected: Boolean(this.ws && this.ws.readyState === WebSocket.OPEN),
      externalAiConnected: this.externalConnected,
      source: this.source,
      lastCommands: this.lastCommands,
    });
  }

  private connect(): void {
    if (!this.active || typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        if (!this.active) {
          ws.close();
          return;
        }
        try {
          ws.send(JSON.stringify({ type: 'ai:game_hello', sessionId: this.sessionId }));
        } catch {
          // ignore
        }
        this.emitStatus();
      };

      ws.onmessage = (ev) => {
        if (!this.active) return;
        let msg: AiServerToGameMsg;
        try {
          msg = JSON.parse(String(ev.data)) as AiServerToGameMsg;
        } catch {
          return;
        }
        if (msg.type === 'ai:ready') {
          this.externalConnected = Boolean(msg.externalConnected);
          this.emitStatus();
        } else if (msg.type === 'ai:command') {
          this.applyAiCommand(msg);
        }
      };

      ws.onclose = () => {
        if (this.ws === ws) this.ws = null;
        this.emitStatus();
        if (this.active && this.reconnectTimer === null) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
          }, 1500);
        }
      };

      ws.onerror = () => {
        // Reconnect handled in onclose
      };
    } catch {
      if (this.active && this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 1800);
      }
    }
  }

  private sendTelemetry(): void {
    if (!this.active || this.paused) return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (this.ws.bufferedAmount > 24 * 1024) return;

    const state = this.opts.getState();
    if (!state) return;

    state.sessionId = this.sessionId;
    try {
      this.ws.send(JSON.stringify({ type: 'ai:state', sessionId: this.sessionId, state }));
    } catch {
      // ignore transient socket error
    }
  }

  /**
   * Executes discrete commands received from external AI or server AI brain:
   * MOVE_LEFT, MOVE_RIGHT, JUMP, SHOOT, DASH, IDLE
   */
  public applyAiCommand(payload: AiCommandPayload): void {
    if (!this.active || this.paused) return;

    const rawList: AiCommand[] = [];
    if (Array.isArray(payload.commands)) {
      for (const c of payload.commands) {
        if (ALLOWED_AI_COMMANDS.has(c)) rawList.push(c);
      }
    }
    if (payload.command && ALLOWED_AI_COMMANDS.has(payload.command)) {
      rawList.push(payload.command);
    }
    if (rawList.length === 0) return;

    const now = performance.now();
    const duration = Math.max(90, Math.min(900, payload.durationMs ?? 240));
    let nextMoveX: number | null = null;

    for (const cmd of rawList) {
      switch (cmd) {
        case 'MOVE_LEFT':
          nextMoveX = -1;
          this.moveUntil = now + duration;
          break;
        case 'MOVE_RIGHT':
          nextMoveX = 1;
          this.moveUntil = now + duration;
          break;
        case 'JUMP':
          if (now >= this.jumpHeldUntil) {
            this.pendingJumpEdge = true;
          }
          this.jumpHeldUntil = now + Math.min(420, duration);
          break;
        case 'SHOOT':
          this.shootUntil = now + Math.max(240, duration);
          break;
        case 'DASH':
          this.pendingDashEdge = true;
          break;
        case 'IDLE':
          if (nextMoveX === null) nextMoveX = 0;
          if (rawList.length === 1) {
            this.shootUntil = 0;
          }
          break;
      }
    }

    if (nextMoveX !== null) {
      this.moveX = nextMoveX;
    }

    if (typeof payload.aimY === 'number' && Number.isFinite(payload.aimY)) {
      this.moveY = Math.max(-1, Math.min(1, payload.aimY));
    } else {
      this.moveY = 0;
    }

    // Opportunistic EX card release when companion has full EX meter
    const st = this.opts.getState();
    if (st && st.companion.exCharge >= 100 && !st.boss.isDead && rawList.includes('SHOOT')) {
      this.pendingExEdge = true;
    }

    this.lastCommands = rawList;
    this.source = payload.source ?? 'external';
    if (this.source === 'external') {
      this.externalConnected = true;
    }
    this.pushCurrentInput();
    this.emitStatus();
  }

  private pushCurrentInput(): void {
    if (!this.active || this.paused) return;
    const now = performance.now();

    if (now > this.moveUntil && this.moveX !== 0) {
      this.moveX = 0;
    }

    const input: InputState = {
      moveX: this.moveX,
      moveY: this.moveY,
      jumpHeld: now < this.jumpHeldUntil,
      jumpPressed: this.pendingJumpEdge,
      shootHeld: now < this.shootUntil,
      dashPressed: this.pendingDashEdge,
      exPressed: this.pendingExEdge,
      swapPressed: false,
      duckHeld: false,
    };

    this.pendingJumpEdge = false;
    this.pendingDashEdge = false;
    this.pendingExEdge = false;
    this.opts.onInput(input);
  }
}
