import { describe, expect, it } from 'vitest';
import { GameEngine } from '../gameState';
import { generateEndlessRow, STAGES } from '../levels';
import {
  buildBrickGrid,
  collideCircleBrick,
  enforceMinVerticalVelocity,
  getBrickBounds,
  MIN_VY_RATIO,
  stepBallSubstep,
} from '../physics';
import { computeAimPreview, MIN_AIM_ANGLE_RAD } from '../raycast';
import {
  BALL_RADIUS,
  BASE_BALL_SPEED,
  cellCenter,
  GRID_ROWS,
  LAUNCH_Y,
  WORLD_WIDTH,
  type Ball,
  type Brick,
  type GameEvent,
} from '../types';

function makeBrick(
  col: number,
  row: number,
  hp = 10,
  shape: Brick['shape'] = 'rect',
  id = 1,
): Brick {
  return {
    id,
    col,
    row,
    hp,
    maxHp: hp,
    shape,
    hitFlash: 0,
    variant: 'slate',
  };
}

function makeBall(x: number, y: number, vx: number, vy: number, id = 1): Ball {
  return {
    id,
    x,
    y,
    vx,
    vy,
    state: 'flying',
    launchDelay: 0,
    trail: [],
  };
}

describe('Physics collisions', () => {
  it('bounces cleanly off left, right, and top walls', () => {
    const emptyGrid = buildBrickGrid([]);

    // Left wall
    const leftBall = makeBall(BALL_RADIUS + 1, 200, -BASE_BALL_SPEED, -100);
    const leftOut = stepBallSubstep(leftBall, 0.01, emptyGrid);
    expect(leftOut.wallHits.some((w) => w.wall === 'left')).toBe(true);
    expect(leftBall.vx).toBeGreaterThan(0);
    expect(leftBall.x).toBeGreaterThanOrEqual(BALL_RADIUS);

    // Right wall
    const rightBall = makeBall(WORLD_WIDTH - BALL_RADIUS - 1, 200, BASE_BALL_SPEED, -100);
    const rightOut = stepBallSubstep(rightBall, 0.01, emptyGrid);
    expect(rightOut.wallHits.some((w) => w.wall === 'right')).toBe(true);
    expect(rightBall.vx).toBeLessThan(0);
    expect(rightBall.x).toBeLessThanOrEqual(WORLD_WIDTH - BALL_RADIUS);

    // Top wall
    const topBall = makeBall(200, BALL_RADIUS + 1, 120, -BASE_BALL_SPEED);
    const topOut = stepBallSubstep(topBall, 0.01, emptyGrid);
    expect(topOut.wallHits.some((w) => w.wall === 'top')).toBe(true);
    expect(topBall.vy).toBeGreaterThan(0);
    expect(topBall.y).toBeGreaterThanOrEqual(BALL_RADIUS);
  });

  it('reflects off rectangular brick bottom face and handles adjacent seam without snagging', () => {
    const b1 = makeBrick(4, 4, 20, 'rect', 1);
    const b2 = makeBrick(5, 4, 20, 'rect', 2);
    const grid = buildBrickGrid([b1, b2]);
    const bounds1 = getBrickBounds(4, 4);

    // Ball moving straight up right onto the seam between col 4 and col 5 (x = 5 * 40 = 200)
    const seamX = 5 * 40;
    const ball = makeBall(seamX, bounds1.y1 + BALL_RADIUS + 1, 0, -BASE_BALL_SPEED);
    const out = stepBallSubstep(ball, 0.003, grid);

    expect(out.brickHits.length).toBe(1);
    // Should reflect straight back downward with negligible horizontal drift
    expect(ball.vy).toBeGreaterThan(BASE_BALL_SPEED * 0.98);
    expect(Math.abs(ball.vx)).toBeLessThan(20);
  });

  it('reflects off 45-degree triangle brick hypotenuses accurately', () => {
    // tri-tl has hypotenuse facing bottom-right (+1, +1)/sqrt(2)
    // A ball moving straight up (0, -speed) hitting the hypotenuse should reflect right (+speed, ~0 -> nudged by MIN_VY)
    const triTL = makeBrick(5, 4, 15, 'tri-tl', 10);
    const gridTL = buildBrickGrid([triTL]);
    const c = cellCenter(5, 4);
    // Just below-right of the diagonal (which passes through center)
    const ball = makeBall(c.x + 4, c.y + 4, 0, -BASE_BALL_SPEED);
    const hit = collideCircleBrick(ball.x, ball.y, BALL_RADIUS, triTL);
    expect(hit).not.toBeNull();
    expect(hit!.nx).toBeGreaterThan(0.6);
    expect(hit!.ny).toBeGreaterThan(0.6);

    const out = stepBallSubstep(ball, 0.002, gridTL);
    expect(out.brickHits.length).toBe(1);
    expect(ball.vx).toBeGreaterThan(BASE_BALL_SPEED * 0.9);

    // tri-tr has hypotenuse facing bottom-left (-1, +1)/sqrt(2)
    const triTR = makeBrick(5, 4, 15, 'tri-tr', 11);
    const hitTR = collideCircleBrick(c.x - 4, c.y + 4, BALL_RADIUS, triTR);
    expect(hitTR).not.toBeNull();
    expect(hitTR!.nx).toBeLessThan(-0.6);
    expect(hitTR!.ny).toBeGreaterThan(0.6);

    // tri-bl has hypotenuse facing top-right (+1, -1)/sqrt(2)
    const triBL = makeBrick(5, 4, 15, 'tri-bl', 12);
    const hitBL = collideCircleBrick(c.x + 4, c.y - 4, BALL_RADIUS, triBL);
    expect(hitBL).not.toBeNull();
    expect(hitBL!.nx).toBeGreaterThan(0.6);
    expect(hitBL!.ny).toBeLessThan(-0.6);

    // tri-br has hypotenuse facing top-left (-1, -1)/sqrt(2)
    const triBR = makeBrick(5, 4, 15, 'tri-br', 13);
    const hitBR = collideCircleBrick(c.x - 4, c.y - 4, BALL_RADIUS, triBR);
    expect(hitBR).not.toBeNull();
    expect(hitBR!.nx).toBeLessThan(-0.6);
    expect(hitBR!.ny).toBeLessThan(-0.6);
  });

  it('enforces minimum vertical speed to prevent infinite horizontal bounce loops', () => {
    const fixed = enforceMinVerticalVelocity(BASE_BALL_SPEED, 0.5, BASE_BALL_SPEED);
    expect(Math.abs(fixed.y)).toBeGreaterThanOrEqual(BASE_BALL_SPEED * MIN_VY_RATIO - 1e-3);
    expect(Math.hypot(fixed.x, fixed.y)).toBeCloseTo(BASE_BALL_SPEED, 3);
  });

  it('does not tunnel through a brick at 3x speed', () => {
    const engine = new GameEngine(() => 0.5);
    engine.state.bricks = [makeBrick(5, 6, 50, 'rect', 1)];
    engine.state.items = [];
    engine.state.ballCount = 1;
    engine.state.launchX = cellCenter(5, 6).x;

    const brickCenter = cellCenter(5, 6);
    engine.updateAimFromPoint(brickCenter.x, brickCenter.y);
    expect(engine.fire()).toBe(true);
    engine.state.speedMultiplier = 3;

    let hitBrick = false;
    for (let i = 0; i < 60; i++) {
      const evs = engine.step(1 / 60);
      if (evs.some((e) => e.type === 'brickHit')) {
        hitBrick = true;
      }
      // Ball should never pass above the brick without hitting it
      for (const b of engine.state.balls) {
        if (!hitBrick) {
          expect(b.y).toBeGreaterThan(brickCenter.y);
        }
      }
    }
    expect(hitBrick).toBe(true);
    expect(engine.state.bricks[0].hp).toBeLessThan(50);
  });
});

