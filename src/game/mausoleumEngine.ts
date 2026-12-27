import { arcadeAudio } from './audio';
import { drawMugmanCharacter } from './coopRender';
import { applyVintageFilmOverlay } from './vintageFilm';
import {
  BattleHudSnapshot,
  BattleResult,
  CharmId,
  Grade,
  GraphicsQuality,
  InputState,
  MausoleumId,
  WeaponId,
} from './types';

const ARENA_W = 1280;
const ARENA_H = 720;
const GROUND_Y = 610;
const URN_X = ARENA_W / 2;
const URN_Y = GROUND_Y - 56;
const PLAYER_SPEED = 450;
const GRAVITY = 2100;
const JUMP_VEL = -940;
const DASH_SPEED = 940;
const DASH_DURATION = 0.2;
const DASH_COOLDOWN = 0.36;
const PARRY_RADIUS = 72;
const INK = '#0e1117';

interface Ghost {
  id: number;
  x: number;
  y: number;
  baseY: number;
  side: -1 | 1;
  speed: number;
  kind: 'normal' | 'zigzag' | 'diver';
  phase: number;
  radius: number;
  alive: boolean;
  fade: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  ring?: boolean;
}

export interface MausoleumOptions {
  stageId: MausoleumId;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId | null;
  equippedCharm: CharmId | null;
  graphics: GraphicsQuality;
  onHudUpdate: (snap: BattleHudSnapshot) => void;
  onFinish: (result: BattleResult) => void;
}

