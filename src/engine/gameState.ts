import { generateEndlessRow, getStageMetaList, instantiateStage } from './levels';
import {
  buildBrickGrid,
  enforceMinVerticalVelocity,
  MAX_SUBSTEP_DIST,
  stepBallSubstep,
} from './physics';
import { computeAimPreview } from './raycast';
import { loadPersistedData, savePersistedData } from './storage';
import {
  BALL_RADIUS,
  BASE_BALL_SPEED,
  cellCenter,
  GRID_ROWS,
  LAUNCH_INTERVAL,
  LAUNCH_Y,
  WORLD_WIDTH,
  type AimPreview,
  type Ball,
  type BallSkinId,
  type Brick,
  type GameEvent,
  type GameState,
  type GridItem,
  type PowerUpInventory,
  type PowerUpType,
  type StageMeta,
} from './types';

const ITEM_PICKUP_RADIUS = 12;
const ADVANCE_DURATION = 0.24;
const LASER_LIFE = 0.28;
const RETURN_SPEED = 1400;
const RECALL_SPEED = 1750;
const TRAIL_MAX_POINTS = 6;
const STAR_GEM_REWARDS = [25, 50, 75] as const;

interface UndoSnapshot {
  turn: number;
  score: number;
  starsEarned: number;
  ballCount: number;
  extraBallsNextTurn: number;
  launchX: number;
  bricks: Brick[];
  items: GridItem[];
}

export type GameEventListener = (event: GameEvent) => void;

function defaultInventory(): PowerUpInventory {
  return {
    extendedAim: true,
    extraBallsCount: 10,
    laserLineCount: 1,
    shuffleCount: 2,
    destroyRowCost: 100,
    damageAllCost: 100,
    undoCost: 200,
  };
}

export class GameEngine {
  public readonly state: GameState;
  private nextIdCounter = 1;
  private undoSnapshot: UndoSnapshot | null = null;
  private listeners: Set<GameEventListener> = new Set();
  private autoSpeedStage: 0 | 1 | 2 = 0;
  private recalling = false;
  // Tracks which items a given flying ball is currently overlapping so each pass triggers once
  private ballItemOverlap: Map<number, Set<number>> = new Map();
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
    const saved = loadPersistedData();

    this.state = {
      mode: 'stage',
      stageIndex: 0,
      stageName: '',
      phase: 'aiming',
      turn: 1,
      score: 0,
      highScore: saved.highScore,
      starThresholds: [3000, 12000, 24000],
      starsEarned: 0,
      gems: saved.gems,
      ballCount: 80,
      queuedBalls: 0,
      extraBallsNextTurn: 0,
      launchX: WORLD_WIDTH * 0.5,
      nextLaunchX: null,
      bricks: [],
      items: [],
      balls: [],
      lasers: [],
      aim: null,
      is3D: saved.is3D,
      skin: saved.skin,
      speedMultiplier: 1,
      flightElapsed: 0,
      combo: 0,
      canUndo: false,
      inventory: defaultInventory(),
      advanceProgress: 0,
      stageStars: { ...saved.stageStars },
    };

