import type { BallSkinId, Brick, BrickVariant } from '../engine/types';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface BallSkin {
  id: BallSkinId;
  name: string;
  core: string;
  mid: string;
  edge: string;
  glow: string;
  trail: string;
  specular: string;
  previewGradient: string;
}

export const PLAYFIELD_THEME = {
  bg: '#111622',
  bgCenter: '#141b2a',
  bgVignette: 'rgba(5, 8, 16, 0.42)',
  topEdgeLine: 'rgba(255, 255, 255, 0.06)',
  floorLine: 'rgba(255, 255, 255, 0.05)',
  dangerColor: '#ff3b52',
  dangerGlow: 'rgba(255, 59, 82, 0.24)',

  // Aim trajectory (Screenshot 2)
  aimDot: '#ffd833',
  aimDotInner: '#fff3a1',
  aimDotGlow: 'rgba(255, 216, 51, 0.34)',
  aimBounceOuter: 'rgba(255, 78, 28, 0.45)',
  aimBounceFill: '#ff4e1c',
  aimBounceCore: '#ffb84d',

  // Grid items (Screenshots 1, 3, 4)
  plusOneFill: '#f06e14',
  plusOneEdge: '#d45208',
  plusOneHighlight: '#ffa84c',
  plusOneGlow: 'rgba(240, 110, 20, 0.45)',

  scatterFill: '#15847e',
  scatterDark: '#0d5e5a',
  scatterRim: '#2cd4c6',
  scatterGlow: 'rgba(21, 132, 126, 0.48)',
  scatterArrow: '#cbf58c',

  laserOrbFill: '#14968c',
  laserOrbDark: '#0b6660',
  laserOrbRim: '#48f5c5',
  laserOrbGlow: 'rgba(29, 233, 130, 0.5)',

  // Laser beam (Screenshot 4)
  laserOuter: '#1de982',
  laserMid: '#6effa8',
  laserCore: '#ffffff',

  // Hit flash target (Screenshot 3 bright ice-white/blue)
  hitFlashRgb: { r: 214, g: 227, b: 244 } as RGB,
  brickText: '#f4f7fc',
  ballCountText: '#f2f5fa',
  extraBallsBadge: '#ffd833',
} as const;

export const BALL_SKINS: readonly BallSkin[] = [
  {
    id: 'classic',
    name: 'Classic',
    core: '#ffc966',
    mid: '#ff6e14',
    edge: '#d63600',
    glow: 'rgba(255, 106, 16, 0.58)',
    trail: 'rgba(255, 120, 28, 0.42)',
    specular: 'rgba(255, 244, 214, 0.92)',
    previewGradient: 'radial-gradient(circle at 34% 30%, #ffd27a 0%, #ff7315 48%, #d63600 100%)',
  },
  {
    id: 'cyan',
    name: 'Frost',
    core: '#dcffff',
    mid: '#1cd6ff',
    edge: '#0073b8',
    glow: 'rgba(28, 214, 255, 0.56)',
    trail: 'rgba(28, 214, 255, 0.4)',
    specular: 'rgba(240, 255, 255, 0.95)',
    previewGradient: 'radial-gradient(circle at 34% 30%, #e0ffff 0%, #1cd6ff 48%, #0073b8 100%)',
  },
  {
    id: 'gold',
    name: 'Gold',
    core: '#fff7c2',
    mid: '#f5be18',
    edge: '#b86f00',
    glow: 'rgba(245, 190, 24, 0.56)',
    trail: 'rgba(255, 206, 48, 0.42)',
    specular: 'rgba(255, 253, 232, 0.95)',
    previewGradient: 'radial-gradient(circle at 34% 30%, #fff7c2 0%, #f5be18 48%, #b86f00 100%)',
  },
  {
    id: 'emerald',
    name: 'Smaragd',
    core: '#d1ffe6',
    mid: '#1de982',
    edge: '#097d4c',
    glow: 'rgba(29, 233, 130, 0.55)',
    trail: 'rgba(29, 233, 130, 0.4)',
    specular: 'rgba(235, 255, 245, 0.95)',
    previewGradient: 'radial-gradient(circle at 34% 30%, #d1ffe6 0%, #1de982 48%, #097d4c 100%)',
  },
  {
    id: 'ruby',
    name: 'Rubin',
    core: '#ffd1df',
    mid: '#ff2e63',
    edge: '#9e0a38',
    glow: 'rgba(255, 46, 99, 0.56)',
    trail: 'rgba(255, 58, 108, 0.42)',
    specular: 'rgba(255, 235, 242, 0.95)',
    previewGradient: 'radial-gradient(circle at 34% 30%, #ffd1df 0%, #ff2e63 48%, #9e0a38 100%)',
  },
  {
    id: 'plasma',
    name: 'Plasma',
    core: '#f3d4ff',
    mid: '#b04cff',
    edge: '#5a16a6',
    glow: 'rgba(176, 76, 255, 0.58)',
    trail: 'rgba(176, 76, 255, 0.42)',
    specular: 'rgba(249, 235, 255, 0.95)',
    previewGradient: 'radial-gradient(circle at 34% 30%, #f3d4ff 0%, #b04cff 48%, #5a16a6 100%)',
  },
] as const;

