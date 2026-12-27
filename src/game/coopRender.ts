const INK = '#131311';
const IVORY = '#f2efe7';
const IVORY_ALT = '#e6e2d8';
const SHADE_LIGHT = '#cac6bc';
const SHADE_MID = '#97938a';
const SHADE_DARK = '#595650';
const CHARCOAL = '#22211e';

export interface CharacterRenderParams {
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  facing: number;
  squashX: number;
  squashY: number;
  ducking: boolean;
  onGround: boolean;
  pvx: number;
  pvy: number;
  isDashing: boolean;
  isSmokeDash: boolean;
  hurtRecoil: number;
  shootRecoil: number;
  muzzleFlash: number;
  parryFlash: number;
  exCharge: number;
  runCycle: number;
  elapsed: number;
  blinking: boolean;
  weaponColor: string;
  isMugman: boolean;
  isChalice?: boolean;
  invulnFlash?: boolean;
  scale?: number;
}

/**
 * Draws authentic 1930s Disney Steamboat Willie rubber-hose Cuphead or Mugman:
 * bold india ink, warm silver-gelatin ivory/charcoal palette, curved noodle limbs,
 * solid black oval pie-cut eyes, puffy vintage gloves, white button shorts,
 * and oversized rounded boots.
 */
export function drawMugmanCharacter(p: CharacterRenderParams): void {
  const { ctx, isMugman } = p;
  if (p.invulnFlash) return;

  const scale = p.scale ?? 1.24;
  const isRunning = p.onGround && !p.ducking && !p.isDashing && Math.abs(p.pvx) > 25;
  const isJumping = !p.onGround && p.pvy < -60 && !p.isDashing;
  const isFalling = !p.onGround && p.pvy >= -60 && !p.isDashing;
  const idleBreathe = Math.sin(p.elapsed * 4.5 + (isMugman ? 1.4 : 0));
  const runPhase = p.runCycle;

  let tilt = 0;
  if (p.isDashing) tilt = 0.34;
  else if (isRunning) tilt = 0.16;
  else if (isJumping) tilt = -0.11;
  else if (isFalling) tilt = 0.11;
  else if (p.hurtRecoil > 0) tilt = -0.26 * p.hurtRecoil;

  const bob = isRunning
    ? -Math.abs(Math.sin(runPhase)) * 7.5
    : p.ducking
      ? 14
      : p.isDashing
        ? -3
        : idleBreathe * 2.2;

  const legA = isRunning ? Math.sin(runPhase) * 14 : isJumping ? -9 : isFalling ? 9 : p.isDashing ? -16 : 0;
  const legB = isRunning ? -Math.sin(runPhase) * 14 : isJumping ? 10 : isFalling ? -7 : p.isDashing ? 12 : 0;
  const armBackSwing = isRunning ? -Math.sin(runPhase) * 13 : p.isDashing ? -11 : 0;
  const armFrontLift = p.muzzleFlash > 0 || p.shootRecoil > 0 ? -4 : isRunning ? Math.sin(runPhase) * 10 : 0;
  const strawSway = p.isDashing ? -10 : isRunning ? -6 + Math.sin(runPhase) * 3 : Math.sin(p.elapsed * 4) * 2.2;

  // Classic 1930s monochrome distinction so P1 and P2 stay unmistakably clear:
  // Cuphead = bold black gloves & dark button shorts; Mugman = ivory gloves & white button shorts
  const strawStripe = p.isChalice ? SHADE_MID : isMugman ? SHADE_LIGHT : INK;
  const shortsFill = p.isChalice ? IVORY_ALT : isMugman ? IVORY : '#dcd8ce';
  const shortsTrim = isMugman ? SHADE_MID : CHARCOAL;
  const buttonFill = isMugman ? INK : IVORY;
  const gloveFill = p.isChalice ? IVORY : isMugman ? IVORY : CHARCOAL;
  const gloveKnuckle = isMugman ? INK : IVORY_ALT;
  const shoeMain = p.isChalice ? IVORY : isMugman ? IVORY_ALT : IVORY;
  const shoeBack = isMugman ? SHADE_LIGHT : SHADE_MID;
  const noseFill = p.isChalice ? SHADE_LIGHT : isMugman ? SHADE_LIGHT : INK;

  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.isSmokeDash) ctx.globalAlpha = 0.34;
  ctx.scale(p.facing * p.squashX * scale, p.squashY * scale * (p.ducking ? 0.78 : 1));
  ctx.rotate(tilt);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;

  // Soft contact shadow directly under boots
  if (p.onGround) {
    ctx.fillStyle = 'rgba(19, 19, 17, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 28, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Back curved rubber-hose leg & oversized rounded 1930s boot
  const legTopY = -20 + bob * 0.5;
  const shoeBackX = -10 + legA;
  const shoeBackY = isJumping ? -12 : isFalling ? -8 : isRunning ? -4 - Math.max(0, Math.cos(runPhase)) * 8 : -2;
  ctx.lineWidth = 7.5;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(-7, legTopY);
  ctx.quadraticCurveTo(-13 + legA * 0.4, (legTopY + shoeBackY) * 0.5, shoeBackX, shoeBackY - 7);
  ctx.stroke();

  ctx.lineWidth = 3.8;
  ctx.fillStyle = shoeBack;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(shoeBackX - 11, shoeBackY - 2);
  ctx.quadraticCurveTo(shoeBackX - 15, shoeBackY - 14, shoeBackX, shoeBackY - 14);
  ctx.quadraticCurveTo(shoeBackX + 14, shoeBackY - 14, shoeBackX + 13, shoeBackY - 2);
  ctx.quadraticCurveTo(shoeBackX + 2, shoeBackY + 2, shoeBackX - 11, shoeBackY - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Vintage boot toe crease
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(shoeBackX - 4, shoeBackY - 4);
  ctx.quadraticCurveTo(shoeBackX + 2, shoeBackY - 9, shoeBackX + 8, shoeBackY - 6);
  ctx.stroke();

  // Front curved rubber-hose leg & oversized rounded boot
  const shoeFrontX = 9 + legB;
  const shoeFrontY = isJumping ? -6 : isFalling ? -11 : isRunning ? -4 - Math.max(0, -Math.cos(runPhase)) * 8 : -2;
  ctx.lineWidth = 7.5;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(7, legTopY);
  ctx.quadraticCurveTo(13 + legB * 0.4, (legTopY + shoeFrontY) * 0.5, shoeFrontX, shoeFrontY - 7);
  ctx.stroke();

  ctx.lineWidth = 3.8;
  ctx.fillStyle = shoeMain;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(shoeFrontX - 10, shoeFrontY - 2);
  ctx.quadraticCurveTo(shoeFrontX - 12, shoeFrontY - 15, shoeFrontX + 3, shoeFrontY - 15);
  ctx.quadraticCurveTo(shoeFrontX + 19, shoeFrontY - 14, shoeFrontX + 17, shoeFrontY - 2);
  ctx.quadraticCurveTo(shoeFrontX + 4, shoeFrontY + 2, shoeFrontX - 10, shoeFrontY - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Boot sheen & crease
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(shoeFrontX - 2, shoeFrontY - 4);
  ctx.quadraticCurveTo(shoeFrontX + 4, shoeFrontY - 10, shoeFrontX + 12, shoeFrontY - 6);
  ctx.stroke();

  // Back rubber-hose arm & puffy glove
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7.6;
  ctx.beginPath();
  ctx.moveTo(-10, -40 + bob);
  ctx.quadraticCurveTo(-24, -36 + bob, -19 + armBackSwing * 0.55, -24 + bob);
  ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.fillStyle = gloveFill;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-19 + armBackSwing * 0.55, -21 + bob, 9.5, 8.8, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Glove knuckle curve
  ctx.strokeStyle = gloveKnuckle;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-22 + armBackSwing * 0.55, -23 + bob);
  ctx.lineTo(-17 + armBackSwing * 0.55, -18 + bob);
  ctx.stroke();

  // Iconic Steamboat Willie rounded white button shorts
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = shortsFill;
  ctx.beginPath();
  ctx.moveTo(-17, -29 + bob * 0.7);
  ctx.lineTo(17, -29 + bob * 0.7);
  ctx.quadraticCurveTo(21, -13 + bob * 0.7, 11, -12 + bob * 0.7);
  ctx.lineTo(2, -14 + bob * 0.7);
  ctx.lineTo(-2, -14 + bob * 0.7);
  ctx.lineTo(-11, -12 + bob * 0.7);
  ctx.quadraticCurveTo(-21, -13 + bob * 0.7, -17, -29 + bob * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Shorts underside shading for hand-drawn cel volume
  ctx.fillStyle = SHADE_LIGHT;
  ctx.beginPath();
  ctx.moveTo(-16, -24 + bob * 0.7);
  ctx.quadraticCurveTo(-17, -15 + bob * 0.7, -7, -14 + bob * 0.7);
  ctx.quadraticCurveTo(-10, -21 + bob * 0.7, -6, -28 + bob * 0.7);
  ctx.lineTo(-16, -28 + bob * 0.7);
  ctx.closePath();
  ctx.fill();

  // Two bold vintage round buttons
  ctx.fillStyle = buttonFill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(-5, -22 + bob * 0.7, 3.6, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(6.5, -22 + bob * 0.7, 3.6, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Shorts cuff band
  ctx.strokeStyle = shortsTrim;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-16, -15 + bob * 0.7);
  ctx.lineTo(-6, -14 + bob * 0.7);
  ctx.moveTo(6, -14 + bob * 0.7);
  ctx.lineTo(16, -15 + bob * 0.7);
  ctx.stroke();

  // Solid ink torso (classic 1930s black upper body)
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-14.5, -45 + bob, 29, 20, 10);
  ctx.fill();
  ctx.stroke();

  // Cup handle
  ctx.lineWidth = 12.5;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(-22, -62 + bob, 12, Math.PI * 0.52, Math.PI * 1.48);
  ctx.stroke();
  ctx.lineWidth = 6.2;
  ctx.strokeStyle = p.parryFlash > 0 ? '#f8fafc' : IVORY_ALT;
  ctx.beginPath();
  ctx.arc(-22, -62 + bob, 12, Math.PI * 0.52, Math.PI * 1.48);
  ctx.stroke();

  // Vintage striped straw (Mugman straight upright, Cuphead bent!)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 14.5;
  ctx.beginPath();
  ctx.moveTo(-4, -80 + bob);
  if (isMugman) {
    ctx.lineTo(-10 + strawSway * 0.45, -104 + bob);
  } else {
    ctx.lineTo(-14 + strawSway * 0.4, -96 + bob);
    ctx.lineTo(-30 + strawSway, -101 + bob);
  }
  ctx.stroke();
  ctx.strokeStyle = IVORY;
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = strawStripe;
  ctx.lineWidth = 9;
  ctx.setLineDash([6.5, 6.5]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Hand-inked ceramic cup head (slightly softened 1930s rounded contour)
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = INK;
  ctx.fillStyle = p.parryFlash > 0 ? '#ffffff' : IVORY;
  ctx.beginPath();
  ctx.moveTo(-25, -80 + bob);
  ctx.quadraticCurveTo(-27, -42 + bob, 0, -40 + bob);
  ctx.quadraticCurveTo(27, -42 + bob, 26, -80 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hand-shaded pencil crescent on back cheek
  if (p.parryFlash <= 0) {
    ctx.fillStyle = SHADE_LIGHT;
    ctx.beginPath();
    ctx.moveTo(-23, -76 + bob);
    ctx.quadraticCurveTo(-23, -44 + bob, -1, -42 + bob);
    ctx.quadraticCurveTo(-11, -50 + bob, -12, -76 + bob);
    ctx.closePath();
    ctx.fill();
    // Subtle pencil hatch ticks
    ctx.strokeStyle = SHADE_DARK;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = p.isSmokeDash ? 0.16 : 0.45;
    for (let h = 0; h < 4; h++) {
      const hy = -68 + h * 7 + bob;
      ctx.beginPath();
      ctx.moveTo(-21, hy);
      ctx.lineTo(-14, hy + 4);
      ctx.stroke();
    }
    ctx.globalAlpha = p.isSmokeDash ? 0.34 : 1;
  }

  // Rim ellipse
  ctx.fillStyle = p.exCharge >= 100 ? '#ffffff' : IVORY_ALT;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.ellipse(0, -80 + bob, 26, 7.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Iconic 1928 Steamboat Willie solid black oval pie-cut eyes!
  if (p.blinking) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-2, -64 + bob);
    ctx.quadraticCurveTo(6, -60 + bob, 13, -64 + bob);
    ctx.moveTo(13, -64 + bob);
    ctx.quadraticCurveTo(19, -60 + bob, 24, -64 + bob);
    ctx.stroke();
  } else {
    ctx.fillStyle = INK;
    // Left tall oval eye with tiny pie-cut glint
    ctx.beginPath();
    ctx.ellipse(7.5, -65 + bob, 5.2, 10.6, -0.06, 0, Math.PI * 2);
    ctx.fill();
    // Right oval eye slightly nearer snout
    ctx.beginPath();
    ctx.ellipse(20, -64.5 + bob, 4.3, 9.8, 0.04, 0, Math.PI * 2);
    ctx.fill();
    // Crisp tiny ivory pie-cut wedges so gaze reads vividly
    ctx.fillStyle = IVORY;
    ctx.beginPath();
    ctx.moveTo(9, -66 + bob);
    ctx.lineTo(13.2, -69 + bob);
    ctx.lineTo(13.2, -63 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(21, -65.5 + bob);
    ctx.lineTo(24.5, -68 + bob);
    ctx.lineTo(24.5, -63 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // Cheerful wide 1930s grin with expressive cheek dimple
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(-12, -52 + bob);
  ctx.quadraticCurveTo(1, -44 + bob, 13, -48 + bob);
  ctx.quadraticCurveTo(5, -38 + bob, -7, -42 + bob);
  ctx.quadraticCurveTo(-15, -45 + bob, -12, -52 + bob);
  ctx.fill();
  ctx.fillStyle = SHADE_MID;
  ctx.beginPath();
  ctx.ellipse(-3, -43 + bob, 6, 3.2, 0.3, 0, Math.PI * 2);
  ctx.fill();
  // Dimple tick
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, -55 + bob);
  ctx.quadraticCurveTo(-12, -52 + bob, -15, -50 + bob);
  ctx.stroke();

  // Iconic vintage button nose (Mugman: larger rounded light-gray nose)
  ctx.fillStyle = noseFill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  if (isMugman) {
    ctx.beginPath();
    ctx.ellipse(22, -52 + bob, 9.2, 7.2, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = IVORY;
    ctx.beginPath();
    ctx.ellipse(19, -55 + bob, 2.8, 1.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(20, -51.5 + bob, 5.6, 3.9, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Front rubber-hose shooting arm & puffy vintage glove
  const gx = 21 - p.shootRecoil * 5 + (p.isDashing ? 4 : 0);
  const gy = -29 + bob + armFrontLift;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7.6;
  ctx.beginPath();
  ctx.moveTo(10, -40 + bob);
  ctx.quadraticCurveTo(15, -36 + bob, gx - 2, gy - 4);
  ctx.stroke();
  ctx.fillStyle = gloveFill;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.ellipse(gx + 5, gy - 5, 9.8, 8.6, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Finger cuff/knuckle detail
  ctx.strokeStyle = gloveKnuckle;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(gx + 2, gy - 7);
  ctx.lineTo(gx + 7, gy - 3);
  ctx.stroke();

  // Vintage white starburst muzzle flash
  if (p.muzzleFlash > 0) {
    ctx.save();
    ctx.translate(gx + 20, gy - 5);
    ctx.rotate(p.elapsed * 18);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const rays = 6;
    for (let i = 0; i < rays * 2; i++) {
      const ang = (i * Math.PI) / rays;
      const r = i % 2 === 0 ? 11 + Math.sin(p.elapsed * 45) * 2.5 : 4.5;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws the floating angel soul when either player falls in co-op.
 * Uses a stark glowing double ring so it remains unmistakable inside the 1930s monochrome film.
 */
export function drawPlayerGhost(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsed: number,
  isMugman: boolean
): void {
  const flap = Math.sin(elapsed * 14) * 14;
  const pulse = 1 + Math.sin(elapsed * 10) * 0.08;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);

  // Bright double parry ring (reads clearly in B&W film)
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.setLineDash([9, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 44 + Math.sin(elapsed * 8) * 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 47 + Math.sin(elapsed * 8) * 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Soft translucent glow halo
  ctx.fillStyle = 'rgba(248, 246, 240, 0.32)';
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();

  // Angel wings
  ctx.fillStyle = IVORY;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.quadraticCurveTo(-48, -28 + flap, -42, 6 + flap * 0.5);
  ctx.quadraticCurveTo(-26, 12, -14, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(14, -4);
  ctx.quadraticCurveTo(48, -28 + flap, 42, 6 + flap * 0.5);
  ctx.quadraticCurveTo(26, 12, 14, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Halo
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, -34, 18, 5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Ghost mug silhouette
  ctx.fillStyle = IVORY_ALT;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-20, -18);
  ctx.quadraticCurveTo(-22, 14, 0, 22);
  ctx.quadraticCurveTo(22, 14, 20, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sad solid black oval eyes
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-7, -4, 3.2, 6.2, 0, 0, Math.PI * 2);
  ctx.ellipse(7, -4, 3.2, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isMugman ? SHADE_DARK : INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(0, -18, 19, 4.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Vintage ink placard above ghost
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-38, -62, 76, 20, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '900 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ПАРИРУЙ!', 0, -52);

  ctx.restore();
}

/**
 * 1930s monochrome biplane for Player 2 Mugman during Sky Baron aerial fight
 */
export function drawMugmanPlane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tilt: number,
  elapsed: number,
  muzzleFlash: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(1.12, 1.12);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.lineJoin = 'round';

  // Tail fin
  ctx.fillStyle = SHADE_MID;
  ctx.beginPath();
  ctx.moveTo(-42, 0);
  ctx.lineTo(-56, -18);
  ctx.lineTo(-34, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit Mugman head
  ctx.fillStyle = IVORY;
  ctx.beginPath();
  ctx.arc(-4, -16, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Solid black oval eye
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(1, -18, 2.4, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Big round vintage nose
  ctx.fillStyle = SHADE_LIGHT;
  ctx.beginPath();
  ctx.arc(8, -14, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Straight straw
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(-10, -26);
  ctx.lineTo(-14, -38);
  ctx.stroke();
  ctx.strokeStyle = IVORY;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Fuselage
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.fillStyle = IVORY_ALT;
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Side fuselage hatch stripe
  ctx.fillStyle = SHADE_DARK;
  ctx.beginPath();
  ctx.roundRect(-24, -4, 34, 8, 4);
  ctx.fill();

  // Top & bottom wing
  ctx.fillStyle = SHADE_LIGHT;
  ctx.beginPath();
  ctx.roundRect(-14, -10, 26, 22, 6);
  ctx.fill();
  ctx.stroke();

  // Spinning propeller
  const propH = 14 + Math.abs(Math.sin(elapsed * 55)) * 12;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(46, -propH);
  ctx.lineTo(46, propH);
  ctx.stroke();
  ctx.strokeStyle = IVORY;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (muzzleFlash > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(54, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
