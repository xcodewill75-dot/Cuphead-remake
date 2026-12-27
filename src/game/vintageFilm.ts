/**
 * 1930s Disney / Steamboat Willie monochrome silver-gelatin film post-processor.
 * Pre-renders lightweight offscreen grain & pencil hatching tiles once so it runs
 * smoothly at 60fps on both desktop and mobile Safari.
 */

export interface VintageFilmOptions {
  /** Strength of the oval edge vignette (0..1). Defaults to 0.52. */
  vignette?: number;
  /** Draw rounded dark projector film-gate corners. Defaults to true. */
  filmGate?: boolean;
  /** Draw animated celluloid scratches, dust, and subtle flicker. Defaults to true. */
  artifacts?: boolean;
  /** Corner radius of the rounded film gate bezel. Defaults to 34. */
  gateRadius?: number;
  /** Border inset width of the outer black film gate. Defaults to 6. */
  gateInset?: number;
  /** Subtle pencil hatch / paper tooth texture opacity (0..1). Defaults to 0.08. */
  hatchOpacity?: number;
}

interface FilmAssets {
  grainCanvas: HTMLCanvasElement;
  grainPattern: CanvasPattern | null;
  hatchCanvas: HTMLCanvasElement;
  hatchPattern: CanvasPattern | null;
}

let cachedAssets: FilmAssets | null = null;

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function getFilmAssets(ctx: CanvasRenderingContext2D): FilmAssets {
  if (cachedAssets) return cachedAssets;

  // 1. Tileable silver-gelatin celluloid grain texture (160x160)
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 160;
  grainCanvas.height = 160;
  const gctx = grainCanvas.getContext('2d');
  if (gctx) {
    const img = gctx.createImageData(160, 160);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = Math.random();
      const v = r > 0.65 ? 245 : r < 0.35 ? 16 : 128;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = Math.max(0, v - 4);
      data[i + 3] = Math.floor(Math.random() * 24);
    }
    gctx.putImageData(img, 0, 0);
  }

  // 2. Hand-drawn 1930s pencil cross-hatch / animation cel paper tooth (128x128)
  const hatchCanvas = document.createElement('canvas');
  hatchCanvas.width = 128;
  hatchCanvas.height = 128;
  const hctx = hatchCanvas.getContext('2d');
  if (hctx) {
    hctx.strokeStyle = 'rgba(20, 20, 18, 0.38)';
    hctx.lineWidth = 0.85;
    for (let i = -128; i < 256; i += 7) {
      hctx.beginPath();
      hctx.moveTo(i, 0);
      const jitter = (seededRand(i * 3.1) - 0.5) * 3;
      hctx.lineTo(i + 48 + jitter, 128);
      hctx.stroke();
    }
    hctx.strokeStyle = 'rgba(244, 242, 234, 0.25)';
    hctx.lineWidth = 0.7;
    for (let y = 2; y < 128; y += 9) {
      hctx.beginPath();
      hctx.moveTo(0, y);
      hctx.lineTo(128, y + (seededRand(y * 7.7) - 0.5) * 2.5);
      hctx.stroke();
    }
  }

  cachedAssets = {
    grainCanvas,
    grainPattern: ctx.createPattern(grainCanvas, 'repeat'),
    hatchCanvas,
    hatchPattern: ctx.createPattern(hatchCanvas, 'repeat'),
  };
  return cachedAssets;
}

/**
 * Draw a rounded rectangle path compatible with older mobile Safari builds.
 */
function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Renders the authentic 1928–1930 Steamboat Willie film-gate finish directly
 * over any game canvas (boss battles, Run & Gun, Mausoleum, Overworld map).
 */
