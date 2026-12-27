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
  solidWall?: boolean; // overhead beam or blocking wall
}

interface RgSpikeZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RgSign {
  x: number;
  y: number;
  title: string;
  subtitle: string;
}

interface RgEnemy {
  id: number;
  kind: 'acorn' | 'flower' | 'bee' | 'mushroom' | 'target_pillar' | 'target_bell' | 'target_dummy';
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
  isTrainingProp?: boolean;
}

interface RgMiniBoss {
  active: boolean;
  awakened: boolean;
  kind: 'stump' | 'golem';
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlash: number;
  attackTimer: number;
  attackCycle: number;
  anim: number;
  mouthOpen: number;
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
  respawnTimer?: number;
  groundRoll?: boolean;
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
const GROUND_Y = 596;
const GRAVITY = 1950;
const INK = '#0e1117';

export class RunGunEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: RunGunOptions;

  private isTutorial: boolean;
  private isCanyon: boolean;
  private isToxic: boolean;
  private isFoundry: boolean;
  private worldW: number;
  private finishX: number;

  private rafId: number | null = null;
  private lastTs = 0;
  private paused = false;
  private finished = false;
  private hudTimer = 0;
  private worldTime = 0;
  private runTime = 0;
  private readyBannerTimer = 1.8;
  private statusBanner = '';
  private statusBannerTimer = 0;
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

  // Pacifist & progress tracking
  private enemiesHit = 0;
  private enemiesKilled = 0;
  private coinsCollected = 0;

  // Entities
  private platforms: RgPlatform[] = [];
  private spikes: RgSpikeZone[] = [];
  private signs: RgSign[] = [];
  private enemies: RgEnemy[] = [];
  private miniBoss: RgMiniBoss | null = null;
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

    this.isTutorial = opts.stageId === 'tutorial';
    this.isCanyon = opts.stageId === 'run_gun_2';
    this.isToxic = opts.stageId === 'run_gun_3';
    this.isFoundry = opts.stageId === 'run_gun_4';
    this.worldW = this.isTutorial ? 4760 : 6800;
    this.finishX = this.isTutorial ? 4460 : 6480;

    this.activeWeapon = opts.primaryWeapon;
    this.secondaryWeapon = opts.secondaryWeapon;
    this.maxHp = opts.equippedCharm === 'extra_heart' || this.isChalice ? 4 : 3;
    this.hp = this.maxHp;

    if (this.isTutorial) {
      this.buildTutorialLevel();
    } else if (this.isCanyon || this.isFoundry) {
      this.buildRunGun2Level();
    } else {
      this.buildRunGun1Level();
    }

