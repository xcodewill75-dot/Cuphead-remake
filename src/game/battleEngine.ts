import { arcadeAudio } from './audio';
import { AiCompanionGameState, AiObstacleTelemetry } from './aiTypes';
import { ASSETS, BOSSES, DIFFICULTY_META, getBoss, getWeapon } from './catalog';
import { drawMugmanCharacter, drawMugmanPlane, drawPlayerGhost } from './coopRender';
import { NetBattleSnapshot, NetBullet, NetPlayerPose } from './netTypes';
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
  PlayerInventory,
  StageId,
  SuperArtId,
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
  owner?: 1 | 2;
}

interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  parryable: boolean;
  kind:
    | 'orb'
    | 'note'
    | 'gear'
    | 'buoy'
    | 'star'
    | 'wave'
    | 'ring'
    | 'homing'
    | 'laser_warn'
    | 'laser_beam'
    | 'fist'
    | 'flame'
    | 'ember_orb'
    | 'feather'
    | 'mine'
    | 'parachute'
    | 'dirt'
    | 'tear'
    | 'mini_carrot'
    | 'psy_warn'
    | 'psy_beam'
    | 'dragon_fireball'
    | 'dragon_tail_warn'
    | 'dragon_tail_slam'
    | 'mini_robot'
    | 'dragon_star'
    | 'dragon_star_mini'
    | 'devil_snake'
    | 'devil_spider_warn'
    | 'devil_spider'
    | 'devil_candy';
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
  splitsCross?: boolean;
  destructible?: boolean;
  ox?: number;
  oy?: number;
  tx?: number;
  ty?: number;
  baseY?: number;
  waveAmp?: number;
  waveFreq?: number;
  wavePhase?: number;
  jumpTimer?: number;
  onTongue?: boolean;
  hp?: number;
  candyShootTimer?: number;
  spiderHopTimer?: number;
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
  equippedSuper?: SuperArtId | null;
  graphics: GraphicsQuality;
  autoFire: boolean;
  coopActive?: boolean;
  aiCompanionActive?: boolean;
  p2Inventory?: PlayerInventory;
  netRole?: 'local' | 'host' | 'guest';
  onNetSnapshot?: (snap: NetBattleSnapshot) => void;
  onNetFinish?: (result: BattleResult) => void;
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
  private netSyncTimer = 0;
  private netSeq = 0;
  private netTargetP1: { x: number; y: number; vx: number; vy: number } | null = null;
  private netTargetP2: { x: number; y: number; vx: number; vy: number } | null = null;
  private netTargetBoss: { x: number; y: number } | null = null;
  private netLastSnapAge = 0;
  private pendingNetSfx: string[] = [];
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
  private bossShootAnim = 0;
  private bossShootFlashX = 0;
  private bossShootFlashY = 0;
  private bossAttackTimer = 1.4;
  private bossPatternIdx = 0;
  private bossAnim = 0;
  private bossDeadTimer = 0;
  private bossDeadDuration = 2.4;
  private veggieBgImg: HTMLImageElement | null = null;
  private potatoShotIdx = 0;
  private potatoVolleys = 0;
  private onionCrying = false;
  private carrotMode: 'homing' | 'laser' = 'homing';
  private carrotBeamsLeft = 0;
  private carrotEyeWaiting = false;
  private carrotStillTime = 0;
  private carrotWaitTime = 0;
  private carrotEyeGlow = 0;
  private veggieTransitionGrace = 0;
  private veggieSpitAnim = 0;
  // Metal Dragon reworked mechanics state
  private dragonTailCd = 16;
  private dragonFlyBgTimer = 0;
  private dragonTongueActive = false;
  private dragonRobotTimer = 1.6;
  private dragonFlamerCd = 4.2;
  // Dramatic boss phase transition FX
  private phaseTransTimer = 0;
  private phaseTransMax = 1.15;
  private phaseTransColor = '#facc15';
  private phaseTransOriginX = 960;
  private phaseTransOriginY = 360;
  private phaseTransFlash = 0;
  // Super Art Beam / Shield visuals & Devil head-detach state
  private superBeamTimer = 0;
  private superBeamY = 400;
  private superBeamDir = 1;
  private superBeamColor = '#06b6d4';
  private superShieldTimer = 0;
  private devilHeadDetached = 0;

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
    scrollVx?: number;
  }> = [];
  private bgClouds: Array<{ x: number; y: number; s: number; spd: number }> = [];
  private dustTimer = 0;
  private blinkTimer = 2.6;
  private hurtRecoil = 0;
  private shootRecoil = 0;

  // Two-Player Co-op / AI Companion (Mugman) state
  private coopActive = false;
  private aiCompanionActive = false;
  private p1Ghost = { active: false, x: 0, y: 0, gone: false };
  private p2Ghost = { active: false, x: 0, y: 0, gone: false };
  private p2 = {
    x: 155,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing: 1,
    aimX: 1,
    aimY: 0,
    onGround: true,
    ducking: false,
    coyoteTimer: 0,
    jumpBuffer: 0,
    airJumpsLeft: 0,
    planeTilt: 0,
    dashTimer: 0,
    dashCd: 0,
    invulnTimer: 0,
    hp: 3,
    maxHp: 3,
    exCharge: 0,
    primaryWeapon: 'peashooter' as WeaponId,
    secondaryWeapon: null as WeaponId | null,
    activeWeapon: 'peashooter' as WeaponId,
    equippedCharm: null as CharmId | null,
    isChalice: false,
    fireCd: 0,
    chargeTime: 0,
    wasCharging: false,
    muzzleFlash: 0,
    runCycle: 0,
    squashX: 1,
    squashY: 1,
    parryFlash: 0,
    hurtRecoil: 0,
    shootRecoil: 0,
    blinkTimer: 2.1,
  };

  // Input refs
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
  private input2: InputState = {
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

    if (opts.coopActive || opts.aiCompanionActive) {
      this.aiCompanionActive = Boolean(opts.aiCompanionActive && !opts.coopActive);
      this.initP2(opts.p2Inventory);
    }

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
      this.bossDef = getBoss(opts.stageId as BossId);
      // Овощебаза, Металлический Дракон & Дьявол always run all 3 iconic phases!
      this.totalPhases =
        opts.stageId === 'veggie_gang' ||
        opts.stageId === 'metal_dragon' ||
        opts.stageId === 'the_devil'
          ? 3
          : meta.phases;
      this.bossMaxHp = Math.round(this.bossDef.baseHp * meta.hpMult);
      this.bossHp = this.bossMaxHp;
      if (opts.stageId === 'veggie_gang') {
        const img = new Image();
        img.src = ASSETS.veggieBg;
        this.veggieBgImg = img;
      }
      this.bBaseX =
        opts.stageId === 'the_devil'
          ? 640
          : opts.stageId === 'veggie_gang'
            ? 1005
            : opts.stageId === 'metal_dragon'
              ? 990
              : opts.stageId === 'astra_sphinx' || opts.stageId === 'cyber_queen'
                ? 950
                : 965;
      this.bBaseY =
        opts.stageId === 'the_devil'
          ? 270
          : opts.stageId === 'veggie_gang'
            ? GROUND_Y - 122
            : opts.stageId === 'metal_dragon'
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
        // Right-scrolling cloud-steel lifts over bubbling lava floor!
        // Placed at comfortable jumping heights above BOTH lava and Phase 2 tongue bridge & Phase 3 center flamethrower.
        this.platforms = [
          { x: 80, y: 435, w: 155, baseY: 435, ampY: 8, spd: 1.3, phase: 0, scrollVx: 108 },
          { x: 290, y: 300, w: 160, baseY: 300, ampY: 10, spd: 1.1, phase: 1.2, scrollVx: 108 },
          { x: 520, y: 410, w: 155, baseY: 410, ampY: 8, spd: 1.25, phase: 2.4, scrollVx: 108 },
          { x: 740, y: 280, w: 160, baseY: 280, ampY: 10, spd: 1.05, phase: 3.6, scrollVx: 108 },
          { x: 960, y: 425, w: 155, baseY: 425, ampY: 9, spd: 1.2, phase: 4.8, scrollVx: 108 },
          { x: -130, y: 315, w: 160, baseY: 315, ampY: 10, spd: 1.15, phase: 5.5, scrollVx: 108 },
        ];
        this.px = 180;
        this.py = 435;
        this.onGround = true;
        this.dragonTailCd = opts.difficulty === 'expert' ? 6.5 : 16.5;
        this.dragonFlamerCd = opts.difficulty === 'expert' ? 3.2 : 4.2;
      } else if (opts.stageId === 'sky_baron') {
        this.px = 230;
        this.py = 360;
        this.onGround = false;
        this.bBaseX = 960;
        this.bBaseY = 340;
        this.bx = this.bBaseX;
        this.by = this.bBaseY;
        this.platforms = [];
      } else if (opts.stageId === 'veggie_gang') {
        // Pure open garden ground so jumping over dirt & dodging onion tears feels classic!
        this.platforms = [];
        this.px = 185;
      } else if (opts.stageId === 'the_devil') {
        this.platforms = [
          { x: 185, y: 455, w: 170 },
          { x: 555, y: 430, w: 170 },
          { x: 925, y: 455, w: 170 },
        ];
        this.px = 200;
      } else {
        this.platforms = [
          { x: 210, y: 460, w: 165 },
          { x: 480, y: 375, w: 165 },
          { x: 270, y: 300, w: 150 },
        ];
      }
      this.setBanner(
        opts.stageId === 'the_devil'
          ? 'ДЬЯВОЛ — ФИНАЛЬНЫЙ БОЙ!'
          : opts.stageId === 'metal_dragon'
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

  public setInput2(next: InputState): void {
    this.input2.moveX = next.moveX;
    this.input2.moveY = next.moveY;
    this.input2.jumpHeld = next.jumpHeld;
    this.input2.shootHeld = next.shootHeld;
    this.input2.duckHeld = next.duckHeld;
    if (next.jumpPressed) this.input2.jumpPressed = true;
    if (next.dashPressed) this.input2.dashPressed = true;
    if (next.exPressed) this.input2.exPressed = true;
    if (next.swapPressed) this.input2.swapPressed = true;
  }

  private initP2(inv?: PlayerInventory): void {
    this.coopActive = true;
    this.p2Ghost = { active: false, x: 0, y: 0, gone: false };
    const primary = inv?.equippedPrimary ?? 'peashooter';
    const secondary = inv?.equippedSecondary ?? null;
    const charm = inv?.equippedCharm ?? null;
    const isChalice = charm === 'astral_cookie';
    const maxHp = charm === 'extra_heart' || isChalice ? 4 : 3;
    this.p2.primaryWeapon = primary;
    this.p2.secondaryWeapon = secondary;
    this.p2.activeWeapon = primary;
    this.p2.equippedCharm = charm;
    this.p2.isChalice = isChalice;
    this.p2.maxHp = maxHp;
    this.p2.hp = maxHp;
    this.p2.exCharge = 0;
    this.p2.x = Math.max(80, Math.min(ARENA_W - 80, this.px - 44));
    this.p2.y = this.isPlane ? this.py + 58 : Math.min(GROUND_Y, this.py);
    this.p2.vx = 0;
    this.p2.vy = 0;
    this.p2.invulnTimer = 1.6;
  }

  public activateCoop(inv?: PlayerInventory): void {
    this.aiCompanionActive = false;
    if (this.coopActive) {
      this.emitHud();
      return;
    }
    this.initP2(inv);
    this.spawnRing(this.p2.x, this.p2.y - 34, '#38bdf8');
    this.spawnBurst(this.p2.x, this.p2.y - 34, 14, '#60a5fa');
    this.emitHud();
  }

  public deactivateCoop(): void {
    if (!this.coopActive) return;
    this.coopActive = false;
    this.p2Ghost = { active: false, x: 0, y: 0, gone: false };
    this.input2 = {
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
    this.spawnSmokePuff(this.p2.x, this.p2.y - 34, 8);
    this.emitHud();
  }

  public setAiCompanion(enabled: boolean, inv?: PlayerInventory): void {
    this.aiCompanionActive = enabled;
    if (enabled) {
      if (!this.coopActive) {
        this.activateCoop(inv);
      } else {
        this.emitHud();
      }
    } else if (!this.opts.coopActive && this.opts.netRole === 'local') {
      this.deactivateCoop();
    } else {
      this.emitHud();
    }
  }

  public getAiTelemetry(): AiCompanionGameState | null {
    if (this.finished) return null;
    const round = (n: number) => Math.round(n * 10) / 10;
    const obstacles: AiObstacleTelemetry[] = [];

    if (this.opts.stageId === 'metal_dragon') {
      obstacles.push({ kind: 'lava_floor', x: 0, y: GROUND_Y, w: ARENA_W, h: ARENA_H - GROUND_Y });
      if (this.dragonTongueActive && this.bossPhase === 2) {
        obstacles.push({ kind: 'dragon_tongue', x: 180, y: 480, w: 960, h: 48 });
      }
    }
    if (this.bossDeadTimer <= 0) {
      obstacles.push({
        kind: 'boss_body',
        x: Math.round(this.bx - 75),
        y: Math.round(this.by - 85),
        w: 150,
        h: 170,
      });
    }

    return {
      sessionId: '',
      timestamp: Date.now(),
      stageId: this.opts.stageId,
      difficulty: this.opts.difficulty,
      arena: {
        width: ARENA_W,
        height: ARENA_H,
        groundY: GROUND_Y,
        isPlane: this.isPlane,
      },
      player: {
        x: round(this.px),
        y: round(this.py),
        vx: round(this.pvx),
        vy: round(this.pvy),
        facing: this.facing,
        onGround: this.onGround,
        ducking: this.ducking,
        hp: this.hp,
        maxHp: this.maxHp,
        exCharge: Math.round(this.exCharge),
        isGhost: this.p1Ghost.active && !this.p1Ghost.gone,
        ghostX: round(this.p1Ghost.x),
        ghostY: round(this.p1Ghost.y),
        dashReady: this.dashCd <= 0 && this.dashTimer <= 0,
        activeWeapon: this.activeWeapon,
      },
      companion: {
        x: round(this.p2.x),
        y: round(this.p2.y),
        vx: round(this.p2.vx),
        vy: round(this.p2.vy),
        facing: this.p2.facing,
        onGround: this.p2.onGround,
        ducking: this.p2.ducking,
        hp: this.p2.hp,
        maxHp: this.p2.maxHp,
        exCharge: Math.round(this.p2.exCharge),
        isGhost: this.p2Ghost.active && !this.p2Ghost.gone,
        ghostX: round(this.p2Ghost.x),
        ghostY: round(this.p2Ghost.y),
        dashReady: this.p2.dashCd <= 0 && this.p2.dashTimer <= 0,
        activeWeapon: this.p2.activeWeapon,
      },
      boss: {
        id: this.opts.stageId,
        name: this.bossDef.name,
        x: round(this.bx),
        y: round(this.by),
        hp: Math.round(this.bossHp),
        maxHp: Math.round(this.bossMaxHp),
        hpPercent: Math.round((this.bossHp / Math.max(1, this.bossMaxHp)) * 100),
        phase: this.bossPhase,
        totalPhases: this.totalPhases,
        shootAnim: Math.round(this.bossShootAnim * 100) / 100,
        isAttacking: this.bossShootAnim > 0 || this.enemyBullets.length > 0,
        isDead: this.bossDeadTimer > 0,
        isPlane: this.isPlane,
        stateLabel: this.bossDeadTimer > 0 ? 'knockout' : `phase_${this.bossPhase}`,
      },
      attacks: this.enemyBullets.slice(0, 48).map((b) => ({
        x: round(b.x),
        y: round(b.y),
        vx: round(b.vx),
        vy: round(b.vy),
        radius: b.radius,
        kind: b.kind,
        parryable: b.parryable,
        warnTimer: round(b.warnTimer ?? 0),
        life: round(b.life),
      })),
      platforms: this.platforms.map((pl) => ({
        x: Math.round(pl.x),
        y: Math.round(pl.y),
        w: Math.round(pl.w),
        h: 20,
      })),
      obstacles,
    };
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
    if (p) arcadeAudio.stopShootingLoop();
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
    arcadeAudio.stopShootingLoop();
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

  private playSfxCue(cue: string): void {
    switch (cue) {
      case 'boss_shot':
        arcadeAudio.bossShot(1);
        break;
      case 'boss_shot_hi':
        arcadeAudio.bossShot(1.25);
        break;
      case 'boss_shot_lo':
        arcadeAudio.bossShot(0.78);
        break;
      case 'boss_heavy':
        arcadeAudio.bossHeavy();
        break;
      case 'boss_laser':
        arcadeAudio.bossLaser();
        break;
      case 'boss_cry':
        arcadeAudio.bossCry();
        break;
      case 'boss_summon':
        arcadeAudio.bossSummon();
        break;
      case 'boss_phase':
        arcadeAudio.bossPhase();
        break;
      case 'knockout':
        arcadeAudio.knockout();
        break;
      case 'parry':
        arcadeAudio.parry();
        break;
      case 'ex':
        arcadeAudio.exSpecial();
        break;
    }
  }

  private emitBattleSfx(cue: string): void {
    this.playSfxCue(cue);
    if (this.opts.netRole === 'host' && this.pendingNetSfx.length < 6 && !this.pendingNetSfx.includes(cue)) {
      this.pendingNetSfx.push(cue);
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

  public applyNetSnapshot(snap: NetBattleSnapshot): void {
    if (this.opts.netRole !== 'guest') return;
    if (snap.seq <= this.netSeq) return;
    this.netSeq = snap.seq;
    this.netLastSnapAge = 0;

    this.elapsed = snap.elapsed;
    this.bossAnim = snap.bossAnim;
    const firstSync = !this.netTargetP1;
    this.netTargetBoss = { x: snap.bx, y: snap.by };
    if (firstSync || Math.hypot(snap.bx - this.bx, snap.by - this.by) > 190) {
      this.bx = snap.bx;
      this.by = snap.by;
    }
    this.bossHp = snap.bossHp;
    this.bossMaxHp = snap.bossMaxHp;
    this.bossPhase = snap.bossPhase;
    this.totalPhases = snap.totalPhases;
    this.bossHitFlash = snap.bossHitFlash;
    this.bossShootAnim = snap.bossShootAnim;
    this.bossShootFlashX = snap.bossShootFlashX;
    this.bossShootFlashY = snap.bossShootFlashY;
    this.bossDeadTimer = snap.bossDeadTimer;
    this.parries = snap.parries;
    this.damageTaken = snap.damageTaken;
    this.exUsed = snap.exUsed;
    this.statusBanner = snap.statusBanner;
    this.phaseTransTimer = snap.phaseTransTimer;
    this.phaseTransColor = snap.phaseTransColor;
    this.phaseTransOriginX = snap.phaseTransOriginX;
    this.phaseTransOriginY = snap.phaseTransOriginY;
    this.phaseTransFlash = snap.phaseTransFlash;
    this.shakeMag = snap.shakeMag;
    this.tutorialStep = snap.tutorialStep;
    this.veggieSpitAnim = snap.veggieSpitAnim;
    this.veggieTransitionGrace = snap.veggieTransitionGrace;
    this.onionCrying = snap.onionCrying;
    this.carrotMode = snap.carrotMode;
    this.carrotEyeGlow = snap.carrotEyeGlow;
    this.carrotEyeWaiting = snap.carrotEyeWaiting;
    this.dragonTongueActive = snap.dragonTongueActive;
    this.dragonFlyBgTimer = snap.dragonFlyBgTimer;

    // P1 (Cuphead)
    const p1 = snap.p1;
    this.netTargetP1 = { x: p1.x, y: p1.y, vx: p1.vx, vy: p1.vy };
    if (firstSync || Math.hypot(p1.x - this.px, p1.y - this.py) > 160) {
      this.px = p1.x;
      this.py = p1.y;
    }
    this.pvx = p1.vx;
    this.pvy = p1.vy;
    this.facing = p1.facing;
    this.aimX = p1.aimX;
    this.aimY = p1.aimY;
    this.onGround = p1.onGround;
    this.ducking = p1.ducking;
    this.planeTilt = p1.planeTilt;
    this.invulnTimer = p1.invulnTimer;
    this.hp = p1.hp;
    this.maxHp = p1.maxHp;
    this.exCharge = p1.exCharge;
    this.activeWeapon = p1.activeWeapon;
    this.isChalice = p1.isChalice;
    this.muzzleFlash = p1.muzzleFlash;
    this.runCycle = p1.runCycle;
    this.squashX = p1.squashX;
    this.squashY = p1.squashY;
    this.parryFlash = p1.parryFlash;
    this.hurtRecoil = p1.hurtRecoil;
    this.shootRecoil = p1.shootRecoil;
    this.dashTimer = p1.dashTimer;
    this.chargeTime = p1.chargeTime;
    this.blinkTimer = p1.blinkTimer;
    this.p1Ghost.active = p1.ghostActive;
    this.p1Ghost.gone = p1.ghostGone;
    this.p1Ghost.x = p1.ghostX;
    this.p1Ghost.y = p1.ghostY;

    // P2 (Mugman - Guest's character)
    this.coopActive = true;
    const p2 = snap.p2;
    this.netTargetP2 = { x: p2.x, y: p2.y, vx: p2.vx, vy: p2.vy };
    if (firstSync || Math.hypot(p2.x - this.p2.x, p2.y - this.p2.y) > 160) {
      this.p2.x = p2.x;
      this.p2.y = p2.y;
    }
    this.p2.vx = p2.vx;
    this.p2.vy = p2.vy;
    this.p2.facing = p2.facing;
    this.p2.aimX = p2.aimX;
    this.p2.aimY = p2.aimY;
    this.p2.onGround = p2.onGround;
    this.p2.ducking = p2.ducking;
    this.p2.planeTilt = p2.planeTilt;
    this.p2.invulnTimer = p2.invulnTimer;
    this.p2.hp = p2.hp;
    this.p2.maxHp = p2.maxHp;
    this.p2.exCharge = p2.exCharge;
    this.p2.activeWeapon = p2.activeWeapon;
    this.p2.secondaryWeapon = p2.secondaryWeapon;
    this.p2.isChalice = p2.isChalice;
    this.p2.muzzleFlash = p2.muzzleFlash;
    this.p2.runCycle = p2.runCycle;
    this.p2.squashX = p2.squashX;
    this.p2.squashY = p2.squashY;
    this.p2.parryFlash = p2.parryFlash;
    this.p2.hurtRecoil = p2.hurtRecoil;
    this.p2.shootRecoil = p2.shootRecoil;
    this.p2.dashTimer = p2.dashTimer;
    this.p2.chargeTime = p2.chargeTime;
    this.p2.blinkTimer = p2.blinkTimer;
    this.p2Ghost.active = p2.ghostActive;
    this.p2Ghost.gone = p2.ghostGone;
    this.p2Ghost.x = p2.ghostX;
    this.p2Ghost.y = p2.ghostY;

    this.playerBullets = snap.playerBullets.map((b) => ({
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      radius: b.radius,
      damage: 0,
      color: b.color,
      accent: b.accent ?? '#ffffff',
      weapon: b.weapon ?? 'peashooter',
      life: b.life,
      maxLife: b.maxLife,
      isEx: b.isEx,
      owner: b.owner,
    }));

    this.enemyBullets = snap.enemyBullets.map((b) => ({
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      radius: b.radius,
      color: b.color,
      parryable: Boolean(b.parryable),
      kind: (b.kind ?? 'orb') as EnemyBullet['kind'],
      life: b.life,
      maxLife: b.maxLife,
      angle: b.angle,
      w: b.w,
      h: b.h,
      warnTimer: b.warnTimer,
      parried: b.parried,
      isTarget: b.isTarget,
      ox: b.ox,
      oy: b.oy,
      tx: b.tx,
      ty: b.ty,
      hp: b.hp,
    }));

    if (snap.platforms.length === this.platforms.length) {
      for (let i = 0; i < snap.platforms.length; i++) {
        this.platforms[i].x = snap.platforms[i].x;
        this.platforms[i].y = snap.platforms[i].y;
        this.platforms[i].w = snap.platforms[i].w;
      }
    } else if (snap.platforms.length > 0) {
      this.platforms = snap.platforms.map((p) => ({ x: p.x, y: p.y, w: p.w }));
    }

    if (snap.sfxEvents && snap.sfxEvents.length > 0) {
      for (const cue of snap.sfxEvents) {
        this.playSfxCue(cue);
      }
    }
    this.updateScarf();
  }

  public applyNetFinish(result: BattleResult): void {
    if (this.finished) return;
    this.finished = true;
    arcadeAudio.stopShootingLoop();
    if (!result.won) arcadeAudio.defeat();
    this.opts.onFinish(result);
  }

  private exportNetSnapshot(): NetBattleSnapshot {
    this.netSeq += 1;
    const round = (n: number) => Math.round(n * 10) / 10;
    const p1: NetPlayerPose = {
      x: round(this.px),
      y: round(this.py),
      vx: round(this.pvx),
      vy: round(this.pvy),
      facing: this.facing,
      aimX: this.aimX,
      aimY: this.aimY,
      onGround: this.onGround,
      ducking: this.ducking,
      planeTilt: Math.round(this.planeTilt * 100) / 100,
      invulnTimer: Math.round(this.invulnTimer * 100) / 100,
      hp: this.hp,
      maxHp: this.maxHp,
      exCharge: Math.round(this.exCharge),
      activeWeapon: this.activeWeapon,
      secondaryWeapon: this.opts.secondaryWeapon,
      isChalice: this.isChalice,
      muzzleFlash: Math.round(this.muzzleFlash * 100) / 100,
      runCycle: Math.round(this.runCycle * 10) / 10,
      squashX: Math.round(this.squashX * 100) / 100,
      squashY: Math.round(this.squashY * 100) / 100,
      parryFlash: Math.round(this.parryFlash * 100) / 100,
      hurtRecoil: Math.round(this.hurtRecoil * 100) / 100,
      shootRecoil: Math.round(this.shootRecoil * 100) / 100,
      dashTimer: Math.round(this.dashTimer * 100) / 100,
      chargeTime: Math.round(this.chargeTime * 100) / 100,
      blinkTimer: Math.round(this.blinkTimer * 100) / 100,
      ghostActive: this.p1Ghost.active,
      ghostGone: this.p1Ghost.gone,
      ghostX: round(this.p1Ghost.x),
      ghostY: round(this.p1Ghost.y),
    };
    const p2: NetPlayerPose = {
      x: round(this.p2.x),
      y: round(this.p2.y),
      vx: round(this.p2.vx),
      vy: round(this.p2.vy),
      facing: this.p2.facing,
      aimX: this.p2.aimX,
      aimY: this.p2.aimY,
      onGround: this.p2.onGround,
      ducking: this.p2.ducking,
      planeTilt: Math.round(this.p2.planeTilt * 100) / 100,
      invulnTimer: Math.round(this.p2.invulnTimer * 100) / 100,
      hp: this.p2.hp,
      maxHp: this.p2.maxHp,
      exCharge: Math.round(this.p2.exCharge),
      activeWeapon: this.p2.activeWeapon,
      secondaryWeapon: this.p2.secondaryWeapon,
      isChalice: this.p2.isChalice,
      muzzleFlash: Math.round(this.p2.muzzleFlash * 100) / 100,
      runCycle: Math.round(this.p2.runCycle * 10) / 10,
      squashX: Math.round(this.p2.squashX * 100) / 100,
      squashY: Math.round(this.p2.squashY * 100) / 100,
      parryFlash: Math.round(this.p2.parryFlash * 100) / 100,
      hurtRecoil: Math.round(this.p2.hurtRecoil * 100) / 100,
      shootRecoil: Math.round(this.p2.shootRecoil * 100) / 100,
      dashTimer: Math.round(this.p2.dashTimer * 100) / 100,
      chargeTime: Math.round(this.p2.chargeTime * 100) / 100,
      blinkTimer: Math.round(this.p2.blinkTimer * 100) / 100,
      ghostActive: this.p2Ghost.active,
      ghostGone: this.p2Ghost.gone,
      ghostX: round(this.p2Ghost.x),
      ghostY: round(this.p2Ghost.y),
    };
    const playerBullets: NetBullet[] = this.playerBullets.slice(0, 60).map((b) => ({
      x: round(b.x),
      y: round(b.y),
      vx: round(b.vx),
      vy: round(b.vy),
      radius: b.radius,
      color: b.color,
      accent: b.accent,
      weapon: b.weapon,
      isEx: b.isEx,
      owner: b.owner,
      life: Math.round(b.life * 10) / 10,
      maxLife: Math.round(b.maxLife * 10) / 10,
    }));
    const enemyBullets: NetBullet[] = this.enemyBullets.slice(0, 75).map((b) => ({
      x: round(b.x),
      y: round(b.y),
      vx: round(b.vx),
      vy: round(b.vy),
      radius: b.radius,
      color: b.color,
      parryable: b.parryable,
      kind: b.kind,
      angle: b.angle !== undefined ? Math.round(b.angle * 100) / 100 : undefined,
      w: b.w,
      h: b.h,
      warnTimer: b.warnTimer !== undefined ? Math.round(b.warnTimer * 100) / 100 : undefined,
      parried: b.parried,
      isTarget: b.isTarget,
      life: Math.round(b.life * 10) / 10,
      maxLife: Math.round(b.maxLife * 10) / 10,
      ox: b.ox !== undefined ? round(b.ox) : undefined,
      oy: b.oy !== undefined ? round(b.oy) : undefined,
      tx: b.tx !== undefined ? round(b.tx) : undefined,
      ty: b.ty !== undefined ? round(b.ty) : undefined,
      hp: b.hp,
    }));
    return {
      seq: this.netSeq,
      elapsed: Math.round(this.elapsed * 100) / 100,
      bossAnim: Math.round(this.bossAnim * 100) / 100,
      bx: round(this.bx),
      by: round(this.by),
      bossHp: Math.round(this.bossHp),
      bossMaxHp: Math.round(this.bossMaxHp),
      bossPhase: this.bossPhase,
      totalPhases: this.totalPhases,
      bossHitFlash: Math.round(this.bossHitFlash * 100) / 100,
      bossShootAnim: Math.round(this.bossShootAnim * 100) / 100,
      bossShootFlashX: round(this.bossShootFlashX),
      bossShootFlashY: round(this.bossShootFlashY),
      bossDeadTimer: Math.round(this.bossDeadTimer * 100) / 100,
      parries: this.parries,
      damageTaken: this.damageTaken,
      exUsed: this.exUsed,
      statusBanner: this.statusBanner,
      phaseTransTimer: Math.round(this.phaseTransTimer * 100) / 100,
      phaseTransColor: this.phaseTransColor,
      phaseTransOriginX: round(this.phaseTransOriginX),
      phaseTransOriginY: round(this.phaseTransOriginY),
      phaseTransFlash: Math.round(this.phaseTransFlash * 100) / 100,
      shakeMag: Math.round(this.shakeMag * 10) / 10,
      tutorialStep: this.tutorialStep,
      veggieSpitAnim: Math.round(this.veggieSpitAnim * 100) / 100,
      veggieTransitionGrace: Math.round(this.veggieTransitionGrace * 100) / 100,
      onionCrying: this.onionCrying,
      carrotMode: this.carrotMode,
      carrotEyeGlow: Math.round(this.carrotEyeGlow * 100) / 100,
      carrotEyeWaiting: this.carrotEyeWaiting,
      dragonTongueActive: this.dragonTongueActive,
      dragonFlyBgTimer: Math.round(this.dragonFlyBgTimer * 100) / 100,
      p1,
      p2,
      playerBullets,
      enemyBullets,
      platforms: this.platforms.map((pl) => ({ x: round(pl.x), y: round(pl.y), w: round(pl.w) })),
      sfxEvents: this.pendingNetSfx.length > 0 ? this.pendingNetSfx.splice(0) : undefined,
    };
  }

  private update(dt: number): void {
    if (this.finished) return;

    // Guest client mode: 60fps smooth prediction & interpolation between Host snapshots
    if (this.opts.netRole === 'guest') {
      this.elapsed += dt;
      this.bossAnim += dt;
      this.netLastSnapAge += dt;

      for (const c of this.bgClouds) {
        c.x -= c.spd * dt;
        if (c.x < -160) c.x = ARENA_W + 140;
      }

      if (this.bossHitFlash > 0) this.bossHitFlash = Math.max(0, this.bossHitFlash - dt);
      if (this.bossShootAnim > 0) this.bossShootAnim = Math.max(0, this.bossShootAnim - dt * 3.8);
      if (this.veggieSpitAnim > 0) this.veggieSpitAnim = Math.max(0, this.veggieSpitAnim - dt * 5);
      if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 36);
      if (this.phaseTransTimer > 0) this.phaseTransTimer = Math.max(0, this.phaseTransTimer - dt);
      if (this.phaseTransFlash > 0) this.phaseTransFlash = Math.max(0, this.phaseTransFlash - dt * 2.2);
      if (this.muzzleFlash > 0) this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);
      if (this.p2.muzzleFlash > 0) this.p2.muzzleFlash = Math.max(0, this.p2.muzzleFlash - dt);

      const exClamp = Math.min(this.netLastSnapAge, 0.085);
      const blend = Math.min(1, dt * 22);
      if (this.netTargetP1) {
        const tx = this.netTargetP1.x + this.netTargetP1.vx * exClamp;
        const ty = this.netTargetP1.y + this.netTargetP1.vy * exClamp;
        this.px += (tx - this.px) * blend;
        this.py += (ty - this.py) * blend;
        if (Math.abs(this.pvx) > 18) this.runCycle += dt * 13;
      }
      if (this.netTargetP2) {
        const tx2 = this.netTargetP2.x + this.netTargetP2.vx * exClamp;
        const ty2 = this.netTargetP2.y + this.netTargetP2.vy * exClamp;
        this.p2.x += (tx2 - this.p2.x) * blend;
        this.p2.y += (ty2 - this.p2.y) * blend;
        if (Math.abs(this.p2.vx) > 18) this.p2.runCycle += dt * 13;
      }
      if (this.netTargetBoss) {
        const bossBlend = Math.min(1, dt * 18);
        this.bx += (this.netTargetBoss.x - this.bx) * bossBlend;
        this.by += (this.netTargetBoss.y - this.by) * bossBlend;
      }
      if (this.p1Ghost.active && !this.p1Ghost.gone) this.p1Ghost.y -= 44 * dt;
      if (this.p2Ghost.active && !this.p2Ghost.gone) this.p2Ghost.y -= 44 * dt;

      // Advance projectiles smoothly at 60fps on Guest
      for (let i = this.playerBullets.length - 1; i >= 0; i--) {
        const b = this.playerBullets[i];
        b.life -= dt;
        if (b.weapon === 'lobber') {
          b.vy += 1500 * dt;
          if (b.y + b.radius >= GROUND_Y && b.vy > 0) {
            b.y = GROUND_Y - b.radius;
            b.vy = -520;
          }
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life <= 0) this.playerBullets.splice(i, 1);
      }

      for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
        const b = this.enemyBullets[i];
        if (b.isTarget) continue;
        b.life -= dt;
        if (b.kind === 'psy_warn' || b.kind === 'dragon_tail_warn' || b.kind === 'laser_warn') {
          if (b.warnTimer !== undefined) b.warnTimer = Math.max(0, b.warnTimer - dt);
        } else if (b.kind !== 'psy_beam' && b.kind !== 'dragon_tail_slam' && b.kind !== 'laser_beam') {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.angle !== undefined && (b.kind === 'gear' || b.kind === 'star' || b.kind === 'dragon_star' || b.kind === 'dragon_star_mini')) {
            b.angle += dt * 7;
          }
        }
        if (b.life <= 0) this.enemyBullets.splice(i, 1);
      }

      const guestAlive = this.p2.hp > 0 && this.bossDeadTimer <= 0;
      const wantGuestShoot =
        guestAlive &&
        (this.input.shootHeld || this.opts.autoFire) &&
        this.p2.activeWeapon !== 'charge';
      arcadeAudio.setShootingLoop(wantGuestShoot, 1.0);

      this.updateParticles(dt);
      this.updateScarf();
      this.hudTimer += dt;
      if (this.hudTimer >= 0.09) {
        this.hudTimer = 0;
        this.emitHud();
      }
      return;
    }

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
      arcadeAudio.stopShootingLoop();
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
      if (this.opts.netRole === 'host' && this.opts.onNetSnapshot) {
        this.netSyncTimer += dt;
        if (this.netSyncTimer >= 0.05) {
          this.netSyncTimer = 0;
          this.opts.onNetSnapshot(this.exportNetSnapshot());
        }
      }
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

    // Move drifting & scrolling platforms (Metal Dragon rightward lifts & Vortex Bird ledges)
    for (const plat of this.platforms) {
      plat.prevX = plat.x;
      if (plat.scrollVx) {
        plat.x += plat.scrollVx * dt;
        if (plat.x > ARENA_W + 40) {
          plat.x = -plat.w - 30;
          plat.prevX = plat.x;
        }
      } else if (plat.baseX !== undefined && plat.ampX) {
        plat.x = plat.baseX + Math.sin(this.elapsed * (plat.spd ?? 1) + (plat.phase ?? 0)) * plat.ampX;
      }
      if (plat.baseY !== undefined && plat.ampY) {
        plat.y = plat.baseY + Math.cos(this.elapsed * (plat.spd ?? 1) + (plat.phase ?? 0)) * plat.ampY;
      }
    }

    const edges = this.consumeEdges();
    const edges2 = {
      jump: this.input2.jumpPressed,
      dash: this.input2.dashPressed,
      ex: this.input2.exPressed,
      swap: this.input2.swapPressed,
    };
    this.input2.jumpPressed = false;
    this.input2.dashPressed = false;
    this.input2.exPressed = false;
    this.input2.swapPressed = false;

    // Weapon swap (P1)
    if (this.hp > 0 && edges.swap && this.opts.secondaryWeapon) {
      this.activeWeapon =
        this.activeWeapon === this.opts.primaryWeapon
          ? this.opts.secondaryWeapon
          : this.opts.primaryWeapon;
      this.chargeTime = 0;
      arcadeAudio.click();
      this.spawnBurst(this.px, this.py - 34, 6, getWeapon(this.activeWeapon).color);
    }

    // Weapon swap (P2 Mugman)
    if (this.coopActive && this.p2.hp > 0 && edges2.swap && this.p2.secondaryWeapon) {
      this.p2.activeWeapon =
        this.p2.activeWeapon === this.p2.primaryWeapon
          ? this.p2.secondaryWeapon
          : this.p2.primaryWeapon;
      this.p2.chargeTime = 0;
      arcadeAudio.click();
      this.spawnBurst(this.p2.x, this.p2.y - 34, 6, getWeapon(this.p2.activeWeapon).color);
    }

    // Passive coffee charm EX fill
    if (this.superBeamTimer > 0) this.superBeamTimer = Math.max(0, this.superBeamTimer - dt);
    if (this.superShieldTimer > 0) this.superShieldTimer = Math.max(0, this.superShieldTimer - dt);
    if (this.devilHeadDetached > 0) this.devilHeadDetached = Math.max(0, this.devilHeadDetached - dt);

    if (this.hp > 0 && this.opts.equippedCharm === 'coffee_ex') {
      this.exCharge = Math.min(500, this.exCharge + dt * 20);
    }
    if (this.coopActive && this.p2.hp > 0 && this.p2.equippedCharm === 'coffee_ex') {
      this.p2.exCharge = Math.min(500, this.p2.exCharge + dt * 20);
    }

    if (this.hp > 0) {
      this.updatePlayer(dt, edges);
    }
    if (this.coopActive && this.p2.hp > 0) {
      this.updatePlayer2(dt, edges2);
    }
    this.updateGhosts(dt);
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

    // Host authoritative state broadcast (~25Hz)
    if (this.opts.netRole === 'host' && this.opts.onNetSnapshot) {
      this.netSyncTimer += dt;
      if (this.netSyncTimer >= 0.04) {
        this.netSyncTimer = 0;
        this.opts.onNetSnapshot(this.exportNetSnapshot());
      }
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

      // Rapid plane nose cannon with looping peashooter SFX
      const shouldShoot = this.input.shootHeld || this.opts.autoFire;
      arcadeAudio.setShootingLoop(shouldShoot, 1.08);
      if (shouldShoot && this.fireCd <= 0) {
        this.fireCd = 0.095;
        this.muzzleFlash = 0.05;
        this.shootRecoil = 1;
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

    // Require deliberate horizontal deflection (especially in midair) so stick wobble/snapback never flips facing away from the boss
    const faceThreshold = this.onGround ? 0.24 : 0.30;
    if (mx > faceThreshold) this.facing = 1;
    else if (mx < -faceThreshold) this.facing = -1;

    // 8-way aim direction (ignore tiny horizontal noise when aiming straight up/down)
    const aimMx = Math.abs(mx) > faceThreshold ? mx : 0;
    const aimMy = my < -0.28 || (!this.onGround && my > 0.38) ? my : 0;
    if (aimMx !== 0 || aimMy !== 0) {
      const effX = aimMx !== 0 ? aimMx : aimMy !== 0 ? 0 : this.facing;
      const ang = Math.round(Math.atan2(aimMy, effX) / (Math.PI / 4)) * (Math.PI / 4);
      this.aimX = Math.cos(ang);
      this.aimY = Math.sin(ang);
      if (Math.abs(this.aimX) < 0.05) this.aimX = 0;
      if (Math.abs(this.aimY) < 0.05) this.aimY = 0;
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
      if (this.opts.stageId === 'metal_dragon') {
        // Bubbling lava floor: bounce high & take damage!
        this.py = GROUND_Y - 6;
        this.pvy = -960;
        this.onGround = false;
        this.airJumpsLeft = this.isChalice ? 1 : 0;
        this.damagePlayer();
        this.spawnBurst(this.px, GROUND_Y, 14, '#f97316');
      } else {
        this.py = GROUND_Y;
        this.pvy = 0;
        landed = true;
      }
    }

    // Metal Dragon Phase 2 tongue runway: cannot stand on it (contact damage + bounce)!
    if (
      this.opts.stageId === 'metal_dragon' &&
      this.dragonTongueActive &&
      this.bossPhase === 2 &&
      this.px > 180 &&
      this.px < 1140 &&
      this.py > 480 &&
      this.py - 54 < 528
    ) {
      this.damagePlayer();
      this.pvy = -780;
      this.py = 472;
      this.onGround = false;
      this.spawnBurst(this.px, 492, 10, '#f43f5e');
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

    const loopPitch =
      this.activeWeapon === 'spread'
        ? 1.18
        : this.activeWeapon === 'chaser'
          ? 1.1
          : this.activeWeapon === 'roundabout'
            ? 0.94
            : this.activeWeapon === 'lobber'
              ? 0.82
              : 1.0;

    if (this.activeWeapon === 'charge') {
      arcadeAudio.stopShootingLoop();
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
    } else {
      arcadeAudio.setShootingLoop(shouldShoot, loopPitch);
      if (shouldShoot && this.fireCd <= 0) {
        this.fireWeapon();
      }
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
      const superArt = this.opts.equippedSuper;
      if (superArt === 'super_beam') {
        // Super Art I: Massive Energy Beam dealing exactly 250 damage + sound!
        this.superBeamTimer = 0.85;
        this.superBeamY = exBaseY;
        this.superBeamDir = this.facing;
        this.superBeamColor = '#06b6d4';
        this.setBanner('УЛЬТА I: ЛУЧ! (-250 HP)', 1.25);
        this.shakeMag = 16;
        this.hitstop = 0.08;
        this.invulnTimer = Math.max(this.invulnTimer, 1.0);
        arcadeAudio.superBeam();
        this.bossHp = Math.max(0, this.bossHp - 250);
        this.bossHitFlash = 0.25;
        this.spawnBurst(this.bx, this.by, 24, '#06b6d4');
        this.spawnBurst(this.px + this.facing * 50, exBaseY, 16, '#fef08a');
        // Clear enemy projectiles hit by the giant beam
        for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
          const eb = this.enemyBullets[i];
          if (!eb.isTarget && Math.abs(eb.y - exBaseY) <= 115) {
            this.spawnBurst(eb.x, eb.y, 4, '#fef08a');
            this.enemyBullets.splice(i, 1);
          }
        }
      } else if (superArt === 'super_shield') {
        this.superShieldTimer = 4.5;
        this.invulnTimer = Math.max(this.invulnTimer, 4.5);
        this.setBanner('УЛЬТА II: ЗОЛОТОЙ ЩИТ!', 1.25);
        this.shakeMag = 10;
        arcadeAudio.superShield();
        this.bossHp = Math.max(0, this.bossHp - 100);
        this.bossHitFlash = 0.16;
        this.spawnBurst(this.px, exBaseY, 22, '#facc15');
      } else if (superArt === 'super_giant') {
        this.superBeamTimer = 1.0;
        this.superBeamY = exBaseY;
        this.superBeamDir = this.facing;
        this.superBeamColor = '#a855f7';
        this.setBanner('УЛЬТА III: ГИГАНТ! (-350 HP)', 1.3);
        this.shakeMag = 18;
        this.hitstop = 0.09;
        this.invulnTimer = Math.max(this.invulnTimer, 1.15);
        arcadeAudio.superBeam();
        this.bossHp = Math.max(0, this.bossHp - 350);
        this.bossHitFlash = 0.3;
        this.spawnBurst(this.bx, this.by, 32, '#f0abfc');
      } else {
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

    // Co-op: parry fallen brother Mugman's floating soul to revive him!
    if (this.coopActive && this.p2Ghost.active && !this.p2Ghost.gone) {
      if (Math.hypot(this.p2Ghost.x - cx, this.p2Ghost.y - cy) <= PARRY_RADIUS + 38 + bonus) {
        this.revivePlayer(2);
        if (!this.isPlane) {
          this.pvy = this.isChalice ? -560 : JUMP_VEL * 0.94;
          if (this.isChalice) this.airJumpsLeft = 1;
        }
        this.exCharge = Math.min(500, this.exCharge + 100);
        this.parries += 1;
        this.parryFlash = 0.28;
        return true;
      }
    }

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

  private tryParry2(explicitPress: boolean): boolean {
    const cx = this.p2.x;
    const cy = this.isPlane ? this.p2.y : this.p2.y - 34;
    const bonus = explicitPress ? (this.p2.isChalice ? 26 : 18) : 0;

    // Co-op: Mugman parries fallen brother Cuphead's floating soul to revive him!
    if (this.p1Ghost.active && !this.p1Ghost.gone) {
      if (Math.hypot(this.p1Ghost.x - cx, this.p1Ghost.y - cy) <= PARRY_RADIUS + 38 + bonus) {
        this.revivePlayer(1);
        if (!this.isPlane) {
          this.p2.vy = this.p2.isChalice ? -560 : JUMP_VEL * 0.94;
          if (this.p2.isChalice) this.p2.airJumpsLeft = 1;
        }
        this.p2.exCharge = Math.min(500, this.p2.exCharge + 100);
        this.parries += 1;
        this.p2.parryFlash = 0.28;
        return true;
      }
    }

    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      if (!b.parryable || b.parried) continue;
      if (Math.hypot(b.x - cx, b.y - cy) <= b.radius + PARRY_RADIUS + bonus) {
        b.parried = true;
        b.life = 0;
        if (this.isPlane) {
          this.p2.invulnTimer = Math.max(this.p2.invulnTimer, 0.22);
        } else {
          this.p2.vy = this.p2.isChalice ? -540 : JUMP_VEL * 0.92;
          if (this.p2.isChalice) this.p2.airJumpsLeft = 1;
        }
        this.p2.exCharge = Math.min(500, this.p2.exCharge + 100);
        this.parries += 1;
        this.p2.parryFlash = 0.26;
        this.hitstop = 0.07;
        this.shakeMag = 6;
        arcadeAudio.parry();
        this.spawnRing(b.x, b.y, '#ff2e97');
        this.spawnBurst(b.x, b.y, 14, '#ff2e97');
        this.enemyBullets.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  private revivePlayer(who: 1 | 2): void {
    this.hitstop = 0.08;
    this.shakeMag = 8;
    arcadeAudio.parry();
    if (who === 1) {
      this.hp = 1;
      this.px = Math.max(60, Math.min(ARENA_W - 60, this.p1Ghost.x));
      this.py = this.isPlane ? Math.max(80, Math.min(ARENA_H - 80, this.p1Ghost.y)) : Math.min(GROUND_Y, Math.max(120, this.p1Ghost.y + 34));
      this.pvy = this.isPlane ? 0 : -420;
      this.invulnTimer = 2.0;
      this.p1Ghost.active = false;
      this.p1Ghost.gone = false;
      this.spawnRing(this.px, this.py - 34, '#ff2e97');
      this.spawnBurst(this.px, this.py - 34, 18, '#facc15');
    } else {
      this.p2.hp = 1;
      this.p2.x = Math.max(60, Math.min(ARENA_W - 60, this.p2Ghost.x));
      this.p2.y = this.isPlane ? Math.max(80, Math.min(ARENA_H - 80, this.p2Ghost.y)) : Math.min(GROUND_Y, Math.max(120, this.p2Ghost.y + 34));
      this.p2.vy = this.isPlane ? 0 : -420;
      this.p2.invulnTimer = 2.0;
      this.p2Ghost.active = false;
      this.p2Ghost.gone = false;
      this.spawnRing(this.p2.x, this.p2.y - 34, '#38bdf8');
      this.spawnBurst(this.p2.x, this.p2.y - 34, 18, '#facc15');
    }
    this.setBanner('БРАТ СПАСЁН!', 1.35);
  }

  private updateGhosts(dt: number): void {
    const floatSpeed = 76;
    if (this.p1Ghost.active && !this.p1Ghost.gone) {
      this.p1Ghost.y -= floatSpeed * dt;
      this.p1Ghost.x = Math.max(70, Math.min(ARENA_W - 70, this.p1Ghost.x + Math.sin(this.elapsed * 5.2) * 38 * dt));
      if (this.p1Ghost.y < -70) {
        this.p1Ghost.active = false;
        this.p1Ghost.gone = true;
      }
    }
    if (this.p2Ghost.active && !this.p2Ghost.gone) {
      this.p2Ghost.y -= floatSpeed * dt;
      this.p2Ghost.x = Math.max(70, Math.min(ARENA_W - 70, this.p2Ghost.x + Math.cos(this.elapsed * 5.0) * 38 * dt));
      if (this.p2Ghost.y < -70) {
        this.p2Ghost.active = false;
        this.p2Ghost.gone = true;
      }
    }
  }

  private updatePlayer2(dt: number, edges: { jump: boolean; dash: boolean; ex: boolean }): void {
    const p = this.p2;
    const mx = Math.abs(this.input2.moveX) > 0.14 ? this.input2.moveX : 0;
    const my = Math.abs(this.input2.moveY) > 0.14 ? this.input2.moveY : 0;

    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.fireCd > 0) p.fireCd -= dt;
    if (p.muzzleFlash > 0) p.muzzleFlash -= dt;
    if (p.parryFlash > 0) p.parryFlash -= dt;
    if (p.hurtRecoil > 0) p.hurtRecoil = Math.max(0, p.hurtRecoil - dt * 4);
    if (p.shootRecoil > 0) p.shootRecoil = Math.max(0, p.shootRecoil - dt * 8);
    p.blinkTimer -= dt;
    if (p.blinkTimer < -0.14) p.blinkTimer = 2.2 + Math.random() * 2.4;

    if (this.isPlane) {
      p.facing = 1;
      p.aimX = 1;
      p.aimY = 0;
      p.ducking = false;
      p.onGround = false;
      if (edges.jump && !p.isChalice) this.tryParry2(true);
      if (edges.dash && p.dashCd <= 0 && p.dashTimer <= 0) {
        p.dashTimer = DASH_DURATION;
        p.dashCd = DASH_COOLDOWN * 0.9;
        arcadeAudio.dash();
        if (p.isChalice) {
          p.parryFlash = 0.28;
          this.tryParry2(true);
        } else if (p.equippedCharm === 'smoke_dash') {
          p.invulnTimer = Math.max(p.invulnTimer, DASH_DURATION + 0.1);
        }
      }
      if (p.dashTimer > 0) {
        p.dashTimer -= dt;
        const len = Math.hypot(mx, my);
        p.vx = (len > 0.2 ? mx / len : 1) * 860;
        p.vy = (len > 0.2 ? my / len : 0) * 640;
        if (p.isChalice) this.tryParry2(true);
        if (p.equippedCharm === 'smoke_dash') p.invulnTimer = Math.max(p.invulnTimer, 0.06);
      } else {
        p.vx = mx * 490;
        p.vy = my * 460;
      }
      p.x = Math.max(66, Math.min(ARENA_W - 210, p.x + p.vx * dt));
      p.y = Math.max(70, Math.min(ARENA_H - 72, p.y + p.vy * dt));
      p.planeTilt += (Math.max(-0.34, Math.min(0.34, p.vy / 1100)) - p.planeTilt) * Math.min(1, dt * 14);
      if (p.equippedCharm === 'auto_parry') this.tryParry2(false);
      if (edges.ex && p.exCharge >= 100) this.fireExSpecial2();
      if ((this.input2.shootHeld || this.opts.autoFire) && p.fireCd <= 0) {
        p.fireCd = 0.095;
        p.muzzleFlash = 0.05;
        p.shootRecoil = 1;
        const col = p.isChalice ? '#fbbf24' : '#38bdf8';
        for (const oy of [-9, 9]) {
          this.playerBullets.push({
            x: p.x + 48,
            y: p.y + oy,
            vx: 1180,
            vy: oy * 0.4,
            radius: 7.5,
            damage: 11.5,
            color: col,
            accent: '#ffffff',
            weapon: 'peashooter',
            life: 1.2,
            maxLife: 1.2,
            owner: 2,
          });
        }
      }
      return;
    }

    const faceThreshold = p.onGround ? 0.24 : 0.30;
    if (mx > faceThreshold) p.facing = 1;
    else if (mx < -faceThreshold) p.facing = -1;

    const aimMx = Math.abs(mx) > faceThreshold ? mx : 0;
    const aimMy = my < -0.28 || (!p.onGround && my > 0.38) ? my : 0;
    if (aimMx !== 0 || aimMy !== 0) {
      const effX = aimMx !== 0 ? aimMx : aimMy !== 0 ? 0 : p.facing;
      const ang = Math.round(Math.atan2(aimMy, effX) / (Math.PI / 4)) * (Math.PI / 4);
      p.aimX = Math.abs(Math.cos(ang)) < 0.05 ? 0 : Math.cos(ang);
      p.aimY = Math.abs(Math.sin(ang)) < 0.05 ? 0 : Math.sin(ang);
    } else {
      p.aimX = p.facing;
      p.aimY = 0;
    }

    p.ducking = p.onGround && (this.input2.duckHeld || my > 0.58) && Math.abs(mx) < 0.3;
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 16);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 16);

    if (p.onGround) {
      p.coyoteTimer = 0.1;
      p.airJumpsLeft = p.isChalice ? 1 : 0;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (edges.jump) {
      p.jumpBuffer = 0.12;
      if (!p.onGround) {
        if (p.isChalice && p.coyoteTimer <= 0 && p.airJumpsLeft > 0) {
          p.airJumpsLeft -= 1;
          p.vy = -640;
          p.jumpBuffer = 0;
          p.squashX = 0.72;
          p.squashY = 1.32;
          arcadeAudio.jump();
          this.spawnRing(p.x, p.y - 16, '#fbbf24');
        } else if (!p.isChalice) {
          this.tryParry2(true);
        }
      }
    } else {
      p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    }

    if (!p.onGround && (p.equippedCharm === 'auto_parry' || (!p.isChalice && p.parryFlash > 0))) {
      this.tryParry2(false);
    }

    if (edges.dash && p.dashCd <= 0 && p.dashTimer <= 0) {
      p.dashTimer = DASH_DURATION;
      p.dashCd = DASH_COOLDOWN;
      p.vy = 0;
      p.squashX = 1.38;
      p.squashY = 0.72;
      arcadeAudio.dash();
      if (p.isChalice) {
        p.parryFlash = 0.28;
        this.tryParry2(true);
      } else if (p.equippedCharm === 'smoke_dash') {
        p.invulnTimer = Math.max(p.invulnTimer, DASH_DURATION + 0.08);
        this.spawnSmokePuff(p.x, p.y - 34, 6);
      } else {
        this.spawnBurst(p.x, p.y - 30, 8, '#38bdf8');
      }
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.facing * DASH_SPEED;
      p.vy = 0;
      if (p.isChalice) this.tryParry2(true);
      if (p.equippedCharm === 'smoke_dash') p.invulnTimer = Math.max(p.invulnTimer, 0.06);
    } else {
      p.vx = p.ducking ? 0 : mx * PLAYER_SPEED;
      if (p.jumpBuffer > 0 && p.coyoteTimer > 0) {
        if (p.ducking && p.y < GROUND_Y - 10) {
          p.y += 14;
          p.onGround = false;
          p.coyoteTimer = 0;
          p.jumpBuffer = 0;
        } else {
          p.vy = p.isChalice ? -780 : JUMP_VEL;
          p.onGround = false;
          p.coyoteTimer = 0;
          p.jumpBuffer = 0;
          p.squashX = 0.78;
          p.squashY = 1.28;
          arcadeAudio.jump();
        }
      }
      if (!this.input2.jumpHeld && p.vy < -320) p.vy *= 0.85;
      p.vy += GRAVITY * dt;
    }

    const prevY = p.y;
    p.x = Math.max(46, Math.min(ARENA_W - 46, p.x + p.vx * dt));
    p.y += p.vy * dt;

    let landed = false;
    if (p.vy >= 0 && !this.input2.duckHeld) {
      for (const plat of this.platforms) {
        if (p.x >= plat.x - 16 && p.x <= plat.x + plat.w + 16 && prevY <= plat.y + 18 && p.y >= plat.y - 4) {
          p.y = plat.y;
          p.vy = 0;
          if (plat.prevX !== undefined) p.x = Math.max(46, Math.min(ARENA_W - 46, p.x + (plat.x - plat.prevX)));
          landed = true;
          break;
        }
      }
    }
    if (p.y >= GROUND_Y) {
      if (this.opts.stageId === 'metal_dragon') {
        p.y = GROUND_Y - 6;
        p.vy = -960;
        p.onGround = false;
        p.airJumpsLeft = p.isChalice ? 1 : 0;
        this.damagePlayer2();
        this.spawnBurst(p.x, GROUND_Y, 12, '#f97316');
      } else {
        p.y = GROUND_Y;
        p.vy = 0;
        landed = true;
      }
    }
    if (
      this.opts.stageId === 'metal_dragon' &&
      this.dragonTongueActive &&
      this.bossPhase === 2 &&
      p.x > 180 &&
      p.x < 1140 &&
      p.y > 480 &&
      p.y - 54 < 528
    ) {
      this.damagePlayer2();
      p.vy = -780;
      p.y = 472;
      p.onGround = false;
    }
    p.onGround = landed;
    if (Math.abs(p.vx) > 20 && p.onGround) p.runCycle += dt * 15.5;

    if (edges.ex && p.exCharge >= 100) this.fireExSpecial2();

    const shouldShoot = this.input2.shootHeld || this.opts.autoFire;
    if (p.activeWeapon === 'charge') {
      if (shouldShoot) {
        p.wasCharging = true;
        p.chargeTime = Math.min(1.1, p.chargeTime + dt);
        if (this.opts.autoFire && p.chargeTime >= 0.95 && p.fireCd <= 0) {
          this.fireWeapon2(true);
        }
      } else if (p.wasCharging) {
        this.fireWeapon2(p.chargeTime >= 0.55);
      }
    } else if (shouldShoot && p.fireCd <= 0) {
      this.fireWeapon2(false);
    }
  }

  private fireWeapon2(charged: boolean): void {
    const p = this.p2;
    const w = getWeapon(p.activeWeapon);
    p.fireCd = w.fireRate;
    p.muzzleFlash = 0.065;
    p.shootRecoil = 1;
    p.wasCharging = false;
    const sx = p.x + p.aimX * 30;
    const sy = p.y - (p.ducking ? 24 : 38) + p.aimY * 24;
    const baseAng = Math.atan2(p.aimY, p.aimX);

    if (p.activeWeapon === 'charge') {
      p.chargeTime = 0;
      const spd = charged ? 1050 : 760;
      this.playerBullets.push({
        x: sx,
        y: sy,
        vx: Math.cos(baseAng) * spd,
        vy: Math.sin(baseAng) * spd,
        radius: charged ? 24 : 10,
        damage: charged ? w.damage : 16,
        color: w.color,
        accent: w.accent,
        weapon: 'charge',
        life: 1.6,
        maxLife: 1.6,
        pierce: charged,
        owner: 2,
      });
    } else if (p.activeWeapon === 'spread') {
      for (const off of [-0.42, -0.21, 0, 0.21, 0.42]) {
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
          owner: 2,
        });
      }
    } else if (p.activeWeapon === 'lobber') {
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
        owner: 2,
      });
    } else {
      const spd = p.activeWeapon === 'chaser' ? 650 : p.activeWeapon === 'roundabout' ? 780 : 980;
      this.playerBullets.push({
        x: sx,
        y: sy,
        vx: Math.cos(baseAng) * spd,
        vy: Math.sin(baseAng) * spd,
        radius: p.activeWeapon === 'roundabout' ? 12 : 9,
        damage: w.damage,
        color: w.color,
        accent: w.accent,
        weapon: p.activeWeapon,
        life: 2.0,
        maxLife: 2.0,
        returned: p.activeWeapon === 'roundabout' ? false : undefined,
        owner: 2,
      });
    }
  }

  private fireExSpecial2(): void {
    const p = this.p2;
    const isSuper = p.exCharge >= 500;
    const exBaseY = this.isPlane ? p.y : p.y - 36;
    arcadeAudio.exSpecial();
    if (isSuper) {
      p.exCharge = 0;
      p.invulnTimer = Math.max(p.invulnTimer, 0.9);
      this.setBanner('СУПЕР МАГМЭНА!', 1.0);
      for (let i = -2; i <= 2; i++) {
        this.playerBullets.push({
          x: p.x + 30,
          y: exBaseY + i * 24,
          vx: p.facing * 1250,
          vy: i * 40,
          radius: 26,
          damage: 90,
          color: i % 2 === 0 ? '#38bdf8' : '#2563eb',
          accent: '#ffffff',
          weapon: p.activeWeapon,
          life: 1.1,
          maxLife: 1.1,
          isEx: true,
          pierce: true,
          owner: 2,
        });
      }
    } else {
      p.exCharge -= 100;
      const w = getWeapon(p.activeWeapon);
      this.playerBullets.push({
        x: p.x + p.aimX * 36,
        y: exBaseY + p.aimY * 24,
        vx: p.aimX * (this.isPlane ? 980 : 820),
        vy: p.aimY * 820,
        radius: 28,
        damage: 86,
        color: '#38bdf8',
        accent: w.accent,
        weapon: p.activeWeapon,
        life: 1.6,
        maxLife: 1.6,
        isEx: true,
        pierce: true,
        owner: 2,
      });
      this.spawnBurst(p.x, exBaseY, 12, '#38bdf8');
    }
    this.exUsed += 1;
    p.vx = -p.aimX * 260;
    p.squashX = 0.72;
    p.squashY = 1.28;
  }

  private damagePlayer(): void {
    const smokeDashImmune = this.dashTimer > 0 && this.opts.equippedCharm === 'smoke_dash';
    if (
      this.hp <= 0 ||
      smokeDashImmune ||
      this.superShieldTimer > 0 ||
      this.invulnTimer > 0 ||
      this.bossDeadTimer > 0 ||
      this.finished
    )
      return;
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
        this.hp = this.maxHp;
        this.setBanner('ПОПРОБУЙ ЕЩЁ РАЗ!', 1.0);
      } else if (this.coopActive) {
        this.p1Ghost = { active: true, x: this.px, y: this.isPlane ? this.py : this.py - 38, gone: false };
        this.checkCoopDefeat();
      } else {
        this.finishBattle(false);
      }
    }
  }

  private damagePlayer2(): void {
    const p = this.p2;
    const smokeDashImmune = p.dashTimer > 0 && p.equippedCharm === 'smoke_dash';
    if (!this.coopActive || p.hp <= 0 || smokeDashImmune || p.invulnTimer > 0 || this.bossDeadTimer > 0 || this.finished) return;
    p.hp -= 1;
    this.damageTaken += 1;
    p.invulnTimer = 1.45;
    p.hurtRecoil = 1;
    this.hitstop = 0.08;
    this.shakeMag = 10;
    p.squashX = 1.4;
    p.squashY = 0.65;
    arcadeAudio.playerHurt();
    this.spawnBurst(p.x, p.y - 34, 16, '#38bdf8');

    if (p.hp <= 0) {
      this.p2Ghost = { active: true, x: p.x, y: this.isPlane ? p.y : p.y - 38, gone: false };
      this.checkCoopDefeat();
    }
  }

  private checkCoopDefeat(): void {
    const p1Alive = this.hp > 0;
    const p2Alive = this.coopActive && this.p2.hp > 0;
    if (!p1Alive && !p2Alive) {
      this.finishBattle(false);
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
      this.shakeMag = 18;
      this.hitstop = 0.14;
      this.bossAttackTimer = this.opts.stageId === 'veggie_gang' ? 1.45 : 1.55;
      // Start dramatic Cuphead-style phase transition FX!
      this.phaseTransMax = 1.15;
      this.phaseTransTimer = 1.15;
      this.phaseTransFlash = 0.9;
      this.phaseTransOriginX = this.bx;
      this.phaseTransOriginY = this.by;
      this.phaseTransColor =
        targetPhase >= 3 ? '#ef4444' : this.bossDef.primaryColor || '#facc15';
      // Clear unfair overlapping bullets so player admires the transform safely
      this.enemyBullets = [];
      this.spawnRing(this.bx, this.by, '#ffffff');
      this.spawnRing(this.bx, this.by, this.phaseTransColor);
      this.spawnSmokePuff(this.bx, this.by, 18);
      this.spawnBurst(this.bx, this.by, 34, this.bossDef.secondaryColor);
      this.spawnBurst(this.bx, this.by, 20, '#facc15');
      this.emitBattleSfx('boss_phase');
      if (this.opts.stageId === 'veggie_gang') {
        this.veggieTransitionGrace = 1.9;
        if (targetPhase === 2) {
          this.bBaseX = 640;
          this.bBaseY = GROUND_Y - 126;
          this.bx = 640;
          this.by = GROUND_Y - 126;
          this.phaseTransOriginX = 640;
          this.phaseTransOriginY = GROUND_Y - 126;
          this.onionCrying = true;
          this.setBanner('ФАЗА 2: ПЛАЧУЩИЙ ЛУК!', 1.55);
          if (Math.abs(this.px - 640) < 130) {
            this.px = this.px < 640 ? 440 : 840;
          }
          this.spawnSmokePuff(640, GROUND_Y - 10, 16);
        } else if (targetPhase === 3) {
          this.bBaseX = 640;
          this.bBaseY = GROUND_Y - 190;
          this.bx = 640;
          this.by = GROUND_Y - 190;
          this.phaseTransOriginX = 640;
          this.phaseTransOriginY = GROUND_Y - 190;
          this.onionCrying = false;
          this.carrotMode = 'homing';
          this.carrotEyeWaiting = false;
          this.carrotBeamsLeft = 0;
          this.setBanner('ФАЗА 3: МОРКОВКА!', 1.65);
          this.spawnSmokePuff(640, GROUND_Y - 12, 18);
        }
      } else if (this.opts.stageId === 'metal_dragon') {
        if (targetPhase === 2) {
          this.dragonFlyBgTimer = 2.1;
          this.dragonTongueActive = false;
          this.dragonRobotTimer = 2.8;
          this.bossAttackTimer = 2.6;
          this.setBanner('ФАЗА 2: ОГНЕННЫЙ ЯЗЫК!', 1.8);
        } else if (targetPhase === 3) {
          this.dragonTongueActive = false;
          this.dragonFlyBgTimer = 0;
          this.bBaseX = 995;
          this.bBaseY = 340;
          this.bx = 995;
          this.by = 340;
          this.phaseTransOriginX = 995;
          this.phaseTransOriginY = 340;
          this.dragonFlamerCd = this.opts.difficulty === 'expert' ? 3.2 : 4.2;
          this.bossAttackTimer = 1.45;
          this.setBanner('ФАЗА 3: ТРИ ГОЛОВЫ!', 1.75);
        }
      } else if (this.opts.stageId === 'sky_baron') {
        this.setBanner(
          targetPhase === 2 ? 'ФАЗА 2: ДИРИЖАБЛЬ!' : 'ФАЗА 3: РЕАКТИВНЫЙ МЕХ!',
          1.55
        );
      } else {
        this.setBanner(
          targetPhase >= 3 ? `ФАЗА ${this.bossPhase}: ФИНАЛ!` : `ФАЗА ${this.bossPhase}: ЯРОСТЬ!`,
          1.45
        );
      }
    }

    if (this.phaseTransTimer > 0) {
      this.phaseTransTimer = Math.max(0, this.phaseTransTimer - dt);
    }
    if (this.phaseTransFlash > 0) {
      this.phaseTransFlash = Math.max(0, this.phaseTransFlash - dt * 2.2);
    }

    if (this.veggieTransitionGrace > 0) this.veggieTransitionGrace -= dt;
    if (this.veggieSpitAnim > 0) this.veggieSpitAnim = Math.max(0, this.veggieSpitAnim - dt * 5);
    if (this.bossShootAnim > 0) this.bossShootAnim = Math.max(0, this.bossShootAnim - dt * 3.8);

    // Metal Dragon Phase 2 background fly-across timer
    if (this.opts.stageId === 'metal_dragon') {
      if (this.dragonFlyBgTimer > 0) {
        this.dragonFlyBgTimer = Math.max(0, this.dragonFlyBgTimer - dt);
        if (this.dragonFlyBgTimer <= 0 && this.bossPhase === 2) {
          this.bBaseX = 165;
          this.bBaseY = 400;
          this.bx = 165;
          this.by = 400;
          this.dragonTongueActive = true;
          this.shakeMag = 12;
          this.spawnSmokePuff(190, 495, 14);
        }
      }
      // Phase 1 Tail Slam cooldown (15-20s Normal/Simple, 5-10s Expert)
      if (this.bossPhase === 1) {
        this.dragonTailCd -= dt;
        if (this.dragonTailCd <= 0) {
          const isExp = this.opts.difficulty === 'expert';
          this.dragonTailCd = isExp ? 5 + Math.random() * 5 : 15 + Math.random() * 5;
          const lockX = Math.max(90, Math.min(820, this.px));
          this.enemyBullets.push({
            x: lockX - 36,
            y: 0,
            vx: 0,
            vy: 0,
            radius: 36,
            w: 72,
            h: GROUND_Y,
            color: '#94a3b8',
            parryable: false,
            kind: 'dragon_tail_warn',
            life: 2.55,
            maxLife: 2.55,
            warnTimer: 2.0,
          });
        }
      }
      // Phase 3 Middle Head Center Flamethrower
      if (this.bossPhase === 3) {
        this.dragonFlamerCd -= dt;
        if (this.dragonFlamerCd <= 0) {
          const isExp = this.opts.difficulty === 'expert';
          this.dragonFlamerCd = isExp ? 4.2 : 5.4;
          this.enemyBullets.push({
            x: 0,
            y: 410,
            vx: 0,
            vy: 0,
            radius: 44,
            w: this.bx - 90,
            h: 92,
            color: '#f97316',
            parryable: false,
            kind: 'laser_warn',
            life: 2.4,
            maxLife: 2.4,
            warnTimer: 0.95,
          });
        }
      }
    }

    // Idle boss motion per character
    const sway = this.bossPhase >= 3 ? 1.45 : 1;
    if (this.opts.stageId === 'veggie_gang') {
      if (this.bossPhase === 1) {
        // Potato anchored firmly on right side with fierce breathing squash
        this.bx = 1005;
        this.by = GROUND_Y - 122 + Math.sin(this.bossAnim * 5.5) * 4;
      } else if (this.bossPhase === 2) {
        // Onion trembling & crying right in the center!
        this.bx = 640 + Math.sin(this.bossAnim * 24) * 3.5;
        this.by = GROUND_Y - 126 + Math.sin(this.bossAnim * 6) * 3;
      } else {
        // Carrot swaying psychically in center-back!
        this.bx = 640 + Math.sin(this.bossAnim * 1.6) * 14;
        this.by = GROUND_Y - 190 + Math.cos(this.bossAnim * 2.4) * 6;
      }

      // Carrot 3rd-eye waiting laser logic: waits until player stops moving (or max 1.15s)!
      if (this.bossPhase === 3 && this.carrotEyeWaiting) {
        this.carrotEyeGlow = Math.min(1, this.carrotEyeGlow + dt * 2.5);
        this.carrotWaitTime += dt;
        const playerSpeed = Math.hypot(this.pvx, this.pvy);
        if (playerSpeed < 50) {
          this.carrotStillTime += dt;
        } else {
          this.carrotStillTime = Math.max(0, this.carrotStillTime - dt * 0.5);
        }

        if (this.carrotStillTime >= 0.16 || this.carrotWaitTime >= 1.15) {
          // Lock exact spot where player stopped and fire psychic 3rd-eye beam!
          const eyeX = this.bx;
          const eyeY = this.by - 62;
          const targetX = this.px;
          const targetY = this.py - (this.ducking ? 20 : 34);
          this.enemyBullets.push({
            x: targetX,
            y: targetY,
            ox: eyeX,
            oy: eyeY,
            tx: targetX,
            ty: targetY,
            vx: 0,
            vy: 0,
            radius: 18,
            color: '#facc15',
            parryable: false,
            kind: 'psy_warn',
            life: 0.92,
            maxLife: 0.92,
            warnTimer: 0.48,
          });
          this.carrotBeamsLeft -= 1;
          this.carrotStillTime = 0;
          this.carrotWaitTime = 0;
          if (this.carrotBeamsLeft <= 0) {
            this.carrotEyeWaiting = false;
            this.carrotMode = 'homing';
            this.bossAttackTimer = 1.65;
          } else {
            this.carrotEyeWaiting = false;
            this.bossAttackTimer = 0.72; // brief pause before tracking next stop!
          }
        }
      } else if (this.carrotEyeGlow > 0) {
        this.carrotEyeGlow = Math.max(0, this.carrotEyeGlow - dt * 2.0);
      }
    } else if (this.opts.stageId === 'volt_diva') {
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
      if (this.dragonFlyBgTimer > 0) {
        // Hidden behind scene while flying across background
        this.bx = -400;
        this.by = -400;
      } else if (this.bossPhase === 2) {
        this.bx = 160 + Math.sin(this.bossAnim * 1.4) * 8;
        this.by = 410 + Math.sin(this.bossAnim * 2.1) * 10;
      } else {
        this.bx = 990 + Math.sin(this.bossAnim * 0.9 * sway) * 32;
        this.by = 340 + Math.sin(this.bossAnim * 1.65 * sway) * (this.bossPhase === 3 ? 32 : 42);
      }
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
    } else if (this.opts.stageId === 'the_devil') {
      // Devil towers in the middle-center background!
      this.bx = 640 + Math.sin(this.bossAnim * 0.9 * sway) * 20;
      this.by = 268 + Math.cos(this.bossAnim * 1.4) * 10;
    } else {
      this.bx = this.bBaseX + Math.cos(this.bossAnim * 1.2 * sway) * 65;
      this.by = this.bBaseY + Math.sin(this.bossAnim * 2.0 * sway) * 80;
    }

    // Explicit boss body contact damage (smoke dash passes cleanly through; no unfair hit for veggie_gang Carrot/Onion or Devil background!)
    const skipContact =
      this.opts.stageId === 'the_devil' ||
      (this.opts.stageId === 'veggie_gang' &&
        (this.bossPhase >= 2 || this.veggieTransitionGrace > 0)) ||
      (this.opts.stageId === 'metal_dragon' && this.dragonFlyBgTimer > 0);
    const bossHitRadius = this.opts.stageId === 'metal_dragon' ? 92 : this.opts.stageId === 'sky_baron' && this.bossPhase === 2 ? 105 : 76;
    const smokeDashImmune = this.dashTimer > 0 && this.opts.equippedCharm === 'smoke_dash';
    const playerCy = this.isPlane ? this.py : this.py - (this.ducking ? 22 : 34);
    if (
      !skipContact &&
      this.hp > 0 &&
      !smokeDashImmune &&
      Math.hypot(this.px - this.bx, playerCy - this.by) <= bossHitRadius + 16
    ) {
      this.damagePlayer();
    }
    if (!skipContact && this.coopActive && this.p2.hp > 0) {
      const p2SmokeImmune = this.p2.dashTimer > 0 && this.p2.equippedCharm === 'smoke_dash';
      const p2Cy = this.isPlane ? this.p2.y : this.p2.y - (this.p2.ducking ? 22 : 34);
      if (!p2SmokeImmune && Math.hypot(this.p2.x - this.bx, p2Cy - this.by) <= bossHitRadius + 16) {
        this.damagePlayer2();
      }
    }

    this.bossAttackTimer -= dt;
    if (
      this.bossAttackTimer <= 0 &&
      !this.carrotEyeWaiting &&
      !(this.opts.stageId === 'metal_dragon' && this.dragonFlyBgTimer > 0)
    ) {
      this.launchBossAttack(speed);
    }
  }

  private launchBossAttack(speed: number): void {
    const p = this.bossPhase;
    const isExpert = this.opts.difficulty === 'expert';
    this.bossPatternIdx = (this.bossPatternIdx + 1) % 3;

    // Trigger crisp recoil/squash-stretch shooting animation + comic muzzle burst!
    const isCarrotLaserWait =
      this.opts.stageId === 'veggie_gang' && p >= 3 && (this.carrotBeamsLeft > 0 || this.carrotMode === 'laser');
    if (!isCarrotLaserWait) {
      this.bossShootAnim = 1;
      const isLeftDragon = this.opts.stageId === 'metal_dragon' && p === 2;
      const isOnion = this.opts.stageId === 'veggie_gang' && p === 2;
      this.bossShootFlashX = isOnion ? this.bx : isLeftDragon ? this.bx + 92 : this.bx - 88;
      this.bossShootFlashY = isOnion
        ? this.by - 18
        : this.opts.stageId === 'veggie_gang' && p === 1
          ? GROUND_Y - 40
          : this.opts.stageId === 'metal_dragon' && p === 3
            ? this.by - 96
            : this.by;
      this.spawnBurst(this.bossShootFlashX, this.bossShootFlashY, 7, this.bossDef.secondaryColor);
      this.spawnRing(this.bossShootFlashX, this.bossShootFlashY, '#ffffff');
    }

    if (this.opts.stageId === 'veggie_gang') {
      if (p === 1) {
        // Phase 1: Potato — spits 3 BIGGER, SLOWER brown dirt clods + 4th PINK parryable dirt clod along ground; gets faster each volley!
        const volleyBoost = Math.min(1.65, 1 + this.potatoVolleys * 0.12);
        const isPink = this.potatoShotIdx === 3;
        this.veggieSpitAnim = 1;
        this.enemyBullets.push({
          x: this.bx - 76,
          y: GROUND_Y - 40,
          vx: -(285 * volleyBoost * speed),
          vy: 0,
          radius: isPink ? 36 : 33,
          color: isPink ? '#ff2e97' : '#854d0e',
          parryable: isPink,
          kind: 'dirt',
          life: 5.5,
          maxLife: 5.5,
          angle: 0,
        });
        this.spawnBurst(this.bx - 84, GROUND_Y - 40, 8, isPink ? '#ff2e97' : '#a16207');
        this.emitBattleSfx('boss_shot_lo');

        this.potatoShotIdx += 1;
        if (this.potatoShotIdx >= 4) {
          this.potatoShotIdx = 0;
          this.potatoVolleys += 1;
          this.bossAttackTimer = Math.max(0.88, 1.55 / volleyBoost);
        } else {
          this.bossAttackTimer = Math.max(0.46, 0.90 / volleyBoost);
        }
      } else if (p === 2) {
        // Phase 2: Crying Onion — tears rain from the top of the screen, some PINK parryable!
        const count = isExpert ? 4 : 3;
        for (let i = 0; i < count; i++) {
          const isPink = i === 0 && Math.random() < 0.72;
          const side = Math.random() < 0.5 ? -1 : 1;
          const tx = side < 0 ? 75 + Math.random() * 440 : 765 + Math.random() * 440;
          this.enemyBullets.push({
            x: tx,
            y: -30 - i * 45,
            vx: 0,
            vy: (320 + Math.random() * 90) * speed,
            radius: isPink ? 20 : 17,
            color: isPink ? '#ff2e97' : '#38bdf8',
            parryable: isPink,
            kind: 'tear',
            life: 4.2,
            maxLife: 4.2,
          });
        }
        this.emitBattleSfx('boss_cry');
        this.bossAttackTimer = isExpert ? 0.58 : 0.78;
      } else {
        // Phase 3: Carrot — alternates homing mini-carrots & 3rd-eye waiting lasers!
        if (this.carrotBeamsLeft > 0) {
          this.carrotEyeWaiting = true;
          this.carrotStillTime = 0;
          this.carrotWaitTime = 0;
          return;
        }
        if (this.carrotMode === 'homing') {
          const count = isExpert ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const sx = i % 2 === 0 ? 110 + Math.random() * 200 : ARENA_W - 110 - Math.random() * 200;
            this.enemyBullets.push({
              x: sx,
              y: -36 - i * 40,
              vx: 0,
              vy: 150 * speed,
              radius: 22,
              color: '#f97316',
              parryable: false,
              kind: 'mini_carrot',
              destructible: true,
              hp: 26,
              life: 6.5,
              maxLife: 6.5,
              angle: Math.PI / 2,
            });
          }
          this.emitBattleSfx('boss_summon');
          this.carrotMode = 'laser';
          this.bossAttackTimer = isExpert ? 1.35 : 1.75;
        } else {
          // Activate 3rd-eye tracking laser mode (3 beams that wait for you to stop!)
          this.carrotBeamsLeft = isExpert ? 4 : 3;
          this.carrotEyeWaiting = true;
          this.carrotStillTime = 0;
          this.carrotWaitTime = 0;
          this.bossAttackTimer = 1.0;
        }
      }
      return;
    }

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
          this.emitBattleSfx('boss_shot');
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
          this.emitBattleSfx('boss_shot_hi');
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
          this.emitBattleSfx('boss_shot');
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
          this.emitBattleSfx('boss_heavy');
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
          this.emitBattleSfx('boss_summon');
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
          this.emitBattleSfx('boss_summon');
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
          this.emitBattleSfx('boss_summon');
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
          this.emitBattleSfx('boss_shot_hi');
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
          this.emitBattleSfx('boss_shot_hi');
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
        this.emitBattleSfx('boss_shot_hi');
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
        this.emitBattleSfx('boss_summon');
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
        this.emitBattleSfx('boss_heavy');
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
        this.emitBattleSfx('boss_shot_lo');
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
        this.emitBattleSfx('boss_heavy');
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
        this.emitBattleSfx('boss_summon');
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
        this.emitBattleSfx('boss_shot_lo');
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
        this.emitBattleSfx('boss_heavy');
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
        this.emitBattleSfx('boss_shot');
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
        this.emitBattleSfx('boss_shot');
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
        this.emitBattleSfx('boss_shot_hi');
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
        this.emitBattleSfx('boss_heavy');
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
        this.emitBattleSfx('boss_heavy');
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
        this.emitBattleSfx('boss_heavy');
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
        this.emitBattleSfx('boss_summon');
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
        this.emitBattleSfx('boss_shot_hi');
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
        this.emitBattleSfx('boss_cry');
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
        this.emitBattleSfx('boss_shot');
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
        this.emitBattleSfx('boss_summon');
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
        this.emitBattleSfx('boss_summon');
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
        this.emitBattleSfx('boss_shot_hi');
        this.bossAttackTimer = isExpert ? 1.1 : 1.55;
      }
    } else if (this.opts.stageId === 'metal_dragon') {
      if (p === 1) {
        // Phase 1: Weaving snake fireballs (1 normally, sometimes 2 on distinct trajectories!)
        // Tail slam runs on its own 15-20s (5-10s Expert) bottom-lava telegraph timer!
        const doubleShot = Math.random() < (isExpert ? 0.5 : 0.35);
        const count = doubleShot ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const baseY = 230 + Math.random() * 220;
          const amp = i === 0 ? 115 : 85;
          const phase = i === 0 ? 0 : Math.PI * 0.85;
          const pink = i === 1 && Math.random() < 0.45;
          this.enemyBullets.push({
            x: this.bx - 90,
            y: baseY,
            baseY,
            waveAmp: amp,
            waveFreq: i === 0 ? 3.8 : 4.7,
            wavePhase: phase,
            vx: -(335 + i * 35) * speed,
            vy: 0,
            radius: pink ? 23 : 20,
            color: pink ? '#ff2e97' : '#f97316',
            parryable: pink,
            kind: 'dragon_fireball',
            life: 6.5,
            maxLife: 6.5,
          });
        }
        this.emitBattleSfx('boss_shot_lo');
        this.bossAttackTimer = isExpert ? 1.15 : 1.55;
      } else if (p === 2) {
        // Phase 2: Mini-robots marching rightward across the dragon's tongue bridge & jumping at player!
        const count = isExpert ? 2 : 1;
        for (let i = 0; i < count; i++) {
          this.enemyBullets.push({
            x: 220 + i * 55,
            y: 472,
            vx: (155 + i * 25) * speed,
            vy: 0,
            radius: 21,
            color: '#94a3b8',
            parryable: false,
            kind: 'mini_robot',
            onTongue: true,
            destructible: true,
            hp: 42,
            jumpTimer: 0.75 + Math.random() * 1.15,
            gravity: 1380,
            life: 7.5,
            maxLife: 7.5,
          });
        }
        this.emitBattleSfx('boss_summon');
        this.bossAttackTimer = isExpert ? 1.45 : 1.95;
      } else {
        // Phase 3: 3-Headed Mechanical Hydra!
        // Head 1 (TOP): fires energy stars that split into a "+" (UP/DOWN/LEFT/RIGHT) when shot!
        // Head 2 (MIDDLE): fires central flamethrower on its own timer!
        // Head 3 (BOTTOM): does nothing (goofy idle)!
        const topHeadX = this.bx - 80;
        const topHeadY = this.by - 96;
        const pink = Math.random() < 0.28;
        this.enemyBullets.push({
          x: topHeadX,
          y: topHeadY,
          vx: -(245 + Math.random() * 45) * speed,
          vy: (Math.random() - 0.5) * 60,
          radius: 24,
          color: pink ? '#ff2e97' : '#facc15',
          parryable: pink,
          kind: 'dragon_star',
          splitsCross: true,
          destructible: true,
          hp: 24,
          angle: 0,
          life: 6,
          maxLife: 6,
        });
        this.emitBattleSfx('boss_shot');
        this.bossAttackTimer = isExpert ? 1.15 : 1.65;
      }
    } else if (this.opts.stageId === 'the_devil') {
      // Final Boss Devil — 3 signature brutal attacks:
      // 0: Snake head sweeping horizontally in an arc (jump over or smoke-dash through!)
      // 1: Spider head detaches & drops onto player's spot, then hops aggressively toward player!
      // 2: Summons 2-3 walking candy companions with rifles (fire every ~5s, some pink parryable!)
      if (this.bossPatternIdx === 0) {
        const fromRight = Math.random() < 0.5;
        this.devilHeadDetached = 3.0;
        this.enemyBullets.push({
          x: fromRight ? ARENA_W + 90 : -90,
          y: GROUND_Y - 56,
          baseY: GROUND_Y - 62,
          waveAmp: 82,
          waveFreq: 3.1,
          wavePhase: 0,
          vx: (fromRight ? -1 : 1) * (410 + p * 55) * speed,
          vy: 0,
          radius: 42,
          color: '#111827',
          parryable: false,
          kind: 'devil_snake',
          life: 4.5,
          maxLife: 4.5,
        });
        arcadeAudio.devilSnake();
        this.setBanner('ЗМЕЙКА! ПРЫГАЙ ИЛИ ДЫМ-РЫВОК!', 1.1);
        this.bossAttackTimer = isExpert ? 1.9 : 2.55;
      } else if (this.bossPatternIdx === 1) {
        const targetX = Math.max(90, Math.min(ARENA_W - 90, this.px));
        this.devilHeadDetached = 3.4;
        this.enemyBullets.push({
          x: targetX,
          y: 120,
          tx: targetX,
          ty: GROUND_Y - 40,
          vx: 0,
          vy: 0,
          radius: 36,
          color: '#dc2626',
          parryable: false,
          kind: 'devil_spider_warn',
          life: 4.2,
          maxLife: 4.2,
          warnTimer: 0.72,
          spiderHopTimer: 0.65,
        });
        arcadeAudio.devilSpider();
        this.bossAttackTimer = isExpert ? 2.1 : 2.75;
      } else {
        const aliveCandies = this.enemyBullets.filter((b) => b.kind === 'devil_candy').length;
        const spawnCount = Math.min(Math.max(0, 4 - aliveCandies), Math.random() < 0.55 ? 3 : 2);
        for (let i = 0; i < spawnCount; i++) {
          const fromLeft = i % 2 === 0;
          this.enemyBullets.push({
            x: fromLeft ? -35 - i * 48 : ARENA_W + 35 + i * 48,
            y: GROUND_Y - 26,
            vx: (fromLeft ? 1 : -1) * (115 + Math.random() * 45) * speed,
            vy: 0,
            radius: 26,
            color: i % 2 === 0 ? '#f43f5e' : '#38bdf8',
            parryable: false,
            kind: 'devil_candy',
            life: 14,
            maxLife: 14,
            destructible: true,
            hp: 52,
            candyShootTimer: 2.2 + i * 0.9,
          });
        }
        arcadeAudio.devilCandy();
        this.bossAttackTimer = isExpert ? 2.3 : 3.1;
      }
    } else if (this.opts.stageId === 'ghost_conductor') {
      if (this.bossPatternIdx === 0) {
        for (let i = 0; i < 4; i++) {
          this.enemyBullets.push({
            x: this.bx - 70,
            y: 260 + i * 85,
            vx: -(330 + i * 35) * speed,
            vy: Math.sin(i) * 40,
            radius: i === 2 ? 22 : 17,
            color: i === 2 ? '#ff2e97' : '#22d3ee',
            parryable: i === 2,
            kind: i === 2 ? 'buoy' : 'ring',
            life: 4.8,
            maxLife: 4.8,
          });
        }
        this.emitBattleSfx('boss_cry');
        this.bossAttackTimer = isExpert ? 1.1 : 1.55;
      } else if (this.bossPatternIdx === 1) {
        this.enemyBullets.push({
          x: this.bx - 90,
          y: GROUND_Y - 28,
          vx: -480 * speed,
          vy: 0,
          radius: 26,
          color: '#06b6d4',
          parryable: false,
          kind: 'wave',
          life: 4.2,
          maxLife: 4.2,
        });
        this.emitBattleSfx('boss_heavy');
        this.bossAttackTimer = isExpert ? 1.1 : 1.5;
      } else {
        const n = p >= 2 ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2 + this.bossAnim;
          this.enemyBullets.push({
            x: this.bx,
            y: this.by,
            vx: Math.cos(ang) * 300 * speed,
            vy: Math.sin(ang) * 300 * speed,
            radius: 17,
            color: i === 0 ? '#ff2e97' : '#a5f3fc',
            parryable: i === 0,
            kind: 'orb',
            life: 4.6,
            maxLife: 4.6,
          });
        }
        this.emitBattleSfx('boss_summon');
        this.bossAttackTimer = isExpert ? 1.15 : 1.6;
      }
    } else if (this.opts.stageId === 'clockwork_reaper') {
      if (this.bossPatternIdx === 0) {
        const ly = p >= 2 ? this.py - 32 : 380;
        this.enemyBullets.push({
          x: 0,
          y: ly,
          vx: 0,
          vy: 0,
          radius: 20,
          w: this.bx - 80,
          h: 32,
          color: '#facc15',
          parryable: false,
          kind: 'laser_warn',
          life: 1.45,
          maxLife: 1.45,
          warnTimer: 0.78,
        });
        this.emitBattleSfx('boss_laser');
        this.bossAttackTimer = isExpert ? 1.2 : 1.65;
      } else if (this.bossPatternIdx === 1) {
        for (let i = 0; i < 6; i++) {
          const ang = Math.PI + (i - 2.5) * 0.22;
          this.enemyBullets.push({
            x: this.bx - 60,
            y: this.by,
            vx: Math.cos(ang) * 360 * speed,
            vy: Math.sin(ang) * 360 * speed,
            radius: 19,
            color: i === 2 ? '#ff2e97' : '#d97706',
            parryable: i === 2,
            kind: 'gear',
            life: 4.8,
            maxLife: 4.8,
            angle: ang,
          });
        }
        this.emitBattleSfx('boss_shot');
        this.bossAttackTimer = isExpert ? 1.05 : 1.5;
      } else {
        this.enemyBullets.push({
          x: this.bx - 90,
          y: GROUND_Y - 120,
          vx: -390 * speed,
          vy: 0,
          radius: 26,
          color: '#fef08a',
          parryable: false,
          kind: 'fist',
          life: 4.2,
          maxLife: 4.2,
        });
        this.emitBattleSfx('boss_heavy');
        this.bossAttackTimer = isExpert ? 1.15 : 1.6;
      }
    } else if (this.opts.stageId === 'candy_baron') {
      if (this.bossPatternIdx === 0) {
        for (let i = 0; i < 4; i++) {
          const pink = i === 1;
          this.enemyBullets.push({
            x: this.bx - 60,
            y: this.by - 20,
            vx: -(240 + i * 95) * speed,
            vy: -(280 + i * 50),
            radius: pink ? 22 : 17,
            color: pink ? '#ff2e97' : '#facc15',
            parryable: pink,
            kind: 'orb',
            life: 5.5,
            maxLife: 5.5,
            gravity: 780,
            bounces: 3,
          });
        }
        this.emitBattleSfx('boss_shot');
        this.bossAttackTimer = isExpert ? 1.1 : 1.55;
      } else {
        const n = p >= 2 ? 8 : 6;
        for (let i = 0; i < n; i++) {
          const ang = Math.PI + (i - (n - 1) / 2) * 0.24;
          this.enemyBullets.push({
            x: this.bx - 50,
            y: this.by,
            vx: Math.cos(ang) * 350 * speed,
            vy: Math.sin(ang) * 350 * speed,
            radius: 18,
            color: i % 3 === 0 ? '#ff2e97' : '#ec4899',
            parryable: i % 3 === 0,
            kind: 'star',
            life: 4.8,
            maxLife: 4.8,
            angle: ang,
          });
        }
        this.emitBattleSfx('boss_shot_hi');
        this.bossAttackTimer = isExpert ? 1.05 : 1.5;
      }
    } else if (this.opts.stageId === 'ember_pharaoh') {
      if (this.bossPatternIdx === 0) {
        const gx = Math.max(140, Math.min(820, this.px));
        for (const sx of [gx, Math.max(140, Math.min(820, gx + (gx < 450 ? 220 : -220)))]) {
          this.enemyBullets.push({
            x: sx - 28,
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
            warnTimer: 0.8,
          });
        }
        this.emitBattleSfx('boss_summon');
        this.bossAttackTimer = isExpert ? 1.3 : 1.8;
      } else {
        for (let i = 0; i < 2; i++) {
          this.enemyBullets.push({
            x: this.bx - 60,
            y: this.by + (i === 0 ? -80 : 80),
            vx: -230 * speed,
            vy: i === 0 ? -70 : 70,
            radius: 20,
            color: i === 1 ? '#ff2e97' : '#f59e0b',
            parryable: i === 1,
            kind: 'homing',
            destructible: true,
            hp: 26,
            life: 4.0,
            maxLife: 4.0,
          });
        }
        this.emitBattleSfx('boss_shot_lo');
        this.bossAttackTimer = isExpert ? 1.15 : 1.6;
      }
    } else {
      // Astra Sphinx (homing solar orbs are now DESTRUCTIBLE when shot!)
      if (this.bossPatternIdx === 0) {
        const n = p >= 3 || isExpert ? 9 : 6;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2 + this.bossAnim;
          const pink = i % 3 === 0;
          this.enemyBullets.push({
            x: this.bx,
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
        this.emitBattleSfx('boss_shot_hi');
        this.bossAttackTimer = isExpert ? 1.05 : 1.55;
      } else if (this.bossPatternIdx === 1) {
        // Destructible homing solar orbs (player can shoot & destroy them!)
        const n = p >= 2 || isExpert ? 2 : 1;
        for (let i = 0; i < n; i++) {
          this.enemyBullets.push({
            x: this.bx - 60,
            y: this.by + (i === 0 ? -90 : 90),
            vx: -240 * speed,
            vy: (i === 0 ? -80 : 80),
            radius: 20,
            color: i === 1 ? '#ff2e97' : '#3b82f6',
            parryable: i === 1,
            kind: 'homing',
            destructible: true,
            hp: 26,
            life: 3.8,
            maxLife: 3.8,
          });
        }
        this.emitBattleSfx('boss_summon');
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
        this.emitBattleSfx('boss_summon');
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

      // Destructible homing mini-carrots & Metal Dragon splitting metallic ember orbs
      if (b.life > 0) {
        for (let j = this.enemyBullets.length - 1; j >= 0; j--) {
          const eb = this.enemyBullets[j];
          if ((!eb.splitting && !eb.splitsCross && !eb.destructible) || eb.life <= 0) continue;
          if (Math.hypot(b.x - eb.x, b.y - eb.y) <= b.radius + eb.radius) {
            eb.hp = (eb.hp ?? 16) - b.damage;
            this.spawnBurst(eb.x, eb.y, 4, eb.destructible ? '#f97316' : '#facc15');
            if (!b.pierce) b.life = 0;
            if (eb.hp <= 0) {
              eb.life = 0;
              arcadeAudio.hitBoss();
              this.spawnBurst(eb.x, eb.y, 10, '#f97316');
              if (eb.splitsCross) {
                // Phase 3 dragon star splits into a "+" cross (UP, DOWN, LEFT, RIGHT)!
                const cross = [
                  [0, -1],
                  [0, 1],
                  [-1, 0],
                  [1, 0],
                ];
                for (const [dx, dy] of cross) {
                  this.enemyBullets.push({
                    x: eb.x,
                    y: eb.y,
                    vx: dx * 360,
                    vy: dy * 360,
                    radius: 13,
                    color: '#fde047',
                    parryable: false,
                    kind: 'dragon_star_mini',
                    angle: 0,
                    life: 3.2,
                    maxLife: 3.2,
                  });
                }
              } else if (eb.splitting) {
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
          const gain = b.weapon === 'charge' ? 14 : 3.2;
          if (b.owner === 2) {
            this.p2.exCharge = Math.min(500, this.p2.exCharge + gain);
          } else {
            this.exCharge = Math.min(500, this.exCharge + gain);
          }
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
          this.emitBattleSfx('knockout');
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
    const p2Alive = this.coopActive && this.p2.hp > 0;
    const p2x = this.p2.x;
    const p2y = this.isPlane ? this.p2.y : this.p2.y - (this.p2.ducking ? 20 : 34);

    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      if (b.isTarget) continue;

      b.life -= dt;
      if (b.kind === 'psy_warn') {
        b.warnTimer = (b.warnTimer ?? 0) - dt;
        if ((b.warnTimer ?? 0) <= 0) {
          b.kind = 'psy_beam';
          this.shakeMag = Math.max(this.shakeMag, 9);
          this.emitBattleSfx('boss_laser');
        }
      } else if (b.kind === 'psy_beam') {
        // Point-to-segment distance check from Carrot's 3rd eye through locked target spot!
        const ox = b.ox ?? 640;
        const oy = b.oy ?? 360;
        const tx = b.tx ?? px;
        const ty = b.ty ?? py;
        const dx = tx - ox;
        const dy = ty - oy;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;
        const ex = ox + ux * 1500;
        const ey = oy + uy * 1500;
        const proj = Math.max(0, Math.min(1500, (px - ox) * ux + (py - oy) * uy));
        const cx = ox + ux * proj;
        const cy = oy + uy * proj;
        void ex;
        void ey;
        if (this.hp > 0 && Math.hypot(px - cx, py - cy) <= 18 + pRad) {
          this.damagePlayer();
        }
        if (p2Alive) {
          const proj2 = Math.max(0, Math.min(1500, (p2x - ox) * ux + (p2y - oy) * uy));
          if (Math.hypot(p2x - (ox + ux * proj2), p2y - (oy + uy * proj2)) <= 18 + pRad) {
            this.damagePlayer2();
          }
        }
      } else if (b.kind === 'dragon_tail_warn') {
        b.warnTimer = (b.warnTimer ?? 0) - dt;
        if ((b.warnTimer ?? 0) <= 0) {
          b.kind = 'dragon_tail_slam';
          this.shakeMag = Math.max(this.shakeMag, 12);
          this.spawnBurst(b.x + (b.w ?? 72) / 2, GROUND_Y, 16, '#f97316');
          this.emitBattleSfx('boss_heavy');
        }
      } else if (b.kind === 'dragon_tail_slam') {
        const w = b.w ?? 72;
        if (this.hp > 0 && px + pRad > b.x && px - pRad < b.x + w && py + pRad > 0 && py - pRad < GROUND_Y) {
          this.damagePlayer();
        }
        if (p2Alive && p2x + pRad > b.x && p2x - pRad < b.x + w && p2y + pRad > 0 && p2y - pRad < GROUND_Y) {
          this.damagePlayer2();
        }
      } else if (b.kind === 'laser_warn') {
        b.warnTimer = (b.warnTimer ?? 0) - dt;
        if ((b.warnTimer ?? 0) <= 0) {
          b.kind = 'laser_beam';
          this.shakeMag = Math.max(this.shakeMag, 8);
          this.emitBattleSfx('boss_laser');
        }
      } else if (b.kind === 'laser_beam') {
        const w = b.w ?? 60;
        const h = b.h ?? 36;
        const rx = b.x;
        const ry = b.w && b.h && b.w > b.h ? b.y - h / 2 : b.y;
        if (this.hp > 0 && px + pRad > rx && px - pRad < rx + w && py + pRad > ry && py - pRad < ry + h) {
          this.damagePlayer();
        }
        if (p2Alive && p2x + pRad > rx && p2x - pRad < rx + w && p2y + pRad > ry && p2y - pRad < ry + h) {
          this.damagePlayer2();
        }
      } else if (b.kind === 'devil_spider_warn') {
        b.warnTimer = (b.warnTimer ?? 0) - dt;
        if ((b.warnTimer ?? 0) <= 0) {
          b.kind = 'devil_spider';
          b.x = b.tx ?? px;
          b.y = -40;
          b.vy = 920;
          b.vx = 0;
          this.shakeMag = Math.max(this.shakeMag, 10);
          arcadeAudio.devilSpider();
        }
      } else if (b.kind === 'devil_spider') {
        const grav = 1520;
        b.vy += grav * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y >= GROUND_Y - b.radius) {
          b.y = GROUND_Y - b.radius;
          if (Math.abs(b.vy) > 260) {
            this.shakeMag = Math.max(this.shakeMag, 7);
            this.spawnBurst(b.x, GROUND_Y, 10, '#dc2626');
          }
          b.vy = 0;
          b.vx *= 0.85;
          b.spiderHopTimer = (b.spiderHopTimer ?? 0.7) - dt;
          if (b.spiderHopTimer <= 0) {
            const targetX = p2Alive && Math.hypot(p2x - b.x, p2y - b.y) < Math.hypot(px - b.x, py - b.y) ? p2x : px;
            const dir = targetX >= b.x ? 1 : -1;
            b.vx = dir * (250 + Math.random() * 110) * DIFFICULTY_META[this.opts.difficulty].speedMult;
            b.vy = -590;
            b.spiderHopTimer = 0.72 + Math.random() * 0.45;
            arcadeAudio.devilSpider();
          }
        }
        b.x = Math.max(40, Math.min(ARENA_W - 40, b.x));
        if (this.hp > 0 && Math.hypot(b.x - px, b.y - py) <= b.radius + pRad - 6) {
          this.damagePlayer();
        } else if (p2Alive && Math.hypot(b.x - p2x, b.y - p2y) <= b.radius + pRad - 6) {
          this.damagePlayer2();
        }
        if (b.life <= 0) this.enemyBullets.splice(i, 1);
        continue;
      } else if (b.kind === 'devil_snake') {
        const age = b.maxLife - b.life;
        b.x += b.vx * dt;
        b.y = (b.baseY ?? GROUND_Y - 62) - Math.abs(Math.sin(age * (b.waveFreq ?? 3.1))) * (b.waveAmp ?? 82);
        b.angle = b.vx < 0 ? 0 : Math.PI;
        if (this.hp > 0 && Math.hypot(b.x - px, b.y - py) <= b.radius + pRad - 8) {
          // Player can smoke-dash through or jump over!
          this.damagePlayer();
        } else if (p2Alive && Math.hypot(b.x - p2x, b.y - p2y) <= b.radius + pRad - 8) {
          this.damagePlayer2();
        }
        if (b.life <= 0 || b.x < -220 || b.x > ARENA_W + 220) this.enemyBullets.splice(i, 1);
        continue;
      } else if (b.kind === 'devil_candy') {
        const targetX = p2Alive && Math.abs(p2x - b.x) < Math.abs(px - b.x) ? p2x : px;
        const targetY = p2Alive && Math.abs(p2x - b.x) < Math.abs(px - b.x) ? p2y : py;
        const desiredDir = targetX >= b.x ? 1 : -1;
        const dist = Math.abs(targetX - b.x);
        const spd = 115 * DIFFICULTY_META[this.opts.difficulty].speedMult;
        if (dist > 220) {
          b.vx += (desiredDir * spd - b.vx) * Math.min(1, dt * 4);
        } else if (dist < 110) {
          b.vx += (-desiredDir * spd * 0.7 - b.vx) * Math.min(1, dt * 4);
        } else {
          b.vx *= 0.9;
        }
        b.x += b.vx * dt;
        b.y = GROUND_Y - 26;
        b.candyShootTimer = (b.candyShootTimer ?? 5.0) - dt;
        if (b.candyShootTimer <= 0 && b.x > 25 && b.x < ARENA_W - 25) {
          const ang = Math.atan2(targetY - (b.y - 10), targetX - b.x);
          const parry = Math.random() < 0.35;
          const bSpd = 225 * DIFFICULTY_META[this.opts.difficulty].speedMult;
          this.enemyBullets.push({
            x: b.x + desiredDir * 22,
            y: b.y - 10,
            vx: Math.cos(ang) * bSpd,
            vy: Math.sin(ang) * bSpd,
            radius: parry ? 18 : 13,
            color: parry ? '#ff2e97' : '#facc15',
            parryable: parry,
            kind: 'orb',
            life: 6.5,
            maxLife: 6.5,
          });
          this.spawnBurst(b.x + desiredDir * 24, b.y - 10, 5, '#fef08a');
          this.emitBattleSfx('boss_shot');
          b.candyShootTimer = 5.0;
        }
        if (this.hp > 0 && Math.hypot(b.x - px, b.y - py) <= b.radius + pRad - 6) {
          this.damagePlayer();
        } else if (p2Alive && Math.hypot(b.x - p2x, b.y - p2y) <= b.radius + pRad - 6) {
          this.damagePlayer2();
        }
        if (b.life <= 0) this.enemyBullets.splice(i, 1);
        continue;
      } else {
        if (b.kind === 'dragon_fireball') {
          const age = b.maxLife - b.life;
          b.x += b.vx * dt;
          b.y = (b.baseY ?? b.y) + Math.sin(age * (b.waveFreq ?? 4) + (b.wavePhase ?? 0)) * (b.waveAmp ?? 105);
          b.angle = Math.atan2(
            Math.cos(age * (b.waveFreq ?? 4) + (b.wavePhase ?? 0)) * (b.waveAmp ?? 105) * (b.waveFreq ?? 4),
            b.vx
          );
          if (this.hp > 0 && Math.hypot(b.x - px, b.y - py) <= b.radius + pRad - 4) {
            if (b.parryable && (this.isPlane || !this.onGround) && this.opts.equippedCharm === 'auto_parry') {
              this.tryParry(false);
            } else {
              this.damagePlayer();
              b.life = 0;
            }
          } else if (p2Alive && Math.hypot(b.x - p2x, b.y - p2y) <= b.radius + pRad - 4) {
            if (b.parryable && (this.isPlane || !this.p2.onGround) && this.p2.equippedCharm === 'auto_parry') {
              this.tryParry2(false);
            } else {
              this.damagePlayer2();
              b.life = 0;
            }
          }
          if (b.life <= 0 || b.x < -200 || b.x > ARENA_W + 200) this.enemyBullets.splice(i, 1);
          continue;
        }
        if (b.kind === 'mini_robot') {
          if (b.onTongue) {
            b.jumpTimer = (b.jumpTimer ?? 1) - dt;
            if (b.jumpTimer <= 0 && b.x > 260 && b.x < 1040) {
              // 50% direct jump to player, 50% predictive jump ahead of player's velocity!
              const predict = Math.random() < 0.5;
              const targetX = predict ? this.px + this.pvx * 0.45 : this.px;
              const targetY = this.py - 34;
              const flightTime = 0.72;
              b.vx = Math.max(-440, Math.min(440, (targetX - b.x) / flightTime));
              b.vy = Math.max(-880, Math.min(-420, (targetY - b.y - 0.5 * (b.gravity ?? 1380) * flightTime * flightTime) / flightTime));
              b.onTongue = false;
              this.spawnBurst(b.x, b.y + 14, 5, '#facc15');
            }
          } else {
            b.vy += (b.gravity ?? 1380) * dt;
            if (b.y >= 472 && b.vy > 0 && b.x >= 180 && b.x <= 1120) {
              b.y = 472;
              b.vy = 0;
              b.vx = 165 * DIFFICULTY_META[this.opts.difficulty].speedMult;
              b.onTongue = true;
              b.jumpTimer = 0.9 + Math.random() * 1.1;
            }
          }
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (Math.hypot(b.x - px, b.y - py) <= b.radius + pRad - 4) {
            this.damagePlayer();
            b.life = 0;
          }
          if (b.life <= 0 || b.x > ARENA_W + 120 || b.x < -120 || b.y > ARENA_H + 100) this.enemyBullets.splice(i, 1);
          continue;
        }
        if (b.kind === 'homing' || b.kind === 'mini_carrot') {
          const dx = px - b.x;
          const dy = py - b.y;
          const ang = Math.atan2(dy, dx);
          const spd = (b.kind === 'mini_carrot' ? 215 : 250) * DIFFICULTY_META[this.opts.difficulty].speedMult;
          b.vx += (Math.cos(ang) * spd - b.vx) * Math.min(1, dt * (b.kind === 'mini_carrot' ? 2.6 : 2.1));
          b.vy += (Math.sin(ang) * spd - b.vy) * Math.min(1, dt * (b.kind === 'mini_carrot' ? 2.6 : 2.1));
          if (b.kind === 'mini_carrot') b.angle = Math.atan2(b.vy, b.vx);
        } else if (b.kind === 'mine') {
          b.vy = Math.sin(this.elapsed * 2.8 + (b.maxLife - b.life) * 2) * 42;
          if (b.angle !== undefined) b.angle += dt * 1.4;
        } else if (b.kind === 'parachute') {
          b.vx = Math.sin(b.life * 3.8) * 52;
        } else if (b.kind === 'dirt') {
          b.angle = (b.angle ?? 0) - dt * 10;
        }
        if (b.gravity) {
          b.vy += b.gravity * dt;
        }
        if (b.angle !== undefined && (b.kind === 'gear' || b.kind === 'star' || b.kind === 'dragon_star' || b.kind === 'dragon_star_mini')) {
          b.angle += dt * 7;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (!this.isPlane && b.bounces && b.bounces > 0 && b.y + b.radius >= GROUND_Y && b.vy > 0) {
          b.y = GROUND_Y - b.radius;
          b.vy = -520;
          b.bounces -= 1;
        }

        if (this.hp > 0 && Math.hypot(b.x - px, b.y - py) <= b.radius + pRad - 4) {
          if (b.parryable && (this.isPlane || !this.onGround) && this.opts.equippedCharm === 'auto_parry') {
            this.tryParry(false);
          } else {
            this.damagePlayer();
            if (b.kind !== 'fist' && b.kind !== 'wave') b.life = 0;
          }
        } else if (p2Alive && Math.hypot(b.x - p2x, b.y - p2y) <= b.radius + pRad - 4) {
          if (b.parryable && (this.isPlane || !this.p2.onGround) && this.p2.equippedCharm === 'auto_parry') {
            this.tryParry2(false);
          } else {
            this.damagePlayer2();
            if (b.kind !== 'fist' && b.kind !== 'wave') b.life = 0;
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
    const result: BattleResult = {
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
    };
    if (this.opts.netRole === 'host' && this.opts.onNetFinish) {
      this.opts.onNetFinish(result);
    }
    this.opts.onFinish(result);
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
      coopActive: this.coopActive,
      p1Dead: this.hp <= 0,
      p1Ghost: this.p1Ghost.active && !this.p1Ghost.gone,
      p2Hp: this.coopActive ? this.p2.hp : undefined,
      p2MaxHp: this.coopActive ? this.p2.maxHp : undefined,
      p2ExCharge: this.coopActive ? this.p2.exCharge : undefined,
      p2ActiveWeapon: this.coopActive ? this.p2.activeWeapon : undefined,
      p2SecondaryWeapon: this.coopActive ? this.p2.secondaryWeapon : undefined,
      p2Dead: this.coopActive ? this.p2.hp <= 0 : undefined,
      p2Ghost: this.coopActive ? this.p2Ghost.active && !this.p2Ghost.gone : undefined,
      aiCompanion: this.aiCompanionActive,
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
        if (this.opts.stageId === 'metal_dragon') {
          const lavaOuter = ctx.createLinearGradient(0, floorTopPx, 0, ch);
          lavaOuter.addColorStop(0, '#facc15');
          lavaOuter.addColorStop(0.25, '#f97316');
          lavaOuter.addColorStop(0.68, '#dc2626');
          lavaOuter.addColorStop(1, '#7f1d1d');
          ctx.fillStyle = lavaOuter;
          ctx.fillRect(0, floorTopPx, cw, ch - floorTopPx);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(0, floorTopPx, cw, Math.max(3, 6 * scale));
        } else {
          ctx.fillStyle = this.bossDef.floorColor;
          ctx.fillRect(0, floorTopPx, cw, ch - floorTopPx);
          ctx.fillStyle = this.bossDef.floorAccent;
          ctx.fillRect(0, floorTopPx, cw, Math.max(3, 8 * scale));
        }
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
    if (this.hp > 0) this.drawPlayer(ctx);
    if (this.coopActive && this.p2.hp > 0) {
      if (this.isPlane) {
        const invFlash = this.p2.invulnTimer > 0 && Math.floor(this.p2.invulnTimer * 16) % 2 === 0;
        if (!invFlash) {
          drawMugmanPlane(ctx, this.p2.x, this.p2.y, this.p2.planeTilt, this.elapsed, this.p2.muzzleFlash);
        }
      } else {
        drawMugmanCharacter({
          ctx,
          x: this.p2.x,
          y: this.p2.y,
          facing: this.p2.facing,
          squashX: this.p2.squashX,
          squashY: this.p2.squashY,
          ducking: this.p2.ducking,
          onGround: this.p2.onGround,
          pvx: this.p2.vx,
          pvy: this.p2.vy,
          isDashing: this.p2.dashTimer > 0,
          isSmokeDash: this.p2.dashTimer > 0 && this.p2.equippedCharm === 'smoke_dash',
          hurtRecoil: this.p2.hurtRecoil,
          shootRecoil: this.p2.shootRecoil,
          muzzleFlash: this.p2.muzzleFlash,
          parryFlash: this.p2.parryFlash,
          exCharge: this.p2.exCharge,
          runCycle: this.p2.runCycle,
          elapsed: this.elapsed,
          blinking: !this.p2.hurtRecoil && this.p2.blinkTimer < 0 && this.p2.parryFlash <= 0,
          weaponColor: getWeapon(this.p2.activeWeapon).color,
          isMugman: true,
          isChalice: this.p2.isChalice,
          invulnFlash: this.p2.invulnTimer > 0 && Math.floor(this.p2.invulnTimer * 16) % 2 === 0,
        });
      }
      if (this.aiCompanionActive) {
        const tagX = this.p2.x;
        const tagY = this.isPlane ? this.p2.y - 46 : this.p2.y - 118;
        ctx.save();
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(tagX - 24, tagY - 12, 48, 19, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('AI BOT', tagX, tagY - 2);
        ctx.restore();
      }
    }
    if (this.p1Ghost.active && !this.p1Ghost.gone) {
      drawPlayerGhost(ctx, this.p1Ghost.x, this.p1Ghost.y, this.elapsed, false);
    }
    if (this.p2Ghost.active && !this.p2Ghost.gone) {
      drawPlayerGhost(ctx, this.p2Ghost.x, this.p2Ghost.y, this.elapsed, true);
    }
    this.drawPlayerBullets(ctx);
    this.drawEnemyBullets(ctx);
    this.drawParticles(ctx);

    // Super Art I / III massive energy beam & Super Art II golden invincibility shield!
    if (this.superBeamTimer > 0) {
      const ratio = Math.min(1, this.superBeamTimer / 0.85);
      const beamH = 128 * (0.45 + ratio * 0.55);
      const bx0 = this.superBeamDir >= 0 ? this.px + 26 : 0;
      const bw = this.superBeamDir >= 0 ? ARENA_W - bx0 + 40 : this.px - 26;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.4);
      ctx.fillStyle = this.superBeamColor;
      ctx.fillRect(bx0, this.superBeamY - beamH / 2, bw, beamH);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.strokeRect(bx0, this.superBeamY - beamH / 2, bw, beamH);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(bx0, this.superBeamY - beamH * 0.28, bw, beamH * 0.56);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx0, this.superBeamY - beamH * 0.14, bw, beamH * 0.28);
      // Muzzle shock rings
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(
          this.px + this.superBeamDir * (48 + k * 75 + (1 - ratio) * 180),
          this.superBeamY,
          20,
          beamH * 0.58,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
      ctx.restore();
    }
    if (this.superShieldTimer > 0) {
      ctx.save();
      const pulseR = 54 + Math.sin(this.elapsed * 18) * 5;
      const sy = this.isPlane ? this.py : this.py - 34;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.18)';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(this.px, sy, pulseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.px, sy, pulseR - 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Dramatic comic-book phase transition rays, shockwave rings & screen flash!
    if (this.phaseTransTimer > 0) {
      const p = 1 - this.phaseTransTimer / Math.max(0.01, this.phaseTransMax);
      const fade = Math.max(0, 1 - p);
      ctx.save();
      ctx.translate(this.phaseTransOriginX, this.phaseTransOriginY);
      // Spinning radiant sunburst rays behind burst
      ctx.rotate(this.elapsed * 3.2);
      ctx.fillStyle = this.phaseTransColor;
      ctx.globalAlpha = fade * 0.45;
      const rayCount = 12;
      for (let i = 0; i < rayCount; i++) {
        const a = (i / rayCount) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - 0.11) * (240 + p * 680), Math.sin(a - 0.11) * (240 + p * 680));
        ctx.lineTo(Math.cos(a + 0.11) * (240 + p * 680), Math.sin(a + 0.11) * (240 + p * 680));
        ctx.closePath();
        ctx.fill();
      }
      // Double expanding shockwave rings
      ctx.globalAlpha = fade * 0.92;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, 16 * fade);
      ctx.beginPath();
      ctx.arc(0, 0, 50 + p * 460, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = this.phaseTransColor;
      ctx.lineWidth = Math.max(2, 10 * fade);
      ctx.beginPath();
      ctx.arc(0, 0, 20 + Math.max(0, p - 0.12) * 380, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.phaseTransFlash > 0) {
      ctx.fillStyle = `rgba(255, 250, 225, ${Math.min(0.68, this.phaseTransFlash * 0.68)})`;
      ctx.fillRect(-1600, -1000, ARENA_W + 3200, ARENA_H + 2000);
    }

    ctx.restore();

    // Subtle Cuphead-style theater edge vignette for richer contrast
    if (this.opts.graphics !== 'low') {
      const vig = ctx.createRadialGradient(
        cw * 0.5,
        ch * 0.46,
        Math.min(cw, ch) * 0.34,
        cw * 0.5,
        ch * 0.5,
        Math.max(cw, ch) * 0.78
      );
      vig.addColorStop(0, 'rgba(14, 17, 23, 0)');
      vig.addColorStop(1, 'rgba(14, 17, 23, 0.24)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, cw, ch);
    }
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

    // User's watercolor garden background for Овощебаза!
    if (this.opts.stageId === 'veggie_gang') {
      const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0, '#7dd3fc');
      sky.addColorStop(1, '#dcfce7');
      ctx.fillStyle = sky;
      ctx.fillRect(-1600, -1000, ARENA_W + 3200, GROUND_Y + 1000);
      if (this.veggieBgImg && this.veggieBgImg.complete && this.veggieBgImg.naturalWidth > 0) {
        const iw = this.veggieBgImg.naturalWidth;
        const ih = this.veggieBgImg.naturalHeight;
        const targetW = ARENA_W + 120;
        const targetH = ARENA_H + 40;
        const cover = Math.max(targetW / iw, targetH / ih);
        const dw = iw * cover;
        const dh = ih * cover;
        ctx.drawImage(this.veggieBgImg, (ARENA_W - dw) / 2, (ARENA_H - dh) / 2 - 18, dw, dh);
      }
      // Subtle translucent grassy ground line matching the farm soil
      ctx.fillStyle = 'rgba(120, 53, 15, 0.86)';
      ctx.fillRect(-1600, GROUND_Y, ARENA_W + 3200, ARENA_H + 1000);
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(-1600, GROUND_Y, ARENA_W + 3200, 12);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-1600, GROUND_Y);
      ctx.lineTo(ARENA_W + 1600, GROUND_Y);
      ctx.stroke();
      return;
    }

    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, this.bossDef.skyTop);
    sky.addColorStop(1, this.bossDef.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(-1600, -1000, ARENA_W + 3200, GROUND_Y + 1000);

    // Sun / glowing celestial disc + soft diagonal sunbeams
    const sunX = this.opts.stageId === 'astra_sphinx' ? 680 : 320;
    const sunY = this.opts.stageId === 'volt_diva' ? 250 : 170;
    if (this.opts.graphics !== 'low') {
      ctx.save();
      ctx.fillStyle =
        this.opts.stageId === 'astra_sphinx' || this.opts.stageId === 'metal_dragon'
          ? 'rgba(250, 204, 21, 0.08)'
          : 'rgba(255, 255, 255, 0.08)';
      for (let r = 0; r < 4; r++) {
        ctx.beginPath();
        ctx.moveTo(sunX - 18 + r * 14, sunY);
        ctx.lineTo(sunX - 240 + r * 260, GROUND_Y);
        ctx.lineTo(sunX - 120 + r * 260, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = this.opts.stageId === 'astra_sphinx' ? '#fef08a' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 122, 0, Math.PI * 2);
    ctx.fill();

    // Twinkling stars & glowing embers on dramatic/night stages
    if (
      this.opts.graphics !== 'low' &&
      (this.opts.stageId === 'volt_diva' ||
        this.opts.stageId === 'cyber_queen' ||
        this.opts.stageId === 'astra_sphinx' ||
        this.opts.stageId === 'neon_clown' ||
        this.opts.stageId === 'metal_dragon')
    ) {
      const isEmber = this.opts.stageId === 'metal_dragon';
      for (let s = 0; s < 18; s++) {
        const sx = (s * 173 + 64) % ARENA_W;
        const sy = isEmber
          ? GROUND_Y - ((s * 59 + this.bossAnim * (42 + (s % 4) * 14)) % 480)
          : 34 + ((s * 89) % 240);
        const tw = 0.35 + Math.abs(Math.sin(this.bossAnim * 2.8 + s * 1.3)) * 0.65;
        ctx.fillStyle = isEmber
          ? `rgba(251, 146, 60, ${tw * 0.78})`
          : `rgba(255, 255, 255, ${tw * 0.68})`;
        ctx.beginPath();
        ctx.arc(sx, sy, isEmber ? 2.5 + (s % 3) : 2 + (s % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    }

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
      // Phase 2 Transition: Dark Dragon Silhouette flying across the background from RIGHT to LEFT!
      if (this.dragonFlyBgTimer > 0) {
        const t = 1 - this.dragonFlyBgTimer / 2.1;
        const sx = 1080 - t * 1040;
        const sy = 250 + Math.sin(t * Math.PI * 2) * 45;
        const sc = 0.42 + Math.sin(t * Math.PI) * 0.14;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(sc, sc);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        const wingFlap = Math.sin(this.bossAnim * 14) * 55;
        // Flapping wings
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-140, -140 + wingFlap);
        ctx.lineTo(-40, 20);
        ctx.lineTo(140, -140 + wingFlap);
        ctx.lineTo(50, 40);
        ctx.closePath();
        ctx.fill();
        // Silhouette body + head
        ctx.beginPath();
        ctx.ellipse(0, 20, 75, 42, 0, 0, Math.PI * 2);
        ctx.ellipse(-86, -16, 46, 26, -0.2, 0, Math.PI * 2);
        ctx.fill();
        // Glowing red eyes
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(-98, -22, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Ground deck (bubbling molten LAVA floor on Metal Dragon!)
    if (this.opts.stageId === 'metal_dragon') {
      const lavaGrad = ctx.createLinearGradient(0, GROUND_Y, 0, ARENA_H + 140);
      lavaGrad.addColorStop(0, '#fef08a');
      lavaGrad.addColorStop(0.18, '#f97316');
      lavaGrad.addColorStop(0.55, '#dc2626');
      lavaGrad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = lavaGrad;
      ctx.fillRect(-1600, GROUND_Y, ARENA_W + 3200, ARENA_H + 1000);

      // Animated wave crest & glowing lava bubbles
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-1600, GROUND_Y + 20);
      for (let x = -1600; x <= ARENA_W + 1600; x += 64) {
        const wy = GROUND_Y + Math.sin(this.bossAnim * 5 + x * 0.03) * 8;
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(ARENA_W + 1600, GROUND_Y + 28);
      ctx.closePath();
      ctx.fill();

      for (let b = 0; b < 9; b++) {
        const bx = ((b * 155 + this.bossAnim * 24) % ARENA_W);
        const by = GROUND_Y + 18 + Math.sin(this.bossAnim * 4 + b * 1.9) * 14;
        const br = 8 + Math.abs(Math.sin(this.bossAnim * 3 + b)) * 12;
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#9a3412';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bx, by, br, Math.PI, 0, false);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = this.bossDef.floorColor;
      ctx.fillRect(-1600, GROUND_Y, ARENA_W + 3200, ARENA_H + 1000);

      // Thick comic top strip + highlight bevel
      ctx.fillStyle = this.bossDef.floorAccent;
      ctx.fillRect(-1600, GROUND_Y, ARENA_W + 3200, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(-1600, GROUND_Y + 2, ARENA_W + 3200, 4);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-1600, GROUND_Y);
      ctx.lineTo(ARENA_W + 1600, GROUND_Y);
      ctx.stroke();

      // Subtle deck chevrons, stone pebbles, and comic floor seams
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      for (let x = -1580; x < ARENA_W + 1580; x += 96) {
        ctx.fillRect(x, GROUND_Y + 34, 46, 12);
      }
      ctx.fillStyle = 'rgba(14, 17, 23, 0.22)';
      for (let x = 32; x < ARENA_W; x += 110) {
        ctx.beginPath();
        ctx.ellipse(x, GROUND_Y + 26 + ((x * 7) % 18), 11 + (x % 6), 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(14, 17, 23, 0.24)';
      ctx.lineWidth = 2.5;
      for (let x = 60; x < ARENA_W; x += 160) {
        ctx.beginPath();
        ctx.moveTo(x, GROUND_Y + 14);
        ctx.lineTo(x - 16, GROUND_Y + 64);
        ctx.stroke();
      }
    }
  }

  private drawPlatforms(ctx: CanvasRenderingContext2D): void {
    const isTower = this.opts.stageId === 'metal_dragon';
    for (const plat of this.platforms) {
      if (isTower) {
        // Hovering riveted steel platform with subtle crimson/amber thruster glow
        ctx.fillStyle = 'rgba(249, 115, 22, 0.36)';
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
        // Drop shadow under floating platform
        ctx.fillStyle = 'rgba(14, 17, 23, 0.22)';
        ctx.beginPath();
        ctx.roundRect(plat.x + 3, plat.y + 7, plat.w, 19, 10);
        ctx.fill();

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

        // Corner rivets & wood grain ticks
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(plat.x + 13, plat.y + 13, 2.2, 0, Math.PI * 2);
        ctx.arc(plat.x + plat.w - 13, plat.y + 13, 2.2, 0, Math.PI * 2);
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
      ctx.scale(1.14, 1.14);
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
      ctx.scale(this.facing * this.squashX * 1.22, this.squashY * 1.22 * (this.ducking ? 0.78 : 1));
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
    ctx.scale(this.facing * this.squashX * 1.22, this.squashY * 1.22 * (this.ducking ? 0.78 : 1));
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
    // Punchy squash-and-stretch morph bounce during phase transition!
    if (!isKo && this.phaseTransTimer > 0) {
      const tp = this.phaseTransTimer / Math.max(0.01, this.phaseTransMax);
      const bounce = Math.sin(tp * Math.PI * 5) * tp * 0.24;
      ctx.scale(1 + bounce, 1 - bounce * 0.8);
    }
    // Punchy lunge/recoil & squash-stretch whenever the boss fires an attack!
    if (!isKo && this.bossShootAnim > 0) {
      const sa = this.bossShootAnim;
      const recoil = Math.sin(sa * Math.PI);
      const isOnion = this.opts.stageId === 'veggie_gang' && this.bossPhase === 2;
      if (isOnion) {
        ctx.scale(1 + recoil * 0.08, 1 - recoil * 0.07);
      } else {
        const isLeftBoss = this.opts.stageId === 'metal_dragon' && this.bossPhase === 2;
        const dir = isLeftBoss ? 1 : -1;
        const lungeX = sa > 0.55 ? dir * ((sa - 0.55) / 0.45) * 18 : -dir * (sa / 0.55) * 14;
        ctx.translate(lungeX, -recoil * 6);
        ctx.scale(1 + recoil * 0.14, 1 - recoil * 0.11);
      }
    }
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

    if (this.opts.stageId === 'veggie_gang') {
      const drawDirtMound = (mx: number, my: number, width: number) => {
        ctx.fillStyle = '#78350f';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.ellipse(mx, my, width, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#a16207';
        for (let i = -3; i <= 3; i++) {
          ctx.beginPath();
          ctx.arc(mx + i * (width * 0.24), my - 4 + Math.abs(i) * 3, 16 - Math.abs(i), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      };

      if (bp === 1) {
        // Phase 1: Angry Golden Potato bursting out of dirt (exact match to IMG_1961!)
        const spitPush = this.veggieSpitAnim * 12;
        ctx.save();
        ctx.translate(0, 0);
        // Thick arms with fists
        ctx.strokeStyle = INK;
        ctx.lineWidth = 18;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-66, 20);
        ctx.quadraticCurveTo(-116, 12, -112, 48);
        ctx.moveTo(64, 20);
        ctx.quadraticCurveTo(116, 16, 114, 52);
        ctx.stroke();
        ctx.strokeStyle = flash ? '#ffffff' : '#d4a13e';
        ctx.lineWidth = 11;
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        // Fists
        ctx.fillStyle = flash ? '#ffffff' : '#d4a13e';
        ctx.beginPath();
        ctx.arc(-112, 54, 18, 0, Math.PI * 2);
        ctx.arc(114, 58, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Tall lumpy golden-brown potato body
        ctx.fillStyle = flash ? '#ffffff' : '#d4a13e';
        ctx.beginPath();
        ctx.moveTo(-78, 108);
        ctx.bezierCurveTo(-100, 10, -78, -112, 0, -118);
        ctx.bezierCurveTo(78, -116, 102, 10, 82, 108);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Speckles & bump creases
        ctx.fillStyle = '#92400e';
        for (const [sx, sy, sr] of [[-42, -74, 5], [38, -62, 6], [52, 8, 5], [-56, 36, 4.5], [14, -92, 4]]) {
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
        // Fierce angry white eyes
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-34, -8, 22, 26, -0.1, 0, Math.PI * 2);
        ctx.ellipse(22, -6, 22, 26, 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Black pie-cut pupils staring left at player!
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.ellipse(-42, -6, 7.5, 11.5, 0, 0, Math.PI * 2);
        ctx.ellipse(14, -4, 7.5, 11.5, 0, 0, Math.PI * 2);
        ctx.fill();
        // Thick angry brows
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(-60, -34);
        ctx.lineTo(-14, -18);
        ctx.moveTo(46, -34);
        ctx.lineTo(4, -18);
        ctx.stroke();
        ctx.lineWidth = 4.5;
        // Gritted teeth / wide spit mouth
        ctx.fillStyle = this.veggieSpitAnim > 0.2 ? '#450a0a' : '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-50 - spitPush, 38, 72 + spitPush, 30 + spitPush * 0.4, 14);
        ctx.fill();
        ctx.stroke();
        if (this.veggieSpitAnim <= 0.2) {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-28, 38);
          ctx.lineTo(-28, 68);
          ctx.moveTo(-6, 38);
          ctx.lineTo(-6, 68);
          ctx.stroke();
        }
        drawDirtMound(0, 112, 110);
        ctx.restore();
      } else if (bp === 2) {
        // Phase 2: Crying Onion in center (exact match to IMG_1962!)
        ctx.save();
        // Gushing blue waterfall tear streams shooting skyward!
        if (this.onionCrying && !isKo) {
          for (const ex of [-34, 34]) {
            ctx.fillStyle = '#38bdf8';
            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(ex - 12, -26);
            ctx.quadraticCurveTo(ex + (ex < 0 ? -90 : 90), -260 + Math.sin(this.bossAnim * 18) * 18, ex + (ex < 0 ? -240 : 240), -460);
            ctx.lineTo(ex + (ex < 0 ? -180 : 180), -460);
            ctx.quadraticCurveTo(ex + (ex < 0 ? -40 : 40), -240, ex + 12, -26);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        // Green leafy sprout on top
        ctx.fillStyle = '#65a30d';
        ctx.beginPath();
        ctx.moveTo(-8, -110);
        ctx.quadraticCurveTo(-24, -158, -12, -162);
        ctx.lineTo(0, -130);
        ctx.lineTo(10, -172);
        ctx.lineTo(16, -128);
        ctx.quadraticCurveTo(32, -156, 22, -110);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Pale golden-tan bulb body
        ctx.fillStyle = flash ? '#ffffff' : '#f3c677';
        ctx.beginPath();
        ctx.moveTo(0, -122);
        ctx.bezierCurveTo(64, -74, 118, -10, 96, 110);
        ctx.lineTo(-96, 110);
        ctx.bezierCurveTo(-118, -10, -64, -74, 0, -122);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Onion vertical skin stripes
        ctx.strokeStyle = '#c28a39';
        ctx.lineWidth = 3;
        for (const sx of [-58, -32, 32, 58]) {
          ctx.beginPath();
          ctx.moveTo(0, -110);
          ctx.quadraticCurveTo(sx * 1.4, -10, sx, 102);
          ctx.stroke();
        }
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        // Rosy blushing cheeks
        ctx.fillStyle = 'rgba(244, 63, 94, 0.52)';
        ctx.beginPath();
        ctx.ellipse(-52, 16, 22, 15, 0, 0, Math.PI * 2);
        ctx.ellipse(52, 16, 22, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        // Worried eyes
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-28, -22, 20, 26, 0.1, 0, Math.PI * 2);
        ctx.ellipse(28, -22, 20, 26, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(-28, -20, 8, 0, Math.PI * 2);
        ctx.arc(28, -20, 8, 0, Math.PI * 2);
        ctx.fill();
        // Purple button nose
        ctx.fillStyle = '#9333ea';
        ctx.beginPath();
        ctx.ellipse(0, 6, 22, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Nervous trembling mouth
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-34, 34, 68, 22, 10);
        ctx.fill();
        ctx.stroke();
        // Curled anxious hands holding mouth
        ctx.fillStyle = flash ? '#ffffff' : '#f3c677';
        ctx.beginPath();
        ctx.arc(-44, 54, 15, 0, Math.PI * 2);
        ctx.arc(44, 54, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        drawDirtMound(0, 114, 128);
        ctx.restore();
      } else {
        // Phase 3: Giant Psychic Carrot with 3rd eye! (exact match to IMG_1965!)
        ctx.save();
        // Bushy green twin leaf crown
        ctx.fillStyle = '#65a30d';
        ctx.beginPath();
        ctx.ellipse(-24, -142, 26, 36, -0.35, 0, Math.PI * 2);
        ctx.ellipse(24, -142, 26, 36, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Arms curving psychically around both sides clutching forehead
        ctx.strokeStyle = INK;
        ctx.lineWidth = 22;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-70, -6);
        ctx.bezierCurveTo(-162, -46, -138, -140, -32, -108);
        ctx.moveTo(70, -6);
        ctx.bezierCurveTo(162, -46, 138, -140, 32, -108);
        ctx.stroke();
        ctx.strokeStyle = flash ? '#ffffff' : '#f97316';
        ctx.lineWidth = 13;
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;

        // Tall tapered bright orange carrot body
        ctx.fillStyle = flash ? '#ffffff' : '#f97316';
        ctx.beginPath();
        ctx.moveTo(-92, -98);
        ctx.quadraticCurveTo(0, -128, 92, -98);
        ctx.lineTo(54, 175);
        ctx.lineTo(-54, 175);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Horizontal carrot texture ridges
        ctx.strokeStyle = '#c2410c';
        ctx.lineWidth = 3.5;
        for (let ry = 46; ry <= 146; ry += 28) {
          ctx.beginPath();
          ctx.moveTo(-58 + (ry - 46) * 0.14, ry);
          ctx.quadraticCurveTo(0, ry + 8, 58 - (ry - 46) * 0.14, ry);
          ctx.stroke();
        }
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;

        // Wide spiraling hypnotic yellow eyes
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.ellipse(-30, -36, 22, 34, -0.18, 0, Math.PI * 2);
        ctx.ellipse(30, -36, 22, 34, 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(-26, -30, 8, 0, Math.PI * 2);
        ctx.arc(26, -30, 8, 0, Math.PI * 2);
        ctx.fill();

        // Huge maniacal toothy grin
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-66, -12);
        ctx.quadraticCurveTo(0, 74, 66, -12);
        ctx.quadraticCurveTo(0, 12, -66, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        for (const tx of [-30, 0, 30]) {
          ctx.beginPath();
          ctx.moveTo(tx, 6);
          ctx.lineTo(tx, 34);
          ctx.stroke();
        }

        // PSYCHIC THIRD EYE on forehead!
        const eyeGlow = this.carrotEyeWaiting ? 1 : this.carrotEyeGlow;
        if (eyeGlow > 0.08) {
          ctx.fillStyle = `rgba(250, 204, 21, ${0.4 * eyeGlow})`;
          ctx.beginPath();
          ctx.arc(0, -68, 34 + Math.sin(this.bossAnim * 20) * 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = eyeGlow > 0.3 ? '#fef08a' : '#f97316';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, -68, 22, 13 * Math.max(0.25, eyeGlow), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (eyeGlow > 0.25) {
          ctx.fillStyle = '#06b6d4';
          ctx.beginPath();
          ctx.arc(0, -68, 8, 0, Math.PI * 2);
          ctx.fill();
        }

        drawDirtMound(0, 178, 124);
        ctx.restore();
      }
      if (isKo) {
        // Jump straight to KO overlay below!
      } else {
        ctx.restore();
        return;
      }
    } else if (this.opts.stageId === 'sky_baron') {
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
      // Sculpted Rockstar Electric Diva with flowing synth-hair, leather jacket, skirt, microphone staff & floating hi-fi amps
      const bob = Math.sin(this.bossAnim * 5.2) * 8;
      // Phase 2/3 neon equalizer halo & crackling lightning wings
      if (bp >= 3) {
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(side * 42, -24 + bob);
          ctx.lineTo(side * 168, -104 + pulse * 2.5);
          ctx.lineTo(side * 132, -8 + bob);
          ctx.lineTo(side * 172, 46);
          ctx.lineTo(side * 58, 28 + bob);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      if (bp >= 2) {
        ctx.save();
        ctx.strokeStyle = bp === 3 ? '#facc15' : '#22d3ee';
        ctx.lineWidth = 6;
        ctx.setLineDash([16, 10]);
        ctx.beginPath();
        ctx.arc(0, -18 + bob, 112 + pulse * 0.5, this.bossAnim * 2.1, this.bossAnim * 2.1 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      // Twin floating hi-fi amp speakers with bass cones
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * (bp >= 2 ? 124 : 112), -6 + Math.sin(this.bossAnim * 6 + side) * 14);
        ctx.rotate(side * -0.14);
        ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
        ctx.beginPath();
        ctx.moveTo(-26, -40);
        ctx.lineTo(26, -48);
        ctx.lineTo(30, 44);
        ctx.lineTo(-24, 38);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = bp >= 3 ? '#facc15' : '#ec4899';
        ctx.beginPath();
        ctx.arc(2, -16, 14 + pulse * 0.25, 0, Math.PI * 2);
        ctx.arc(2, 18, 11 + pulse * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Sweeping jagged punk synth-hair behind head
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#7c3aed' : '#db2777';
      ctx.beginPath();
      ctx.moveTo(-58, -54 + bob);
      ctx.quadraticCurveTo(-98, -110 + bob, -44, -124 + bob);
      ctx.lineTo(-14, -148 + bob);
      ctx.lineTo(18, -122 + bob);
      ctx.lineTo(68, -138 + bob);
      ctx.quadraticCurveTo(96, -86 + bob, 64, -30 + bob);
      ctx.quadraticCurveTo(88, 16 + bob, 48, 34 + bob);
      ctx.lineTo(-44, 24 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Pleated neon stage skirt & boots
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#facc15' : '#ec4899';
      ctx.beginPath();
      ctx.moveTo(-36, 48 + bob);
      ctx.lineTo(-70, 108 + bob);
      ctx.lineTo(-22, 100 + bob);
      ctx.lineTo(0, 116 + bob);
      ctx.lineTo(24, 100 + bob);
      ctx.lineTo(70, 108 + bob);
      ctx.lineTo(36, 48 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Platform boots
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-34, 104 + bob, 26, 26, 8);
      ctx.roundRect(10, 104 + bob, 26, 26, 8);
      ctx.fill();
      ctx.stroke();
      // Sculpted torso / leather star jacket
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-42, -6 + bob);
      ctx.quadraticCurveTo(-48, 30 + bob, -32, 54 + bob);
      ctx.lineTo(32, 54 + bob);
      ctx.quadraticCurveTo(48, 30 + bob, 42, -6 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Lightning stripe on jacket
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(-8, 0 + bob);
      ctx.lineTo(14, 0 + bob);
      ctx.lineTo(2, 22 + bob);
      ctx.lineTo(18, 22 + bob);
      ctx.lineTo(-10, 50 + bob);
      ctx.lineTo(-4, 28 + bob);
      ctx.lineTo(-18, 28 + bob);
      ctx.closePath();
      ctx.fill();
      // Rubber-hose arms + Microphone staff in left hand!
      ctx.strokeStyle = INK;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-36, 8 + bob);
      ctx.quadraticCurveTo(-82, 4 + bob, -88, -28 + bob);
      ctx.moveTo(36, 8 + bob);
      ctx.quadraticCurveTo(78, 12 + bob, 72, -16 + bob);
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      // Gloved hands
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-88, -30 + bob, 14, 0, Math.PI * 2);
      ctx.arc(72, -18 + bob, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Star microphone
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-98, -76 + bob);
      ctx.lineTo(-78, 20 + bob);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#22d3ee';
      ctx.beginPath();
      ctx.arc(-100, -82 + bob, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Expressive face head
      ctx.fillStyle = flash ? '#ffffff' : '#fde68a';
      ctx.beginPath();
      ctx.ellipse(0, -48 + bob, 48, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Star-studded headband crown
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(-48, -68 + bob);
      ctx.lineTo(0, -104 + bob);
      ctx.lineTo(48, -68 + bob);
      ctx.lineTo(36, -60 + bob);
      ctx.lineTo(-36, -60 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Retro cartoon sunglasses / star visor
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-46, -54 + bob);
      ctx.lineTo(-8, -46 + bob);
      ctx.lineTo(-14, -28 + bob);
      ctx.lineTo(-42, -34 + bob);
      ctx.closePath();
      ctx.moveTo(46, -54 + bob);
      ctx.lineTo(8, -46 + bob);
      ctx.lineTo(14, -28 + bob);
      ctx.lineTo(42, -34 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#22d3ee';
      ctx.fillRect(-36, -46 + bob, 18, 7);
      ctx.fillRect(18, -46 + bob, 18, 7);
      // Wide singing rockstar grin
      ctx.fillStyle = '#881337';
      ctx.beginPath();
      ctx.moveTo(-22, -22 + bob);
      ctx.quadraticCurveTo(0, -2 + bob, 22, -22 + bob);
      ctx.quadraticCurveTo(0, -18 + bob, -22, -22 + bob);
      ctx.fill();
      ctx.stroke();
    } else if (this.opts.stageId === 'chrono_titan') {
      // Articulated Clockwork Brass Knight with exposed clock-face chest, shoulder pauldrons & piston fists
      // Rotating golden gear halo behind shoulders
      ctx.save();
      ctx.rotate(this.bossAnim * (bp >= 2 ? 1.7 : 0.85));
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#ef4444' : '#fbbf24';
      this.drawGearShape(ctx, 0, -22, bp >= 2 ? 142 : 124, 14);
      ctx.restore();
      if (bp >= 2) {
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(side * 130, -56);
          ctx.rotate(-this.bossAnim * 2.6 * side);
          ctx.fillStyle = '#f59e0b';
          this.drawGearShape(ctx, 0, 0, 42, 8);
          ctx.restore();
        }
      }
      // Heavy piston legs / mechanical pedestal
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(-58, 76);
      ctx.lineTo(-78, 126);
      ctx.lineTo(-22, 126);
      ctx.lineTo(-16, 76);
      ctx.closePath();
      ctx.moveTo(58, 76);
      ctx.lineTo(78, 126);
      ctx.lineTo(22, 126);
      ctx.lineTo(16, 76);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Articulated rubber-hose piston arms with massive brass gauntlets
      const armSwing = Math.sin(this.bossAnim * 4.2) * 14;
      for (const side of [-1, 1]) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 22;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * 78, -28);
        ctx.quadraticCurveTo(side * 126, 4 + armSwing * side, side * 116, 54 - armSwing * side * 0.5);
        ctx.stroke();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 12;
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        // Giant brass fist gauntlet
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#dc2626' : '#f59e0b';
        ctx.beginPath();
        ctx.ellipse(side * 116, 58 - armSwing * side * 0.5, 28, 24, side * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Rounded riveted shoulder pauldrons
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#991b1b' : '#d97706';
        ctx.beginPath();
        ctx.ellipse(side * 82, -38, 42, 34, side * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Sculpted hourglass knight cuirass torso (no boxy rect!)
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#7f1d1d' : '#b45309';
      ctx.beginPath();
      ctx.moveTo(-78, -56);
      ctx.quadraticCurveTo(0, -80, 78, -56);
      ctx.quadraticCurveTo(96, 12, 58, 82);
      ctx.quadraticCurveTo(0, 102, -58, 82);
      ctx.quadraticCurveTo(-96, 12, -78, -56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Exposed spinning brass pocket-watch clock face in chest!
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(0, 12, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Clock ticks
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 38, 12 + Math.sin(a) * 38);
        ctx.lineTo(Math.cos(a) * 46, 12 + Math.sin(a) * 46);
        ctx.stroke();
      }
      // Spinning clock hands
      ctx.strokeStyle = bp >= 3 ? '#dc2626' : '#0f172a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(Math.cos(this.bossAnim * 3.2) * 30, 12 + Math.sin(this.bossAnim * 3.2) * 30);
      ctx.moveTo(0, 12);
      ctx.lineTo(Math.cos(this.bossAnim * 0.7) * 22, 12 + Math.sin(this.bossAnim * 0.7) * 22);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      // Domed brass knight helmet with feathered crest
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#facc15' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(0, -86, 48, Math.PI * 0.88, Math.PI * 2.12);
      ctx.lineTo(44, -64);
      ctx.quadraticCurveTo(0, -50, -44, -64);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Winding key / overdrive spikes on helmet
      ctx.fillStyle = bp >= 3 ? '#ef4444' : '#facc15';
      ctx.beginPath();
      ctx.moveTo(-16, -130);
      ctx.lineTo(0, -166);
      ctx.lineTo(16, -130);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Glowing eye slits
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-36, -90);
      ctx.lineTo(-4, -82);
      ctx.lineTo(-8, -70);
      ctx.lineTo(-34, -76);
      ctx.closePath();
      ctx.moveTo(36, -90);
      ctx.lineTo(4, -82);
      ctx.lineTo(8, -70);
      ctx.lineTo(34, -76);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = bp >= 3 ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(-20, -80, 6, 0, Math.PI * 2);
      ctx.arc(20, -80, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.opts.stageId === 'nitro_kraken') {
      // Bulbous Squid Captain with pirate bicorne cap, chrome turbo jet-pipes & suction-cupped waving tentacles!
      // Twin chrome turbo jet-pipes spraying steam on back
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.moveTo(side * 58, -56);
        ctx.lineTo(side * 110, -112);
        ctx.lineTo(side * 124, -92);
        ctx.lineTo(side * 78, -26);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Nitro exhaust flame
        ctx.fillStyle = bp >= 3 ? '#22d3ee' : '#facc15';
        ctx.beginPath();
        ctx.arc(side * 122, -108 + Math.sin(this.bossAnim * 18 + side) * 6, 14 + pulse * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Waving articulated tentacles with glowing suction cups!
      const tCount = bp >= 2 ? 6 : 5;
      for (let t = 0; t < tCount; t++) {
        const tx = -94 + (t / (tCount - 1)) * 188;
        const wave = Math.sin(this.bossAnim * (bp >= 3 ? 6.2 : 4.2) + t * 1.15) * 32;
        const endX = tx - wave * 0.85;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 30;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx * 0.72, 34);
        ctx.bezierCurveTo(tx + wave, 78, tx - wave * 0.5, 118, endX, 148);
        ctx.stroke();
        ctx.strokeStyle = flash ? '#ffffff' : bp >= 3 ? '#06b6d4' : t % 2 === 0 ? '#dc2626' : '#0f766e';
        ctx.lineWidth = 20;
        ctx.stroke();
        // Little white suction cups along tentacle
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(tx * 0.85 + wave * 0.35, 76, 5.5, 0, Math.PI * 2);
        ctx.arc(tx - wave * 0.25, 112, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      // Bulbous teardrop squid mantle
      ctx.fillStyle = flash ? '#ffffff' : bp === 3 ? '#0e7490' : bp === 2 ? '#b91c1c' : '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-78, 44);
      ctx.bezierCurveTo(-110, -28, -94, -108, 0, -112);
      ctx.bezierCurveTo(94, -108, 110, -28, 78, 44);
      ctx.quadraticCurveTo(0, 74, -78, 44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Captain's Aviator / Pirate Bicorne Hat with skull badge!
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-108, -72);
      ctx.quadraticCurveTo(0, -158, 108, -72);
      ctx.quadraticCurveTo(0, -54, -108, -72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -96, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Expressive fierce Cuphead pie-cut eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-34, -14, 24, 30, -0.1, 0, Math.PI * 2);
      ctx.ellipse(26, -14, 24, 30, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(-40, -12, 8.5, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(20, -12, 8.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      // Furious brow crease
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-64, -44);
      ctx.lineTo(-10, -28);
      ctx.moveTo(56, -44);
      ctx.lineTo(4, -28);
      ctx.stroke();
      ctx.lineWidth = 5;
      // Snarling captain mouth with gold tooth
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(-4, 26, 36, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-16, 14, 14, 11);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, 14, 14, 11);
    } else if (this.opts.stageId === 'neon_clown') {
      // Lively Carnival Jester riding a detailed unicycle with juggling hands, ruff collar & jingling twin-horn hat
      const pedalAng = this.bossAnim * 5.2;
      // Unicycle fork, wheel & pedaling shoes
      ctx.save();
      ctx.translate(0, 108);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.save();
      ctx.rotate(pedalAng);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = bp === 3 ? '#f43f5e' : '#22d3ee';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#facc15';
      for (let s = 0; s < 4; s++) {
        const a = (s * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(a) * 40, -Math.sin(a) * 40);
        ctx.lineTo(Math.cos(a) * 40, Math.sin(a) * 40);
        ctx.stroke();
      }
      ctx.restore();
      // Giant red clown shoes on pedals
      for (const side of [-1, 1]) {
        const px = Math.cos(pedalAng + (side > 0 ? Math.PI : 0)) * 24;
        const py = Math.sin(pedalAng + (side > 0 ? Math.PI : 0)) * 24;
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.ellipse(px - 8, py + 4, 24, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      // Striped carnival jester torso & ruffled collar
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#9333ea' : '#0284c7';
      ctx.beginPath();
      ctx.moveTo(-36, 18);
      ctx.quadraticCurveTo(-56, 62, -26, 78);
      ctx.lineTo(26, 78);
      ctx.quadraticCurveTo(56, 62, 36, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Pom-pom buttons
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, 40, 8, 0, Math.PI * 2);
      ctx.arc(0, 62, 8, 0, Math.PI * 2);
      ctx.fill();
      // Rubber-hose juggling arms & white gloves
      const jHandY = Math.sin(this.bossAnim * 7.5) * 18;
      for (const side of [-1, 1]) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * 38, 30);
        ctx.quadraticCurveTo(side * 96, 18, side * 98, -14 + jHandY * side);
        ctx.stroke();
        ctx.strokeStyle = side < 0 ? '#facc15' : '#ec4899';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(side * 98, -16 + jHandY * side, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Floating juggling ball above hand
        ctx.fillStyle = side < 0 ? '#22d3ee' : '#f43f5e';
        ctx.beginPath();
        ctx.arc(side * 102, -62 - jHandY * side, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Scalloped giant ruff jester collar
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#ec4899';
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(i * 18, 22 + Math.abs(i) * 3, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Twin-pronged floppy jester hat with golden bells!
      for (const side of [-1, 1]) {
        ctx.fillStyle = side < 0 ? '#ec4899' : '#facc15';
        ctx.beginPath();
        ctx.moveTo(side * 8, -72);
        ctx.quadraticCurveTo(side * 78, -148 + pulse * 1.4, side * 114, -76 + pulse);
        ctx.quadraticCurveTo(side * 68, -96, side * 48, -56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(side * 114, -74 + pulse, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Sculpted pear-shaped clown face
      ctx.fillStyle = flash ? '#ffffff' : '#fef9c7';
      ctx.beginPath();
      ctx.ellipse(0, -28, 56, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Mischievous cartoon eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-24, -40, 14, 20, -0.1, 0, Math.PI * 2);
      ctx.ellipse(24, -40, 14, 20, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bp >= 3 ? '#dc2626' : INK;
      ctx.beginPath();
      ctx.arc(-28, -38, 6.5, 0, Math.PI * 2);
      ctx.arc(20, -38, 6.5, 0, Math.PI * 2);
      ctx.fill();
      // Big honking crimson nose
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-2, -16, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Wild grin across cheeks
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-40, -2);
      ctx.quadraticCurveTo(0, 34, 40, -2);
      ctx.quadraticCurveTo(0, 12, -40, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (this.opts.stageId === 'magma_golem') {
      // Sculpted Jagged Volcanic Crag Titan with erupting lava crown, floating boulder fists & glowing furnace jaw (NO boxy rect!)
      const hover = Math.sin(this.bossAnim * 3.8) * 10;
      // Erupting lava geyser plumes from volcano shoulders in Phase 2+
      if (bp >= 2) {
        for (const side of [-1, 1]) {
          ctx.fillStyle = bp >= 3 ? '#facc15' : '#f97316';
          ctx.beginPath();
          ctx.arc(side * 72, -124 + Math.sin(this.bossAnim * 12 + side) * 14, 22 + pulse * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Floating jagged molten boulder fists connected by lava veins!
      for (const side of [-1, 1]) {
        const fy = 18 + Math.sin(this.bossAnim * 4.6 + side) * 20;
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(side * 72, -20 + hover);
        ctx.lineTo(side * 128, fy);
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#1c1917' : '#334155';
        ctx.beginPath();
        ctx.moveTo(side * 100, fy - 34);
        ctx.lineTo(side * 148, fy - 24);
        ctx.lineTo(side * 158, fy + 16);
        ctx.lineTo(side * 124, fy + 38);
        ctx.lineTo(side * 94, fy + 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Glowing knuckle crack
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(side * 128, fy + 2, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      // Sculpted angular obsidian-crag body silhouette
      ctx.save();
      ctx.translate(0, hover);
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#1c1917' : '#334155';
      ctx.beginPath();
      ctx.moveTo(-68, -96);
      ctx.lineTo(-108, -32);
      ctx.lineTo(-92, 54);
      ctx.lineTo(-42, 108);
      ctx.lineTo(0, 124);
      ctx.lineTo(42, 108);
      ctx.lineTo(92, 54);
      ctx.lineTo(108, -32);
      ctx.lineTo(68, -96);
      ctx.lineTo(28, -124);
      ctx.lineTo(-28, -124);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Blazing volcano crater crown on head
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(-46, -108);
      ctx.lineTo(-24, -142);
      ctx.lineTo(0, -118);
      ctx.lineTo(24, -142);
      ctx.lineTo(46, -108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Glowing branching magma fissures
      ctx.strokeStyle = bp >= 3 ? '#fef08a' : '#f97316';
      ctx.lineWidth = bp >= 2 ? 11 : 8;
      ctx.beginPath();
      ctx.moveTo(-58, -78);
      ctx.lineTo(-10, -24);
      ctx.lineTo(56, -74);
      ctx.moveTo(-10, -24);
      ctx.lineTo(-10, 46);
      ctx.lineTo(-48, 86);
      ctx.moveTo(-10, 46);
      ctx.lineTo(44, 82);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      // Glowing angry triangular rock eyes
      ctx.fillStyle = bp >= 3 ? '#ffffff' : '#facc15';
      ctx.beginPath();
      ctx.moveTo(-64, -46);
      ctx.lineTo(-18, -28);
      ctx.lineTo(-54, -12);
      ctx.closePath();
      ctx.moveTo(64, -46);
      ctx.lineTo(18, -28);
      ctx.lineTo(54, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Jagged furnace jaw with glowing teeth
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(-54, 18);
      ctx.lineTo(-28, 36);
      ctx.lineTo(0, 22);
      ctx.lineTo(28, 36);
      ctx.lineTo(54, 18);
      ctx.lineTo(42, 60);
      ctx.lineTo(-42, 60);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (this.opts.stageId === 'vortex_bird') {
      // Multi-feathered Storm Eagle / Cuckoo Pilot with layered pinions, flowing scarf, talon feet & hooked beak
      // Swirling steel cyclone ring in Phase 2+
      if (bp >= 2) {
        ctx.save();
        ctx.strokeStyle = bp >= 3 ? '#facc15' : '#e0f2fe';
        ctx.lineWidth = 7;
        ctx.setLineDash([20, 12]);
        ctx.beginPath();
        ctx.ellipse(0, 12, 138, 42, Math.sin(this.bossAnim * 3) * 0.14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      // Layered multi-feather flapping storm wings!
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(Math.sin(this.bossAnim * 8.5) * 0.18);
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#facc15' : bp >= 2 ? '#0369a1' : '#0284c7';
        ctx.beginPath();
        ctx.moveTo(32, -22);
        ctx.quadraticCurveTo(106, -124, 178, -86);
        ctx.lineTo(148, -44);
        ctx.lineTo(176, -24);
        ctx.lineTo(140, 12);
        ctx.lineTo(156, 36);
        ctx.lineTo(96, 32);
        ctx.lineTo(44, 48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Inner lighter wing feather layer
        ctx.fillStyle = bp >= 3 ? '#fef08a' : '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(42, -8);
        ctx.lineTo(132, -52);
        ctx.lineTo(118, 10);
        ctx.lineTo(54, 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Flowing aviator crimson scarf
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(22, 24);
      ctx.quadraticCurveTo(78, 18 + Math.sin(this.bossAnim * 12) * 18, 118, 42 + Math.cos(this.bossAnim * 10) * 14);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      // Curved golden raptor talon feet
      for (const tx of [-28, 22]) {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(tx - 10, 74);
        ctx.lineTo(tx - 24, 108);
        ctx.lineTo(tx - 6, 98);
        ctx.lineTo(tx + 2, 116);
        ctx.lineTo(tx + 12, 98);
        ctx.lineTo(tx + 22, 108);
        ctx.lineTo(tx + 10, 74);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Swept crest head feathers
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#0369a1';
      ctx.beginPath();
      ctx.moveTo(-22, -74);
      ctx.lineTo(12, -128);
      ctx.lineTo(24, -84);
      ctx.lineTo(54, -112);
      ctx.lineTo(44, -64);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Plump sculpted avian torso with fluffy chest belly patch
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#0284c7' : '#0ea5e9';
      ctx.beginPath();
      ctx.ellipse(0, -4, 72, 82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.ellipse(-8, 24, 48, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Fierce curved hooked eagle beak
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-30, -24);
      ctx.quadraticCurveTo(-96, -24, -108, 8);
      ctx.quadraticCurveTo(-68, 24, -30, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Expressive fierce eyes with brow ridge
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-20, -34, 17, 22, -0.15, 0, Math.PI * 2);
      ctx.ellipse(18, -34, 16, 20, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bp >= 3 ? '#ef4444' : INK;
      ctx.beginPath();
      ctx.arc(-26, -32, 7, 0, Math.PI * 2);
      ctx.arc(12, -32, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.opts.stageId === 'cyber_queen') {
      // Regal Hourglass Chess-Queen Silhouette with billowing cyber-cape, jeweled halo scepter & curved crown spires!
      // Billowing holographic royal cape behind torso
      const capeSway = Math.sin(this.bossAnim * 4.5) * 14;
      ctx.fillStyle = bp >= 3 ? '#7e22ce' : '#312e81';
      ctx.beginPath();
      ctx.moveTo(-48, -24);
      ctx.lineTo(48, -24);
      ctx.quadraticCurveTo(106 + capeSway, 56, 98 + capeSway, 128);
      ctx.quadraticCurveTo(0, 108, -98 + capeSway, 128);
      ctx.quadraticCurveTo(-106 + capeSway, 56, -48, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Phase 3 radiant prism angel wings
      if (bp >= 3) {
        for (const side of [-1, 1]) {
          ctx.fillStyle = 'rgba(244, 114, 182, 0.88)';
          ctx.beginPath();
          ctx.moveTo(side * 46, -18);
          ctx.lineTo(side * 176, -108 + pulse);
          ctx.lineTo(side * 148, 28);
          ctx.lineTo(side * 66, 48);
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
          ctx.translate(Math.cos(ang) * 130, Math.sin(ang) * 76);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(-15, -15, 30, 30);
          ctx.strokeRect(-15, -15, 30, 30);
          ctx.restore();
        }
      }
      // Floating jeweled cyber-scepter
      ctx.save();
      ctx.translate(-92, 10 + Math.sin(this.bossAnim * 5) * 10);
      ctx.rotate(-0.22);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(0, 74);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.moveTo(0, -76);
      ctx.lineTo(18, -50);
      ctx.lineTo(0, -24);
      ctx.lineTo(-18, -50);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // Flared porcelain hourglass chess-queen dress base
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#c4b5fd' : '#e0e7ff';
      ctx.beginPath();
      ctx.moveTo(-28, 2);
      ctx.quadraticCurveTo(-84, 58, -76, 114);
      ctx.quadraticCurveTo(0, 130, 76, 114);
      ctx.quadraticCurveTo(84, 58, 28, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gold waist sash
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(0, 26, 36, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Sculpted crowned visor head (no boxy rect!)
      ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#ddd6fe' : '#eef2ff';
      ctx.beginPath();
      ctx.ellipse(0, -46, 52, 56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Curved royal spires crown with floating halo gem
      ctx.fillStyle = bp >= 3 ? '#f472b6' : '#facc15';
      ctx.beginPath();
      ctx.moveTo(-54, -76);
      ctx.quadraticCurveTo(-68, -138, -36, -126);
      ctx.lineTo(-16, -94);
      ctx.lineTo(0, bp >= 2 ? -160 : -144);
      ctx.lineTo(16, -94);
      ctx.lineTo(36, -126);
      ctx.quadraticCurveTo(68, -138, 54, -76);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sleek curved visor mask & glowing eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-46, -54);
      ctx.quadraticCurveTo(0, -32, 46, -54);
      ctx.quadraticCurveTo(36, -24, 0, -24);
      ctx.quadraticCurveTo(-36, -24, -46, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bp >= 3 ? '#facc15' : '#f472b6';
      ctx.beginPath();
      ctx.ellipse(-20, -42, 13, 6, 0.2, 0, Math.PI * 2);
      ctx.ellipse(20, -42, 13, 6, -0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.opts.stageId === 'metal_dragon') {
      if (this.dragonFlyBgTimer > 0) {
        ctx.restore();
        return;
      }
      // Phase 2: Dragon stands on LEFT facing RIGHT with giant crimson-steel tongue runway!
      let tongueFlip = false;
      if (bp === 2 && this.dragonTongueActive) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        // Giant Tongue Bridge stretching right in boss-local coords (CANNOT STAND ON IT!)
        const tongueGrad = ctx.createLinearGradient(0, 74, 0, 122);
        tongueGrad.addColorStop(0, '#fb7185');
        tongueGrad.addColorStop(0.5, '#e11d48');
        tongueGrad.addColorStop(1, '#881337');
        ctx.fillStyle = tongueGrad;
        ctx.beginPath();
        ctx.roundRect(10, 78, 955, 42, [8, 22, 22, 8]);
        ctx.fill();
        ctx.stroke();
        // Warning chevron stripes along tongue
        ctx.fillStyle = 'rgba(254, 240, 138, 0.38)';
        for (let tx = 40; tx < 940; tx += 54) {
          ctx.beginPath();
          ctx.moveTo(tx, 84);
          ctx.lineTo(tx + 24, 84);
          ctx.lineTo(tx + 12, 114);
          ctx.lineTo(tx - 12, 114);
          ctx.closePath();
          ctx.fill();
        }
        // Flip dragon body horizontally to face RIGHT (balanced below!)
        ctx.save();
        ctx.scale(-1, 1);
        tongueFlip = true;
      }

      // Armored steel mechanical bat wings
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#334155' : '#475569';
        ctx.beginPath();
        ctx.moveTo(28, -28);
        ctx.lineTo(168, -124 + pulse * 3.2);
        ctx.lineTo(186, 12);
        ctx.lineTo(122, 56);
        ctx.lineTo(52, 26);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = bp >= 3 ? '#f97316' : '#94a3b8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(40, -18);
        ctx.lineTo(150, -82 + pulse * 2.5);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;

      // Glowing dorsal steel spine spikes
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = bp >= 3 ? '#ef4444' : bp === 2 ? '#f97316' : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(64, -46 + i * 38);
        ctx.lineTo(108, -34 + i * 38);
        ctx.lineTo(64, -18 + i * 38);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Armored steel chest & curved belly plates
      ctx.fillStyle = flash ? '#ffffff' : '#64748b';
      ctx.beginPath();
      ctx.moveTo(-48, -66);
      ctx.quadraticCurveTo(42, -92, 74, -22);
      ctx.quadraticCurveTo(92, 68, 46, 128);
      ctx.lineTo(-42, 126);
      ctx.quadraticCurveTo(-72, 46, -48, -66);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Glowing furnace belly core
      ctx.fillStyle = bp >= 3 ? '#ef4444' : '#f97316';
      ctx.beginPath();
      ctx.roundRect(-38, -6, 66, 90, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0e1117';
      for (let gy = 14; gy <= 60; gy += 18) {
        ctx.fillRect(-32, gy, 54, 7);
      }

      const drawDragonHead = (hx: number, hy: number, sc: number, fiery: boolean, goofy = false) => {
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
        ctx.fillStyle = flash ? '#ffffff' : goofy ? '#94a3b8' : '#cbd5e1';
        ctx.beginPath();
        ctx.roundRect(-92, -36, 134, 62, [22, 16, 18, 22]);
        ctx.fill();
        ctx.stroke();
        if (goofy) {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(-76, 12);
          ctx.quadraticCurveTo(-40, 22, -10, 10);
          ctx.stroke();
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.ellipse(-52, 20, 10, 7, 0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = fiery ? '#facc15' : '#ef4444';
          ctx.beginPath();
          ctx.roundRect(-86, 12, 84, 24, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          for (let tx = -76; tx <= -20; tx += 18) {
            ctx.beginPath();
            ctx.moveTo(tx, 12);
            ctx.lineTo(tx + 7, 25);
            ctx.lineTo(tx + 14, 12);
            ctx.closePath();
            ctx.fill();
          }
        }
        if (goofy) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-50, -14, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = INK;
          ctx.beginPath();
          ctx.arc(-47 + Math.sin(this.bossAnim * 2) * 3, -12, 5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.roundRect(-56, -24, 46, 20, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = fiery ? '#facc15' : '#ef4444';
          ctx.beginPath();
          ctx.arc(-40, -14, 6.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };

      if (bp >= 3 && !isKo) {
        drawDragonHead(-28, -98 + Math.sin(this.bossAnim * 5) * 8, 0.8, true, false);
        drawDragonHead(-26, 86 + Math.cos(this.bossAnim * 2.2) * 6, 0.72, false, true);
        drawDragonHead(-48, -2, 0.96, true, false);
      } else {
        drawDragonHead(-32, -48, 1.05, bp >= 2, false);
      }
      if (tongueFlip) {
        ctx.restore();
      }
    } else if (this.opts.stageId === 'the_devil') {
      // THE DEVIL — Towering infernal throne boss in center background
      // Infernal wings behind shoulders
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.fillStyle = flash ? '#ffffff' : '#1f2937';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(48, -20);
        ctx.lineTo(175, -110 + pulse * 2.5);
        ctx.lineTo(155, -15);
        ctx.lineTo(132, 30);
        ctx.lineTo(62, 42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Pitchfork throne silhouette
      ctx.fillStyle = '#450a0a';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(-84, 30, 168, 180, 18);
      ctx.fill();
      ctx.stroke();
      // Devil broad furred torso
      ctx.fillStyle = flash ? '#ffffff' : '#111827';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-64, 150);
      ctx.quadraticCurveTo(-86, 20, -48, -22);
      ctx.lineTo(48, -22);
      ctx.quadraticCurveTo(86, 20, 64, 150);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Crimson chest tuff
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(0, 32, 30, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Neck & either detached smoking collar OR menacing horned head!
      if (this.devilHeadDetached > 0 && !isKo) {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.ellipse(0, -24, 34, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(250,204,21,0.55)';
        for (let s = -1; s <= 1; s++) {
          ctx.beginPath();
          ctx.arc(s * 18, -46 - ((this.elapsed * 45 + s * 10) % 28), 11, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Curved horns
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(side * 24, -74);
          ctx.quadraticCurveTo(side * 76, -124, side * 52, -162);
          ctx.quadraticCurveTo(side * 38, -112, side * 12, -84);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        // Head
        ctx.fillStyle = flash ? '#ffffff' : '#111827';
        ctx.beginPath();
        ctx.ellipse(0, -56, 62, 54, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Glowing yellow demon eyes
        for (const side of [-1, 1]) {
          ctx.fillStyle = bp >= 3 ? '#ef4444' : '#facc15';
          ctx.beginPath();
          ctx.ellipse(side * 24, -64, 16, 12, side * 0.22, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#09090b';
          ctx.beginPath();
          ctx.ellipse(side * 22, -64, 5, 8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // Wicked toothy grin
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-34, -36);
        ctx.quadraticCurveTo(0, -10, 34, -36);
        ctx.quadraticCurveTo(0, -24, -34, -36);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Golden pitchfork held beside throne
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(106, 148);
      ctx.lineTo(106, -98);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(84, -98);
      ctx.lineTo(84, -142);
      ctx.moveTo(106, -98);
      ctx.lineTo(106, -152);
      ctx.moveTo(128, -98);
      ctx.lineTo(128, -142);
      ctx.moveTo(84, -98);
      ctx.lineTo(128, -98);
      ctx.stroke();
    } else if (this.opts.stageId === 'ghost_conductor') {
      // Spectral Phantom Train Conductor
      ctx.fillStyle = flash ? '#ffffff' : '#0e7490';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-64, 118);
      ctx.quadraticCurveTo(-84, -30, 0, -90);
      ctx.quadraticCurveTo(84, -30, 64, 118);
      ctx.lineTo(30, 92);
      ctx.lineTo(0, 122);
      ctx.lineTo(-30, 92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Glowing lantern eye chest
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 18, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Conductor peaked cap
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-62, -98, 124, 34, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-52, -74, 104, 8);
      // Phantom eyes
      ctx.fillStyle = bp >= 3 ? '#ff2e97' : '#a5f3fc';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * 24, -32, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (this.opts.stageId === 'clockwork_reaper') {
      // Brass Chronos Reaper with spinning clock halo
      ctx.save();
      ctx.rotate(this.bossAnim * 1.4);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 8;
      this.drawGearShape(ctx, 0, -10, 108, 12);
      ctx.restore();
      ctx.fillStyle = flash ? '#ffffff' : '#78350f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Clock face
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Glowing reaper scythe blade
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(-40, -76);
      ctx.quadraticCurveTo(-136, -98, -124, 30);
      ctx.quadraticCurveTo(-96, -42, -32, -52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Angry clock eyes
      ctx.fillStyle = '#dc2626';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * 20, -10, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (this.opts.stageId === 'candy_baron') {
      // Giant Striped Candy Castle Baron
      ctx.fillStyle = flash ? '#ffffff' : '#f43f5e';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(-78, -68, 156, 174, 40);
      ctx.fill();
      ctx.stroke();
      // Frosting roof crown
      ctx.fillStyle = '#fdf2f8';
      ctx.beginPath();
      ctx.moveTo(-88, -56);
      ctx.lineTo(-56, -122);
      ctx.lineTo(0, -90);
      ctx.lineTo(56, -122);
      ctx.lineTo(88, -56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Peppermint bow-tie
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-22, 68, 16, 0, Math.PI * 2);
      ctx.arc(22, 68, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eyes & goofy grin
      ctx.fillStyle = '#fef08a';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * 28, -14, 15, 19, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(side * 24, -12, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
      }
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(0, 26, 26, 0, Math.PI);
      ctx.fill();
      ctx.stroke();
    } else if (this.opts.stageId === 'ember_pharaoh') {
      // Volcanic Obsidian Pharaoh
      for (const side of [-1, 1]) {
        ctx.fillStyle = flash ? '#ffffff' : '#ea580c';
        ctx.beginPath();
        ctx.moveTo(side * 42, -30);
        ctx.lineTo(side * 138, -96 + pulse);
        ctx.lineTo(side * 116, 46);
        ctx.lineTo(side * 48, 56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = flash ? '#ffffff' : '#1e1b4b';
      ctx.beginPath();
      ctx.moveTo(-88, 60);
      ctx.quadraticCurveTo(-96, -80, 0, -108);
      ctx.quadraticCurveTo(96, -80, 88, 60);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -14, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bp >= 3 ? '#fef08a' : '#ef4444';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * 18, -20, 11, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.roundRect(-12, 34, 24, 52, 8);
      ctx.fill();
      ctx.stroke();
    } else {
      // Astra Sphinx — Majestic Winged Pharaoh-Sphinx with striped nemes headdress, jeweled collar & cosmic third eye
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.fillStyle = flash ? '#ffffff' : bp >= 3 ? '#fef08a' : '#eab308';
        ctx.beginPath();
        ctx.moveTo(42, -16);
        ctx.lineTo(bp >= 3 ? 186 : 162, -94 + pulse);
        ctx.lineTo(156, -28);
        ctx.lineTo(170, 12);
        ctx.lineTo(132, 30);
        ctx.lineTo(54, 44);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Rotating sacred sun-pyramid halo above crown
      ctx.save();
      ctx.translate(0, -124);
      ctx.rotate(this.bossAnim * (bp >= 2 ? 2.1 : 1.3));
      ctx.strokeStyle = bp >= 3 ? '#ffffff' : '#facc15';
      ctx.lineWidth = 6.5;
      ctx.strokeRect(-26, -26, 52, 52);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-26, -26, 52, 52);
      ctx.restore();
      // Striped pharaoh nemes headdress flaring wide
      ctx.fillStyle = flash ? '#ffffff' : '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(-104, 46);
      ctx.quadraticCurveTo(-114, -76, 0, -104);
      ctx.quadraticCurveTo(114, -76, 104, 46);
      ctx.lineTo(66, 62);
      ctx.lineTo(-66, 62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gold/emerald nemes stripes
      ctx.strokeStyle = bp >= 2 ? '#10b981' : '#facc15';
      ctx.lineWidth = 8;
      for (let sy = -54; sy <= 26; sy += 26) {
        ctx.beginPath();
        ctx.moveTo(-90, sy);
        ctx.quadraticCurveTo(0, sy - 16, 90, sy);
        ctx.stroke();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      // Sculpted lion-chest jeweled collar
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-64, 52);
      ctx.quadraticCurveTo(0, 118, 64, 52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(0, 72, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-28, 64, 8, 0, Math.PI * 2);
      ctx.arc(28, 64, 8, 0, Math.PI * 2);
      ctx.fill();
      // Sculpted sphinx face
      ctx.fillStyle = flash ? '#ffffff' : '#fde68a';
      ctx.beginPath();
      ctx.moveTo(-54, -42);
      ctx.quadraticCurveTo(0, -68, 54, -42);
      ctx.quadraticCurveTo(56, 26, 0, 56);
      ctx.quadraticCurveTo(-56, 26, -54, -42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Golden pharaoh beard
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(-14, 52, 28, 42, 10);
      ctx.fill();
      ctx.stroke();
      // Glowing cosmic third eye on forehead
      ctx.fillStyle = bp >= 3 ? '#ffffff' : '#22d3ee';
      ctx.beginPath();
      ctx.ellipse(0, -40, 16, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Fierce kohl-lined amber eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(-26, -10, 19, 11, 0.1, 0, Math.PI * 2);
      ctx.ellipse(26, -10, 19, 11, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bp >= 3 ? '#ffffff' : '#facc15';
      ctx.beginPath();
      ctx.ellipse(-26, -10, 11, 7, 0, 0, Math.PI * 2);
      ctx.ellipse(26, -10, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Serene smirk
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-18, 22);
      ctx.quadraticCurveTo(0, 32, 18, 22);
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
      if (b.kind === 'dragon_tail_warn') {
        // Metallic dragon tail peeking out from bottom lava for 2 seconds before slamming UP!
        const w = b.w ?? 72;
        const cx = b.x + w / 2;
        ctx.fillStyle = Math.floor(this.bossAnim * 14) % 2 === 0 ? 'rgba(239,68,68,0.28)' : 'rgba(250,204,21,0.2)';
        ctx.fillRect(b.x, 0, w, GROUND_Y);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.strokeRect(b.x, 0, w, GROUND_Y);
        ctx.setLineDash([]);
        // Tail tip wobbling at bottom lava
        const jitter = Math.sin(this.bossAnim * 28) * 6;
        ctx.fillStyle = '#94a3b8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(cx - 28 + jitter, GROUND_Y + 6);
        ctx.lineTo(cx + jitter, GROUND_Y - 58);
        ctx.lineTo(cx + 28 + jitter, GROUND_Y + 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (b.kind === 'dragon_tail_slam') {
        // Giant spiked armored mechanical dragon tail shooting upward!
        const w = b.w ?? 72;
        const cx = b.x + w / 2;
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.fillRect(b.x + 8, 28, w - 16, GROUND_Y - 24);
        ctx.strokeRect(b.x + 8, 28, w - 16, GROUND_Y - 24);
        ctx.fillStyle = '#ef4444';
        for (let sy = 80; sy < GROUND_Y; sy += 64) {
          ctx.fillRect(b.x + 12, sy, w - 24, 16);
        }
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(b.x - 4, 40);
        ctx.lineTo(cx, -8);
        ctx.lineTo(b.x + w + 4, 40);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (b.kind === 'psy_warn') {
        const ox = b.ox ?? 640;
        const oy = b.oy ?? 360;
        const tx = b.tx ?? 300;
        const ty = b.ty ?? 540;
        const dx = tx - ox;
        const dy = ty - oy;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ex = ox + (dx / len) * 1500;
        const ey = oy + (dy / len) * 1500;
        ctx.strokeStyle = Math.floor(this.bossAnim * 20) % 2 === 0 ? '#facc15' : '#22d3ee';
        ctx.lineWidth = 5;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);
        // Pulsing reticle right where you stopped!
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(tx, ty, 24 + Math.sin(this.bossAnim * 18) * 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (b.kind === 'psy_beam') {
        const ox = b.ox ?? 640;
        const oy = b.oy ?? 360;
        const tx = b.tx ?? 300;
        const ty = b.ty ?? 540;
        const dx = tx - ox;
        const dy = ty - oy;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ex = ox + (dx / len) * 1500;
        const ey = oy + (dy / len) * 1500;
        ctx.lineCap = 'round';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 44;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 34;
        ctx.stroke();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 22;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.restore();
        continue;
      }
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
      } else if (b.kind === 'dirt') {
        // Chunky spinning dirt clod (bright glowing pink on the 4th parryable shot!)
        ctx.fillStyle = b.parryable ? '#ff2e97' : '#854d0e';
        ctx.beginPath();
        ctx.moveTo(-b.radius, -4);
        ctx.lineTo(-b.radius * 0.4, -b.radius);
        ctx.lineTo(b.radius * 0.65, -b.radius * 0.8);
        ctx.lineTo(b.radius, 4);
        ctx.lineTo(b.radius * 0.3, b.radius);
        ctx.lineTo(-b.radius * 0.75, b.radius * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = b.parryable ? '#fbcfe8' : '#a16207';
        ctx.beginPath();
        ctx.arc(-5, -5, b.radius * 0.32, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'tear') {
        // Plump teardrop falling from sky (pink when parryable!)
        ctx.fillStyle = b.parryable ? '#ff2e97' : '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -b.radius * 1.4);
        ctx.quadraticCurveTo(b.radius * 1.15, b.radius * 0.2, 0, b.radius * 1.1);
        ctx.quadraticCurveTo(-b.radius * 1.15, b.radius * 0.2, 0, -b.radius * 1.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-4, 0, b.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'dragon_fireball') {
        // Weaving fiery snake comet with blazing tail
        ctx.fillStyle = b.parryable ? '#ff2e97' : '#f97316';
        ctx.beginPath();
        ctx.ellipse(-10, 0, b.radius * 1.4, b.radius * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(4, 0, b.radius * 0.56, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'mini_robot') {
        // Cute deadly jumping tin mini-robot marching across the dragon tongue!
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.roundRect(-18, -20, 36, 36, 8);
        ctx.fill();
        ctx.stroke();
        // Antenna spark
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.lineTo(0, -32);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, -34, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Glowing visor eye
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-13, -12, 26, 10);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-9, -10, 18, 6);
        // Little spring legs
        ctx.fillStyle = '#475569';
        ctx.fillRect(-12, 16, 8, 8);
        ctx.fillRect(4, 16, 8, 8);
      } else if (b.kind === 'dragon_star' || b.kind === 'dragon_star_mini') {
        const isMini = b.kind === 'dragon_star_mini';
        ctx.fillStyle = b.color;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const r = i % 2 === 0 ? b.radius * 1.2 : b.radius * 0.48;
          const x = Math.cos(ang) * r;
          const y = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (!isMini) {
          // Crisp "+" hint inside big star showing it splits into 4 cross stars when shot!
          ctx.strokeStyle = INK;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(-7, 0);
          ctx.lineTo(7, 0);
          ctx.moveTo(0, -7);
          ctx.lineTo(0, 7);
          ctx.stroke();
        }
      } else if (b.kind === 'mini_carrot') {
        // Homing angry little orange carrot with leafy green tail (shootable!)
        ctx.fillStyle = '#65a30d';
        ctx.beginPath();
        ctx.moveTo(-b.radius * 0.8, 0);
        ctx.lineTo(-b.radius * 1.5, -10);
        ctx.lineTo(-b.radius * 1.35, 0);
        ctx.lineTo(-b.radius * 1.5, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(b.radius * 1.35, 0);
        ctx.lineTo(-b.radius * 0.85, -b.radius * 0.65);
        ctx.lineTo(-b.radius * 0.85, b.radius * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(4, -3, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(5, -3, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'devil_spider_warn') {
        // Red crosshair telegraph where Devil's spider head will slam!
        ctx.strokeStyle = Math.floor(this.elapsed * 20) % 2 === 0 ? '#ef4444' : '#facc15';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(0, -120);
        ctx.lineTo(0, GROUND_Y - 120);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(0, GROUND_Y - 160, 34 + Math.sin(this.elapsed * 18) * 6, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.kind === 'devil_snake') {
        // Giant serpentine Devil head sweeping across arena!
        const r = b.radius;
        ctx.fillStyle = '#111827';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        // Trailing snake segments
        for (let s = 3; s >= 1; s--) {
          ctx.beginPath();
          ctx.arc(s * 34, Math.sin(this.elapsed * 10 + s) * 14, r * (0.9 - s * 0.14), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Main horned serpent head
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.15, r * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Horns
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(10, -r * 0.65);
        ctx.lineTo(34, -r * 1.35);
        ctx.lineTo(28, -r * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Forked red tongue
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-r, 4);
        ctx.lineTo(-r - 28, 4 + Math.sin(this.elapsed * 22) * 8);
        ctx.stroke();
        // Glowing yellow eye
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(-14, -12, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(-16, -12, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'devil_spider') {
        // Detached Devil spider head with 6 thrashing legs!
        const r = b.radius;
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 7;
        for (let side of [-1, 1]) {
          for (let leg = 0; leg < 3; leg++) {
            const wave = Math.sin(this.elapsed * 16 + leg * 1.5) * 9;
            ctx.beginPath();
            ctx.moveTo(side * r * 0.6, -4 + leg * 8);
            ctx.lineTo(side * (r + 18), -18 + leg * 16 + wave);
            ctx.lineTo(side * (r + 28), 20 + leg * 8);
            ctx.stroke();
          }
        }
        ctx.fillStyle = '#111827';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(side * 12, -8, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-16, 10, 32, 8);
      } else if (b.kind === 'devil_candy') {
        // Cute deadly walking candy companion holding a little rifle!
        const step = Math.sin(this.elapsed * 14) * 5;
        // Little legs
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-8, 16);
        ctx.lineTo(-10 + step, 28);
        ctx.moveTo(8, 16);
        ctx.lineTo(10 - step, 28);
        ctx.stroke();
        // Wrapper twists
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(-30, -10);
        ctx.lineTo(-30, 10);
        ctx.closePath();
        ctx.moveTo(18, 0);
        ctx.lineTo(30, -10);
        ctx.lineTo(30, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Candy body
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(0, -2, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, -2, 10, 0, Math.PI * 2);
        ctx.fill();
        // Eyes
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(-6, -6, 3.5, 0, Math.PI * 2);
        ctx.arc(6, -6, 3.5, 0, Math.PI * 2);
        ctx.fill();
        // Little wooden rifle pointing toward nearest player
        ctx.fillStyle = '#475569';
        ctx.fillRect(6, 2, 24, 6);
        ctx.strokeRect(6, 2, 24, 6);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (b.destructible && b.kind === 'homing') {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, b.radius + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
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
