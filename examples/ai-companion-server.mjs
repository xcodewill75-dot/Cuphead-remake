import { WebSocket, WebSocketServer } from 'ws';

const API_KEY = (process.env.AI_COMPANION_API_KEY || '').trim();
const GAME_WS_URL = process.env.GAME_WS_URL || 'ws://127.0.0.1:3000/ws';

/**
 * Sample external AI policy using full telemetry:
 * player/companion coords, boss position/state, attacks, health, platforms & obstacles.
 */
function decideCommands(state) {
  const { companion, player, boss, attacks, platforms, obstacles, arena } = state;
  if (companion.isGhost || companion.hp <= 0 || boss.isDead) {
    return { commands: ['IDLE'], durationMs: 140 };
  }

  const commands = [];
  let aimY = 0;

  // 1. Revive Player 1 if they became a pink ghost
  if (player.isGhost) {
    if (player.ghostX < companion.x - 28) commands.push('MOVE_LEFT');
    else if (player.ghostX > companion.x + 28) commands.push('MOVE_RIGHT');
    if (player.ghostY < companion.y - 36 && companion.onGround) commands.push('JUMP');
    return {
      commands: commands.length ? commands : ['JUMP'],
      durationMs: 180,
      reason: 'revive_player',
    };
  }

  // 2. Dodge nearby enemy attacks or parry pink ones
  let nearestAttack = null;
  let nearestDist = Infinity;
  for (const a of attacks) {
    const d = Math.hypot(a.x - companion.x, a.y - (companion.y - 32));
    if (d < 220 && d < nearestDist) {
      nearestDist = d;
      nearestAttack = a;
    }
  }

  if (nearestAttack) {
    const dx = nearestAttack.x - companion.x;
    if (nearestAttack.parryable && nearestDist < 145) {
      commands.push(dx < 0 ? 'MOVE_LEFT' : 'MOVE_RIGHT', 'JUMP');
    } else if (Math.abs(dx) < 120) {
      if (companion.dashReady) {
        commands.push(dx > 0 ? 'MOVE_LEFT' : 'MOVE_RIGHT', 'DASH');
      } else if (companion.onGround) {
        commands.push('JUMP', dx > 0 ? 'MOVE_LEFT' : 'MOVE_RIGHT');
      }
    }
  }

  // 3. Avoid lava / ground hazards using obstacles & platforms
  for (const obs of obstacles) {
    if (
      obs.kind !== 'boss_body' &&
      companion.x >= obs.x - 16 &&
      companion.x <= obs.x + obs.w + 16 &&
      Math.abs(companion.y - obs.y) < 85
    ) {
      if (!commands.includes('JUMP')) commands.push('JUMP');
    }
  }

  // 4. Keep safe mid-range spacing and aim toward boss
  if (!commands.includes('MOVE_LEFT') && !commands.includes('MOVE_RIGHT')) {
    const targetX = Math.max(150, Math.min(boss.x - 320, arena.width * 0.55));
    if (companion.x < targetX - 70) commands.push('MOVE_RIGHT');
    else if (companion.x > targetX + 70) commands.push('MOVE_LEFT');
  }

  if (companion.onGround && boss.y < companion.y - 130 && !commands.includes('JUMP')) {
    const nearPlatform = platforms.some(
      (p) => p.y < companion.y - 30 && Math.abs(p.x + p.w * 0.5 - companion.x) < 150
    );
    if (nearPlatform) commands.push('JUMP');
  }

  if (boss.y < companion.y - 110) aimY = -0.8;
  commands.push('SHOOT');

  return { commands, aimY, durationMs: 160, reason: 'external_ai_combat' };
}

const serveFlagIdx = process.argv.indexOf('--serve');
if (serveFlagIdx !== -1) {
  const port = Number(process.argv[serveFlagIdx + 1]) || 8787;
  const wss = new WebSocketServer({ port });

  wss.on('connection', (ws, req) => {
    const auth = req.headers.authorization || '';
    const key = req.headers['x-api-key'] || auth.replace(/^Bearer\s+/i, '');
    if (API_KEY && key !== API_KEY) {
      ws.close(1008, 'Invalid API key');
      return;
    }
    console.log('[External AI Server] Game server connected.');

    ws.on('message', (buf) => {
      try {
        const msg = JSON.parse(buf.toString());
        if (msg.type === 'ai:state' && msg.state) {
          const decision = decideCommands(msg.state);
          ws.send(JSON.stringify({ type: 'ai:command', sessionId: msg.sessionId, ...decision }));
        }
      } catch {
        // ignore invalid packets
      }
    });
  });

  console.log(`[External AI Server] Listening on ws://127.0.0.1:${port}`);
} else {
  const ws = new WebSocket(GAME_WS_URL);

  ws.on('open', () => {
    console.log(`[External AI Agent] Connected to ${GAME_WS_URL}`);
    ws.send(
      JSON.stringify({
        type: 'ai:agent_hello',
        name: 'ExternalNodeAI',
        apiKey: API_KEY || undefined,
      })
    );
  });

  ws.on('message', (buf) => {
    try {
      const msg = JSON.parse(buf.toString());
      if (msg.type === 'ai:agent_ack') {
        console.log('[External AI Agent] Auth result:', msg);
      } else if (msg.type === 'ai:state' && msg.state) {
        const decision = decideCommands(msg.state);
        ws.send(JSON.stringify({ type: 'ai:command', sessionId: msg.sessionId, ...decision }));
      }
    } catch {
      // ignore invalid JSON
    }
  });

  ws.on('close', () => {
    console.log('[External AI Agent] Disconnected.');
  });
}
