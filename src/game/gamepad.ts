export interface GamepadSnapshot {
  connected: boolean;
  name: string;
  moveX: number;
  moveY: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  shootHeld: boolean;
  dashPressed: boolean;
  exPressed: boolean;
  swapPressed: boolean;
  pausePressed: boolean;
  backPressed: boolean;
  confirmPressed: boolean;
  upPressed: boolean;
  downPressed: boolean;
  leftPressed: boolean;
  rightPressed: boolean;
  anyButtonPressed: boolean;
  duckHeld: boolean;
}

const EMPTY_SNAP: GamepadSnapshot = {
  connected: false,
  name: '',
  moveX: 0,
  moveY: 0,
  jumpHeld: false,
  jumpPressed: false,
  shootHeld: false,
  dashPressed: false,
  exPressed: false,
  swapPressed: false,
  pausePressed: false,
  backPressed: false,
  confirmPressed: false,
  upPressed: false,
  downPressed: false,
  leftPressed: false,
  rightPressed: false,
  anyButtonPressed: false,
  duckHeld: false,
};

const DEADZONE = 0.24;
const BTN_THRESHOLD = 0.35;

function applyDeadzone(v: number): number {
  if (!Number.isFinite(v) || Math.abs(v) < DEADZONE) return 0;
  const sign = v < 0 ? -1 : 1;
  return sign * Math.min(1, (Math.abs(v) - DEADZONE) / (1 - DEADZONE));
}

function btn(pad: Gamepad, idx: number): boolean {
  const b = pad.buttons[idx];
  return Boolean(b && (b.pressed || b.value > BTN_THRESHOLD));
}

/**
 * Reads D-Pad from either standard buttons[12..15] OR DirectInput hat-switch axes[9].
 */
function readDpad(pad: Gamepad): { up: boolean; down: boolean; left: boolean; right: boolean } {
  let up = btn(pad, 12);
  let down = btn(pad, 13);
  let left = btn(pad, 14);
  let right = btn(pad, 15);

  // Non-standard USB/Bluetooth pads sometimes report D-pad on axes[9] (-1..+1)
  if (!up && !down && !left && !right && pad.axes.length >= 10) {
    const hat = pad.axes[9];
    if (hat >= -1.05 && hat <= 1.05) {
      if (hat < -0.75) up = true;
      else if (hat < -0.45) { up = true; right = true; }
      else if (hat < -0.15) right = true;
      else if (hat < 0.15) { down = true; right = true; }
      else if (hat < 0.45) down = true;
      else if (hat < 0.75) { down = true; left = true; }
      else if (hat < 0.95) left = true;
      else { up = true; left = true; }
    }
  }
  return { up, down, left, right };
}

class GamepadReader {
  private prev = {
    jump: false,
    dash: false,
    ex: false,
    swap: false,
    pause: false,
    back: false,
    up: false,
    down: false,
    left: false,
    right: false,
    any: false,
  };
  private lastPollTs = -1;
  private lastSnap: GamepadSnapshot = EMPTY_SNAP;
  // Analog stick snapback filter (prevents PS/Xbox/Switch sticks rebounding left after releasing right)
  private lastStrongStickDir = 0;
  private lastStrongStickTs = -1000;

