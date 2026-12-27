import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  AiCommand,
  AiCommandPayload,
  AiCompanionGameState,
  AiGameToServerMsg,
} from './src/game/aiTypes.ts';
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
  island: 1 | 2 | 3;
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
  aiGameSessionId?: string | null;
  aiAgent?: boolean;
}

const rooms = new Map<string, Room>();
const socketMeta = new WeakMap<WebSocket, SocketMeta>();

// AI Companion server-only secrets & WebSocket session tracking (never exposed to HTML/client)
const AI_COMPANION_API_KEY = (process.env.AI_COMPANION_API_KEY || '').trim();
const AI_COMPANION_WS_URL = (process.env.AI_COMPANION_WS_URL || '').trim();

interface AiGameSession {
  sessionId: string;
  ws: WebSocket;
  lastState: AiCompanionGameState | null;
  lastExternalCmdTs: number;
}

const aiGameSessions = new Map<string, AiGameSession>();
const aiExternalAgents = new Map<WebSocket, { name: string; sessionId?: string }>();
let upstreamAiWs: WebSocket | null = null;
let upstreamAiConnected = false;

function verifyAiApiKey(candidate: unknown): boolean {
  if (!AI_COMPANION_API_KEY) return true;
  if (typeof candidate !== 'string' || !candidate) return false;
  const h1 = crypto.createHash('sha256').update(AI_COMPANION_API_KEY).digest();
  const h2 = crypto.createHash('sha256').update(candidate.trim()).digest();
  return crypto.timingSafeEqual(h1, h2);
}

const ALLOWED_AI_COMMANDS = new Set<AiCommand>([
  'MOVE_LEFT',
  'MOVE_RIGHT',
  'JUMP',
  'SHOOT',
  'DASH',
  'IDLE',
]);

function sanitizeAiCommands(payload: AiCommandPayload): AiCommand[] {
  const out: AiCommand[] = [];
  if (Array.isArray(payload.commands)) {
    for (const c of payload.commands) {
      if (ALLOWED_AI_COMMANDS.has(c) && !out.includes(c)) out.push(c);
    }
  }
  if (payload.command && ALLOWED_AI_COMMANDS.has(payload.command) && !out.includes(payload.command)) {
    out.push(payload.command);
  }
  return out;
}

/**
 * Built-in server tactical brain used when no external Node.js AI agent is connected yet.
 * Still runs completely over WebSocket (receives ai:state -> returns ai:command).
 */
