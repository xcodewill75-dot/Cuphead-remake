import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ClientToServerMsg,
  NetBattleSnapshot,
  NetChatMessage,
  NetMapPos,
  NetPhase,
  NetRole,
  NetRoomSnapshot,
  ServerToClientMsg,
} from './src/game/netTypes.ts';
import type { Difficulty, PlayerInventory, StageId } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 250;
const ROOM_IDLE_MS = 30 * 60 * 1000;

interface RoomMember {
  role: NetRole;
  token: string;
  name: string;
  ws: WebSocket | null;
  connected: boolean;
  inventory: PlayerInventory;
  mapPos: NetMapPos;
  lastSeen: number;
  lastChatTs: number;
}

interface Room {
  code: string;
  createdAt: number;
  updatedAt: number;
  phase: NetPhase;
  island: 1 | 2;
  stageId: StageId | null;
  difficulty: Difficulty;
  battleNonce: number;
  paused: boolean;
  host: RoomMember;
  guest: RoomMember | null;
  lastBattleState: NetBattleSnapshot | null;
  chat: NetChatMessage[];
}

interface SocketMeta {
  roomCode: string | null;
  role: NetRole | null;
  isAlive: boolean;
}

const rooms = new Map<string, Room>();
const socketMeta = new WeakMap<WebSocket, SocketMeta>();

function randomCode(len = 4): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return out;
}

function generateRoomCode(): string {
  for (let i = 0; i < 40; i++) {
    const code = randomCode(4);
    if (!rooms.has(code)) return code;
  }
  return randomCode(5);
}

function generateToken(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function defaultInventory(): PlayerInventory {
  return {
    ownedWeapons: ['peashooter'],
    equippedPrimary: 'peashooter',
    equippedSecondary: null,
    ownedCharms: [],
    equippedCharm: null,
  };
}

function sanitizeInventory(inv: unknown): PlayerInventory {
  if (!inv || typeof inv !== 'object') return defaultInventory();
  const raw = inv as Partial<PlayerInventory>;
  const ownedWeapons = Array.isArray(raw.ownedWeapons)
    ? Array.from(new Set(['peashooter', ...raw.ownedWeapons.filter((x) => typeof x === 'string')]))
    : ['peashooter'];
  const equippedPrimary =
    typeof raw.equippedPrimary === 'string' && ownedWeapons.includes(raw.equippedPrimary)
      ? raw.equippedPrimary
      : 'peashooter';
  const equippedSecondary =
    typeof raw.equippedSecondary === 'string' &&
    raw.equippedSecondary !== equippedPrimary &&
    ownedWeapons.includes(raw.equippedSecondary)
      ? raw.equippedSecondary
      : null;
  const ownedCharms = Array.isArray(raw.ownedCharms)
    ? Array.from(new Set(raw.ownedCharms.filter((x) => typeof x === 'string')))
    : [];
  const equippedCharm =
    typeof raw.equippedCharm === 'string' && ownedCharms.includes(raw.equippedCharm)
      ? raw.equippedCharm
      : null;
  return {
    ownedWeapons: ownedWeapons as PlayerInventory['ownedWeapons'],
    equippedPrimary: equippedPrimary as PlayerInventory['equippedPrimary'],
    equippedSecondary: equippedSecondary as PlayerInventory['equippedSecondary'],
    ownedCharms: ownedCharms as PlayerInventory['ownedCharms'],
    equippedCharm: equippedCharm as PlayerInventory['equippedCharm'],
  };
}

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().slice(0, 18);
  return cleaned || fallback;
}

function toRoomSnapshot(room: Room): NetRoomSnapshot {
  return {
    code: room.code,
    phase: room.phase,
    island: room.island,
    stageId: room.stageId,
    difficulty: room.difficulty,
    battleNonce: room.battleNonce,
    paused: room.paused,
    host: {
      role: 'host',
      name: room.host.name,
      connected: room.host.connected,
      inventory: room.host.inventory,
      mapPos: room.host.mapPos,
    },
    guest: room.guest
      ? {
          role: 'guest',
          name: room.guest.name,
          connected: room.guest.connected,
          inventory: room.guest.inventory,
          mapPos: room.guest.mapPos,
        }
      : null,
    chatHistory: room.chat,
  };
}