export function applyVintageFilmOverlay(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  elapsed: number,
  opts?: VintageFilmOptions
): void {
  if (cw <= 0 || ch <= 0) return;
  const vignette = opts?.vignette ?? 0.52;
  const filmGate = opts?.filmGate ?? true;
  const artifacts = opts?.artifacts ?? true;
  const gateRadius = opts?.gateRadius ?? Math.min(cw, ch) * 0.068;
  const gateInset = opts?.gateInset ?? 4;
  const hatchOpacity = opts?.hatchOpacity ?? 0.075;

  const assets = getFilmAssets(ctx);
  // Quantize to ~16fps film frame cadence for authentic cartoon reel feel
  const filmFrame = Math.floor(elapsed * 16);

  ctx.save();

  // 1. Subtle pencil tooth / paper cross-hatch texture
  if (assets.hatchPattern && hatchOpacity > 0) {
    ctx.globalAlpha = hatchOpacity;
    ctx.fillStyle = assets.hatchPattern;
    ctx.fillRect(0, 0, cw, ch);
  }

  // 2. Animated celluloid grain shifted per film frame
  if (assets.grainPattern && artifacts) {
    const ox = Math.floor(seededRand(filmFrame * 1.37) * 160);
    const oy = Math.floor(seededRand(filmFrame * 2.91) * 160);
    ctx.save();
    ctx.translate(-ox, -oy);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = assets.grainPattern;
    ctx.fillRect(ox, oy, cw, ch);
    ctx.restore();
  }

  // 3. Soft projector luminance flicker (warm ivory/charcoal breathing)
  if (artifacts) {
    const flicker = (seededRand(filmFrame * 5.71) - 0.5) * 0.065;
    if (flicker > 0.008) {
      ctx.globalAlpha = flicker;
      ctx.fillStyle = '#f4f2ea';
      ctx.fillRect(0, 0, cw, ch);
    } else if (flicker < -0.008) {
      ctx.globalAlpha = -flicker;
      ctx.fillStyle = '#121210';
      ctx.fillRect(0, 0, cw, ch);
    }
  }

  // 4. Vertical hair scratches & occasional film dust specks
  if (artifacts) {
    const scratchCount = seededRand(Math.floor(filmFrame / 2) * 3.13) > 0.45 ? 2 : 1;
    for (let i = 0; i < scratchCount; i++) {
      const seed = filmFrame * 0.35 + i * 19.7;
      const sx = seededRand(Math.floor(seed) * 11.3 + i) * cw;
      const visible = seededRand(filmFrame * 0.9 + i * 7.1) > 0.32;
      if (!visible) continue;
      ctx.globalAlpha = 0.16 + seededRand(filmFrame + i * 4.2) * 0.16;
      ctx.strokeStyle = i % 2 === 0 ? '#141412' : '#f2f0e8';
      ctx.lineWidth = i === 0 ? 1.1 : 0.8;
      ctx.beginPath();
      const wobble = (seededRand(filmFrame * 2.1 + i) - 0.5) * 6;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + wobble, ch);
      ctx.stroke();
    }

    // Tiny dark/ivory dust specks on the celluloid
    const speckCount = 3 + Math.floor(seededRand(filmFrame * 4.3) * 4);
    for (let i = 0; i < speckCount; i++) {
      const dx = seededRand(filmFrame * 13.7 + i * 5.9) * cw;
      const dy = seededRand(filmFrame * 7.3 + i * 17.1) * ch;
      const r = 0.7 + seededRand(filmFrame + i * 9.2) * 1.4;
      ctx.globalAlpha = 0.25 + seededRand(filmFrame * 3.4 + i) * 0.28;
      ctx.fillStyle = i % 3 === 0 ? '#f4f2ea' : '#141412';
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Oval silver-gelatin edge vignette
  if (vignette > 0) {
    ctx.globalAlpha = 1;
    const rad = Math.hypot(cw, ch) * 0.56;
    const grad = ctx.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.32, cw * 0.5, ch * 0.5, rad);
    grad.addColorStop(0, 'rgba(18, 18, 16, 0)');
    grad.addColorStop(0.68, `rgba(18, 18, 16, ${(vignette * 0.22).toFixed(3)})`);
    grad.addColorStop(1, `rgba(12, 12, 10, ${vignette.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);
  }

  // 6. Authentic 1928 Steamboat Willie rounded black film-gate corners
  if (filmGate) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0c0c0a';
    ctx.beginPath();
    ctx.rect(0, 0, cw, ch);
    traceRoundedRect(ctx, gateInset, gateInset, cw - gateInset * 2, ch - gateInset * 2, gateRadius);
    ctx.fill('evenodd');

    // Subtle crisp dark inner bezel rim
    ctx.strokeStyle = 'rgba(24, 24, 20, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    traceRoundedRect(ctx, gateInset + 1, gateInset + 1, cw - (gateInset + 1) * 2, ch - (gateInset + 1) * 2, Math.max(8, gateRadius - 1));
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draw a crisp 1930s hand-inked rubber-hose curve (arm or leg) with subtle
 * tapered weight so limbs feel drawn on animation cels.
 */
export function strokeRubberHose(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  thickness = 7,
  ink = '#141412'
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();
  ctx.restore();
}
