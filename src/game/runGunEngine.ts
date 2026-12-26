import { arcadeAudio } from './audio';
import { getWeapon } from './catalog';
import {
  BattleHudSnapshot,
  BattleResult,
  CharmId,
  Difficulty,
  Grade,
  GraphicsQuality,
  InputState,
  StageId,
  WeaponId,
} from './types';

export interface RunGunOptions {
  stageId: StageId;
  difficulty: Difficulty;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId | null;
  equippedCharm: CharmId | null;
  graphics: GraphicsQuality;
  autoFire: boolean;
  onHudUpdate: (snap: BattleHudSnapshot) => void;
  onFinish: (result: BattleResult) => void;
}

interface RgPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RgEnemy {
  id: number;
  kind: 'acorn' | 'flower' | 'bee' | 'mushroom';
  x: number;
  y: number;
  baseY: number;
  minX: number;
  maxX: number;
  vx: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlash: number;
  shootCd: number;
  anim: number;
  facing: number;
}

interface RgBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  radius: number;
  color: string;
  life: number;
  weapon: WeaponId;
  homing?: boolean;
  gravity?: number;
  turnTimer?: number;
  pierce?: boolean;
}

interface RgHazard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  parryable: boolean;
  color: string;
  life: number;
  isOrb?: boolean;
  baseY?: number;
  phase?: number;
  parried?: boolean;
}

interface RgCoin {
  id: number;
  x: number;
  y: number;
  collected: boolean;
  bob: number;
}

interface RgParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

const VIEW_W = 1280;
const VIEW_H = 720;
const WORLD_W = 3680;
const FINISH_X = 3420;
const GROUND_Y = 596;
const GRAVITY = 1950;
const INK = '#0e1117';

