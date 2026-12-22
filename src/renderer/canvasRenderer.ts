import {
  BALL_RADIUS,
  CELL_SIZE,
  GRID_ROWS,
  LAUNCH_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  cellCenter,
  cellToX,
  cellToY,
  type AimPreview,
  type Ball,
  type BallSkinId,
  type Brick,
  type BrickShape,
  type GameEvent,
  type GameState,
  type GridItem,
  type LaserEffect,
} from '../engine/types';
import { ParticleSystem } from './particles';
import {
  PLAYFIELD_THEME,
  clamp,
  getBallSkin,
  getBrickPalette,
  type BallSkin,
} from './themes';

const FONT_FAMILY = "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif";
const BRICK_INSET = 1; // 2px dark gutter between adjacent bricks (matches screenshots)
const DEPTH_3D = 5.5; // Crisp extruded 3D bevel depth
const BALL_SPRITE_SIZE = 48; // Offscreen cached sprite size for crisp 60fps rendering

export class GameCanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly particles = new ParticleSystem();

  private cssWidth = WORLD_WIDTH;
  private cssHeight = WORLD_HEIGHT;
  private dpr = 1;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private time = 0;

  // Cached pre-rendered ball sprites keyed by `${skinId}-${is3D ? '3d' : '2d'}`
  private readonly ballSpriteCache = new Map<string, HTMLCanvasElement>();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not acquire 2D rendering context');
    }
    this.ctx = context;
    this.resize();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const parentRect = this.canvas.parentElement?.getBoundingClientRect();

    const width = Math.max(
      1,
      Math.round(rect.width || parentRect?.width || WORLD_WIDTH)
    );
    const height = Math.max(
      1,
      Math.round(rect.height || parentRect?.height || WORLD_HEIGHT)
    );

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const pixelW = Math.round(width * dpr);
    const pixelH = Math.round(height * dpr);

    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
    }

    this.cssWidth = width;
    this.cssHeight = height;
    this.dpr = dpr;

    // Fit WORLD_WIDTH x WORLD_HEIGHT inside canvas while preserving exact aspect ratio
    const scaleX = width / WORLD_WIDTH;
    const scaleY = height / WORLD_HEIGHT;
    this.scale = Math.min(scaleX, scaleY);
    this.offsetX = (width - WORLD_WIDTH * this.scale) * 0.5;
    this.offsetY = (height - WORLD_HEIGHT * this.scale) * 0.5;
  }

  public clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const rw = Math.round(rect.width);
      const rh = Math.round(rect.height);
      if (Math.abs(rw - this.cssWidth) > 1 || Math.abs(rh - this.cssHeight) > 1) {
        this.resize();
      }
    }
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    return {
      x: (localX - this.offsetX) / this.scale,
      y: (localY - this.offsetY) / this.scale,
    };
  }

  public handleEvent(ev: GameEvent): void {
    this.particles.handleEvent(ev);
  }

  public resetEffects(): void {
    this.particles.clear();
  }

  public render(state: Readonly<GameState>, dt: number): void {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    this.time += safeDt;
    this.particles.update(safeDt);

    // Ensure backing store stays crisp if CSS layout resized
    const rect = this.canvas.getBoundingClientRect();
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      (Math.abs(Math.round(rect.width) - this.cssWidth) > 1 ||
        Math.abs(Math.round(rect.height) - this.cssHeight) > 1)
    ) {
      this.resize();
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Fill letterbox / outer backdrop cleanly with playfield navy
    ctx.fillStyle = PLAYFIELD_THEME.bg;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    const shake = this.particles.getShakeOffset();
    ctx.translate(
      this.offsetX + shake.x * this.scale,
      this.offsetY + shake.y * this.scale
    );
    ctx.scale(this.scale, this.scale);

    // Clip to playfield world bounds
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.clip();

    // 1. Playfield background & subtle vignette
    this.drawBackground(ctx);

    // 2. Danger warning line if bricks approach bottom threshold
    this.drawDangerLine(ctx, state);

    // Smooth vertical descent offset during 'advancing' phase
    // When advancing, rows glide down smoothly from the previous row into their new row.
    // Engine advances brick.row at turn end or animates advanceProgress 0 -> 1:
    // If advanceProgress is in (0, 1), smoothly ease into final row position.
    const advanceOffsetY = this.computeAdvanceOffset(state);

    // 3. Bricks (2D flat or 3D extruded perspective)
    this.drawBricks(ctx, state.bricks, state.is3D, advanceOffsetY);

    // 4. Grid items (+1 orange orb, teal scatter orb, laser orbs)
    this.drawItems(ctx, state.items, state.is3D, advanceOffsetY);

    // 5. Active laser beams (Screenshot 4 blazing emerald-white beams)
    if (state.lasers.length > 0) {
      this.drawLasers(ctx, state.lasers);
    }

    // 6. Aim preview dotted trajectory & orange bounce dots (Screenshot 2)
    if (state.phase === 'aiming' && state.aim && state.aim.valid) {
      this.drawAimPreview(ctx, state.aim);
    }

    // 7. Balls, trails & launch count indicator (Screenshots 1-4)
    this.drawBallsAndLauncher(ctx, state);

    // 8. Particle effects & floating popups
    this.particles.render(ctx);

    ctx.restore();
  }

  private computeAdvanceOffset(state: Readonly<GameState>): number {
    if (state.phase !== 'advancing') return 0;
    const p = clamp(state.advanceProgress, 0, 1);
    // Engine increments brick.row after advanceProgress reaches 1, so glide downward 0 -> +CELL_SIZE
    const eased = 1 - Math.pow(1 - p, 3);
    return eased * CELL_SIZE;
  }

  private drawBackground(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = PLAYFIELD_THEME.bg;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Ultra-subtle radial ambient vignette so the playfield feels deep yet faithful to #111622
    const vig = ctx.createRadialGradient(
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.44,
      WORLD_WIDTH * 0.18,
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.5,
      WORLD_HEIGHT * 0.72
    );
    vig.addColorStop(0, 'rgba(34, 46, 72, 0.14)');
    vig.addColorStop(0.65, 'rgba(17, 22, 34, 0)');
    vig.addColorStop(1, PLAYFIELD_THEME.bgVignette);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Subtle hairline top separator under HUD
    ctx.fillStyle = PLAYFIELD_THEME.topEdgeLine;
    ctx.fillRect(0, 0, WORLD_WIDTH, 1);
  }

  private drawDangerLine(ctx: CanvasRenderingContext2D, state: Readonly<GameState>): void {
    let maxRow = -1;
    for (let i = 0; i < state.bricks.length; i++) {
      if (state.bricks[i].row > maxRow) {
        maxRow = state.bricks[i].row;
      }
    }
    if (maxRow < 10) return;

    const critical = maxRow >= 11;
    const dangerY = cellToY(GRID_ROWS - 1); // Row 12 threshold
    const pulse = 0.55 + 0.45 * Math.sin(this.time * (critical ? 7.5 : 4.2));
    const intensity = critical ? 0.5 + pulse * 0.45 : 0.22 + pulse * 0.28;

    ctx.save();

    // Soft red danger glow band rising above the threshold
    const glowHeight = critical ? 42 : 26;
    const grad = ctx.createLinearGradient(0, dangerY - glowHeight, 0, dangerY + 4);
    grad.addColorStop(0, 'rgba(255, 59, 82, 0)');
    grad.addColorStop(1, `rgba(255, 59, 82, ${(intensity * 0.34).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, dangerY - glowHeight, WORLD_WIDTH, glowHeight + 4);

    // Dashed pulsing red warning line
    ctx.strokeStyle = `rgba(255, 68, 92, ${intensity.toFixed(3)})`;
    ctx.lineWidth = critical ? 2 : 1.5;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -this.time * (critical ? 36 : 18);
    ctx.beginPath();
    ctx.moveTo(0, dangerY);
    ctx.lineTo(WORLD_WIDTH, dangerY);
    ctx.stroke();

    ctx.restore();
  }

  private drawBricks(
    ctx: CanvasRenderingContext2D,
    bricks: readonly Brick[],
    is3D: boolean,
    advanceOffsetY: number
  ): void {
    if (bricks.length === 0) return;

    // In 3D mode, render top-to-bottom, left-to-right for clean depth layering
    if (is3D) {
      const sorted = [...bricks].sort((a, b) => a.row - b.row || a.col - b.col);
      for (let i = 0; i < sorted.length; i++) {
        this.drawBrick3D(ctx, sorted[i], advanceOffsetY);
      }
    } else {
      for (let i = 0; i < bricks.length; i++) {
        this.drawBrick2D(ctx, bricks[i], advanceOffsetY);
      }
    }
  }

  private drawBrick2D(
    ctx: CanvasRenderingContext2D,
    brick: Brick,
    advanceOffsetY: number
  ): void {
    const x = cellToX(brick.col) + BRICK_INSET;
    const y = cellToY(brick.row) + BRICK_INSET + advanceOffsetY;
    const size = CELL_SIZE - BRICK_INSET * 2; // 38x38
    const palette = getBrickPalette(brick);

    ctx.save();

    if (brick.shape === 'rect') {
      // Main crisp slate square (matches Screenshots 1-4)
      ctx.fillStyle = palette.face;
      this.roundRectPath(ctx, x, y, size, size, 1.5);
      ctx.fill();

      // Subtle top edge highlight for crisp separation
      ctx.fillStyle = palette.topHighlight;
      ctx.fillRect(x + 1, y, size - 2, 1.25);

      // Subtle bottom shade hairline
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.fillRect(x + 1, y + size - 1.25, size - 2, 1.25);

      // Variant trim (armored steel border / gold frame)
      if (palette.trim) {
        ctx.strokeStyle = palette.trim;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 2.2, y + 2.2, size - 4.4, size - 4.4);
      }
    } else {
      const verts = this.getTriangleVertices(brick.shape, x, y, size);
      ctx.beginPath();
      ctx.moveTo(verts[0].x, verts[0].y);
      ctx.lineTo(verts[1].x, verts[1].y);
      ctx.lineTo(verts[2].x, verts[2].y);
      ctx.closePath();

      ctx.fillStyle = palette.face;
      ctx.fill();

      // Crisp inner highlight stroke along triangle
      ctx.strokeStyle = palette.trim ?? palette.topHighlight;
      ctx.lineWidth = palette.trim ? 1.5 : 1;
      ctx.stroke();
    }

    // Centered HP number
    this.drawBrickLabel(ctx, brick, x, y, size, palette.textColor, palette.textShadow);

    ctx.restore();
  }

  private drawBrick3D(
    ctx: CanvasRenderingContext2D,
    brick: Brick,
    advanceOffsetY: number
  ): void {
    const cellX = cellToX(brick.col) + BRICK_INSET;
    const cellY = cellToY(brick.row) + BRICK_INSET + advanceOffsetY;
    const outerSize = CELL_SIZE - BRICK_INSET * 2; // 38
    const d = DEPTH_3D; // 4.5px extruded 3D depth
    const faceSize = outerSize - d; // 33.5px front face + 4.5px bevel = 38px clean fit!
    const fx = cellX;
    const fy = cellY;
    const palette = getBrickPalette(brick);

    ctx.save();

    if (brick.shape === 'rect') {
      // Soft drop shadow cast onto playfield
      ctx.fillStyle = 'rgba(3, 6, 12, 0.42)';
      this.roundRectPath(ctx, fx + d + 1.5, fy + d + 2, faceSize, faceSize, 2);
      ctx.fill();

      // Right extruded 3D bevel wall
      ctx.beginPath();
      ctx.moveTo(fx + faceSize, fy);
      ctx.lineTo(fx + faceSize + d, fy + d);
      ctx.lineTo(fx + faceSize + d, fy + faceSize + d);
      ctx.lineTo(fx + faceSize, fy + faceSize);
      ctx.closePath();
      ctx.fillStyle = palette.sideWall;
      ctx.fill();

      // Bottom extruded 3D bevel wall (darker)
      ctx.beginPath();
      ctx.moveTo(fx, fy + faceSize);
      ctx.lineTo(fx + faceSize, fy + faceSize);
      ctx.lineTo(fx + faceSize + d, fy + faceSize + d);
      ctx.lineTo(fx + d, fy + faceSize + d);
      ctx.closePath();
      ctx.fillStyle = palette.bottomWall;
      ctx.fill();

      // Front 3D face with subtle top-left specular gradient
      const faceGrad = ctx.createLinearGradient(fx, fy, fx + faceSize, fy + faceSize);
      faceGrad.addColorStop(0, palette.faceLight);
      faceGrad.addColorStop(0.55, palette.face);
      faceGrad.addColorStop(1, palette.faceDark);
      ctx.fillStyle = faceGrad;
      ctx.fillRect(fx, fy, faceSize, faceSize);

      // Crisp top & left specular highlight rim
      ctx.strokeStyle = palette.topHighlight;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(fx + 0.5, fy + faceSize);
      ctx.lineTo(fx + 0.5, fy + 0.5);
      ctx.lineTo(fx + faceSize, fy + 0.5);
      ctx.stroke();

      // Subtle diagonal glossy sheen on top-left corner
      const sheen = ctx.createLinearGradient(fx, fy, fx + faceSize * 0.65, fy + faceSize * 0.65);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(fx + 1, fy + 1, faceSize - 2, faceSize * 0.55);

      if (palette.trim) {
        ctx.strokeStyle = palette.trim;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(fx + 2, fy + 2, faceSize - 4, faceSize - 4);
      }

      this.drawBrickLabel(ctx, brick, fx, fy, faceSize, palette.textColor, palette.textShadow);
    } else {
      const frontVerts = this.getTriangleVertices(brick.shape, fx, fy, faceSize);
      const backVerts = frontVerts.map((v) => ({ x: v.x + d, y: v.y + d }));

      // Shadow
      ctx.beginPath();
      ctx.moveTo(backVerts[0].x + 1.5, backVerts[0].y + 2);
      ctx.lineTo(backVerts[1].x + 1.5, backVerts[1].y + 2);
      ctx.lineTo(backVerts[2].x + 1.5, backVerts[2].y + 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(3, 6, 12, 0.38)';
      ctx.fill();

      // Extrude all 3 edges connecting front to back (front face drawn on top cleanly hides back-facing walls)
      for (let i = 0; i < 3; i++) {
        const next = (i + 1) % 3;
        const a = frontVerts[i];
        const b = frontVerts[next];
        const a2 = backVerts[i];
        const b2 = backVerts[next];

        // Choose side vs bottom shading based on edge orientation
        const isMostlyHorizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.lineTo(a2.x, a2.y);
        ctx.closePath();
        ctx.fillStyle = isMostlyHorizontal ? palette.bottomWall : palette.sideWall;
        ctx.fill();
      }

      // Front triangle face with specular gradient
      const faceGrad = ctx.createLinearGradient(fx, fy, fx + faceSize, fy + faceSize);
      faceGrad.addColorStop(0, palette.faceLight);
      faceGrad.addColorStop(0.6, palette.face);
      faceGrad.addColorStop(1, palette.faceDark);

      ctx.beginPath();
      ctx.moveTo(frontVerts[0].x, frontVerts[0].y);
      ctx.lineTo(frontVerts[1].x, frontVerts[1].y);
      ctx.lineTo(frontVerts[2].x, frontVerts[2].y);
      ctx.closePath();
      ctx.fillStyle = faceGrad;
      ctx.fill();

      ctx.strokeStyle = palette.trim ?? palette.topHighlight;
      ctx.lineWidth = palette.trim ? 1.5 : 1.1;
      ctx.stroke();

      this.drawBrickLabel(ctx, brick, fx, fy, faceSize, palette.textColor, palette.textShadow);
    }

    ctx.restore();
  }

  private getTriangleVertices(
    shape: BrickShape,
    x: number,
    y: number,
    size: number
  ): [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }] {
    switch (shape) {
      case 'tri-tl':
        return [
          { x, y },
          { x: x + size, y },
          { x, y: y + size },
        ];
      case 'tri-tr':
        return [
          { x, y },
          { x: x + size, y },
          { x: x + size, y: y + size },
        ];
      case 'tri-bl':
        return [
          { x, y },
          { x: x + size, y: y + size },
          { x, y: y + size },
        ];
      case 'tri-br':
      default:
        return [
          { x: x + size, y },
          { x: x + size, y: y + size },
          { x, y: y + size },
        ];
    }
  }

  private drawBrickLabel(
    ctx: CanvasRenderingContext2D,
    brick: Brick,
    x: number,
    y: number,
    size: number,
    color: string,
    shadowColor: string
  ): void {
    const label = String(Math.max(0, Math.ceil(brick.hp)));
    const digits = label.length;
    const isTri = brick.shape !== 'rect';

    let fontSize: number;
    if (isTri) {
      fontSize = digits <= 2 ? 12.5 : digits === 3 ? 10.5 : 9;
    } else {
      const scaleFactor = size / 38;
      const baseSize = digits <= 2 ? 16 : digits === 3 ? 14 : 11.5;
      fontSize = Math.round(baseSize * scaleFactor * 10) / 10;
    }

    let cx = x + size * 0.5;
    let cy = y + size * 0.5 + 0.5;

    if (isTri) {
      // Visual centroid shifted gently toward the right-angle corner
      const verts = this.getTriangleVertices(brick.shape, x, y, size);
      cx = (verts[0].x + verts[1].x + verts[2].x) / 3;
      cy = (verts[0].y + verts[1].y + verts[2].y) / 3 + 0.5;
    }

    ctx.font = `600 ${fontSize}px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Crisp subtle shadow keeps numbers readable even during full ice-white hit flash
    ctx.fillStyle = shadowColor;
    ctx.fillText(label, cx, cy + 0.8);

    ctx.fillStyle = color;
    ctx.fillText(label, cx, cy);
  }

  private drawItems(
    ctx: CanvasRenderingContext2D,
    items: readonly GridItem[],
    is3D: boolean,
    advanceOffsetY: number
  ): void {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const pos = cellCenter(item.col, item.row);
      const cx = pos.x;
      const cy = pos.y + advanceOffsetY;
      const pulse = 1 + Math.sin(this.time * 4.2 + item.id * 1.1) * 0.045;
      const flashBoost = clamp(item.flash, 0, 1);

      switch (item.type) {
        case 'plus1':
          this.drawPlusOneOrb(ctx, cx, cy, pulse, flashBoost, is3D);
          break;
        case 'scatter':
          this.drawScatterOrb(ctx, cx, cy, pulse, flashBoost, is3D);
          break;
        case 'laser-h':
        case 'laser-v':
        case 'laser-x':
          this.drawLaserOrb(ctx, cx, cy, item.type, pulse, flashBoost, is3D);
          break;
      }
    }
  }

  private drawPlusOneOrb(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    pulse: number,
    flash: number,
    is3D: boolean
  ): void {
    const r = 11 * pulse;
    ctx.save();

    if (is3D) {
      // Soft ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy + 4, r * 0.95, r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm orange outer glow
    const glow = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r * 1.75);
    glow.addColorStop(0, PLAYFIELD_THEME.plusOneGlow);
    glow.addColorStop(1, 'rgba(240, 110, 20, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.75, 0, Math.PI * 2);
    ctx.fill();

    // Sphere / circle fill
    const fillGrad = ctx.createRadialGradient(
      cx - r * 0.28,
      cy - r * 0.3,
      r * 0.12,
      cx,
      cy,
      r
    );
    fillGrad.addColorStop(0, PLAYFIELD_THEME.plusOneHighlight);
    fillGrad.addColorStop(0.55, PLAYFIELD_THEME.plusOneFill);
    fillGrad.addColorStop(1, PLAYFIELD_THEME.plusOneEdge);

    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    if (is3D) {
      // Glossy 3D top-left specular sheen
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.3, cy - r * 0.34, r * 0.34, r * 0.2, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (flash > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(flash * 0.65).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp white "+1"
    ctx.font = `700 11.5px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('+1', cx - 0.3, cy + 0.5);

    ctx.restore();
  }

  private drawScatterOrb(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    pulse: number,
    flash: number,
    is3D: boolean
  ): void {
    const r = 11.8 * pulse;
    ctx.save();

    if (is3D) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy + 4, r * 0.96, r * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Luminous teal ambient glow
    const glow = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * 1.85);
    glow.addColorStop(0, PLAYFIELD_THEME.scatterGlow);
    glow.addColorStop(1, 'rgba(21, 132, 126, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.85, 0, Math.PI * 2);
    ctx.fill();

    // Teal body
    const bodyGrad = ctx.createRadialGradient(
      cx - r * 0.25,
      cy - r * 0.28,
      r * 0.1,
      cx,
      cy,
      r
    );
    bodyGrad.addColorStop(0, '#22aca3');
    bodyGrad.addColorStop(0.65, PLAYFIELD_THEME.scatterFill);
    bodyGrad.addColorStop(1, PLAYFIELD_THEME.scatterDark);

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp cyan rim
    ctx.strokeStyle = PLAYFIELD_THEME.scatterRim;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    if (is3D) {
      ctx.fillStyle = 'rgba(220, 255, 250, 0.26)';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.28, cy - r * 0.36, r * 0.34, r * 0.18, -0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3 crisp light lime-green upward diverging arrows (matches Screenshots 1 & 3!)
    const originX = cx;
    const originY = cy + r * 0.42;
    const angles = [-Math.PI / 2, -Math.PI / 2 - 0.72, -Math.PI / 2 + 0.72];
    const lengths = [r * 1.08, r * 0.96, r * 0.96];

    ctx.strokeStyle = PLAYFIELD_THEME.scatterArrow;
    ctx.fillStyle = PLAYFIELD_THEME.scatterArrow;
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const len = lengths[i];
      const tipX = originX + Math.cos(a) * len;
      const tipY = originY + Math.sin(a) * len;

      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Tiny crisp arrowhead
      const headLen = 3.6;
      const spread = 0.58;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - Math.cos(a - spread) * headLen, tipY - Math.sin(a - spread) * headLen);
      ctx.lineTo(tipX - Math.cos(a + spread) * headLen, tipY - Math.sin(a + spread) * headLen);
      ctx.closePath();
      ctx.fill();
    }

    if (flash > 0.01) {
      ctx.fillStyle = `rgba(210, 255, 235, ${(flash * 0.65).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.08, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawLaserOrb(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    type: 'laser-h' | 'laser-v' | 'laser-x',
    pulse: number,
    flash: number,
    is3D: boolean
  ): void {
    const r = 11.8 * pulse;
    ctx.save();

    if (is3D) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy + 4, r * 0.96, r * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright green-teal halo (matches Screenshot 4 glowing teal laser orb!)
    const glowR = r * (1.9 + flash * 0.9);
    const glow = ctx.createRadialGradient(cx, cy, r * 0.35, cx, cy, glowR);
    glow.addColorStop(0, flash > 0.1 ? 'rgba(110, 255, 168, 0.85)' : PLAYFIELD_THEME.laserOrbGlow);
    glow.addColorStop(1, 'rgba(29, 233, 130, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Teal orb sphere
    const bodyGrad = ctx.createRadialGradient(
      cx - r * 0.25,
      cy - r * 0.25,
      r * 0.1,
      cx,
      cy,
      r
    );
    bodyGrad.addColorStop(0, '#3be0c7');
    bodyGrad.addColorStop(0.6, PLAYFIELD_THEME.laserOrbFill);
    bodyGrad.addColorStop(1, PLAYFIELD_THEME.laserOrbDark);

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = PLAYFIELD_THEME.laserOrbRim;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (is3D) {
      ctx.fillStyle = 'rgba(230, 255, 248, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.28, cy - r * 0.34, r * 0.34, r * 0.18, -0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp bright directional laser chevrons + center dot
    ctx.strokeStyle = '#e8fff5';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Center core dot
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    ctx.fill();

    const drawH = type === 'laser-h' || type === 'laser-x';
    const drawV = type === 'laser-v' || type === 'laser-x';
    const chev = type === 'laser-x' ? 3.2 : 3.8;
    const dist = type === 'laser-x' ? 6.6 : 6.4;

    if (drawH) {
      // Left chevron
      ctx.beginPath();
      ctx.moveTo(cx - dist + chev * 0.75, cy - chev * 0.85);
      ctx.lineTo(cx - dist, cy);
      ctx.lineTo(cx - dist + chev * 0.75, cy + chev * 0.85);
      ctx.stroke();

      // Right chevron
      ctx.beginPath();
      ctx.moveTo(cx + dist - chev * 0.75, cy - chev * 0.85);
      ctx.lineTo(cx + dist, cy);
      ctx.lineTo(cx + dist - chev * 0.75, cy + chev * 0.85);
      ctx.stroke();
    }

    if (drawV) {
      // Up chevron
      ctx.beginPath();
      ctx.moveTo(cx - chev * 0.85, cy - dist + chev * 0.75);
      ctx.lineTo(cx, cy - dist);
      ctx.lineTo(cx + chev * 0.85, cy - dist + chev * 0.75);
      ctx.stroke();

      // Down chevron
      ctx.beginPath();
      ctx.moveTo(cx - chev * 0.85, cy + dist - chev * 0.75);
      ctx.lineTo(cx, cy + dist);
      ctx.lineTo(cx + chev * 0.85, cy + dist - chev * 0.75);
      ctx.stroke();
    }

    if (flash > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(flash * 0.72).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawLasers(ctx: CanvasRenderingContext2D, lasers: readonly LaserEffect[]): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < lasers.length; i++) {
      const laser = lasers[i];
      const ratio = clamp(laser.life / Math.max(0.001, laser.maxLife), 0, 1);
      // Punch in immediately, hold blazing bright, then taper out smoothly
      const intensity = Math.pow(ratio, 0.6);
      const thicknessScale = 0.55 + 0.65 * Math.sin(ratio * Math.PI * 0.75);

      const drawH = laser.orientation === 'h' || laser.orientation === 'x';
      const drawV = laser.orientation === 'v' || laser.orientation === 'x';

      if (drawH) {
        this.drawLaserBeamSegment(ctx, 0, laser.y, WORLD_WIDTH, laser.y, intensity, thicknessScale);
      }
      if (drawV) {
        this.drawLaserBeamSegment(ctx, laser.x, 0, laser.x, LAUNCH_Y, intensity, thicknessScale);
      }

      // Blazing source / intersection flare
      const flareR = 26 * thicknessScale;
      const flare = ctx.createRadialGradient(laser.x, laser.y, 1, laser.x, laser.y, flareR);
      flare.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * intensity).toFixed(3)})`);
      flare.addColorStop(0.35, `rgba(110, 255, 168, ${(0.72 * intensity).toFixed(3)})`);
      flare.addColorStop(1, 'rgba(29, 233, 130, 0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(laser.x, laser.y, flareR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawLaserBeamSegment(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    intensity: number,
    thicknessScale: number
  ): void {
    ctx.lineCap = 'butt';

    // Layer 1: wide outer emerald bloom
    ctx.globalAlpha = 0.28 * intensity;
    ctx.strokeStyle = PLAYFIELD_THEME.laserOuter;
    ctx.lineWidth = 22 * thicknessScale;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Layer 2: vibrant green glow
    ctx.globalAlpha = 0.62 * intensity;
    ctx.strokeStyle = PLAYFIELD_THEME.laserOuter;
    ctx.lineWidth = 11.5 * thicknessScale;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Layer 3: bright mint inner halo
    ctx.globalAlpha = 0.88 * intensity;
    ctx.strokeStyle = PLAYFIELD_THEME.laserMid;
    ctx.lineWidth = 6 * thicknessScale;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Layer 4: pure blazing white razor core (exact match to Screenshot 4!)
    ctx.globalAlpha = Math.min(1, intensity * 1.15);
    ctx.strokeStyle = PLAYFIELD_THEME.laserCore;
    ctx.lineWidth = 2.6 * thicknessScale;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  private drawAimPreview(ctx: CanvasRenderingContext2D, aim: AimPreview): void {
    const pts = aim.points;
    if (pts.length < 2) return;

    const spacing = 16;
    const dotRadius = 2.65;
    // Gentle forward march gives tactile responsiveness while keeping exact spacing
    const marchOffset = (this.time * 16) % spacing;

    ctx.save();

    let carry = spacing - marchOffset;
    let totalTraveled = 0;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 0.001) continue;

      const ux = dx / segLen;
      const uy = dy / segLen;

      let dist = carry;
      while (dist <= segLen) {
        const px = a.x + ux * dist;
        const py = a.y + uy * dist;
        const travel = totalTraveled + dist;

        // Skip dot if overlapping the launch ball itself
        if (travel > BALL_RADIUS + 6) {
          // Gentle subtle fade only on very long tail of bounce 2+
          const alpha = travel > 520 ? clamp(1 - (travel - 520) / 360, 0.35, 1) : 1;

          // Soft golden halo
          ctx.globalAlpha = alpha * 0.38;
          ctx.fillStyle = PLAYFIELD_THEME.aimDot;
          ctx.beginPath();
          ctx.arc(px, py, dotRadius * 2.0, 0, Math.PI * 2);
          ctx.fill();

          // Crisp golden-yellow dot (matches Screenshot 2!)
          ctx.globalAlpha = alpha;
          ctx.fillStyle = PLAYFIELD_THEME.aimDot;
          ctx.beginPath();
          ctx.arc(px, py, dotRadius, 0, Math.PI * 2);
          ctx.fill();

          // Tiny bright center highlight
          ctx.fillStyle = PLAYFIELD_THEME.aimDotInner;
          ctx.beginPath();
          ctx.arc(px - 0.5, py - 0.5, dotRadius * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }

        dist += spacing;
      }

      carry = dist - segLen;
      totalTraveled += segLen;
    }

    // Glowing orange-red contact dots at bounce points (matches Screenshot 2!)
    for (let i = 0; i < aim.bounces.length; i++) {
      const bp = aim.bounces[i];
      const pulse = 1 + Math.sin(this.time * 7 + i) * 0.08;

      ctx.globalAlpha = 1;
      const halo = ctx.createRadialGradient(bp.x, bp.y, 1, bp.x, bp.y, 10 * pulse);
      halo.addColorStop(0, PLAYFIELD_THEME.aimBounceOuter);
      halo.addColorStop(1, 'rgba(255, 78, 28, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, 10 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PLAYFIELD_THEME.aimBounceFill;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, 4.4 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PLAYFIELD_THEME.aimBounceCore;
      ctx.beginPath();
      ctx.arc(bp.x - 0.8, bp.y - 0.8, 1.9 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawBallsAndLauncher(ctx: CanvasRenderingContext2D, state: Readonly<GameState>): void {
    const skin = getBallSkin(state.skin);
    const sprite = this.getBallSprite(skin, state.is3D);

    // 1. Speed trails for flying balls
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      if (b.state !== 'flying' || b.trail.length === 0) continue;
      this.drawBallTrail(ctx, b, skin);
    }

    // 2. Active flying & returning balls
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      if (b.state === 'flying' || b.state === 'returning') {
        this.drawBallSpriteAt(ctx, sprite, b.x, b.y, state.is3D);
      }
    }

    // 3. Idle / queued anchor ball at launchX
    const showLaunchAnchor =
      state.phase === 'aiming' ||
      state.phase === 'advancing' ||
      state.phase === 'won' ||
      (state.phase === 'firing' && state.queuedBalls > 0);

    if (showLaunchAnchor) {
      this.drawBallSpriteAt(ctx, sprite, state.launchX, LAUNCH_Y, state.is3D);
    }

    // 4. First-landed anchor ball at nextLaunchX during firing
    if (
      state.phase === 'firing' &&
      state.nextLaunchX !== null &&
      Math.abs(state.nextLaunchX - state.launchX) > 2
    ) {
      this.drawBallSpriteAt(ctx, sprite, state.nextLaunchX, LAUNCH_Y, state.is3D);
    } else if (state.phase === 'firing' && state.nextLaunchX !== null && state.queuedBalls === 0) {
      this.drawBallSpriteAt(ctx, sprite, state.nextLaunchX, LAUNCH_Y, state.is3D);
    }

    // 5. Crisp white ball counter above launch ball (`x80`, `x87`, `x63`, `x106`)
    this.drawBallCountLabel(ctx, state);
  }

  private drawBallTrail(
    ctx: CanvasRenderingContext2D,
    ball: Ball,
    skin: BallSkin
  ): void {
    const len = ball.trail.length;
    const maxPts = Math.min(len, 5);
    const startIdx = len - maxPts;

    ctx.save();
    ctx.fillStyle = skin.trail;
    for (let i = startIdx; i < len; i++) {
      const pt = ball.trail[i];
      const t = (i - startIdx + 1) / (maxPts + 1);
      ctx.globalAlpha = t * 0.36;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, BALL_RADIUS * (0.42 + t * 0.44), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBallSpriteAt(
    ctx: CanvasRenderingContext2D,
    sprite: HTMLCanvasElement,
    x: number,
    y: number,
    is3D: boolean
  ): void {
    if (is3D) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 3.2, BALL_RADIUS * 0.92, BALL_RADIUS * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const drawRadius = BALL_RADIUS * 1.95; // Includes outer soft glow margin
    ctx.drawImage(sprite, x - drawRadius, y - drawRadius, drawRadius * 2, drawRadius * 2);
  }

  private drawBallCountLabel(ctx: CanvasRenderingContext2D, state: Readonly<GameState>): void {
    let countToShow = 0;
    let anchorX = state.launchX;
    let showExtraBadge = false;

    if (state.phase === 'firing') {
      if (state.queuedBalls > 0) {
        countToShow = state.queuedBalls;
        anchorX = state.launchX;
      } else {
        return;
      }
    } else if (state.phase === 'aiming' || state.phase === 'advancing') {
      countToShow = state.ballCount;
      anchorX = state.launchX;
      showExtraBadge = state.extraBallsNextTurn > 0;
    } else {
      return;
    }

    const label = `x${countToShow}`;
    const labelX = clamp(anchorX, 26, WORLD_WIDTH - (showExtraBadge ? 56 : 26));
    const labelY = LAUNCH_Y - 22;

    ctx.save();
    ctx.font = `500 16px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Subtle dark halo for crisp contrast over aim dots or bricks
    ctx.fillStyle = 'rgba(11, 15, 26, 0.65)';
    ctx.fillText(label, labelX, labelY + 1);

    ctx.fillStyle = PLAYFIELD_THEME.ballCountText;
    ctx.fillText(label, labelX, labelY);

    if (showExtraBadge) {
      const baseWidth = ctx.measureText(label).width;
      const extraText = `+${state.extraBallsNextTurn}`;
      ctx.font = `700 13px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = PLAYFIELD_THEME.extraBallsBadge;
      ctx.shadowColor = 'rgba(255, 216, 51, 0.5)';
      ctx.shadowBlur = 6;
      ctx.fillText(extraText, labelX + baseWidth * 0.5 + 5, labelY - 1);
    }

    ctx.restore();
  }

  private getBallSprite(skin: BallSkin, is3D: boolean): HTMLCanvasElement {
    const key: `${BallSkinId}-${'3d' | '2d'}` = `${skin.id}-${is3D ? '3d' : '2d'}`;
    const cached = this.ballSpriteCache.get(key);
    if (cached) return cached;

    const sprite = document.createElement('canvas');
    sprite.width = BALL_SPRITE_SIZE;
    sprite.height = BALL_SPRITE_SIZE;
    const sctx = sprite.getContext('2d');
    if (!sctx) return sprite;

    const c = BALL_SPRITE_SIZE * 0.5;
    // Matches drawRadius = BALL_RADIUS * 1.95 so ball core radius is c / 1.95
    const r = c / 1.95;

    // 1. Soft radial outer aura
    const glow = sctx.createRadialGradient(c, c, r * 0.65, c, c, c);
    glow.addColorStop(0, skin.glow);
    glow.addColorStop(0.55, skin.glow.replace(/[\d.]+\)$/, '0.18)'));
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = glow;
    sctx.beginPath();
    sctx.arc(c, c, c, 0, Math.PI * 2);
    sctx.fill();

    // 2. Main glowing sphere body
    const focalX = is3D ? c - r * 0.34 : c - r * 0.16;
    const focalY = is3D ? c - r * 0.36 : c - r * 0.18;
    const body = sctx.createRadialGradient(focalX, focalY, r * 0.08, c, c, r);
    body.addColorStop(0, skin.core);
    body.addColorStop(0.58, skin.mid);
    body.addColorStop(1, skin.edge);

    sctx.fillStyle = body;
    sctx.beginPath();
    sctx.arc(c, c, r, 0, Math.PI * 2);
    sctx.fill();

    // 3. Extra 3D glossy specular highlight + subtle rim bounce light
    if (is3D) {
      sctx.fillStyle = skin.specular;
      sctx.beginPath();
      sctx.ellipse(c - r * 0.32, c - r * 0.34, r * 0.28, r * 0.17, -0.55, 0, Math.PI * 2);
      sctx.fill();

      sctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      sctx.lineWidth = 1;
      sctx.beginPath();
      sctx.arc(c, c, r - 0.5, 0.25, Math.PI * 0.85);
      sctx.stroke();
    } else {
      // Subtle warm center hot-spot matching Screenshot 1-4 glowing orange spheres
      sctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      sctx.beginPath();
      sctx.arc(c - r * 0.2, c - r * 0.22, r * 0.26, 0, Math.PI * 2);
      sctx.fill();
    }

    this.ballSpriteCache.set(key, sprite);
    return sprite;
  }

  private roundRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}
