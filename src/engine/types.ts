export const GRID_COLS = 11;
export const GRID_ROWS = 13;
export const CELL_SIZE = 40;
export const WORLD_WIDTH = GRID_COLS * CELL_SIZE; // 440
export const TOP_MARGIN = 44;
export const BOTTOM_MARGIN = 26;
export const WORLD_HEIGHT = TOP_MARGIN + GRID_ROWS * CELL_SIZE + BOTTOM_MARGIN; // 590
export const LAUNCH_Y = WORLD_HEIGHT - 14; // 576
export const BALL_RADIUS = 6.5;
export const BASE_BALL_SPEED = 780;
export const LAUNCH_INTERVAL = 0.048;

export type BrickShape = 'rect' | 'tri-tl' | 'tri-tr' | 'tri-bl' | 'tri-br';

export type BrickVariant = 'slate' | 'armored' | 'gold';

export interface Brick {
  id: number;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  shape: BrickShape;
  hitFlash: number;
  variant: BrickVariant;
}

export type GridItemType = 'plus1' | 'scatter' | 'laser-h' | 'laser-v' | 'laser-x';

export interface GridItem {
  id: number;
  col: number;
  row: number;
  type: GridItemType;
  triggeredThisTurn: boolean;
  flash: number;
}

export type BallState = 'queued' | 'flying' | 'returning' | 'landed';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: BallState;
  launchDelay: number;
  trail: Vec2[];
}

export interface LaserEffect {
  id: number;
  orientation: 'h' | 'v' | 'x';
  x: number;
  y: number;
  row: number;
  col: number;
  life: number;
  maxLife: number;
}

export interface AimPreview {
  points: Vec2[];
  bounces: Vec2[];
  angle: number;
  valid: boolean;
}

export type GamePhase = 'aiming' | 'firing' | 'advancing' | 'won' | 'gameover';

export type GameMode = 'stage' | 'endless';

export type PowerUpType =
  | 'aim'
  | 'destroyRow'
  | 'extraBalls'
  | 'laserLine'
  | 'damageAll'
  | 'shuffle';

export type BallSkinId = 'classic' | 'cyan' | 'gold' | 'emerald' | 'ruby' | 'plasma';

export type GameEvent =
  | {
      type: 'brickHit';
      brickId: number;
      col: number;
      row: number;
      x: number;
      y: number;
      hp: number;
      maxHp: number;
      damage: number;
      combo: number;
      variant: BrickVariant;
    }
  | {
      type: 'brickBreak';
      brickId: number;
      col: number;
      row: number;
      x: number;
      y: number;
      maxHp: number;
      value: number;
      combo: number;
      variant: BrickVariant;
    }
  | {
      type: 'plusOne';
      itemId: number;
      x: number;
      y: number;
      value: number;
    }
  | {
      type: 'scatter';
      itemId: number;
      x: number;
      y: number;
    }
  | {
      type: 'laserFire';
      orientation: 'h' | 'v' | 'x';
      x: number;
      y: number;
      row: number;
      col: number;
    }
  | {
      type: 'wallBounce';
      x: number;
      y: number;
      wall: 'left' | 'right' | 'top';
    }
  | {
      type: 'turnEnd';
      turn: number;
      score: number;
      ballCount: number;
    }
  | {
      type: 'starEarned';
      stars: number;
      gemsAwarded: number;
      score: number;
    }
  | {
      type: 'powerUp';
      powerUp: PowerUpType;
      x: number;
      y: number;
      value?: number;
    }
  | {
      type: 'victory';
      stageIndex: number;
      score: number;
      stars: number;
      gemsAwarded: number;
    }
  | {
      type: 'gameOver';
      mode: GameMode;
      stageIndex: number;
      score: number;
      turn: number;
    };

export interface PowerUpInventory {
  extendedAim: boolean;
  extraBallsCount: number;
  laserLineCount: number;
  shuffleCount: number;
  destroyRowCost: number;
  damageAllCost: number;
  undoCost: number;
}

export interface StageMeta {
  index: number;
  name: string;
  startBalls: number;
  starThresholds: [number, number, number];
  description: string;
}

export interface GameState {
  mode: GameMode;
  stageIndex: number;
  stageName: string;
  phase: GamePhase;
  turn: number;
  score: number;
  highScore: number;
  starThresholds: [number, number, number];
  starsEarned: number;
  gems: number;
  ballCount: number;
  queuedBalls: number;
  extraBallsNextTurn: number;
  launchX: number;
  nextLaunchX: number | null;
  bricks: Brick[];
  items: GridItem[];
  balls: Ball[];
  lasers: LaserEffect[];
  aim: AimPreview | null;
  is3D: boolean;
  skin: BallSkinId;
  speedMultiplier: number;
  flightElapsed: number;
  combo: number;
  canUndo: boolean;
  inventory: PowerUpInventory;
  advanceProgress: number;
  stageStars: Record<number, number>;
}

export function cellToX(col: number): number {
  return col * CELL_SIZE;
}

export function cellToY(row: number): number {
  return TOP_MARGIN + row * CELL_SIZE;
}

export function cellCenter(col: number, row: number): Vec2 {
  return {
    x: col * CELL_SIZE + CELL_SIZE * 0.5,
    y: TOP_MARGIN + row * CELL_SIZE + CELL_SIZE * 0.5,
  };
}
