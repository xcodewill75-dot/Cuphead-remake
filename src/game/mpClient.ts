import {
  ClientToServerMsg,
  NetBattleSnapshot,
  NetChatMessage,
  NetMapPos,
  NetPlayerInput,
  NetRole,
  NetRoomSnapshot,
  ServerToClientMsg,
} from './netTypes';
import { BattleResult, Difficulty, PlayerInventory, StageId } from './types';

type Listener = (msg: ServerToClientMsg) => void;

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private connecting = false;
  private listeners = new Set<Listener>();
  private queue: ClientToServerMsg[] = [];
  private reconnectTimer: number | null = null;
  private shouldReconnect = false;
  private lastCode: string | null = null;
  private lastToken: string | null = null;

  public roomCode: string | null = null;
  public role: NetRole | null = null;
  public room: NetRoomSnapshot | null = null;
  public connected = false;
  public chatMessages: NetChatMessage[] = [];

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(msg: ServerToClientMsg): void {
    this.listeners.forEach((fn) => fn(msg));
  }

  public connect(): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(true);
    }
    if (this.connecting && this.ws) {
      return new Promise((resolve) => {
        const check = window.setInterval(() => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            window.clearInterval(check);
            resolve(true);
          } else if (!this.connecting) {
            window.clearInterval(check);
            resolve(false);
          }
        }, 60);
      });
    }

    this.connecting = true;
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (!settled) {
          settled = true;
          resolve(ok);
        }
      };

      try {
        const ws = new WebSocket(this.getWsUrl());
        this.ws = ws;

        const timeout = window.setTimeout(() => {
          if (!settled) {
            this.connecting = false;
            try {
              ws.close();
            } catch {
              // ignore
            }
            done(false);
          }
        }, 4500);

        ws.onopen = () => {
          window.clearTimeout(timeout);
          this.connecting = false;
          this.connected = true;

          // Flush queued messages
          const pending = this.queue.splice(0, this.queue.length);
          for (const m of pending) this.sendRaw(m);

          // Auto-rejoin if disconnected temporarily
          if (this.shouldReconnect && this.lastCode && this.lastToken) {
            this.sendRaw({ type: 'room:rejoin', code: this.lastCode, token: this.lastToken });
          }
          done(true);
        };

        ws.onmessage = (ev) => {
          let msg: ServerToClientMsg;
          try {
            msg = JSON.parse(String(ev.data)) as ServerToClientMsg;
          } catch {
            return;
          }
          this.handleIncoming(msg);
          this.emit(msg);
        };

        ws.onerror = () => {
          window.clearTimeout(timeout);
          this.connecting = false;
          this.connected = false;
          done(false);
        };

        ws.onclose = () => {
          window.clearTimeout(timeout);
          this.connecting = false;
          this.connected = false;
          this.ws = null;
          done(false);
          if (this.shouldReconnect && this.lastCode && this.lastToken) {
            if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
            this.reconnectTimer = window.setTimeout(() => {
              this.connect();
            }, 1800);
          }
        };
      } catch {
        this.connecting = false;
        this.connected = false;
        done(false);
      }
    });
  }

  private handleIncoming(msg: ServerToClientMsg): void {
    switch (msg.type) {
      case 'room:created':
      case 'room:joined':
        this.roomCode = msg.code;
        this.role = msg.role;
        this.room = msg.room;
        this.chatMessages = Array.isArray(msg.room.chatHistory) ? [...msg.room.chatHistory] : [];
        this.lastCode = msg.code;
        this.lastToken = msg.token;
        this.shouldReconnect = true;
        break;
      case 'room:rejoined':
        this.roomCode = msg.code;
        this.role = msg.role;
        this.room = msg.room;
        this.chatMessages = Array.isArray(msg.room.chatHistory) ? [...msg.room.chatHistory] : [];
        break;
      case 'room:state':
      case 'peer:joined':
      case 'peer:left':
        this.room = msg.room;
        break;
      case 'chat:msg':
        this.chatMessages = [...this.chatMessages.slice(-49), msg.message];
        break;
      case 'room:error':
        if (msg.message.includes('закрыл') || msg.message.includes('не существует')) {
          this.clearRoomState();
        }
        break;
    }
  }

  private clearRoomState(): void {
    this.roomCode = null;
    this.role = null;
    this.room = null;
    this.chatMessages = [];
    this.lastCode = null;
    this.lastToken = null;
    this.shouldReconnect = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private sendRaw(msg: ClientToServerMsg): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        // ignore
      }
    }
  }

  private send(msg: ClientToServerMsg): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendRaw(msg);
    } else if (msg.type !== 'battle:state' && msg.type !== 'battle:input' && msg.type !== 'map:move') {
      this.queue.push(msg);
    }
  }

  public async createRoom(
    name: string,
    inventory: PlayerInventory,
    island: 1 | 2 | 3,
    mapPos: { x: number; y: number }
  ): Promise<boolean> {
    const ok = await this.connect();
    if (!ok) return false;
    this.sendRaw({ type: 'room:create', name, inventory, island, mapPos });
    return true;
  }

  public async joinRoom(
    code: string,
    name: string,
    inventory: PlayerInventory,
    mapPos: { x: number; y: number }
  ): Promise<boolean> {
    const ok = await this.connect();
    if (!ok) return false;
    this.sendRaw({ type: 'room:join', code: code.toUpperCase().trim(), name, inventory, mapPos });
    return true;
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendRaw({ type: 'room:leave' });
    }
    this.clearRoomState();
  }

  public sendChat(text: string): void {
    if (!this.roomCode) return;
    const cleaned = text.trim().slice(0, 180);
    if (!cleaned) return;
    this.send({ type: 'chat:send', text: cleaned });
  }

  public sendInventory(inventory: PlayerInventory): void {
    if (!this.roomCode) return;
    this.send({ type: 'inventory:update', inventory });
  }

  public sendMapMove(pos: NetMapPos): void {
    if (!this.roomCode) return;
    if (this.ws && this.ws.bufferedAmount > 24 * 1024) return;
    this.send({ type: 'map:move', pos });
  }

  public sendIsland(island: 1 | 2 | 3, pos: { x: number; y: number }): void {
    if (this.role !== 'host') return;
    this.send({ type: 'map:island', island, pos });
  }

  public sendBattleStart(stageId: StageId, difficulty: Difficulty): void {
    if (this.role !== 'host') return;
    this.send({ type: 'battle:start', stageId, difficulty });
  }

  public sendBattleInput(input: NetPlayerInput): void {
    if (this.role !== 'guest') return;
    const hasEdge = input.jumpPressed || input.dashPressed || input.exPressed || input.swapPressed;
    if (!hasEdge && this.ws && this.ws.bufferedAmount > 24 * 1024) return;
    this.send({ type: 'battle:input', input });
  }

  public sendBattleState(state: NetBattleSnapshot): void {
    if (this.role !== 'host') return;
    if (this.ws && this.ws.bufferedAmount > 48 * 1024) return;
    this.send({ type: 'battle:state', state });
  }

  public sendBattlePause(paused: boolean): void {
    if (!this.roomCode) return;
    this.send({ type: 'battle:pause', paused });
  }

  public sendBattleRetry(): void {
    if (this.role !== 'host') return;
    this.send({ type: 'battle:retry' });
  }

  public sendBattleBack(): void {
    if (this.role !== 'host') return;
    this.send({ type: 'battle:back' });
  }

  public sendBattleFinish(result: BattleResult): void {
    if (this.role !== 'host') return;
    this.send({ type: 'battle:finish', result });
  }
}

export const mpClient = new MultiplayerClient();
