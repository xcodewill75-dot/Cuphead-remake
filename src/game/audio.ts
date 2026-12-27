import { GameSettings } from './types';

type MusicTrack =
  | 'none'
  | 'title'
  | 'overworld'
  | 'shop'
  | 'volt_diva'
  | 'chrono_titan'
  | 'nitro_kraken'
  | 'astra_sphinx'
  | 'sky_baron'
  | 'neon_clown'
  | 'magma_golem'
  | 'vortex_bird'
  | 'cyber_queen'
  | 'metal_dragon'
  | 'veggie_gang'
  | 'ghost_conductor'
  | 'clockwork_reaper'
  | 'candy_baron'
  | 'ember_pharaoh'
  | 'the_devil'
  | 'mausoleum_1'
  | 'mausoleum_2'
  | 'mausoleum_3'
  | 'run_gun'
  | 'run_gun_2'
  | 'run_gun_3'
  | 'run_gun_4'
  | 'tutorial';

const audioPath = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`;

const TRACK_URLS: Record<Exclude<MusicTrack, 'none'>, string> = {
  title: audioPath('assets/aistudio/01_-dont-deal-with-the-devil_786a2539.mp3'),
  overworld: audioPath('assets/aistudio/06_-inkwell-isle-one_a68f30f5.mp3'),
  shop: audioPath('assets/aistudio/cuphead_35._Kristofer_Maddigan_-_Porkrinds_Shop_de38d188.mp3'),
  tutorial: audioPath('assets/aistudio/cuphead_04._Kristofer_Maddigan_-_Tutorial_461f0095.mp3'),
  run_gun: audioPath('assets/aistudio/11_-treetop-trouble_d8d7ff1d.mp3'),
  run_gun_2: audioPath('assets/aistudio/11_-treetop-trouble_d8d7ff1d.mp3'),
  run_gun_3: audioPath('assets/aistudio/11_-treetop-trouble_d8d7ff1d.mp3'),
  run_gun_4: audioPath('assets/aistudio/11_-treetop-trouble_d8d7ff1d.mp3'),
  mausoleum_1: audioPath('assets/aistudio/24_-the-mausoleum_5ff32776.mp3'),
  mausoleum_2: audioPath('assets/aistudio/24_-the-mausoleum_5ff32776.mp3'),
  mausoleum_3: audioPath('assets/aistudio/24_-the-mausoleum_5ff32776.mp3'),
  volt_diva: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  chrono_titan: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  nitro_kraken: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  astra_sphinx: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  sky_baron: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  neon_clown: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  magma_golem: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  vortex_bird: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  cyber_queen: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  metal_dragon: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  veggie_gang: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  ghost_conductor: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  clockwork_reaper: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  candy_baron: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  ember_pharaoh: audioPath('assets/aistudio/07_-botanic-panic_6e53565f.mp3'),
  the_devil: audioPath('assets/aistudio/01_-dont-deal-with-the-devil_786a2539.mp3'),
};

const KNOCKOUT_URL = audioPath('assets/aistudio/cuphead-a-knockout-sound_47eb20ae.mp3');
const PEASHOOTER_URL = audioPath('assets/aistudio/peashooter-cuphead-made-with-Voicemod_4a335b8b.mp3');
const JUMP_URL = audioPath('assets/aistudio/cuphead-jump_737ffb7a.mp3');
const PARRY_URL = audioPath('assets/aistudio/cuphead-parry-sound-effect_54aadd18.mp3');

class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private settings: GameSettings = {
    sfxEnabled: true,
    sfxVolume: 0.75,
    musicEnabled: true,
    musicVolume: 0.45,
    graphics: 'high',
    touchMode: 'auto',
    autoFire: true,
    aiCompanionEnabled: false,
  };

  private musicCache = new Map<string, HTMLAudioElement>();
  private knockoutAudio: HTMLAudioElement | null = null;
  private shootBuffer: AudioBuffer | null = null;
  private shootLoading = false;
  private shootSource: AudioBufferSourceNode | null = null;
  private shootLoopGain: GainNode | null = null;
  private shootEl: HTMLAudioElement | null = null;
  private shootLoopActive = false;
  private shootPitch = 1;
  private currentTrack: MusicTrack = 'none';
  private activeUrl: string | null = null;
  private unlocked = false;
  private musicPaused = false;
  private musicDucked = false;
  private lastBossSfx = new Map<string, number>();
  private oneShotBuffers = new Map<string, AudioBuffer>();
  private oneShotLoading = new Set<string>();
  private oneShotPools = new Map<string, HTMLAudioElement[]>();

  private getMusicEl(url: string): HTMLAudioElement {
    let el = this.musicCache.get(url);
    if (!el) {
      el = new Audio(url);
      el.loop = true;
      el.muted = false;
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      el.addEventListener('canplay', () => {
        if (this.unlocked && this.activeUrl === url && this.shouldPlayMusic() && el!.paused) {
          this.tryPlayMusicEl(el!);
        }
      });
      this.musicCache.set(url, el);
    }
    return el;
  }

  private shouldPlayMusic(): boolean {
    return (
      this.currentTrack !== 'none' &&
      this.settings.musicEnabled &&
      !this.musicPaused &&
      !this.musicDucked
    );
  }

  private tryPlayMusicEl(el: HTMLAudioElement): void {
    el.muted = false;
    el.volume = this.computeMusicVolume();
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Browser may still block until next trusted gesture; ensurePlaying() retries on input
      });
    }
  }

  private getKnockoutEl(): HTMLAudioElement {
    if (!this.knockoutAudio) {
      const el = new Audio(KNOCKOUT_URL);
      el.loop = false;
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      this.knockoutAudio = el;
    }
    return this.knockoutAudio;
  }

  public configure(settings: GameSettings): void {
    this.settings = settings;
    this.updateGains();
    this.syncMusicState();
  }

  public unlock(): void {
    this.unlocked = true;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this.sfxGain = this.ctx.createGain();
          this.sfxGain.connect(this.ctx.destination);
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.updateGains();
      // Preload knockout, weapon shot, jump & parry sounds so they fire with minimal delay
      this.getKnockoutEl().load();
      this.preloadShootAudio();
      this.preloadOneShot(JUMP_URL);
      this.preloadOneShot(PARRY_URL);
      this.syncMusicState();
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  public ensurePlaying(): void {
    if (!this.unlocked) {
      this.unlock();
      return;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.shouldPlayMusic() || !this.activeUrl) return;
    const el = this.getMusicEl(this.activeUrl);
    if (el.error) {
      this.musicCache.delete(this.activeUrl);
      const fresh = this.getMusicEl(this.activeUrl);
      fresh.load();
      this.tryPlayMusicEl(fresh);
      return;
    }
    if (el.paused) {
      this.tryPlayMusicEl(el);
    }
  }

  private getShootEl(): HTMLAudioElement {
    if (!this.shootEl) {
      const el = new Audio(PEASHOOTER_URL);
      el.loop = true;
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      this.shootEl = el;
    }
    return this.shootEl;
  }

  private preloadShootAudio(): void {
    this.getShootEl().load();
    if (!this.ctx || this.shootBuffer || this.shootLoading) return;
    this.shootLoading = true;
    void fetch(PEASHOOTER_URL)
      .then((r) => r.arrayBuffer())
      .then((buf) => this.ctx!.decodeAudioData(buf))
      .then((decoded) => {
        this.shootBuffer = decoded;
        this.shootLoading = false;
        if (this.shootLoopActive) {
          this.startShootBufferSource();
        }
      })
      .catch(() => {
        this.shootLoading = false;
      });
  }

  private startShootBufferSource(): void {
    if (!this.ctx || !this.sfxGain || !this.shootBuffer) return;
    if (this.shootSource) return;
    if (this.shootEl && !this.shootEl.paused) {
      this.shootEl.pause();
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.shootBuffer;
    src.loop = true;
    src.playbackRate.value = Math.max(0.6, Math.min(1.5, this.shootPitch));
    const gain = this.ctx.createGain();
    gain.gain.value = this.settings.sfxEnabled ? 1.15 : 0;
    src.connect(gain);
    gain.connect(this.sfxGain);
    src.start(0);
    this.shootSource = src;
    this.shootLoopGain = gain;
  }

  public setShootingLoop(active: boolean, pitch = 1): void {
    this.shootPitch = pitch;
    if (!active || !this.settings.sfxEnabled || this.musicPaused || this.musicDucked) {
      this.stopShootingLoop();
      return;
    }
    this.shootLoopActive = true;
    if (!this.unlocked) return;

    if (this.ctx && this.ctx.state === 'running' && this.shootBuffer) {
      if (this.shootSource) {
        this.shootSource.playbackRate.value = Math.max(0.6, Math.min(1.5, pitch));
        if (this.shootLoopGain) {
          this.shootLoopGain.gain.value = this.settings.sfxEnabled ? 1.15 : 0;
        }
      } else {
        this.startShootBufferSource();
      }
      return;
    }

    // Fallback HTMLAudio loop while AudioBuffer decodes
    try {
      const el = this.getShootEl();
      el.volume = Math.min(1, this.settings.sfxVolume * 0.42);
      el.playbackRate = Math.max(0.6, Math.min(1.5, pitch));
      if (el.paused) {
        void el.play().catch(() => {
          // Ignore autoplay restriction
        });
      }
    } catch {
      // Ignore playback error
    }
  }

  public stopShootingLoop(): void {
    this.shootLoopActive = false;
    if (this.shootSource) {
      try {
        this.shootSource.stop();
        this.shootSource.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      this.shootSource = null;
    }
    if (this.shootLoopGain) {
      try {
        this.shootLoopGain.disconnect();
      } catch {
        // Ignore
      }
      this.shootLoopGain = null;
    }
    if (this.shootEl && !this.shootEl.paused) {
      this.shootEl.pause();
    }
  }

  private updateGains(): void {
    if (this.sfxGain) {
      this.sfxGain.gain.value = this.settings.sfxEnabled ? this.settings.sfxVolume * 0.35 : 0;
    }
    if (!this.settings.sfxEnabled) {
      this.stopShootingLoop();
    } else if (this.shootEl) {
      this.shootEl.volume = Math.min(1, this.settings.sfxVolume * 0.42);
    }
    if (this.activeUrl) {
      const el = this.musicCache.get(this.activeUrl);
      if (el) {
        el.volume = this.computeMusicVolume();
      }
    }
    if (this.knockoutAudio) {
      this.knockoutAudio.volume = this.settings.sfxEnabled
        ? Math.min(1, this.settings.sfxVolume * 0.95)
        : 0;
    }
  }

  private computeMusicVolume(): number {
    if (!this.settings.musicEnabled) return 0;
    const base = Math.max(0, Math.min(1, this.settings.musicVolume));
    if (this.musicDucked) return base * 0.12;
    if (this.musicPaused) return base * 0.25;
    return base;
  }

  private stopAllMusicExcept(keepUrl: string | null): void {
    this.musicCache.forEach((el, url) => {
      if (url !== keepUrl && !el.paused) {
        el.pause();
        el.currentTime = 0;
      }
    });
  }

  private syncMusicState(): void {
    if (this.currentTrack === 'none') {
      this.stopAllMusicExcept(null);
      this.activeUrl = null;
      return;
    }

    const url = TRACK_URLS[this.currentTrack];
    this.stopAllMusicExcept(url);
    this.activeUrl = url;

    const el = this.getMusicEl(url);
    el.volume = this.computeMusicVolume();

    if (!this.settings.musicEnabled || this.musicDucked) {
      if (!el.paused) el.pause();
      return;
    }

    if (this.musicPaused) {
      if (!el.paused) el.pause();
      return;
    }

    if (this.unlocked && el.paused) {
      this.tryPlayMusicEl(el);
    }
  }

  public setTrack(track: MusicTrack): void {
    this.stopShootingLoop();
    if (this.currentTrack === track && !this.musicDucked) {
      this.syncMusicState();
      return;
    }

    const prevUrl = this.activeUrl;
    this.currentTrack = track;
    this.musicPaused = false;
    this.musicDucked = false;

    const nextUrl = track === 'none' ? null : TRACK_URLS[track];
    if (nextUrl && nextUrl !== prevUrl) {
      const el = this.getMusicEl(nextUrl);
      try {
        el.currentTime = 0;
      } catch {
        // Audio metadata may not be ready yet
      }
    }
    this.syncMusicState();
  }

  public restartTrack(): void {
    this.musicPaused = false;
    this.musicDucked = false;
    if (this.currentTrack === 'none') return;
    const url = TRACK_URLS[this.currentTrack];
    const el = this.getMusicEl(url);
    try {
      el.currentTime = 0;
    } catch {
      // Ignore if metadata not loaded
    }
    this.syncMusicState();
  }

  public setMusicPaused(paused: boolean): void {
    this.musicPaused = paused;
    if (paused) this.stopShootingLoop();
    this.syncMusicState();
  }

  public knockout(): void {
    // Pause music and weapon loop so "A Knockout!" announcer rings out clearly
    this.stopShootingLoop();
    this.musicDucked = true;
    this.syncMusicState();

    if (!this.settings.sfxEnabled) return;
    try {
      const el = this.getKnockoutEl();
      el.volume = Math.min(1, this.settings.sfxVolume * 0.95);
      el.currentTime = 0;
      void el.play().catch(() => {
        // Fallback procedural victory chord if playback is blocked
        this.victory();
      });
    } catch {
      this.victory();
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.5
  ): void {
    if (!this.ctx || !this.sfxGain || !this.settings.sfxEnabled) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public shoot(weaponPitch = 1): void {
    this.playTone(620 * weaponPitch, 290 * weaponPitch, 0.055, 'square', 0.22);
  }

  private preloadOneShot(url: string): void {
    let pool = this.oneShotPools.get(url);
    if (!pool) {
      pool = Array.from({ length: 3 }, () => {
        const el = new Audio(url);
        el.loop = false;
        el.preload = 'auto';
        el.setAttribute('playsinline', 'true');
        el.load();
        return el;
      });
      this.oneShotPools.set(url, pool);
    }
    if (!this.ctx || this.oneShotBuffers.has(url) || this.oneShotLoading.has(url)) return;
    this.oneShotLoading.add(url);
    void fetch(url)
      .then((r) => r.arrayBuffer())
      .then((buf) => this.ctx!.decodeAudioData(buf))
      .then((decoded) => {
        this.oneShotBuffers.set(url, decoded);
        this.oneShotLoading.delete(url);
      })
      .catch(() => {
        this.oneShotLoading.delete(url);
      });
  }

  private playOneShot(
    url: string,
    bufferGain: number,
    htmlGain: number,
    fallback: () => void
  ): void {
    if (!this.settings.sfxEnabled) return;
    if (this.unlocked && this.ctx && this.ctx.state === 'running') {
      const buffer = this.oneShotBuffers.get(url);
      if (buffer && this.sfxGain) {
        try {
          const src = this.ctx.createBufferSource();
          src.buffer = buffer;
          const gain = this.ctx.createGain();
          gain.gain.value = bufferGain;
          src.connect(gain);
          gain.connect(this.sfxGain);
          src.onended = () => {
            try {
              src.disconnect();
              gain.disconnect();
            } catch {
              // Ignore cleanup error
            }
          };
          src.start(0);
          return;
        } catch {
          // Fall through to HTMLAudio fallback
        }
      } else {
        this.preloadOneShot(url);
      }
    }

    try {
      let pool = this.oneShotPools.get(url);
      if (!pool) {
        this.preloadOneShot(url);
        pool = this.oneShotPools.get(url);
      }
      if (pool && pool.length > 0) {
        const el = pool.find((item) => item.paused || item.ended) ?? pool[0];
        el.volume = Math.max(0, Math.min(1, this.settings.sfxVolume * htmlGain));
        try {
          el.currentTime = 0;
        } catch {
          // Ignore if metadata not loaded yet
        }
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => fallback());
        }
        return;
      }
    } catch {
      // Fall through to synth fallback
    }
    fallback();
  }

  public jump(): void {
    this.playOneShot(JUMP_URL, 2.2, 0.78, () => {
      this.playTone(260, 560, 0.11, 'triangle', 0.4);
    });
  }

  public dash(): void {
    this.playTone(540, 140, 0.14, 'sawtooth', 0.28);
  }

  public parry(): void {
    this.playOneShot(PARRY_URL, 2.4, 0.85, () => {
      this.playTone(680, 1320, 0.16, 'triangle', 0.65);
      window.setTimeout(() => this.playTone(1046, 1568, 0.18, 'sine', 0.5), 45);
    });
  }

  public exSpecial(): void {
    this.playTone(220, 880, 0.22, 'sawtooth', 0.55);
    window.setTimeout(() => this.playTone(660, 260, 0.25, 'square', 0.45), 90);
  }

  public hitBoss(): void {
    this.playTone(220, 110, 0.04, 'triangle', 0.16);
  }

  public playerHurt(): void {
    this.playTone(240, 70, 0.24, 'sawtooth', 0.65);
  }

  public bossPhase(): void {
    this.playTone(180, 520, 0.28, 'sawtooth', 0.55);
    window.setTimeout(() => this.playTone(440, 880, 0.24, 'triangle', 0.45), 140);
  }

  public victory(): void {
    this.stopShootingLoop();
    const notes = [523.3, 659.3, 784.0, 1046.5];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 1.02, 0.22, 'triangle', 0.5), i * 110);
    });
  }

  public defeat(): void {
    this.stopShootingLoop();
    const notes = [330, 293.7, 246.9, 174.6];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 0.96, 0.24, 'sawtooth', 0.38), i * 130);
    });
  }

  public buy(): void {
    this.playTone(587.3, 880, 0.1, 'triangle', 0.48);
    window.setTimeout(() => this.playTone(880, 1174.7, 0.16, 'sine', 0.5), 80);
  }

  public click(): void {
    this.playTone(520, 720, 0.045, 'triangle', 0.24);
  }

  public achievement(): void {
    const notes = [659.3, 880.0, 1174.7, 1568.0];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n, 0.18, 'sine', 0.42), i * 85);
    });
  }

  private allowBossSfx(key: string, cooldownMs: number): boolean {
    const now = performance.now();
    const prev = this.lastBossSfx.get(key) ?? 0;
    if (now - prev < cooldownMs) return false;
    this.lastBossSfx.set(key, now);
    return true;
  }

  public bossShot(pitch = 1): void {
    if (!this.allowBossSfx('shot', 85)) return;
    this.playTone(430 * pitch, 145 * pitch, 0.11, 'square', 0.28);
    this.playTone(220 * pitch, 95 * pitch, 0.09, 'triangle', 0.22);
  }

  public bossHeavy(): void {
    if (!this.allowBossSfx('heavy', 140)) return;
    this.playTone(155, 42, 0.26, 'sawtooth', 0.52);
    this.playTone(98, 38, 0.28, 'triangle', 0.48);
  }

  public bossLaser(): void {
    if (!this.allowBossSfx('laser', 160)) return;
    this.playTone(840, 290, 0.24, 'sawtooth', 0.38);
    window.setTimeout(() => this.playTone(1160, 420, 0.18, 'square', 0.26), 35);
  }

  public bossCry(): void {
    if (!this.allowBossSfx('cry', 240)) return;
    this.playTone(540, 260, 0.18, 'sine', 0.34);
    window.setTimeout(() => this.playTone(430, 190, 0.2, 'triangle', 0.3), 85);
  }

  public bossSummon(): void {
    if (!this.allowBossSfx('summon', 180)) return;
    this.playTone(320, 620, 0.12, 'triangle', 0.34);
    window.setTimeout(() => this.playTone(520, 860, 0.14, 'sine', 0.3), 65);
  }

  public superBeam(): void {
    // Powerful Super Art I energy beam sound: rising charge + massive roar + sparkle tail
    this.playTone(180, 920, 0.24, 'sawtooth', 0.6);
    window.setTimeout(() => {
      this.playTone(110, 62, 0.62, 'sawtooth', 0.72);
      this.playTone(440, 220, 0.56, 'square', 0.45);
      this.playTone(880, 1320, 0.42, 'triangle', 0.38);
    }, 120);
    window.setTimeout(() => {
      this.playTone(1320, 660, 0.32, 'sine', 0.32);
    }, 440);
  }

  public superShield(): void {
    const notes = [440, 554.4, 659.3, 880, 1108.7];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 1.03, 0.26, 'sine', 0.42), i * 55);
    });
  }

  public mausoleumGhost(): void {
    if (!this.allowBossSfx('ghost', 220)) return;
    this.playTone(620, 390, 0.28, 'sine', 0.25);
    window.setTimeout(() => this.playTone(520, 320, 0.22, 'triangle', 0.18), 90);
  }

  public mausoleumWin(): void {
    const notes = [392, 493.9, 587.3, 784, 987.8, 1174.7];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 1.01, 0.3, 'triangle', 0.5), i * 95);
    });
  }

  public devilLaugh(): void {
    const laugh = [290, 230, 270, 210, 250, 170];
    laugh.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 0.72, 0.12, 'sawtooth', 0.44), i * 105);
    });
  }

  public devilSnake(): void {
    if (!this.allowBossSfx('devil_snake', 220)) return;
    this.playTone(180, 95, 0.34, 'sawtooth', 0.45);
    window.setTimeout(() => this.playTone(1100, 620, 0.16, 'triangle', 0.24), 90);
  }

  public devilSpider(): void {
    if (!this.allowBossSfx('devil_spider', 180)) return;
    this.playTone(380, 120, 0.18, 'square', 0.38);
    window.setTimeout(() => this.playTone(160, 55, 0.22, 'sawtooth', 0.48), 110);
  }

  public devilCandy(): void {
    if (!this.allowBossSfx('devil_candy', 220)) return;
    this.playTone(520, 760, 0.1, 'square', 0.26);
    window.setTimeout(() => this.playTone(680, 960, 0.11, 'triangle', 0.24), 70);
  }

  public knightStampede(): void {
    // Rhythmic galloping hooves + heroic brass fanfare!
    for (let i = 0; i < 8; i++) {
      window.setTimeout(() => {
        this.playTone(130 + (i % 2) * 35, 58, 0.08, 'triangle', 0.55);
      }, i * 115);
    }
    const brass = [392, 523.3, 659.3, 784];
    brass.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 1.02, 0.36, 'sawtooth', 0.34), 240 + i * 140);
    });
  }

  public storybookPage(): void {
    this.playTone(340, 560, 0.09, 'triangle', 0.2);
  }
}

export const arcadeAudio = new ArcadeAudio();
