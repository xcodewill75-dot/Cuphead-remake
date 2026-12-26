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
  kind: 'orb' | 'note' | 'gear' | 'buoy' | 'star' | 'wave' | 'ring' | 'homing' | 'laser_warn' | 'laser_beam' | 'fist' | 'flame' | 'ember_orb' | 'feather' | 'mine' | 'parachute';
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
  splitting?: boolean;
  hp?: number;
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
  smoke?: boolean;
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
  private airJumpsLeft = 0;
  private isPlane = false;
  private isChalice = false;
  private planeTilt = 0;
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
  private platforms: Array<{
    x: number;
    y: number;
    w: number;
    baseX?: number;
    baseY?: number;
    ampX?: number;
    ampY?: number;
    spd?: number;
    phase?: number;
    prevX?: number;
  }> = [];
  private bgClouds: Array<{ x: number; y: number; s: number; spd: number }> = [];
  private dustTimer = 0;
  private blinkTimer = 2.6;
  private hurtRecoil = 0;
  private shootRecoil = 0;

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

    this.isPlane = opts.stageId === 'sky_baron';
    this.isChalice = opts.equippedCharm === 'astral_cookie';
    this.maxHp = opts.equippedCharm === 'extra_heart' || this.isChalice ? 4 : 3;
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
      this.bBaseX =
        opts.stageId === 'metal_dragon'
          ? 990
          : opts.stageId === 'astra_sphinx' || opts.stageId === 'cyber_queen'
            ? 950
            : 965;
      this.bBaseY =
        opts.stageId === 'metal_dragon'
          ? 345
          : opts.stageId === 'nitro_kraken'
            ? 450
            : opts.stageId === 'chrono_titan' || opts.stageId === 'magma_golem'
              ? 410
              : 330;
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
      } else if (opts.stageId === 'neon_clown') {
        this.platforms = [
          { x: 190, y: 455, w: 175 },
          { x: 495, y: 395, w: 185 },
        ];
      } else if (opts.stageId === 'magma_golem') {
        this.platforms = [
          { x: 170, y: 460, w: 175 },
          { x: 440, y: 375, w: 170 },
          { x: 640, y: 465, w: 145 },
        ];
      } else if (opts.stageId === 'vortex_bird') {
        this.platforms = [
          { x: 170, y: 465, w: 165, baseX: 170, baseY: 465, ampY: 16, spd: 1.8, phase: 0 },
          { x: 430, y: 375, w: 175, baseX: 430, baseY: 375, ampY: 20, spd: 1.5, phase: 1.8 },
          { x: 660, y: 445, w: 150, baseX: 660, baseY: 445, ampY: 14, spd: 2.0, phase: 3.1 },
        ];
      } else if (opts.stageId === 'cyber_queen') {
        this.platforms = [
          { x: 210, y: 455, w: 165 },
          { x: 465, y: 370, w: 170 },
          { x: 250, y: 295, w: 145 },
        ];
      } else if (opts.stageId === 'metal_dragon') {
        // Floating steel tower lifts inspired by Cuphead's Island 2 dragon fight!
        this.platforms = [
          { x: 150, y: 465, w: 175, baseX: 150, baseY: 465, ampX: 42, ampY: 14, spd: 1.25, phase: 0 },
          { x: 380, y: 365, w: 170, baseX: 380, baseY: 365, ampX: 52, ampY: 18, spd: 1.1, phase: 2.1 },
          { x: 600, y: 450, w: 165, baseX: 600, baseY: 450, ampX: 40, ampY: 16, spd: 1.35, phase: 4.2 },
          { x: 240, y: 280, w: 155, baseX: 240, baseY: 280, ampX: 45, ampY: 12, spd: 1.0, phase: 1.1 },
        ];
      } else if (opts.stageId === 'sky_baron') {
        this.px = 230;
        this.py = 360;
        this.onGround = false;
        this.bBaseX = 960;
        this.bBaseY = 340;
        this.bx = this.bBaseX;
        this.by = this.bBaseY;
        this.platforms = [];
      } else {
        this.platforms = [
          { x: 210, y: 460, w: 165 },
          { x: 480, y: 375, w: 165 },
          { x: 270, y: 300, w: 150 },
        ];
      }
      this.setBanner(
        opts.stageId === 'metal_dragon'
          ? 'ФИНАЛЬНЫЙ БОСС!'
          : opts.stageId === 'sky_baron'
            ? 'ВОЗДУШНЫЙ БОЙ!'
            : 'ГОТОВЬСЯ! В БОЙ!',
        1.7
      );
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

    // Move drifting platforms (e.g., Metal Dragon steel tower lifts & Vortex Bird ledges)
    for (const plat of this.platforms) {
      plat.prevX = plat.x;
      if (plat.baseX !== undefined && plat.ampX) {
        plat.x = plat.baseX + Math.sin(this.elapsed * (plat.spd ?? 1) + (plat.phase ?? 0)) * plat.ampX;
      }
      if (plat.baseY !== undefined && plat.ampY) {
        plat.y = plat.baseY + Math.cos(this.elapsed * (plat.spd ?? 1) + (plat.phase ?? 0)) * plat.ampY;
      }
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

    if (this.isPlane) {
      // Airplane boss free 2D flight mode
      this.facing = 1;
      this.aimX = 1;
      this.aimY = 0;
      this.ducking = false;
      this.onGround = false;

      if (this.dashCd > 0) this.dashCd -= dt;
      if (this.invulnTimer > 0) this.invulnTimer -= dt;
      if (this.fireCd > 0) this.fireCd -= dt;
      if (this.muzzleFlash > 0) this.muzzleFlash -= dt;
      if (this.parryFlash > 0) this.parryFlash -= dt;
      if (this.hurtRecoil > 0) this.hurtRecoil = Math.max(0, this.hurtRecoil - dt * 4);
      if (this.shootRecoil > 0) this.shootRecoil = Math.max(0, this.shootRecoil - dt * 8);
      this.blinkTimer -= dt;
      if (this.blinkTimer < -0.14) this.blinkTimer = 2.4 + Math.random() * 2.2;

      if (edges.jump && !this.isChalice) {
        this.tryParry(true);
      }

      if (edges.dash && this.dashCd <= 0 && this.dashTimer <= 0) {
        this.dashTimer = DASH_DURATION;
        this.dashCd = DASH_COOLDOWN * 0.9;
        arcadeAudio.dash();
        if (this.isChalice) {
          this.parryFlash = 0.28;
          this.tryParry(true);
          this.spawnBurst(this.px, this.py, 10, '#ff2e97');
        } else if (this.opts.equippedCharm === 'smoke_dash') {
          this.invulnTimer = Math.max(this.invulnTimer, DASH_DURATION + 0.1);
          this.spawnSmokePuff(this.px, this.py, 8);
        } else {
          this.spawnBurst(this.px, this.py, 8, '#38bdf8');
        }
      }

      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        const dirLen = Math.hypot(mx, my);
        const dx = dirLen > 0.2 ? mx / dirLen : 1;
        const dy = dirLen > 0.2 ? my / dirLen : 0;
        this.pvx = dx * 860;
        this.pvy = dy * 640;
        this.afterimages.push({
          x: this.px,
          y: this.py + 34,
          facing: 1,
          life: 0.18,
          smoke: this.opts.equippedCharm === 'smoke_dash',
        });
        if (this.isChalice) {
          this.tryParry(true);
        }
        if (this.opts.equippedCharm === 'smoke_dash') {
          this.invulnTimer = Math.max(this.invulnTimer, 0.06);
        }
      } else {
        this.pvx = mx * 490;
        this.pvy = my * 460;
      }

      this.px = Math.max(66, Math.min(ARENA_W - 210, this.px + this.pvx * dt));
      this.py = Math.max(70, Math.min(ARENA_H - 72, this.py + this.pvy * dt));
      this.planeTilt += (Math.max(-0.34, Math.min(0.34, this.pvy / 1100)) - this.planeTilt) * Math.min(1, dt * 14);

      if (this.opts.equippedCharm === 'auto_parry') {
        this.tryParry(false);
      }

      // Plane EX rocket
      if (edges.ex && this.exCharge >= 100) {
        this.fireExSpecial();
      }

      // Rapid plane nose cannon
      const shouldShoot = this.input.shootHeld || this.opts.autoFire;
      if (shouldShoot && this.fireCd <= 0) {
        this.fireCd = 0.095;
        this.muzzleFlash = 0.05;
        this.shootRecoil = 1;
        arcadeAudio.shoot(1.12);
        const w = getWeapon(this.activeWeapon);
        const col = this.isChalice ? '#fbbf24' : w.color;
        for (const oy of [-9, 9]) {
          this.playerBullets.push({
            x: this.px + 48,
            y: this.py + oy,
            vx: 1180,
            vy: oy * 0.4,
            radius: 7.5,
            damage: 11.5,
            color: col,
            accent: '#ffffff',
            weapon: 'peashooter',
            life: 1.2,
            maxLife: 1.2,
          });
        }
      }

      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }
      return;
    }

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
    if (this.hurtRecoil > 0) this.hurtRecoil = Math.max(0, this.hurtRecoil - dt * 4);
    if (this.shootRecoil > 0) this.shootRecoil = Math.max(0, this.shootRecoil - dt * 8);
    this.blinkTimer -= dt;
    if (this.blinkTimer < -0.14) this.blinkTimer = 2.4 + Math.random() * 2.2;

    // Squash recovery
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 16);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 16);

    // Coyote time & jump buffer
    if (this.onGround) {
      this.coyoteTimer = 0.1;
      this.airJumpsLeft = this.isChalice ? 1 : 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (edges.jump) {
      this.jumpBuffer = 0.12;
      if (!this.onGround) {
        if (this.isChalice) {
          // Astral Cookie Double Jump! (First jump -780, second jump -640 -> higher combined apex than hero's -900!)
          if (this.coyoteTimer <= 0 && this.airJumpsLeft > 0) {
            this.airJumpsLeft -= 1;
            this.pvy = -640;
            this.jumpBuffer = 0;
            this.squashX = 0.72;
            this.squashY = 1.32;
            arcadeAudio.jump();
            this.spawnRing(this.px, this.py - 16, '#fbbf24');
            this.spawnBurst(this.px, this.py - 12, 8, '#fef08a');
            this.tutJumped = true;
          }
        } else {
          this.tryParry(true);
        }
      }
    } else {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    }

    // Auto-parry charm or generous airborne parry when touching pink
    if (!this.onGround && (this.opts.equippedCharm === 'auto_parry' || (!this.isChalice && this.parryFlash > 0))) {
      this.tryParry(false);
    }

    // Dash (triggers Parry-Dash for Astral Cookie heroine!)
    if (edges.dash && this.dashCd <= 0 && this.dashTimer <= 0) {
      this.dashTimer = DASH_DURATION;
      this.dashCd = DASH_COOLDOWN;
      this.pvy = 0;
      this.squashX = 1.38;
      this.squashY = 0.72;
      arcadeAudio.dash();
      this.tutDashed = true;
      if (this.isChalice) {
        this.parryFlash = 0.28;
        this.tryParry(true);
        this.spawnBurst(this.px, this.py - 32, 10, '#ff2e97');
      } else if (this.opts.equippedCharm === 'smoke_dash') {
        this.invulnTimer = Math.max(this.invulnTimer, DASH_DURATION + 0.08);
        this.spawnSmokePuff(this.px, this.py - 34, 8);
      } else {
        this.spawnBurst(this.px, this.py - 30, 8, '#38bdf8');
      }
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.pvx = this.facing * DASH_SPEED;
      this.pvy = 0;
      const isSmoke = this.opts.equippedCharm === 'smoke_dash';
      this.afterimages.push({ x: this.px, y: this.py, facing: this.facing, life: 0.2, smoke: isSmoke });
      if (this.isChalice) {
        this.tryParry(true);
      }
      if (isSmoke) {
        this.invulnTimer = Math.max(this.invulnTimer, 0.06);
        this.spawnSmokePuff(this.px - this.facing * 10, this.py - 32 + (Math.random() - 0.5) * 28, 2);
      }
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
          // Astral Cookie first jump slightly smaller (-780 vs -900); double jump carries higher!
          this.pvy = this.isChalice ? -780 : JUMP_VEL;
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

    // One-way platforms (including moving platforms)
    let landed = false;
    if (this.pvy >= 0 && !this.input.duckHeld) {
      for (const plat of this.platforms) {
        if (
          this.px >= plat.x - 16 &&
          this.px <= plat.x + plat.w + 16 &&
          prevY <= plat.y + 18 &&
          this.py >= plat.y - 4
        ) {
          this.py = plat.y;
          this.pvy = 0;
          if (plat.prevX !== undefined) {
            this.px = Math.max(46, Math.min(ARENA_W - 46, this.px + (plat.x - plat.prevX)));
          }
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
      this.spawnSmokePuff(this.px, this.py - 4, 3);
    }
    this.onGround = landed;

    if (Math.abs(this.pvx) > 20 && this.onGround) {
      this.runCycle += dt * 15.5;
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.16;
        this.particles.push({
          x: this.px - this.facing * 12,
          y: this.py - 4,
          vx: -this.facing * (40 + Math.random() * 50),
          vy: -25 - Math.random() * 35,
          size: 5 + Math.random() * 4,
          color: '#e2e8f0',
          life: 0.28,
          maxLife: 0.28,
        });
      }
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
    this.shootRecoil = 1;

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
    const exBaseY = this.isPlane ? this.py : this.py - 36;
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
          y: exBaseY + i * 24,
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
        y: exBaseY + this.aimY * 24,
        vx: this.aimX * (this.isPlane ? 980 : 820),
        vy: this.aimY * 820,
        radius: 28,
        damage: 86,
        color: this.isPlane ? '#facc15' : w.color,
        accent: '#ffffff',
        weapon: this.activeWeapon,
        life: 1.6,
        maxLife: 1.6,
        isEx: true,
        pierce: true,
      });
      this.spawnBurst(this.px, exBaseY, 12, '#facc15');
    }
    this.exUsed += 1;
    this.pvx = -this.aimX * 260;
    this.squashX = 0.72;
    this.squashY = 1.28;
  }

  private tryParry(explicitPress: boolean): boolean {
    const cx = this.px;
    const cy = this.isPlane ? this.py : this.py - 34;
    const bonus = explicitPress ? (this.isChalice ? 26 : 18) : 0;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      if (!b.parryable || b.parried) continue;
      const dist = Math.hypot(b.x - cx, b.y - cy);
      if (dist <= b.radius + PARRY_RADIUS + bonus) {
        b.parried = true;
        b.life = 0;
        if (this.isPlane) {
          this.invulnTimer = Math.max(this.invulnTimer, 0.22);
        } else {
          this.pvy = this.isChalice ? -540 : JUMP_VEL * 0.92;
          if (this.isChalice) this.airJumpsLeft = 1;
        }
        this.exCharge = Math.min(500, this.exCharge + 100);
        this.parries += 1;
        this.parryFlash = 0.26;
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
    const smokeDashImmune = this.dashTimer > 0 && this.opts.equippedCharm === 'smoke_dash';
    if (smokeDashImmune || this.invulnTimer > 0 || this.bossDeadTimer > 0 || this.finished) return;
    this.hp -= 1;
    this.damageTaken += 1;
    this.invulnTimer = 1.45;
    this.hurtRecoil = 1;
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
    const sway = this.bossPhase >= 3 ? 1.45 : 1;
    if (this.opts.stageId === 'volt_diva') {
      this.bx = this.bBaseX + Math.sin(this.bossAnim * 1.4 * sway) * 55;
      this.by = this.bBaseY + Math.cos(this.bossAnim * 2.1 * sway) * 95;
    } else if (this.opts.stageId === 'chrono_titan' || this.opts.stageId === 'magma_golem') {
      this.bx = this.bBaseX + Math.sin(this.bossAnim * 0.85 * sway) * 38;
      this.by = this.bBaseY + Math.sin(this.bossAnim * 1.8) * 16;
    } else if (this.opts.stageId === 'nitro_kraken') {
      this.bx = this.bBaseX + Math.sin(this.bossAnim * 1.0 * sway) * 48;
      this.by = this.bBaseY + Math.sin(this.bossAnim * 1.5) * 26;
    } else if (this.opts.stageId === 'neon_clown') {
      this.bx = this.bBaseX + Math.sin(this.bossAnim * 1.7 * sway) * 72;
      this.by = this.bBaseY + Math.abs(Math.sin(this.bossAnim * 2.4 * sway)) * -70;
    } else if (this.opts.stageId === 'vortex_bird') {
      this.bx = this.bBaseX + Math.cos(this.bossAnim * 1.5 * sway) * 68;
      this.by = this.bBaseY + Math.sin(this.bossAnim * 2.6 * sway) * 95;
    } else if (this.opts.stageId === 'cyber_queen') {
      this.bx = this.bBaseX + Math.sin(this.bossAnim * 1.3 * sway) * 58;
      this.by = this.bBaseY + Math.cos(this.bossAnim * 1.9 * sway) * 72;
    } else if (this.opts.stageId === 'metal_dragon') {
      this.bx = this.bBaseX + Math.sin(this.bossAnim * 0.9 * sway) * 44;
      this.by = this.bBaseY + Math.sin(this.bossAnim * 1.65 * sway) * (this.bossPhase === 3 ? 65 : 42);
    } else if (this.opts.stageId === 'sky_baron') {
      if (this.bossPhase === 1) {
        this.bx = this.bBaseX + Math.sin(this.bossAnim * 1.1) * 70;
        this.by = 330 + Math.sin(this.bossAnim * 2.1) * 145;
      } else if (this.bossPhase === 2) {
        // Armored Storm Zeppelin floats menacingly across upper/mid sky
        this.bx = 945 + Math.sin(this.bossAnim * 0.65) * 65;
        this.by = 325 + Math.cos(this.bossAnim * 1.25) * 110;
      } else {
        // Jet-Mech Ace darts aggressively!
        this.bx = 950 + Math.cos(this.bossAnim * 2.1) * 85;
        this.by = 340 + Math.sin(this.bossAnim * 2.9) * 165;
      }
    } else {
      this.bx = this.bBaseX + Math.cos(this.bossAnim * 1.2 * sway) * 65;
      this.by = this.bBaseY + Math.sin(this.bossAnim * 2.0 * sway) * 80;
    }

    // Explicit boss body contact damage (smoke dash passes cleanly through!)
    const bossHitRadius = this.opts.stageId === 'metal_dragon' ? 92 : this.opts.stageId === 'sky_baron' && this.bossPhase === 2 ? 105 : 76;
    const smokeDashImmune = this.dashTimer > 0 && this.opts.equippedCharm === 'smoke_dash';
    const playerCy = this.isPlane ? this.py : this.py - (this.ducking ? 22 : 34);
    if (
      !smokeDashImmune &&
      Math.hypot(this.px - this.bx, playerCy - this.by) <= bossHitRadius + 16
    ) {
      this.damagePlayer();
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

    if (this.opts.stageId === 'sky_baron') {
      if (p === 1) {
        // Phase 1: Red Biplane — blue whistling bullet fan + pink wing-flag star
        if (this.bossPatternIdx === 0) {
          const count = isExpert ? 5 : 4;
          const mid = Math.floor(count / 2);
          for (let i = 0; i < count; i++) {
            const ang = Math.PI + (i - (count - 1) / 2) * 0.22;
            const isPink = i === mid;
            this.enemyBullets.push({
              x: this.bx - 56,
              y: this.by,
              vx: Math.cos(ang) * 390 * speed,
              vy: Math.sin(ang) * 390 * speed,
              radius: isPink ? 18 : 13,
              color: isPink ? '#ff2e97' : '#38bdf8',
              parryable: isPink,
              kind: isPink ? 'star' : 'orb',
              life: 4.5,
              maxLife: 4.5,
              angle: 0,
            });
          }
          this.bossAttackTimer = isExpert ? 1.05 : 1.38;
        } else if (this.bossPatternIdx === 1) {
          // Aimed biplane machine-gun burst with trailing pink parry star
          const ang = Math.atan2(this.py - this.by, this.px - this.bx);
          for (let i = 0; i < 3; i++) {
            const isPink = i === 2;
            this.enemyBullets.push({
              x: this.bx - 60 + i * 28,
              y: this.by + (i - 1) * 14,
              vx: Math.cos(ang) * (470 - i * 35) * speed,
              vy: Math.sin(ang) * (470 - i * 35) * speed,
              radius: isPink ? 17 : 12,
              color: isPink ? '#ff2e97' : '#facc15',
              parryable: isPink,
              kind: isPink ? 'star' : 'feather',
              life: 4.2,
              maxLife: 4.2,
              angle: ang,
            });
          }
          this.bossAttackTimer = isExpert ? 0.95 : 1.28;
        } else {
          // Propeller ring burst
          const count = isExpert ? 8 : 6;
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2;
            const isPink = i === 0;
            this.enemyBullets.push({
              x: this.bx - 42,
              y: this.by,
              vx: Math.cos(ang) * 280 * speed,
              vy: Math.sin(ang) * 280 * speed,
              radius: isPink ? 18 : 13,
              color: isPink ? '#ff2e97' : '#ef4444',
              parryable: isPink,
              kind: isPink ? 'star' : 'ring',
              life: 4.8,
              maxLife: 4.8,
              angle: 0,
            });
          }
          this.bossAttackTimer = isExpert ? 1.25 : 1.55;
        }
      } else if (p === 2) {
        // Phase 2: Armored Storm Zeppelin — sea-mines, horizontal lightning laser, parachute bombs!
        if (this.bossPatternIdx === 0) {
          const count = isExpert ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const my = 140 + ((i + Math.random() * 0.45) * 440) / count;
            this.enemyBullets.push({
              x: this.bx - 70,
              y: my,
              vx: -(165 + i * 32) * speed,
              vy: 0,
              radius: 22,
              color: '#475569',
              parryable: false,
              kind: 'mine',
              life: 7.2,
              maxLife: 7.2,
              angle: Math.random() * Math.PI * 2,
            });
          }
          this.bossAttackTimer = isExpert ? 1.15 : 1.48;
        } else if (this.bossPatternIdx === 1) {
          // Horizontal lightning arc telegraph across player's altitude
          this.enemyBullets.push({
            x: 0,
            y: this.py,
            vx: 0,
            vy: 0,
            radius: 20,
            w: ARENA_W,
            h: 38,
            color: '#38bdf8',
            parryable: false,
            kind: 'laser_warn',
            life: 1.45,
            maxLife: 1.45,
            warnTimer: 0.72,
          });
          this.bossAttackTimer = isExpert ? 1.25 : 1.65;
        } else {
          // Drifting parachute bombs (alternating pink parryable!)
          const xs = isExpert ? [260, 480, 700] : [320, 620];
          xs.forEach((px, idx) => {
            const isPink = idx === 0;
            this.enemyBullets.push({
              x: px,
              y: -30,
              vx: 0,
              vy: 118 * speed,
              radius: 19,
              color: isPink ? '#ff2e97' : '#1e293b',
              parryable: isPink,
              kind: 'parachute',
              life: 7.5,
              maxLife: 7.5,
              angle: 0,
            });
          });
          this.bossAttackTimer = isExpert ? 1.25 : 1.55;
        }
      } else {
        // Phase 3: Jet-Mech Ace — homing plasma missiles, twin rail lasers, cross pink parry stars!
        if (this.bossPatternIdx === 0) {
          const count = isExpert ? 3 : 2;
          for (let i = 0; i < count; i++) {
            this.enemyBullets.push({
              x: this.bx - 60,
              y: this.by + (i - (count - 1) / 2) * 58,
              vx: -260 * speed,
              vy: (i - (count - 1) / 2) * 110,
              radius: 16,
              color: '#f97316',
              parryable: false,
              kind: 'homing',
              life: 4.1,
              maxLife: 4.1,
            });
          }
          // Accompanying pink parry star so Chalice/Hero can build EX!
          this.enemyBullets.push({
            x: this.bx - 55,
            y: this.by,
            vx: -320 * speed,
            vy: 0,
            radius: 18,
            color: '#ff2e97',
            parryable: true,
            kind: 'star',
            life: 4.5,
            maxLife: 4.5,
            angle: 0,
          });
          this.bossAttackTimer = isExpert ? 1.1 : 1.45;
        } else if (this.bossPatternIdx === 1) {
          // Twin rail lasers framing the player
          for (const dy of [-115, 115]) {
            const ly = Math.max(70, Math.min(ARENA_H - 70, this.py + dy));
            this.enemyBullets.push({
              x: 0,
              y: ly,
              vx: 0,
              vy: 0,
              radius: 18,
              w: ARENA_W,
              h: 34,
              color: '#ef4444',
              parryable: false,
              kind: 'laser_warn',
              life: 1.4,
              maxLife: 1.4,
              warnTimer: 0.72,
            });
          }
          this.bossAttackTimer = isExpert ? 1.2 : 1.55;
        } else {
          // Cross-pattern pink parry stars + high-speed plasma orbs
          for (let i = 0; i < 6; i++) {
            const ang = Math.PI + (i - 2.5) * 0.24;
            const isPink = i === 1 || i === 4;
            this.enemyBullets.push({
              x: this.bx - 58,
              y: this.by,
              vx: Math.cos(ang) * 440 * speed,
              vy: Math.sin(ang) * 440 * speed,
              radius: isPink ? 18 : 13,
              color: isPink ? '#ff2e97' : '#22d3ee',
              parryable: isPink,
              kind: isPink ? 'star' : 'orb',
              life: 4.0,
              maxLife: 4.0,
              angle: 0,
            });
          }
          this.bossAttackTimer = isExpert ? 1.05 : 1.38;
        }
      }
      return;
    }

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
    } else if (this.opts.stageId === 'neon_clown') {
      if (this.bossPatternIdx === 0) {
        // Bouncing carnival balls + parryable balloon
        const n = p >= 3 || isExpert ? 4 : 3;
        for (let i = 0; i < n; i++) {
          const pink = i === 1;
          this.enemyBullets.push({
            x: this.bx - 60,
            y: this.by - 20,
            vx: -(260 + i * 95) * speed,
            vy: -(240 + (i % 2) * 140),
            radius: pink ? 23 : 18,
            color: pink ? '#ff2e97' : i % 2 === 0 ? '#facc15' : '#22d3ee',
            parryable: pink,
            kind: 'orb',
            life: 5.5,
            maxLife: 5.5,
            gravity: 780,
            bounces: 4,
          });
        }
        this.bossAttackTimer = isExpert ? 1.1 : 1.55;
      } else if (this.bossPatternIdx === 1) {
        // Spinning carousel star burst
        const n = p >= 2 || isExpert ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const ang = Math.PI + (i - (n - 1) / 2) * 0.22;
          const pink = i === Math.floor(n / 2);
          this.enemyBullets.push({
            x: this.bx - 50,
            y: this.by,
            vx: Math.cos(ang) * 380 * speed,
            vy: Math.sin(ang) * 380 * speed,
            radius: pink ? 21 : 16,
            color: pink ? '#ff2e97' : '#ec4899',
            parryable: pink,
            kind: 'star',
            life: 4.8,
            maxLife: 4.8,
            angle: ang,
          });
        }
        this.bossAttackTimer = isExpert ? 1.05 : 1.5;
      } else {
        // Bumper wave along floor
        this.enemyBullets.push({
          x: this.bx - 80,
          y: GROUND_Y - 26,
          vx: -520 * speed,
          vy: 0,
          radius: 26,
          color: '#facc15',
          parryable: false,
          kind: 'wave',
          life: 4,
          maxLife: 4,
        });
        this.enemyBullets.push({
          x: this.bx - 40,
          y: 350,
          vx: -360 * speed,
          vy: 0,
          radius: 22,
          color: '#ff2e97',
          parryable: true,
          kind: 'buoy',
          life: 4.5,
          maxLife: 4.5,
        });
        this.bossAttackTimer = isExpert ? 1.05 : 1.45;
      }
    } else if (this.opts.stageId === 'magma_golem') {
      if (this.bossPatternIdx === 0) {
        // Falling volcanic boulders
        const n = p >= 3 || isExpert ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const pink = i === 2;
          this.enemyBullets.push({
            x: 130 + i * (760 / n) + Math.random() * 65,
            y: -40 - i * 70,
            vx: (Math.random() - 0.5) * 80,
            vy: 340 * speed,
            radius: pink ? 23 : 20,
            color: pink ? '#ff2e97' : '#ea580c',
            parryable: pink,
            kind: 'orb',
            life: 4.5,
            maxLife: 4.5,
            gravity: 340,
            bounces: 1,
          });
        }
        this.bossAttackTimer = isExpert ? 1.15 : 1.6;
      } else if (this.bossPatternIdx === 1) {
        // Lava fist punch
        this.enemyBullets.push({
          x: this.bx - 110,
          y: Math.max(190, Math.min(GROUND_Y - 38, this.py - 32)),
          vx: -580 * speed,
          vy: 0,
          radius: 32,
          color: '#f97316',
          parryable: false,
          kind: 'fist',
          life: 4,
          maxLife: 4,
        });
        this.bossAttackTimer = isExpert ? 1.05 : 1.45;
      } else {
        // Twin magma geyser columns
        const gx1 = Math.max(120, Math.min(780, this.px));
        const gx2 = Math.max(120, Math.min(780, this.px + (this.px < 460 ? 250 : -250)));
        for (const gx of [gx1, gx2]) {
          this.enemyBullets.push({
            x: gx - 28,
            y: 0,
            vx: 0,
            vy: 0,
            radius: 28,
            w: 56,
            h: GROUND_Y,
            color: '#f97316',
            parryable: false,
            kind: 'laser_warn',
            life: 1.45,
            maxLife: 1.45,
            warnTimer: 0.82,
          });
        }
        this.bossAttackTimer = isExpert ? 1.3 : 1.8;
      }
    } else if (this.opts.stageId === 'vortex_bird') {
      if (this.bossPatternIdx === 0) {
        // Sweeping feather fan
        const n = p >= 3 || isExpert ? 6 : 4;
        for (let i = 0; i < n; i++) {
          const ang = Math.PI + (i - (n - 1) / 2) * 0.2;
          const pink = i === Math.floor(n / 2);
          this.enemyBullets.push({
            x: this.bx - 70,
            y: this.by,
            vx: Math.cos(ang) * 440 * speed,
            vy: Math.sin(ang) * 440 * speed,
            radius: pink ? 21 : 15,
            color: pink ? '#ff2e97' : '#38bdf8',
            parryable: pink,
            kind: 'feather',
            life: 4.5,
            maxLife: 4.5,
            angle: ang,
          });
        }
        this.bossAttackTimer = isExpert ? 0.95 : 1.4;
      } else if (this.bossPatternIdx === 1) {
        // Spiral wind rings
        const n = p >= 2 || isExpert ? 6 : 4;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2 + this.bossAnim;
          this.enemyBullets.push({
            x: this.bx - 30,
            y: this.by,
            vx: Math.cos(ang) * 320 * speed,
            vy: Math.sin(ang) * 320 * speed,
            radius: 17,
            color: i % 2 === 0 ? '#22d3ee' : '#0284c7',
            parryable: i === 0,
            kind: 'ring',
            life: 4.8,
            maxLife: 4.8,
          });
        }
        this.bossAttackTimer = isExpert ? 1.1 : 1.55;
      } else {
        // Falling storm eggs with parryable core
        for (let i = 0; i < 3; i++) {
          this.enemyBullets.push({
            x: 180 + i * 240 + Math.random() * 60,
            y: -40,
            vx: -60 * speed,
            vy: 330 * speed,
            radius: 20,
            color: i === 1 ? '#ff2e97' : '#facc15',
            parryable: i === 1,
            kind: 'orb',
            life: 4.5,
            maxLife: 4.5,
          });
        }
        this.bossAttackTimer = isExpert ? 1.05 : 1.5;
      }
    } else if (this.opts.stageId === 'cyber_queen') {
      if (this.bossPatternIdx === 0) {
        // Horizontal neon laser + parry prism
        const ly = p >= 3 ? this.py - 30 : 320 + Math.random() * 190;
        this.enemyBullets.push({
          x: 0,
          y: ly,
          vx: 0,
          vy: 0,
          radius: 20,
          w: this.bx - 80,
          h: 32,
          color: '#c084fc',
          parryable: false,
          kind: 'laser_warn',
          life: 1.45,
          maxLife: 1.45,
          warnTimer: 0.78,
        });
        this.enemyBullets.push({
          x: this.bx - 60,
          y: Math.max(180, ly - 120),
          vx: -340 * speed,
          vy: 0,
          radius: 20,
          color: '#ff2e97',
          parryable: true,
          kind: 'star',
          life: 4.5,
          maxLife: 4.5,
          angle: 0,
        });
        this.bossAttackTimer = isExpert ? 1.2 : 1.65;
      } else if (this.bossPatternIdx === 1) {
        // Homing cyber pawns
        const n = p >= 2 || isExpert ? 3 : 2;
        for (let i = 0; i < n; i++) {
          this.enemyBullets.push({
            x: this.bx - 60,
            y: this.by + (i - 1) * 75,
            vx: -250 * speed,
            vy: (i - 1) * 90,
            radius: 18,
            color: i === 1 ? '#ff2e97' : '#818cf8',
            parryable: i === 1,
            kind: 'homing',
            life: 3.8,
            maxLife: 3.8,
          });
        }
        this.bossAttackTimer = isExpert ? 1.15 : 1.6;
      } else {
        // Royal radial prism burst
        const n = p >= 3 || isExpert ? 10 : 7;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2 + this.bossAnim;
          const pink = i % 4 === 0;
          this.enemyBullets.push({
            x: this.bx,
            y: this.by,
            vx: Math.cos(ang) * 320 * speed,
            vy: Math.sin(ang) * 320 * speed,
            radius: pink ? 20 : 14,
            color: pink ? '#ff2e97' : '#a78bfa',
            parryable: pink,
            kind: 'star',
            life: 5,
            maxLife: 5,
            angle: ang,
          });
        }
        this.bossAttackTimer = isExpert ? 1.1 : 1.55;
      }
    } else if (this.opts.stageId === 'metal_dragon') {
      // Cuphead-inspired Metal Dragon inside the Metallic Tower!
      if (p === 1) {
        if (this.bossPatternIdx === 0) {
          // Fiery ring burst (including pink parryable ring)
          const n = isExpert ? 4 : 3;
          for (let i = 0; i < n; i++) {
            const pink = i === n - 1;
            const ang = Math.atan2(this.py - 34 - (this.by - 50), this.px - (this.bx - 80)) + (i - (n - 1) / 2) * 0.16;
            this.enemyBullets.push({
              x: this.bx - 90,
              y: this.by - 40,
              vx: Math.cos(ang) * (410 + i * 35) * speed,
              vy: Math.sin(ang) * (410 + i * 35) * speed,
              radius: pink ? 24 : 21,
              color: pink ? '#ff2e97' : '#f97316',
              parryable: pink,
              kind: 'ring',
              life: 5,
              maxLife: 5,
            });
          }
          this.bossAttackTimer = isExpert ? 1.1 : 1.55;
        } else if (this.bossPatternIdx === 1) {
          // Steel eye laser beam warning -> blast
          const ly = Math.max(180, Math.min(GROUND_Y - 40, this.py - 30));
          this.enemyBullets.push({
            x: 0,
            y: ly,
            vx: 0,
            vy: 0,
            radius: 22,
            w: this.bx - 90,
            h: 38,
            color: '#ef4444',
            parryable: false,
            kind: 'laser_warn',
            life: 1.45,
            maxLife: 1.45,
            warnTimer: 0.78,
          });
          this.bossAttackTimer = isExpert ? 1.25 : 1.7;
        } else {
          // Rising metal tail strike wave
          this.enemyBullets.push({
            x: Math.max(110, Math.min(760, this.px)) - 30,
            y: 0,
            vx: 0,
            vy: 0,
            radius: 30,
            w: 60,
            h: GROUND_Y,
            color: '#cbd5e1',
            parryable: false,
            kind: 'laser_warn',
            life: 1.4,
            maxLife: 1.4,
            warnTimer: 0.75,
          });
          this.bossAttackTimer = isExpert ? 1.15 : 1.55;
        }
      } else if (p === 2) {
        // Phase 2: Marching bouncing plasma fireballs & leaping sparks (Grim Matchstick style!)
        if (this.bossPatternIdx === 0 || this.bossPatternIdx === 2) {
          const count = isExpert ? 5 : 4;
          for (let i = 0; i < count; i++) {
            const pink = i === 1;
            this.enemyBullets.push({
              x: this.bx - 60 + i * 28,
              y: GROUND_Y - 28,
              vx: -(260 + i * 18) * speed,
              vy: -(i % 2 === 0 ? 520 : 120),
              radius: pink ? 22 : 19,
              color: pink ? '#ff2e97' : '#f97316',
              parryable: pink,
              kind: 'flame',
              life: 5.5,
              maxLife: 5.5,
              gravity: 880,
              bounces: 5,
            });
          }
          this.bossAttackTimer = isExpert ? 1.2 : 1.65;
        } else {
          // Sweeping mid-air fireball ring + tail warning
          for (let i = 0; i < 3; i++) {
            this.enemyBullets.push({
              x: this.bx - 80,
              y: 250 + i * 120,
              vx: -380 * speed,
              vy: 0,
              radius: 20,
              color: i === 1 ? '#ff2e97' : '#fb923c',
              parryable: i === 1,
              kind: 'ring',
              life: 4.5,
              maxLife: 4.5,
            });
          }
          this.bossAttackTimer = isExpert ? 1.1 : 1.5;
        }
      } else {
        // Phase 3: 3-Headed Mecha-Dragon! Sweeping furnace flamethrower & splitting metallic ember orbs!
        if (this.bossPatternIdx === 0) {
          // Splitting metallic ember orbs (shoot them and they split into 4 cross-sparks!)
          const n = isExpert ? 4 : 3;
          for (let i = 0; i < n; i++) {
            this.enemyBullets.push({
              x: this.bx - 95,
              y: this.by - 80 + i * 78,
              vx: -(260 + i * 35) * speed,
              vy: (i - 1) * 55,
              radius: 24,
              color: '#facc15',
              parryable: false,
              kind: 'ember_orb',
              life: 5.2,
              maxLife: 5.2,
              splitting: true,
              hp: 16,
            });
          }
          this.bossAttackTimer = isExpert ? 1.25 : 1.65;
        } else if (this.bossPatternIdx === 1) {
          // Central head sweeping furnace flamethrower beam across platform lane!
          const laneY = Math.max(250, Math.min(GROUND_Y - 52, this.py - 28));
          this.enemyBullets.push({
            x: 0,
            y: laneY,
            vx: 0,
            vy: 0,
            radius: 30,
            w: this.bx - 95,
            h: 58,
            color: '#f97316',
            parryable: false,
            kind: 'laser_warn',
            life: 1.75,
            maxLife: 1.75,
            warnTimer: 0.72,
          });
          // Pink parryable spark below/above
          this.enemyBullets.push({
            x: this.bx - 70,
            y: laneY > 400 ? laneY - 120 : laneY + 120,
            vx: -340 * speed,
            vy: 0,
            radius: 20,
            color: '#ff2e97',
            parryable: true,
            kind: 'ring',
            life: 4.5,
            maxLife: 4.5,
          });
          this.bossAttackTimer = isExpert ? 1.3 : 1.75;
        } else {
          // Triple-head synchronized flame volley
          const headOffsets = [-82, 0, 82];
          for (let i = 0; i < headOffsets.length; i++) {
            const ang = Math.PI + (i - 1) * 0.22;
            const pink = i === 1;
            this.enemyBullets.push({
              x: this.bx - 105,
              y: this.by + headOffsets[i],
              vx: Math.cos(ang) * 430 * speed,
              vy: Math.sin(ang) * 430 * speed,
              radius: pink ? 22 : 19,
              color: pink ? '#ff2e97' : '#ef4444',
              parryable: pink,
              kind: 'flame',
              life: 4.6,
              maxLife: 4.6,
            });
          }
          this.bossAttackTimer = isExpert ? 0.95 : 1.35;
        }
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

      // Metal Dragon Phase 3 splitting metallic ember orbs: hitting them splits them into 4 diagonal cross-sparks!
      if (b.life > 0) {
        for (let j = this.enemyBullets.length - 1; j >= 0; j--) {
          const eb = this.enemyBullets[j];
          if (!eb.splitting || eb.life <= 0) continue;
          if (Math.hypot(b.x - eb.x, b.y - eb.y) <= b.radius + eb.radius) {
            eb.hp = (eb.hp ?? 16) - b.damage;
            this.spawnBurst(eb.x, eb.y, 4, '#facc15');
            if (!b.pierce) b.life = 0;
            if (eb.hp <= 0) {
              eb.life = 0;
              arcadeAudio.hitBoss();
              this.spawnBurst(eb.x, eb.y, 10, '#f97316');
              const diag = [
                [1, 1],
                [1, -1],
                [-1, 1],
                [-1, -1],
              ];
              for (const [dx, dy] of diag) {
                this.enemyBullets.push({
                  x: eb.x,
                  y: eb.y,
                  vx: dx * 300,
                  vy: dy * 300,
                  radius: 13,
                  color: '#ef4444',
                  parryable: false,
                  kind: 'flame',
                  life: 2.8,
                  maxLife: 2.8,
                });
              }
            }
            break;
          }
        }
      }

      // Hit boss / target drone
      const canHit = this.opts.stageId !== 'tutorial' || this.tutorialStep >= 4;
      if (b.life > 0 && canHit && Math.hypot(b.x - this.bx, b.y - this.by) <= bossR + b.radius) {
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
    const py = this.isPlane ? this.py : this.py - (this.ducking ? 20 : 34);
    const pRad = this.isPlane ? 16 : 18; // Fair forgiving Cuphead hitbox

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
        } else if (b.kind === 'mine') {
          b.vy = Math.sin(this.elapsed * 2.8 + (b.maxLife - b.life) * 2) * 42;
          if (b.angle !== undefined) b.angle += dt * 1.4;
        } else if (b.kind === 'parachute') {
          b.vx = Math.sin(b.life * 3.8) * 52;
        }
        if (b.gravity) {
          b.vy += b.gravity * dt;
        }
        if (b.angle !== undefined && (b.kind === 'gear' || b.kind === 'star')) {
          b.angle += dt * 7;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (!this.isPlane && b.bounces && b.bounces > 0 && b.y + b.radius >= GROUND_Y && b.vy > 0) {
          b.y = GROUND_Y - b.radius;
          b.vy = -520;
          b.bounces -= 1;
        }

        if (Math.hypot(b.x - px, b.y - py) <= b.radius + pRad - 4) {
          // Allow forgiving auto-parry if jumping/flying into pink orb with charm
          if (b.parryable && (this.isPlane || !this.onGround) && this.opts.equippedCharm === 'auto_parry') {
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

  private spawnSmokePuff(x: number, y: number, count: number): void {
    const mult = this.opts.graphics === 'low' ? 0.5 : 1;
    const actual = Math.max(1, Math.round(count * mult));
    for (let i = 0; i < actual; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y + (Math.random() - 0.5) * 34,
        vx: (Math.random() - 0.5) * 90,
        vy: -55 - Math.random() * 80,
        size: 14 + Math.random() * 14,
        color: i % 2 === 0 ? '#6366f1' : '#94a3b8',
        life: 0.34 + Math.random() * 0.22,
        maxLife: 0.56,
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
    if (this.isPlane) {
      outerGrad.addColorStop(0.84, this.bossDef.skyBottom);
      outerGrad.addColorStop(1, '#0284c7');
    } else {
      outerGrad.addColorStop(Math.max(0.1, Math.min(0.9, (oy + GROUND_Y * scale) / Math.max(1, ch))), this.bossDef.skyBottom);
      outerGrad.addColorStop(1, this.bossDef.floorColor);
    }
    ctx.fillStyle = outerGrad;
    ctx.fillRect(0, 0, cw, ch);

    // Full-width ground extension strip behind arena floor (hidden in sky plane mode)
    if (!this.isPlane) {
      const floorTopPx = oy + GROUND_Y * scale;
      if (floorTopPx < ch) {
        ctx.fillStyle = this.bossDef.floorColor;
        ctx.fillRect(0, floorTopPx, cw, ch - floorTopPx);
        ctx.fillStyle = this.bossDef.floorAccent;
        ctx.fillRect(0, floorTopPx, cw, Math.max(3, 8 * scale));
      }
    }

    ctx.save();
    const sx = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const sy = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    ctx.translate(ox + sx * scale, oy + sy * scale);
    ctx.scale(scale, scale);

    this.drawArenaBackground(ctx);
    if (!this.isPlane) this.drawPlatforms(ctx);
    this.drawBoss(ctx);
    this.drawPlayerAfterimages(ctx);
    this.drawPlayer(ctx);
    this.drawPlayerBullets(ctx);
    this.drawEnemyBullets(ctx);
    this.drawParticles(ctx);

    ctx.restore();
  }

  private drawArenaBackground(ctx: CanvasRenderingContext2D): void {
    if (this.isPlane) {
      // Full-screen scrolling sky arena for airplane boss!
      const sky = ctx.createLinearGradient(0, 0, 0, ARENA_H);
      if (this.bossPhase === 2) {
        sky.addColorStop(0, '#1e3a8a');
        sky.addColorStop(0.68, '#38bdf8');
        sky.addColorStop(1, '#bae6fd');
      } else if (this.bossPhase === 3) {
        sky.addColorStop(0, '#4c1d95');
        sky.addColorStop(0.55, '#db2777');
        sky.addColorStop(1, '#fed7aa');
      } else {
        sky.addColorStop(0, '#0284c7');
        sky.addColorStop(0.75, '#7dd3fc');
        sky.addColorStop(1, '#fef9c3');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(-1600, -1000, ARENA_W + 3200, ARENA_H + 2000);

      // Sun disc
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.beginPath();
      ctx.arc(360, 180, 96, 0, Math.PI * 2);
      ctx.fill();

      // Distant fast-scrolling mountain & sea horizon strip
      ctx.fillStyle = this.bossPhase === 3 ? '#581c87' : '#0369a1';
      ctx.beginPath();
      ctx.moveTo(-1600, ARENA_H + 600);
      for (let x = -1600; x <= ARENA_W + 1600; x += 90) {
        const mh = 56 + Math.abs(Math.sin((x + this.bossAnim * 120) * 0.008)) * 55;
        ctx.lineTo(x, ARENA_H - mh);
      }
      ctx.lineTo(ARENA_W + 1600, ARENA_H + 600);
      ctx.closePath();
      ctx.fill();

      // Layered scrolling speed clouds
      for (let i = 0; i < 8; i++) {
        const spd = 95 + (i % 3) * 70;
        const cx = ARENA_W + 240 - (((this.bossAnim * spd + i * 240) % (ARENA_W + 520)));
        const cy = 60 + (i * 82) % (ARENA_H - 120);
        const sc = 0.7 + (i % 3) * 0.32;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.beginPath();
        ctx.roundRect(-78, -18, 156, 36, 18);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-20, -18, 24, 0, Math.PI * 2);
        ctx.arc(16, -24, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Crisp anime wind streaks for high-speed dogfight feel
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 3.5;
      for (let i = 0; i < 7; i++) {
        const wy = 80 + i * 92;
        const wx = ARENA_W + 140 - (((this.bossAnim * 620 + i * 210) % (ARENA_W + 320)));
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx - 90, wy);
        ctx.stroke();
      }
      return;
    }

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
    } else if (this.opts.stageId === 'neon_clown') {
      // Carnival big-top tents & glowing string lights
      for (let i = 0; i < 6; i++) {
        const tx = i * 240 - 40;
        ctx.fillStyle = i % 2 === 0 ? '#581c87' : '#831843';
        ctx.beginPath();
        ctx.moveTo(tx, GROUND_Y);
        ctx.lineTo(tx + 120, GROUND_Y - 220);
        ctx.lineTo(tx + 240, GROUND_Y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(tx + 120, GROUND_Y - 220, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 160);
      ctx.quadraticCurveTo(ARENA_W * 0.5, 250, ARENA_W, 140);
      ctx.stroke();
    } else if (this.opts.stageId === 'magma_golem') {
      // Volcanic cavern arches & glowing lava falls
      for (let i = 0; i < 4; i++) {
        const lx = 180 + i * 290;
        ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
        ctx.fillRect(lx, 0, 48, GROUND_Y);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
        ctx.fillRect(lx + 14, 0, 18, GROUND_Y);
      }
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.moveTo(-40, GROUND_Y);
      ctx.lineTo(140, 210);
      ctx.lineTo(310, GROUND_Y);
      ctx.lineTo(520, 270);
      ctx.lineTo(740, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    } else if (this.opts.stageId === 'vortex_bird') {
      // Sky bridge suspension cables & streaking winds
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 5;
      for (let i = 0; i < 6; i++) {
        const wy = 90 + i * 80;
        const wx = ((this.bossAnim * 320 + i * 220) % (ARENA_W + 240)) - 120;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx - 110, wy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(120, GROUND_Y);
      ctx.lineTo(120, 110);
      ctx.moveTo(860, GROUND_Y);
      ctx.lineTo(860, 110);
      ctx.stroke();
    } else if (this.opts.stageId === 'cyber_queen') {
      // Mirrored crystal castle spires & diagonal prism beams
      for (let i = 0; i < 7; i++) {
        const sx = i * 200;
        const sh = 180 + (i % 3) * 85;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(124, 58, 237, 0.35)' : 'rgba(244, 114, 182, 0.25)';
        ctx.beginPath();
        ctx.moveTo(sx, GROUND_Y);
        ctx.lineTo(sx + 65, GROUND_Y - sh);
        ctx.lineTo(sx + 130, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      }
    } else if (this.opts.stageId === 'metal_dragon') {
      // Dramatic Riveted Metallic Tower Interior!
      // Stormy tall gothic steel windows showing dark sky
      for (let i = 0; i < 4; i++) {
        const wx = 120 + i * 300;
        const winGrad = ctx.createLinearGradient(0, 60, 0, GROUND_Y);
        winGrad.addColorStop(0, '#0f172a');
        winGrad.addColorStop(0.7, '#334155');
        winGrad.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = winGrad;
        ctx.strokeStyle = '#0e1117';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(wx, 90, 165, 360, [82, 82, 8, 8]);
        ctx.fill();
        ctx.stroke();
        // Occasional lightning flash inside tower windows
        if (Math.sin(this.bossAnim * 1.9 + i * 2) > 0.96) {
          ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
          ctx.fill();
        }
        // Steel window mullions
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(wx + 82, 90);
        ctx.lineTo(wx + 82, 450);
        ctx.moveTo(wx, 270);
        ctx.lineTo(wx + 165, 270);
        ctx.stroke();
      }
      // Heavy steel support pillars with rivets
      for (const px of [0, 380, 740, 1100]) {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.fillRect(px, 0, 56, GROUND_Y);
        ctx.strokeRect(px, 0, 56, GROUND_Y);
        ctx.fillStyle = '#64748b';
        for (let ry = 40; ry < GROUND_Y; ry += 72) {
          ctx.beginPath();
          ctx.arc(px + 14, ry, 5, 0, Math.PI * 2);
          ctx.arc(px + 42, ry, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Glowing crimson furnace vents along lower wall
      const ventGlow = 0.55 + Math.sin(this.bossAnim * 5) * 0.25;
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = `rgba(239, 68, 68, ${ventGlow})`;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(70 + i * 205, GROUND_Y - 76, 86, 48, 12);
        ctx.fill();
        ctx.stroke();
      }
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
    const isTower = this.opts.stageId === 'metal_dragon';
    for (const plat of this.platforms) {
      if (isTower) {
        // Hovering riveted steel platform with subtle crimson/amber thruster glow
        ctx.fillStyle = 'rgba(249, 115, 22, 0.32)';
        ctx.beginPath();
        ctx.ellipse(plat.x + plat.w * 0.5, plat.y + 26, plat.w * 0.36, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(plat.x, plat.y, plat.w, 22, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(plat.x + 10, plat.y + 4, plat.w - 20, 6);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(plat.x + 14, plat.y + 13, 3.2, 0, Math.PI * 2);
        ctx.arc(plat.x + plat.w - 14, plat.y + 13, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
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
      if (img.smoke) {
        ctx.globalAlpha = img.life * 2.1;
        ctx.fillStyle = '#6366f1';
        ctx.beginPath();
        ctx.arc(img.x, img.y - 34, 24 + (0.2 - img.life) * 55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = img.life * 1.9;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.roundRect(img.x - 16, img.y - 60, 32, 54, 14);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const isSmokeDash = this.dashTimer > 0 && this.opts.equippedCharm === 'smoke_dash';
    // Blink during post-hit invulnerability (NOT during smoke dash so player sees cool transparency!)
    if (!isSmokeDash && this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      return;
    }

    // Plane Mode: Vintage Cel-Shaded Biplane!
    if (this.isPlane) {
      ctx.save();
      ctx.translate(this.px, this.py);
      if (isSmokeDash) ctx.globalAlpha = 0.34;
      ctx.rotate(this.planeTilt);
      if (this.dashTimer > 0) {
        // Barrel roll squash effect
        ctx.scale(1.12, 0.72 + Math.abs(Math.sin(this.elapsed * 32)) * 0.45);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Parry-roll glowing pink aura for Astral Cookie
      if (this.isChalice && (this.dashTimer > 0 || this.parryFlash > 0)) {
        ctx.fillStyle = 'rgba(255, 46, 151, 0.32)';
        ctx.beginPath();
        ctx.arc(0, 0, 56, 0, Math.PI * 2);
        ctx.fill();
      }

      const mainCol = this.isChalice ? '#fbbf24' : '#ef4444';
      const wingCol = this.isChalice ? '#38bdf8' : '#fef3c7';

      // Exhaust puff trail
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(-62 - (this.elapsed * 40) % 14, 2 + Math.sin(this.elapsed * 20) * 3, 9, 0, Math.PI * 2);
      ctx.fill();

      // Rear tail fin
      ctx.fillStyle = mainCol;
      ctx.beginPath();
      ctx.moveTo(-48, -2);
      ctx.lineTo(-56, -24);
      ctx.lineTo(-34, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pilot head peeking out cockpit
      ctx.fillStyle = this.isChalice ? '#fef08a' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(-2, -16, 15, Math.PI * 0.85, Math.PI * 2.15);
      ctx.fill();
      ctx.stroke();
      // Pilot rim band & waving straw
      if (this.isChalice) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-16, -24, 28, 5);
        ctx.strokeRect(-16, -24, 28, 5);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-6, -26);
      ctx.lineTo(-18, -36 + Math.sin(this.elapsed * 18) * 3);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = this.isChalice ? '#f59e0b' : '#dc2626';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      // Pilot eye
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(6, -15, 2.8, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Fuselage body
      ctx.fillStyle = mainCol;
      ctx.beginPath();
      ctx.moveTo(-48, -8);
      ctx.quadraticCurveTo(8, -16, 44, -6);
      ctx.quadraticCurveTo(50, 4, 44, 14);
      ctx.quadraticCurveTo(0, 22, -48, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Racing stripe
      ctx.fillStyle = wingCol;
      ctx.fillRect(-32, 0, 62, 6);

      // Lower & upper biplane wings
      ctx.fillStyle = wingCol;
      ctx.beginPath();
      ctx.roundRect(-24, -4, 42, 11, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-14, 13, 34, 9, 4);
      ctx.fill();
      ctx.stroke();

      // Spinning nose propeller
      const propH = 18 + Math.abs(Math.sin(this.elapsed * 55)) * 16;
      ctx.fillStyle = '#0e1117';
      ctx.beginPath();
      ctx.roundRect(45, -propH, 7, propH * 2, 4);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(46, 3, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Muzzle flash
      if (this.muzzleFlash > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = this.isChalice ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(58, 3, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Contact shadow
    const shScale = Math.max(0.35, 1 - (GROUND_Y - this.py) / 480);
    ctx.fillStyle = 'rgba(14, 17, 23, 0.30)';
    ctx.beginPath();
    ctx.ellipse(this.px, GROUND_Y + 4, 28 * shScale, 7.5 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Animation state flags
    const isDashing = this.dashTimer > 0;
    const isRunning = this.onGround && !this.ducking && !isDashing && Math.abs(this.pvx) > 25;
    const isJumping = !this.onGround && this.pvy < -60 && !isDashing;
    const isFalling = !this.onGround && this.pvy >= -60 && !isDashing;
    const idleBreathe = Math.sin(this.elapsed * 4.5);
    const runPhase = this.runCycle;

    // Exact Ms. Chalice-inspired heroine from attached photo (Astral Cookie charm!)
    if (this.isChalice) {
      let tilt = 0;
      if (isDashing) tilt = 0.36;
      else if (isRunning) tilt = 0.17;
      else if (isJumping) tilt = -0.12;
      else if (isFalling) tilt = 0.12;
      else if (this.hurtRecoil > 0) tilt = -0.28 * this.hurtRecoil;

      const bob = isRunning
        ? -Math.abs(Math.sin(runPhase)) * 7.5
        : this.ducking
          ? 14
          : isDashing
            ? -4
            : idleBreathe * 2.2;
      const legA = isRunning ? Math.sin(runPhase) * 14 : isJumping ? -9 : isFalling ? 9 : isDashing ? -16 : -2;
      const legB = isRunning ? -Math.sin(runPhase) * 14 : isJumping ? 11 : isFalling ? -6 : isDashing ? 13 : 2;
      const strawSway = isDashing ? -10 : isRunning ? -6 + Math.sin(runPhase) * 3 : Math.sin(this.elapsed * 4) * 2.5;
      const blinking = !this.hurtRecoil && this.blinkTimer < 0 && this.parryFlash <= 0;

      ctx.save();
      ctx.translate(this.px, this.py);
      ctx.scale(this.facing * this.squashX, this.squashY * (this.ducking ? 0.78 : 1));
      ctx.rotate(tilt);

      // Pink-gold Parry-Dash glow halo!
      if (isDashing || this.parryFlash > 0) {
        ctx.fillStyle = 'rgba(255, 46, 151, 0.32)';
        ctx.beginPath();
        ctx.arc(0, -40 + bob, 50, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = INK;

      // Pale-yellow stick legs & rounded golden-orange flat shoes
      const legTopY = -20 + bob * 0.5;
      const shoeBackX = -10 + legA;
      const shoeBackY = isJumping ? -12 : isFalling ? -8 : isRunning ? -4 - Math.max(0, Math.cos(runPhase)) * 8 : -2;
      ctx.lineWidth = 9.5;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-7, legTopY);
      ctx.lineTo(shoeBackX, shoeBackY - 6);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();

      ctx.lineWidth = 3.8;
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(shoeBackX - 2, shoeBackY - 5, 13.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const shoeFrontX = 9 + legB;
      const shoeFrontY = isJumping ? -6 : isFalling ? -11 : isRunning ? -4 - Math.max(0, -Math.cos(runPhase)) * 8 : -2;
      ctx.lineWidth = 9.5;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(7, legTopY);
      ctx.lineTo(shoeFrontX, shoeFrontY - 6);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#fef9c3';
      ctx.stroke();

      ctx.lineWidth = 3.8;
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(shoeFrontX + 2, shoeFrontY - 5, 14.5, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Back slim black arm & puffy white glove
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(-10, -40 + bob);
      ctx.quadraticCurveTo(-22, -32 + bob, -18, -22 + bob);
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-18, -21 + bob, 9.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bright sky-blue ruffled skirt/shorts (flutters dynamically!)
      const ruffle = isRunning ? Math.sin(runPhase * 1.5) * 3 : !this.onGround ? -3 : 0;
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-16, -29 + bob * 0.7);
      ctx.lineTo(16, -29 + bob * 0.7);
      ctx.quadraticCurveTo(22, -19 + ruffle, 17, -14 + ruffle);
      ctx.quadraticCurveTo(8, -17, 0, -12 + ruffle * 0.5);
      ctx.quadraticCurveTo(-8, -17, -17, -14 - ruffle);
      ctx.quadraticCurveTo(-22, -19 - ruffle, -16, -29 + bob * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Slim black torso
      ctx.fillStyle = '#0e1117';
      ctx.beginPath();
      ctx.roundRect(-14, -45 + bob, 28, 19, 9);
      ctx.fill();
      ctx.stroke();

      // Golden-amber wavy S-curl back handle (left side)
      ctx.lineWidth = 12.5;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-18, -73 + bob);
      ctx.bezierCurveTo(-40, -82 + bob, -34, -52 + bob, -18, -49 + bob);
      ctx.stroke();
      ctx.lineWidth = 6.5;
      ctx.strokeStyle = this.parryFlash > 0 ? '#ff2e97' : '#f59e0b';
      ctx.stroke();

      // Gold/orange-and-white striped straight/slightly-tilted straw
      ctx.lineWidth = 13.5;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-6, -81 + bob);
      ctx.lineTo(-14 + strawSway * 0.5, -104 + bob);
      ctx.stroke();
      ctx.lineWidth = 8.5;
      ctx.strokeStyle = '#fefce8';
      ctx.stroke();
      ctx.strokeStyle = '#f59e0b';
      ctx.setLineDash([6.5, 6.5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Warm cream/pale-yellow ceramic chalice head
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = INK;
      ctx.fillStyle = this.parryFlash > 0 ? '#ff2e97' : '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-25, -76 + bob);
      ctx.quadraticCurveTo(-27, -41 + bob, 0, -39 + bob);
      ctx.quadraticCurveTo(27, -41 + bob, 25, -76 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Warm golden cel shadow
      if (this.parryFlash <= 0) {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(-23, -73 + bob);
        ctx.quadraticCurveTo(-24, -44 + bob, -1, -41 + bob);
        ctx.quadraticCurveTo(-11, -50 + bob, -12, -73 + bob);
        ctx.closePath();
        ctx.fill();
      }

      // Golden-amber wide top rim band
      ctx.fillStyle = this.exCharge >= 100 ? '#facc15' : '#f59e0b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-27, -85 + bob, 54, 11, 5.5);
      ctx.fill();
      ctx.stroke();

      // Huge adjoining white pie-cut cartoon eyes + cute curved eyelashes
      if (blinking) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-4, -63 + bob);
        ctx.quadraticCurveTo(6, -60 + bob, 12, -63 + bob);
        ctx.moveTo(12, -63 + bob);
        ctx.quadraticCurveTo(19, -60 + bob, 24, -63 + bob);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(4, -63 + bob, 11, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(18.5, -63 + bob, 7.8, 12.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.ellipse(9.2, -63 + bob, 4, 8, 0, 0, Math.PI * 2);
        ctx.ellipse(21.8, -63 + bob, 3, 7.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(9.2, -63 + bob);
        ctx.lineTo(13.5, -66 + bob);
        ctx.lineTo(13.5, -60 + bob);
        ctx.closePath();
        ctx.fill();

        // Cute eyelashes on outer corner!
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-5.5, -69 + bob);
        ctx.lineTo(-11.5, -74 + bob);
        ctx.moveTo(-6.2, -64 + bob);
        ctx.lineTo(-12.5, -66 + bob);
        ctx.stroke();
      }

      // Golden-orange oval button nose
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(17, -50 + bob, 5, 3.4, -0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny cheek freckle/beauty mark near smile
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-13.5, -52 + bob, 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Cheerful open black grin with red tongue
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-11, -51 + bob);
      ctx.quadraticCurveTo(0, -43 + bob, 10.5, -47 + bob);
      ctx.quadraticCurveTo(3.5, -38 + bob, -6.5, -42 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(-2.5, -43 + bob, 5.6, 3.2, 0.3, 0, Math.PI * 2);
      ctx.fill();

      // Front slim black arm & big puffy white pointing/shooting glove
      const gunCol = getWeapon(this.activeWeapon).color;
      const gx = 21 - this.shootRecoil * 5 + (isDashing ? 5 : 0);
      const gy = -32 + bob + (this.muzzleFlash > 0 ? -4 : 0);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(10, -40 + bob);
      ctx.lineTo(gx - 2, gy - 2);
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, gy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pointing finger!
      ctx.beginPath();
      ctx.roundRect(gx + 5, gy - 5, 11, 6, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = gunCol;
      ctx.beginPath();
      ctx.arc(gx + 14, gy - 2, 3.8, 0, Math.PI * 2);
      ctx.fill();

      if (this.muzzleFlash > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(gx + 21, gy - 2, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Animation transforms (lean, bob, stride, arms, straw sway)
    let tilt = 0;
    if (isDashing) tilt = 0.34;
    else if (isRunning) tilt = 0.16;
    else if (isJumping) tilt = -0.1;
    else if (isFalling) tilt = 0.14;
    else if (this.hurtRecoil > 0) tilt = -0.28 * this.hurtRecoil;

    const bob = isRunning
      ? -Math.abs(Math.sin(runPhase)) * 7.5
      : this.ducking
        ? 14
        : isDashing
          ? -3
          : idleBreathe * 2.1;

    const legA = isRunning ? Math.sin(runPhase) * 14 : isJumping ? -8 : isFalling ? 9 : isDashing ? -16 : 0;
    const legB = isRunning ? -Math.sin(runPhase) * 14 : isJumping ? 10 : isFalling ? -6 : isDashing ? 12 : 0;
    const armBackSwing = isRunning ? -Math.sin(runPhase) * 12 : isDashing ? -10 : 0;
    const armFrontLift = this.muzzleFlash > 0 || this.shootRecoil > 0 ? -4 : isRunning ? Math.sin(runPhase) * 10 : 0;
    const strawSway = isDashing ? -10 : isRunning ? -6 + Math.sin(runPhase) * 3 : Math.sin(this.elapsed * 4) * 2.5;
    const blinking = !this.hurtRecoil && this.blinkTimer < 0 && this.parryFlash <= 0;

    ctx.save();
    ctx.translate(this.px, this.py);
    if (isSmokeDash) {
      ctx.globalAlpha = 0.34;
    }
    ctx.scale(this.facing * this.squashX, this.squashY * (this.ducking ? 0.78 : 1));
    ctx.rotate(tilt);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;

    // ── Back Leg & Chunky Brown Shoe ──
    const legTopY = -20 + bob * 0.5;
    const shoeBackX = -10 + legA;
    const shoeBackY = isJumping ? -12 : isFalling ? -8 : isRunning ? -4 - Math.max(0, Math.cos(runPhase)) * 8 : -2;
    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-7, legTopY);
    ctx.lineTo(shoeBackX, shoeBackY - 7);
    ctx.stroke();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#e5e7eb';
    ctx.stroke();

    // Back chunky brown shoe
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.roundRect(shoeBackX - 11, shoeBackY - 12, 23, 14, [9, 10, 5, 5]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(shoeBackX - 10, shoeBackY - 3, 21, 3.5);

    // ── Front Leg & Chunky Brown Shoe ──
    const shoeFrontX = 9 + legB;
    const shoeFrontY = isJumping ? -6 : isFalling ? -11 : isRunning ? -4 - Math.max(0, -Math.cos(runPhase)) * 8 : -2;
    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(7, legTopY);
    ctx.lineTo(shoeFrontX, shoeFrontY - 7);
    ctx.stroke();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#f1f5f9';
    ctx.stroke();

    // Front chunky brown shoe
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#a16207';
    ctx.beginPath();
    ctx.roundRect(shoeFrontX - 9, shoeFrontY - 12, 25, 14, [9, 11, 5, 5]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(shoeFrontX - 8, shoeFrontY - 3, 23, 3.5);

    // ── Back Slim Black Arm & Puffy White Glove ──
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-10, -40 + bob);
    ctx.quadraticCurveTo(-20, -34 + bob, -18 + armBackSwing * 0.5, -24 + bob);
    ctx.stroke();

    // Back puffy white glove
    ctx.lineWidth = 3.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-18 + armBackSwing * 0.5, -22 + bob, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glove cuff
    ctx.beginPath();
    ctx.roundRect(-25 + armBackSwing * 0.5, -31 + bob, 14, 5.5, 3);
    ctx.fill();
    ctx.stroke();

    // ── Bright Red Shorts ──
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(-16, -28 + bob * 0.7, 32, 16, [5, 5, 9, 9]);
    ctx.fill();
    ctx.stroke();

    // ── Slim Black Torso ──
    ctx.fillStyle = '#0e1117';
    ctx.beginPath();
    ctx.roundRect(-15, -45 + bob, 30, 22, 10);
    ctx.fill();
    ctx.stroke();

    // ── Iconic White Ceramic Cup Handle (back/left side) ──
    ctx.lineWidth = 13;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(-22, -62 + bob, 12, Math.PI * 0.52, Math.PI * 1.48);
    ctx.stroke();
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = this.parryFlash > 0 ? '#ff2e97' : '#e2e8f0';
    ctx.beginPath();
    ctx.arc(-22, -62 + bob, 12, Math.PI * 0.52, Math.PI * 1.48);
    ctx.stroke();

    // ── Red-and-White Striped Bendy Straw (poking out top-back) ──
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(-6, -80 + bob);
    ctx.lineTo(-14 + strawSway * 0.4, -96 + bob);
    ctx.lineTo(-30 + strawSway, -101 + bob);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(-6, -80 + bob);
    ctx.lineTo(-14 + strawSway * 0.4, -96 + bob);
    ctx.lineTo(-30 + strawSway, -101 + bob);
    ctx.stroke();

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 9.5;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(-6, -80 + bob);
    ctx.lineTo(-14 + strawSway * 0.4, -96 + bob);
    ctx.lineTo(-30 + strawSway, -101 + bob);
    ctx.stroke();
    ctx.setLineDash([]);

    // ── White/Light-Grey Ceramic Cup Head ──
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = INK;
    ctx.fillStyle = this.parryFlash > 0 ? '#ff2e97' : '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-25, -80 + bob);
    ctx.quadraticCurveTo(-26, -42 + bob, 0, -40 + bob);
    ctx.quadraticCurveTo(26, -42 + bob, 26, -80 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft cel shadow along left/bottom of ceramic cup
    if (this.parryFlash <= 0) {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(-23, -76 + bob);
      ctx.quadraticCurveTo(-23, -44 + bob, -1, -42 + bob);
      ctx.quadraticCurveTo(-11, -50 + bob, -12, -76 + bob);
      ctx.closePath();
      ctx.fill();
    }

    // Wide curved white top rim opening
    ctx.fillStyle = this.exCharge >= 100 ? '#fef08a' : '#f1f5f9';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.ellipse(0, -80 + bob, 26, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = this.exCharge >= 100 ? '#facc15' : '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(0, -80 + bob, 19, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // ── HUGE Adjoining Pie-Cut Cartoon Eyes ──
    if (blinking) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-4, -64 + bob);
      ctx.quadraticCurveTo(6, -61 + bob, 12, -64 + bob);
      ctx.moveTo(12, -64 + bob);
      ctx.quadraticCurveTo(19, -61 + bob, 24, -64 + bob);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      // Left eye
      ctx.beginPath();
      ctx.ellipse(4, -65 + bob, 11.5, 13.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Right eye (slightly narrower on perspective side)
      ctx.beginPath();
      ctx.ellipse(19, -65 + bob, 8.2, 12.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tall black pie-cut pupils
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(9.5, -65 + bob, 4.2, 8.4, 0, 0, Math.PI * 2);
      ctx.ellipse(22.5, -65 + bob, 3.2, 7.8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Crisp pie-cut wedge notches
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(9.5, -65 + bob);
      ctx.lineTo(14, -68 + bob);
      ctx.lineTo(14, -62 + bob);
      ctx.closePath();
      ctx.fill();
    }

    // ── Small Red Button Nose peeking off front cheek ──
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(18, -51 + bob, 5.2, 3.6, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // ── Big Cheerful Open Black Grin with Red Tongue ──
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-12, -52 + bob);
    ctx.quadraticCurveTo(0, -44 + bob, 11, -48 + bob);
    ctx.quadraticCurveTo(4, -38 + bob, -7, -42 + bob);
    ctx.quadraticCurveTo(-15, -45 + bob, -12, -52 + bob);
    ctx.fill();
    // Red tongue inside grin
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(-3, -43 + bob, 6.2, 3.6, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // ── Front Slim Black Arm & Big Puffy White Shooting Glove ──
    const gunCol = getWeapon(this.activeWeapon).color;
    const gx = 20 - this.shootRecoil * 5 + (isDashing ? 4 : 0);
    const gy = -29 + bob + armFrontLift;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(10, -40 + bob);
    ctx.lineTo(gx - 2, gy - 4);
    ctx.stroke();

    // Big puffy white cartoon glove
    ctx.lineWidth = 3.5;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(gx, gy, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glove wrist cuff
    ctx.beginPath();
    ctx.roundRect(gx - 8, gy - 11, 14, 5.5, 3);
    ctx.fill();
    ctx.stroke();
    // Subtle weapon tint glow on fingertip
    ctx.fillStyle = gunCol;
    ctx.beginPath();
    ctx.arc(gx + 9, gy - 2, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Charge aura
    if (this.activeWeapon === 'charge' && this.chargeTime > 0.1) {
      const r = 10 + Math.min(20, this.chargeTime * 22);
      ctx.fillStyle = this.chargeTime >= 0.55 ? '#facc15' : 'rgba(245, 158, 11, 0.55)';
      ctx.beginPath();
      ctx.arc(gx + 14, gy - 2, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Muzzle flash
    if (this.muzzleFlash > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = gunCol;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(gx + 16, gy - 2, 13, 0, Math.PI * 2);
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

    const bp = this.bossPhase;

    if (this.opts.stageId === 'sky_baron') {
      if (bp === 1) {
        // Phase 1: Classic Crimson Red Biplane with goggles & streaming scarf
        const propH = 26 + Math.abs(Math.sin(this.bossAnim * 48)) * 22;
        // Flowing pilot scarf
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(14, -22);
        ctx.quadraticCurveTo(56, -34 + Math.sin(this.bossAnim * 16) * 14, 92, -16 + Math.cos(this.bossAnim * 14) * 10);
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        // Tail fin
        ctx.fillStyle = flash ? '#ffffff' : '#991b1b';
        ctx.beginPath();
        ctx.moveTo(78, -6);
        ctx.lineTo(106, -48);
        ctx.lineTo(116, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Ace pilot head peeking from cockpit
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(8, -28, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.arc(8, -32, 21, Math.PI, 0, false);
        ctx.fill();
        ctx.stroke();
        // Brass goggles
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(-4, -28, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Fuselage
        ctx.fillStyle = flash ? '#ffffff' : '#dc2626';
        ctx.beginPath();
        ctx.moveTo(-78, -14);
        ctx.quadraticCurveTo(0, -28, 92, -8);
        ctx.lineTo(92, 24);
        ctx.quadraticCurveTo(0, 38, -78, 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Racing stripe & star emblem
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-52, 2, 118, 8);
        // Double biplane wings
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.roundRect(-26, -12, 68, 16, 7);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(-18, 22, 58, 14, 6);
        ctx.fill();
        ctx.stroke();
        // Nose propeller
        ctx.fillStyle = '#0e1117';
        ctx.beginPath();
        ctx.roundRect(-86, -propH, 10, propH * 2, 5);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(-81, 4, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (bp === 2) {
        // Phase 2: Armored Storm Zeppelin / Blimp with skull nose & electric turbines!
        // Rear tail fins
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(90, -40);
        ctx.lineTo(138, -82);
        ctx.lineTo(126, -16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(90, 26);
        ctx.lineTo(138, 68);
        ctx.lineTo(126, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Giant steel-and-crimson dirigible hull
        ctx.fillStyle = flash ? '#ffffff' : '#475569';
        ctx.beginPath();
        ctx.ellipse(6, -10, 128, 76, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Crimson ribbed stripes
        ctx.fillStyle = flash ? '#ffffff' : '#991b1b';
        ctx.beginPath();
        ctx.ellipse(6, -10, 118, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Glowing electric coil ring along hull
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-88, -10 + Math.sin(this.bossAnim * 18) * 6);
        ctx.lineTo(-42, -10 - Math.sin(this.bossAnim * 18) * 6);
        ctx.lineTo(6, -10 + Math.sin(this.bossAnim * 18) * 6);
        ctx.lineTo(54, -10 - Math.sin(this.bossAnim * 18) * 6);
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        // Angry skull-painted nose cone
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(-84, -12, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0e1117';
        ctx.beginPath();
        ctx.ellipse(-94, -18, 7, 10, 0, 0, Math.PI * 2);
        ctx.ellipse(-74, -18, 7, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(-96, -18, 3.2, 0, Math.PI * 2);
        ctx.arc(-76, -18, 3.2, 0, Math.PI * 2);
        ctx.fill();
        // Hanging armored gondola underneath
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(-38, 66, 86, 36, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        for (let wx = -24; wx <= 28; wx += 22) {
          ctx.beginPath();
          ctx.arc(wx, 84, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Phase 3: Sleek Jet-Mech Ace Fighter with afterburners & twin railguns!
        // Twin glowing cyan plasma afterburners
        const burn = 32 + Math.sin(this.bossAnim * 36) * 14;
        for (const by of [-34, 34]) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(86, by - 14);
          ctx.lineTo(116 + burn, by);
          ctx.lineTo(86, by + 14);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(86, by - 7);
          ctx.lineTo(104 + burn * 0.5, by);
          ctx.lineTo(86, by + 7);
          ctx.closePath();
          ctx.fill();
        }
        // Swept crimson delta wings
        ctx.fillStyle = flash ? '#ffffff' : '#be123c';
        ctx.beginPath();
        ctx.moveTo(-16, -24);
        ctx.lineTo(78, -112);
        ctx.lineTo(106, -98);
        ctx.lineTo(68, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-16, 24);
        ctx.lineTo(78, 112);
        ctx.lineTo(106, 98);
        ctx.lineTo(68, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Twin shoulder railgun cannons
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(-84, -66, 78, 18, 6);
        ctx.roundRect(-84, 48, 78, 18, 6);
        ctx.fill();
        ctx.stroke();
        // Angular jet-mech body
        ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
        ctx.beginPath();
        ctx.moveTo(-116, 0);
        ctx.lineTo(-40, -42);
        ctx.lineTo(88, -46);
        ctx.lineTo(96, 0);
        ctx.lineTo(88, 46);
        ctx.lineTo(-40, 42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Glowing neon cockpit visor
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(-64, 0);
        ctx.lineTo(-18, -22);
        ctx.lineTo(22, -16);
        ctx.lineTo(22, 16);
        ctx.lineTo(-18, 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Crimson laser eye slit
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(-26, 0, 8 + Math.sin(this.bossAnim * 16) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (this.opts.stageId === 'volt_diva') {
      // Phase 2/3 neon equalizer halo & plasma lightning wings
      if (bp >= 3) {
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(side * 68, -18);
          ctx.lineTo(side * 168, -86 + pulse * 2.5);
          ctx.lineTo(side * 134, 4);
          ctx.lineTo(side * 162, 54);
          ctx.lineTo(side * 64, 34);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      if (bp >= 2) {
        ctx.save();
        ctx.strokeStyle = bp === 3 ? '#facc15' : '#22d3ee';
        ctx.lineWidth = 7;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, 106 + pulse * 0.6, this.bossAnim * 2, this.bossAnim * 2 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      // Twin floating speaker wings
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * (bp >= 2 ? 116 : 106), Math.sin(this.bossAnim * 6 + side) * 14);
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#3b0764' : '#1e293b';
        ctx.beginPath();
        ctx.roundRect(-28, -42, 56, 84, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = bp >= 3 ? '#facc15' : '#22d3ee';
        ctx.beginPath();
        ctx.arc(0, -14, 14 + pulse * 0.3, 0, Math.PI * 2);
        ctx.arc(0, 18, 12 + pulse * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Speaker crown
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#facc15' : '#ec4899';
      ctx.beginPath();
      ctx.roundRect(-72, -108, 144, 34, 12);
      ctx.fill();
      ctx.stroke();
      // Main head/torso disc
      ctx.fillStyle = flash ? '#ffffff' : bp === 2 ? '#db2777' : bp === 3 ? '#7c3aed' : '#f472b6';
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
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#22d3ee';
      ctx.fillRect(-44, -12, 28, 10);
      ctx.fillRect(0, -12, 24, 10);
      // Grin
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(-8, 18, 22, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (this.opts.stageId === 'chrono_titan') {
      // Rotating golden gear halo (doubles in Phase 2+!)
      ctx.save();
      ctx.rotate(this.bossAnim * (bp >= 2 ? 1.5 : 0.8));
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#ef4444' : '#fbbf24';
      this.drawGearShape(ctx, 0, -25, bp >= 2 ? 132 : 118, 12);
      ctx.restore();
      if (bp >= 2) {
        // Twin orbiting shoulder mini-gears
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(side * 124, -46);
          ctx.rotate(-this.bossAnim * 2.5 * side);
          ctx.fillStyle = '#f59e0b';
          this.drawGearShape(ctx, 0, 0, 42, 8);
          ctx.restore();
        }
      }
      // Massive armor shoulders
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#9a3412' : '#f59e0b';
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
      ctx.fillStyle = bp === 3 ? '#ef4444' : bp === 2 ? '#facc15' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(-10, 12, 28 + pulse * 0.5, 0, Math.PI * 2);
      ctx.fill();
      // Head dome (spiky overdrive crown in Phase 3!)
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#facc15' : '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(-48, -122, 96, 56, 18);
      ctx.fill();
      ctx.stroke();
      if (bp >= 3) {
        for (const sx of [-30, 0, 30]) {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.moveTo(sx - 12, -122);
          ctx.lineTo(sx, -158);
          ctx.lineTo(sx + 12, -122);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.fillStyle = bp >= 3 ? '#ef4444' : '#facc15';
      ctx.fillRect(-36, -100, 26, 12);
      ctx.fillRect(6, -100, 26, 12);
    } else if (this.opts.stageId === 'nitro_kraken') {
      // Waving tentacles (bio-plasma cyan glow in Phase 3!)
      for (let t = 0; t < (bp >= 2 ? 5 : 4); t++) {
        const tx = -98 + t * (bp >= 2 ? 46 : 52);
        const wave = Math.sin(this.bossAnim * (bp >= 3 ? 6 : 4) + t * 1.1) * 26;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 30;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, 34);
        ctx.quadraticCurveTo(tx + wave, 95, tx - wave * 0.7, 145);
        ctx.stroke();
        ctx.strokeStyle = flash ? '#ffffff' : bp >= 3 ? '#22d3ee' : t % 2 === 0 ? '#ef4444' : '#14b8a6';
        ctx.lineWidth = 20;
        ctx.stroke();
      }
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      // Golden anchor horns in Phase 2+
      if (bp >= 2) {
        ctx.fillStyle = '#facc15';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * 42, -90);
          ctx.lineTo(side * 98, -142);
          ctx.lineTo(side * 72, -62);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      // Mantle head
      ctx.fillStyle = flash ? '#ffffff' : bp === 3 ? '#0e7490' : bp === 2 ? '#b91c1c' : '#ef4444';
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
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#2dd4bf';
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
    } else if (this.opts.stageId === 'neon_clown') {
      // Phase 2 spinning neon unicycle wheel beneath clown!
      if (bp >= 2) {
        ctx.save();
        ctx.translate(0, 104);
        ctx.rotate(this.bossAnim * 5);
        ctx.strokeStyle = bp === 3 ? '#f43f5e' : '#22d3ee';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(0, 0, 48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-48, 0);
        ctx.lineTo(48, 0);
        ctx.moveTo(0, -48);
        ctx.lineTo(0, 48);
        ctx.stroke();
        ctx.restore();
      }
      // Phase 3 giant rainbow spiked jester collar!
      if (bp >= 3) {
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + this.bossAnim * 1.4;
          ctx.fillStyle = i % 2 === 0 ? '#ec4899' : '#facc15';
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang - 0.25) * 76, Math.sin(ang - 0.25) * 76);
          ctx.lineTo(Math.cos(ang) * 124, Math.sin(ang) * 124);
          ctx.lineTo(Math.cos(ang + 0.25) * 76, Math.sin(ang + 0.25) * 76);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      // Tall carnival hat
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#a855f7' : '#facc15';
      ctx.beginPath();
      ctx.moveTo(-78, -28);
      ctx.lineTo(0, -124 + pulse);
      ctx.lineTo(78, -28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(0, -124 + pulse, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#f5d0fe' : '#fef3c7';
      ctx.beginPath();
      ctx.arc(0, 4, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bp >= 3 ? '#ef4444' : '#0e1117';
      ctx.beginPath();
      ctx.arc(-28, -8, 12, 0, Math.PI * 2);
      ctx.arc(24, -8, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-2, 16, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(-2, 22, 34, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (this.opts.stageId === 'magma_golem') {
      // Phase 3 obsidian volcano chimney horns erupting orange fire!
      if (bp >= 3) {
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(side * 66, -126 + Math.sin(this.bossAnim * 12 + side) * 10, 24, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1c1917';
          ctx.fillRect(side * 66 - 22, -124, 44, 38);
          ctx.strokeRect(side * 66 - 22, -124, 44, 38);
        }
      }
      // Volcanic Stone & Lava Golem body
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#1c1917' : '#334155';
      ctx.beginPath();
      ctx.roundRect(-108, -90, 216, 178, 30);
      ctx.fill();
      ctx.stroke();
      // Shoulder lava boulders in Phase 2+
      if (bp >= 2) {
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(-114, -46, 36, 0, Math.PI * 2);
        ctx.arc(114, -46, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Glowing magma fissures
      ctx.strokeStyle = bp >= 3 ? '#facc15' : '#f97316';
      ctx.lineWidth = bp >= 2 ? 13 : 10;
      ctx.beginPath();
      ctx.moveTo(-64, -76);
      ctx.lineTo(-10, -24);
      ctx.lineTo(54, -74);
      ctx.moveTo(-10, -24);
      ctx.lineTo(-10, 62);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      // Eyes & furnace mouth
      ctx.fillStyle = bp >= 3 ? '#ffffff' : '#facc15';
      ctx.beginPath();
      ctx.roundRect(-62, -40, 42, 22, 6);
      ctx.roundRect(14, -40, 42, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.roundRect(-52, 18, 98, 30, 10);
      ctx.fill();
      ctx.stroke();
    } else if (this.opts.stageId === 'vortex_bird') {
      // Swirling steel cyclone ring in Phase 2+
      if (bp >= 2) {
        ctx.save();
        ctx.strokeStyle = bp >= 3 ? '#facc15' : '#e0f2fe';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.ellipse(0, 6, 134, 42, Math.sin(this.bossAnim * 3) * 0.14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // Stormy Vortex Bird wings (lightning pinions in Phase 3!)
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#facc15' : bp >= 2 ? '#0369a1' : '#0284c7';
        ctx.beginPath();
        ctx.moveTo(40, -10);
        ctx.lineTo(160, -86 + pulse * 2.4);
        ctx.lineTo(148, 36);
        ctx.lineTo(52, 46);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#38bdf8' : '#22d3ee';
      ctx.beginPath();
      ctx.ellipse(0, 0, 78, 86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bp >= 2 ? '#94a3b8' : '#facc15';
      ctx.beginPath();
      ctx.moveTo(-102, 0);
      ctx.lineTo(-34, -22);
      ctx.lineTo(-34, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-20, -24, 15, 0, Math.PI * 2);
      ctx.arc(16, -24, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bp >= 3 ? '#ef4444' : INK;
      ctx.beginPath();
      ctx.arc(-24, -22, 6, 0, Math.PI * 2);
      ctx.arc(12, -22, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.opts.stageId === 'cyber_queen') {
      // Phase 3 radiant prism angel wings!
      if (bp >= 3) {
        for (const side of [-1, 1]) {
          ctx.fillStyle = 'rgba(244, 114, 182, 0.85)';
          ctx.beginPath();
          ctx.moveTo(side * 66, -18);
          ctx.lineTo(side * 172, -108 + pulse);
          ctx.lineTo(side * 150, 26);
          ctx.lineTo(side * 74, 48);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      // Orbiting diamond mirror shields in Phase 2+
      if (bp >= 2) {
        for (let i = 0; i < (bp === 3 ? 4 : 2); i++) {
          const ang = this.bossAnim * 2.2 + (i * Math.PI * 2) / (bp === 3 ? 4 : 2);
          ctx.save();
          ctx.translate(Math.cos(ang) * 126, Math.sin(ang) * 74);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(-16, -16, 32, 32);
          ctx.strokeRect(-16, -16, 32, 32);
          ctx.restore();
        }
      }
      // Royal Cyber Queen crown
      ctx.fillStyle = bp >= 3 ? '#f472b6' : '#facc15';
      ctx.beginPath();
      ctx.moveTo(-70, -56);
      ctx.lineTo(-54, -128);
      ctx.lineTo(-18, -82);
      ctx.lineTo(0, bp >= 2 ? -156 : -142);
      ctx.lineTo(18, -82);
      ctx.lineTo(54, -128);
      ctx.lineTo(70, -56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#c4b5fd' : '#e0e7ff';
      ctx.beginPath();
      ctx.roundRect(-78, -62, 156, 134, 34);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-60, -24, 108, 36, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#f472b6';
      ctx.beginPath();
      ctx.roundRect(-46, -12, 32, 12, 6);
      ctx.roundRect(6, -12, 32, 12, 6);
      ctx.fill();
    } else if (this.opts.stageId === 'metal_dragon') {
      // Final Boss: Armored Metallic Dragon (1 Head -> Fiery P2 -> 3 HEADS P3!)
      // Glowing dorsal steel spine spikes in Phase 2+
      if (bp >= 2) {
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = bp >= 3 ? '#ef4444' : '#f97316';
          ctx.beginPath();
          ctx.moveTo(64, -46 + i * 38);
          ctx.lineTo(106, -34 + i * 38);
          ctx.lineTo(64, -18 + i * 38);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      // Riveted mechanical bat wings
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#334155' : '#475569';
        ctx.beginPath();
        ctx.moveTo(28, -28);
        ctx.lineTo(168, -118 + pulse * 2.5);
        ctx.lineTo(184, 12);
        ctx.lineTo(118, 52);
        ctx.lineTo(52, 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = bp >= 3 ? '#f97316' : '#94a3b8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(40, -18);
        ctx.lineTo(148, -76 + pulse * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;

      // Armored steel neck & chest plates
      ctx.fillStyle = flash ? '#ffffff' : '#64748b';
      ctx.beginPath();
      ctx.roundRect(-52, -70, 126, 196, 44);
      ctx.fill();
      ctx.stroke();
      // Glowing furnace belly core
      ctx.fillStyle = bp >= 3 ? '#ef4444' : '#f97316';
      ctx.beginPath();
      ctx.roundRect(-36, -6, 62, 86, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0e1117';
      for (let gy = 14; gy <= 56; gy += 18) {
        ctx.fillRect(-30, gy, 50, 7);
      }

      const drawDragonHead = (hx: number, hy: number, sc: number, fiery: boolean) => {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.scale(sc, sc);
        // Steel horns
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(-6, -42);
        ctx.lineTo(28, -94);
        ctx.lineTo(24, -36);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Snout & jaw
        ctx.fillStyle = flash ? '#ffffff' : '#cbd5e1';
        ctx.beginPath();
        ctx.roundRect(-92, -36, 134, 62, [22, 16, 18, 22]);
        ctx.fill();
        ctx.stroke();
        // Furnace open jaw glow
        ctx.fillStyle = fiery ? '#facc15' : '#ef4444';
        ctx.beginPath();
        ctx.roundRect(-86, 12, 84, 24, 10);
        ctx.fill();
        ctx.stroke();
        // Metallic teeth
        ctx.fillStyle = '#ffffff';
        for (let tx = -76; tx <= -20; tx += 18) {
          ctx.beginPath();
          ctx.moveTo(tx, 12);
          ctx.lineTo(tx + 7, 25);
          ctx.lineTo(tx + 14, 12);
          ctx.closePath();
          ctx.fill();
        }
        // Visor glowing eye
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(-56, -24, 46, 20, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(-40, -14, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      if (bp >= 3 && !isKo) {
        drawDragonHead(-28, -96 + Math.sin(this.bossAnim * 5) * 9, 0.78, true);
        drawDragonHead(-28, 72 + Math.cos(this.bossAnim * 5) * 9, 0.78, false);
        drawDragonHead(-48, -12, 0.96, true);
      } else {
        drawDragonHead(-32, -48, 1.05, bp >= 2);
      }
    } else {
      // Astra Sphinx (Phase 2 expands emerald scarab crest; Phase 3 radiant golden sun wings!)
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#fef08a' : '#eab308';
        ctx.beginPath();
        ctx.moveTo(46, -10);
        ctx.lineTo(bp >= 3 ? 182 : 156, -86 + pulse);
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
      ctx.rotate(this.bossAnim * (bp >= 2 ? 2.2 : 1.4));
      ctx.strokeStyle = bp >= 3 ? '#ffffff' : '#facc15';
      ctx.lineWidth = 7;
      ctx.strokeRect(-26, -26, 52, 52);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-26, -26, 52, 52);
      ctx.restore();
      // Cobalt body
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#312e81' : '#1d4ed8';
      ctx.beginPath();
      ctx.arc(0, 0, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Gold headdress stripes
      ctx.strokeStyle = bp >= 2 ? '#10b981' : '#facc15';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 62, Math.PI * 0.9, Math.PI * 2.1);
      ctx.stroke();
      // Glowing amber eyes
      ctx.fillStyle = bp >= 3 ? '#ffffff' : '#facc15';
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
      } else if (b.kind === 'feather') {
        ctx.beginPath();
        ctx.ellipse(0, 0, b.radius * 1.35, b.radius * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-b.radius * 0.8, -2.5, b.radius * 1.6, 5);
      } else if (b.kind === 'flame') {
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 2, b.radius * 0.56, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'ember_orb') {
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.55, 0, Math.PI * 2);
        ctx.fill();
        // Little X cross hinting it splits when shot!
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-8, -8);
        ctx.lineTo(8, 8);
        ctx.moveTo(8, -8);
        ctx.lineTo(-8, 8);
        ctx.stroke();
      } else if (b.kind === 'ring') {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.44, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'mine') {
        // Spiked steel sea-mine with blinking red LED
        ctx.fillStyle = '#334155';
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang - 0.18) * (b.radius - 3), Math.sin(ang - 0.18) * (b.radius - 3));
          ctx.lineTo(Math.cos(ang) * (b.radius + 9), Math.sin(ang) * (b.radius + 9));
          ctx.lineTo(Math.cos(ang + 0.18) * (b.radius - 3), Math.sin(ang + 0.18) * (b.radius - 3));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = Math.floor(this.elapsed * 8) % 2 === 0 ? '#ef4444' : '#fca5a5';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'parachute') {
        // Parachute canopy + hanging bomb (pink when parryable!)
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-20, -24);
        ctx.lineTo(-4, -4);
        ctx.moveTo(20, -24);
        ctx.lineTo(4, -4);
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.fillStyle = b.parryable ? '#ff2e97' : '#fef3c7';
        ctx.beginPath();
        ctx.arc(0, -22, 22, Math.PI, 0, false);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = b.parryable ? '#f472b6' : '#1e293b';
        ctx.beginPath();
        ctx.arc(0, 4, b.radius * 0.72, 0, Math.PI * 2);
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
