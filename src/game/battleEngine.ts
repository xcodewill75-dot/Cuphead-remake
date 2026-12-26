import { arcadeAudio } from './audio';
import { BOSSES, DIFFICULTY_META, getBoss, getWeapon } from './catalog';
import {
  BattleHudSnapshot,
  BattleResult,
  BossDef,
  BossId,
  CharmId,
  Difficulty,
  Grade,
  GraphicsQuality,
  InputState,
  StageId,
  WeaponId,
} from './types';

const ARENA_W = 1280;
const ARENA_H = 720;
const GROUND_Y = 610;
const PLAYER_W = 46;
const PLAYER_H = 66;
const PLAYER_SPEED = 420;
const GRAVITY = 2050;
const JUMP_VEL = -900;
const DASH_SPEED = 940;
const DASH_DURATION = 0.2;
const DASH_COOLDOWN = 0.42;
const PARRY_RADIUS = 58;
const INK = '#0e1117';

interface PlayerBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: string;
  accent: string;
  weapon: WeaponId;
  life: number;
  maxLife: number;
  bounces?: number;
  returned?: boolean;
  isEx?: boolean;
  pierce?: boolean;
  hitIds?: number;
}

interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  parryable: boolean;
  kind: 'orb' | 'note' | 'gear' | 'buoy' | 'star' | 'wave' | 'ring' | 'homing' | 'laser_warn' | 'laser_beam' | 'fist';
  life: number;
  maxLife: number;
  angle?: number;
  gravity?: number;
  bounces?: number;
  w?: number;
  h?: number;
  warnTimer?: number;
  parried?: boolean;
  isTarget?: boolean;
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

interface Afterimage {
  x: number;
  y: number;
  facing: number;
  life: number;
}

interface BattleOptions {
  stageId: StageId;
  difficulty: Difficulty;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId | null;
  equippedCharm: CharmId | null;
  graphics: GraphicsQuality;
  autoFire: boolean;
  onHudUpdate: (snapshot: BattleHudSnapshot) => void;
  onFinish: (result: BattleResult) => void;
}

