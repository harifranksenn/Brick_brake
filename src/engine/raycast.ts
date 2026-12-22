import {
  getBrickBounds,
  getTriangleEdgeOutwardNormal,
  getTriangleVertices,
} from './physics';
import {
  BALL_RADIUS,
  LAUNCH_Y,
  WORLD_WIDTH,
  type AimPreview,
  type Brick,
  type Vec2,
} from './types';

export const MIN_AIM_ANGLE_RAD = (8 * Math.PI) / 180;
const NORMAL_TAIL_LENGTH = 115;
const EXTENDED_TAIL_LENGTH = 145;
const RAY_EPS = 1e-4;

interface RayHit {
  t: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
  isFloor?: boolean;
}

function intersectRayCircle(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  cx: number,
  cy: number,
  r: number,
  maxT: number,
): RayHit | null {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = fx * dx + fy * dy;
  // Only hit when moving toward the circle center
  if (b >= 0) {
    return null;
  }
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - c;
  if (disc < 0) {
    return null;
  }
  const t = -b - Math.sqrt(disc);
  if (t <= RAY_EPS || t >= maxT) {
    return null;
  }
  const hx = ox + dx * t;
  const hy = oy + dy * t;
  const nx = (hx - cx) / r;
  const ny = (hy - cy) / r;
  return { t, x: hx, y: hy, nx, ny };
}

function intersectRaySegment(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  nx: number,
  ny: number,
  maxT: number,
): RayHit | null {
  // Only collide with front-facing edge
  if (dx * nx + dy * ny >= -1e-6) {
    return null;
  }
  const sx = bx - ax;
  const sy = by - ay;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-9) {
    return null;
  }
  const qpx = ax - ox;
  const qpy = ay - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  if (t <= RAY_EPS || t >= maxT) {
    return null;
  }
  const u = (qpx * dy - qpy * dx) / denom;
  if (u < -1e-5 || u > 1 + 1e-5) {
    return null;
  }
  return {
    t,
    x: ox + dx * t,
    y: oy + dy * t,
    nx,
    ny,
  };
}

function sweepCircleBrick(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  r: number,
  brick: Brick,
  maxT: number,
): RayHit | null {
  let best: RayHit | null = null;
  let limit = maxT;

  const consider = (hit: RayHit | null) => {
    if (hit && hit.t < limit) {
      limit = hit.t;
      best = hit;
    }
  };

  if (brick.shape === 'rect') {
    const { x0, y0, x1, y1 } = getBrickBounds(brick.col, brick.row);
    // 4 Minkowski-offset flat edges
    consider(intersectRaySegment(ox, oy, dx, dy, x0 - r, y0, x0 - r, y1, -1, 0, limit));
    consider(intersectRaySegment(ox, oy, dx, dy, x1 + r, y0, x1 + r, y1, 1, 0, limit));
    consider(intersectRaySegment(ox, oy, dx, dy, x0, y0 - r, x1, y0 - r, 0, -1, limit));
    consider(intersectRaySegment(ox, oy, dx, dy, x0, y1 + r, x1, y1 + r, 0, 1, limit));
    // 4 corner circles
    consider(intersectRayCircle(ox, oy, dx, dy, x0, y0, r, limit));
    consider(intersectRayCircle(ox, oy, dx, dy, x1, y0, r, limit));
    consider(intersectRayCircle(ox, oy, dx, dy, x0, y1, r, limit));
    consider(intersectRayCircle(ox, oy, dx, dy, x1, y1, r, limit));
    return best;
  }

  const [a, b, c] = getTriangleVertices(brick.col, brick.row, brick.shape);
  const edges: Array<[Vec2, Vec2, Vec2]> = [
    [a, b, c],
    [b, c, a],
    [c, a, b],
  ];
  for (let i = 0; i < 3; i++) {
    const [p1, p2, opp] = edges[i];
    const n = getTriangleEdgeOutwardNormal(p1, p2, opp);
    consider(
      intersectRaySegment(
        ox,
        oy,
        dx,
        dy,
        p1.x + n.x * r,
        p1.y + n.y * r,
        p2.x + n.x * r,
        p2.y + n.y * r,
        n.x,
        n.y,
        limit,
      ),
    );
  }
  consider(intersectRayCircle(ox, oy, dx, dy, a.x, a.y, r, limit));
  consider(intersectRayCircle(ox, oy, dx, dy, b.x, b.y, r, limit));
  consider(intersectRayCircle(ox, oy, dx, dy, c.x, c.y, r, limit));

  return best;
}