export class RunGunEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: RunGunOptions;

  private rafId: number | null = null;
  private lastTs = 0;
  private paused = false;
  private finished = false;
  private hudTimer = 0;
  private worldTime = 0;
  private runTime = 0;
  private readyBannerTimer = 1.6;
  private finishHoldTimer = 0;
  private won = false;
  private hitStop = 0;
  private shakeMag = 0;

  // Player state
  private px = 140;
  private py = GROUND_Y - 58;
  private pvx = 0;
  private pvy = 0;
  private facing = 1;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpsUsed = 0;
  private hp = 3;
  private maxHp = 3;
  private invulnTimer = 0;
  private damageTaken = 0;
  private exCharge = 0;
  private exUsed = 0;
  private parries = 0;
  private dashTimer = 0;
  private dashCd = 0;
  private dashDir = 1;
  private shootCd = 0;
  private chargeTime = 0;
  private ducking = false;
  private walkAnim = 0;
  private activeWeapon: WeaponId;
  private secondaryWeapon: WeaponId | null;

  // Camera
  private camX = 0;

  // Pacifist tracking
  private enemiesHit = 0;
  private enemiesKilled = 0;
  private coinsCollected = 0;

  // Entities
  private platforms: RgPlatform[] = [];
  private enemies: RgEnemy[] = [];
  private coins: RgCoin[] = [];
  private bullets: RgBullet[] = [];
  private hazards: RgHazard[] = [];
  private particles: RgParticle[] = [];

  // Input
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

  private get isChalice(): boolean {
    return this.opts.equippedCharm === 'astral_cookie';
  }

  private get hasSmokeDash(): boolean {
    return this.opts.equippedCharm === 'smoke_dash';
  }

  private get hasAutoParry(): boolean {
    return this.opts.equippedCharm === 'auto_parry';
  }

  constructor(canvas: HTMLCanvasElement, opts: RunGunOptions) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.opts = opts;
    this.activeWeapon = opts.primaryWeapon;
    this.secondaryWeapon = opts.secondaryWeapon;
    this.maxHp = opts.equippedCharm === 'extra_heart' || this.isChalice ? 4 : 3;
    this.hp = this.maxHp;

    this.buildLevel();
    this.resize();
    this.emitHud();
  }

  private buildLevel(): void {
    // Elevated wooden platforms creating fun jump lines to dodge enemies peacefully (Pacifist P!)
    this.platforms = [
      { x: 420, y: 468, w: 220, h: 24 },
      { x: 740, y: 382, w: 210, h: 24 },
      { x: 1050, y: 458, w: 240, h: 24 },
      { x: 1410, y: 410, w: 260, h: 24 },
      { x: 1760, y: 472, w: 210, h: 24 },
      { x: 2040, y: 368, w: 260, h: 24 },
      { x: 2410, y: 456, w: 230, h: 24 },
      { x: 2740, y: 374, w: 250, h: 24 },
      { x: 3060, y: 452, w: 220, h: 24 },
    ];

    // 5 golden coins rewarding jumping & platforming
    this.coins = [
      { id: 1, x: 845, y: 326, collected: false, bob: 0 },
      { id: 2, x: 1540, y: 352, collected: false, bob: 1.2 },
      { id: 3, x: 2170, y: 310, collected: false, bob: 2.1 },
      { id: 4, x: 2525, y: 398, collected: false, bob: 3.3 },
      { id: 5, x: 3170, y: 396, collected: false, bob: 4.5 },
    ];

    // Patrol & flying enemies spaced with fair pacifist dodge routes
    let eid = 1;
    const addGround = (
      kind: 'acorn' | 'flower' | 'mushroom',
      x: number,
      minX: number,
      maxX: number,
      hp: number,
      vx: number
    ) => {
      this.enemies.push({
        id: eid++,
        kind,
        x,
        y: GROUND_Y - 34,
        baseY: GROUND_Y - 34,
        minX,
        maxX,
        vx,
        w: 48,
        h: 64,
        hp,
        maxHp: hp,
        alive: true,
        hitFlash: 0,
        shootCd: 1.6 + Math.random() * 1.4,
        anim: Math.random() * 6,
        facing: -1,
      });
    };
    const addBee = (x: number, y: number, minX: number, maxX: number) => {
      this.enemies.push({
        id: eid++,
        kind: 'bee',
        x,
        y,
        baseY: y,
        minX,
        maxX,
        vx: -115,
        w: 50,
        h: 44,
        hp: 75,
        maxHp: 75,
        alive: true,
        hitFlash: 0,
        shootCd: 2.2,
        anim: Math.random() * 6,
        facing: -1,
      });
    };

    addGround('acorn', 580, 440, 740, 80, -95);
    addGround('flower', 960, 820, 1140, 110, 80);
    addBee(1240, 320, 1080, 1460);
    addGround('mushroom', 1520, 1340, 1690, 95, -85);
    addGround('acorn', 1860, 1710, 2020, 85, -110);
    addBee(2160, 260, 1960, 2360);
    addGround('flower', 2330, 2180, 2490, 115, 75);
    addGround('mushroom', 2650, 2500, 2860, 100, -100);
    addBee(2920, 310, 2720, 3160);
    addGround('acorn', 3180, 3000, 3330, 90, -115);

    // Floating PINK PARRYABLE ORBS over risky sections so pacifists can stylishly chain-bounce!
    const orbSpots = [
      { x: 690, y: 315 },
      { x: 1330, y: 335 },
      { x: 1960, y: 325 },
      { x: 2660, y: 310 },
      { x: 3000, y: 345 },
    ];
    for (let i = 0; i < orbSpots.length; i++) {
      this.hazards.push({
        x: orbSpots[i].x,
        y: orbSpots[i].y,
        baseY: orbSpots[i].y,
        vx: 0,
        vy: 0,
        radius: 22,
        parryable: true,
        color: '#f472b6',
        life: 9999,
        isOrb: true,
        phase: i * 1.4,
      });
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTs) / 1000;
      this.lastTs = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      if (!this.paused) {
        this.update(dt);
      }
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    arcadeAudio.stopShootingLoop();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.opts.graphics === 'high' ? 2 : 1.5);
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p) arcadeAudio.stopShootingLoop();
    this.lastTs = performance.now();
  }

  public setGraphics(g: GraphicsQuality): void {
    this.opts.graphics = g;
    this.resize();
  }

  public setAutoFire(af: boolean): void {
    this.opts.autoFire = af;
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

  private spawnBurst(x: number, y: number, color: string, count = 10, speed = 260): void {
    const scale = this.opts.graphics === 'low' ? 0.5 : 1;
    const n = Math.max(2, Math.round(count * scale));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.75) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        size: 4 + Math.random() * 6,
        color,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
      });
    }
  }

  private update(dt: number): void {
    this.worldTime += dt;
    if (this.finished) return;

    if (this.finishHoldTimer > 0) {
      this.finishHoldTimer -= dt;
      this.updateParticles(dt);
      if (this.finishHoldTimer <= 0) {
        this.finalize(this.won);
      }
      return;
    }

    if (this.hitStop > 0) {
      this.hitStop -= dt;
      return;
    }
    this.shakeMag = Math.max(0, this.shakeMag - dt * 28);
    this.readyBannerTimer = Math.max(0, this.readyBannerTimer - dt);
    this.runTime += dt;

    // Coffee EX charm passive charge
    if (this.opts.equippedCharm === 'coffee_ex') {
      this.exCharge = Math.min(500, this.exCharge + dt * 16);
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updateHazards(dt);
    this.updateCoins(dt);
    this.updateParticles(dt);

    // Smooth forward-biased camera
    const targetCam = Math.max(0, Math.min(WORLD_W - VIEW_W, this.px - VIEW_W * 0.36));
    this.camX += (targetCam - this.camX) * Math.min(1, dt * 7);

    // Consume edge-triggered inputs
    this.input.jumpPressed = false;
    this.input.dashPressed = false;
    this.input.exPressed = false;
    this.input.swapPressed = false;

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number): void {
    const inp = this.input;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.shootCd = Math.max(0, this.shootCd - dt);

    if (inp.swapPressed && this.secondaryWeapon) {
      const tmp = this.activeWeapon;
      this.activeWeapon = this.secondaryWeapon;
      this.secondaryWeapon = tmp;
      arcadeAudio.click();
    }

    const faceThreshold = this.grounded ? 0.24 : 0.30;
    if (Math.abs(inp.moveX) > faceThreshold) {
      this.facing = inp.moveX > 0 ? 1 : -1;
    }

    // Dash / Ms. Chalice dash-parry!
    if (inp.dashPressed && this.dashCd <= 0 && this.dashTimer <= 0) {
      this.dashTimer = 0.2;
      this.dashCd = 0.55;
      this.dashDir = Math.abs(inp.moveX) > faceThreshold ? (inp.moveX > 0 ? 1 : -1) : this.facing;
      this.pvy = 0;
      arcadeAudio.dash();
      this.spawnBurst(this.px, this.py, this.isChalice ? '#f472b6' : '#e2e8f0', 8, 170);
    }

    this.ducking = this.grounded && inp.duckHeld && this.dashTimer <= 0;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.pvx = this.dashDir * 780;
      this.pvy = 0;
    } else {
      const moveSpeed = this.ducking ? 0 : 390;
      this.pvx = Math.abs(inp.moveX) > 0.12 ? inp.moveX * moveSpeed : 0;
    }

    if (this.grounded) {
      this.coyoteTimer = 0.11;
      this.jumpsUsed = 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Jump + Ms. Chalice double jump!
    if (inp.jumpPressed) {
      if (this.coyoteTimer > 0) {
        this.pvy = this.isChalice ? -720 : -790;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpsUsed = 1;
        arcadeAudio.jump();
        this.spawnBurst(this.px, this.py + 52, '#ffffff', 6, 130);
      } else if (this.isChalice && this.jumpsUsed < 2) {
        this.pvy = -590;
        this.jumpsUsed = 2;
        arcadeAudio.jump();
        this.spawnBurst(this.px, this.py + 44, '#fde047', 8, 150);
      } else {
        // Attempt midair parry (regular Cuphead)
        this.tryParry(false);
      }
    }

    // Regular auto-parry / Chalice dash-parry check
    if (this.isChalice && this.dashTimer > 0) {
      this.tryParry(true);
    } else if (!this.isChalice && this.hasAutoParry && !this.grounded && this.pvy > -180) {
      this.tryParry(false);
    }

    // Gravity
    const prevY = this.py;
    if (this.dashTimer <= 0) {
      this.pvy += GRAVITY * dt;
      if (!inp.jumpHeld && this.pvy < -320) {
        this.pvy += GRAVITY * 0.85 * dt;
      }
    }

    this.px = Math.max(36, Math.min(WORLD_W - 40, this.px + this.pvx * dt));
    this.py += this.pvy * dt;

    // Ground & one-way platforms
    this.grounded = false;
    const footPrev = prevY + 58;
    const footNow = this.py + 58;
    if (this.pvy >= 0 && !inp.duckHeld) {
      for (const p of this.platforms) {
        if (this.px >= p.x - 16 && this.px <= p.x + p.w + 16) {
          if (footPrev <= p.y + 16 && footNow >= p.y) {
            this.py = p.y - 58;
            this.pvy = 0;
            this.grounded = true;
            break;
          }
        }
      }
    }
    if (this.py >= GROUND_Y - 58) {
      this.py = GROUND_Y - 58;
      this.pvy = 0;
      this.grounded = true;
    }

    if (Math.abs(this.pvx) > 20 && this.grounded) {
      this.walkAnim += dt * 13;
    }

    // Firing weapons (note: shooting only breaks Pacifist if a bullet actually HITS an enemy!)
    const wantsShoot = inp.shootHeld || this.opts.autoFire;
    if (this.activeWeapon === 'charge') {
      arcadeAudio.stopShootingLoop();
      if (wantsShoot) {
        this.chargeTime = Math.min(0.65, this.chargeTime + dt);
      } else if (this.chargeTime > 0.14) {
        const big = this.chargeTime >= 0.55;
        this.bullets.push({
          x: this.px + this.facing * 32,
          y: this.py - (this.ducking ? -8 : 10),
          vx: this.facing * 980,
          vy: 0,
          damage: big ? 110 : 34,
          radius: big ? 20 : 9,
          color: big ? '#facc15' : '#fef08a',
          life: 1.5,
          weapon: 'charge',
        });
        this.chargeTime = 0;
        arcadeAudio.shoot();
      }
    } else {
      arcadeAudio.setShootingLoop(wantsShoot, 1.0);
      if (wantsShoot && this.shootCd <= 0) {
        this.fireWeapon(inp.moveY < -0.5);
      }
    }

    // EX shot
    if (inp.exPressed && this.exCharge >= 100) {
      this.exCharge -= 100;
      this.exUsed += 1;
      arcadeAudio.exSpecial();
      this.shakeMag = 7;
      this.bullets.push({
        x: this.px + this.facing * 36,
        y: this.py - 8,
        vx: this.facing * 760,
        vy: 0,
        damage: 145,
        radius: 24,
        color: '#fb7185',
        life: 1.6,
        weapon: this.activeWeapon,
        pierce: true,
      });
      this.spawnBurst(this.px + this.facing * 30, this.py - 8, '#facc15', 12, 260);
    }

    // Check finish banner!
    if (this.px >= FINISH_X) {
      this.won = true;
      this.finishHoldTimer = 0.85;
      arcadeAudio.victory();
      this.spawnBurst(this.px, this.py - 20, '#facc15', 28, 360);
      this.spawnBurst(this.px, this.py - 20, '#c084fc', 20, 320);
      this.emitHud();
    }
  }

  private fireWeapon(aimUp: boolean): void {
    const w = getWeapon(this.activeWeapon);
    this.shootCd = w.fireRate;
    const ox = this.px + (aimUp ? 4 : this.facing * 28);
    const oy = this.py + (this.ducking ? 12 : aimUp ? -46 : -10);
    const dx = aimUp ? 0 : this.facing;
    const dy = aimUp ? -1 : 0;

    if (w.id === 'spread') {
      const base = Math.atan2(dy, dx);
      for (const off of [-0.32, -0.16, 0, 0.16, 0.32]) {
        const a = base + off;
        this.bullets.push({
          x: ox,
          y: oy,
          vx: Math.cos(a) * 860,
          vy: Math.sin(a) * 860,
          damage: w.damage,
          radius: 7,
          color: w.color,
          life: 0.42,
          weapon: 'spread',
        });
      }
    } else if (w.id === 'chaser') {
      this.bullets.push({
        x: ox,
        y: oy,
        vx: dx * 560,
        vy: dy * 560,
        damage: w.damage,
        radius: 8,
        color: w.color,
        life: 1.5,
        weapon: 'chaser',
        homing: true,
      });
    } else if (w.id === 'lobber') {
      this.bullets.push({
        x: ox,
        y: oy,
        vx: dx * 490 + (aimUp ? this.facing * 120 : 0),
        vy: aimUp ? -860 : -520,
        damage: w.damage,
        radius: 12,
        color: w.color,
        life: 1.9,
        weapon: 'lobber',
        gravity: 1450,
      });
    } else if (w.id === 'roundabout') {
      this.bullets.push({
        x: ox,
        y: oy,
        vx: dx * 760,
        vy: dy * 760,
        damage: w.damage,
        radius: 10,
        color: w.color,
        life: 1.65,
        weapon: 'roundabout',
        turnTimer: 0.42,
      });
    } else {
      this.bullets.push({
        x: ox,
        y: oy,
        vx: dx * 980,
        vy: dy * 980,
        damage: w.damage,
        radius: 9,
        color: w.color,
        life: 1.25,
        weapon: 'peashooter',
      });
    }
  }

  private tryParry(isDashParry: boolean): boolean {
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!h.parryable) continue;
      const dist = Math.hypot(h.x - this.px, h.y - (this.py + 8));
      if (dist <= h.radius + (isDashParry ? 66 : 58)) {
        this.parries += 1;
        this.exCharge = Math.min(500, this.exCharge + 100);
        this.pvy = -660;
        this.jumpsUsed = 1;
        this.hitStop = 0.065;
        arcadeAudio.parry();
        this.spawnBurst(h.x, h.y, '#f472b6', 14, 240);
        if (h.isOrb) {
          h.parried = true;
        } else {
          this.hazards.splice(i, 1);
        }
        return true;
      }
    }
    return false;
  }

  private hurtPlayer(sourceX: number): void {
    if (this.invulnTimer > 0) return;
    if (this.hasSmokeDash && this.dashTimer > 0) return;
    this.hp = Math.max(0, this.hp - 1);
    this.damageTaken += 1;
    this.invulnTimer = 1.35;
    this.shakeMag = 10;
    this.pvy = -440;
    this.pvx = this.px < sourceX ? -240 : 240;
    arcadeAudio.playerHurt();
    this.spawnBurst(this.px, this.py, '#ef4444', 14, 240);
    if (this.hp <= 0) {
      this.won = false;
      this.finishHoldTimer = 0.7;
    }
  }

  private updateEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.anim += dt * 7;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.x += e.vx * dt;
      if (e.x <= e.minX) {
        e.x = e.minX;
        e.vx = Math.abs(e.vx);
      } else if (e.x >= e.maxX) {
        e.x = e.maxX;
        e.vx = -Math.abs(e.vx);
      }
      e.facing = e.vx >= 0 ? 1 : -1;

      if (e.kind === 'bee') {
        e.y = e.baseY + Math.sin(e.anim * 0.9) * 34;
      } else if (e.kind === 'flower' && Math.abs(e.x - this.px) < 620) {
        e.shootCd -= dt;
        if (e.shootCd <= 0) {
          e.shootCd = 2.6;
          const isPink = Math.random() < 0.35;
          const dir = this.px >= e.x ? 1 : -1;
          this.hazards.push({
            x: e.x + dir * 20,
            y: e.y - 20,
            vx: dir * 265,
            vy: -90,
            radius: 13,
            parryable: isPink,
            color: isPink ? '#f472b6' : '#a3e635',
            life: 2.8,
          });
        }
      }

      // Contact damage check
      if (
        Math.abs(this.px - e.x) < e.w * 0.48 + 20 &&
        Math.abs(this.py + 8 - e.y) < e.h * 0.46 + 34
      ) {
        this.hurtPlayer(e.x);
      }
    }
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      if (b.homing) {
        let target: RgEnemy | null = null;
        let bestD = 540;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d < bestD) {
            bestD = d;
            target = e;
          }
        }
        if (target) {
          const ang = Math.atan2(target.y - b.y, target.x - b.x);
          b.vx += (Math.cos(ang) * 620 - b.vx) * dt * 8;
          b.vy += (Math.sin(ang) * 620 - b.vy) * dt * 8;
        }
      }
      if (b.turnTimer !== undefined) {
        b.turnTimer -= dt;
        if (b.turnTimer <= 0) {
          b.vx *= -1;
          b.turnTimer = 99;
        }
      }
      if (b.gravity) {
        b.vy += b.gravity * dt;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.weapon === 'lobber' && b.y >= GROUND_Y - 8) {
        b.y = GROUND_Y - 8;
        b.vy = -440;
      }

      let remove = b.life <= 0 || b.x < this.camX - 180 || b.x > this.camX + VIEW_W + 200;
      if (!remove) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(b.x - e.x, b.y - e.y) <= b.radius + Math.max(e.w, e.h) * 0.45) {
            // ANY hit breaks Pacifist P-rank!
            this.enemiesHit += 1;
            e.hp -= b.damage;
            e.hitFlash = 0.09;
            this.exCharge = Math.min(500, this.exCharge + 4);
            this.spawnBurst(b.x, b.y, b.color, 5, 160);
            if (e.hp <= 0) {
              e.alive = false;
              this.enemiesKilled += 1;
              arcadeAudio.bossPhase();
              this.spawnBurst(e.x, e.y, '#fbbf24', 16, 260);
            }
            if (!b.pierce) {
              remove = true;
              break;
            }
          }
        }
      }
      if (remove) this.bullets.splice(i, 1);
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      if (h.isOrb) {
        h.y = (h.baseY ?? h.y) + Math.sin(this.worldTime * 3.4 + (h.phase ?? 0)) * 18;
        continue;
      }
      h.life -= dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.vy += 280 * dt;
      if (h.life <= 0 || h.y > GROUND_Y + 40) {
        this.hazards.splice(i, 1);
        continue;
      }
      if (Math.hypot(h.x - this.px, h.y - (this.py + 8)) <= h.radius + 20) {
        this.hazards.splice(i, 1);
        this.hurtPlayer(h.x);
      }
    }
  }

  private updateCoins(dt: number): void {
    for (const c of this.coins) {
      if (c.collected) continue;
      c.bob += dt * 4.5;
      if (Math.hypot(c.x - this.px, c.y + Math.sin(c.bob) * 6 - this.py) <= 44) {
        c.collected = true;
        this.coinsCollected += 1;
        arcadeAudio.buy();
        this.spawnBurst(c.x, c.y, '#facc15', 14, 210);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 520 * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private finalize(won: boolean): void {
    if (this.finished) return;
    this.finished = true;
    arcadeAudio.stopShootingLoop();
    const isPacifist = won && this.enemiesHit === 0 && this.enemiesKilled === 0;
    let grade: Grade = 'C';
    if (isPacifist) {
      grade = 'P';
    } else if (won) {
      if (this.damageTaken === 0 && this.runTime < 55) grade = 'S';
      else if (this.damageTaken <= 1) grade = 'A+';
      else if (this.damageTaken === 2) grade = 'A';
      else grade = 'B';
    }

    const progressPct = Math.round(Math.min(100, (this.px / FINISH_X) * 100));
    this.opts.onFinish({
      stageId: 'run_gun',
      difficulty: this.opts.difficulty,
      won,
      timeSec: this.runTime,
      parries: this.parries,
      damageTaken: this.damageTaken,
      maxHp: this.maxHp,
      exUsed: this.exUsed,
      bossHpPercentLeft: won ? 0 : Math.max(1, 100 - progressPct),
      grade,
      coinsEarned: this.coinsCollected,
      firstTimeClear: false,
      expertJustUnlocked: false,
      enemiesKilled: this.enemiesKilled,
      enemiesHit: this.enemiesHit,
      coinsCollected: this.coinsCollected,
      isPacifist,
    });
  }

  private emitHud(): void {
    const progress = Math.max(0, Math.min(100, (this.px / FINISH_X) * 100));
    this.opts.onHudUpdate({
      stageId: 'run_gun',
      difficulty: this.opts.difficulty,
      playerHp: this.hp,
      playerMaxHp: this.maxHp,
      exCharge: this.exCharge,
      activeWeapon: this.activeWeapon,
      secondaryWeapon: this.secondaryWeapon,
      bossName: 'Лесной забег',
      bossHp: 1,
      bossMaxHp: 1,
      bossPhase: 1,
      bossTotalPhases: 1,
      timeSec: this.runTime,
      parries: this.parries,
      runGunProgress: progress,
      runGunCoins: this.coinsCollected,
      pacifistIntact: this.enemiesHit === 0 && this.enemiesKilled === 0,
      statusBanner:
        this.readyBannerTimer > 0
          ? 'БЕГИ К ФИНИШУ!'
          : this.won && this.finishHoldTimer > 0
            ? this.enemiesHit === 0 && this.enemiesKilled === 0
              ? 'РАНГ P · ПАЦИФИСТ!'
              : 'ФИНИШ!'
            : undefined,
    });
  }

  private render(): void {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const scale = Math.min(cw / VIEW_W, ch / VIEW_H);
    const ox = (cw - VIEW_W * scale) / 2;
    const oy = (ch - VIEW_H * scale) / 2;

    // Seamless outer sky & meadow ground extension
    const bgGrad = ctx.createLinearGradient(0, 0, 0, ch);
    bgGrad.addColorStop(0, '#38bdf8');
    bgGrad.addColorStop(0.75, '#bae6fd');
    bgGrad.addColorStop(1, '#15803d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cw, ch);

    const floorPx = oy + GROUND_Y * scale;
    if (floorPx < ch) {
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, floorPx, cw, ch - floorPx);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(0, floorPx, cw, Math.max(4, 12 * scale));
    }

    ctx.save();
    const sx = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const sy = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    ctx.translate(ox + sx * scale, oy + sy * scale);
    ctx.scale(scale, scale);

    this.drawForestBackdrop(ctx);

    ctx.save();
    ctx.translate(-this.camX, 0);

    // Platforms
    for (const p of this.platforms) {
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.roundRect(p.x - 4, p.y - 6, p.w + 8, 12, 6);
      ctx.fill();
      ctx.stroke();
    }

    // Finish Flag Gate!
    this.drawFinishGate(ctx);

    // Coins
    for (const c of this.coins) {
      if (c.collected) continue;
      const cy = c.y + Math.sin(c.bob) * 6;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(c.x, cy, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c.x, cy, 11, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      this.drawEnemy(ctx, e);
    }

    // Hazards & Pink Parry Orbs
    for (const h of this.hazards) {
      ctx.fillStyle = h.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (h.parryable) {
        ctx.fillStyle = '#fbcfe8';
        ctx.beginPath();
        ctx.arc(h.x - 5, h.y - 6, h.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player
    this.drawPlayer(ctx);

    // Bullets
    for (const b of this.bullets) {
      ctx.fillStyle = b.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Particles
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
    ctx.restore();
  }

  private drawForestBackdrop(ctx: CanvasRenderingContext2D): void {
    // Sun
    ctx.fillStyle = 'rgba(254, 240, 138, 0.8)';
    ctx.beginPath();
    ctx.arc(980, 140, 68, 0, Math.PI * 2);
    ctx.fill();

    // Parallax fluffy clouds
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (let i = 0; i < 8; i++) {
      const cx = ((i * 290 - this.camX * 0.16) % (VIEW_W + 400) + (VIEW_W + 400)) % (VIEW_W + 400) - 200;
      const cy = 92 + (i % 3) * 48;
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.arc(cx + 34, cy - 12, 34, 0, Math.PI * 2);
      ctx.arc(cx + 68, cy, 38, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant forest hills
    ctx.fillStyle = '#4ade80';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-100, GROUND_Y);
    for (let x = -100; x <= VIEW_W + 200; x += 260) {
      const hx = x - ((this.camX * 0.25) % 260);
      ctx.quadraticCurveTo(hx + 130, 390 + Math.sin(x * 0.01) * 32, hx + 260, GROUND_Y - 120);
    }
    ctx.lineTo(VIEW_W + 200, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Stylized Cuphead-like pine/round trees
    for (let i = 0; i < 12; i++) {
      const tx = ((i * 210 - this.camX * 0.5) % (VIEW_W + 500) + (VIEW_W + 500)) % (VIEW_W + 500) - 250;
      ctx.fillStyle = '#78350f';
      ctx.fillRect(tx - 12, GROUND_Y - 140, 24, 140);
      ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#22c55e';
      ctx.beginPath();
      ctx.arc(tx, GROUND_Y - 165, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Meadow ground strip
    ctx.fillStyle = '#15803d';
    ctx.fillRect(-100, GROUND_Y, VIEW_W + 200, 160);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(-100, GROUND_Y - 4, VIEW_W + 200, 22);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-100, GROUND_Y);
    ctx.lineTo(VIEW_W + 200, GROUND_Y);
    ctx.stroke();
  }

  private drawFinishGate(ctx: CanvasRenderingContext2D): void {
    const gx = FINISH_X;
    // Wooden arch pole
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.fillRect(gx - 10, GROUND_Y - 260, 20, 260);
    ctx.strokeRect(gx - 10, GROUND_Y - 260, 20, 260);
    // Checkered waving finish flag
    ctx.fillStyle = '#9333ea';
    ctx.beginPath();
    ctx.moveTo(gx + 10, GROUND_Y - 252);
    ctx.lineTo(gx + 148, GROUND_Y - 222 + Math.sin(this.worldTime * 6) * 8);
    ctx.lineTo(gx + 10, GROUND_Y - 178);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = '900 22px sans-serif';
    ctx.fillText('ФИНИШ', gx + 20, GROUND_Y - 208);
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: RgEnemy): void {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.facing, 1);
    const flash = e.hitFlash > 0;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;

    if (e.kind === 'acorn') {
      // Marching grumpy acorn buddy
      ctx.fillStyle = flash ? '#ffffff' : '#d97706';
      ctx.beginPath();
      ctx.ellipse(0, 6, 22, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(0, -10, 25, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Angry eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(10, 2, 3, 0, Math.PI * 2);
      ctx.fill();
      // Running little feet
      const step = Math.sin(e.anim * 2) * 8;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-8 + step, 30, 7, 0, Math.PI * 2);
      ctx.arc(8 - step, 30, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'flower') {
      // Spitting cartoon sunflower-carnation
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(-7, 2, 14, 34);
      ctx.strokeRect(-7, 2, 14, 34);
      ctx.fillStyle = flash ? '#ffffff' : '#f43f5e';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + e.anim * 0.25;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 18, -14 + Math.sin(a) * 18, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -14, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(6, -16, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'bee') {
      // Buzzing striped wasp
      const flap = Math.sin(e.anim * 6) * 12;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(-6, -18 + flap * 0.4, 16, 9, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flash ? '#ffffff' : '#facc15';
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-10, -15, 7, 30);
      ctx.fillRect(4, -14, 6, 28);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(14, -4, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(16, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Bouncy spotted forest mushroom
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.roundRect(-14, 2, 28, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flash ? '#ffffff' : '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 4, 28, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-10, -12, 6, 0, Math.PI * 2);
      ctx.arc(10, -8, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(6, 12, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const blink = this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0;
    const smokeGhost = this.hasSmokeDash && this.dashTimer > 0;
    if (blink && !smokeGhost) return;

    ctx.save();
    ctx.translate(this.px, this.py + 58 + (this.ducking ? 12 : 0));
    if (smokeGhost) ctx.globalAlpha = 0.42;
    ctx.scale(this.facing * 1.22, 1.22 * (this.ducking ? 0.72 : 1));
    ctx.translate(0, -58);

    const bob = this.grounded && Math.abs(this.pvx) > 15 ? Math.sin(this.walkAnim) * 4 : 0;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;

    // Legs
    const legSwing = this.grounded && Math.abs(this.pvx) > 15 ? Math.sin(this.walkAnim) * 14 : 0;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, 24);
    ctx.lineTo(-9 - legSwing, 48);
    ctx.moveTo(7, 24);
    ctx.lineTo(9 + legSwing, 48);
    ctx.stroke();
    ctx.strokeStyle = this.isChalice ? '#fef08a' : '#e2e8f0';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;

    // Shoes
    ctx.fillStyle = this.isChalice ? '#f59e0b' : '#78350f';
    ctx.beginPath();
    ctx.ellipse(-6 - legSwing, 52, 13, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(12 + legSwing, 52, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Shorts / Skirt
    ctx.fillStyle = this.isChalice ? '#38bdf8' : '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-16, 12 + bob, 32, 16, 7);
    ctx.fill();
    ctx.stroke();

    // Torso shirt
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(0, 6 + bob, 14, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gloved finger-gun arm
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(24, 4 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cuphead / Ms. Chalice Head!
    ctx.fillStyle = this.isChalice ? '#fde68a' : '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(-26, -34 + bob);
    ctx.lineTo(26, -34 + bob);
    ctx.quadraticCurveTo(28, 2 + bob, 0, 2 + bob);
    ctx.quadraticCurveTo(-28, 2 + bob, -26, -34 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Straw
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-6, -34 + bob);
    ctx.lineTo(-14, -56 + bob);
    ctx.lineTo(-4, -58 + bob);
    ctx.lineTo(4, -34 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = this.isChalice ? '#f59e0b' : '#ef4444';
    ctx.fillRect(-12, -52 + bob, 11, 6);

    // Classic pie-cut cartoon eyes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(4, -18 + bob, 10, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(18, -18 + bob, 8, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(7, -18 + bob, 4, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(20, -18 + bob, 3.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Nose
    ctx.fillStyle = this.isChalice ? '#f59e0b' : '#ef4444';
    ctx.beginPath();
    ctx.arc(24, -10 + bob, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