function send(ws: WebSocket | null, msg: ServerToClientMsg): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // Socket may close mid-send
  }
}

function broadcast(room: Room, msg: ServerToClientMsg, excludeRole?: NetRole): void {
  if (excludeRole !== 'host') send(room.host.ws, msg);
  if (room.guest && excludeRole !== 'guest') send(room.guest.ws, msg);
}

function detachFromRoom(ws: WebSocket, permanent: boolean): void {
  const meta = socketMeta.get(ws);
  if (!meta || !meta.roomCode || !meta.role) return;
  const room = rooms.get(meta.roomCode);
  const role = meta.role;
  meta.roomCode = null;
  meta.role = null;
  if (!room) return;

  if (role === 'host') {
    if (room.host.ws === ws) {
      room.host.ws = null;
      room.host.connected = false;
      room.host.lastSeen = Date.now();
    }
    if (permanent) {
      // Host explicitly left: close room and notify guest
      if (room.guest) {
        send(room.guest.ws, { type: 'room:error', message: 'Хост закрыл комнату.' });
        const gm = room.guest.ws ? socketMeta.get(room.guest.ws) : undefined;
        if (gm) {
          gm.roomCode = null;
          gm.role = null;
        }
      }
      rooms.delete(room.code);
      return;
    }
    broadcast(room, { type: 'peer:left', role: 'host', room: toRoomSnapshot(room) }, 'host');
  } else if (room.guest) {
    if (room.guest.ws === ws) {
      room.guest.ws = null;
      room.guest.connected = false;
      room.guest.lastSeen = Date.now();
    }
    if (permanent) {
      room.guest = null;
      room.phase = room.phase === 'battle' ? 'overworld' : room.phase;
    }
    broadcast(room, { type: 'peer:left', role: 'guest', room: toRoomSnapshot(room) }, 'guest');
  }

  room.updatedAt = Date.now();
  if (!room.host.connected && (!room.guest || !room.guest.connected)) {
    // Keep briefly for reconnect, cleaned up by interval
    room.updatedAt = Date.now();
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ ok: false, error: 'Комната не найдена' });
      return;
    }
    res.json({
      ok: true,
      code: room.code,
      hasGuest: Boolean(room.guest?.connected),
      phase: room.phase,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    if (pathname !== '/ws') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    const meta: SocketMeta = { roomCode: null, role: null, isAlive: true };
    socketMeta.set(ws, meta);

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (rawBuf) => {
      let msg: ClientToServerMsg;
      try {
        msg = JSON.parse(rawBuf.toString()) as ClientToServerMsg;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      if (msg.type === 'room:create') {
        detachFromRoom(ws, true);
        if (rooms.size >= MAX_ROOMS) {
          // Prune oldest inactive room
          let oldestCode: string | null = null;
          let oldestTs = Infinity;
          for (const [k, r] of rooms) {
            if ((!r.host.connected || r.updatedAt < oldestTs) && r.updatedAt < oldestTs) {
              oldestTs = r.updatedAt;
              oldestCode = k;
            }
          }
          if (oldestCode) rooms.delete(oldestCode);
        }
        const code = generateRoomCode();
        const token = generateToken();
        const island: 1 | 2 = msg.island === 2 ? 2 : 1;
        const mapPos: NetMapPos = {
          x: typeof msg.mapPos?.x === 'number' ? msg.mapPos.x : 0.22,
          y: typeof msg.mapPos?.y === 'number' ? msg.mapPos.y : 0.52,
          facing: 1,
          island,
        };
        const room: Room = {
          code,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          phase: 'overworld',
          island,
          stageId: null,
          difficulty: 'regular',
          battleNonce: 0,
          paused: false,
          host: {
            role: 'host',
            token,
            name: sanitizeName(msg.name, 'Капхед'),
            ws,
            connected: true,
            inventory: sanitizeInventory(msg.inventory),
            mapPos,
            lastSeen: Date.now(),
            lastChatTs: 0,
          },
          guest: null,
          lastBattleState: null,
          chat: [],
        };
        rooms.set(code, room);
        meta.roomCode = code;
        meta.role = 'host';
        send(ws, { type: 'room:created', code, token, role: 'host', room: toRoomSnapshot(room) });
        return;
      }

      if (msg.type === 'room:join') {
        const code = String(msg.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'room:error', message: `Комната «${code}» не найдена.` });
          return;
        }
        if (room.guest && room.guest.connected) {
          send(ws, { type: 'room:error', message: 'В этой комнате уже 2 игрока.' });
          return;
        }
        detachFromRoom(ws, true);
        const token = generateToken();
        const mapPos: NetMapPos = {
          x: typeof msg.mapPos?.x === 'number' ? msg.mapPos.x : Math.max(0.15, room.host.mapPos.x - 0.05),
          y: typeof msg.mapPos?.y === 'number' ? msg.mapPos.y : room.host.mapPos.y,
          facing: 1,
          island: room.island,
        };
        room.guest = {
          role: 'guest',
          token,
          name: sanitizeName(msg.name, 'Магмэн'),
          ws,
          connected: true,
          inventory: sanitizeInventory(msg.inventory),
          mapPos,
          lastSeen: Date.now(),
          lastChatTs: 0,
        };
        room.updatedAt = Date.now();
        meta.roomCode = code;
        meta.role = 'guest';

        const snap = toRoomSnapshot(room);
        send(ws, { type: 'room:joined', code, token, role: 'guest', room: snap });
        send(room.host.ws, { type: 'peer:joined', role: 'guest', room: snap });

        // If host is already inside a battle, sync guest into it immediately!
        if (room.phase === 'battle' && room.stageId) {
          send(ws, {
            type: 'battle:start',
            stageId: room.stageId,
            difficulty: room.difficulty,
            battleNonce: room.battleNonce,
          });
          if (room.lastBattleState) {
            send(ws, { type: 'battle:state', state: room.lastBattleState });
          }
        }
        return;
      }

      if (msg.type === 'room:rejoin') {
        const code = String(msg.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'room:error', message: 'Комната больше не существует.' });
          return;
        }
        let role: NetRole | null = null;
        if (room.host.token === msg.token) role = 'host';
        else if (room.guest && room.guest.token === msg.token) role = 'guest';
        if (!role) {
          send(ws, { type: 'room:error', message: 'Не удалось восстановить сессию.' });
          return;
        }
        const member = role === 'host' ? room.host : room.guest!;
        member.ws = ws;
        member.connected = true;
        member.lastSeen = Date.now();
        room.updatedAt = Date.now();
        meta.roomCode = code;
        meta.role = role;

        const snap = toRoomSnapshot(room);
        send(ws, {
          type: 'room:rejoined',
          code,
          role,
          room: snap,
          lastBattleState: room.phase === 'battle' ? room.lastBattleState : null,
        });
        broadcast(room, { type: 'peer:joined', role, room: snap }, role);
        return;
      }

      if (msg.type === 'room:leave') {
        detachFromRoom(ws, true);
        return;
      }

      // All remaining events require active room membership
      if (!meta.roomCode || !meta.role) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      room.updatedAt = Date.now();
      const sender = meta.role === 'host' ? room.host : room.guest;
      if (sender) sender.lastSeen = Date.now();

      switch (msg.type) {
        case 'inventory:update': {
          if (!sender) return;
          sender.inventory = sanitizeInventory(msg.inventory);
          broadcast(room, { type: 'room:state', room: toRoomSnapshot(room) });
          break;
        }
        case 'map:move': {
          if (!sender || !msg.pos) return;
          const pos: NetMapPos = {
            x: Math.max(0.02, Math.min(0.98, Number(msg.pos.x) || 0.22)),
            y: Math.max(0.05, Math.min(0.95, Number(msg.pos.y) || 0.52)),
            facing: msg.pos.facing < 0 ? -1 : 1,
            island: msg.pos.island === 2 ? 2 : 1,
          };
          sender.mapPos = pos;
          broadcast(room, { type: 'map:move', role: meta.role, pos }, meta.role);
          break;
        }
        case 'map:island': {
          if (meta.role !== 'host') return;
          room.island = msg.island === 2 ? 2 : 1;
          if (msg.pos) {
            room.host.mapPos = {
              x: Number(msg.pos.x) || 0.2,
              y: Number(msg.pos.y) || 0.55,
              facing: 1,
              island: room.island,
            };
          }
          broadcast(room, { type: 'map:island', island: room.island }, 'host');
          broadcast(room, { type: 'room:state', room: toRoomSnapshot(room) });
          break;
        }
        case 'battle:start': {
          if (meta.role !== 'host') return;
          room.phase = 'battle';
          room.stageId = msg.stageId;
          room.difficulty = msg.difficulty;
          room.battleNonce += 1;
          room.paused = false;
          room.lastBattleState = null;
          broadcast(room, {
            type: 'battle:start',
            stageId: room.stageId,
            difficulty: room.difficulty,
            battleNonce: room.battleNonce,
          });
          broadcast(room, { type: 'room:state', room: toRoomSnapshot(room) });
          break;
        }
        case 'chat:send': {
          if (!sender) return;
          const now = Date.now();
          if (now - sender.lastChatTs < 240) return;
          const text = String(msg.text || '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 180);
          if (!text) return;
          sender.lastChatTs = now;
          const chatMsg: NetChatMessage = {
            id: generateToken(),
            role: meta.role,
            sender: sender.name,
            text,
            ts: now,
          };
          room.chat.push(chatMsg);
          if (room.chat.length > 40) room.chat.shift();
          broadcast(room, { type: 'chat:msg', message: chatMsg });
          break;
        }
        case 'battle:input': {
          if (meta.role !== 'guest') return;
          send(room.host.ws, { type: 'battle:input', input: msg.input });
          break;
        }
        case 'battle:state': {
          if (meta.role !== 'host') return;
          room.lastBattleState = msg.state;
          const gws = room.guest?.ws;
          if (gws && gws.readyState === WebSocket.OPEN && gws.bufferedAmount < 64 * 1024) {
            send(gws, { type: 'battle:state', state: msg.state });
          }
          break;
        }
        case 'battle:pause': {
          room.paused = Boolean(msg.paused);
          broadcast(room, { type: 'battle:pause', paused: room.paused }, meta.role);
          break;
        }
        case 'battle:retry': {
          if (meta.role !== 'host' || !room.stageId) return;
          room.phase = 'battle';
          room.battleNonce += 1;
          room.paused = false;
          room.lastBattleState = null;
          broadcast(room, { type: 'battle:retry', battleNonce: room.battleNonce });
          break;
        }
        case 'battle:back': {
          if (meta.role !== 'host') return;
          room.phase = 'overworld';
          room.stageId = null;
          room.paused = false;
          room.lastBattleState = null;
          broadcast(room, { type: 'battle:back' });
          broadcast(room, { type: 'room:state', room: toRoomSnapshot(room) });
          break;
        }
        case 'battle:finish': {
          if (meta.role !== 'host') return;
          room.phase = 'result';
          room.paused = false;
          broadcast(room, { type: 'battle:finish', result: msg.result });
          break;
        }
      }
    });

    ws.on('close', () => {
      detachFromRoom(ws, false);
    });
    ws.on('error', () => {
      detachFromRoom(ws, false);
    });
  });

  // Heartbeat + stale room cleanup
  const heartbeatId = setInterval(() => {
    wss.clients.forEach((ws) => {
      const meta = socketMeta.get(ws);
      if (!meta) return;
      if (!meta.isAlive) {
        detachFromRoom(ws, false);
        ws.terminate();
        return;
      }
      meta.isAlive = false;
      try {
        ws.ping();
      } catch {
        // Ignore ping errors
      }
    });

    const now = Date.now();
    for (const [code, room] of rooms) {
      const nobodyConnected = !room.host.connected && (!room.guest || !room.guest.connected);
      if ((nobodyConnected && now - room.updatedAt > 5 * 60 * 1000) || now - room.updatedAt > ROOM_IDLE_MS) {
        rooms.delete(code);
      }
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatId);
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
        ws: {
          server,
          path: '/__vite_ws',
        },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[Cuphead Multiplayer Server] Listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
