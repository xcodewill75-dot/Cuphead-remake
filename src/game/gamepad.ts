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

const DEADZONE = 0.24;

function applyDeadzone(v: number): number {
  if (Math.abs(v) < DEADZONE) return 0;
  const sign = v < 0 ? -1 : 1;
  return sign * Math.min(1, (Math.abs(v) - DEADZONE) / (1 - DEADZONE));
}

function btn(pad: Gamepad, idx: number): boolean {
  const b = pad.buttons[idx];
  return Boolean(b && (b.pressed || b.value > 0.45));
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
    const empty: GamepadSnapshot = {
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

    if (typeof navigator === 'undefined' || !navigator.getGamepads) return empty;
    let pad: Gamepad | null = null;
    try {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i]!.connected) {
          pad = pads[i];
          break;
        }
      }
    } catch {
      return empty;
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
      return empty;
    }

    const axX = applyDeadzone(pad.axes[0] ?? 0);
    const axY = applyDeadzone(pad.axes[1] ?? 0);

    const dUp = btn(pad, 12);
    const dDown = btn(pad, 13);
    const dLeft = btn(pad, 14);
    const dRight = btn(pad, 15);

    const moveX = Math.abs(axX) > 0.05 ? axX : (dRight ? 1 : 0) - (dLeft ? 1 : 0);
    const moveY = Math.abs(axY) > 0.05 ? axY : (dDown ? 1 : 0) - (dUp ? 1 : 0);

    // Original Cuphead layout (Standard Xbox / PS / Switch / MFi mapping):
    // A (0): Jump / Parry
    // X (2) or RT (7): Shoot (hold)
    // B (1): EX / Super
    // Y (3) or RB (5): Dash / Chalice Dash-Parry
    // LB (4): Switch weapon
    // Start (9): Pause
    const jumpHeld = btn(pad, 0);
    const shootHeld = btn(pad, 2) || btn(pad, 7);
    const exHeld = btn(pad, 1);
    const dashHeld = btn(pad, 3) || btn(pad, 5);
    const swapHeld = btn(pad, 4);
    const pauseHeld = btn(pad, 9);
    const backHeld = btn(pad, 1);

    const upHeld = dUp || axY < -0.55;
    const downHeld = dDown || axY > 0.55;
    const leftHeld = dLeft || axX < -0.55;
    const rightHeld = dRight || axX > 0.55;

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
      duckHeld: dDown || axY > 0.62,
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

    return snap;
  }
}

export const gamepadReader = new GamepadReader();