describe('Raycast AimPreview', () => {
  it('computes 1 bounce in normal mode and 2 bounces in extended mode', () => {
    const bricks = [makeBrick(5, 2, 50, 'rect', 1)];
    const launchX = WORLD_WIDTH * 0.5;

    // Aim diagonally left so first bounce is left wall, second bounce is top wall or right wall
    const normal = computeAimPreview(launchX, 20, LAUNCH_Y - 140, bricks, false);
    expect(normal.valid).toBe(true);
    expect(normal.bounces.length).toBe(1);
    expect(normal.points.length).toBe(3);
    expect(normal.bounces[0].x).toBeCloseTo(BALL_RADIUS, 1);

    const extended = computeAimPreview(launchX, 20, LAUNCH_Y - 140, bricks, true);
    expect(extended.valid).toBe(true);
    expect(extended.bounces.length).toBe(2);
    expect(extended.points.length).toBe(4);
  });

  it('clamps shallow angles to ~8 degrees above horizontal and cancels below launch line', () => {
    const shallowRight = computeAimPreview(220, 420, LAUNCH_Y - 1, [], true);
    expect(shallowRight.valid).toBe(true);
    expect(shallowRight.angle).toBeCloseTo(-MIN_AIM_ANGLE_RAD, 4);

    const shallowLeft = computeAimPreview(220, 10, LAUNCH_Y - 1, [], true);
    expect(shallowLeft.valid).toBe(true);
    expect(shallowLeft.angle).toBeCloseTo(-(Math.PI - MIN_AIM_ANGLE_RAD), 4);

    const cancelled = computeAimPreview(220, 220, LAUNCH_Y + 30, [], true);
    expect(cancelled.valid).toBe(false);
    expect(cancelled.points.length).toBe(0);
  });

  it('hits triangular brick hypotenuse accurately in raycast', () => {
    const tri = makeBrick(5, 4, 20, 'tri-tl', 1);
    const c = cellCenter(5, 4);
    const preview = computeAimPreview(c.x + 4, c.x + 4, c.y, [tri], false);
    expect(preview.valid).toBe(true);
    expect(preview.bounces.length).toBe(1);
    // After reflecting off tri-tl hypotenuse from below, tail should head rightward
    const pBounce = preview.points[1];
    const pTail = preview.points[2];
    expect(pTail.x).toBeGreaterThan(pBounce.x + 50);
  });
});