export const BALL_SKIN_MAP: Record<BallSkinId, BallSkin> = {
  classic: BALL_SKINS[0],
  cyan: BALL_SKINS[1],
  gold: BALL_SKINS[2],
  emerald: BALL_SKINS[3],
  ruby: BALL_SKINS[4],
  plasma: BALL_SKINS[5],
};

export function getBallSkin(id: BallSkinId): BallSkin {
  return BALL_SKIN_MAP[id] ?? BALL_SKINS[0];
}

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp(t, 0, 1);
  return {
    r: Math.round(a.r + (b.r - a.r) * k),
    g: Math.round(a.g + (b.g - a.g) * k),
    b: Math.round(a.b + (b.b - a.b) * k),
  };
}

export function scaleRgb(c: RGB, factor: number): RGB {
  return {
    r: clamp(Math.round(c.r * factor), 0, 255),
    g: clamp(Math.round(c.g * factor), 0, 255),
    b: clamp(Math.round(c.b * factor), 0, 255),
  };
}

export function rgbToCss(c: RGB, alpha = 1): string {
  if (alpha >= 1) {
    return `rgb(${c.r}, ${c.g}, ${c.b})`;
  }
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
}

export interface BrickPalette {
  face: string;
  faceLight: string;
  faceDark: string;
  topHighlight: string;
  sideWall: string;
  bottomWall: string;
  trim: string | null;
  textColor: string;
  textShadow: string;
}

const VARIANT_BASE_RGB: Record<BrickVariant, RGB> = {
  // Classic screenshot slate blue-grey (#4c5e72)
  slate: { r: 78, g: 96, b: 115 },
  // Armored steel-slate
  armored: { r: 60, g: 78, b: 102 },
  // Metallic gold bonus brick
  gold: { r: 186, g: 136, b: 42 },
};

export function getVariantParticleColor(variant: BrickVariant): string {
  switch (variant) {
    case 'armored':
      return '#7c96b8';
    case 'gold':
      return '#f5cb5c';
    case 'slate':
    default:
      return '#677d94';
  }
}

export function getBrickPalette(brick: Brick): BrickPalette {
  const base = VARIANT_BASE_RGB[brick.variant] ?? VARIANT_BASE_RGB.slate;

  // Keep classic slate closely faithful to Screenshots 1-4 while adding ultra-subtle
  // depth cue for very high HP bricks (e.g., 144/200+ slightly deeper steel-slate).
  let shaded = base;
  if (brick.variant === 'slate') {
    const tier = clamp(Math.log10(Math.max(1, brick.hp)) / 3, 0, 1); // 0..1 for 1..1000
    // Very subtle cool steel shift (~6% darker at very high HP) so all bricks stay unified slate
    const factor = 1.03 - tier * 0.1;
    shaded = scaleRgb(base, factor);
  }

  // Smoothly interpolate toward bright ice-white (#d6e3f4) on hitFlash (Screenshot 3!)
  const flash = clamp(brick.hitFlash, 0, 1);
  // Ease out slightly so initial flash pops vividly like Screenshot 3
  const flashCurve = Math.pow(flash, 0.78);
  const faceRgb = flashCurve > 0.001 ? lerpRgb(shaded, PLAYFIELD_THEME.hitFlashRgb, flashCurve * 0.92) : shaded;

  const lightRgb = scaleRgb(faceRgb, 1.14);
  const darkRgb = scaleRgb(faceRgb, 0.88);
  const sideRgb = scaleRgb(faceRgb, 0.7);
  const bottomRgb = scaleRgb(faceRgb, 0.54);

  let trim: string | null = null;
  if (brick.variant === 'armored') {
    const trimRgb = lerpRgb({ r: 136, g: 164, b: 196 }, PLAYFIELD_THEME.hitFlashRgb, flashCurve * 0.7);
    trim = rgbToCss(trimRgb, 0.85);
  } else if (brick.variant === 'gold') {
    const trimRgb = lerpRgb({ r: 255, g: 224, b: 130 }, { r: 255, g: 255, b: 255 }, flashCurve * 0.7);
    trim = rgbToCss(trimRgb, 0.82);
  }

  return {
    face: rgbToCss(faceRgb),
    faceLight: rgbToCss(lightRgb),
    faceDark: rgbToCss(darkRgb),
    topHighlight:
      brick.variant === 'gold'
        ? `rgba(255, 244, 196, ${0.32 + flashCurve * 0.35})`
        : `rgba(255, 255, 255, ${0.11 + flashCurve * 0.32})`,
    sideWall: rgbToCss(sideRgb),
    bottomWall: rgbToCss(bottomRgb),
    trim,
    textColor: PLAYFIELD_THEME.brickText,
    textShadow:
      flashCurve > 0.35
        ? `rgba(20, 32, 48, ${(0.22 + flashCurve * 0.32).toFixed(2)})`
        : 'rgba(10, 16, 26, 0.25)',
  };
}
