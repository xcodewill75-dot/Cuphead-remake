import { BOSSES, MAP_NODES } from './catalog';
import { BossId, GraphicsQuality, SaveData } from './types';

export interface MapNode {
  id: 'tutorial' | 'shop' | BossId;
  x: number; // normalized 0..1
  y: number;
  label: string;
  sublabel: string;
  kind: 'tutorial' | 'shop' | 'boss';
  color: string;
  cleared?: boolean;
  regularCleared?: boolean;
  expertCleared?: boolean;
  portrait?: string;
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
  private posDirty = false;
  private posSaveTimer = 0;

  constructor(
    canvas: HTMLCanvasElement,
    save: SaveData,
    onNodeChange: (node: MapNode | null) => void,
    onPosSave: (pos: { x: number; y: number }) => void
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

    // Preload boss portraits for crisp map medallions
    for (const b of BOSSES) {
      const img = new Image();
      img.src = b.portrait;
      this.images.set(b.id, img);
    }

    this.resize();
  }

  public updateSave(save: SaveData): void {
    this.save = save;
    this.graphics = save.settings.graphics;
    this.resize();
  }

  public setMoveVector(mx: number, my: number): void {
    this.moveX = mx;
    this.moveY = my;
    if (Math.abs(mx) > 0.1 || Math.abs(my) > 0.1) {
      this.targetPos = null;
    }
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
    const nodes: MapNode[] = [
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
    ];

    for (const b of BOSSES) {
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

    // Bright turquoise sunlit ocean background
    const seaGrad = ctx.createLinearGradient(0, 0, 0, ch);
    seaGrad.addColorStop(0, '#0ea5e9');
    seaGrad.addColorStop(1, '#22d3ee');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 0, cw, ch);

    const { scale, ox, oy } = this.getCameraTransform(cw, ch);

    // Animated ocean ripples across the full screen (edge-to-edge on phone & PC)
    ctx.strokeStyle = 'rgba(255,255,255,0.26)';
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

    // Island base shadow & sandy beach
    ctx.fillStyle = 'rgba(14, 17, 23, 0.2)';
    ctx.beginPath();
    ctx.ellipse(WORLD_W * 0.5, WORLD_H * 0.53, 550, 278, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sand border
    ctx.fillStyle = '#fde68a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(WORLD_W * 0.49, WORLD_H * 0.5, 535, 265, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Main lush 2026 mint-emerald island terrace
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(WORLD_W * 0.49, WORLD_H * 0.49, 495, 232, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Decorative district patches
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

    // Golden boardwalk roads connecting nodes
    const nodes = this.getNodes();
    const pairs: Array<[number, number]> = [
      [0, 1], // tutorial - shop
      [0, 2], // tutorial - volt
      [1, 2], // shop - volt
      [2, 3], // volt - chrono
      [2, 4], // volt - kraken
      [3, 5], // chrono - astra
      [4, 5], // kraken - astra
    ];
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.setLineDash([20, 18]);
    for (const [a, b] of pairs) {
      ctx.beginPath();
      ctx.moveTo(nodes[a].x * WORLD_W, nodes[a].y * WORLD_H);
      ctx.lineTo(nodes[b].x * WORLD_W, nodes[b].y * WORLD_H);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Stylized palm/pine props around island
    const trees = [
      [160, 260],
      [410, 560],
      [690, 490],
      [920, 220],
      [1080, 610],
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

    // Draw nodes
    for (const n of nodes) {
      const nx = n.x * WORLD_W;
      const ny = n.y * WORLD_H;
      const isNear = this.activeNodeId === n.id;
      const bob = isNear ? Math.sin(this.anim * 7) * 5 : Math.sin(this.anim * 2.5 + nx) * 2;

      // Ground ring
      ctx.fillStyle = isNear ? '#facc15' : 'rgba(255,255,255,0.65)';
      ctx.strokeStyle = INK;
      ctx.lineWidth = isNear ? 4.5 : 3;
      ctx.beginPath();
      ctx.ellipse(nx, ny + 32, isNear ? 58 : 48, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Node medallion
      ctx.save();
      ctx.translate(nx, ny - 6 + bob);

      ctx.fillStyle = n.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, isNear ? 44 : 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const img = n.kind === 'boss' ? this.images.get(n.id) : null;
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, isNear ? 38 : 32, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, -39, -39, 78, 78);
        ctx.restore();
      } else {
        // Icon glyph for tutorial / shop
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 22px "Unbounded", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(n.kind === 'shop' ? '₽' : '★', 0, 2);
      }

      // Completion crowns
      if (n.expertCleared) {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(28, -28, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.font = '900 12px "Rubik", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('E', 28, -27);
      } else if (n.regularCleared || n.cleared) {
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(28, -28, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 12px "Rubik", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✓', 28, -27);
      }

      ctx.restore();

      // Label plate
      ctx.font = '700 14px "Rubik", sans-serif';
      const tw = ctx.measureText(n.label).width + 22;
      ctx.fillStyle = isNear ? '#111827' : '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(nx - tw / 2, ny + 44, tw, 26, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isNear ? '#ffffff' : '#111827';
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
    this.drawMapPlayer(ctx);

    ctx.restore();
  }

  private drawMapPlayer(ctx: CanvasRenderingContext2D): void {
    const moving = Math.abs(this.moveX) > 0.1 || Math.abs(this.moveY) > 0.1 || Boolean(this.targetPos);
    const bounce = moving ? Math.abs(Math.sin(this.anim * 14)) * 7 : Math.sin(this.anim * 3) * 2;
    const swing = moving ? Math.sin(this.anim * 14) * 5 : 0;

    // Shadow
    ctx.fillStyle = 'rgba(14, 17, 23, 0.34)';
    ctx.beginPath();
    ctx.ellipse(this.px, this.py + 8, 19, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(this.px, this.py - bounce);
    ctx.scale(this.facing, 1);

    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;

    // Red sneakers
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(-12 - swing, -7, 13, 9, 4);
    ctx.roundRect(1 + swing, -7, 14, 9, 4);
    ctx.fill();
    ctx.stroke();

    // Dark torso & red shorts
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-10, -24, 20, 14, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-11, -15, 22, 10, 4);
    ctx.fill();
    ctx.stroke();

    // White gloved arms
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-12, -16 - swing * 0.4, 5, 0, Math.PI * 2);
    ctx.arc(12, -16 + swing * 0.4, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Side mug handle (makes it unmistakably a red mug / кружка)
    ctx.lineWidth = 8;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(-17, -40, 8.5, Math.PI * 0.52, Math.PI * 1.48);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(-17, -40, 8.5, Math.PI * 0.52, Math.PI * 1.48);
    ctx.stroke();

    // Red ceramic mug head
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-17, -55, 34, 32, [6, 6, 12, 12]);
    ctx.fill();
    ctx.stroke();

    // Cel shadow side on back of mug
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.roundRect(-15, -51, 9, 25, [3, 0, 0, 9]);
    ctx.fill();

    // Gloss highlight
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.roundRect(-5, -49, 4, 15, 2);
    ctx.fill();

    // Cream foam rim at top of mug
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.roundRect(-18, -58, 36, 8, 4);
    ctx.fill();
    ctx.stroke();

    // Striped red/white bendy straw
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-2, -57);
    ctx.lineTo(-7, -69);
    ctx.lineTo(6, -73);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Big classic white cartoon eyes
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(3, -39, 5.2, 7.2, 0, 0, Math.PI * 2);
    ctx.ellipse(12, -39, 4.8, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pupils
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(4.8, -38.5, 2.3, 0, Math.PI * 2);
    ctx.arc(13.2, -38.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