describe('GameEngine gameplay mechanics', () => {
  it('loads 12 crafted stages and Stage 1 matches Screenshot 1 board', () => {
    const engine = new GameEngine(() => 0.5);
    expect(engine.getStages().length).toBe(12);
    expect(STAGES.length).toBe(12);

    expect(engine.state.stageIndex).toBe(0);
    expect(engine.state.ballCount).toBe(80);
    expect(engine.state.inventory.extendedAim).toBe(true);
    expect(engine.state.gems).toBe(500);
    // Row 0 col 0 is +1, row 0 col 1 is scatter, row 0 cols 2..10 are 99 HP bricks
    expect(engine.state.items.some((i) => i.col === 0 && i.row === 0 && i.type === 'plus1')).toBe(true);
    expect(engine.state.items.some((i) => i.col === 1 && i.row === 0 && i.type === 'scatter')).toBe(true);
    expect(engine.state.bricks.filter((b) => b.row === 0 && b.hp === 99).length).toBe(9);
  });

  it('launches balls, anchors nextLaunchX on first landing, and advances turn', () => {
    const engine = new GameEngine(() => 0.5);
    // Empty board with 1 distant brick so balls bounce off wall/ceiling and return cleanly
    engine.state.bricks = [makeBrick(10, 0, 999, 'rect', 1)];
    engine.state.items = [];
    engine.state.ballCount = 3;
    engine.state.launchX = 220;

    // Aim diagonally left so first landing X is different from 220
    engine.updateAimFromPoint(100, LAUNCH_Y - 180);
    expect(engine.fire()).toBe(true);
    expect(engine.state.phase).toBe('firing');
    expect(engine.state.balls.length).toBe(3);

    const allEvents: GameEvent[] = [];
    for (let i = 0; i < 400 && engine.state.phase !== 'aiming'; i++) {
      allEvents.push(...engine.step(1 / 60));
    }

    expect(engine.state.phase).toBe('aiming');
    expect(engine.state.turn).toBe(2);
    expect(engine.state.launchX).not.toBeCloseTo(220, 0);
    expect(engine.state.bricks[0].row).toBe(1);
    expect(allEvents.some((e) => e.type === 'turnEnd')).toBe(true);
  });

  it('collects +1 orb, triggers scatter deflection, and fires horizontal laser row damage', () => {
    const engine = new GameEngine(() => 0.5);
    // Set up a vertical column at col 5: +1 at row 8, laser-h at row 6 (with bricks on row 6), scatter at row 4
    engine.state.bricks = [
      makeBrick(2, 6, 50, 'rect', 101),
      makeBrick(8, 6, 50, 'rect', 102),
    ];
    engine.state.items = [
      { id: 201, col: 5, row: 8, type: 'plus1', triggeredThisTurn: false, flash: 0 },
      { id: 202, col: 5, row: 6, type: 'laser-h', triggeredThisTurn: false, flash: 0 },
      { id: 203, col: 5, row: 4, type: 'scatter', triggeredThisTurn: false, flash: 0 },
    ];
    engine.state.ballCount = 1;
    engine.state.launchX = cellCenter(5, 8).x;

    engine.updateAimFromPoint(engine.state.launchX, 100);
    expect(engine.fire()).toBe(true);

    const events: GameEvent[] = [];
    for (let i = 0; i < 120 && engine.state.phase === 'firing'; i++) {
      events.push(...engine.step(1 / 60));
    }

    expect(events.some((e) => e.type === 'plusOne')).toBe(true);
    expect(engine.state.ballCount).toBe(2);
    expect(events.some((e) => e.type === 'laserFire' && e.orientation === 'h')).toBe(true);
    expect(events.some((e) => e.type === 'scatter')).toBe(true);
    // Both row 6 bricks were damaged by the horizontal laser
    expect(engine.state.bricks[0].hp).toBeLessThan(50);
    expect(engine.state.bricks[1].hp).toBeLessThan(50);

    // Finish turn and verify triggered scatter/laser orbs are removed
    engine.recallBalls();
    for (let i = 0; i < 120 && engine.state.phase !== 'aiming'; i++) {
      engine.step(1 / 60);
    }
    expect(engine.state.phase).toBe('aiming');
    expect(engine.state.items.length).toBe(0);
  });

  it('auto speeds up after 6s and 12s and supports recallBalls', () => {
    const engine = new GameEngine(() => 0.5);
    engine.state.bricks = [makeBrick(0, 0, 500, 'rect', 1)];
    engine.state.items = [];
    engine.state.ballCount = 5;

    engine.updateAimFromPoint(220, 100);
    engine.fire();
    expect(engine.state.speedMultiplier).toBe(1);

    // Keep balls artificially flying to test flightElapsed speedup thresholds
    engine.state.flightElapsed = 5.99;
    engine.step(0.02);
    expect(engine.state.speedMultiplier).toBe(2);

    engine.state.flightElapsed = 11.99;
    engine.step(0.02);
    expect(engine.state.speedMultiplier).toBe(3);

    expect(engine.cycleSpeed()).toBe(1);
    expect(engine.cycleSpeed()).toBe(2);

    engine.recallBalls();
    expect(engine.state.queuedBalls).toBe(0);
    for (let i = 0; i < 120 && engine.state.phase !== 'aiming'; i++) {
      engine.step(1 / 60);
    }
    expect(engine.state.phase).toBe('aiming');
  });

  it('supports all 6 power-ups and enforces costs/inventory', () => {
    const engine = new GameEngine(() => 0.5);
    engine.state.gems = 500;

    // 1. aim toggle
    expect(engine.state.inventory.extendedAim).toBe(true);
    expect(engine.usePowerUp('aim')).toBe(true);
    expect(engine.state.inventory.extendedAim).toBe(false);
    expect(engine.usePowerUp('aim')).toBe(true);
    expect(engine.state.inventory.extendedAim).toBe(true);

    // 2. destroyRow (100 gems)
    const maxRowBefore = Math.max(...engine.state.bricks.map((b) => b.row));
    expect(engine.usePowerUp('destroyRow')).toBe(true);
    expect(engine.state.gems).toBe(400);
    expect(engine.state.bricks.some((b) => b.row === maxRowBefore)).toBe(false);

    // 3. extraBalls (+50 temporary balls next turn)
    const extraCountBefore = engine.state.inventory.extraBallsCount;
    expect(engine.usePowerUp('extraBalls')).toBe(true);
    expect(engine.state.inventory.extraBallsCount).toBe(extraCountBefore - 1);
    expect(engine.state.extraBallsNextTurn).toBe(50);

    // 4. laserLine (damages up to 3 lowest rows)
    const totalHpBeforeLaser = engine.state.bricks.reduce((sum, b) => sum + b.hp, 0);
    expect(engine.usePowerUp('laserLine')).toBe(true);
    expect(engine.state.inventory.laserLineCount).toBe(0);
    expect(engine.state.lasers.length).toBeGreaterThan(0);
    const totalHpAfterLaser = engine.state.bricks.reduce((sum, b) => sum + b.hp, 0);
    expect(totalHpAfterLaser).toBeLessThan(totalHpBeforeLaser);
    // Out of charges
    expect(engine.usePowerUp('laserLine')).toBe(false);

    // 5. damageAll (100 gems; may also earn a star milestone gem bonus from damage score)
    const gemsBeforeDamageAll = engine.state.gems;
    const totalHpBeforeAll = engine.state.bricks.reduce((sum, b) => sum + b.hp, 0);
    let starGemsFromDamageAll = 0;
    const unsubStar = engine.onEvent((ev) => {
      if (ev.type === 'starEarned') starGemsFromDamageAll += ev.gemsAwarded;
    });
    expect(engine.usePowerUp('damageAll')).toBe(true);
    unsubStar();
    expect(engine.state.gems).toBe(gemsBeforeDamageAll - 100 + starGemsFromDamageAll);
    const totalHpAfterAll = engine.state.bricks.reduce((sum, b) => sum + b.hp, 0);
    expect(totalHpAfterAll).toBeLessThan(totalHpBeforeAll);

    // 6. shuffle (destroys up to 4 random bricks)
    const countBeforeShuffle = engine.state.bricks.length;
    expect(engine.usePowerUp('shuffle')).toBe(true);
    expect(engine.state.bricks.length).toBe(countBeforeShuffle - 4);
  });

  it('supports undoTurn costing 200 gems and restoring full board snapshot', () => {
    const engine = new GameEngine(() => 0.5);
    engine.state.gems = 500;
    const origBricks = engine.state.bricks.length;
    const origScore = engine.state.score;
    const origTurn = engine.state.turn;
    const origLaunchX = engine.state.launchX;

    engine.updateAimFromPoint(100, 120);
    expect(engine.fire()).toBe(true);
    expect(engine.state.canUndo).toBe(true);

    // Step mid-flight so bricks get damaged and score increases
    for (let i = 0; i < 60; i++) {
      engine.step(1 / 60);
    }

    // Undo works even while firing (matches Screenshot 3 & 4 undo button!)
    expect(engine.undoTurn()).toBe(true);
    expect(engine.state.phase).toBe('aiming');
    expect(engine.state.gems).toBe(300);
    expect(engine.state.bricks.length).toBe(origBricks);
    expect(engine.state.score).toBe(origScore);
    expect(engine.state.turn).toBe(origTurn);
    expect(engine.state.launchX).toBe(origLaunchX);
    expect(engine.state.canUndo).toBe(false);
    // Cannot undo twice for same turn
    expect(engine.undoTurn()).toBe(false);
  });

  it('detects stage victory when all bricks are cleared', () => {
    const engine = new GameEngine(() => 0.5);
    const listened: GameEvent[] = [];
    engine.onEvent((e) => listened.push(e));

    engine.state.bricks = [makeBrick(5, 4, 1, 'rect', 1)];
    engine.state.items = [];
    engine.state.ballCount = 1;
    engine.state.launchX = cellCenter(5, 4).x;

    engine.updateAimFromPoint(engine.state.launchX, cellCenter(5, 4).y);
    engine.fire();

    for (let i = 0; i < 120 && engine.state.phase !== 'won'; i++) {
      engine.step(1 / 60);
    }

    expect(engine.state.phase).toBe('won');
    expect(engine.state.starsEarned).toBeGreaterThanOrEqual(1);
    expect(engine.state.stageStars[0]).toBeGreaterThanOrEqual(1);
    expect(listened.some((e) => e.type === 'victory')).toBe(true);
  });

  it('detects game over when a brick advances to row GRID_ROWS - 1', () => {
    const engine = new GameEngine(() => 0.5);
    // Put a brick at row 11 so advancing once moves it to row 12 (GRID_ROWS - 1)
    engine.state.bricks = [makeBrick(0, GRID_ROWS - 2, 999, 'rect', 1)];
    engine.state.items = [];
    engine.state.ballCount = 1;
    engine.state.launchX = 300;

    engine.updateAimFromPoint(300, 100);
    engine.fire();
    engine.recallBalls();

    const events: GameEvent[] = [];
    for (let i = 0; i < 120 && engine.state.phase !== 'gameover'; i++) {
      events.push(...engine.step(1 / 60));
    }

    expect(engine.state.phase).toBe('gameover');
    expect(events.some((e) => e.type === 'gameOver')).toBe(true);
  });

  it('runs endless mode and spawns scaling rows with guaranteed +1 orbs', () => {
    const engine = new GameEngine(() => 0.4);
    engine.startEndless();
    expect(engine.state.mode).toBe('endless');
    expect(engine.state.bricks.length).toBeGreaterThanOrEqual(4);
    expect(engine.state.items.some((i) => i.type === 'plus1')).toBe(true);

    let id = 1000;
    const row10 = generateEndlessRow(10, 25, () => id++, () => 0.3);
    expect(row10.items.some((i) => i.type === 'plus1')).toBe(true);
    expect(row10.bricks.length).toBeGreaterThanOrEqual(2);
    expect(row10.bricks.every((b) => b.row === 0 && b.hp >= 10)).toBe(true);
  });

  it('supports grantBonusBalls, setSkin, and toggle3D', () => {
    const engine = new GameEngine(() => 0.5);
    const before = engine.state.ballCount;
    engine.grantBonusBalls(10);
    expect(engine.state.ballCount).toBe(before + 10);

    engine.setSkin('plasma');
    expect(engine.state.skin).toBe('plasma');

    const prev3D = engine.state.is3D;
    engine.toggle3D();
    expect(engine.state.is3D).toBe(!prev3D);
  });
});