function computeServerAiDecision(state: AiCompanionGameState): AiCommandPayload {
  const comp = state.companion;
  const p1 = state.player;
  const boss = state.boss;
  const cmds: AiCommand[] = [];
  let aimY = 0;

  if (comp.isGhost || comp.hp <= 0 || boss.isDead) {
    return { type: 'ai:command', commands: ['IDLE'], durationMs: 120, source: 'server' };
  }

  // 1. Urgent hazard check (incoming enemy bullets / warnings)
  let urgentThreat: AiCompanionGameState['attacks'][number] | null = null;
  let bestScore = Infinity;
  for (const a of state.attacks) {
    const dx = a.x - comp.x;
    const dy = a.y - (comp.y - 32);
    const dist = Math.hypot(dx, dy);
    if (dist < 240 && dist < bestScore) {
      bestScore = dist;
      urgentThreat = a;
    }
  }

  // 2. Priority revive if Player 1 died and became a floating pink ghost
  if (p1.isGhost) {
    const dx = p1.ghostX - comp.x;
    const dy = p1.ghostY - (comp.y - 32);
    if (dx < -28) cmds.push('MOVE_LEFT');
    else if (dx > 28) cmds.push('MOVE_RIGHT');
    if (dy < -36 && (comp.onGround || Math.abs(dx) < 85)) {
      cmds.push('JUMP');
    }
    return {
      type: 'ai:command',
      commands: cmds.length > 0 ? cmds : ['JUMP'],
      durationMs: 180,
      source: 'server',
      reason: 'revive_player',
    };
  }

  // 3. Plane mode (Sky Baron aerial stage)
  if (state.arena.isPlane) {
    if (urgentThreat) {
      const dy = urgentThreat.y - comp.y;
      aimY = dy > 0 ? -0.9 : 0.9;
      if (Math.abs(dy) < 52 && Math.abs(urgentThreat.x - comp.x) < 130 && comp.dashReady) {
        cmds.push('DASH');
      }
      cmds.push(comp.x > 340 ? 'MOVE_LEFT' : 'MOVE_RIGHT');
    } else {
      const targetY = Math.max(110, Math.min(state.arena.height - 120, boss.y + Math.sin(state.timestamp / 700) * 110));
      aimY = targetY > comp.y + 24 ? 0.85 : targetY < comp.y - 24 ? -0.85 : 0;
      if (comp.x < 170) cmds.push('MOVE_RIGHT');
      else if (comp.x > 380) cmds.push('MOVE_LEFT');
    }
    cmds.push('SHOOT');
    return { type: 'ai:command', commands: cmds, aimY, durationMs: 150, source: 'server' };
  }

  // 4. Ground & platform boss combat
  if (urgentThreat) {
    const dx = urgentThreat.x - comp.x;
    const dy = urgentThreat.y - (comp.y - 32);
    if (urgentThreat.parryable && Math.hypot(dx, dy) < 150) {
      cmds.push(dx < -20 ? 'MOVE_LEFT' : dx > 20 ? 'MOVE_RIGHT' : 'IDLE');
      cmds.push('JUMP');
    } else if (Math.abs(dx) < 135 && Math.abs(dy) < 75) {
      if (comp.dashReady && Math.abs(dx) < 92) {
        cmds.push(dx > 0 ? 'MOVE_LEFT' : 'MOVE_RIGHT');
        cmds.push('DASH');
      } else if (comp.onGround && urgentThreat.y > comp.y - 110) {
        cmds.push('JUMP');
        cmds.push(dx > 0 ? 'MOVE_LEFT' : 'MOVE_RIGHT');
      } else {
        cmds.push(comp.x > 360 ? 'MOVE_LEFT' : 'MOVE_RIGHT');
      }
    }
  }

  // Stay off lava / tongue hazards if any obstacles threaten feet
  for (const obs of state.obstacles) {
    const inX = comp.x >= obs.x - 16 && comp.x <= obs.x + obs.w + 16;
    if (inX && Math.abs(comp.y - obs.y) < 90) {
      if (!cmds.includes('JUMP')) cmds.push('JUMP');
      if (!cmds.includes('MOVE_LEFT') && !cmds.includes('MOVE_RIGHT')) {
        cmds.push(comp.x > state.arena.width * 0.45 ? 'MOVE_LEFT' : 'MOVE_RIGHT');
      }
    }
  }

  // Maintain optimal mid-range combat distance from Boss (keep safe spacing to the left of Boss)
  if (!cmds.includes('MOVE_LEFT') && !cmds.includes('MOVE_RIGHT')) {
    const desiredX = Math.max(150, Math.min(boss.x - 320, state.arena.width * 0.56));
    if (comp.x < desiredX - 75) cmds.push('MOVE_RIGHT');
    else if (comp.x > desiredX + 75) cmds.push('MOVE_LEFT');
  }

  // Hop up to a nearby platform if Metal Dragon lava floor or boss high up
  if (comp.onGround && boss.y < comp.y - 140 && !cmds.includes('JUMP')) {
    const higherPlat = state.platforms.find(
      (pl) => pl.y < comp.y - 30 && pl.y > comp.y - 190 && Math.abs(pl.x + pl.w * 0.5 - comp.x) < 170
    );
    if (higherPlat && Math.random() < 0.35) {
      cmds.push('JUMP');
    }
  }

  // Aim vertically toward boss center if boss is elevated
  const bossDy = boss.y - (comp.y - 36);
  const bossDx = Math.max(60, Math.abs(boss.x - comp.x));
  if (bossDy < -bossDx * 0.45) aimY = -0.85;
  else if (bossDy > bossDx * 0.45) aimY = 0.7;

  cmds.push('SHOOT');
  if (cmds.length === 0) cmds.push('IDLE');

  return {
    type: 'ai:command',
    commands: cmds,
    aimY,
    durationMs: 160,
    source: 'server',
  };
}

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

  const zipArchivePath = path.join(os.tmpdir(), 'cuphead-game.zip');
  let zipBuildPromise: Promise<string> | null = null;
  const ensureProjectZip = (): Promise<string> => {
    if (fs.existsSync(zipArchivePath)) {
      return Promise.resolve(zipArchivePath);
    }
    if (zipBuildPromise) return zipBuildPromise;

    zipBuildPromise = (async () => {
      const excludeDirs = new Set(['node_modules', 'dist', '.git', '.aistudio']);
      const excludeFiles = new Set(['.env', '.env.local']);
      const storeExts = new Set(['.mp3', '.mp4', '.jpg', '.jpeg', '.png', '.webp', '.woff2']);
      const deflateAsync = (buf: Buffer) =>
        new Promise<Buffer>((resolve, reject) => {
          zlib.deflateRaw(buf, { level: 5 }, (err, out) => (err ? reject(err) : resolve(out)));
        });

      const filePaths: string[] = [];
      const walk = (dir: string) => {
        for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, item.name);
          if (item.isDirectory()) {
            if (!excludeDirs.has(item.name)) walk(full);
            continue;
          }
          if (!item.isFile()) continue;
          if (
            excludeFiles.has(item.name) ||
            item.name.endsWith('.zip') ||
            (item.name.startsWith('.env.') && item.name !== '.env.example')
          ) {
            continue;
          }
          filePaths.push(full);
        }
      };
      walk(__dirname);

      const entries: Array<{
        nameBuf: Buffer;
        method: number;
        crc: number;
        rawSize: number;
        payload: Buffer;
        offset: number;
      }> = [];
      const chunks: Buffer[] = [];
      let offset = 0;

      for (const full of filePaths) {
        const rel = path.relative(__dirname, full).replace(/\\/g, '/');
        const ext = path.extname(full).toLowerCase();
        const raw = await fs.promises.readFile(full);
        const useStore = storeExts.has(ext);
        const method = useStore ? 0 : 8;
        const payload = useStore ? raw : await deflateAsync(raw);
        const crc = zlib.crc32(raw) >>> 0;
        const nameBuf = Buffer.from(rel, 'utf8');

        const lfh = Buffer.allocUnsafe(30);
        lfh.writeUInt32LE(0x04034b50, 0);
        lfh.writeUInt16LE(20, 4);
        lfh.writeUInt16LE(0x0800, 6);
        lfh.writeUInt16LE(method, 8);
        lfh.writeUInt16LE(0, 10);
        lfh.writeUInt16LE(0, 12);
        lfh.writeUInt32LE(crc, 14);
        lfh.writeUInt32LE(payload.length, 18);
        lfh.writeUInt32LE(raw.length, 22);
        lfh.writeUInt16LE(nameBuf.length, 26);
        lfh.writeUInt16LE(0, 28);

        entries.push({ nameBuf, method, crc, rawSize: raw.length, payload, offset });
        chunks.push(lfh, nameBuf, payload);
        offset += lfh.length + nameBuf.length + payload.length;
      }

      const cdChunks: Buffer[] = [];
      let cdSize = 0;
      for (const e of entries) {
        const cdfh = Buffer.allocUnsafe(46);
        cdfh.writeUInt32LE(0x02014b50, 0);
        cdfh.writeUInt16LE(20, 4);
        cdfh.writeUInt16LE(20, 6);
        cdfh.writeUInt16LE(0x0800, 8);
        cdfh.writeUInt16LE(e.method, 10);
        cdfh.writeUInt16LE(0, 12);
        cdfh.writeUInt16LE(0, 14);
        cdfh.writeUInt32LE(e.crc, 16);
        cdfh.writeUInt32LE(e.payload.length, 20);
        cdfh.writeUInt32LE(e.rawSize, 24);
        cdfh.writeUInt16LE(e.nameBuf.length, 28);
        cdfh.writeUInt16LE(0, 30);
        cdfh.writeUInt16LE(0, 32);
        cdfh.writeUInt16LE(0, 34);
        cdfh.writeUInt16LE(0, 36);
        cdfh.writeUInt32LE(0, 38);
        cdfh.writeUInt32LE(e.offset, 42);
        cdChunks.push(cdfh, e.nameBuf);
        cdSize += cdfh.length + e.nameBuf.length;
      }

      const eocd = Buffer.allocUnsafe(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(0, 4);
      eocd.writeUInt16LE(0, 6);
      eocd.writeUInt16LE(entries.length, 8);
      eocd.writeUInt16LE(entries.length, 10);
      eocd.writeUInt32LE(cdSize, 12);
      eocd.writeUInt32LE(offset, 16);
      eocd.writeUInt16LE(0, 20);

      const tmpPath = `${zipArchivePath}.tmp`;
      await fs.promises.writeFile(tmpPath, Buffer.concat([...chunks, ...cdChunks, eocd]));
      await fs.promises.rename(tmpPath, zipArchivePath);
      return zipArchivePath;
    })().finally(() => {
      zipBuildPromise = null;
    });

    return zipBuildPromise;
  };

  const handleDownloadZip = async (_req: express.Request, res: express.Response) => {
    try {
      const filePath = await ensureProjectZip();
      res.download(filePath, 'cuphead-game.zip');
    } catch {
      res.status(500).json({ ok: false, error: 'Не удалось собрать архив игры' });
    }
  };

  app.get('/api/download-zip', handleDownloadZip);
  app.get('/cuphead-game.zip', handleDownloadZip);

  app.get('/api/ai/status', (_req, res) => {
    res.json({
      ok: true,
      upstreamConfigured: Boolean(AI_COMPANION_WS_URL),
      upstreamConnected: upstreamAiConnected,
      externalAgents: aiExternalAgents.size,
      activeSessions: aiGameSessions.size,
    });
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
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });

  const forwardAiCommandToSession = (rawPayload: AiCommandPayload) => {
    const commands = sanitizeAiCommands(rawPayload);
    if (commands.length === 0) return;

    let target: AiGameSession | undefined;
    if (rawPayload.sessionId && aiGameSessions.has(rawPayload.sessionId)) {
      target = aiGameSessions.get(rawPayload.sessionId);
    } else {
      target = aiGameSessions.values().next().value;
    }
    if (!target || target.ws.readyState !== WebSocket.OPEN) return;

    target.lastExternalCmdTs = Date.now();
    try {
      target.ws.send(
        JSON.stringify({
          type: 'ai:command',
          sessionId: target.sessionId,
          commands,
          aimY: typeof rawPayload.aimY === 'number' ? rawPayload.aimY : undefined,
          durationMs: typeof rawPayload.durationMs === 'number' ? rawPayload.durationMs : 220,
          source: 'external',
          reason: typeof rawPayload.reason === 'string' ? rawPayload.reason.slice(0, 80) : undefined,
        })
      );
    } catch {
      // ignore send error
    }
  };

  // Optional upstream external Node.js AI server connector (API key stays strictly in server process.env!)
  const connectUpstreamAi = () => {
    if (!AI_COMPANION_WS_URL) return;
    try {
      const parsed = new URL(AI_COMPANION_WS_URL);
      if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') return;
      const headers: Record<string, string> = {};
      if (AI_COMPANION_API_KEY) {
        headers['authorization'] = `Bearer ${AI_COMPANION_API_KEY}`;
        headers['x-api-key'] = AI_COMPANION_API_KEY;
      }
      const uws = new WebSocket(parsed.toString(), { headers });
      upstreamAiWs = uws;

      uws.on('open', () => {
        upstreamAiConnected = true;
        for (const sess of aiGameSessions.values()) {
          if (sess.ws.readyState === WebSocket.OPEN) {
            sess.ws.send(JSON.stringify({ type: 'ai:ready', sessionId: sess.sessionId, externalConnected: true }));
          }
        }
      });

      uws.on('message', (buf) => {
        try {
          const data = JSON.parse(buf.toString()) as AiCommandPayload;
          if (data && data.type === 'ai:command') {
            forwardAiCommandToSession(data);
          }
        } catch {
          // ignore malformed external packet
        }
      });

      uws.on('close', () => {
        upstreamAiConnected = false;
        if (upstreamAiWs === uws) upstreamAiWs = null;
        setTimeout(connectUpstreamAi, 3000);
      });

      uws.on('error', () => {
        upstreamAiConnected = false;
      });
    } catch {
      // ignore invalid AI_COMPANION_WS_URL
    }
  };
  connectUpstreamAi();

  server.on('upgrade', (req, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname !== '/ws') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws, req) => {
    (req.socket as { setNoDelay?: (v: boolean) => void })?.setNoDelay?.(true);
    const meta: SocketMeta = { roomCode: null, role: null, isAlive: true };
    socketMeta.set(ws, meta);

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (rawBuf) => {
      let msg: ClientToServerMsg | AiGameToServerMsg;
      try {
        msg = JSON.parse(rawBuf.toString()) as ClientToServerMsg | AiGameToServerMsg;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      // ---- AI Companion WebSocket Protocol (separate from Multiplayer Rooms) ----
      if (msg.type === 'ai:game_hello') {
        const sessionId = String(msg.sessionId || '').trim().slice(0, 48);
        if (!sessionId) return;
        meta.aiGameSessionId = sessionId;
        aiGameSessions.set(sessionId, {
          sessionId,
          ws,
          lastState: null,
          lastExternalCmdTs: 0,
        });
        const ext = upstreamAiConnected || aiExternalAgents.size > 0;
        ws.send(JSON.stringify({ type: 'ai:ready', sessionId, externalConnected: ext }));
        return;
      }

      if (msg.type === 'ai:bye') {
        const sessionId = String(msg.sessionId || meta.aiGameSessionId || '');
        if (sessionId) aiGameSessions.delete(sessionId);
        meta.aiGameSessionId = null;
        return;
      }

      if (msg.type === 'ai:agent_hello') {
        if (!verifyAiApiKey(msg.apiKey)) {
          ws.send(JSON.stringify({ type: 'ai:agent_ack', ok: false, error: 'Invalid API key' }));
          ws.close();
          return;
        }
        meta.aiAgent = true;
        aiExternalAgents.set(ws, {
          name: sanitizeName(msg.name, 'ExternalAI'),
          sessionId: typeof msg.sessionId === 'string' ? msg.sessionId : undefined,
        });
        ws.send(JSON.stringify({ type: 'ai:agent_ack', ok: true }));
        for (const sess of aiGameSessions.values()) {
          if (sess.ws.readyState === WebSocket.OPEN) {
            sess.ws.send(JSON.stringify({ type: 'ai:ready', sessionId: sess.sessionId, externalConnected: true }));
          }
          if (sess.lastState) {
            ws.send(JSON.stringify({ type: 'ai:state', sessionId: sess.sessionId, state: sess.lastState }));
          }
        }
        return;
      }

      if (msg.type === 'ai:command') {
        if (!meta.aiAgent && AI_COMPANION_API_KEY) return;
        forwardAiCommandToSession(msg);
        return;
      }

      if (msg.type === 'ai:state') {
        const sessionId = String(msg.sessionId || meta.aiGameSessionId || '');
        const sess = aiGameSessions.get(sessionId);
        if (!sess || !msg.state) return;
        sess.lastState = msg.state;

        const stateStr = JSON.stringify({ type: 'ai:state', sessionId, state: msg.state });
        let externalHandled = false;

        if (upstreamAiWs && upstreamAiWs.readyState === WebSocket.OPEN && upstreamAiWs.bufferedAmount < 48 * 1024) {
          upstreamAiWs.send(stateStr);
          externalHandled = true;
        }
        for (const [agentWs, agentInfo] of aiExternalAgents) {
          if (agentInfo.sessionId && agentInfo.sessionId !== sessionId) continue;
          if (agentWs.readyState === WebSocket.OPEN && agentWs.bufferedAmount < 48 * 1024) {
            agentWs.send(stateStr);
            externalHandled = true;
          }
        }

        // If no external AI agent responded recently, run built-in server AI decision over WebSocket
        const recentExternal = externalHandled && Date.now() - sess.lastExternalCmdTs < 650;
        if (!recentExternal && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 32 * 1024) {
          const decision = computeServerAiDecision(msg.state);
          ws.send(JSON.stringify({ ...decision, sessionId }));
        }
        return;
      }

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
        const island: 1 | 2 | 3 = msg.island === 3 ? 3 : msg.island === 2 ? 2 : 1;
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
            island: msg.pos.island === 3 ? 3 : msg.pos.island === 2 ? 2 : 1,
          };
          sender.mapPos = pos;
          broadcast(room, { type: 'map:move', role: meta.role, pos }, meta.role);
          break;
        }
        case 'map:island': {
          if (meta.role !== 'host') return;
          room.island = msg.island === 3 ? 3 : msg.island === 2 ? 2 : 1;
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
          if (gws && gws.readyState === WebSocket.OPEN && gws.bufferedAmount < 96 * 1024) {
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

    const cleanupAiSocket = () => {
      if (meta.aiGameSessionId) {
        aiGameSessions.delete(meta.aiGameSessionId);
        meta.aiGameSessionId = null;
      }
      if (meta.aiAgent) {
        aiExternalAgents.delete(ws);
        meta.aiAgent = false;
        const stillHasExt = upstreamAiConnected || aiExternalAgents.size > 0;
        for (const sess of aiGameSessions.values()) {
          if (sess.ws.readyState === WebSocket.OPEN) {
            sess.ws.send(JSON.stringify({ type: 'ai:ready', sessionId: sess.sessionId, externalConnected: stillHasExt }));
          }
        }
      }
    };

    ws.on('close', () => {
      cleanupAiSocket();
      detachFromRoom(ws, false);
    });
    ws.on('error', () => {
      cleanupAiSocket();
      detachFromRoom(ws, false);
    });
  });

  // Heartbeat + stale room cleanup
  const heartbeatId = setInterval(() => {
    wss.clients.forEach((ws) => {
      const meta = socketMeta.get(ws);
      if (!meta) return;
      if (!meta.isAlive) {
        if (meta.aiGameSessionId) aiGameSessions.delete(meta.aiGameSessionId);
        if (meta.aiAgent) aiExternalAgents.delete(ws);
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

  wss.on('error', (err) => {
    console.error('[WebSocketServer Error]', err);
  });

  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const isProd =
    (process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start') &&
    fs.existsSync(distIndex);

  if (isProd) {
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) &&
            !filePath.includes(`${path.sep}aistudio${path.sep}`)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );

    app.get(['/api/*', '/assets/*', '/src/*'], (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).end();
    });

    app.get('*', (req, res) => {
      if (/\.(?:js|mjs|css|map|json|png|jpe?g|webp|gif|svg|ico|mp3|wav|woff2?|webmanifest|zip)$/i.test(req.path)) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(distIndex);
    });

    server.listen(PORT, '0.0.0.0', () => {
      console.log(`[Cuphead Multiplayer Server] Listening on http://0.0.0.0:${PORT}`);
    });
  } else {
    let viteMiddleware: express.RequestHandler | null = null;
    let viteServer: {
      transformRequest: (url: string) => Promise<{ code: string } | null>;
    } | null = null;
    let patchedClientCode: string | null = null;

    app.use(async (req, res, next) => {
      if (viteServer && req.path === '/@vite/client') {
        try {
          if (patchedClientCode === null) {
            const resClient = await viteServer.transformRequest('/@vite/client');
            if (resClient?.code) {
              // In Vite 8 middlewareMode with hmr: false, /@vite/client still injects
              // a WebSocket connection to port 24678 that throws an unhandled rejection.
              patchedClientCode = resClient.code
                .replaceAll('await wsTransport.connect(handlers);', 'return;')
                .replaceAll('wsTransport.send(data);', 'return;');
            }
          }
          if (patchedClientCode) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.status(200).send(patchedClientCode);
            return;
          }
        } catch {
          // Fall through to default viteMiddleware on unexpected error
        }
      }
      if (viteMiddleware) {
        viteMiddleware(req, res, next);
        return;
      }
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).send('Server is starting…');
    });

    server.listen(PORT, '0.0.0.0', () => {
      console.log(`[Cuphead Multiplayer Server] Listening on http://0.0.0.0:${PORT}`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    viteServer = vite;
    viteMiddleware = vite.middlewares;
  }
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