  public isAnyConnected(): boolean {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return false;
    try {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i]!.connected) return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  public poll(): GamepadSnapshot {
    // Share a single poll per animation frame so multiple listeners never swallow edge triggers
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.lastPollTs >= 0 && now - this.lastPollTs < 8) {
      return this.lastSnap;
    }
    this.lastPollTs = now;

    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      this.lastSnap = EMPTY_SNAP;
      return EMPTY_SNAP;
    }

    let pad: Gamepad | null = null;
    try {
      const pads = navigator.getGamepads();
      // Prefer the first connected pad that reports active input, otherwise first connected pad
      let fallback: Gamepad | null = null;
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        if (!p || !p.connected) continue;
        if (!fallback) fallback = p;
        const hasBtn = p.buttons.some((b) => b && (b.pressed || b.value > BTN_THRESHOLD));
        const hasAxis = p.axes.some((a) => Math.abs(a) > 0.35);
        if (hasBtn || hasAxis) {
          pad = p;
          break;
        }
      }
      if (!pad) pad = fallback;
    } catch {
      this.lastSnap = EMPTY_SNAP;
      return EMPTY_SNAP;
    }

    if (!pad) {
      this.prev = {
        jump: false,
        dash: false,
        ex: false,
        swap: false,
        pause: false,
        back: false,
        up: false,
        down: false,
        left: false,
        right: false,
        any: false,
      };
      this.lastSnap = EMPTY_SNAP;
      return EMPTY_SNAP;
    }

    let axX = applyDeadzone(pad.axes[0] ?? 0);
    const axY = applyDeadzone(pad.axes[1] ?? 0);
    const dpad = readDpad(pad);

    // Filter classic controller spring snapback: if stick just snapped from strong push (>0.55)
    // to a modest opposite-sign deflection (<0.52) within 115ms, suppress the false rebound frame.
    if (Math.abs(axX) >= 0.55) {
      this.lastStrongStickDir = axX > 0 ? 1 : -1;
      this.lastStrongStickTs = now;
    } else if (
      this.lastStrongStickDir !== 0 &&
      axX !== 0 &&
      (axX > 0 ? 1 : -1) === -this.lastStrongStickDir &&
      Math.abs(axX) < 0.52 &&
      now - this.lastStrongStickTs < 115
    ) {
      axX = 0;
    } else if (now - this.lastStrongStickTs >= 115 && Math.abs(axX) < 0.25) {
      this.lastStrongStickDir = 0;
    }

    const moveX = Math.abs(axX) > 0.05 ? axX : (dpad.right ? 1 : 0) - (dpad.left ? 1 : 0);
    const moveY = Math.abs(axY) > 0.05 ? axY : (dpad.down ? 1 : 0) - (dpad.up ? 1 : 0);

    const isStandard = pad.mapping === 'standard';

    // Original Cuphead layout (works for Xbox, PlayStation, Switch, MFi & generic USB controllers):
    // Standard:
    //   A / Cross (0): Jump / Parry / Confirm
    //   B / Circle (1): EX / Super (battle) & Back (menus)
    //   X / Square (2) or RT / R2 (7): Shoot (hold)
    //   Y / Triangle (3) or RB / R1 (5): Dash / Chalice Dash-Parry
    //   LB / L1 (4): Switch weapon
    //   Start / Options (9) or Select/Back (8): Pause
    let jumpHeld: boolean;
    let exHeld: boolean;
    let shootHeld: boolean;
    let dashHeld: boolean;
    let swapHeld: boolean;
    let pauseHeld: boolean;

    if (isStandard) {
      jumpHeld = btn(pad, 0);
      exHeld = btn(pad, 1);
      shootHeld = btn(pad, 2) || btn(pad, 7);
      dashHeld = btn(pad, 3) || btn(pad, 5);
      swapHeld = btn(pad, 4) || btn(pad, 6);
      pauseHeld = btn(pad, 9) || btn(pad, 8);
    } else {
      // Fallback mapping for generic DirectInput / older PS USB pads:
      // Cross/A is commonly 1 or 0, Square/X is 0 or 3, Circle/B is 2 or 1, Triangle/Y is 3 or 2
      const b0 = btn(pad, 0);
      const b1 = btn(pad, 1);
      const b2 = btn(pad, 2);
      const b3 = btn(pad, 3);
      const rtAxis = pad.axes.length >= 6 && pad.axes[5] > 0.25;
      jumpHeld = b0 || b1;
      shootHeld = b2 || btn(pad, 7) || rtAxis;
      exHeld = b1 && !b0 ? false : btn(pad, 2) && btn(pad, 6) ? true : btn(pad, 6);
      dashHeld = b3 || btn(pad, 5);
      swapHeld = btn(pad, 4);
      pauseHeld = btn(pad, 9) || btn(pad, 8) || btn(pad, 11);
      // Keep clean separation if standard indices actually exist on an unlabeled pad:
      if (pad.buttons.length >= 12) {
        jumpHeld = b0;
        exHeld = b1;
        shootHeld = b2 || btn(pad, 7) || rtAxis;
        dashHeld = b3 || btn(pad, 5);
        swapHeld = btn(pad, 4) || btn(pad, 6);
      }
    }

    const backHeld = exHeld;
    const upHeld = dpad.up || axY < -0.52;
    const downHeld = dpad.down || axY > 0.52;
    const leftHeld = dpad.left || axX < -0.52;
    const rightHeld = dpad.right || axX > 0.52;

    let anyHeld = false;
    for (let i = 0; i < pad.buttons.length; i++) {
      if (btn(pad, i)) {
        anyHeld = true;
        break;
      }
    }

    const snap: GamepadSnapshot = {
      connected: true,
      name: pad.id || 'Gamepad',
      moveX,
      moveY,
      jumpHeld,
      jumpPressed: jumpHeld && !this.prev.jump,
      shootHeld,
      dashPressed: dashHeld && !this.prev.dash,
      exPressed: exHeld && !this.prev.ex,
      swapPressed: swapHeld && !this.prev.swap,
      pausePressed: pauseHeld && !this.prev.pause,
      backPressed: backHeld && !this.prev.back,
      confirmPressed: jumpHeld && !this.prev.jump,
      upPressed: upHeld && !this.prev.up,
      downPressed: downHeld && !this.prev.down,
      leftPressed: leftHeld && !this.prev.left,
      rightPressed: rightHeld && !this.prev.right,
      anyButtonPressed: anyHeld && !this.prev.any,
      duckHeld: dpad.down || axY > 0.58,
    };

    this.prev = {
      jump: jumpHeld,
      dash: dashHeld,
      ex: exHeld,
      swap: swapHeld,
      pause: pauseHeld,
      back: backHeld,
      up: upHeld,
      down: downHeld,
      left: leftHeld,
      right: rightHeld,
      any: anyHeld,
    };

    this.lastSnap = snap;
    return snap;
  }
}

export const gamepadReader = new GamepadReader();
