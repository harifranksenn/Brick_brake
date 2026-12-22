import {
  BALL_RADIUS,
  BASE_BALL_SPEED,
  CELL_SIZE,
  GRID_COLS,
  GRID_ROWS,
  LAUNCH_Y,
  TOP_MARGIN,
  WORLD_WIDTH,
  type Ball,
  type Brick,
  type BrickShape,
  type Vec2,
} from './types';

export const BRICK_PAD = 1;
export const MAX_SUBSTEP_DIST = BALL_RADIUS * 0.45;
export const MIN_VY_RATIO = 0.085;

export interface BrickBounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface CircleHit {
  nx: number;
  ny: number;
  penetration: number;
  contactX: number;
  contactY: number;
}

export interface BrickCollision {
  brick: Brick;
  hit: CircleHit;
}

export interface WallCollision {
  wall: 'left' | 'right' | 'top';
  x: number;
  y: number;
}

export interface SubstepOutcome {
  brickHits: BrickCollision[];
  wallHits: WallCollision[];
  landed: boolean;
}

export function getBrickBounds(col: number, row: number): BrickBounds {
  const x0 = col * CELL_SIZE + BRICK_PAD;
  const y0 = TOP_MARGIN + row * CELL_SIZE + BRICK_PAD;
  return {
    x0,
    y0,
    x1: (col + 1) * CELL_SIZE - BRICK_PAD,
    y1: TOP_MARGIN + (row + 1) * CELL_SIZE - BRICK_PAD,
  };
}

/**
 * Returns the 3 vertices of a triangular brick in counter-clockwise screen order
 * (with Y pointing down, outward edge normals are computed cleanly from winding).
 */
export function getTriangleVertices(
  col: number,
  row: number,
  shape: Exclude<BrickShape, 'rect'>,
): [Vec2, Vec2, Vec2] {
  const { x0, y0, x1, y1 } = getBrickBounds(col, row);
  switch (shape) {
    case 'tri-tl':
      // Right angle at top-left
      return [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x0, y: y1 },
      ];
    case 'tri-tr':
      // Right angle at top-right
      return [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
      ];
    case 'tri-bl':
      // Right angle at bottom-left
      return [
        { x: x0, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ];
    case 'tri-br':
      // Right angle at bottom-right
      return [
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ];
  }
}

export function collideCircleRect(
  cx: number,
  cy: number,
  r: number,
  bounds: BrickBounds,
): CircleHit | null {
  const { x0, y0, x1, y1 } = bounds;
  const qx = Math.max(x0, Math.min(cx, x1));
  const qy = Math.max(y0, Math.min(cy, y1));

  const dx = cx - qx;
  const dy = cy - qy;
  const distSq = dx * dx + dy * dy;

  if (distSq >= r * r) {
    return null;
  }

  if (distSq > 1e-10) {
    const dist = Math.sqrt(distSq);
    return {
      nx: dx / dist,
      ny: dy / dist,
      penetration: r - dist,
      contactX: qx,
      contactY: qy,
    };
  }

  // Circle center is inside the rectangle: push out via nearest edge
  const dLeft = cx - x0;
  const dRight = x1 - cx;
  const dTop = cy - y0;
  const dBottom = y1 - cy;
  const minD = Math.min(dLeft, dRight, dTop, dBottom);

  if (minD === dLeft) {
    return { nx: -1, ny: 0, penetration: r + dLeft, contactX: x0, contactY: cy };
  }
  if (minD === dRight) {
    return { nx: 1, ny: 0, penetration: r + dRight, contactX: x1, contactY: cy };
  }
  if (minD === dTop) {
    return { nx: 0, ny: -1, penetration: r + dTop, contactX: cx, contactY: y0 };
  }
  return { nx: 0, ny: 1, penetration: r + dBottom, contactX: cx, contactY: y1 };
}

function closestPointOnSegment(px: number, py: number, a: Vec2, b: Vec2): Vec2 {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-12) {
    return { x: a.x, y: a.y };
  }
  const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (py - a.y) * aby) / lenSq));
  return { x: a.x + abx * t, y: a.y + aby * t };
}

