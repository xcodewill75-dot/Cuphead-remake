const INK = '#0e1117';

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
 * Draws animated Cuphead (red) or Mugman (blue, big round blue nose, straight blue-white straw, blue shorts/shoes)
 */
export function drawMugmanCharacter(p: CharacterRenderParams): void {
  const { ctx, isMugman } = p;
  if (p.invulnFlash) return;

  const scale = p.scale ?? 1.22;
  const isRunning = p.onGround && !p.ducking && !p.isDashing && Math.abs(p.pvx) > 25;
  const isJumping = !p.onGround && p.pvy < -60 && !p.isDashing;
  const isFalling = !p.onGround && p.pvy >= -60 && !p.isDashing;
  const idleBreathe = Math.sin(p.elapsed * 4.5 + (isMugman ? 1.4 : 0));
  const runPhase = p.runCycle;

  let tilt = 0;
  if (p.isDashing) tilt = 0.36;
  else if (isRunning) tilt = 0.17;
  else if (isJumping) tilt = -0.12;
  else if (isFalling) tilt = 0.12;
  else if (p.hurtRecoil > 0) tilt = -0.28 * p.hurtRecoil;

  const bob = isRunning
    ? -Math.abs(Math.sin(runPhase)) * 7.5
    : p.ducking
      ? 14
      : p.isDashing
        ? -3
        : idleBreathe * 2.1;

  const legA = isRunning ? Math.sin(runPhase) * 14 : isJumping ? -8 : isFalling ? 9 : p.isDashing ? -16 : 0;
  const legB = isRunning ? -Math.sin(runPhase) * 14 : isJumping ? 10 : isFalling ? -6 : p.isDashing ? 12 : 0;
  const armBackSwing = isRunning ? -Math.sin(runPhase) * 12 : p.isDashing ? -10 : 0;
  const armFrontLift = p.muzzleFlash > 0 || p.shootRecoil > 0 ? -4 : isRunning ? Math.sin(runPhase) * 10 : 0;
  const strawSway = p.isDashing ? -10 : isRunning ? -6 + Math.sin(runPhase) * 3 : Math.sin(p.elapsed * 4) * 2.2;

  const primaryCol = p.isChalice ? '#f59e0b' : isMugman ? '#2563eb' : '#dc2626';
  const shoeMain = p.isChalice ? '#f59e0b' : isMugman ? '#38bdf8' : '#a16207';
  const shoeDark = p.isChalice ? '#b45309' : isMugman ? '#1d4ed8' : '#78350f';
  const shortsCol = p.isChalice ? '#38bdf8' : isMugman ? '#60a5fa' : '#dc2626';

  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.isSmokeDash) ctx.globalAlpha = 0.34;
  ctx.scale(p.facing * p.squashX * scale, p.squashY * scale * (p.ducking ? 0.78 : 1));
  ctx.rotate(tilt);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;

  // Back leg & shoe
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
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = shoeDark;
  ctx.beginPath();
  ctx.roundRect(shoeBackX - 11, shoeBackY - 12, 23, 14, [9, 10, 5, 5]);
  ctx.fill();
  ctx.stroke();

  // Front leg & shoe
  const shoeFrontX = 9 + legB;
  const shoeFrontY = isJumping ? -6 : isFalling ? -11 : isRunning ? -4 - Math.max(0, -Math.cos(runPhase)) * 8 : -2;
  ctx.lineWidth = 10;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(7, legTopY);
  ctx.lineTo(shoeFrontX, shoeFrontY - 7);
  ctx.stroke();
  ctx.lineWidth = 5.5;
  ctx.strokeStyle = '#f8fafc';
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = shoeMain;
  ctx.beginPath();
  ctx.roundRect(shoeFrontX - 9, shoeFrontY - 12, 25, 14, [9, 11, 5, 5]);
  ctx.fill();
  ctx.stroke();

  // Back arm & puffy glove
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-10, -40 + bob);
  ctx.quadraticCurveTo(-20, -34 + bob, -18 + armBackSwing * 0.5, -24 + bob);
  ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-18 + armBackSwing * 0.5, -22 + bob, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Shorts
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = shortsCol;
  ctx.beginPath();
  ctx.roundRect(-16, -28 + bob * 0.7, 32, 16, [5, 5, 9, 9]);
  ctx.fill();
  ctx.stroke();

  // Torso
  ctx.fillStyle = '#0e1117';
  ctx.beginPath();
  ctx.roundRect(-15, -45 + bob, 30, 22, 10);
  ctx.fill();
  ctx.stroke();

  // Cup handle
  ctx.lineWidth = 13;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(-22, -62 + bob, 12, Math.PI * 0.52, Math.PI * 1.48);
  ctx.stroke();
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = p.parryFlash > 0 ? '#ff2e97' : '#e2e8f0';
  ctx.beginPath();
  ctx.arc(-22, -62 + bob, 12, Math.PI * 0.52, Math.PI * 1.48);
  ctx.stroke();

  // Striped Straw (Mugman: straight upright blue-white striped straw!)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(-4, -80 + bob);
  if (isMugman) {
    ctx.lineTo(-10 + strawSway * 0.45, -104 + bob);
  } else {
    ctx.lineTo(-14 + strawSway * 0.4, -96 + bob);
    ctx.lineTo(-30 + strawSway, -101 + bob);
  }
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 9.5;
  ctx.stroke();
  ctx.strokeStyle = primaryCol;
  ctx.lineWidth = 9.5;
  ctx.setLineDash([7, 7]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ceramic mug/cup head
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = INK;
  ctx.fillStyle = p.parryFlash > 0 ? '#ff2e97' : p.isChalice ? '#fef3c7' : '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(-25, -80 + bob);
  ctx.quadraticCurveTo(-26, -42 + bob, 0, -40 + bob);
  ctx.quadraticCurveTo(26, -42 + bob, 26, -80 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cel shadow
  if (p.parryFlash <= 0) {
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(-23, -76 + bob);
    ctx.quadraticCurveTo(-23, -44 + bob, -1, -42 + bob);
    ctx.quadraticCurveTo(-11, -50 + bob, -12, -76 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // Rim
  ctx.fillStyle = p.exCharge >= 100 ? '#fef08a' : isMugman ? '#e0f2fe' : '#f1f5f9';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.ellipse(0, -80 + bob, 26, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pie-cut eyes
  if (p.blinking) {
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
    ctx.beginPath();
    ctx.ellipse(4, -65 + bob, 11.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(19, -65 + bob, 8.2, 12.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(9.5, -65 + bob, 4.2, 8.4, 0, 0, Math.PI * 2);
    ctx.ellipse(22.5, -65 + bob, 3.2, 7.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(9.5, -65 + bob);
    ctx.lineTo(14, -68 + bob);
    ctx.lineTo(14, -62 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // Cheerful grin
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(-12, -52 + bob);
  ctx.quadraticCurveTo(0, -44 + bob, 11, -48 + bob);
  ctx.quadraticCurveTo(4, -38 + bob, -7, -42 + bob);
  ctx.quadraticCurveTo(-15, -45 + bob, -12, -52 + bob);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.ellipse(-3, -43 + bob, 6.2, 3.6, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Iconic nose (Mugman: BIG round sky-blue nose!)
  if (isMugman) {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(21, -52 + bob, 9.5, 7.5, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.ellipse(18, -55 + bob, 3, 1.6, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(18, -51 + bob, 5.2, 3.6, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Front shooting arm & glove
  const gx = 20 - p.shootRecoil * 5 + (p.isDashing ? 4 : 0);
  const gy = -29 + bob + armFrontLift;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(10, -40 + bob);
  ctx.lineTo(gx - 2, gy - 4);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(gx + 5, gy - 5, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Muzzle spark
  if (p.muzzleFlash > 0) {
    ctx.fillStyle = p.weaponColor;
    ctx.beginPath();
    ctx.arc(gx + 19, gy - 5, 9 + Math.sin(p.elapsed * 45) * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx + 19, gy - 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws the pink floating angel soul when either Cuphead or Mugman dies in 2-player co-op.
 * The surviving brother jumps and parries it to revive!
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

  // Outer pink parry indicator ring!
  ctx.strokeStyle = '#ff2e97';
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 44 + Math.sin(elapsed * 8) * 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Translucent glow halo
  ctx.fillStyle = 'rgba(255, 46, 151, 0.25)';
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();

  // Angel wings
  ctx.fillStyle = '#fce7f3';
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
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, -34, 18, 5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Pink ghost mug silhouette
  ctx.fillStyle = '#f9a8d4';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-20, -18);
  ctx.quadraticCurveTo(-22, 14, 0, 22);
  ctx.quadraticCurveTo(22, 14, 20, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sad eyes & blue/red ribbon accent
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-7, -4, 3.8, 0, Math.PI * 2);
  ctx.arc(7, -4, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isMugman ? '#2563eb' : '#dc2626';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(0, -18, 19, 4.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Clear "ПАРИРУЙ!" mini pill above ghost
  ctx.fillStyle = '#ff2e97';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-38, -62, 76, 20, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ПАРИРУЙ!', 0, -52);

  ctx.restore();
}

/**
 * Blue biplane for Player 2 Mugman during Sky Baron aerial fight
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

  // Tail fin
  ctx.fillStyle = '#2563eb';
  ctx.beginPath();
  ctx.moveTo(-42, 0);
  ctx.lineTo(-56, -18);
  ctx.lineTo(-34, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit Mugman head
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(-4, -16, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Big blue nose
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(8, -14, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Straw
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-10, -26);
  ctx.lineTo(-14, -38);
  ctx.stroke();

  // Fuselage
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Top & bottom wings
  ctx.fillStyle = '#60a5fa';
  ctx.beginPath();
  ctx.roundRect(-14, -10, 26, 22, 6);
  ctx.fill();
  ctx.stroke();

  // Spinning propeller
  const propH = 14 + Math.abs(Math.sin(elapsed * 55)) * 12;
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(46, -propH);
  ctx.lineTo(46, propH);
  ctx.stroke();

  if (muzzleFlash > 0) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(54, 0, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