export class MausoleumEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: MausoleumOptions;
  private rafId: number | null = null;
  private lastTs = 0;
  private paused = false;
  private finished = false;
  private elapsed = 0;
  private hudTimer = 0;
  private hitstop = 0;
  private shakeMag = 0;

  private levelNum: 1 | 2 | 3;
  private targetGhosts: number;
  private parriedCount = 0;
  private spawnedCount = 0;
  private spawnTimer = 0.9;
  private nextGhostId = 1;
  private urnPulse = 0;
  private urnBroken = false;
  private banner = '';
  private bannerTimer = 0;

  // Player state
  private px = URN_X - 150;
  private py = GROUND_Y;
  private pvx = 0;
  private pvy = 0;
  private facing = 1;
  private onGround = true;
  private jumpsLeft = 1;
  private dashTimer = 0;
  private dashCooldown = 0;
  private parryFlash = 0;
  private runCycle = 0;
  private squashX = 1;
  private squashY = 1;
  private blinkTimer = 1.6;
  private coyoteTimer = 0;
  private input: InputState = {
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

  private ghosts: Ghost[] = [];
  private particles: Particle[] = [];

  private get isChalice(): boolean {
    return this.opts.equippedCharm === 'astral_cookie';
  }

  constructor(canvas: HTMLCanvasElement, opts: MausoleumOptions) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.opts = opts;
    this.levelNum =
      opts.stageId === 'mausoleum_3' ? 3 : opts.stageId === 'mausoleum_2' ? 2 : 1;
    this.targetGhosts = this.levelNum === 3 ? 16 : this.levelNum === 2 ? 12 : 8;
    this.banner =
      this.levelNum === 1
        ? 'ПАРИРУЙ ПРИЗРАКОВ! → УЛЬТА I: ЛУЧ'
        : this.levelNum === 2
          ? 'ЗАЩИТИ УРНУ! → УЛЬТА II: ЩИТ'
          : 'ФИНАЛЬНЫЙ МАВЗОЛЕЙ! → УЛЬТА III';
    this.bannerTimer = 2.6;
    this.resize();
    this.emitHud();
  }

  public setInput(next: InputState): void {
    this.input = {
      ...next,
      jumpPressed: this.input.jumpPressed || next.jumpPressed,
      dashPressed: this.input.dashPressed || next.dashPressed,
      exPressed: this.input.exPressed || next.exPressed,
      swapPressed: this.input.swapPressed || next.swapPressed,
    };
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const maxDpr = this.opts.graphics === 'low' ? 1 : this.opts.graphics === 'medium' ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min((ts - this.lastTs) / 1000, 0.035);
      this.lastTs = ts;
      if (!this.paused && !this.finished) {
        if (this.hitstop > 0) {
          this.hitstop = Math.max(0, this.hitstop - dt);
        } else {
          this.update(dt);
        }
      }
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
  }

  private spawnGhost(): void {
    const side: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
    const baseY = 180 + Math.random() * 340;
    let kind: Ghost['kind'] = 'normal';
    if (this.levelNum >= 2 && Math.random() < 0.35) kind = 'zigzag';
    if (this.levelNum >= 3 && Math.random() < 0.35) kind = 'diver';
    const baseSpeed =
      this.levelNum === 1 ? 155 : this.levelNum === 2 ? 190 : 225;
    this.ghosts.push({
      id: this.nextGhostId++,
      x: side === -1 ? -40 : ARENA_W + 40,
      y: kind === 'diver' ? 95 : baseY,
      baseY: kind === 'diver' ? 110 : baseY,
      side,
      speed: baseSpeed + Math.random() * 45,
      kind,
      phase: Math.random() * Math.PI * 2,
      radius: 30,
      alive: true,
      fade: 1,
    });
    this.spawnedCount += 1;
    arcadeAudio.mausoleumGhost();
  }

  private spawnBurst(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 240;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 5 + Math.random() * 7,
        color,
        life: 0.45,
        maxLife: 0.45,
      });
    }
  }

  private tryParryGhost(): boolean {
    const cx = this.px;
    const cy = this.py - 34;
    let hitAny = false;
    for (const g of this.ghosts) {
      if (!g.alive) continue;
      if (Math.hypot(g.x - cx, g.y - cy) <= PARRY_RADIUS + g.radius * 0.45) {
        g.alive = false;
        this.parriedCount += 1;
        hitAny = true;
        this.urnPulse = 1;
        this.parryFlash = 0.25;
        this.hitstop = 0.055;
        this.shakeMag = 7;
        this.pvy = JUMP_VEL * 0.88;
        this.onGround = false;
        this.jumpsLeft = this.isChalice ? 1 : 0;
        this.squashX = 0.8;
        this.squashY = 1.24;
        arcadeAudio.parry();
        this.spawnBurst(g.x, g.y, 14, '#ff2e97');
        this.particles.push({
          x: g.x,
          y: g.y,
          vx: 0,
          vy: 0,
          size: 24,
          color: '#ff2e97',
          life: 0.28,
          maxLife: 0.28,
          ring: true,
        });
      }
    }
    if (hitAny && this.parriedCount >= this.targetGhosts) {
      this.finish(true);
    }
    return hitAny;
  }

  private finish(won: boolean): void {
    if (this.finished) return;
    this.finished = true;
    if (won) {
      arcadeAudio.mausoleumWin();
      this.spawnBurst(URN_X, URN_Y, 32, '#facc15');
    } else {
      this.urnBroken = true;
      arcadeAudio.defeat();
      this.spawnBurst(URN_X, URN_Y, 26, '#ef4444');
    }
    const grade: Grade = won ? 'S' : 'C';
    const result: BattleResult = {
      stageId: this.opts.stageId,
      difficulty: 'regular',
      won,
      timeSec: this.elapsed,
      parries: this.parriedCount,
      damageTaken: won ? 0 : 1,
      maxHp: 1,
      exUsed: 0,
      bossHpPercentLeft: Math.round(((this.targetGhosts - this.parriedCount) / this.targetGhosts) * 100),
      grade,
      coinsEarned: 0,
      firstTimeClear: false,
      expertJustUnlocked: false,
    };
    window.setTimeout(() => {
      this.opts.onFinish(result);
    }, won ? 750 : 650);
  }

  private update(dt: number): void {
    this.elapsed += dt;
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.parryFlash > 0) this.parryFlash = Math.max(0, this.parryFlash - dt);
    if (this.urnPulse > 0) this.urnPulse = Math.max(0, this.urnPulse - dt * 2.4);
    if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 32);
    this.blinkTimer -= dt;
    if (this.blinkTimer < -0.14) this.blinkTimer = 2.0 + Math.random() * 1.4;

    const inp = this.input;
    const jumpEdge = inp.jumpPressed;
    const dashEdge = inp.dashPressed;
    this.input.jumpPressed = false;
    this.input.dashPressed = false;
    this.input.exPressed = false;
    this.input.swapPressed = false;

    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (this.isChalice) this.tryParryGhost();
    }

    if (inp.moveX > 0.14) this.facing = 1;
    else if (inp.moveX < -0.14) this.facing = -1;

    if (dashEdge && this.dashCooldown <= 0) {
      this.dashTimer = DASH_DURATION;
      this.dashCooldown = DASH_COOLDOWN;
      this.pvx = this.facing * DASH_SPEED;
      this.pvy = 0;
      arcadeAudio.dash();
      this.spawnBurst(this.px, this.py - 32, 8, '#38bdf8');
      if (this.isChalice) this.tryParryGhost();
    }

    if (this.dashTimer <= 0) {
      this.pvx = Math.abs(inp.moveX) > 0.1 ? inp.moveX * PLAYER_SPEED : 0;
    }

    if (this.onGround) this.coyoteTimer = 0.11;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (jumpEdge) {
      if (this.coyoteTimer > 0) {
        this.pvy = JUMP_VEL;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpsLeft = this.isChalice ? 1 : 0;
        this.squashX = 0.78;
        this.squashY = 1.24;
        arcadeAudio.jump();
      } else {
        const didParry = this.tryParryGhost();
        if (!didParry && this.jumpsLeft > 0) {
          this.jumpsLeft -= 1;
          this.pvy = JUMP_VEL * 0.92;
          arcadeAudio.jump();
        }
      }
    }

    if (!this.onGround && (this.opts.equippedCharm === 'auto_parry' || inp.jumpHeld)) {
      this.tryParryGhost();
    }

    if (this.dashTimer <= 0) {
      this.pvy += GRAVITY * dt;
    }
    this.px = Math.max(60, Math.min(ARENA_W - 60, this.px + this.pvx * dt));
    this.py += this.pvy * dt;

    if (this.py >= GROUND_Y) {
      this.py = GROUND_Y;
      this.pvy = 0;
      this.onGround = true;
      this.jumpsLeft = this.isChalice ? 1 : 0;
    }

    if (Math.abs(this.pvx) > 25 && this.onGround) this.runCycle += dt * 13;
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);

    // Spawn ghosts up to target count
    const aliveGhosts = this.ghosts.filter((g) => g.alive).length;
    if (this.parriedCount + aliveGhosts < this.targetGhosts) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnGhost();
        const minGap = this.levelNum === 1 ? 1.25 : this.levelNum === 2 ? 0.95 : 0.72;
        this.spawnTimer = minGap + Math.random() * 0.45;
      }
    }

    // Move ghosts toward the central Urn
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      if (!g.alive) {
        g.fade -= dt * 3;
        if (g.fade <= 0) this.ghosts.splice(i, 1);
        continue;
      }
      g.phase += dt * (g.kind === 'zigzag' ? 4.2 : 2.6);
      const dx = URN_X - g.x;
      const dy = URN_Y - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) {
        g.x += (dx / dist) * g.speed * dt;
        const wave = g.kind === 'zigzag' ? Math.sin(g.phase) * 140 : Math.sin(g.phase) * 32;
        g.y += ((dy / dist) * g.speed + wave * 0.45) * dt;
      }
      if (dist <= 44) {
        this.finish(false);
        return;
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.ring) {
        p.size += dt * 190;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    this.opts.onHudUpdate({
      stageId: this.opts.stageId,
      difficulty: 'regular',
      playerHp: this.urnBroken ? 0 : 1,
      playerMaxHp: 1,
      exCharge: (this.parriedCount / this.targetGhosts) * 500,
      activeWeapon: this.opts.primaryWeapon,
      secondaryWeapon: this.opts.secondaryWeapon,
      bossName: `Мавзолей ${this.levelNum === 1 ? 'I' : this.levelNum === 2 ? 'II' : 'III'} · Призраки`,
      bossHp: Math.max(0, this.targetGhosts - this.parriedCount),
      bossMaxHp: this.targetGhosts,
      bossPhase: this.levelNum,
      bossTotalPhases: 3,
      timeSec: this.elapsed,
      parries: this.parriedCount,
      statusBanner: this.bannerTimer > 0 ? this.banner : undefined,
    });
  }

  private render(): void {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const scale = Math.min(cw / ARENA_W, ch / ARENA_H);
    const ox = (cw - ARENA_W * scale) / 2;
    const oy = (ch - ARENA_H * scale) / 2;

    // Gothic purple-indigo sky outer fill
    const bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, '#1e1b4b');
    bg.addColorStop(0.75, '#312e81');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    ctx.save();
    const sx = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const sy = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    ctx.translate(ox + sx * scale, oy + sy * scale);
    ctx.scale(scale, scale);

    // Arched Gothic stained-glass windows
    for (const wx of [240, 640, 1040]) {
      ctx.fillStyle = 'rgba(192, 132, 252, 0.16)';
      ctx.strokeStyle = '#0e1117';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(wx - 75, GROUND_Y);
      ctx.lineTo(wx - 75, 210);
      ctx.quadraticCurveTo(wx, 75, wx + 75, 210);
      ctx.lineTo(wx + 75, GROUND_Y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx, 120);
      ctx.lineTo(wx, GROUND_Y);
      ctx.moveTo(wx - 72, 310);
      ctx.lineTo(wx + 72, 310);
      ctx.stroke();
    }

    // Moonlit rays
    ctx.save();
    const ray = ctx.createRadialGradient(URN_X, URN_Y - 120, 40, URN_X, URN_Y, 440);
    ray.addColorStop(0, `rgba(250, 204, 21, ${0.26 + this.urnPulse * 0.35})`);
    ray.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = ray;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    ctx.restore();

    // Stone floor
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, GROUND_Y, ARENA_W, ARENA_H - GROUND_Y);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, GROUND_Y, ARENA_W, 18);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(ARENA_W, GROUND_Y);
    ctx.stroke();
    for (let x = 0; x < ARENA_W; x += 80) {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, GROUND_Y + 18, 80, 42);
    }

    // Golden Sacred Urn (center target to protect!)
    ctx.save();
    ctx.translate(URN_X, URN_Y + (this.urnBroken ? 16 : 0));
    const urnScale = 1 + this.urnPulse * 0.14;
    ctx.scale(urnScale, urnScale);
    if (this.urnBroken) ctx.rotate(0.28);
    // Pedestal
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.fillRect(-54, 22, 108, 34);
    ctx.strokeRect(-54, 22, 108, 34);
    // Urn body
    ctx.fillStyle = this.urnBroken ? '#94a3b8' : '#facc15';
    ctx.beginPath();
    ctx.ellipse(0, -14, 38, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = this.urnBroken ? '#64748b' : '#f59e0b';
    ctx.fillRect(-26, -64, 52, 18);
    ctx.strokeRect(-26, -64, 52, 18);
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(-12, -24, 9, 22, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Counter badge above Urn
    ctx.fillStyle = '#0e1117';
    ctx.beginPath();
    ctx.roundRect(URN_X - 66, 86, 132, 42, 12);
    ctx.fill();
    ctx.strokeStyle = '#ff2e97';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 20px "Unbounded", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${this.parriedCount} / ${this.targetGhosts}`, URN_X, 108);

    // Draw player (uses Cuphead renderer)
    drawMugmanCharacter({
      ctx,
      x: this.px,
      y: this.py,
      facing: this.facing,
      squashX: this.squashX,
      squashY: this.squashY,
      ducking: false,
      onGround: this.onGround,
      pvx: this.pvx,
      pvy: this.pvy,
      isDashing: this.dashTimer > 0,
      isSmokeDash: this.dashTimer > 0 && this.opts.equippedCharm === 'smoke_dash',
      hurtRecoil: 0,
      shootRecoil: 0,
      muzzleFlash: 0,
      parryFlash: this.parryFlash,
      exCharge: (this.parriedCount / this.targetGhosts) * 500,
      runCycle: this.runCycle,
      elapsed: this.elapsed,
      blinking: this.blinkTimer < 0 && this.parryFlash <= 0,
      weaponColor: '#ff2e97',
      isMugman: false,
      isChalice: this.isChalice,
      invulnFlash: false,
    });

    // Draw pink parryable ghosts!
    for (const g of this.ghosts) {
      ctx.save();
      ctx.translate(g.x, g.y);
      if (g.x > URN_X) ctx.scale(-1, 1);
      ctx.globalAlpha = g.alive ? 0.92 : g.fade;

      // Glow aura
      ctx.fillStyle = 'rgba(255, 46, 151, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, g.radius + 14 + Math.sin(this.elapsed * 8 + g.phase) * 4, 0, Math.PI * 2);
      ctx.fill();

      // Ghost sheet silhouette
      ctx.fillStyle = '#ff69b4';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, -8, g.radius, Math.PI, 0);
      ctx.lineTo(g.radius, 22);
      ctx.quadraticCurveTo(g.radius * 0.5, 8, 0, 24);
      ctx.quadraticCurveTo(-g.radius * 0.5, 8, -g.radius, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Highlight
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.ellipse(-9, -16, 8, 13, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Eyes
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(8, -10, 5.5, 0, Math.PI * 2);
      ctx.arc(21, -8, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(9, -12, 2, 0, Math.PI * 2);
      ctx.arc(22, -10, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // "PARRY" hint badge on first 2 ghosts
      if (this.parriedCount < 2 && g.alive) {
        ctx.scale(g.x > URN_X ? -1 : 1, 1);
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 13px "Rubik", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ПРЫЖОК!', 0, -48);
      }

      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.ring) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 6 * a;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();

    applyVintageFilmOverlay(ctx, cw, ch, this.elapsed, {
      vignette: 0.56,
      filmGate: true,
      artifacts: this.opts.graphics !== 'low',
    });
  }
}