    this.loadStage(0);
  }

  private allocId = (): number => {
    return this.nextIdCounter++;
  };

  public getState(): GameState {
    return this.state;
  }

  public getStages(): StageMeta[] {
    return getStageMetaList();
  }

  public onEvent(listener: GameEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: GameEvent, buffer?: GameEvent[]): void {
    if (buffer) {
      buffer.push(event);
    }
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  private persist(): void {
    savePersistedData({
      highScore: this.state.highScore,
      gems: this.state.gems,
      stageStars: { ...this.state.stageStars },
      skin: this.state.skin,
      is3D: this.state.is3D,
    });
  }

  public loadStage(stageIndex: number): void {
    const { meta, bricks, items } = instantiateStage(stageIndex, this.allocId);
    const keepExtendedAim = this.state.inventory.extendedAim;

    this.state.mode = 'stage';
    this.state.stageIndex = meta.index;
    this.state.stageName = meta.name;
    this.state.phase = 'aiming';
    this.state.turn = 1;
    this.state.score = 0;
    this.state.starThresholds = [...meta.starThresholds] as [number, number, number];
    this.state.starsEarned = 0;
    this.state.ballCount = meta.startBalls;
    this.state.queuedBalls = 0;
    this.state.extraBallsNextTurn = 0;
    this.state.launchX = WORLD_WIDTH * 0.5;
    this.state.nextLaunchX = null;
    this.state.bricks = bricks;
    this.state.items = items;
    this.state.balls = [];
    this.state.lasers = [];
    this.state.aim = null;
    this.state.speedMultiplier = 1;
    this.state.flightElapsed = 0;
    this.state.combo = 0;
    this.state.canUndo = false;
    this.state.advanceProgress = 0;
    this.state.inventory = { ...defaultInventory(), extendedAim: keepExtendedAim };

    this.undoSnapshot = null;
    this.autoSpeedStage = 0;
    this.recalling = false;
    this.ballItemOverlap.clear();
  }

  public startEndless(): void {
    const keepExtendedAim = this.state.inventory.extendedAim;

    this.state.mode = 'endless';
    this.state.stageIndex = 0;
    this.state.stageName = 'Endless';
    this.state.phase = 'aiming';
    this.state.turn = 1;
    this.state.score = 0;
    this.state.starThresholds = [2500, 10000, 25000];
    this.state.starsEarned = 0;
    this.state.ballCount = 10;
    this.state.queuedBalls = 0;
    this.state.extraBallsNextTurn = 0;
    this.state.launchX = WORLD_WIDTH * 0.5;
    this.state.nextLaunchX = null;
    this.state.bricks = [];
    this.state.items = [];
    this.state.balls = [];
    this.state.lasers = [];
    this.state.aim = null;
    this.state.speedMultiplier = 1;
    this.state.flightElapsed = 0;
    this.state.combo = 0;
    this.state.canUndo = false;
    this.state.advanceProgress = 0;
    this.state.inventory = { ...defaultInventory(), extendedAim: keepExtendedAim };

    this.undoSnapshot = null;
    this.autoSpeedStage = 0;
    this.recalling = false;
    this.ballItemOverlap.clear();

    // Seed 2 initial rows so the board is immediately fun to aim at
    const row2 = generateEndlessRow(1, this.state.ballCount, this.allocId, this.rng);
    for (const br of row2.bricks) br.row = 1;
    for (const it of row2.items) it.row = 1;
    const row1 = generateEndlessRow(2, this.state.ballCount, this.allocId, this.rng);

    this.state.bricks.push(...row1.bricks, ...row2.bricks);
    this.state.items.push(...row1.items, ...row2.items);
  }

  public restart(): void {
    if (this.state.mode === 'endless') {
      this.startEndless();
    } else {
      this.loadStage(this.state.stageIndex);
    }
  }

  public updateAimFromPoint(worldX: number, worldY: number): AimPreview {
    if (this.state.phase !== 'aiming') {
      const invalid: AimPreview = {
        points: [],
        bounces: [],
        angle: -Math.PI * 0.5,
        valid: false,
      };
      this.state.aim = null;
      return invalid;
    }

    const preview = computeAimPreview(
      this.state.launchX,
      worldX,
      worldY,
      this.state.bricks,
      this.state.inventory.extendedAim,
    );
    this.state.aim = preview.valid ? preview : null;
    return preview;
  }

  public clearAim(): void {
    this.state.aim = null;
  }

  private captureUndoSnapshot(): void {
    this.undoSnapshot = {
      turn: this.state.turn,
      score: this.state.score,
      starsEarned: this.state.starsEarned,
      ballCount: this.state.ballCount,
      extraBallsNextTurn: this.state.extraBallsNextTurn,
      launchX: this.state.launchX,
      bricks: this.state.bricks.map((b) => ({ ...b })),
      items: this.state.items.map((it) => ({ ...it })),
    };
    this.state.canUndo = true;
  }

  public fire(): boolean {
    if (this.state.phase !== 'aiming' || !this.state.aim || !this.state.aim.valid) {
      return false;
    }

    this.captureUndoSnapshot();

    const angle = this.state.aim.angle;
    const vx = Math.cos(angle) * BASE_BALL_SPEED;
    const vy = Math.sin(angle) * BASE_BALL_SPEED;
    const totalBalls = Math.max(1, this.state.ballCount + this.state.extraBallsNextTurn);
    this.state.extraBallsNextTurn = 0;

    const balls: Ball[] = [];
    for (let i = 0; i < totalBalls; i++) {
      balls.push({
        id: this.allocId(),
        x: this.state.launchX,
        y: LAUNCH_Y,
        vx,
        vy,
        state: 'queued',
        launchDelay: i * LAUNCH_INTERVAL,
        trail: [],
      });
    }

    for (const item of this.state.items) {
      item.triggeredThisTurn = false;
      item.flash = 0;
    }

    this.state.balls = balls;
    this.state.queuedBalls = totalBalls;
    this.state.nextLaunchX = null;
    this.state.aim = null;
    this.state.phase = 'firing';
    this.state.flightElapsed = 0;
    this.state.speedMultiplier = 1;
    this.state.combo = 0;
    this.autoSpeedStage = 0;
    this.recalling = false;
    this.ballItemOverlap.clear();

    return true;
  }

  public recallBalls(): void {
    if (this.state.phase !== 'firing') {
      return;
    }
    this.recalling = true;
    const targetX = this.state.nextLaunchX ?? this.state.launchX;
    this.state.nextLaunchX = targetX;

    for (const ball of this.state.balls) {
      if (ball.state === 'queued') {
        ball.x = targetX;
        ball.y = LAUNCH_Y;
        ball.vx = 0;
        ball.vy = 0;
        ball.state = 'landed';
        ball.trail = [];
      } else if (ball.state === 'flying') {
        ball.state = 'returning';
        ball.vx = 0;
        ball.vy = 0;
      }
    }
    this.state.queuedBalls = 0;
  }

  public undoTurn(): boolean {
    if (
      !this.state.canUndo ||
      !this.undoSnapshot ||
      (this.state.phase !== 'aiming' && this.state.phase !== 'firing')
    ) {
      return false;
    }
    if (this.state.gems < this.state.inventory.undoCost) {
      return false;
    }

    this.state.gems -= this.state.inventory.undoCost;
    const snap = this.undoSnapshot;
    this.state.turn = snap.turn;
    this.state.score = snap.score;
    this.state.starsEarned = snap.starsEarned;
    this.state.ballCount = snap.ballCount;
    this.state.extraBallsNextTurn = snap.extraBallsNextTurn;
    this.state.launchX = snap.launchX;
    this.state.nextLaunchX = null;
    this.state.bricks = snap.bricks.map((b) => ({ ...b, hitFlash: 0 }));
    this.state.items = snap.items.map((it) => ({ ...it, triggeredThisTurn: false, flash: 0 }));
    this.state.balls = [];
    this.state.queuedBalls = 0;
    this.state.lasers = [];
    this.state.aim = null;
    this.state.phase = 'aiming';
    this.state.speedMultiplier = 1;
    this.state.flightElapsed = 0;
    this.state.combo = 0;
    this.state.advanceProgress = 0;
    this.state.canUndo = false;
    this.undoSnapshot = null;
    this.recalling = false;
    this.ballItemOverlap.clear();
    this.persist();

    return true;
  }

  public usePowerUp(type: PowerUpType): boolean {
    if (this.state.phase !== 'aiming') {
      return false;
    }
    const events: GameEvent[] = [];

    switch (type) {
      case 'aim': {
        this.state.inventory.extendedAim = !this.state.inventory.extendedAim;
        this.emit(
          {
            type: 'powerUp',
            powerUp: 'aim',
            x: this.state.launchX,
            y: LAUNCH_Y,
            value: this.state.inventory.extendedAim ? 1 : 0,
          },
          events,
        );
        return true;
      }

      case 'destroyRow': {
        if (this.state.gems < this.state.inventory.destroyRowCost || this.state.bricks.length === 0) {
          return false;
        }
        this.state.gems -= this.state.inventory.destroyRowCost;
        let maxRow = -1;
        for (const br of this.state.bricks) {
          if (br.row > maxRow) maxRow = br.row;
        }
        const targets = this.state.bricks.filter((br) => br.row === maxRow);
        for (const br of targets) {
          this.damageBrick(br, br.hp, events);
        }
        this.pruneDeadBricks();
        const center = cellCenter(5, Math.max(0, maxRow));
        this.emit({ type: 'powerUp', powerUp: 'destroyRow', x: center.x, y: center.y, value: targets.length }, events);
        this.checkStageVictory(events);
        this.persist();
        return true;
      }

      case 'extraBalls': {
        if (this.state.inventory.extraBallsCount <= 0) {
          return false;
        }
        this.state.inventory.extraBallsCount -= 1;
        this.state.extraBallsNextTurn += 50;
        this.emit(
          {
            type: 'powerUp',
            powerUp: 'extraBalls',
            x: this.state.launchX,
            y: LAUNCH_Y,
            value: 50,
          },
          events,
        );
        return true;
      }

      case 'laserLine': {
        if (this.state.inventory.laserLineCount <= 0 || this.state.bricks.length === 0) {
          return false;
        }
        this.state.inventory.laserLineCount -= 1;
        // Fire horizontal lasers across up to the 3 lowest occupied rows
        const rowSet = new Set<number>();
        for (const br of this.state.bricks) {
          rowSet.add(br.row);
        }
        const rows = Array.from(rowSet).sort((a, b) => b - a).slice(0, 3);
        for (const row of rows) {
          const c = cellCenter(5, row);
          this.spawnLaser('h', row, 5, c.x, c.y, 25, events);
        }
        this.pruneDeadBricks();
        const c0 = cellCenter(5, rows[0] ?? 0);
        this.emit({ type: 'powerUp', powerUp: 'laserLine', x: c0.x, y: c0.y, value: rows.length }, events);
        this.checkStageVictory(events);
        return true;
      }

      case 'damageAll': {
        if (this.state.gems < this.state.inventory.damageAllCost || this.state.bricks.length === 0) {
          return false;
        }
        this.state.gems -= this.state.inventory.damageAllCost;
        const snapshot = [...this.state.bricks];
        for (const br of snapshot) {
          const dmg = Math.max(15, Math.ceil(br.maxHp * 0.25));
          this.damageBrick(br, dmg, events);
        }
        this.pruneDeadBricks();
        this.emit(
          { type: 'powerUp', powerUp: 'damageAll', x: WORLD_WIDTH * 0.5, y: 240, value: snapshot.length },
          events,
        );
        this.checkStageVictory(events);
        this.persist();
        return true;
      }

      case 'shuffle': {
        if (this.state.inventory.shuffleCount <= 0 || this.state.bricks.length === 0) {
          return false;
        }
        this.state.inventory.shuffleCount -= 1;
        const pool = [...this.state.bricks];
        const picks: Brick[] = [];
        const count = Math.min(4, pool.length);
        for (let i = 0; i < count; i++) {
          const idx = Math.floor(this.rng() * pool.length);
          picks.push(pool.splice(idx, 1)[0]);
        }
        for (const br of picks) {
          this.damageBrick(br, br.hp, events);
        }
        this.pruneDeadBricks();
        this.emit(
          { type: 'powerUp', powerUp: 'shuffle', x: WORLD_WIDTH * 0.5, y: 260, value: picks.length },
          events,
        );
        this.checkStageVictory(events);
        return true;
      }
    }
  }

  public grantBonusBalls(count = 10): void {
    const safeCount = Math.max(1, Math.floor(count));
    this.state.ballCount += safeCount;
    this.emit({
      type: 'plusOne',
      itemId: 0,
      x: this.state.launchX,
      y: LAUNCH_Y,
      value: safeCount,
    });
  }

  public setSkin(skin: BallSkinId): void {
    this.state.skin = skin;
    this.persist();
  }

  public toggle3D(): void {
    this.state.is3D = !this.state.is3D;
    this.persist();
  }

  public cycleSpeed(): number {
    if (this.state.speedMultiplier < 2) {
      this.state.speedMultiplier = 2;
    } else if (this.state.speedMultiplier < 3) {
      this.state.speedMultiplier = 3;
    } else {
      this.state.speedMultiplier = 1;
    }
    return this.state.speedMultiplier;
  }

  private addScore(points: number, events: GameEvent[]): void {
    if (points <= 0) return;
    this.state.score += points;
    let changedPersist = false;

    if (this.state.score > this.state.highScore) {
      this.state.highScore = this.state.score;
      changedPersist = true;
    }

    while (
      this.state.starsEarned < 3 &&
      this.state.score >= this.state.starThresholds[this.state.starsEarned]
    ) {
      const reward = STAR_GEM_REWARDS[this.state.starsEarned];
      this.state.starsEarned += 1;
      this.state.gems += reward;
      changedPersist = true;
      this.emit(
        {
          type: 'starEarned',
          stars: this.state.starsEarned,
          gemsAwarded: reward,
          score: this.state.score,
        },
        events,
      );
    }

    if (changedPersist) {
      this.persist();
    }
  }

  private damageBrick(brick: Brick, amount: number, events: GameEvent[]): void {
    if (brick.hp <= 0 || amount <= 0) return;

    const applied = Math.min(brick.hp, amount);
    brick.hp -= applied;
    brick.hitFlash = 1;
    this.state.combo += 1;

    const center = cellCenter(brick.col, brick.row);
    const hitPoints = 10 + Math.min(this.state.combo, 40);
    this.addScore(hitPoints, events);

    this.emit(
      {
        type: 'brickHit',
        brickId: brick.id,
        col: brick.col,
        row: brick.row,
        x: center.x,
        y: center.y,
        hp: brick.hp,
        maxHp: brick.maxHp,
        damage: applied,
        combo: this.state.combo,
        variant: brick.variant,
      },
      events,
    );

    if (brick.hp <= 0) {
      const bonus = 50 + Math.floor(brick.maxHp * 0.5);
      this.addScore(bonus, events);
      this.emit(
        {
          type: 'brickBreak',
          brickId: brick.id,
          col: brick.col,
          row: brick.row,
          x: center.x,
          y: center.y,
          maxHp: brick.maxHp,
          value: bonus,
          combo: this.state.combo,
          variant: brick.variant,
        },
        events,
      );
    }
  }

  private pruneDeadBricks(): void {
    let write = 0;
    for (let i = 0; i < this.state.bricks.length; i++) {
      if (this.state.bricks[i].hp > 0) {
        this.state.bricks[write++] = this.state.bricks[i];
      }
    }
    this.state.bricks.length = write;
  }

  private spawnLaser(
    orientation: 'h' | 'v' | 'x',
    row: number,
    col: number,
    x: number,
    y: number,
    damage: number,
    events: GameEvent[],
    brickGrid?: Array<Brick | null>,
  ): void {
    this.state.lasers.push({
      id: this.allocId(),
      orientation,
      x,
      y,
      row,
      col,
      life: LASER_LIFE,
      maxLife: LASER_LIFE,
    });
    this.emit({ type: 'laserFire', orientation, x, y, row, col }, events);

    const hitRow = orientation === 'h' || orientation === 'x';
    const hitCol = orientation === 'v' || orientation === 'x';

    for (let i = 0; i < this.state.bricks.length; i++) {
      const br = this.state.bricks[i];
      if (br.hp <= 0) continue;
      if ((hitRow && br.row === row) || (hitCol && br.col === col)) {
        this.damageBrick(br, damage, events);
        if (br.hp <= 0 && brickGrid) {
          brickGrid[br.row * 11 + br.col] = null;
        }
      }
    }
  }

  private checkStageVictory(events: GameEvent[]): boolean {
    if (this.state.mode !== 'stage' || this.state.bricks.length > 0) {
      return false;
    }

    this.state.phase = 'won';
    this.state.balls = [];
    this.state.queuedBalls = 0;
    this.state.aim = null;
    this.state.canUndo = false;
    this.undoSnapshot = null;

    // Guarantee at least 1 star for clearing a stage
    const stars = Math.max(1, this.state.starsEarned);
    this.state.starsEarned = stars;

    const prevStars = this.state.stageStars[this.state.stageIndex] ?? 0;
    if (stars > prevStars) {
      this.state.stageStars[this.state.stageIndex] = stars;
    }
    const clearGems = 100 + stars * 25;
    this.state.gems += clearGems;
    this.persist();

    this.emit(
      {
        type: 'victory',
        stageIndex: this.state.stageIndex,
        score: this.state.score,
        stars,
        gemsAwarded: clearGems,
      },
      events,
    );
    this.emit(
      {
        type: 'turnEnd',
        turn: this.state.turn,
        score: this.state.score,
        ballCount: this.state.ballCount,
      },
      events,
    );
    return true;
  }

  private handleBallItems(
    ball: Ball,
    brickGrid: Array<Brick | null>,
    events: GameEvent[],
  ): void {
    const pickupDistSq = (BALL_RADIUS + ITEM_PICKUP_RADIUS) ** 2;
    let activeOverlap = this.ballItemOverlap.get(ball.id);

    for (let i = this.state.items.length - 1; i >= 0; i--) {
      const item = this.state.items[i];
      const c = cellCenter(item.col, item.row);
      const dx = ball.x - c.x;
      const dy = ball.y - c.y;
      const inside = dx * dx + dy * dy <= pickupDistSq;

      if (!inside) {
        if (activeOverlap) {
          activeOverlap.delete(item.id);
        }
        continue;
      }

      if (!activeOverlap) {
        activeOverlap = new Set<number>();
        this.ballItemOverlap.set(ball.id, activeOverlap);
      }
      if (activeOverlap.has(item.id)) {
        continue;
      }
      activeOverlap.add(item.id);

      if (item.type === 'plus1') {
        this.state.ballCount += 1;
        this.state.items.splice(i, 1);
        this.emit({ type: 'plusOne', itemId: item.id, x: c.x, y: c.y, value: 1 }, events);
      } else if (item.type === 'scatter') {
        item.triggeredThisTurn = true;
        item.flash = 1;
        // Deflect ball upward in a lively fan (-155 deg to -25 deg)
        const minRad = (-155 * Math.PI) / 180;
        const maxRad = (-25 * Math.PI) / 180;
        const scatterAngle = minRad + this.rng() * (maxRad - minRad);
        const fixed = enforceMinVerticalVelocity(
          Math.cos(scatterAngle) * BASE_BALL_SPEED,
          Math.sin(scatterAngle) * BASE_BALL_SPEED,
          BASE_BALL_SPEED,
        );
        ball.vx = fixed.x;
        ball.vy = fixed.y;
        this.emit({ type: 'scatter', itemId: item.id, x: c.x, y: c.y }, events);
      } else if (item.type === 'laser-h' || item.type === 'laser-v' || item.type === 'laser-x') {
        item.triggeredThisTurn = true;
        item.flash = 1;
        const orientation = item.type === 'laser-h' ? 'h' : item.type === 'laser-v' ? 'v' : 'x';
        this.spawnLaser(orientation, item.row, item.col, c.x, c.y, 2, events, brickGrid);
      }
    }
  }

  private decayVisualTimers(dt: number): void {
    for (let i = 0; i < this.state.bricks.length; i++) {
      const br = this.state.bricks[i];
      if (br.hitFlash > 0) {
        br.hitFlash = Math.max(0, br.hitFlash - dt * 6);
      }
    }
    for (let i = 0; i < this.state.items.length; i++) {
      const it = this.state.items[i];
      if (it.flash > 0) {
        it.flash = Math.max(0, it.flash - dt * 5);
      }
    }
    for (let i = this.state.lasers.length - 1; i >= 0; i--) {
      const laser = this.state.lasers[i];
      laser.life -= dt;
      if (laser.life <= 0) {
        this.state.lasers.splice(i, 1);
      }
    }
  }

  public step(rawDt: number): GameEvent[] {
    const dt = Math.max(0, Math.min(rawDt, 0.05));
    const events: GameEvent[] = [];

    this.decayVisualTimers(dt);

    if (this.state.phase === 'firing') {
      this.stepFiring(dt, events);
    } else if (this.state.phase === 'advancing') {
      this.stepAdvancing(dt, events);
    }

    return events;
  }

  private stepFiring(dt: number, events: GameEvent[]): void {
    this.state.flightElapsed += dt;

    // Auto speed-up to 2x after 6s, 3x after 12s
    if (this.autoSpeedStage < 1 && this.state.flightElapsed >= 6) {
      this.autoSpeedStage = 1;
      if (this.state.speedMultiplier < 2) {
        this.state.speedMultiplier = 2;
      }
    } else if (this.autoSpeedStage < 2 && this.state.flightElapsed >= 12) {
      this.autoSpeedStage = 2;
      if (this.state.speedMultiplier < 3) {
        this.state.speedMultiplier = 3;
      }
    }

    const scaledDt = dt * this.state.speedMultiplier;
    const brickGrid = buildBrickGrid(this.state.bricks);

    // 1. Release queued balls
    let queuedCount = 0;
    for (let i = 0; i < this.state.balls.length; i++) {
      const ball = this.state.balls[i];
      if (ball.state === 'queued') {
        ball.launchDelay -= scaledDt;
        if (ball.launchDelay <= 0) {
          ball.state = 'flying';
          ball.launchDelay = 0;
        } else {
          queuedCount++;
        }
      }
    }
    this.state.queuedBalls = queuedCount;

    // 2. Substep flying balls
    const totalMove = BASE_BALL_SPEED * scaledDt;
    const substeps = Math.max(1, Math.ceil(totalMove / MAX_SUBSTEP_DIST));
    const subDt = scaledDt / substeps;

    let allLanded = true;
    const returnTargetX = () => this.state.nextLaunchX ?? this.state.launchX;

    for (let i = 0; i < this.state.balls.length; i++) {
      const ball = this.state.balls[i];

      if (ball.state === 'queued') {
        allLanded = false;
        continue;
      }

      if (ball.state === 'flying') {
        allLanded = false;

        // Record trail sample once per frame
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > TRAIL_MAX_POINTS) {
          ball.trail.shift();
        }

        for (let s = 0; s < substeps; s++) {
          const outcome = stepBallSubstep(ball, subDt, brickGrid, BASE_BALL_SPEED);

          for (let w = 0; w < outcome.wallHits.length; w++) {
            const wh = outcome.wallHits[w];
            this.emit({ type: 'wallBounce', wall: wh.wall, x: wh.x, y: wh.y }, events);
          }

          for (let h = 0; h < outcome.brickHits.length; h++) {
            const br = outcome.brickHits[h].brick;
            this.damageBrick(br, 1, events);
            if (br.hp <= 0) {
              brickGrid[br.row * 11 + br.col] = null;
            }
          }

          if (outcome.landed) {
            if (this.state.nextLaunchX === null) {
              this.state.nextLaunchX = ball.x;
              ball.state = 'landed';
              ball.vx = 0;
              ball.vy = 0;
              ball.trail = [];
            } else {
              ball.state = 'returning';
              ball.vx = 0;
              ball.vy = 0;
            }
            break;
          }

          this.handleBallItems(ball, brickGrid, events);
        }
      } else if (ball.state === 'returning') {
        const tx = returnTargetX();
        const ty = LAUNCH_Y;
        const dx = tx - ball.x;
        const dy = ty - ball.y;
        const dist = Math.hypot(dx, dy);
        const stepDist = (this.recalling ? RECALL_SPEED : RETURN_SPEED) * dt;
        if (dist <= stepDist || dist < 1) {
          ball.x = tx;
          ball.y = ty;
          ball.state = 'landed';
          ball.trail = [];
        } else {
          ball.x += (dx / dist) * stepDist;
          ball.y += (dy / dist) * stepDist;
          allLanded = false;
        }
      }
    }

    this.pruneDeadBricks();

    // Check if stage was completely cleared mid-turn or at turn end
    if (this.state.mode === 'stage' && this.state.bricks.length === 0) {
      this.checkStageVictory(events);
      return;
    }

    if (allLanded) {
      // Finalize turn flight
      if (this.state.nextLaunchX !== null) {
        this.state.launchX = this.state.nextLaunchX;
      }
      this.state.nextLaunchX = null;
      this.state.balls = [];
      this.state.queuedBalls = 0;
      this.state.speedMultiplier = 1;
      this.state.flightElapsed = 0;
      this.recalling = false;
      this.ballItemOverlap.clear();

      // Remove triggered scatter & laser orbs
      this.state.items = this.state.items.filter((it) => !it.triggeredThisTurn);

      if (this.checkStageVictory(events)) {
        return;
      }

      this.state.phase = 'advancing';
      this.state.advanceProgress = 0;
    }
  }

  private stepAdvancing(dt: number, events: GameEvent[]): void {
    this.state.advanceProgress += dt / ADVANCE_DURATION;
    if (this.state.advanceProgress < 1) {
      return;
    }

    this.state.advanceProgress = 0;

    // Shift bricks and items down by 1 row
    for (let i = 0; i < this.state.bricks.length; i++) {
      this.state.bricks[i].row += 1;
    }
    for (let i = this.state.items.length - 1; i >= 0; i--) {
      this.state.items[i].row += 1;
      if (this.state.items[i].row >= GRID_ROWS - 1) {
        this.state.items.splice(i, 1);
      }
    }

    this.state.turn += 1;

    if (this.state.mode === 'endless') {
      const spawned = generateEndlessRow(this.state.turn, this.state.ballCount, this.allocId, this.rng);
      this.state.bricks.push(...spawned.bricks);
      this.state.items.push(...spawned.items);
    }

    // Check game over: any brick reached bottom danger row (GRID_ROWS - 1 = 12)
    let lost = false;
    for (let i = 0; i < this.state.bricks.length; i++) {
      if (this.state.bricks[i].row >= GRID_ROWS - 1) {
        lost = true;
        break;
      }
    }

    if (lost) {
      this.state.phase = 'gameover';
      this.emit(
        {
          type: 'gameOver',
          mode: this.state.mode,
          stageIndex: this.state.stageIndex,
          score: this.state.score,
          turn: this.state.turn,
        },
        events,
      );
      this.emit(
        {
          type: 'turnEnd',
          turn: this.state.turn,
          score: this.state.score,
          ballCount: this.state.ballCount,
        },
        events,
      );
      return;
    }

    this.state.phase = 'aiming';
    this.emit(
      {
        type: 'turnEnd',
        turn: this.state.turn,
        score: this.state.score,
        ballCount: this.state.ballCount,
      },
      events,
    );
  }
}
