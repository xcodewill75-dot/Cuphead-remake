import { BOSSES, ISLAND1_BOSS_IDS, MAP_NODES, MAP_SHIPS, isIsland2Unlocked } from './catalog';
import { BossId, GraphicsQuality, SaveData } from './types';

export interface MapNode {
  id: 'tutorial' | 'shop' | 'run_gun' | 'ship' | BossId;
  x: number; // normalized 0..1
  y: number;
  label: string;
  sublabel: string;
  kind: 'tutorial' | 'shop' | 'run_gun' | 'boss' | 'ship';
  color: string;
  cleared?: boolean;
  pacifist?: boolean;
  regularCleared?: boolean;
  expertCleared?: boolean;
  portrait?: string;
  targetIsland?: 1 | 2;
  locked?: boolean;
  isFinal?: boolean;
  isPlane?: boolean;
}

const WORLD_W = 1280;
const WORLD_H = 720;
const INK = '#0e1117';

export class OverworldEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private lastTs = 0;
  private anim = 0;
  private px: number;
  private py: number;
  private facing = 1;
  private targetPos: { x: number; y: number } | null = null;
  private moveX = 0;
  private moveY = 0;
  private save: SaveData;
  private graphics: GraphicsQuality;
  private images = new Map<string, HTMLImageElement>();
  private activeNodeId: MapNode['id'] | null = null;
  private onNodeChange: (node: MapNode | null) => void;
  private onPosSave: (pos: { x: number; y: number }) => void;
  private onLivePos?: (pos: { x: number; y: number; facing: number; island: 1 | 2 }) => void;
  private remotePlayer: { x: number; y: number; facing: number; island: 1 | 2; role: 'host' | 'guest' } | null = null;
  private livePosTimer = 0;
  private posDirty = false;
  private posSaveTimer = 0;

  constructor(
    canvas: HTMLCanvasElement,
    save: SaveData,
    onNodeChange: (node: MapNode | null) => void,
    onPosSave: (pos: { x: number; y: number }) => void,
    onLivePos?: (pos: { x: number; y: number; facing: number; island: 1 | 2 }) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unsupported');
    this.ctx = ctx;
    this.save = save;
    this.graphics = save.settings.graphics;
    this.px = save.playerMapPos.x * WORLD_W;
    this.py = save.playerMapPos.y * WORLD_H;
    this.onNodeChange = onNodeChange;
    this.onPosSave = onPosSave;
    this.onLivePos = onLivePos;

    // Preload boss portraits for crisp map medallions
    for (const b of BOSSES) {
      const img = new Image();
      img.src = b.portrait;
      this.images.set(b.id, img);
    }

    this.resize();
  }

  public updateSave(save: SaveData): void {
    const islandChanged = save.currentIsland !== this.save.currentIsland;
    this.save = save;
    this.graphics = save.settings.graphics;
    if (islandChanged) {
      this.px = save.playerMapPos.x * WORLD_W;
      this.py = save.playerMapPos.y * WORLD_H;
      this.targetPos = null;
      this.activeNodeId = null;
      this.onNodeChange(null);
    }
    this.resize();
  }

  public setMoveVector(mx: number, my: number): void {
    this.moveX = mx;
    this.moveY = my;
    if (Math.abs(mx) > 0.1 || Math.abs(my) > 0.1) {
      this.targetPos = null;
    }
  }

  public setRemotePlayer(
    remote: { x: number; y: number; facing: number; island: 1 | 2; role: 'host' | 'guest' } | null
  ): void {
    this.remotePlayer = remote;
  }

  private getCameraTransform(viewW: number, viewH: number): { scale: number; ox: number; oy: number } {
    const aspect = viewW / Math.max(1, viewH);
    let scale: number;
    let ox: number;
    let oy: number;

    if (aspect < 1.05) {
      // Portrait phone: zoom gently around the hero so nodes & labels stay big and easy to tap
      scale = Math.max(viewW / 860, Math.min(viewW / 660, viewH / 980));
      const scaledW = WORLD_W * scale;
      const scaledH = WORLD_H * scale;
      ox =
        scaledW <= viewW
          ? (viewW - scaledW) / 2
          : Math.max(viewW - scaledW, Math.min(0, viewW / 2 - this.px * scale));
      oy =
        scaledH <= viewH
          ? (viewH - scaledH) / 2
          : Math.max(viewH - scaledH, Math.min(0, viewH / 2 - this.py * scale));
    } else {
      // Landscape phone / desktop: crisp full-island overview
      scale = Math.min(viewW / 1180, viewH / 660);
      ox = (viewW - WORLD_W * scale) / 2;
      oy = (viewH - WORLD_H * scale) / 2;
    }

    return { scale, ox, oy };
  }

  public walkToClientPoint(clientX: number, clientY: number): MapNode | null {
    const rect = this.canvas.getBoundingClientRect();
    const { scale, ox, oy } = this.getCameraTransform(rect.width, rect.height);
    const wx = (clientX - rect.left - ox) / scale;
    const wy = (clientY - rect.top - oy) / scale;

    if (wx < 0 || wx > WORLD_W || wy < 0 || wy > WORLD_H) return null;

    // If user directly tapped a node already nearby, open immediately!
    const nodes = this.getNodes();
    for (const n of nodes) {
      const nx = n.x * WORLD_W;
      const ny = n.y * WORLD_H;
      if (Math.hypot(wx - nx, wy - ny) <= 68) {
        if (Math.hypot(this.px - nx, this.py - ny) <= 82) {
          return n;
        }
        this.targetPos = { x: nx, y: ny };
        return null;
      }
    }

    this.targetPos = {
      x: Math.max(95, Math.min(WORLD_W - 95, wx)),
      y: Math.max(125, Math.min(WORLD_H - 95, wy)),
    };
    return null;
  }

  public getNodes(): MapNode[] {
    const island = this.save.currentIsland;
    const nodes: MapNode[] = [];

    if (island === 1) {
      nodes.push(
        {
          id: 'tutorial',
          x: MAP_NODES.tutorial.x,
          y: MAP_NODES.tutorial.y,
          label: 'Обучение',
          sublabel: this.save.stats.tutorialCompleted ? 'Пройдено · +5 монет' : 'База и парирование',
          kind: 'tutorial',
          color: '#22c55e',
          cleared: this.save.stats.tutorialCompleted,
        },
        {
          id: 'shop',
          x: MAP_NODES.shop.x,
          y: MAP_NODES.shop.y,
          label: 'Лавка Кролика',
          sublabel: 'Оружие и талисманы',
          kind: 'shop',
          color: '#f97316',
        },
        {
          id: 'run_gun',
          x: MAP_NODES.runGun.x,
          y: MAP_NODES.runGun.y,
          label: 'Run & Gun',
          sublabel: this.save.runGun?.pacifist
            ? 'Пацифист: P ✓'
            : this.save.runGun?.cleared
              ? 'Пройди без урона врагам → P'
              : 'Беги до финиша · 5 монет',
          kind: 'run_gun',
          color: '#a855f7',
          cleared: this.save.runGun?.cleared,
          pacifist: this.save.runGun?.pacifist,
        }
      );
    }

    for (const b of BOSSES.filter((boss) => boss.island === island)) {
      const rec = this.save.bosses[b.id];
      nodes.push({
        id: b.id,
        x: b.mapPos.x,
        y: b.mapPos.y,
        label: b.name,
        sublabel: b.arenaName,
        kind: 'boss',
        color: b.primaryColor,
        cleared: rec.simple || rec.regular || rec.expert,
        regularCleared: rec.regular,
        expertCleared: rec.expert,
        portrait: b.portrait,
        isFinal: b.isFinal,
        isPlane: b.isPlane,
      });
    }

    if (island === 1) {
      const unlocked = isIsland2Unlocked(this.save);
      const count = ISLAND1_BOSS_IDS.filter(
        (id) => this.save.bosses[id]?.regular || this.save.bosses[id]?.expert
      ).length;
      nodes.push({
        id: 'ship',
        x: MAP_SHIPS.toIsland2.x,
        y: MAP_SHIPS.toIsland2.y,
        label: unlocked ? 'Корабль → Остров 2' : `Корабль (${count}/4)`,
        sublabel: unlocked ? 'Отплыть на 2 остров' : 'Пройди 4 боссов на Regular',
        kind: 'ship',
        color: unlocked ? '#facc15' : '#64748b',
        targetIsland: 2,
        locked: !unlocked,
      });
    } else {
      nodes.push({
        id: 'ship',
        x: MAP_SHIPS.toIsland1.x,
        y: MAP_SHIPS.toIsland1.y,
        label: 'Корабль → Остров 1',
        sublabel: 'Вернуться на 1 остров',
        kind: 'ship',
        color: '#38bdf8',
        targetIsland: 1,
        locked: false,
      });
    }

    return nodes;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const maxDpr = this.graphics === 'low' ? 1 : this.graphics === 'medium' ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min((ts - this.lastTs) / 1000, 0.04);
      this.lastTs = ts;
      this.update(dt);
      this.render();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.posDirty) {
      this.onPosSave({ x: this.px / WORLD_W, y: this.py / WORLD_H });
    }
  }

  private update(dt: number): void {
    this.anim += dt;
    let vx = 0;
    let vy = 0;
    const speed = 290;

    if (Math.abs(this.moveX) > 0.1 || Math.abs(this.moveY) > 0.1) {
      vx = this.moveX * speed;
      vy = this.moveY * speed;
    } else if (this.targetPos) {
      const dx = this.targetPos.x - this.px;
      const dy = this.targetPos.y - this.py;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        vx = (dx / dist) * speed;
        vy = (dy / dist) * speed;
      } else {
        this.targetPos = null;
      }
    }

    if (vx > 8) this.facing = 1;
    else if (vx < -8) this.facing = -1;

    if (Math.abs(vx) > 0 || Math.abs(vy) > 0) {
      this.px = Math.max(100, Math.min(WORLD_W - 100, this.px + vx * dt));
      this.py = Math.max(130, Math.min(WORLD_H - 95, this.py + vy * dt));
      this.posDirty = true;
    }

    this.posSaveTimer += dt;
    if (this.posDirty && this.posSaveTimer >= 0.8) {
      this.posDirty = false;
      this.posSaveTimer = 0;
      this.onPosSave({ x: this.px / WORLD_W, y: this.py / WORLD_H });
    }

    if (this.onLivePos) {
      this.livePosTimer += dt;
      if (this.livePosTimer >= 0.08) {
        this.livePosTimer = 0;
        this.onLivePos({
          x: this.px / WORLD_W,
          y: this.py / WORLD_H,
          facing: this.facing,
          island: this.save.currentIsland,
        });
      }
    }

    // Proximity check
    const nodes = this.getNodes();
    let closest: MapNode | null = null;
    let bestDist = 86;
    for (const n of nodes) {
      const d = Math.hypot(this.px - n.x * WORLD_W, this.py - n.y * WORLD_H);
      if (d < bestDist) {
        bestDist = d;
        closest = n;
      }
    }

    const nextId = closest?.id ?? null;
    if (nextId !== this.activeNodeId) {
      this.activeNodeId = nextId;
      this.onNodeChange(closest);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const isIsland2 = this.save.currentIsland === 2;

    // Distinct Ocean Palette for Island 1 vs Island 2
    const seaGrad = ctx.createLinearGradient(0, 0, 0, ch);
    if (isIsland2) {
      seaGrad.addColorStop(0, '#1e1b4b');
      seaGrad.addColorStop(1, '#0c4a6e');
    } else {
      seaGrad.addColorStop(0, '#0ea5e9');
      seaGrad.addColorStop(1, '#22d3ee');
    }
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 0, cw, ch);

    const { scale, ox, oy } = this.getCameraTransform(cw, ch);

    // Animated ocean ripples across the full screen (edge-to-edge on phone & PC)
    ctx.strokeStyle = isIsland2 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(255,255,255,0.26)';
    ctx.lineWidth = Math.max(2.5, 3.8 * scale);
    ctx.lineCap = 'round';
    const rippleCount = 14;
    for (let i = 0; i < rippleCount; i++) {
      const rx = ((i * 190 + this.anim * 28) % (cw + 160)) - 80;
      const ry = 40 + ((i * 97) % Math.max(120, ch - 80));
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + 46 * Math.max(0.7, scale), ry);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // Island base shadow & shoreline
    ctx.fillStyle = 'rgba(14, 17, 23, 0.26)';
    ctx.beginPath();
    ctx.ellipse(WORLD_W * 0.5, WORLD_H * 0.53, 550, 278, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shore border
    ctx.fillStyle = isIsland2 ? '#475569' : '#fde68a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(WORLD_W * 0.49, WORLD_H * 0.5, 535, 265, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Main island terrace
    ctx.fillStyle = isIsland2 ? '#334155' : '#4ade80';
    ctx.beginPath();
    ctx.ellipse(WORLD_W * 0.49, WORLD_H * 0.49, 495, 232, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isIsland2) {
      // Dramatic Island 2 biome patches: Carnival / Magma / Sky / Citadel
      ctx.fillStyle = '#581c87';
      ctx.beginPath();
      ctx.ellipse(0.29 * WORLD_W, 0.37 * WORLD_H, 108, 66, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.ellipse(0.46 * WORLD_W, 0.28 * WORLD_H, 106, 50, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0369a1';
      ctx.beginPath();
      ctx.ellipse(0.48 * WORLD_W, 0.67 * WORLD_H, 118, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.ellipse(0.67 * WORLD_W, 0.36 * WORLD_H, 102, 62, 0, 0, Math.PI * 2);
      ctx.fill();
      // Sunny vegetable farm patch for Овощебаза
      ctx.fillStyle = '#4d7c0f';
      ctx.beginPath();
      ctx.ellipse(0.30 * WORLD_W, 0.68 * WORLD_H, 86, 46, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iconic Riveted Metallic Tower silhouette rising behind the Final Boss!
      ctx.save();
      ctx.translate(0.83 * WORLD_W, 0.5 * WORLD_H);
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(-72, -165, 144, 210, [26, 26, 12, 12]);
      ctx.fill();
      ctx.stroke();
      // Tower battlements & glowing red beacon
      ctx.fillStyle = '#475569';
      for (const bx of [-68, -22, 24]) {
        ctx.fillRect(bx, -188, 36, 32);
        ctx.strokeRect(bx, -188, 36, 32);
      }
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -140, 10 + Math.sin(this.anim * 6) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Island 1 lush district patches
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(0.57 * WORLD_W, 0.68 * WORLD_H, 108, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.ellipse(0.62 * WORLD_W, 0.28 * WORLD_H, 118, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0e7ff';
      ctx.beginPath();
      ctx.ellipse(0.81 * WORLD_W, 0.48 * WORLD_H, 108, 62, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Connecting roads
    const nodes = this.getNodes();
    const pairs: Array<[number, number]> = isIsland2
      ? [
          [6, 0], // return ship - clown
          [6, 5], // return ship - veggie_gang
          [5, 2], // veggie_gang - bird
          [0, 1], // clown - magma
          [0, 2], // clown - bird
          [1, 3], // magma - queen
          [2, 3], // bird - queen
          [2, 4], // bird - metal dragon
          [3, 4], // queen - metal dragon
        ]
      : [
          [0, 1], // tutorial - shop
          [0, 2], // tutorial - run_gun
          [0, 3], // tutorial - volt
          [1, 3], // shop - volt
          [2, 7], // run_gun - sky_baron
          [7, 5], // sky_baron - kraken
          [3, 4], // volt - chrono
          [3, 5], // volt - kraken
          [4, 6], // chrono - astra
          [5, 6], // kraken - astra
          [6, 8], // astra - ship
        ];
    ctx.strokeStyle = isIsland2 ? '#94a3b8' : '#ffffff';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.setLineDash([20, 18]);
    for (const [a, b] of pairs) {
      if (!nodes[a] || !nodes[b]) continue;
      ctx.beginPath();
      ctx.moveTo(nodes[a].x * WORLD_W, nodes[a].y * WORLD_H);
      ctx.lineTo(nodes[b].x * WORLD_W, nodes[b].y * WORLD_H);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Stylized props around island
    if (!isIsland2) {
      const trees = [
        [160, 260],
        [410, 560],
        [690, 490],
        [920, 220],
      ];
      for (const [tx, ty] of trees) {
        ctx.fillStyle = '#16a34a';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(tx, ty - 14, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#86efac';
        ctx.beginPath();
        ctx.arc(tx - 6, ty - 20, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Glowing iron lampposts / steel spikes
      const pylons = [
        [330, 560],
        [690, 520],
        [760, 220],
      ];
      for (const [px, py] of pylons) {
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        ctx.fillRect(px - 6, py - 24, 12, 26);
        ctx.strokeRect(px - 6, py - 24, 12, 26);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(px, py - 28, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Draw nodes
    for (const n of nodes) {
      const nx = n.x * WORLD_W;
      const ny = n.y * WORLD_H;
      const isNear = this.activeNodeId === n.id;
      const bob = isNear ? Math.sin(this.anim * 7) * 5 : Math.sin(this.anim * 2.5 + nx) * 2;

      if (n.kind === 'ship') {
        this.drawShipNode(ctx, nx, ny, n, isNear);
        continue;
      }

      // Ground ring
      ctx.fillStyle = isNear ? '#facc15' : n.isFinal ? 'rgba(239, 68, 68, 0.55)' : 'rgba(255,255,255,0.65)';
      ctx.strokeStyle = INK;
      ctx.lineWidth = isNear ? 4.5 : 3;
      ctx.beginPath();
      ctx.ellipse(nx, ny + 32, isNear ? 60 : n.isFinal ? 56 : 48, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Node medallion
      ctx.save();
      ctx.translate(nx, ny - 6 + bob);

      const baseR = n.isFinal ? 46 : 38;
      ctx.fillStyle = n.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = n.isFinal ? 6 : 5;
      ctx.beginPath();
      ctx.arc(0, 0, isNear ? baseR + 6 : baseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const img = n.kind === 'boss' ? this.images.get(n.id) : null;
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, isNear ? baseR : baseR - 6, 0, Math.PI * 2);
        ctx.clip();
        const sz = baseR * 2.05;
        ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      } else {
        // Icon glyph for tutorial / shop
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 22px "Unbounded", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(n.kind === 'shop' ? '₽' : n.kind === 'run_gun' ? '»' : '★', 0, 2);
      }

      // Sky plane boss cloud halo & wings
      if (n.isPlane) {
        ctx.save();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 4;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, (isNear ? baseR + 13 : baseR + 9), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // Tiny golden biplane wing emblem above medallion
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-20, -baseR - 4);
        ctx.lineTo(0, -baseR - 14);
        ctx.lineTo(20, -baseR - 4);
        ctx.lineTo(0, -baseR - 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, -baseR - 7, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Final boss crown icon
      if (n.isFinal && !n.expertCleared && !n.regularCleared) {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-18, -baseR + 2);
        ctx.lineTo(-14, -baseR - 16);
        ctx.lineTo(0, -baseR - 6);
        ctx.lineTo(14, -baseR - 16);
        ctx.lineTo(18, -baseR + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Completion crowns
      if (n.pacifist) {
        ctx.fillStyle = '#a855f7';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(baseR * 0.72, -baseR * 0.72, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 13px "Rubik", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('P', baseR * 0.72, -baseR * 0.70);
      } else if (n.expertCleared) {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(baseR * 0.72, -baseR * 0.72, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.font = '900 12px "Rubik", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('E', baseR * 0.72, -baseR * 0.70);
      } else if (n.regularCleared || n.cleared) {
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(baseR * 0.72, -baseR * 0.72, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 12px "Rubik", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✓', baseR * 0.72, -baseR * 0.70);
      }

      ctx.restore();

      // Label plate
      ctx.font = '700 14px "Rubik", sans-serif';
      const tw = ctx.measureText(n.label).width + 22;
      ctx.fillStyle = isNear ? '#111827' : n.isFinal ? '#7f1d1d' : '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(nx - tw / 2, ny + 44, tw, 26, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isNear || n.isFinal ? '#ffffff' : '#111827';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.label, nx, ny + 57.5);
    }

    // Draw player target ripple
    if (this.targetPos) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.targetPos.x, this.targetPos.y, 12 + Math.sin(this.anim * 10) * 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw player hero on map
    if (this.remotePlayer && this.remotePlayer.island === this.save.currentIsland) {
      this.drawRemoteMapPlayer(ctx, this.remotePlayer);
    }
    this.drawMapPlayer(ctx);

    ctx.restore();
  }

  private drawShipNode(
    ctx: CanvasRenderingContext2D,
    nx: number,
    ny: number,
    n: MapNode,
    isNear: boolean
  ): void {
    const bob = Math.sin(this.anim * 3.2) * 5;
    const tilt = Math.sin(this.anim * 2.4) * 0.04;

    // Water foam halo
    ctx.strokeStyle = isNear ? '#facc15' : n.locked ? 'rgba(255,255,255,0.4)' : 'rgba(250, 204, 21, 0.8)';
    ctx.lineWidth = isNear ? 5 : 3.5;
    ctx.beginPath();
    ctx.ellipse(nx, ny + 22, isNear ? 66 : 56, 20, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(nx, ny - 6 + bob);
    ctx.rotate(tilt);

    // Mast & waving sail
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, -56);
    ctx.stroke();

    ctx.fillStyle = n.locked ? '#94a3b8' : n.targetIsland === 2 ? '#ef4444' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.quadraticCurveTo(38 + Math.sin(this.anim * 5) * 4, -36, 4, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wooden ship hull
    ctx.fillStyle = n.locked ? '#475569' : '#92400e';
    ctx.beginPath();
    ctx.moveTo(-48, 2);
    ctx.lineTo(48, 2);
    ctx.quadraticCurveTo(36, 30, 0, 30);
    ctx.quadraticCurveTo(-36, 30, -48, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold trim stripe
    ctx.fillStyle = n.locked ? '#64748b' : '#facc15';
    ctx.fillRect(-36, 9, 72, 6);

    // Lock emblem if locked
    if (n.locked) {
      ctx.fillStyle = '#0e1117';
      ctx.beginPath();
      ctx.arc(0, -18, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.font = '900 16px "Rubik", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔒', 0, -17);
    }

    ctx.restore();

    // Ship label plate
    ctx.font = '700 14px "Rubik", sans-serif';
    const tw = ctx.measureText(n.label).width + 24;
    ctx.fillStyle = isNear ? '#111827' : n.locked ? '#334155' : '#facc15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(nx - tw / 2, ny + 44, tw, 26, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isNear || n.locked ? '#ffffff' : '#0e1117';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(n.label, nx, ny + 57.5);
  }

  private drawMapPlayer(ctx: CanvasRenderingContext2D): void {
    const moving = Math.abs(this.moveX) > 0.1 || Math.abs(this.moveY) > 0.1 || Boolean(this.targetPos);
    const bounce = moving ? Math.abs(Math.sin(this.anim * 14)) * 7 : Math.sin(this.anim * 3.5) * 2;
    const swing = moving ? Math.sin(this.anim * 14) * 6 : 0;

    // Shadow
    ctx.fillStyle = 'rgba(14, 17, 23, 0.34)';
    ctx.beginPath();
    ctx.ellipse(this.px, this.py + 8, 20, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(this.px, this.py - bounce);
    ctx.scale(this.facing, 1);
    if (moving) ctx.rotate(0.09);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;

    if (this.save.equippedCharm === 'astral_cookie') {
      // Exact Ms. Chalice-inspired heroine from attached reference photo
      // Pale-yellow stick legs + rounded golden-orange flat shoes
      ctx.lineWidth = 6.8;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-5, -14);
      ctx.lineTo(-8 - swing * 0.75, -4);
      ctx.moveTo(6, -14);
      ctx.lineTo(8 + swing * 0.75, -4);
      ctx.stroke();
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();

      ctx.lineWidth = 2.8;
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(-11 - swing * 0.75, -3, 10, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(10 + swing * 0.75, -3, 10.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sky-blue ruffled skirt/shorts
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-11, -20);
      ctx.lineTo(11, -20);
      ctx.quadraticCurveTo(15, -13, 11, -10);
      ctx.quadraticCurveTo(5, -12, 0, -9);
      ctx.quadraticCurveTo(-5, -12, -11, -10);
      ctx.quadraticCurveTo(-15, -13, -11, -20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Slim black torso
      ctx.fillStyle = '#0e1117';
      ctx.beginPath();
      ctx.roundRect(-9, -30, 18, 12, 5);
      ctx.fill();
      ctx.stroke();

      // Rubber-hose arms & puffy white gloves
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-13, -21 - swing * 0.4, 6.2, 0, Math.PI * 2);
      ctx.arc(13, -21 + swing * 0.4, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Golden-amber wavy S-curl back handle
      ctx.lineWidth = 9;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-13, -51);
      ctx.bezierCurveTo(-28, -56, -24, -36, -13, -34);
      ctx.stroke();
      ctx.lineWidth = 4.6;
      ctx.strokeStyle = '#f59e0b';
      ctx.stroke();

      // Gold/orange-and-white striped straight/slightly-tilted straw
      ctx.lineWidth = 9.2;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-5, -57);
      ctx.lineTo(-10, -72);
      ctx.stroke();
      ctx.lineWidth = 5.6;
      ctx.strokeStyle = '#fefce8';
      ctx.stroke();
      ctx.strokeStyle = '#f59e0b';
      ctx.setLineDash([4.5, 4.5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Warm cream/pale-yellow ceramic chalice head
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-18, -54);
      ctx.quadraticCurveTo(-20, -28, 0, -27);
      ctx.quadraticCurveTo(20, -28, 18, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Warm amber cel shadow
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-16, -52);
      ctx.quadraticCurveTo(-17, -30, -1, -29);
      ctx.quadraticCurveTo(-8, -36, -8, -52);
      ctx.closePath();
      ctx.fill();

      // Golden-amber wide top rim band
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-19.5, -59, 39, 7, 3.5);
      ctx.fill();
      ctx.stroke();

      // Huge adjoining white pie-cut cartoon eyes + cute eyelashes
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.ellipse(3, -44, 7.6, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(13.2, -44, 5.4, 8.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(6.5, -44, 2.8, 5.5, 0, 0, Math.PI * 2);
      ctx.ellipse(15.2, -44, 2.1, 4.9, 0, 0, Math.PI * 2);
      ctx.fill();
      // Curved eyelashes on outer left eye corner
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3.5, -48);
      ctx.lineTo(-7.5, -51.5);
      ctx.moveTo(-4, -44.5);
      ctx.lineTo(-8.2, -46);
      ctx.stroke();

      // Golden-orange button nose
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(12.5, -35, 3.4, 2.3, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny cheek freckle
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-9.5, -36.5, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Cheerful open grin with red tongue
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-7.5, -35);
      ctx.quadraticCurveTo(0, -30, 7.5, -33);
      ctx.quadraticCurveTo(2.5, -26.5, -5, -29);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(-2, -30, 3.8, 2.2, 0.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      return;
    }

    // White stick legs + chunky brown shoes
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-5, -14);
    ctx.lineTo(-7 - swing * 0.7, -4);
    ctx.moveTo(6, -14);
    ctx.lineTo(7 + swing * 0.7, -4);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#f1f5f9';
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.roundRect(-14 - swing * 0.7, -8, 16, 10, [6, 7, 3, 3]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a16207';
    ctx.beginPath();
    ctx.roundRect(1 + swing * 0.7, -8, 17, 10, [6, 7, 3, 3]);
    ctx.fill();
    ctx.stroke();

    // Red shorts & slim black torso
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(-11, -18, 22, 11, [4, 4, 6, 6]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0e1117';
    ctx.beginPath();
    ctx.roundRect(-10, -29, 20, 14, 6);
    ctx.fill();
    ctx.stroke();

    // Puffy white gloves
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-13, -20 - swing * 0.4, 6.2, 0, Math.PI * 2);
    ctx.arc(13, -20 + swing * 0.4, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Left white cup handle
    ctx.lineWidth = 9;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(-17, -42, 8.5, Math.PI * 0.52, Math.PI * 1.48);
    ctx.stroke();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(-17, -42, 8.5, Math.PI * 0.52, Math.PI * 1.48);
    ctx.stroke();

    // Red-and-white striped bendy straw
    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-4, -55);
    ctx.lineTo(-10, -68);
    ctx.lineTo(-22, -71);
    ctx.stroke();
    ctx.lineWidth = 6.2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // White ceramic cup head
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-18, -56);
    ctx.quadraticCurveTo(-19, -28, 0, -26);
    ctx.quadraticCurveTo(19, -28, 19, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft cel shadow
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(-16, -54);
    ctx.quadraticCurveTo(-16, -29, -1, -28);
    ctx.quadraticCurveTo(-8, -34, -8, -54);
    ctx.closePath();
    ctx.fill();

    // Top white rim opening
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.ellipse(0, -56, 18.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Huge adjoining pie-cut cartoon eyes
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(3, -44, 8, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(13.5, -44, 5.8, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(6.8, -44, 3, 5.8, 0, 0, Math.PI * 2);
    ctx.ellipse(15.8, -44, 2.3, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tiny red button nose
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.ellipse(13, -34, 3.6, 2.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cheerful open grin with red tongue
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-8, -35);
    ctx.quadraticCurveTo(0, -29, 8, -32);
    ctx.quadraticCurveTo(3, -25, -5, -28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(-2, -29, 4.2, 2.4, 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawRemoteMapPlayer(
    ctx: CanvasRenderingContext2D,
    remote: { x: number; y: number; facing: number; role: 'host' | 'guest' }
  ): void {
    const isMugman = remote.role === 'guest';
    const rx = remote.x * WORLD_W;
    const ry = remote.y * WORLD_H;
    const bob = Math.sin(this.anim * 5 + 1.1) * 2.5;
    ctx.save();
    ctx.translate(rx, ry + bob);

    // Shadow
    ctx.fillStyle = 'rgba(14,17,23,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Name tag above friend
    const label = isMugman ? 'Магмэн' : 'Капхед';
    ctx.font = 'bold 12px "Inter", sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = isMugman ? '#2563eb' : '#dc2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -88, tw, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 0, -75);

    ctx.scale(remote.facing >= 0 ? 1 : -1, 1);

    // Legs & chunky shoes
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-5, -14);
    ctx.lineTo(-7, -4);
    ctx.moveTo(6, -14);
    ctx.lineTo(7, -4);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#f1f5f9';
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.fillStyle = isMugman ? '#38bdf8' : '#92400e';
    ctx.beginPath();
    ctx.roundRect(-14, -8, 16, 10, [6, 7, 3, 3]);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(1, -8, 17, 10, [6, 7, 3, 3]);
    ctx.fill();
    ctx.stroke();

    // Shorts & black torso
    ctx.fillStyle = isMugman ? '#2563eb' : '#dc2626';
    ctx.beginPath();
    ctx.roundRect(-11, -18, 22, 11, [4, 4, 6, 6]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0e1117';
    ctx.beginPath();
    ctx.roundRect(-10, -29, 20, 14, 6);
    ctx.fill();
    ctx.stroke();

    // Gloves
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-13, -20, 6, 0, Math.PI * 2);
    ctx.arc(13, -20, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Handle & straw
    ctx.lineWidth = 8.5;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(-17, -42, 8, Math.PI * 0.52, Math.PI * 1.48);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();

    ctx.lineWidth = 9.5;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(isMugman ? 4 : -4, -55);
    ctx.lineTo(isMugman ? 10 : -10, -68);
    ctx.stroke();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.strokeStyle = isMugman ? '#2563eb' : '#dc2626';
    ctx.setLineDash([4.5, 4.5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ceramic head
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-18, -56);
    ctx.quadraticCurveTo(-19, -28, 0, -26);
    ctx.quadraticCurveTo(19, -28, 19, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isMugman ? '#e0f2fe' : '#f1f5f9';
    ctx.beginPath();
    ctx.ellipse(0, -56, 18.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(3, -44, 7.6, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(13, -44, 5.6, 8.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(6.5, -44, 2.8, 5.5, 0, 0, Math.PI * 2);
    ctx.ellipse(15, -44, 2.1, 4.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Nose (big sky-blue nose for Mugman!)
    if (isMugman) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(14, -35, 6.5, 4.8, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.ellipse(13, -34, 3.6, 2.5, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}