    this.resize();
    this.emitHud();
  }

  private buildTutorialLevel(): void {
    // Classic Cuphead-inspired horizontal obstacle & skill room!
    this.signs = [
      { x: 260, y: 210, title: '1. БЕГ И ПРЫЖОК', subtitle: '← → или стик · Пробел / A' },
      { x: 960, y: 195, title: '2. ПРИСЕДАНИЕ', subtitle: 'Удерживай ↓ под балкой' },
      { x: 1470, y: 195, title: '3. ПЛАТФОРМЫ И СПУСК', subtitle: 'Вверх по уступам · ↓ + Прыжок' },
      { x: 1980, y: 195, title: '4. РЫВОК (DASH)', subtitle: 'Прыжок + Shift / B (или ○)' },
      { x: 2610, y: 185, title: '5. СТРЕЛЬБА И ВВЕРХ', subtitle: 'Разбей мишень · ↑ + Огонь по колоколу' },
      { x: 3310, y: 180, title: '6. РОЗОВОЕ ПАРИ!', subtitle: 'Нажми ПРЫЖОК на розовых сферах' },
      { x: 3940, y: 190, title: '7. СУПЕР EX И ВЫХОД', subtitle: 'V / E / Y (△) — и в дверь!' },
    ];

    // Step blocks, crouch beam, platforms, dash gap
    this.platforms = [
      // Section 1: jump crates
      { x: 430, y: 516, w: 96, h: 80, solidWall: true },
      { x: 600, y: 472, w: 105, h: 124, solidWall: true },
      // Section 2: overhead hanging beam (must crouch underneath!)
      { x: 890, y: 310, w: 280, h: 196, solidWall: true },
      // Section 3: multi-tier platforms to climb and drop through
      { x: 1320, y: 468, w: 210, h: 24 },
      { x: 1500, y: 368, w: 220, h: 24 },
      // Section 4: dash bridge ledges over spike pit
      { x: 1800, y: 476, w: 170, h: 120, solidWall: true },
      { x: 2190, y: 476, w: 170, h: 120, solidWall: true },
      // Section 5: crate to reach bell / shoot up
      { x: 2740, y: 486, w: 140, h: 22 },
      // Section 6: entry step for 3-orb parry chain
      { x: 3040, y: 468, w: 130, h: 128, solidWall: true },
      { x: 3640, y: 468, w: 130, h: 128, solidWall: true },
    ];

    // Floor spike beds (tutorial gently bounces & heals instead of killing)
    this.spikes = [
      { x: 1975, y: GROUND_Y - 26, w: 210, h: 26 },
      { x: 3175, y: GROUND_Y - 26, w: 460, h: 26 },
    ];

    let eid = 1;
    // Target Cylinder Pillar blocking path in Section 5
    this.enemies.push({
      id: eid++,
      kind: 'target_pillar',
      x: 2540,
      y: GROUND_Y - 120,
      baseY: GROUND_Y - 120,
      minX: 2540,
      maxX: 2540,
      vx: 0,
      w: 76,
      h: 240,
      hp: 110,
      maxHp: 110,
      alive: true,
      hitFlash: 0,
      shootCd: 999,
      anim: 0,
      facing: -1,
      isTrainingProp: true,
    });

    // Overhead Bell Target in Section 5 (shoot up!)
    this.enemies.push({
      id: eid++,
      kind: 'target_bell',
      x: 2810,
      y: 230,
      baseY: 230,
      minX: 2810,
      maxX: 2810,
      vx: 0,
      w: 68,
      h: 72,
      hp: 65,
      maxHp: 65,
      alive: true,
      hitFlash: 0,
      shootCd: 999,
      anim: 0,
      facing: -1,
      isTrainingProp: true,
    });

    // Armored Training Dummy before the Exit Door
    this.enemies.push({
      id: eid++,
      kind: 'target_dummy',
      x: 4050,
      y: GROUND_Y - 110,
      baseY: GROUND_Y - 110,
      minX: 4050,
      maxX: 4050,
      vx: 0,
      w: 84,
      h: 220,
      hp: 220,
      maxHp: 220,
      alive: true,
      hitFlash: 0,
      shootCd: 999,
      anim: 0,
      facing: -1,
      isTrainingProp: true,
    });

    // 3 Pink Parryable Crystals across the chasm (auto-respawn so you can chain endlessly!)
    const parryXs = [3255, 3405, 3555];
    for (let i = 0; i < parryXs.length; i++) {
      this.hazards.push({
        x: parryXs[i],
        y: 345,
        baseY: 345,
        vx: 0,
        vy: 0,
        radius: 26,
        parryable: true,
        color: '#f472b6',
        life: 9999,
        isOrb: true,
        phase: i * 1.1,
      });
    }
  }

  private buildRunGun1Level(): void {
    // Forest Follies style — 6800px long with 5 coins, pink orbs, and Giant Tree Stump Mini-Boss!
    this.platforms = [
      { x: 420, y: 468, w: 220, h: 24 },
      { x: 760, y: 378, w: 210, h: 24 },
      { x: 1090, y: 454, w: 240, h: 24 },
      { x: 1480, y: 398, w: 250, h: 24 },
      { x: 1850, y: 472, w: 210, h: 24 },
      { x: 2140, y: 360, w: 260, h: 24 },
      { x: 2540, y: 454, w: 240, h: 24 },
      { x: 2890, y: 368, w: 260, h: 24 },
      { x: 3250, y: 448, w: 230, h: 24 },
      { x: 3620, y: 362, w: 250, h: 24 },
      { x: 3980, y: 462, w: 240, h: 24 },
      { x: 4340, y: 374, w: 260, h: 24 },
      { x: 4720, y: 452, w: 220, h: 24 },
      // High pacifist canopy platforms above Mini-Boss arena!
      { x: 5260, y: 348, w: 210, h: 22 },
      { x: 5560, y: 274, w: 220, h: 22 },
      { x: 5940, y: 366, w: 210, h: 22 },
    ];

    this.spikes = [
      { x: 1350, y: GROUND_Y - 22, w: 120, h: 22 },
      { x: 2790, y: GROUND_Y - 22, w: 130, h: 22 },
      { x: 4230, y: GROUND_Y - 22, w: 140, h: 22 },
    ];

    this.coins = [
      { id: 1, x: 865, y: 322, collected: false, bob: 0 },
      { id: 2, x: 2270, y: 302, collected: false, bob: 1.1 },
      { id: 3, x: 3020, y: 310, collected: false, bob: 2.2 },
      { id: 4, x: 3745, y: 306, collected: false, bob: 3.3 },
      { id: 5, x: 4470, y: 316, collected: false, bob: 4.4 },
    ];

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
        shootCd: 1.6 + Math.random() * 1.3,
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
        vx: -120,
        w: 50,
        h: 44,
        hp: 80,
        maxHp: 80,
        alive: true,
        hitFlash: 0,
        shootCd: 2.2,
        anim: Math.random() * 6,
        facing: -1,
      });
    };

    addGround('acorn', 580, 440, 760, 80, -95);
    addGround('flower', 990, 850, 1180, 115, 80);
    addBee(1280, 315, 1100, 1520);
    addGround('mushroom', 1620, 1490, 1820, 100, -90);
    addGround('acorn', 1980, 1830, 2150, 90, -110);
    addBee(2340, 260, 2120, 2560);
    addGround('flower', 2580, 2400, 2750, 120, 75);
    addGround('mushroom', 3100, 2940, 3300, 105, -100);
    addBee(3480, 295, 3240, 3680);
    addGround('acorn', 3760, 3540, 3960, 95, -120);
    addGround('flower', 4060, 3900, 4200, 125, -80);
    addBee(4480, 250, 4260, 4700);
    addGround('mushroom', 4740, 4520, 4920, 110, -105);

    const orbSpots = [
      { x: 680, y: 315 },
      { x: 1410, y: 325 },
      { x: 2040, y: 315 },
      { x: 2855, y: 300 },
      { x: 3500, y: 325 },
      { x: 4300, y: 305 },
      { x: 5830, y: 245 }, // High pacifist bounce orb above Mini-Boss!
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
        phase: i * 1.3,
      });
    }

    this.miniBoss = {
      active: true,
      awakened: false,
      kind: 'stump',
      name: 'Лесной Пень-Страж',
      x: 5760,
      y: GROUND_Y - 108,
      w: 146,
      h: 216,
      hp: 680,
      maxHp: 680,
      alive: true,
      hitFlash: 0,
      attackTimer: 1.3,
      attackCycle: 0,
      anim: 0,
      mouthOpen: 0,
    };
  }

  private buildRunGun2Level(): void {
    // Sunset Canyon Ruins — 6800px long, vertical canyon steps, wasps, and Stone Golem Mini-Boss!
    this.platforms = [
      { x: 380, y: 482, w: 210, h: 24 },
      { x: 680, y: 396, w: 210, h: 24 },
      { x: 1000, y: 318, w: 210, h: 24 },
      { x: 1360, y: 446, w: 240, h: 24 },
      { x: 1720, y: 356, w: 240, h: 24 },
      { x: 2080, y: 470, w: 230, h: 24 },
      { x: 2440, y: 368, w: 240, h: 24 },
      { x: 2820, y: 454, w: 250, h: 24 },
      { x: 3200, y: 344, w: 250, h: 24 },
      { x: 3580, y: 444, w: 230, h: 24 },
      { x: 3950, y: 358, w: 250, h: 24 },
      { x: 4320, y: 462, w: 240, h: 24 },
      { x: 4690, y: 380, w: 230, h: 24 },
      // High canyon bridges over the Mini-Boss!
      { x: 5250, y: 346, w: 210, h: 22 },
      { x: 5560, y: 268, w: 220, h: 22 },
      { x: 5940, y: 362, w: 210, h: 22 },
    ];

    this.spikes = [
      { x: 880, y: GROUND_Y - 24, w: 150, h: 24 },
      { x: 1920, y: GROUND_Y - 24, w: 150, h: 24 },
      { x: 3060, y: GROUND_Y - 24, w: 170, h: 24 },
      { x: 4180, y: GROUND_Y - 24, w: 150, h: 24 },
    ];

    this.coins = [
      { id: 1, x: 1105, y: 262, collected: false, bob: 0.4 },
      { id: 2, x: 1840, y: 298, collected: false, bob: 1.4 },
      { id: 3, x: 2560, y: 312, collected: false, bob: 2.3 },
      { id: 4, x: 3325, y: 288, collected: false, bob: 3.1 },
      { id: 5, x: 4075, y: 300, collected: false, bob: 4.2 },
    ];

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
        shootCd: 1.3 + Math.random() * 1.1,
        anim: Math.random() * 6,
        facing: -1,
      });
    };
    const addBee = (x: number, y: number, minX: number, maxX: number, vx = -140) => {
      this.enemies.push({
        id: eid++,
        kind: 'bee',
        x,
        y,
        baseY: y,
        minX,
        maxX,
        vx,
        w: 50,
        h: 44,
        hp: 95,
        maxHp: 95,
        alive: true,
        hitFlash: 0,
        shootCd: 1.8,
        anim: Math.random() * 6,
        facing: -1,
      });
    };

    addGround('mushroom', 540, 400, 740, 100, -110);
    addBee(940, 260, 740, 1180, -145);
    addGround('flower', 1460, 1240, 1680, 130, 85);
    addBee(1760, 250, 1540, 1980, 150);
    addGround('acorn', 2180, 2090, 2440, 105, -135);
    addGround('mushroom', 2680, 2500, 2940, 115, 115);
    addBee(3140, 245, 2920, 3420, -150);
    addGround('flower', 3520, 3300, 3760, 135, -80);
    addBee(3920, 260, 3720, 4150, 155);
    addGround('acorn', 4420, 4340, 4680, 110, -140);
    addGround('flower', 4800, 4660, 4960, 135, 90);

    const orbSpots = [
      { x: 955, y: 295 },
      { x: 1995, y: 310 },
      { x: 2740, y: 280 },
      { x: 3145, y: 295 },
      { x: 3860, y: 290 },
      { x: 4255, y: 300 },
      { x: 5835, y: 238 }, // High pacifist bounce orb above Mini-Boss!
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

    this.miniBoss = {
      active: true,
      awakened: false,
      kind: 'golem',
      name: 'Скальный Голем',
      x: 5760,
      y: GROUND_Y - 115,
      w: 152,
      h: 230,
      hp: 840,
      maxHp: 840,
      alive: true,
      hitFlash: 0,
      attackTimer: 1.1,
      attackCycle: 0,
      anim: 0,
      mouthOpen: 0,
    };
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

  private setBanner(text: string, duration = 1.6): void {
    this.statusBanner = text;
    this.statusBannerTimer = duration;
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
    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) this.statusBanner = '';
    }
    this.runTime += dt;

    if (this.opts.equippedCharm === 'coffee_ex') {
      this.exCharge = Math.min(500, this.exCharge + dt * 16);
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateMiniBoss(dt);
    this.updateBullets(dt);
    this.updateHazards(dt);
    this.updateCoins(dt);
    this.updateParticles(dt);

    // Smooth forward-biased camera
    const targetCam = Math.max(0, Math.min(this.worldW - VIEW_W, this.px - VIEW_W * 0.36));
    this.camX += (targetCam - this.camX) * Math.min(1, dt * 7);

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

    const faceThreshold = this.grounded ? 0.24 : 0.3;
    if (Math.abs(inp.moveX) > faceThreshold) {
      this.facing = inp.moveX > 0 ? 1 : -1;
    }

    // Dash / Ms. Chalice dash-parry
    if (inp.dashPressed && this.dashCd <= 0 && this.dashTimer <= 0) {
      this.dashTimer = 0.21;
      this.dashCd = 0.52;
      this.dashDir = Math.abs(inp.moveX) > faceThreshold ? (inp.moveX > 0 ? 1 : -1) : this.facing;
      this.pvy = 0;
      arcadeAudio.dash();
      this.spawnBurst(this.px, this.py, this.isChalice ? '#f472b6' : '#e2e8f0', 8, 170);
    }

    this.ducking = this.grounded && inp.duckHeld && this.dashTimer <= 0;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.pvx = this.dashDir * 810;
      this.pvy = 0;
    } else {
      // Allow slow duck-crawl in tutorial under overhead beam (and general flexibility)
      const moveSpeed = this.ducking ? 175 : 395;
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
        this.pvy = this.isChalice ? -720 : -800;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpsUsed = 1;
        arcadeAudio.jump();
        this.spawnBurst(this.px, this.py + 52, '#ffffff', 6, 130);
      } else if (this.isChalice && this.jumpsUsed < 2) {
        this.pvy = -600;
        this.jumpsUsed = 2;
        arcadeAudio.jump();
        this.spawnBurst(this.px, this.py + 44, '#fde047', 8, 150);
      } else {
        this.tryParry(false);
      }
    }

    if (this.isChalice && this.dashTimer > 0) {
      this.tryParry(true);
    } else if (!this.isChalice && this.hasAutoParry && !this.grounded && this.pvy > -180) {
      this.tryParry(false);
    }

    const prevX = this.px;
    const prevY = this.py;
    if (this.dashTimer <= 0) {
      this.pvy += GRAVITY * dt;
      if (!inp.jumpHeld && this.pvy < -320) {
        this.pvy += GRAVITY * 0.85 * dt;
      }
    }

    this.px = Math.max(40, Math.min(this.worldW - 44, this.px + this.pvx * dt));
    this.py += this.pvy * dt;

    // Solid blocks horizontal collision + top landing (for Tutorial overhead beam & step blocks)
    const halfW = 24;
    const topY = this.py - (this.ducking ? 26 : 56);
    const botY = this.py + 58;
    for (const p of this.platforms) {
      if (!p.solidWall) continue;
      // Overhead hanging beam check (y + h above floor > 60)
      const overlapX = this.px + halfW > p.x && this.px - halfW < p.x + p.w;
      if (overlapX && botY > p.y && topY < p.y + p.h) {
        // Was player standing above it?
        if (prevY + 58 <= p.y + 14 && this.pvy >= 0) {
          this.py = p.y - 58;
          this.pvy = 0;
          this.grounded = true;
        } else if (prevX + halfW <= p.x + 8) {
          this.px = p.x - halfW;
        } else if (prevX - halfW >= p.x + p.w - 8) {
          this.px = p.x + p.w + halfW;
        } else if (this.pvy < 0) {
          this.py = p.y + p.h + 56;
          this.pvy = 0;
        }
      }
    }

    // Blocking training targets in Tutorial so you must shoot them down to proceed!
    if (this.isTutorial) {
      for (const e of this.enemies) {
        if (!e.alive || e.kind !== 'target_pillar') continue;
        if (Math.abs(this.px - e.x) < e.w * 0.5 + 24 && this.py + 58 > e.y - e.h * 0.5) {
          if (this.px < e.x) this.px = e.x - e.w * 0.5 - 24;
          else this.px = e.x + e.w * 0.5 + 24;
        }
      }
    }

    // One-way wooden/stone platforms
    this.grounded = this.grounded || false;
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

    // Spike bed collision
    for (const s of this.spikes) {
      if (
        this.px + 18 > s.x &&
        this.px - 18 < s.x + s.w &&
        this.py + 58 > s.y + 4
      ) {
        this.hurtPlayer(this.px);
        this.pvy = -660;
        break;
      }
    }

    if (Math.abs(this.pvx) > 20 && this.grounded) {
      this.walkAnim += dt * 13;
    }

    // Weapons
    const wantsShoot = inp.shootHeld || (this.isTutorial ? inp.shootHeld : this.opts.autoFire);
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

    // Finish gate / Tutorial exit door check!
    if (this.px >= this.finishX) {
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
      if (h.respawnTimer && h.respawnTimer > 0) continue;
      const dist = Math.hypot(h.x - this.px, h.y - (this.py + 8));
      if (dist <= h.radius + (isDashParry ? 68 : 60)) {
        this.parries += 1;
        this.exCharge = Math.min(500, this.exCharge + 100);
        this.pvy = -680;
        this.jumpsUsed = 1;
        this.hitStop = 0.065;
        arcadeAudio.parry();
        this.spawnBurst(h.x, h.y, '#f472b6', 14, 240);
        if (h.isOrb) {
          h.parried = true;
          if (this.isTutorial) {
            h.respawnTimer = 0.85;
            this.setBanner('ПАРИ! +1 EX КАРТА!', 1.0);
          }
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

    if (this.isTutorial) {
      // Safe training room: bounce and refresh HP so players never lose training!
      this.invulnTimer = 1.0;
      this.shakeMag = 7;
      this.pvy = -420;
      this.pvx = this.px < sourceX ? -200 : 200;
      this.hp = this.maxHp;
      arcadeAudio.playerHurt();
      this.spawnBurst(this.px, this.py, '#facc15', 10, 190);
      this.setBanner('Осторожнее! Попробуй ещё раз!', 1.1);
      return;
    }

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
      if (e.isTrainingProp) continue;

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
          e.shootCd = this.isFoundry ? 1.85 : this.isToxic ? 2.0 : this.isCanyon ? 2.15 : 2.6;
          const isPink = Math.random() < 0.35;
          const dir = this.px >= e.x ? 1 : -1;
          this.hazards.push({
            x: e.x + dir * 20,
            y: e.y - 20,
            vx: dir * (this.isFoundry ? 330 : this.isToxic ? 310 : this.isCanyon ? 295 : 265),
            vy: -90,
            radius: 13,
            parryable: isPink,
            color: isPink ? '#f472b6' : '#a3e635',
            life: 2.8,
          });
        }
      }

      if (
        Math.abs(this.px - e.x) < e.w * 0.48 + 20 &&
        Math.abs(this.py + 8 - e.y) < e.h * 0.46 + 34
      ) {
        this.hurtPlayer(e.x);
      }
    }
  }

  private updateMiniBoss(dt: number): void {
    const mb = this.miniBoss;
    if (!mb || !mb.active || !mb.alive) return;

    mb.anim += dt;
    mb.hitFlash = Math.max(0, mb.hitFlash - dt);
    mb.mouthOpen = Math.max(0, mb.mouthOpen - dt);

    if (!mb.awakened) {
      if (this.px >= 4920) {
        mb.awakened = true;
        this.shakeMag = 9;
        arcadeAudio.bossPhase();
        this.setBanner(`МИНИ-БОСС: ${mb.name.toUpperCase()}!`, 2.0);
      } else {
        return;
      }
    }

    // Contact damage against Mini-Boss body (jumping high over platforms dodges cleanly!)
    if (
      Math.abs(this.px - mb.x) < mb.w * 0.45 + 16 &&
      Math.abs(this.py - mb.y) < mb.h * 0.46 + 24
    ) {
      this.hurtPlayer(mb.x);
    }

    // Don't shoot after player already passed well behind it
    if (this.px > mb.x + 280) return;

    mb.attackTimer -= dt;
    if (mb.attackTimer <= 0) {
      mb.attackCycle += 1;
      mb.mouthOpen = 0.38;

      if (mb.kind === 'stump') {
        mb.attackTimer = 1.45;
        if (mb.attackCycle % 2 === 1) {
          // Rolling spiky acorns along ground
          this.hazards.push({
            x: mb.x - 62,
            y: GROUND_Y - 22,
            vx: -340,
            vy: 0,
            radius: 20,
            parryable: false,
            color: '#92400e',
            life: 3.4,
            groundRoll: true,
          });
        } else {
          // Spread burst with 1 parryable pink butterfly shot!
          const angles = [-2.9, -2.55, -2.2];
          angles.forEach((a, idx) => {
            const pink = idx === 1;
            this.hazards.push({
              x: mb.x - 54,
              y: mb.y - 34,
              vx: Math.cos(a) * 320,
              vy: Math.sin(a) * 320,
              radius: pink ? 16 : 13,
              parryable: pink,
              color: pink ? '#f472b6' : '#22c55e',
              life: 3.0,
              groundRoll: true,
            });
          });
        }
      } else {
        // Canyon Stone Golem attacks
        mb.attackTimer = 1.25;
        if (mb.attackCycle % 2 === 1) {
          // Fast rolling canyon boulder along the ground
          this.hazards.push({
            x: mb.x - 68,
            y: GROUND_Y - 26,
            vx: -395,
            vy: 0,
            radius: 24,
            parryable: false,
            color: '#78350f',
            life: 3.3,
            groundRoll: true,
          });
        } else {
          // Triple arcing lava/crystal volleys (middle is pink parryable!)
          [-1, 0, 1].forEach((slot) => {
            const pink = slot === 0;
            this.hazards.push({
              x: mb.x - 50,
              y: mb.y - 50,
              vx: -280 - slot * 55,
              vy: -360 - Math.abs(slot) * 45,
              radius: pink ? 17 : 14,
              parryable: pink,
              color: pink ? '#f472b6' : '#f97316',
              life: 3.2,
            });
          });
        }
      }
    }
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      if (b.homing) {
        let target: { x: number; y: number } | null = null;
        let bestD = 540;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d < bestD) {
            bestD = d;
            target = e;
          }
        }
        if (this.miniBoss && this.miniBoss.alive && this.miniBoss.awakened) {
          const d = Math.hypot(this.miniBoss.x - b.x, this.miniBoss.y - b.y);
          if (d < bestD) {
            target = this.miniBoss;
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

      // Hit Mini-Boss
      const mb = this.miniBoss;
      if (!remove && mb && mb.alive && mb.awakened) {
        if (
          Math.abs(b.x - mb.x) <= mb.w * 0.5 + b.radius &&
          Math.abs(b.y - mb.y) <= mb.h * 0.5 + b.radius
        ) {
          this.enemiesHit += 1;
          mb.hp = Math.max(0, mb.hp - b.damage);
          mb.hitFlash = 0.08;
          this.exCharge = Math.min(500, this.exCharge + 5);
          this.spawnBurst(b.x, b.y, b.color, 6, 170);
          if (mb.hp <= 0) {
            mb.alive = false;
            this.enemiesKilled += 1;
            this.shakeMag = 14;
            arcadeAudio.bossPhase();
            this.setBanner(`${mb.name.toUpperCase()} ПОВЕРЖЕН!`, 1.8);
            this.spawnBurst(mb.x, mb.y, '#fbbf24', 32, 340);
            this.spawnBurst(mb.x, mb.y, '#f97316', 24, 280);
          }
          if (!b.pierce) remove = true;
        }
      }

      // Hit regular enemies or training props
      if (!remove) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const hit =
            Math.abs(b.x - e.x) <= e.w * 0.5 + b.radius &&
            Math.abs(b.y - e.y) <= e.h * 0.5 + b.radius;
          if (hit) {
            if (!e.isTrainingProp) this.enemiesHit += 1;
            e.hp -= b.damage;
            e.hitFlash = 0.09;
            this.exCharge = Math.min(500, this.exCharge + (e.isTrainingProp ? 12 : 4));
            this.spawnBurst(b.x, b.y, b.color, 5, 160);
            if (e.hp <= 0) {
              e.alive = false;
              if (!e.isTrainingProp) this.enemiesKilled += 1;
              arcadeAudio.bossPhase();
              this.spawnBurst(e.x, e.y, '#fbbf24', 18, 280);
              if (e.kind === 'target_bell') {
                this.setBanner('КОЛОКОЛ ЗВЕНИТ! ОТЛИЧНО!', 1.1);
              } else if (e.kind === 'target_dummy') {
                this.setBanner('ПУТЬ К ВЫХОДУ ОТКРЫТ!', 1.4);
              }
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
        if (h.respawnTimer && h.respawnTimer > 0) {
          h.respawnTimer = Math.max(0, h.respawnTimer - dt);
        }
        h.y = (h.baseY ?? h.y) + Math.sin(this.worldTime * 3.4 + (h.phase ?? 0)) * 18;
        continue;
      }
      h.life -= dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (!h.groundRoll) {
        h.vy += 280 * dt;
      }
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

    if (this.isTutorial) {
      this.opts.onFinish({
        stageId: 'tutorial',
        difficulty: this.opts.difficulty,
        won,
        timeSec: this.runTime,
        parries: this.parries,
        damageTaken: 0,
        maxHp: this.maxHp,
        exUsed: this.exUsed,
        bossHpPercentLeft: 0,
        grade: 'A+',
        coinsEarned: won ? 1 : 0, // +1 coin for Tutorial!
        firstTimeClear: false,
        expertJustUnlocked: false,
      });
      return;
    }

    const isPacifist = won && this.enemiesHit === 0 && this.enemiesKilled === 0;
    let grade: Grade = 'C';
    if (isPacifist) {
      grade = 'P';
    } else if (won) {
      if (this.damageTaken === 0 && this.runTime < 85) grade = 'S';
      else if (this.damageTaken <= 1) grade = 'A+';
      else if (this.damageTaken === 2) grade = 'A';
      else grade = 'B';
    }

    const progressPct = Math.round(Math.min(100, (this.px / this.finishX) * 100));
    this.opts.onFinish({
      stageId: this.opts.stageId,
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

  private getTutorialHudHint(): { text: string; progress: string } {
    if (this.px < 780) return { text: 'Беги вправо и перепрыгни ящики (Пробел / A)', progress: '1/7' };
    if (this.px < 1260) return { text: 'Удерживай ↓ (Вниз), чтобы проползти под балкой', progress: '2/7' };
    if (this.px < 1780) return { text: 'Запрыгни на платформы и спустись (↓ + Прыжок)', progress: '3/7' };
    if (this.px < 2350) return { text: 'Прыгни и сделай Рывок (Shift / B) через шипы!', progress: '4/7' };
    if (this.px < 3020) return { text: 'Разбей столб и стреляй вверх (↑ + Огонь) в колокол', progress: '5/7' };
    if (this.px < 3720) return { text: 'Прыгни ещё раз в воздухе на розовых сферах (Пари)!', progress: '6/7' };
    return { text: 'Выпусти Супер EX (V / E / △) по мишени и иди в ВЫХОД!', progress: '7/7' };
  }

  private emitHud(): void {
    const progress = Math.max(0, Math.min(100, (this.px / this.finishX) * 100));
    const mb = this.miniBoss;
    const showMb = Boolean(mb && mb.awakened && mb.alive);
    const tutHint = this.isTutorial ? this.getTutorialHudHint() : null;

    this.opts.onHudUpdate({
      stageId: this.opts.stageId,
      difficulty: this.opts.difficulty,
      playerHp: this.hp,
      playerMaxHp: this.maxHp,
      exCharge: this.exCharge,
      activeWeapon: this.activeWeapon,
      secondaryWeapon: this.secondaryWeapon,
      bossName: this.isTutorial
        ? 'Тренировка Капхеда'
        : this.isFoundry
          ? 'Угольный завод'
          : this.isToxic
            ? 'Токсичный порт'
            : this.isCanyon
              ? 'Скалистый каньон'
              : 'Лесной забег',
      bossHp: 1,
      bossMaxHp: 1,
      bossPhase: 1,
      bossTotalPhases: 1,
      timeSec: this.runTime,
      parries: this.parries,
      tutorialStep: this.isTutorial ? Number(tutHint!.progress[0]) : undefined,
      tutorialText: tutHint?.text,
      tutorialProgress: tutHint?.progress,
      runGunProgress: progress,
      runGunCoins: this.coinsCollected,
      pacifistIntact: this.enemiesHit === 0 && this.enemiesKilled === 0,
      miniBossName: showMb ? mb!.name : undefined,
      miniBossHp: showMb ? mb!.hp : undefined,
      miniBossMaxHp: showMb ? mb!.maxHp : undefined,
      statusBanner:
        this.statusBanner ||
        (this.readyBannerTimer > 0
          ? this.isTutorial
            ? 'ДОБРО ПОЖАЛОВАТЬ НА ТРЕНИРОВКУ!'
            : 'БЕГИ К ФИНИШУ!'
          : this.won && this.finishHoldTimer > 0
            ? this.isTutorial
              ? 'ОБУЧЕНИЕ ПРОЙДЕНО! +1 МОНЕТА'
              : this.enemiesHit === 0 && this.enemiesKilled === 0
                ? 'РАНГ P · ПАЦИФИСТ!'
                : 'ФИНИШ!'
            : undefined),
    });
  }

  private render(): void {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const scale = Math.min(cw / VIEW_W, ch / VIEW_H);
    const ox = (cw - VIEW_W * scale) / 2;
    const oy = (ch - VIEW_H * scale) / 2;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, ch);
    if (this.isTutorial) {
      bgGrad.addColorStop(0, '#fef3c7');
      bgGrad.addColorStop(0.75, '#fde68a');
      bgGrad.addColorStop(1, '#78350f');
    } else if (this.isFoundry) {
      bgGrad.addColorStop(0, '#450a0a');
      bgGrad.addColorStop(0.65, '#991b1b');
      bgGrad.addColorStop(1, '#1c1917');
    } else if (this.isToxic) {
      bgGrad.addColorStop(0, '#0f172a');
      bgGrad.addColorStop(0.6, '#115e59');
      bgGrad.addColorStop(1, '#064e3b');
    } else if (this.isCanyon) {
      bgGrad.addColorStop(0, '#c2410c');
      bgGrad.addColorStop(0.65, '#fb923c');
      bgGrad.addColorStop(1, '#451a03');
    } else {
      bgGrad.addColorStop(0, '#38bdf8');
      bgGrad.addColorStop(0.75, '#bae6fd');
      bgGrad.addColorStop(1, '#15803d');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cw, ch);

    const floorPx = oy + GROUND_Y * scale;
    if (floorPx < ch) {
      ctx.fillStyle = this.isTutorial
        ? '#78350f'
        : this.isFoundry
          ? '#292524'
          : this.isToxic
            ? '#065f46'
            : this.isCanyon
              ? '#7c2d12'
              : '#15803d';
      ctx.fillRect(0, floorPx, cw, ch - floorPx);
      ctx.fillStyle = this.isTutorial
        ? '#b45309'
        : this.isFoundry
          ? '#f97316'
          : this.isToxic
            ? '#10b981'
            : this.isCanyon
              ? '#ea580c'
              : '#4ade80';
      ctx.fillRect(0, floorPx, cw, Math.max(4, 12 * scale));
    }

    ctx.save();
    const sx = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const sy = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    ctx.translate(ox + sx * scale, oy + sy * scale);
    ctx.scale(scale, scale);

    if (this.isTutorial) {
      this.drawTutorialBackdrop(ctx);
    } else {
      this.drawRunGunBackdrop(ctx);
    }

    ctx.save();
    ctx.translate(-this.camX, 0);

    // Tutorial wooden signposts / chalkboards
    for (const sign of this.signs) {
      this.drawTutorialSign(ctx, sign);
    }

    // Platforms & solid blocks
    for (const p of this.platforms) {
      if (p.solidWall) {
        ctx.fillStyle = '#92400e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 8);
        ctx.fill();
        ctx.stroke();
        // Diagonal timber grain stripes
        ctx.strokeStyle = 'rgba(14,17,23,0.22)';
        ctx.lineWidth = 3;
        for (let bx = p.x + 22; bx < p.x + p.w - 10; bx += 38) {
          ctx.beginPath();
          ctx.moveTo(bx, p.y + 8);
          ctx.lineTo(bx - 12, p.y + p.h - 8);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = this.isCanyon ? '#78350f' : '#92400e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = this.isTutorial ? '#d97706' : this.isCanyon ? '#f97316' : '#4ade80';
        ctx.beginPath();
        ctx.roundRect(p.x - 4, p.y - 6, p.w + 8, 12, 6);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Spikes
    for (const s of this.spikes) {
      const count = Math.max(2, Math.floor(s.w / 22));
      const sw = s.w / count;
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      for (let i = 0; i < count; i++) {
        const sx0 = s.x + i * sw;
        ctx.beginPath();
        ctx.moveTo(sx0, s.y + s.h);
        ctx.lineTo(sx0 + sw * 0.5, s.y);
        ctx.lineTo(sx0 + sw, s.y + s.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Finish Flag Gate or Tutorial Exit Door!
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

    // Enemies & Training Targets
    for (const e of this.enemies) {
      if (!e.alive) continue;
      this.drawEnemy(ctx, e);
    }

    // Mini-Boss!
    if (this.miniBoss && this.miniBoss.alive) {
      this.drawMiniBoss(ctx, this.miniBoss);
    }

    // Hazards & Pink Parry Orbs
    for (const h of this.hazards) {
      if (h.respawnTimer && h.respawnTimer > 0) {
        // Ghost outline while recharging parry crystal in tutorial
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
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

  private drawTutorialBackdrop(ctx: CanvasRenderingContext2D): void {
    // Warm Cuphead Elder Kettle vintage parchment & wooden wall beams
    ctx.fillStyle = 'rgba(217, 119, 6, 0.14)';
    for (let x = -100; x <= VIEW_W + 200; x += 220) {
      const px = x - ((this.camX * 0.35) % 220);
      ctx.fillRect(px, 0, 28, GROUND_Y);
    }
    ctx.fillStyle = 'rgba(180, 83, 9, 0.12)';
    ctx.fillRect(-100, 68, VIEW_W + 200, 24);

    // Subtle vintage halftone dots & parchment windows
    ctx.fillStyle = 'rgba(255, 251, 235, 0.55)';
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      const wx = ((i * 340 - this.camX * 0.25) % (VIEW_W + 400) + (VIEW_W + 400)) % (VIEW_W + 400) - 180;
      ctx.fillRect(wx, 125, 110, 145);
      ctx.strokeRect(wx, 125, 110, 145);
    }

    // Hanging warm studio lamps along ceiling beam
    for (let i = 0; i < 4; i++) {
      const lx = ((i * 440 - this.camX * 0.45) % (VIEW_W + 440) + (VIEW_W + 440)) % (VIEW_W + 440) - 120;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
      ctx.beginPath();
      ctx.moveTo(lx - 18, 92);
      ctx.lineTo(lx - 115, GROUND_Y);
      ctx.lineTo(lx + 115, GROUND_Y);
      ctx.lineTo(lx + 18, 92);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(lx, 96, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Wooden floorboard surface with plank seams
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-100, GROUND_Y, VIEW_W + 200, 160);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-100, GROUND_Y - 4, VIEW_W + 200, 22);
    ctx.strokeStyle = 'rgba(14, 17, 23, 0.35)';
    ctx.lineWidth = 2.5;
    for (let x = -100; x <= VIEW_W + 200; x += 140) {
      const px = x - ((this.camX * 1.0) % 140);
      ctx.beginPath();
      ctx.moveTo(px, GROUND_Y + 18);
      ctx.lineTo(px - 28, GROUND_Y + 140);
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-100, GROUND_Y);
    ctx.lineTo(VIEW_W + 200, GROUND_Y);
    ctx.stroke();
  }

  private drawTutorialSign(ctx: CanvasRenderingContext2D, sign: RgSign): void {
    // Hanging chalkboard sign in Cuphead Tutorial style
    ctx.save();
    ctx.translate(sign.x, sign.y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-110, -220);
    ctx.lineTo(-110, -40);
    ctx.moveTo(110, -220);
    ctx.lineTo(110, -40);
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-155, -45, 310, 86, 14);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sign.title, 0, -11);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 14px sans-serif';
    ctx.fillText(sign.subtitle, 0, 19);
    ctx.restore();
  }

  private drawRunGunBackdrop(ctx: CanvasRenderingContext2D): void {
    // Sun / Sunset disc
    ctx.fillStyle = this.isCanyon ? 'rgba(254, 240, 138, 0.88)' : 'rgba(254, 240, 138, 0.8)';
    ctx.beginPath();
    ctx.arc(980, this.isCanyon ? 185 : 140, this.isCanyon ? 84 : 68, 0, Math.PI * 2);
    ctx.fill();

    // Parallax fluffy clouds
    ctx.fillStyle = this.isCanyon ? 'rgba(254, 215, 170, 0.72)' : 'rgba(255,255,255,0.88)';
    for (let i = 0; i < 8; i++) {
      const cx = ((i * 290 - this.camX * 0.16) % (VIEW_W + 400) + (VIEW_W + 400)) % (VIEW_W + 400) - 200;
      const cy = 92 + (i % 3) * 48;
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.arc(cx + 34, cy - 12, 34, 0, Math.PI * 2);
      ctx.arc(cx + 68, cy, 38, 0, Math.PI * 2);
      ctx.fill();
    }

    // Far hazy mountain peaks behind hills
    ctx.fillStyle = this.isCanyon ? 'rgba(124, 45, 18, 0.35)' : 'rgba(16, 185, 129, 0.35)';
    ctx.beginPath();
    ctx.moveTo(-100, GROUND_Y);
    for (let x = -100; x <= VIEW_W + 300; x += 280) {
      const mx = x - ((this.camX * 0.12) % 280);
      ctx.lineTo(mx + 140, 240 + ((x / 280) % 2) * 45);
      ctx.lineTo(mx + 280, GROUND_Y - 110);
    }
    ctx.lineTo(VIEW_W + 300, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Distant hills or canyon mesas
    ctx.fillStyle = this.isCanyon ? '#9a3412' : '#4ade80';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-100, GROUND_Y);
    for (let x = -100; x <= VIEW_W + 200; x += 260) {
      const hx = x - ((this.camX * 0.25) % 260);
      if (this.isCanyon) {
        ctx.lineTo(hx + 40, 380);
        ctx.lineTo(hx + 180, 380);
        ctx.lineTo(hx + 240, GROUND_Y - 70);
      } else {
        ctx.quadraticCurveTo(hx + 130, 390 + Math.sin(x * 0.01) * 32, hx + 260, GROUND_Y - 120);
      }
    }
    ctx.lineTo(VIEW_W + 200, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Stylized pine trees or desert cacti
    for (let i = 0; i < 12; i++) {
      const tx = ((i * 210 - this.camX * 0.5) % (VIEW_W + 500) + (VIEW_W + 500)) % (VIEW_W + 500) - 250;
      if (this.isCanyon) {
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.roundRect(tx - 11, GROUND_Y - 128, 22, 128, 10);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(tx - 32, GROUND_Y - 98, 24, 14, 7);
        ctx.roundRect(tx + 8, GROUND_Y - 82, 24, 14, 7);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(tx - 12, GROUND_Y - 140, 24, 140);
        ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#22c55e';
        ctx.beginPath();
        ctx.arc(tx, GROUND_Y - 165, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Grass tufts & stones along horizon
    for (let i = 0; i < 14; i++) {
      const gx = ((i * 155 - this.camX * 0.9) % (VIEW_W + 320) + (VIEW_W + 320)) % (VIEW_W + 320) - 160;
      if (this.isCanyon) {
        ctx.fillStyle = '#a8a29e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(gx, GROUND_Y - 2, 14, 7, 0, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.moveTo(gx - 10, GROUND_Y);
        ctx.lineTo(gx - 4, GROUND_Y - 16);
        ctx.lineTo(gx + 2, GROUND_Y);
        ctx.lineTo(gx + 8, GROUND_Y - 14);
        ctx.lineTo(gx + 13, GROUND_Y);
        ctx.fill();
      }
    }

    // Ground strip with soil stones & highlight edge
    ctx.fillStyle = this.isFoundry ? '#292524' : this.isToxic ? '#065f46' : this.isCanyon ? '#7c2d12' : '#15803d';
    ctx.fillRect(-100, GROUND_Y, VIEW_W + 200, 160);
    ctx.fillStyle = this.isFoundry ? '#f97316' : this.isToxic ? '#10b981' : this.isCanyon ? '#ea580c' : '#4ade80';
    ctx.fillRect(-100, GROUND_Y - 4, VIEW_W + 200, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(-100, GROUND_Y, VIEW_W + 200, 5);
    ctx.fillStyle = 'rgba(14, 17, 23, 0.2)';
    for (let i = 0; i < 12; i++) {
      const sx = ((i * 140 - this.camX) % (VIEW_W + 240) + (VIEW_W + 240)) % (VIEW_W + 240) - 100;
      ctx.beginPath();
      ctx.ellipse(sx, GROUND_Y + 42 + (i % 3) * 14, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-100, GROUND_Y);
    ctx.lineTo(VIEW_W + 200, GROUND_Y);
    ctx.stroke();
  }

  private drawFinishGate(ctx: CanvasRenderingContext2D): void {
    const gx = this.finishX;
    if (this.isTutorial) {
      // Iconic arched glowing EXIT DOOR at the end of Cuphead Tutorial!
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(gx - 54, GROUND_Y - 190, 108, 190, [54, 54, 0, 0]);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.roundRect(gx - 38, GROUND_Y - 168, 76, 168, [38, 38, 0, 0]);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(gx - 64, GROUND_Y - 236, 128, 38, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ВЫХОД', gx, GROUND_Y - 210);
      return;
    }

    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.fillRect(gx - 10, GROUND_Y - 260, 20, 260);
    ctx.strokeRect(gx - 10, GROUND_Y - 260, 20, 260);
    ctx.fillStyle = this.isCanyon ? '#ea580c' : '#9333ea';
    ctx.beginPath();
    ctx.moveTo(gx + 10, GROUND_Y - 252);
    ctx.lineTo(gx + 148, GROUND_Y - 222 + Math.sin(this.worldTime * 6) * 8);
    ctx.lineTo(gx + 10, GROUND_Y - 178);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ФИНИШ', gx + 20, GROUND_Y - 208);
  }

  private drawMiniBoss(ctx: CanvasRenderingContext2D, mb: RgMiniBoss): void {
    ctx.save();
    ctx.translate(mb.x, mb.y);
    const flash = mb.hitFlash > 0;
    const bounce = Math.sin(mb.anim * 3.5) * 4;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;

    if (mb.kind === 'stump') {
      // Giant grumpy hollow Forest Tree Stump (Acorn Maker style)
      ctx.fillStyle = flash ? '#ffffff' : '#78350f';
      ctx.beginPath();
      ctx.moveTo(-64, -95 + bounce);
      ctx.lineTo(64, -95 + bounce);
      ctx.lineTo(76, 108);
      ctx.lineTo(-76, 108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Leafy green hair crown
      ctx.fillStyle = flash ? '#ffffff' : '#16a34a';
      for (const lx of [-48, -16, 18, 48]) {
        ctx.beginPath();
        ctx.arc(lx, -104 + bounce, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Hollow glowing eyes
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(-24, -44 + bounce, 14, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(22, -44 + bounce, 14, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-28, -44 + bounce, 5, 0, Math.PI * 2);
      ctx.arc(18, -44 + bounce, 5, 0, Math.PI * 2);
      ctx.fill();

      // Big angry hollow mouth opening when firing
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(0, 22 + bounce, 36, mb.mouthOpen > 0 ? 34 : 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Canyon Stone Golem Mini-Boss
      ctx.fillStyle = flash ? '#ffffff' : '#57534e';
      ctx.beginPath();
      ctx.moveTo(-68, -104 + bounce);
      ctx.lineTo(68, -104 + bounce);
      ctx.lineTo(80, 112);
      ctx.lineTo(-80, 112);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lava cracks
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-40, -90 + bounce);
      ctx.lineTo(-18, -40 + bounce);
      ctx.lineTo(14, 10 + bounce);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;

      // Single giant glowing Cyclops eye!
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(0, -48 + bounce, 28, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(-6, -48 + bounce, 9, 0, Math.PI * 2);
      ctx.fill();

      // Jaw
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.roundRect(-42, 16 + bounce, 84, mb.mouthOpen > 0 ? 38 : 22, 10);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: RgEnemy): void {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.facing, 1);
    const flash = e.hitFlash > 0;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;

    if (e.kind === 'target_pillar') {
      // Cuphead Tutorial wooden bullseye totem blocking path
      ctx.fillStyle = flash ? '#ffffff' : '#b45309';
      ctx.beginPath();
      ctx.roundRect(-36, -120, 72, 240, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'target_bell') {
      // Hanging golden target bell
      ctx.beginPath();
      ctx.moveTo(0, -180);
      ctx.lineTo(0, -32);
      ctx.stroke();
      ctx.fillStyle = flash ? '#ffffff' : '#facc15';
      ctx.beginPath();
      ctx.arc(0, 0, 28, Math.PI, 0, false);
      ctx.lineTo(34, 24);
      ctx.lineTo(-34, 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 28, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'target_dummy') {
      // Armored EX Training Dummy with spinning bullseye chest
      ctx.fillStyle = '#475569';
      ctx.fillRect(-10, 40, 20, 70);
      ctx.strokeRect(-10, 40, 20, 70);

      ctx.fillStyle = flash ? '#ffffff' : '#f97316';
      ctx.beginPath();
      ctx.roundRect(-40, -70, 80, 114, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, -16, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, -16, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -92, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(8, -94, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'acorn') {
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
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(10, 2, 3, 0, Math.PI * 2);
      ctx.fill();
      const step = Math.sin(e.anim * 2) * 8;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-8 + step, 30, 7, 0, Math.PI * 2);
      ctx.arc(8 - step, 30, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'flower') {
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

    ctx.fillStyle = this.isChalice ? '#f59e0b' : '#78350f';
    ctx.beginPath();
    ctx.ellipse(-6 - legSwing, 52, 13, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(12 + legSwing, 52, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = this.isChalice ? '#38bdf8' : '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-16, 12 + bob, 32, 16, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(0, 6 + bob, 14, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(24, 4 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = this.isChalice ? '#fde68a' : '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(-26, -34 + bob);
    ctx.lineTo(26, -34 + bob);
    ctx.quadraticCurveTo(28, 2 + bob, 0, 2 + bob);
    ctx.quadraticCurveTo(-28, 2 + bob, -26, -34 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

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

    ctx.fillStyle = this.isChalice ? '#f59e0b' : '#ef4444';
    ctx.beginPath();
    ctx.arc(24, -10 + bob, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