export class BattleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: BattleOptions;
  private rafId: number | null = null;
  private lastTs = 0;
  private paused = false;
  private finished = false;
  private hudTimer = 0;
  private elapsed = 0;
  private hitstop = 0;
  private shakeMag = 0;
  private statusBanner = '';
  private statusBannerTimer = 0;

  // Player state
  private px = 210;
  private py = GROUND_Y;
  private pvx = 0;
  private pvy = 0;
  private facing = 1;
  private aimX = 1;
  private aimY = 0;
  private onGround = true;
  private ducking = false;
  private coyoteTimer = 0;
  private jumpBuffer = 0;
  private dashTimer = 0;
  private dashCd = 0;
  private invulnTimer = 0;
  private hp = 3;
  private maxHp = 3;
  private damageTaken = 0;
  private exCharge = 0; // 0..500
  private exUsed = 0;
  private parries = 0;
  private activeWeapon: WeaponId;
  private fireCd = 0;
  private chargeTime = 0;
  private wasCharging = false;
  private muzzleFlash = 0;
  private runCycle = 0;
  private squashX = 1;
  private squashY = 1;
  private parryFlash = 0;
  private scarfPoints: Array<{ x: number; y: number }> = [];

  // Boss state
  private bossDef: BossDef;
  private bx = 970;
  private by = 360;
  private bBaseX = 970;
  private bBaseY = 360;
  private bossHp = 1000;
  private bossMaxHp = 1000;
  private bossPhase = 1;
  private totalPhases = 3;
  private bossHitFlash = 0;
  private bossAttackTimer = 1.4;
  private bossPatternIdx = 0;
  private bossAnim = 0;
  private bossDeadTimer = 0;
  private bossDeadDuration = 2.4;

  // Tutorial state
  private tutorialStep = 0;
  private tutMoved = 0;
  private tutJumped = false;
  private tutDashed = false;
  private tutParried = false;
  private tutTargetHp = 260;

  // Entities
  private playerBullets: PlayerBullet[] = [];
  private enemyBullets: EnemyBullet[] = [];
  private particles: Particle[] = [];
  private afterimages: Afterimage[] = [];
  private platforms: Array<{ x: number; y: number; w: number }> = [];
  private bgClouds: Array<{ x: number; y: number; s: number; spd: number }> = [];

  // Input ref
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

  constructor(canvas: HTMLCanvasElement, opts: BattleOptions) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D unsupported');
    this.ctx = context;
    this.opts = opts;
    this.activeWeapon = opts.primaryWeapon;

    this.maxHp = opts.equippedCharm === 'extra_heart' ? 4 : 3;
    this.hp = this.maxHp;

    const meta = DIFFICULTY_META[opts.difficulty];
    if (opts.stageId === 'tutorial') {
      this.bossDef = {
        ...BOSSES[0],
        name: 'Дрон-тренер',
        arenaName: 'Учебная площадка',
        skyTop: '#0284c7',
        skyBottom: '#bae6fd',
        floorColor: '#1e293b',
        floorAccent: '#22c55e',
        primaryColor: '#22c55e',
        secondaryColor: '#38bdf8',
      };
      this.bossMaxHp = 260;
      this.bossHp = 260;
      this.totalPhases = 1;
      this.bx = 940;
      this.by = 430;
      this.platforms = [
        { x: 350, y: 470, w: 190 },
        { x: 640, y: 420, w: 170 },
      ];
      this.spawnTutorialParryOrb();
      this.setBanner('ОБУЧЕНИЕ', 1.5);
    } else {
      this.bossDef = getBoss(opts.stageId);
      this.totalPhases = meta.phases;
      this.bossMaxHp = Math.round(this.bossDef.baseHp * meta.hpMult);
      this.bossHp = this.bossMaxHp;
      this.bBaseX = opts.stageId === 'astra_sphinx' ? 950 : 965;
      this.bBaseY = opts.stageId === 'nitro_kraken' ? 450 : opts.stageId === 'chrono_titan' ? 410 : 330;
      this.bx = this.bBaseX;
      this.by = this.bBaseY;

      if (opts.stageId === 'volt_diva') {
        this.platforms = [
          { x: 240, y: 460, w: 185 },
          { x: 520, y: 410, w: 185 },
        ];
      } else if (opts.stageId === 'chrono_titan') {
        this.platforms = [
          { x: 180, y: 455, w: 180 },
          { x: 460, y: 390, w: 170 },
        ];
      } else if (opts.stageId === 'nitro_kraken') {
        this.platforms = [
          { x: 200, y: 465, w: 170 },
          { x: 480, y: 430, w: 180 },
        ];
      } else {
        this.platforms = [
          { x: 210, y: 460, w: 165 },
          { x: 480, y: 375, w: 165 },
          { x: 270, y: 300, w: 150 },
        ];
      }
      this.setBanner('ГОТОВЬСЯ! В БОЙ!', 1.6);
    }

    for (let i = 0; i < 6; i++) {
      this.scarfPoints.push({ x: this.px - i * 8, y: this.py - 42 });
    }
    for (let i = 0; i < 7; i++) {
      this.bgClouds.push({
        x: Math.random() * ARENA_W,
        y: 60 + Math.random() * 210,
        s: 0.65 + Math.random() * 0.85,
        spd: 14 + Math.random() * 22,
      });
    }

    this.resize();
  }

  public setInput(next: InputState): void {
    // Accumulate edge triggers so none are lost between animation frames
    this.input.moveX = next.moveX;
    this.input.moveY = next.moveY;
    this.input.jumpHeld = next.jumpHeld;
    this.input.shootHeld = next.shootHeld;
    this.input.duckHeld = next.duckHeld;
    if (next.jumpPressed) this.input.jumpPressed = true;
    if (next.dashPressed) this.input.dashPressed = true;
    if (next.exPressed) this.input.exPressed = true;
    if (next.swapPressed) this.input.swapPressed = true;
  }

  public setGraphics(q: GraphicsQuality): void {
    this.opts.graphics = q;
    this.resize();
  }

  public setAutoFire(enabled: boolean): void {
    this.opts.autoFire = enabled;
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      const rawDt = (ts - this.lastTs) / 1000;
      this.lastTs = ts;
      const dt = Math.min(rawDt, 0.04); // Clamp delta for stability on mobile tab switches

      if (!this.paused) {
        this.update(dt);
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

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const maxDpr = this.opts.graphics === 'low' ? 1 : this.opts.graphics === 'medium' ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  }

  private setBanner(text: string, duration: number): void {
    this.statusBanner = text;
    this.statusBannerTimer = duration;
  }

  private spawnTutorialParryOrb(): void {
    // Keep one active pink parry orb bouncing gently in the center
    const existing = this.enemyBullets.some((b) => b.parryable && b.isTarget);
    if (!existing) {
      this.enemyBullets.push({
        x: 610,
        y: 340,
        vx: 0,
        vy: 0,
        radius: 26,
        color: '#ff2e97',
        parryable: true,
        kind: 'orb',
        life: 999,
        maxLife: 999,
        isTarget: true,
      });
    }
  }

  private consumeEdges(): { jump: boolean; dash: boolean; ex: boolean; swap: boolean } {
    const e = {
      jump: this.input.jumpPressed,
      dash: this.input.dashPressed,
      ex: this.input.exPressed,
      swap: this.input.swapPressed,
    };
    this.input.jumpPressed = false;
    this.input.dashPressed = false;
    this.input.exPressed = false;
    this.input.swapPressed = false;
    return e;
  }

  private update(dt: number): void {
    if (this.finished) return;

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) this.statusBanner = '';
    }

    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.updateParticles(dt * 0.35);
      return;
    }

    if (this.shakeMag > 0) {
      this.shakeMag = Math.max(0, this.shakeMag - dt * 36);
    }

    // Handle victory knockout pause
    if (this.bossDeadTimer > 0) {
      this.bossDeadTimer -= dt;
      this.bossAnim += dt;
      this.elapsed += dt;
      if (Math.random() < 0.28) {
        this.spawnBurst(
          this.bx + (Math.random() - 0.5) * 140,
          this.by + (Math.random() - 0.5) * 140,
          4,
          Math.random() > 0.5 ? '#facc15' : '#e2e8f0'
        );
      }
      this.updateParticles(dt);
      if (this.bossDeadTimer <= 0) {
        this.finishBattle(true);
      }
      return;
    }

    this.elapsed += dt;
    this.bossAnim += dt;

    // Move ambient clouds
    for (const c of this.bgClouds) {
      c.x -= c.spd * dt;
      if (c.x < -160) c.x = ARENA_W + 140;
    }

    const edges = this.consumeEdges();

    // Weapon swap
    if (edges.swap && this.opts.secondaryWeapon) {
      this.activeWeapon =
        this.activeWeapon === this.opts.primaryWeapon
          ? this.opts.secondaryWeapon
          : this.opts.primaryWeapon;
      this.chargeTime = 0;
      arcadeAudio.click();
      this.spawnBurst(this.px, this.py - 34, 6, getWeapon(this.activeWeapon).color);
    }

    // Passive coffee charm EX fill
    if (this.opts.equippedCharm === 'coffee_ex') {
      this.exCharge = Math.min(500, this.exCharge + dt * 20);
    }

    this.updatePlayer(dt, edges);
    if (this.opts.stageId === 'tutorial') {
      this.updateTutorial(dt);
    } else {
      this.updateBoss(dt);
    }
    this.updatePlayerBullets(dt);
    this.updateEnemyBullets(dt);
    this.updateParticles(dt);
    this.updateScarf();

    // Throttled HUD sync (~20fps for crisp React HUD with zero lag)
    this.hudTimer += dt;
    if (this.hudTimer >= 0.05) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayer(
    dt: number,
    edges: { jump: boolean; dash: boolean; ex: boolean }
  ): void {
    const mx = Math.abs(this.input.moveX) > 0.14 ? this.input.moveX : 0;
    const my = Math.abs(this.input.moveY) > 0.14 ? this.input.moveY : 0;

    if (mx > 0.14) this.facing = 1;
    else if (mx < -0.14) this.facing = -1;

    // 8-way aim direction
    if (Math.abs(mx) > 0.15 || my < -0.25 || (!this.onGround && my > 0.35)) {
      const len = Math.hypot(mx, my);
      if (len > 0.2) {
        // Snap cleanly to 8 directions
        const ang = Math.round(Math.atan2(my, mx) / (Math.PI / 4)) * (Math.PI / 4);
        this.aimX = Math.cos(ang);
        this.aimY = Math.sin(ang);
      } else {
        this.aimX = this.facing;
        this.aimY = 0;
      }
    } else {
      this.aimX = this.facing;
      this.aimY = 0;
    }

    this.ducking = this.onGround && (this.input.duckHeld || my > 0.58) && Math.abs(mx) < 0.3;

    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.muzzleFlash > 0) this.muzzleFlash -= dt;
    if (this.parryFlash > 0) this.parryFlash -= dt;

    // Squash recovery
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 16);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 16);

    // Coyote time & jump buffer
    if (this.onGround) this.coyoteTimer = 0.1;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (edges.jump) {
      this.jumpBuffer = 0.12;
      if (!this.onGround) {
        this.tryParry(true);
      }
    } else {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    }

    // Auto-parry charm or generous airborne parry when touching pink
    if (!this.onGround && (this.opts.equippedCharm === 'auto_parry' || this.parryFlash > 0)) {
      this.tryParry(false);
    }

    // Dash
    if (edges.dash && this.dashCd <= 0 && this.dashTimer <= 0) {
      this.dashTimer = DASH_DURATION;
      this.dashCd = DASH_COOLDOWN;
      this.pvy = 0;
      this.squashX = 1.38;
      this.squashY = 0.72;
      arcadeAudio.dash();
      this.tutDashed = true;
      if (this.opts.equippedCharm === 'smoke_dash') {
        this.invulnTimer = Math.max(this.invulnTimer, DASH_DURATION + 0.05);
      }
      this.spawnBurst(this.px, this.py - 30, 8, '#38bdf8');
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.pvx = this.facing * DASH_SPEED;
      this.pvy = 0;
      this.afterimages.push({ x: this.px, y: this.py, facing: this.facing, life: 0.18 });
    } else {
      const targetVx = this.ducking ? 0 : mx * PLAYER_SPEED;
      this.pvx = targetVx;

      if (this.jumpBuffer > 0 && this.coyoteTimer > 0) {
        if (this.ducking && this.py < GROUND_Y - 10) {
          // Drop through elevated platform
          this.py += 14;
          this.onGround = false;
          this.coyoteTimer = 0;
          this.jumpBuffer = 0;
        } else {
          this.pvy = JUMP_VEL;
          this.onGround = false;
          this.coyoteTimer = 0;
          this.jumpBuffer = 0;
          this.squashX = 0.78;
          this.squashY = 1.28;
          arcadeAudio.jump();
          this.tutJumped = true;
        }
      }

      // Variable jump height cut
      if (!this.input.jumpHeld && this.pvy < -320) {
        this.pvy *= 0.85;
      }

      this.pvy += GRAVITY * dt;
    }

    const prevY = this.py;
    const prevX = this.px;
    this.px += this.pvx * dt;
    this.py += this.pvy * dt;

    if (this.opts.stageId === 'tutorial') {
      this.tutMoved += Math.abs(this.px - prevX);
    }

    // Bounds
    this.px = Math.max(46, Math.min(ARENA_W - 46, this.px));

    // One-way platforms
    let landed = false;
    if (this.pvy >= 0 && !this.input.duckHeld) {
      for (const plat of this.platforms) {
        if (
          this.px >= plat.x - 16 &&
          this.px <= plat.x + plat.w + 16 &&
          prevY <= plat.y + 8 &&
          this.py >= plat.y
        ) {
          this.py = plat.y;
          this.pvy = 0;
          landed = true;
          break;
        }
      }
    }

    if (this.py >= GROUND_Y) {
      this.py = GROUND_Y;
      this.pvy = 0;
      landed = true;
    }

    if (landed && !this.onGround) {
      this.squashX = 1.24;
      this.squashY = 0.8;
    }
    this.onGround = landed;

    if (Math.abs(this.pvx) > 20 && this.onGround) {
      this.runCycle += dt * 15;
    }

    // EX Special
    if (edges.ex && this.exCharge >= 100) {
      this.fireExSpecial();
    }

    // Shooting
    const wantShoot = this.input.shootHeld || (this.opts.autoFire && this.opts.stageId !== 'tutorial' ? true : this.input.shootHeld);
    // In tutorial also respect auto-fire once player reaches combat step
    const shouldShoot =
      this.opts.stageId === 'tutorial'
        ? this.input.shootHeld || (this.opts.autoFire && this.tutorialStep >= 4)
        : wantShoot;

    if (this.activeWeapon === 'charge') {
      if (shouldShoot) {
        this.wasCharging = true;
        this.chargeTime = Math.min(1.1, this.chargeTime + dt);
        // Auto-release after holding full charge with auto-fire enabled so mobile thumbs can unleash it effortlessly!
        if (this.opts.autoFire && this.chargeTime >= 0.95 && this.fireCd <= 0) {
          this.fireChargeShot(true);
        }
      } else if (this.wasCharging) {
        this.fireChargeShot(this.chargeTime >= 0.55);
      }
    } else if (shouldShoot && this.fireCd <= 0) {
      this.fireWeapon();
    }

    // Decay afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }
  }

  private fireChargeShot(charged: boolean): void {
    const w = getWeapon('charge');
    this.wasCharging = false;
    this.chargeTime = 0;
    this.fireCd = w.fireRate;
    const speed = charged ? 1050 : 760;
    const dmg = charged ? w.damage : 16;
    const rad = charged ? 24 : 10;
    this.muzzleFlash = charged ? 0.14 : 0.06;
    if (charged) this.shakeMag = Math.max(this.shakeMag, 6);
    arcadeAudio.shoot(charged ? 0.65 : 1.1);
    this.playerBullets.push({
      x: this.px + this.aimX * 32,
      y: this.py - (this.ducking ? 26 : 38) + this.aimY * 24,
      vx: this.aimX * speed,
      vy: this.aimY * speed,
      radius: rad,
      damage: dmg,
      color: w.color,
      accent: w.accent,
      weapon: 'charge',
      life: 1.6,
      maxLife: 1.6,
      pierce: charged,
    });
  }

  private fireWeapon(): void {
    const w = getWeapon(this.activeWeapon);
    this.fireCd = w.fireRate;
    this.muzzleFlash = 0.065;

    const sx = this.px + this.aimX * 30;
    const sy = this.py - (this.ducking ? 24 : 38) + this.aimY * 24;
    const baseAng = Math.atan2(this.aimY, this.aimX);

    switch (this.activeWeapon) {
      case 'peashooter': {
        arcadeAudio.shoot(1.0);
        this.playerBullets.push({
          x: sx,
          y: sy,
          vx: Math.cos(baseAng) * 980,
          vy: Math.sin(baseAng) * 980,
          radius: 9,
          damage: w.damage,
          color: w.color,
          accent: w.accent,
          weapon: 'peashooter',
          life: 1.4,
          maxLife: 1.4,
        });
        break;
      }
      case 'spread': {
        arcadeAudio.shoot(1.3);
        const offsets = [-0.42, -0.21, 0, 0.21, 0.42];
        for (const off of offsets) {
          this.playerBullets.push({
            x: sx,
            y: sy,
            vx: Math.cos(baseAng + off) * 860,
            vy: Math.sin(baseAng + off) * 860,
            radius: 7.5,
            damage: w.damage,
            color: w.color,
            accent: w.accent,
            weapon: 'spread',
            life: 0.36,
            maxLife: 0.36,
          });
        }
        break;
      }
      case 'chaser': {
        arcadeAudio.shoot(1.18);
        this.playerBullets.push({
          x: sx,
          y: sy,
          vx: Math.cos(baseAng) * 650,
          vy: Math.sin(baseAng) * 650,
          radius: 8,
          damage: w.damage,
          color: w.color,
          accent: w.accent,
          weapon: 'chaser',
          life: 2.2,
          maxLife: 2.2,
        });
        break;
      }
      case 'roundabout': {
        arcadeAudio.shoot(0.92);
        this.playerBullets.push({
          x: sx,
          y: sy,
          vx: Math.cos(baseAng) * 780,
          vy: Math.sin(baseAng) * 780,
          radius: 12,
          damage: w.damage,
          color: w.color,
          accent: w.accent,
          weapon: 'roundabout',
          life: 2.1,
          maxLife: 2.1,
          returned: false,
        });
        break;
      }
      case 'lobber': {
        arcadeAudio.shoot(0.75);
        this.playerBullets.push({
          x: sx,
          y: sy,
          vx: Math.cos(baseAng) * 560,
          vy: Math.min(-240, Math.sin(baseAng) * 520 - 260),
          radius: 13,
          damage: w.damage,
          color: w.color,
          accent: w.accent,
          weapon: 'lobber',
          life: 2.3,
          maxLife: 2.3,
          bounces: 2,
        });
        break;
      }
    }
  }

  private fireExSpecial(): void {
    const isSuperNova = this.exCharge >= 500;
    if (isSuperNova) {
      this.exCharge = 0;
      this.setBanner('ГИПЕР-ЛУЧ!', 1.0);
      this.shakeMag = 14;
      this.hitstop = 0.06;
      this.invulnTimer = Math.max(this.invulnTimer, 0.9);
      arcadeAudio.exSpecial();
      for (let i = -2; i <= 2; i++) {
        this.playerBullets.push({
          x: this.px + 30,
          y: this.py - 36 + i * 24,
          vx: this.facing * 1250,
          vy: i * 40,
          radius: 26,
          damage: 90,
          color: i % 2 === 0 ? '#06b6d4' : '#facc15',
          accent: '#ffffff',
          weapon: this.activeWeapon,
          life: 1.1,
          maxLife: 1.1,
          isEx: true,
          pierce: true,
        });
      }
    } else {
      this.exCharge -= 100;
      this.shakeMag = 8;
      arcadeAudio.exSpecial();
      const w = getWeapon(this.activeWeapon);
      this.playerBullets.push({
        x: this.px + this.aimX * 36,
        y: this.py - 36 + this.aimY * 24,
        vx: this.aimX * 820,
        vy: this.aimY * 820,
        radius: 28,
        damage: 86,
        color: w.color,
        accent: '#ffffff',
        weapon: this.activeWeapon,
        life: 1.6,
        maxLife: 1.6,
        isEx: true,
        pierce: true,
      });
      this.spawnBurst(this.px, this.py - 36, 12, '#facc15');
    }
    this.exUsed += 1;
    this.pvx = -this.aimX * 260;
    this.squashX = 0.72;
    this.squashY = 1.28;
  }

  private tryParry(explicitPress: boolean): boolean {
    const cx = this.px;
    const cy = this.py - 34;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      if (!b.parryable || b.parried) continue;
      const dist = Math.hypot(b.x - cx, b.y - cy);
      if (dist <= b.radius + PARRY_RADIUS + (explicitPress ? 18 : 0)) {
        b.parried = true;
        b.life = 0;
        this.pvy = JUMP_VEL * 0.92;
        this.exCharge = Math.min(500, this.exCharge + 100);
        this.parries += 1;
        this.parryFlash = 0.24;
        this.hitstop = 0.07;
        this.shakeMag = 6;
        this.tutParried = true;
        arcadeAudio.parry();
        this.spawnRing(b.x, b.y, '#ff2e97');
        this.spawnBurst(b.x, b.y, 14, '#ff2e97');
        this.enemyBullets.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  private damagePlayer(): void {
    if (this.invulnTimer > 0 || this.bossDeadTimer > 0 || this.finished) return;
    this.hp -= 1;
    this.damageTaken += 1;
    this.invulnTimer = 1.45;
    this.hitstop = 0.09;
    this.shakeMag = 12;
    this.squashX = 1.4;
    this.squashY = 0.65;
    arcadeAudio.playerHurt();
    this.spawnBurst(this.px, this.py - 34, 16, '#ff4d4f');

    if (this.hp <= 0) {
      if (this.opts.stageId === 'tutorial') {
        // In tutorial never game over — just restore HP so beginners feel safe!
        this.hp = this.maxHp;
        this.setBanner('ПОПРОБУЙ ЕЩЁ РАЗ!', 1.0);
      } else {
        this.finishBattle(false);
      }
    }
  }

  private updateTutorial(dt: number): void {
    // Gentle floating target drone
    this.bx = 930 + Math.sin(this.elapsed * 1.4) * 55;
    this.by = 415 + Math.cos(this.elapsed * 2.1) * 45;
    if (this.bossHitFlash > 0) this.bossHitFlash -= dt;

    // Keep pink orb bobbing in center
    for (const b of this.enemyBullets) {
      if (b.isTarget) {
        b.y = 330 + Math.sin(this.elapsed * 3) * 28;
      }
    }
    if (!this.tutParried) {
      this.spawnTutorialParryOrb();
    }

    if (this.tutorialStep === 0 && this.tutMoved > 140) {
      this.tutorialStep = 1;
      arcadeAudio.click();
    } else if (this.tutorialStep === 1 && this.tutJumped) {
      this.tutorialStep = 2;
      arcadeAudio.click();
    } else if (this.tutorialStep === 2 && this.tutDashed) {
      this.tutorialStep = 3;
      this.spawnTutorialParryOrb();
      arcadeAudio.click();
    } else if (this.tutorialStep === 3 && this.tutParried) {
      this.tutorialStep = 4;
      this.setBanner('ОТЛИЧНО! ТЕПЕРЬ СТРЕЛЯЙ!', 1.2);
      arcadeAudio.parry();
    } else if (this.tutorialStep === 4 && this.bossHp <= 0) {
      this.tutorialStep = 5;
      this.bossDeadDuration = 1.2;
      this.bossDeadTimer = 1.2;
      this.setBanner('ОБУЧЕНИЕ ПРОЙДЕНО!', 1.4);
      arcadeAudio.victory();
    }
  }

  private updateBoss(dt: number): void {
    const meta = DIFFICULTY_META[this.opts.difficulty];
    const speed = meta.speedMult;

    if (this.bossHitFlash > 0) this.bossHitFlash -= dt;

    // Check phase transitions
    const hpRatio = this.bossHp / this.bossMaxHp;
    const targetPhase =
      this.totalPhases === 2
        ? hpRatio <= 0.45
          ? 2
          : 1
        : hpRatio <= 0.33
          ? 3
          : hpRatio <= 0.66
            ? 2
            : 1;

    if (targetPhase > this.bossPhase) {
      this.bossPhase = targetPhase;
      this.shakeMag = 14;
      this.hitstop = 0.08;
      this.bossAttackTimer = 1.0;
      this.spawnRing(this.bx, this.by, this.bossDef.primaryColor);
      this.spawnBurst(this.bx, this.by, 24, this.bossDef.secondaryColor);
      arcadeAudio.bossPhase();
      this.setBanner(`ФАЗА ${this.bossPhase}!`, 1.1);
    }

    // Idle boss motion per character
    const sway = this.bossPhase >= 3 ? 1.5 : 1;
    if (this.opts.stageId === 'volt_diva') {
      this.bx = this.bBaseX + Math.sin(this.bossAnim * 1.4 * sway) * 55;
      this.by = this.bBaseY + Math.cos(this.bossAnim * 2.1 * sway) * 95;
    } else if (this.opts.stageId === 'chrono_titan') {
      this.bx = this.bBaseX + Math.sin(this.bossAnim * 0.8 * sway) * 35;
      this.by = this.bBaseY + Math.sin(this.bossAnim * 1.8) * 14;
    } else if (this.opts.stageId === 'nitro_kraken') {
      this.bx = this.bBaseX + Math.sin(this.bossAnim * 1.0 * sway) * 48;
      this.by = this.bBaseY + Math.sin(this.bossAnim * 1.5) * 26;
    } else {
      this.bx = this.bBaseX + Math.cos(this.bossAnim * 1.2 * sway) * 65;
      this.by = this.bBaseY + Math.sin(this.bossAnim * 2.0 * sway) * 80;
    }

    this.bossAttackTimer -= dt;
    if (this.bossAttackTimer <= 0) {
      this.launchBossAttack(speed);
    }
  }

  private launchBossAttack(speed: number): void {
    const p = this.bossPhase;
    const isExpert = this.opts.difficulty === 'expert';
    this.bossPatternIdx = (this.bossPatternIdx + 1) % 3;

    if (this.opts.stageId === 'volt_diva') {
      if (this.bossPatternIdx === 0) {
        // Sound wave fan with pink parry note
        const count = p >= 3 || isExpert ? 5 : 3;
        for (let i = 0; i < count; i++) {
          const ang = Math.PI + ((i - (count - 1) / 2) * 0.24);
          const pink = i === Math.floor(count / 2);
          this.enemyBullets.push({
            x: this.bx - 75,
            y: this.by,
            vx: Math.cos(ang) * 390 * speed,
            vy: Math.sin(ang) * 390 * speed,
            radius: pink ? 22 : 16,
            color: pink ? '#ff2e97' : '#22d3ee',
            parryable: pink,
            kind: pink ? 'note' : 'ring',
            life: 5,
            maxLife: 5,
          });
        }
        this.bossAttackTimer = (isExpert ? 1.05 : 1.55) / (p === 3 ? 1.15 : 1);
      } else if (this.bossPatternIdx === 1) {
        // Bouncing disco spheres
        const n = p >= 2 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          this.enemyBullets.push({
            x: this.bx - 60,
            y: this.by - 40,
            vx: -(300 + i * 110) * speed,
            vy: -180,
            radius: 22,
            color: i === 1 ? '#ff2e97' : '#a855f7',
            parryable: i === 1,
            kind: 'orb',
            life: 6,
            maxLife: 6,
            gravity: 780,
            bounces: 4,
          });
        }
        this.bossAttackTimer = (isExpert ? 1.2 : 1.65);
      } else {
        // Floor equalizer pulse wave
        this.enemyBullets.push({
          x: this.bx - 90,
          y: GROUND_Y - 24,
          vx: -480 * speed,
          vy: 0,
          radius: 22,
          color: '#ff2e97',
          parryable: true,
          kind: 'wave',
          life: 4,
          maxLife: 4,
        });
        if (p >= 2) {
          this.enemyBullets.push({
            x: this.bx - 90,
            y: 260 + Math.random() * 140,
            vx: -440 * speed,
            vy: 0,
            radius: 17,
            color: '#facc15',
            parryable: false,
            kind: 'orb',
            life: 4,
            maxLife: 4,
          });
        }
        this.bossAttackTimer = isExpert ? 1.0 : 1.45;
      }
    } else if (this.opts.stageId === 'chrono_titan') {
      if (this.bossPatternIdx === 0) {
        // Falling gear bombs + pink spring
        const n = p >= 3 || isExpert ? 4 : 3;
        for (let i = 0; i < n; i++) {
          const tx = 140 + i * (740 / n) + Math.random() * 90;
          const pink = i === 1;
          this.enemyBullets.push({
            x: tx,
            y: -40 - i * 60,
            vx: 0,
            vy: 330 * speed,
            radius: 22,
            color: pink ? '#ff2e97' : '#f59e0b',
            parryable: pink,
            kind: 'gear',
            life: 4.5,
            maxLife: 4.5,
            angle: 0,
          });
        }
        this.bossAttackTimer = isExpert ? 1.2 : 1.65;
      } else if (this.bossPatternIdx === 1) {
        // Rocket fist punch aimed at player height
        this.enemyBullets.push({
          x: this.bx - 110,
          y: Math.max(180, Math.min(GROUND_Y - 38, this.py - 32)),
          vx: -540 * speed,
          vy: 0,
          radius: 30,
          color: '#fb923c',
          parryable: false,
          kind: 'fist',
          life: 4,
          maxLife: 4,
        });
        if (p >= 2) {
          // Pink parryable valve above fist
          this.enemyBullets.push({
            x: this.bx - 80,
            y: GROUND_Y - 125,
            vx: -380 * speed,
            vy: 0,
            radius: 20,
            color: '#ff2e97',
            parryable: true,
            kind: 'gear',
            life: 4.5,
            maxLife: 4.5,
          });
        }
        this.bossAttackTimer = isExpert ? 1.15 : 1.6;
      } else {
        // Sweeping reactor laser warning -> beam
        const ly = p >= 3 ? this.py - 30 : GROUND_Y - 46;
        this.enemyBullets.push({
          x: 0,
          y: ly,
          vx: 0,
          vy: 0,
          radius: 22,
          w: this.bx - 90,
          h: 34,
          color: '#0ea5e9',
          parryable: false,
          kind: 'laser_warn',
          life: 1.5,
          maxLife: 1.5,
          warnTimer: 0.85,
        });
        this.bossAttackTimer = isExpert ? 1.45 : 1.95;
      }
    } else if (this.opts.stageId === 'nitro_kraken') {
      if (this.bossPatternIdx === 0) {
        // Arcing splash bombs + bouncy pink buoy
        const count = p >= 2 || isExpert ? 4 : 3;
        for (let i = 0; i < count; i++) {
          const pink = i === count - 1;
          this.enemyBullets.push({
            x: this.bx - 70,
            y: this.by - 40,
            vx: -(240 + i * 115) * speed,
            vy: -(450 + i * 55),
            radius: pink ? 24 : 18,
            color: pink ? '#ff2e97' : '#2dd4bf',
            parryable: pink,
            kind: pink ? 'buoy' : 'orb',
            life: 5,
            maxLife: 5,
            gravity: 780,
            bounces: pink ? 3 : 1,
          });
        }
        this.bossAttackTimer = isExpert ? 1.15 : 1.65;
      } else if (this.bossPatternIdx === 1) {
        // Low wave + mid bubble line
        this.enemyBullets.push({
          x: this.bx - 90,
          y: GROUND_Y - 26,
          vx: -490 * speed,
          vy: 0,
          radius: 25,
          color: '#06b6d4',
          parryable: false,
          kind: 'wave',
          life: 4,
          maxLife: 4,
        });
        this.enemyBullets.push({
          x: this.bx - 40,
          y: 340,
          vx: -340 * speed,
          vy: 0,
          radius: 22,
          color: '#ff2e97',
          parryable: true,
          kind: 'buoy',
          life: 4.5,
          maxLife: 4.5,
        });
        this.bossAttackTimer = isExpert ? 1.05 : 1.5;
      } else {
        // Neon storm rain bubbles
        const n = p >= 3 || isExpert ? 5 : 3;
        for (let i = 0; i < n; i++) {
          this.enemyBullets.push({
            x: 120 + Math.random() * 820,
            y: -30 - i * 80,
            vx: -80 * speed,
            vy: 300 * speed,
            radius: 17,
            color: i === 0 ? '#ff2e97' : '#ef4444',
            parryable: i === 0,
            kind: 'orb',
            life: 4.5,
            maxLife: 4.5,
          });
        }
        this.bossAttackTimer = isExpert ? 1.1 : 1.55;
      }
    } else {
      // Astra Sphinx — grand solar finale
      if (this.bossPatternIdx === 0) {
        // Galaxy spiral prism burst
        const n = p >= 3 || isExpert ? 8 : 6;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2 + this.bossAnim;
          const pink = i % 3 === 0;
          this.enemyBullets.push({
            x: this.bx - 20,
            y: this.by,
            vx: Math.cos(ang) * 320 * speed,
            vy: Math.sin(ang) * 320 * speed,
            radius: pink ? 20 : 15,
            color: pink ? '#ff2e97' : '#facc15',
            parryable: pink,
            kind: 'star',
            life: 5,
            maxLife: 5,
            angle: ang,
          });
        }
        this.bossAttackTimer = isExpert ? 1.05 : 1.55;
      } else if (this.bossPatternIdx === 1) {
        // Homing solar orbs
        const n = p >= 2 || isExpert ? 2 : 1;
        for (let i = 0; i < n; i++) {
          this.enemyBullets.push({
            x: this.bx - 60,
            y: this.by + (i === 0 ? -90 : 90),
            vx: -240 * speed,
            vy: (i === 0 ? -80 : 80),
            radius: 19,
            color: i === 1 ? '#ff2e97' : '#3b82f6',
            parryable: i === 1,
            kind: 'homing',
            life: 3.8,
            maxLife: 3.8,
          });
        }
        this.bossAttackTimer = isExpert ? 1.15 : 1.65;
      } else {
        // Twin vertical solar pillar telegraphs
        const slots = [this.px, Math.max(140, Math.min(820, this.px + (Math.random() > 0.5 ? 210 : -210)))];
        for (const sx of slots) {
          this.enemyBullets.push({
            x: sx - 28,
            y: 0,
            vx: 0,
            vy: 0,
            radius: 28,
            w: 56,
            h: GROUND_Y,
            color: '#facc15',
            parryable: false,
            kind: 'laser_warn',
            life: 1.45,
            maxLife: 1.45,
            warnTimer: 0.8,
          });
        }
        this.bossAttackTimer = isExpert ? 1.35 : 1.85;
      }
    }
  }

  private updatePlayerBullets(dt: number): void {
    const bossR = this.opts.stageId === 'tutorial' ? 56 : 108;

    for (let i = this.playerBullets.length - 1; i >= 0; i--) {
      const b = this.playerBullets[i];
      b.life -= dt;

      if (b.weapon === 'chaser') {
        const dx = this.bx - b.x;
        const dy = this.by - b.y;
        const ang = Math.atan2(dy, dx);
        const speed = 700;
        b.vx += (Math.cos(ang) * speed - b.vx) * Math.min(1, dt * 8);
        b.vy += (Math.sin(ang) * speed - b.vy) * Math.min(1, dt * 8);
      } else if (b.weapon === 'roundabout') {
        const elapsed = b.maxLife - b.life;
        if (elapsed > 0.42) {
          b.vx -= (this.px < this.bx ? 1 : -1) * 1900 * dt;
          b.returned = true;
        }
      } else if (b.weapon === 'lobber') {
        b.vy += 1500 * dt;
        if (b.y + b.radius >= GROUND_Y && b.vy > 0) {
          b.y = GROUND_Y - b.radius;
          if ((b.bounces ?? 0) > 0) {
            b.bounces = (b.bounces ?? 0) - 1;
            b.vy = -520;
            this.spawnBurst(b.x, GROUND_Y, 4, b.color);
          } else {
            b.life = 0;
          }
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Hit boss / target drone
      const canHit = this.opts.stageId !== 'tutorial' || this.tutorialStep >= 4;
      if (canHit && Math.hypot(b.x - this.bx, b.y - this.by) <= bossR + b.radius) {
        this.bossHp = Math.max(0, this.bossHp - b.damage);
        this.bossHitFlash = 0.08;
        if (!b.isEx) {
          this.exCharge = Math.min(500, this.exCharge + (b.weapon === 'charge' ? 14 : 3.2));
        }
        arcadeAudio.hitBoss();
        this.spawnBurst(b.x, b.y, b.isEx ? 14 : 4, b.color);

        if (!b.pierce) {
          b.life = 0;
        } else {
          // Piercing shots damage only every tick window
          b.hitIds = (b.hitIds ?? 0) + 1;
          if (b.hitIds >= 2) b.life = 0;
        }

        if (this.opts.stageId !== 'tutorial' && this.bossHp <= 0 && this.bossDeadTimer <= 0) {
          this.bossDeadDuration = 2.4;
          this.bossDeadTimer = 2.4;
          this.shakeMag = 18;
          this.hitstop = 0.14;
          this.enemyBullets = [];
          this.setBanner('НОКАУТ!', 2.3);
          arcadeAudio.knockout();
        }
      }

      if (b.life <= 0 || b.x < -120 || b.x > ARENA_W + 120 || b.y < -120 || b.y > ARENA_H + 120) {
        this.playerBullets.splice(i, 1);
      }
    }
  }

  private updateEnemyBullets(dt: number): void {
    const px = this.px;
    const py = this.py - (this.ducking ? 20 : 34);
    const pRad = 18; // Fair forgiving Cuphead hitbox

    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      if (b.isTarget) continue;

      b.life -= dt;
      if (b.kind === 'laser_warn') {
        b.warnTimer = (b.warnTimer ?? 0) - dt;
        if ((b.warnTimer ?? 0) <= 0) {
          b.kind = 'laser_beam';
          this.shakeMag = Math.max(this.shakeMag, 8);
          arcadeAudio.dash();
        }
      } else if (b.kind === 'laser_beam') {
        const w = b.w ?? 60;
        const h = b.h ?? 36;
        const rx = b.x;
        const ry = b.w && b.h && b.w > b.h ? b.y - h / 2 : b.y;
        if (px + pRad > rx && px - pRad < rx + w && py + pRad > ry && py - pRad < ry + h) {
          this.damagePlayer();
        }
      } else {
        if (b.kind === 'homing') {
          const dx = px - b.x;
          const dy = py - b.y;
          const ang = Math.atan2(dy, dx);
          const spd = 250 * DIFFICULTY_META[this.opts.difficulty].speedMult;
          b.vx += (Math.cos(ang) * spd - b.vx) * Math.min(1, dt * 2.1);
          b.vy += (Math.sin(ang) * spd - b.vy) * Math.min(1, dt * 2.1);
        }
        if (b.gravity) {
          b.vy += b.gravity * dt;
        }
        if (b.angle !== undefined && (b.kind === 'gear' || b.kind === 'star')) {
          b.angle += dt * 7;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.bounces && b.bounces > 0 && b.y + b.radius >= GROUND_Y && b.vy > 0) {
          b.y = GROUND_Y - b.radius;
          b.vy = -520;
          b.bounces -= 1;
        }

        if (Math.hypot(b.x - px, b.y - py) <= b.radius + pRad - 4) {
          // Allow forgiving auto-parry if jumping into pink orb with charm
          if (b.parryable && !this.onGround && this.opts.equippedCharm === 'auto_parry') {
            this.tryParry(false);
          } else {
            this.damagePlayer();
            if (b.kind !== 'fist' && b.kind !== 'wave') {
              b.life = 0;
            }
          }
        }
      }

      if (b.life <= 0 || b.x < -200 || b.x > ARENA_W + 200 || b.y > ARENA_H + 180) {
        this.enemyBullets.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    const cap = this.opts.graphics === 'low' ? 35 : this.opts.graphics === 'medium' ? 85 : 150;
    if (this.particles.length > cap) {
      this.particles.splice(0, this.particles.length - cap);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.ring) {
        p.size += dt * 360;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 420 * dt;
      }
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private updateScarf(): void {
    if (this.scarfPoints.length === 0) return;
    this.scarfPoints[0].x = this.px - this.facing * 6;
    this.scarfPoints[0].y = this.py - (this.ducking ? 26 : 40);
    for (let i = 1; i < this.scarfPoints.length; i++) {
      const prev = this.scarfPoints[i - 1];
      const cur = this.scarfPoints[i];
      cur.x += (prev.x - this.facing * 10 - cur.x) * 0.42;
      cur.y += (prev.y + Math.sin(this.elapsed * 11 + i) * 2.5 - cur.y) * 0.42;
    }
  }

  private spawnBurst(x: number, y: number, count: number, color: string): void {
    const mult = this.opts.graphics === 'low' ? 0.35 : this.opts.graphics === 'medium' ? 0.65 : 1;
    const actual = Math.max(2, Math.round(count * mult));
    for (let i = 0; i < actual; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 280;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: 5 + Math.random() * 7,
        color: i % 3 === 0 ? '#ffffff' : color,
        life: 0.25 + Math.random() * 0.28,
        maxLife: 0.5,
      });
    }
  }

  private spawnRing(x: number, y: number, color: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 20,
      color,
      life: 0.38,
      maxLife: 0.38,
      ring: true,
    });
  }

  private computeGrade(won: boolean): Grade {
    if (!won) return 'C';
    let score = 0;
    if (this.damageTaken === 0) score += 3;
    else if (this.damageTaken === 1) score += 2;
    else score += 1;
    if (this.parries >= 3) score += 1;
    if (this.elapsed <= 75) score += 1;
    if (this.opts.difficulty === 'expert') score += 1;
    if (score >= 5) return 'S';
    if (score === 4) return 'A+';
    if (score === 3) return 'A';
    return 'B';
  }

  private finishBattle(won: boolean): void {
    if (this.finished) return;
    this.finished = true;
    if (!won) arcadeAudio.defeat();

    const coinsEarned =
      won && this.opts.stageId === 'tutorial'
        ? 5
        : won && this.opts.stageId !== 'tutorial'
          ? this.bossDef.rewardCoins[this.opts.difficulty]
          : 0;

    this.emitHud();
    this.opts.onFinish({
      stageId: this.opts.stageId,
      difficulty: this.opts.difficulty,
      won,
      timeSec: this.elapsed,
      parries: this.parries,
      damageTaken: this.damageTaken,
      maxHp: this.maxHp,
      exUsed: this.exUsed,
      bossHpPercentLeft: Math.round((this.bossHp / this.bossMaxHp) * 100),
      grade: this.computeGrade(won),
      coinsEarned,
      firstTimeClear: false,
      expertJustUnlocked: false,
    });
  }

  private emitHud(): void {
    const tutTexts = [
      'Сдвинься влево или вправо',
      'Нажми Прыжок, чтобы перелететь барьер',
      'Нажми Рывок для быстрого уклонения',
      'Прыгни в розовую сферу — Парирование!',
      'Уничтожь дрон-тренер выстрелами и EX',
      'Отлично! Арена пройдена!',
    ];
    this.opts.onHudUpdate({
      stageId: this.opts.stageId,
      difficulty: this.opts.difficulty,
      playerHp: this.hp,
      playerMaxHp: this.maxHp,
      exCharge: this.exCharge,
      activeWeapon: this.activeWeapon,
      secondaryWeapon: this.opts.secondaryWeapon,
      bossName: this.bossDef.name,
      bossHp: this.bossHp,
      bossMaxHp: this.bossMaxHp,
      bossPhase: this.bossPhase,
      bossTotalPhases: this.totalPhases,
      timeSec: this.elapsed,
      parries: this.parries,
      tutorialStep: this.opts.stageId === 'tutorial' ? this.tutorialStep : undefined,
      tutorialText:
        this.opts.stageId === 'tutorial' ? tutTexts[Math.min(this.tutorialStep, 5)] : undefined,
      tutorialProgress:
        this.opts.stageId === 'tutorial' ? `${Math.min(this.tutorialStep + 1, 5)}/5` : undefined,
      chargeRatio: this.activeWeapon === 'charge' ? Math.min(1, this.chargeTime / 0.6) : 0,
      statusBanner: this.statusBanner,
    });
  }

  private render(): void {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    // Fit 1280x720 cleanly inside viewport with sky extension fill
    const scale = Math.min(cw / ARENA_W, ch / ARENA_H);
    const drawW = ARENA_W * scale;
    const drawH = ARENA_H * scale;
    const ox = (cw - drawW) / 2;
    const oy = (ch - drawH) / 2;

    // Fill outer sky & floor seamlessly so phone portrait and widescreen PC look edge-to-edge
    const outerGrad = ctx.createLinearGradient(0, 0, 0, ch);
    outerGrad.addColorStop(0, this.bossDef.skyTop);
    outerGrad.addColorStop(Math.max(0.1, Math.min(0.9, (oy + GROUND_Y * scale) / Math.max(1, ch))), this.bossDef.skyBottom);
    outerGrad.addColorStop(1, this.bossDef.floorColor);
    ctx.fillStyle = outerGrad;
    ctx.fillRect(0, 0, cw, ch);

    // Full-width ground extension strip behind arena floor
    const floorTopPx = oy + GROUND_Y * scale;
    if (floorTopPx < ch) {
      ctx.fillStyle = this.bossDef.floorColor;
      ctx.fillRect(0, floorTopPx, cw, ch - floorTopPx);
      ctx.fillStyle = this.bossDef.floorAccent;
      ctx.fillRect(0, floorTopPx, cw, Math.max(3, 8 * scale));
    }

    ctx.save();
    const sx = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const sy = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    ctx.translate(ox + sx * scale, oy + sy * scale);
    ctx.scale(scale, scale);

    this.drawArenaBackground(ctx);
    this.drawPlatforms(ctx);
    this.drawBoss(ctx);
    this.drawPlayerAfterimages(ctx);
    this.drawPlayer(ctx);
    this.drawPlayerBullets(ctx);
    this.drawEnemyBullets(ctx);
    this.drawParticles(ctx);

    ctx.restore();
  }

  private drawArenaBackground(ctx: CanvasRenderingContext2D): void {
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, this.bossDef.skyTop);
    sky.addColorStop(1, this.bossDef.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(-1600, -1000, ARENA_W + 3200, GROUND_Y + 1000);

    // Sun / glowing celestial disc
    const sunX = this.opts.stageId === 'astra_sphinx' ? 680 : 320;
    const sunY = this.opts.stageId === 'volt_diva' ? 250 : 170;
    ctx.fillStyle = this.opts.stageId === 'astra_sphinx' ? '#fef08a' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 92, 0, Math.PI * 2);
    ctx.fill();

    // Stylized 2026 clouds
    if (this.opts.graphics !== 'low') {
      for (const c of this.bgClouds) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.s, c.s);
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.strokeStyle = 'rgba(14,17,23,0.18)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-62, -16, 124, 34, 18);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-18, -16, 22, 0, Math.PI * 2);
        ctx.arc(14, -22, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Distinct arena skyline silhouettes
    if (this.opts.stageId === 'volt_diva') {
      // Equalizer rooftop towers
      for (let i = 0; i < 16; i++) {
        const bw = 72;
        const bx = i * 82;
        const pulse = Math.abs(Math.sin(this.bossAnim * 4 + i * 0.6)) * 90;
        const bh = 120 + (i % 3) * 45 + pulse;
        ctx.fillStyle = i % 2 === 0 ? '#1e1b4b' : '#312e81';
        ctx.fillRect(bx, GROUND_Y - bh, bw, bh);
        ctx.fillStyle = i % 3 === 0 ? '#ec4899' : '#22d3ee';
        ctx.fillRect(bx + 8, GROUND_Y - bh + 8, bw - 16, 8);
      }
    } else if (this.opts.stageId === 'chrono_titan') {
      // Turning background gears
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate(220 + i * 410, 290 + (i % 2) * 90);
        ctx.rotate(this.bossAnim * (i % 2 === 0 ? 0.35 : -0.25));
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.strokeStyle = 'rgba(14, 17, 23, 0.22)';
        ctx.lineWidth = 4;
        this.drawGearShape(ctx, 0, 0, 125 - i * 14, 10);
        ctx.restore();
      }
    } else if (this.opts.stageId === 'nitro_kraken') {
      // Layered sunlit waves behind pier
      for (let w = 0; w < 2; w++) {
        ctx.fillStyle = w === 0 ? 'rgba(20, 184, 166, 0.55)' : 'rgba(6, 182, 212, 0.72)';
        ctx.beginPath();
        ctx.moveTo(0, GROUND_Y);
        for (let x = 0; x <= ARENA_W; x += 40) {
          const y = GROUND_Y - 58 - w * 28 + Math.sin(x * 0.015 + this.bossAnim * (2.5 - w)) * 16;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(ARENA_W, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      }
    } else if (this.opts.stageId === 'astra_sphinx') {
      // Orbital golden rings
      ctx.save();
      ctx.translate(820, 260);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 290, 80, -0.18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 220, 56, 0.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ground deck
    ctx.fillStyle = this.bossDef.floorColor;
    ctx.fillRect(-1600, GROUND_Y, ARENA_W + 3200, ARENA_H + 1000);

    // Thick comic top strip
    ctx.fillStyle = this.bossDef.floorAccent;
    ctx.fillRect(-1600, GROUND_Y, ARENA_W + 3200, 14);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-1600, GROUND_Y);
    ctx.lineTo(ARENA_W + 1600, GROUND_Y);
    ctx.stroke();

    // Subtle moving deck chevrons
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = -1580; x < ARENA_W + 1580; x += 96) {
      ctx.fillRect(x, GROUND_Y + 34, 46, 12);
    }
  }

  private drawPlatforms(ctx: CanvasRenderingContext2D): void {
    for (const plat of this.platforms) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(plat.x, plat.y, plat.w, 20, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = this.bossDef.floorAccent;
      ctx.beginPath();
      ctx.roundRect(plat.x + 8, plat.y + 4, plat.w - 16, 7, 4);
      ctx.fill();
    }
  }

  private drawGearShape(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    teeth: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const ang = (i / (teeth * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.78;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
  }

  private drawPlayerAfterimages(ctx: CanvasRenderingContext2D): void {
    for (const img of this.afterimages) {
      ctx.save();
      ctx.globalAlpha = img.life * 2.2;
      ctx.fillStyle = this.opts.equippedCharm === 'smoke_dash' ? '#6366f1' : '#ef4444';
      ctx.beginPath();
      ctx.roundRect(img.x - 18, img.y - 62, 36, 58, 14);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    // Blink during invulnerability
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      return;
    }

    // Contact shadow
    const shScale = Math.max(0.35, 1 - (GROUND_Y - this.py) / 480);
    ctx.fillStyle = 'rgba(14, 17, 23, 0.32)';
    ctx.beginPath();
    ctx.ellipse(this.px, GROUND_Y + 4, 26 * shScale, 7 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flowing coral scarf behind player
    if (this.scarfPoints.length > 1) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(this.scarfPoints[0].x, this.scarfPoints[0].y);
      for (let i = 1; i < this.scarfPoints.length; i++) {
        ctx.lineTo(this.scarfPoints[i].x, this.scarfPoints[i].y);
      }
      ctx.stroke();

      ctx.strokeStyle = '#ff4d4f';
      ctx.lineWidth = 8;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(this.px, this.py);
    ctx.scale(this.facing * this.squashX, this.squashY * (this.ducking ? 0.72 : 1));

    const bob = this.onGround && Math.abs(this.pvx) > 20 ? Math.sin(this.runCycle) * 3 : 0;

    // Legs & slick sneakers
    const legSwing = this.onGround && Math.abs(this.pvx) > 20 ? Math.sin(this.runCycle) * 10 : 0;
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;

    // Red mug-head hero shoes
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(-14 - legSwing, -14, 21, 14, 7);
    ctx.fill();
    ctx.stroke();

    // Front shoe
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-3 + legSwing, -14, 23, 14, 7);
    ctx.fill();
    ctx.stroke();

    // Classic dark shirt & red shorts body
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-15, -42 + bob, 30, 22, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-16, -25 + bob, 32, 13, 6);
    ctx.fill();
    ctx.stroke();
    // Little gold button on shorts
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(6, -19 + bob, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Red mug handle on back of head (unmistakably a mug / кружка)
    ctx.lineWidth = 11;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(-22, -56 + bob, 10, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = this.parryFlash > 0 ? '#ff2e97' : '#ef4444';
    ctx.beginPath();
    ctx.arc(-22, -56 + bob, 10, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();

    // Red ceramic mug head
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.fillStyle = this.parryFlash > 0 ? '#ff2e97' : '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-22, -73 + bob, 44, 36, [7, 7, 14, 14]);
    ctx.fill();
    ctx.stroke();

    // Cel-shaded shadow side on the mug
    if (this.parryFlash <= 0) {
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.roundRect(-20, -68 + bob, 12, 29, [4, 0, 0, 10]);
      ctx.fill();
    }

    // Crisp glossy ceramic highlight
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.roundRect(-6, -66 + bob, 5, 18, 2.5);
    ctx.fill();

    // Glowing cream/gold liquid rim at top of mug
    ctx.fillStyle = this.exCharge >= 100 ? '#facc15' : '#fef3c7';
    ctx.beginPath();
    ctx.roundRect(-23, -76 + bob, 46, 9, 4.5);
    ctx.fill();
    ctx.stroke();

    // Iconic red-and-white striped bendy straw
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-4, -75 + bob);
    ctx.lineTo(-10, -90 + bob);
    ctx.lineTo(8, -96 + bob);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Big expressive white cartoon eyes
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(2, -55 + bob, 6.8, 9.2, 0, 0, Math.PI * 2);
    ctx.ellipse(14, -55 + bob, 6.2, 8.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pupils & determined brow
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(4.2, -54.5 + bob, 3, 0, Math.PI * 2);
    ctx.arc(15.6, -54.5 + bob, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-2, -66 + bob);
    ctx.lineTo(18, -63 + bob);
    ctx.stroke();

    // Blaster glove hand
    const gunCol = getWeapon(this.activeWeapon).color;
    ctx.fillStyle = gunCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(18, -32 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Charge aura
    if (this.activeWeapon === 'charge' && this.chargeTime > 0.1) {
      const r = 10 + Math.min(20, this.chargeTime * 22);
      ctx.fillStyle = this.chargeTime >= 0.55 ? '#facc15' : 'rgba(245, 158, 11, 0.55)';
      ctx.beginPath();
      ctx.arc(28, -32 + bob, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Muzzle flash
    if (this.muzzleFlash > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = gunCol;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(32, -32 + bob, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBoss(ctx: CanvasRenderingContext2D): void {
    const isKo = this.opts.stageId !== 'tutorial' && this.bossDeadTimer > 0;
    const koProg = isKo ? Math.max(0, Math.min(1, 1 - this.bossDeadTimer / Math.max(0.1, this.bossDeadDuration))) : 0;

    ctx.save();
    ctx.translate(this.bx, this.by + (isKo ? koProg * 36 : 0));
    if (isKo) {
      // Slumped exhausted wobble & heavy panting
      const sway = Math.sin(this.bossAnim * 9) * 0.065;
      const pant = Math.sin(this.bossAnim * 11) * 0.04;
      ctx.rotate(koProg * 0.2 + sway);
      ctx.scale(1 + pant, 1 - pant * 0.9);
      ctx.globalAlpha = 0.94;
    }
    const flash = !isKo && this.bossHitFlash > 0;
    const pulse = isKo ? Math.sin(this.bossAnim * 2.5) * 2 : Math.sin(this.bossAnim * 5) * 6;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;

    if (this.opts.stageId === 'tutorial') {
      // Friendly floating training drone
      ctx.fillStyle = flash ? '#ffffff' : '#22c55e';
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Target bullseye
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff4d4f';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (this.opts.stageId === 'volt_diva') {
      // Twin floating speaker wings
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * 106, Math.sin(this.bossAnim * 6 + side) * 14);
        ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
        ctx.beginPath();
        ctx.roundRect(-28, -42, 56, 84, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(0, -14, 14 + pulse * 0.3, 0, Math.PI * 2);
        ctx.arc(0, 18, 12 + pulse * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Speaker crown
      ctx.fillStyle = flash ? '#ffffff' : '#ec4899';
      ctx.beginPath();
      ctx.roundRect(-72, -108, 144, 34, 12);
      ctx.fill();
      ctx.stroke();
      // Main head/torso disc
      ctx.fillStyle = flash ? '#ffffff' : '#f472b6';
      ctx.beginPath();
      ctx.arc(0, 0, 74 + pulse * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Glowing cyber visor
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-56, -24, 92, 34, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-44, -12, 28, 10);
      ctx.fillRect(0, -12, 24, 10);
      // Grin
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(-8, 18, 22, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (this.opts.stageId === 'chrono_titan') {
      // Rotating golden gear halo
      ctx.save();
      ctx.rotate(this.bossAnim * 0.8);
      ctx.fillStyle = flash ? '#ffffff' : '#fbbf24';
      this.drawGearShape(ctx, 0, -25, 118, 12);
      ctx.restore();
      // Massive armor shoulders
      ctx.fillStyle = flash ? '#ffffff' : '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-108, -76, 216, 158, 28);
      ctx.fill();
      ctx.stroke();
      // Reactor chest core
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-10, 12, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.bossPhase === 3 ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(-10, 12, 28 + pulse * 0.5, 0, Math.PI * 2);
      ctx.fill();
      // Head dome
      ctx.fillStyle = flash ? '#ffffff' : '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(-48, -122, 96, 56, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-36, -100, 26, 12);
      ctx.fillRect(6, -100, 26, 12);
    } else if (this.opts.stageId === 'nitro_kraken') {
      // Waving tentacles
      for (let t = 0; t < 4; t++) {
        const tx = -95 + t * 52;
        const wave = Math.sin(this.bossAnim * 4 + t * 1.1) * 24;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 30;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, 34);
        ctx.quadraticCurveTo(tx + wave, 95, tx - wave * 0.7, 145);
        ctx.stroke();
        ctx.strokeStyle = flash ? '#ffffff' : t % 2 === 0 ? '#ef4444' : '#14b8a6';
        ctx.lineWidth = 20;
        ctx.stroke();
      }
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      // Mantle head
      ctx.fillStyle = flash ? '#ffffff' : '#ef4444';
      ctx.beginPath();
      ctx.ellipse(0, -14, 88, 96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Goggles visor
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-72, -36, 118, 42, 20);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2dd4bf';
      ctx.beginPath();
      ctx.roundRect(-60, -26, 40, 22, 10);
      ctx.roundRect(-10, -26, 42, 22, 10);
      ctx.fill();
      // Grin teeth
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-48, 22, 74, 22, 8);
      ctx.fill();
      ctx.stroke();
    } else {
      // Astra Sphinx
      // Wings
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.fillStyle = flash ? '#ffffff' : '#eab308';
        ctx.beginPath();
        ctx.moveTo(46, -10);
        ctx.lineTo(156, -78 + pulse);
        ctx.lineTo(138, 18);
        ctx.lineTo(54, 42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Rotating prism halo
      ctx.save();
      ctx.translate(0, -110);
      ctx.rotate(this.bossAnim * 1.4);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 7;
      ctx.strokeRect(-26, -26, 52, 52);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-26, -26, 52, 52);
      ctx.restore();
      // Cobalt body
      ctx.fillStyle = flash ? '#ffffff' : '#1d4ed8';
      ctx.beginPath();
      ctx.arc(0, 0, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Gold headdress stripes
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 62, Math.PI * 0.9, Math.PI * 2.1);
      ctx.stroke();
      // Glowing amber eyes
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(-26, -10, 14, 9, 0, 0, Math.PI * 2);
      ctx.ellipse(16, -10, 14, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Tired & injured Knockout overlay: band-aid, bruises, dizzy X-eyes, sweat drops & orbiting stars
    if (isKo) {
      // Subtle exhausted shadow wash
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.arc(0, -10, 86, 0, Math.PI * 2);
      ctx.fill();

      // Band-aid plaster on forehead/side
      ctx.save();
      ctx.translate(32, -52);
      ctx.rotate(0.42);
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(-22, -9, 44, 18, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-7, -8, 14, 16);
      ctx.restore();

      // Dizzy X-eyes
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (const ex of [-28, 16]) {
        const ey = -16;
        ctx.beginPath();
        ctx.moveTo(ex - 11, ey - 11);
        ctx.lineTo(ex + 11, ey + 11);
        ctx.moveTo(ex + 11, ey - 11);
        ctx.lineTo(ex - 11, ey + 11);
        ctx.stroke();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      for (const ex of [-28, 16]) {
        const ey = -16;
        ctx.beginPath();
        ctx.moveTo(ex - 11, ey - 11);
        ctx.lineTo(ex + 11, ey + 11);
        ctx.moveTo(ex + 11, ey - 11);
        ctx.lineTo(ex - 11, ey + 11);
        ctx.stroke();
      }

      // Tired panting open mouth wobble
      ctx.fillStyle = '#450a0a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(-6, 28, 22, 11 + Math.sin(this.bossAnim * 12) * 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tired tongue sticking slightly out
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(2, 34, 9, 6, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sweat drops
      const dropY = (this.bossAnim * 55) % 34;
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(-74, -46 + dropY, 7, 10, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Orbiting golden dizzy stars above boss head
      for (let i = 0; i < 4; i++) {
        const ang = this.bossAnim * 4.2 + (i * Math.PI) / 2;
        const sx = Math.cos(ang) * 78;
        const sy = -118 + Math.sin(ang) * 20;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(this.bossAnim * 4 + i);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        for (let p = 0; p < 5; p++) {
          const outerA = (p * Math.PI * 2) / 5 - Math.PI / 2;
          const innerA = outerA + Math.PI / 5;
          const ox = Math.cos(outerA) * 14;
          const oy = Math.sin(outerA) * 14;
          const ix = Math.cos(innerA) * 6;
          const iy = Math.sin(innerA) * 6;
          if (p === 0) ctx.moveTo(ox, oy);
          else ctx.lineTo(ox, oy);
          ctx.lineTo(ix, iy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private drawPlayerBullets(ctx: CanvasRenderingContext2D): void {
    for (const b of this.playerBullets) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = b.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = b.accent;
      ctx.beginPath();
      ctx.arc(-b.radius * 0.25, -b.radius * 0.25, b.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawEnemyBullets(ctx: CanvasRenderingContext2D): void {
    for (const b of this.enemyBullets) {
      ctx.save();
      if (b.kind === 'laser_warn') {
        const w = b.w ?? 60;
        const h = b.h ?? 36;
        const ry = w > h ? b.y - h / 2 : b.y;
        ctx.fillStyle = Math.floor(this.bossAnim * 16) % 2 === 0 ? 'rgba(255, 77, 79, 0.35)' : 'rgba(250, 204, 21, 0.28)';
        ctx.fillRect(b.x, ry, w, h);
        ctx.strokeStyle = '#ff4d4f';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 8]);
        ctx.strokeRect(b.x, ry, w, h);
        ctx.restore();
        continue;
      }
      if (b.kind === 'laser_beam') {
        const w = b.w ?? 60;
        const h = b.h ?? 36;
        const ry = w > h ? b.y - h / 2 : b.y;
        ctx.fillStyle = b.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.fillRect(b.x, ry, w, h);
        ctx.strokeRect(b.x, ry, w, h);
        ctx.fillStyle = '#ffffff';
        if (w > h) ctx.fillRect(b.x, ry + h * 0.3, w, h * 0.4);
        else ctx.fillRect(b.x + w * 0.3, ry, w * 0.4, h);
        ctx.restore();
        continue;
      }

      ctx.translate(b.x, b.y);
      if (b.angle) ctx.rotate(b.angle);

      // Highlight glowing halo on parryable pink objects!
      if (b.parryable) {
        ctx.fillStyle = 'rgba(255, 46, 151, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 11 + Math.sin(this.elapsed * 12) * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = b.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;

      if (b.kind === 'gear') {
        this.drawGearShape(ctx, 0, 0, b.radius, 8);
      } else if (b.kind === 'fist') {
        ctx.beginPath();
        ctx.roundRect(-b.radius * 1.2, -b.radius * 0.85, b.radius * 2.4, b.radius * 1.7, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(b.radius * 0.5, -b.radius * 0.6, 14, b.radius * 1.2);
      } else if (b.kind === 'star') {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const r = i % 2 === 0 ? b.radius * 1.15 : b.radius * 0.5;
          const x = Math.cos(ang) * r;
          const y = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (b.parryable) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-5, -5, b.radius * 0.34, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.ring) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 8 * alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha + 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