function pointInTriangle(px: number, py: number, a: Vec2, b: Vec2, c: Vec2): boolean {
  const d1 = (px - b.x) * (a.y - b.y) - (a.x - b.x) * (py - b.y);
  const d2 = (px - c.x) * (b.y - c.y) - (b.x - c.x) * (py - c.y);
  const d3 = (px - a.x) * (c.y - a.y) - (c.x - a.x) * (py - a.y);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

/**
 * Computes outward unit normal for edge a -> b given the third triangle vertex c.
 */
export function getTriangleEdgeOutwardNormal(a: Vec2, b: Vec2, opposite: Vec2): Vec2 {
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const len = Math.hypot(ex, ey) || 1;
  let nx = ey / len;
  let ny = -ex / len;
  // Ensure normal points away from the opposite vertex
  const toOppX = opposite.x - a.x;
  const toOppY = opposite.y - a.y;
  if (nx * toOppX + ny * toOppY > 0) {
    nx = -nx;
    ny = -ny;
  }
  return { x: nx, y: ny };
}

export function collideCircleTriangle(
  cx: number,
  cy: number,
  r: number,
  verts: [Vec2, Vec2, Vec2],
): CircleHit | null {
  const [a, b, c] = verts;
  const edges: Array<[Vec2, Vec2, Vec2]> = [
    [a, b, c],
    [b, c, a],
    [c, a, b],
  ];

  let bestDistSq = Infinity;
  let bestQ: Vec2 = a;
  let bestEdgeIdx = 0;

  for (let i = 0; i < 3; i++) {
    const [p1, p2] = edges[i];
    const q = closestPointOnSegment(cx, cy, p1, p2);
    const dx = cx - q.x;
    const dy = cy - q.y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestQ = q;
      bestEdgeIdx = i;
    }
  }

  const inside = pointInTriangle(cx, cy, a, b, c);
  const dist = Math.sqrt(bestDistSq);

  if (inside) {
    const [p1, p2, opp] = edges[bestEdgeIdx];
    const out = getTriangleEdgeOutwardNormal(p1, p2, opp);
    return {
      nx: out.x,
      ny: out.y,
      penetration: r + dist,
      contactX: bestQ.x,
      contactY: bestQ.y,
    };
  }

  if (dist >= r) {
    return null;
  }

  if (dist > 1e-6) {
    return {
      nx: (cx - bestQ.x) / dist,
      ny: (cy - bestQ.y) / dist,
      penetration: r - dist,
      contactX: bestQ.x,
      contactY: bestQ.y,
    };
  }

  const [p1, p2, opp] = edges[bestEdgeIdx];
  const out = getTriangleEdgeOutwardNormal(p1, p2, opp);
  return {
    nx: out.x,
    ny: out.y,
    penetration: r,
    contactX: bestQ.x,
    contactY: bestQ.y,
  };
}

export function collideCircleBrick(cx: number, cy: number, r: number, brick: Brick): CircleHit | null {
  if (brick.shape === 'rect') {
    return collideCircleRect(cx, cy, r, getBrickBounds(brick.col, brick.row));
  }
  const verts = getTriangleVertices(brick.col, brick.row, brick.shape);
  return collideCircleTriangle(cx, cy, r, verts);
}

/**
 * Enforces exact speed magnitude and prevents near-horizontal infinite loops.
 */
export function enforceMinVerticalVelocity(
  vx: number,
  vy: number,
  speed: number = BASE_BALL_SPEED,
): Vec2 {
  const mag = Math.hypot(vx, vy);
  if (mag < 1e-6) {
    return { x: 0, y: speed };
  }
  let ux = vx / mag;
  let uy = vy / mag;

  if (Math.abs(uy) < MIN_VY_RATIO) {
    // Prefer nudging downward slightly if nearly zero so balls can't hover forever
    const signY = uy < -1e-4 ? -1 : 1;
    uy = signY * MIN_VY_RATIO;
    const signX = ux < 0 ? -1 : 1;
    ux = signX * Math.sqrt(Math.max(0, 1 - uy * uy));
  }

  return { x: ux * speed, y: uy * speed };
}

/**
 * Builds an O(1) lookup spatial grid of living bricks.
 */
export function buildBrickGrid(bricks: readonly Brick[]): Array<Brick | null> {
  const grid = new Array<Brick | null>(GRID_COLS * GRID_ROWS).fill(null);
  for (let i = 0; i < bricks.length; i++) {
    const b = bricks[i];
    if (b.hp > 0 && b.col >= 0 && b.col < GRID_COLS && b.row >= 0 && b.row < GRID_ROWS) {
      grid[b.row * GRID_COLS + b.col] = b;
    }
  }
  return grid;
}

/**
 * Advances a single flying ball by a safe substep dt (distance <= MAX_SUBSTEP_DIST).
 * Resolves wall and brick collisions cleanly without corner snagging.
 */