function sweepCircleWorld(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  bricks: readonly Brick[],
  maxDist: number,
): RayHit | null {
  let best: RayHit | null = null;
  let limit = maxDist;

  // Left wall
  if (dx < -1e-6) {
    const t = (BALL_RADIUS - ox) / dx;
    if (t > RAY_EPS && t < limit) {
      limit = t;
      best = { t, x: BALL_RADIUS, y: oy + dy * t, nx: 1, ny: 0 };
    }
  }
  // Right wall
  if (dx > 1e-6) {
    const t = (WORLD_WIDTH - BALL_RADIUS - ox) / dx;
    if (t > RAY_EPS && t < limit) {
      limit = t;
      best = { t, x: WORLD_WIDTH - BALL_RADIUS, y: oy + dy * t, nx: -1, ny: 0 };
    }
  }
  // Top wall
  if (dy < -1e-6) {
    const t = (BALL_RADIUS - oy) / dy;
    if (t > RAY_EPS && t < limit) {
      limit = t;
      best = { t, x: ox + dx * t, y: BALL_RADIUS, nx: 0, ny: 1 };
    }
  }
  // Floor (stops ray)
  if (dy > 1e-6) {
    const t = (LAUNCH_Y - oy) / dy;
    if (t > RAY_EPS && t < limit) {
      limit = t;
      best = { t, x: ox + dx * t, y: LAUNCH_Y, nx: 0, ny: -1, isFloor: true };
    }
  }

  for (let i = 0; i < bricks.length; i++) {
    const brick = bricks[i];
    if (brick.hp <= 0) {
      continue;
    }
    const hit = sweepCircleBrick(ox, oy, dx, dy, BALL_RADIUS, brick, limit);
    if (hit && hit.t < limit) {
      limit = hit.t;
      best = hit;
    }
  }

  return best;
}

export function clampAimAngle(dx: number, dy: number): number {
  let angle = Math.atan2(dy, dx);
  // If pointing downward/flat, clamp to nearest valid side above horizontal
  if (angle >= 0) {
    angle = dx >= 0 ? -MIN_AIM_ANGLE_RAD : -(Math.PI - MIN_AIM_ANGLE_RAD);
  } else {
    const minRight = -MIN_AIM_ANGLE_RAD;
    const minLeft = -(Math.PI - MIN_AIM_ANGLE_RAD);
    if (angle > minRight) {
      angle = minRight;
    } else if (angle < minLeft) {
      angle = minLeft;
    }
  }
  return angle;
}

export function computeAimPreview(
  launchX: number,
  targetX: number,
  targetY: number,
  bricks: readonly Brick[],
  extendedAim: boolean,
): AimPreview {
  // Dragging noticeably below the launch line cancels the shot
  if (targetY >= LAUNCH_Y + 18) {
    return {
      points: [],
      bounces: [],
      angle: -Math.PI * 0.5,
      valid: false,
    };
  }

  const dxRaw = targetX - launchX;
  const dyRaw = targetY - LAUNCH_Y;
  if (Math.hypot(dxRaw, dyRaw) < 4) {
    return {
      points: [],
      bounces: [],
      angle: -Math.PI * 0.5,
      valid: false,
    };
  }

  const angle = clampAimAngle(dxRaw, dyRaw);
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  let ox = launchX;
  let oy = LAUNCH_Y;

  const points: Vec2[] = [{ x: ox, y: oy }];
  const bounces: Vec2[] = [];

  const fullBounces = extendedAim ? 2 : 1;
  const tailLength = extendedAim ? EXTENDED_TAIL_LENGTH : NORMAL_TAIL_LENGTH;

  let hitFloor = false;
  for (let b = 0; b < fullBounces; b++) {
    const hit = sweepCircleWorld(ox, oy, dx, dy, bricks, 2000);
    if (!hit) {
      points.push({ x: ox + dx * 600, y: oy + dy * 600 });
      hitFloor = true;
      break;
    }
    points.push({ x: hit.x, y: hit.y });
    if (hit.isFloor) {
      hitFloor = true;
      break;
    }
    bounces.push({ x: hit.x, y: hit.y });

    // Reflect direction
    const dot = dx * hit.nx + dy * hit.ny;
    dx -= 2 * dot * hit.nx;
    dy -= 2 * dot * hit.ny;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    // Slight nudge along normal so next sweep doesn't immediately re-hit
    ox = hit.x + hit.nx * 0.15;
    oy = hit.y + hit.ny * 0.15;
  }

  if (!hitFloor) {
    const tailHit = sweepCircleWorld(ox, oy, dx, dy, bricks, tailLength);
    if (tailHit) {
      points.push({ x: tailHit.x, y: tailHit.y });
    } else {
      points.push({ x: ox + dx * tailLength, y: oy + dy * tailLength });
    }
  }

  return {
    points,
    bounces,
    angle,
    valid: true,
  };
}