export function stepBallSubstep(
  ball: Ball,
  subDt: number,
  brickGrid: Array<Brick | null>,
  speed: number = BASE_BALL_SPEED,
): SubstepOutcome {
  const outcome: SubstepOutcome = {
    brickHits: [],
    wallHits: [],
    landed: false,
  };

  ball.x += ball.vx * subDt;
  ball.y += ball.vy * subDt;

  // 1. World wall collisions
  let bouncedWall = false;
  if (ball.x - BALL_RADIUS < 0) {
    ball.x = BALL_RADIUS;
    if (ball.vx < 0) {
      ball.vx = -ball.vx;
      bouncedWall = true;
      outcome.wallHits.push({ wall: 'left', x: 0, y: ball.y });
    }
  } else if (ball.x + BALL_RADIUS > WORLD_WIDTH) {
    ball.x = WORLD_WIDTH - BALL_RADIUS;
    if (ball.vx > 0) {
      ball.vx = -ball.vx;
      bouncedWall = true;
      outcome.wallHits.push({ wall: 'right', x: WORLD_WIDTH, y: ball.y });
    }
  }

  if (ball.y - BALL_RADIUS < 0) {
    ball.y = BALL_RADIUS;
    if (ball.vy < 0) {
      ball.vy = -ball.vy;
      bouncedWall = true;
      outcome.wallHits.push({ wall: 'top', x: ball.x, y: 0 });
    }
  }

  if (bouncedWall) {
    const fixed = enforceMinVerticalVelocity(ball.vx, ball.vy, speed);
    ball.vx = fixed.x;
    ball.vy = fixed.y;
  }

  // 2. Floor landing check
  if (ball.y >= LAUNCH_Y && ball.vy > 0) {
    ball.y = LAUNCH_Y;
    ball.x = Math.max(BALL_RADIUS + 4, Math.min(WORLD_WIDTH - BALL_RADIUS - 4, ball.x));
    outcome.landed = true;
    return outcome;
  }

  // 3. Nearby brick collisions via spatial grid
  const centerCol = Math.floor(ball.x / CELL_SIZE);
  const centerRow = Math.floor((ball.y - TOP_MARGIN) / CELL_SIZE);
  const minCol = Math.max(0, centerCol - 1);
  const maxCol = Math.min(GRID_COLS - 1, centerCol + 1);
  const minRow = Math.max(0, centerRow - 1);
  const maxRow = Math.min(GRID_ROWS - 1, centerRow + 1);

  const collisions: BrickCollision[] = [];
  for (let row = minRow; row <= maxRow; row++) {
    const rowOffset = row * GRID_COLS;
    for (let col = minCol; col <= maxCol; col++) {
      const brick = brickGrid[rowOffset + col];
      if (!brick || brick.hp <= 0) {
        continue;
      }
      const hit = collideCircleBrick(ball.x, ball.y, BALL_RADIUS, brick);
      if (hit) {
        collisions.push({ brick, hit });
      }
    }
  }

  if (collisions.length > 0) {
    // Sort deepest penetration first
    collisions.sort((a, b) => b.hit.penetration - a.hit.penetration);

    // Combine normals weighted by penetration to eliminate seam snagging
    let sumNx = 0;
    let sumNy = 0;
    let maxPen = 0;
    for (let i = 0; i < collisions.length; i++) {
      const h = collisions[i].hit;
      const w = Math.max(0.05, h.penetration);
      sumNx += h.nx * w;
      sumNy += h.ny * w;
      if (h.penetration > maxPen) {
        maxPen = h.penetration;
      }
    }

    const nLen = Math.hypot(sumNx, sumNy);
    const nx = nLen > 1e-6 ? sumNx / nLen : collisions[0].hit.nx;
    const ny = nLen > 1e-6 ? sumNy / nLen : collisions[0].hit.ny;

    // Push ball out of penetration
    ball.x += nx * (maxPen + 0.02);
    ball.y += ny * (maxPen + 0.02);

    // Keep inside world bounds after pushout
    if (ball.x < BALL_RADIUS) ball.x = BALL_RADIUS;
    if (ball.x > WORLD_WIDTH - BALL_RADIUS) ball.x = WORLD_WIDTH - BALL_RADIUS;
    if (ball.y < BALL_RADIUS) ball.y = BALL_RADIUS;

    // Reflect velocity if moving toward the surface
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= 2 * vn * nx;
      ball.vy -= 2 * vn * ny;
      const fixed = enforceMinVerticalVelocity(ball.vx, ball.vy, speed);
      ball.vx = fixed.x;
      ball.vy = fixed.y;
    }

    // Always report the primary hit; also report a second hit if it's an L-corner (distinct normal)
    outcome.brickHits.push(collisions[0]);
    const n0 = collisions[0].hit;
    for (let i = 1; i < collisions.length; i++) {
      const ni = collisions[i].hit;
      const dot = n0.nx * ni.nx + n0.ny * ni.ny;
      if (dot < 0.35) {
        outcome.brickHits.push(collisions[i]);
        break;
      }
    }
  }

  return outcome;
}
