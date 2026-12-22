import {
  GRID_COLS,
  type Brick,
  type BrickShape,
  type BrickVariant,
  type GridItem,
  type GridItemType,
  type StageMeta,
} from './types';

export interface BrickBlueprint {
  col: number;
  row: number;
  hp: number;
  shape?: BrickShape;
  variant?: BrickVariant;
}

export interface ItemBlueprint {
  col: number;
  row: number;
  type: GridItemType;
}

export interface StageDefinition {
  meta: StageMeta;
  bricks: BrickBlueprint[];
  items: ItemBlueprint[];
}

function b(
  col: number,
  row: number,
  hp: number,
  shape: BrickShape = 'rect',
  variant: BrickVariant = 'slate',
): BrickBlueprint {
  return { col, row, hp, shape, variant };
}

function it(col: number, row: number, type: GridItemType): ItemBlueprint {
  return { col, row, type };
}

function buildStage1(): StageDefinition {
  // Faithfully recreates Reference Screenshot 1:
  // 11 cols, left corridor of +1 orbs + teal scatter orb at (row 0, col 1),
  // dense right block of slate/armored bricks (58-144 HP), startBalls: 80,
  // plus a horizontal laser orb at (row 3, col 1) so Screenshot 4's laser is playable on Stage 1.
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  // Row 0: [+1] [scatter] [99 x 9]
  items.push(it(0, 0, 'plus1'), it(1, 0, 'scatter'));
  for (let c = 2; c < GRID_COLS; c++) {
    bricks.push(b(c, 0, 99, 'rect', 'slate'));
  }

  // Row 1: [+1] [58] [58] [58] [116] [58] [58] [116] [58] [116] [58]
  items.push(it(0, 1, 'plus1'));
  const row1Hps = [0, 58, 58, 58, 116, 58, 58, 116, 58, 116, 58];
  for (let c = 1; c < GRID_COLS; c++) {
    bricks.push(b(c, 1, row1Hps[c], 'rect', row1Hps[c] >= 110 ? 'armored' : 'slate'));
  }

  // Row 2: [+1] [ ] [ ] [72] [144] [144] [72 x 5]
  items.push(it(0, 2, 'plus1'));
  const row2Hps = [0, 0, 0, 72, 144, 144, 72, 72, 72, 72, 72];
  for (let c = 3; c < GRID_COLS; c++) {
    bricks.push(b(c, 2, row2Hps[c], 'rect', row2Hps[c] >= 120 ? 'armored' : 'slate'));
  }

  // Row 3: [ ] [laser-h] [+1] [71 x 8]
  items.push(it(1, 3, 'laser-h'), it(2, 3, 'plus1'));
  for (let c = 3; c < GRID_COLS; c++) {
    bricks.push(b(c, 3, 71, 'rect', 'slate'));
  }

  // Row 4: [+1] [ ] [63 x 9]
  items.push(it(0, 4, 'plus1'));
  for (let c = 2; c < GRID_COLS; c++) {
    bricks.push(b(c, 4, 63, 'rect', 'slate'));
  }

  // Row 5: [62] [+1] [ ] [62 x 8]
  bricks.push(b(0, 5, 62, 'rect', 'slate'));
  items.push(it(1, 5, 'plus1'));
  for (let c = 3; c < GRID_COLS; c++) {
    bricks.push(b(c, 5, 62, 'rect', 'slate'));
  }

  // Row 6: [61] [+1] [ ] [61 x 8]
  bricks.push(b(0, 6, 61, 'rect', 'slate'));
  items.push(it(1, 6, 'plus1'));
  for (let c = 3; c < GRID_COLS; c++) {
    bricks.push(b(c, 6, 61, 'rect', 'slate'));
  }

  return {
    meta: {
      index: 0,
      name: 'Classic Corridor',
      startBalls: 80,
      starThresholds: [3000, 12000, 24000],
      description: 'Bank shots up the left corridor to trap balls above the slate fortress.',
    },
    bricks,
    items,
  };
}

function buildStage2(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  for (let row = 0; row <= 6; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if (col === 5 && row % 2 === 0) {
        items.push(it(col, row, row === 2 ? 'laser-x' : 'laser-h'));
      } else if ((col === 1 || col === 9) && row === 1) {
        items.push(it(col, row, 'plus1'));
      } else if (col === 5 && row % 2 === 1) {
        items.push(it(col, row, 'plus1'));
      } else if (row === 0 || row === 6 || col === 0 || col === 10 || col === 3 || col === 7) {
        const isGold = row === 3 && (col === 3 || col === 7);
        bricks.push(b(col, row, isGold ? 90 : 55 + row * 6, 'rect', isGold ? 'gold' : 'slate'));
      }
    }
  }
  items.push(it(2, 4, 'laser-h'), it(8, 4, 'laser-h'));

  return {
    meta: {
      index: 1,
      name: 'Laser Alley',
      startBalls: 60,
      starThresholds: [2500, 9000, 18000],
      description: 'Slice across entire brick walls with horizontal and cross lasers.',
    },
    bricks,
    items,
  };
}

function buildStage3(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];
  const cx = 5;
  const cy = 3;

  for (let row = 0; row <= 6; row++) {
    for (let col = 1; col <= 9; col++) {
      const dist = Math.abs(col - cx) + Math.abs(row - cy);
      if (dist <= 3) {
        let shape: BrickShape = 'rect';
        if (dist === 3) {
          if (col < cx && row < cy) shape = 'tri-br';
          else if (col > cx && row < cy) shape = 'tri-bl';
          else if (col < cx && row > cy) shape = 'tri-tr';
          else if (col > cx && row > cy) shape = 'tri-tl';
        }
        const variant: BrickVariant = dist === 0 ? 'gold' : dist === 1 ? 'armored' : 'slate';
        const hp = dist === 0 ? 150 : dist === 1 ? 110 : 65;
        bricks.push(b(col, row, hp, shape, variant));
      }
    }
  }
  items.push(
    it(0, 1, 'scatter'),
    it(10, 1, 'scatter'),
    it(0, 4, 'plus1'),
    it(10, 4, 'plus1'),
    it(2, 6, 'plus1'),
    it(8, 6, 'plus1'),
    it(5, 7, 'laser-v'),
  );

  return {
    meta: {
      index: 2,
      name: 'Diamond Fortress',
      startBalls: 65,
      starThresholds: [3000, 10000, 19000],
      description: 'Angled crystal walls guard a high-value gold core.',
    },
    bricks,
    items,
  };
}

function buildStage4(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  for (let row = 0; row <= 6; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if (col >= 1 && col <= 3) {
        bricks.push(b(col, row, 70 + (6 - row) * 8, 'rect', col === 2 && row < 3 ? 'armored' : 'slate'));
      } else if (col >= 7 && col <= 9) {
        bricks.push(b(col, row, 70 + (6 - row) * 8, 'rect', col === 8 && row < 3 ? 'armored' : 'slate'));
      }
    }
  }
  items.push(
    it(5, 0, 'scatter'),
    it(5, 2, 'laser-h'),
    it(5, 4, 'laser-x'),
    it(5, 6, 'plus1'),
    it(0, 3, 'plus1'),
    it(10, 3, 'plus1'),
  );

  return {
    meta: {
      index: 3,
      name: 'Twin Towers',
      startBalls: 70,
      starThresholds: [3500, 12000, 22000],
      description: 'Thread the central shaft to ignite lasers between twin monoliths.',
    },
    bricks,
    items,
  };
}

function buildStage5(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  for (let row = 0; row <= 6; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if ((row + col) % 2 === 0) {
        const shapes: BrickShape[] = ['tri-tl', 'tri-tr', 'tri-bl', 'tri-br'];
        const shape = row === 0 || row === 6 ? 'rect' : shapes[(row + col) % 4];
        bricks.push(b(col, row, 60 + row * 7, shape, row === 0 ? 'gold' : 'slate'));
      } else if (row === 2 && (col === 3 || col === 7)) {
        items.push(it(col, row, 'scatter'));
      } else if (row === 4 && col === 5) {
        items.push(it(col, row, 'laser-x'));
      } else if (row === 5 && (col === 2 || col === 8)) {
        items.push(it(col, row, 'plus1'));
      }
    }
  }

  return {
    meta: {
      index: 4,
      name: 'Triangle Maze',
      startBalls: 65,
      starThresholds: [3000, 10500, 20000],
      description: 'Ricochet wildly off angled wedges to rack up massive combos.',
    },
    bricks,
    items,
  };
}

function buildStage6(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  for (let row = 0; row <= 6; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if ((row + col) % 2 === 0) {
        const variant: BrickVariant = (row === 1 || row === 5) && col % 4 === 0 ? 'armored' : 'slate';
        bricks.push(b(col, row, variant === 'armored' ? 115 : 68, 'rect', variant));
      } else if (row === 1 && col === 5) {
        items.push(it(col, row, 'laser-h'));
      } else if (row === 3 && (col === 2 || col === 8)) {
        items.push(it(col, row, 'laser-v'));
      } else if (row === 5 && (col === 4 || col === 6)) {
        items.push(it(col, row, 'plus1'));
      }
    }
  }
  items.push(it(5, 7, 'plus1'));

  return {
    meta: {
      index: 5,
      name: 'Checkerboard',
      startBalls: 75,
      starThresholds: [3500, 11500, 21000],
      description: 'Every open pocket hides an angle or a chain-reaction beam.',
    },
    bricks,
    items,
  };
}

function buildStage7(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  for (let row = 0; row <= 6; row++) {
    for (let col = 1; col <= 9; col++) {
      const isBorder = row === 0 || row === 6 || col === 1 || col === 9;
      if (isBorder) {
        // Leave narrow entry slots on bottom corners
        if (row === 6 && (col === 2 || col === 8)) {
          items.push(it(col, row, 'plus1'));
          continue;
        }
        bricks.push(b(col, row, 125, 'rect', 'armored'));
      } else if (row >= 2 && row <= 4 && col >= 3 && col <= 7) {
        if (row === 3 && col === 5) {
          items.push(it(col, row, 'laser-x'));
        } else {
          bricks.push(b(col, row, 95, 'rect', 'gold'));
        }
      }
    }
  }
  items.push(it(0, 2, 'scatter'), it(10, 2, 'scatter'), it(5, 1, 'plus1'));

  return {
    meta: {
      index: 6,
      name: 'Armored Vault',
      startBalls: 85,
      starThresholds: [4500, 14500, 27000],
      description: 'Crack the heavy armored perimeter to raid the gold vault inside.',
    },
    bricks,
    items,
  };
}

function buildStage8(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  // Funnel walls leading up to a top scatter chamber
  for (let row = 1; row <= 6; row++) {
    const leftCol = Math.min(4, row - 1);
    const rightCol = Math.max(6, 10 - (row - 1));
    for (let col = 0; col < GRID_COLS; col++) {
      if (col < leftCol || col > rightCol) {
        bricks.push(b(col, row, 82, 'rect', 'slate'));
      } else if (col === leftCol) {
        bricks.push(b(col, row, 75, 'tri-bl', 'armored'));
      } else if (col === rightCol) {
        bricks.push(b(col, row, 75, 'tri-br', 'armored'));
      }
    }
  }
  for (let col = 2; col <= 8; col++) {
    bricks.push(b(col, 0, 105, 'rect', col === 5 ? 'gold' : 'slate'));
  }
  items.push(
    it(3, 1, 'scatter'),
    it(5, 1, 'scatter'),
    it(7, 1, 'scatter'),
    it(5, 3, 'laser-h'),
    it(5, 5, 'plus1'),
    it(5, 6, 'plus1'),
  );

  return {
    meta: {
      index: 7,
      name: 'Pinball Funnel',
      startBalls: 80,
      starThresholds: [4000, 13000, 24000],
      description: 'Fire straight up the funnel into a triple-scatter frenzy.',
    },
    bricks,
    items,
  };
}

function buildStage9(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  for (let row = 0; row <= 6; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if ((row === 1 || row === 3 || row === 5) && (col === 2 || col === 5 || col === 8)) {
        items.push(it(col, row, row === 3 && col === 5 ? 'laser-x' : row === 3 ? 'laser-v' : 'laser-h'));
      } else if (row % 2 === 0 || col === 0 || col === 10) {
        bricks.push(b(col, row, 92 + row * 5, 'rect', col === 5 ? 'gold' : 'slate'));
      }
    }
  }
  items.push(it(1, 5, 'plus1'), it(9, 5, 'plus1'));

  return {
    meta: {
      index: 8,
      name: 'Crossfire Grid',
      startBalls: 85,
      starThresholds: [4500, 15000, 28000],
      description: 'An interlocking lattice of beams turns every shot into a light show.',
    },
    bricks,
    items,
  };
}

function buildStage10(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  for (let row = 0; row <= 7; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if (col >= row && col <= 10) {
        const isEdge = col === row;
        bricks.push(
          b(
            col,
            row,
            80 + (7 - row) * 10,
            isEdge ? 'tri-tr' : 'rect',
            isEdge ? 'gold' : col >= 8 ? 'armored' : 'slate',
          ),
        );
      } else if (col === row - 1 && row > 0) {
        items.push(it(col, row, row % 2 === 0 ? 'laser-h' : 'plus1'));
      }
    }
  }
  items.push(it(0, 2, 'scatter'), it(1, 5, 'plus1'));

  return {
    meta: {
      index: 9,
      name: 'Stairway Cascade',
      startBalls: 90,
      starThresholds: [5000, 16000, 30000],
      description: 'Climb the diagonal staircase with angled bank shots.',
    },
    bricks,
    items,
  };
}

function buildStage11(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  for (let row = 0; row <= 6; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const sym = Math.min(col, 10 - col);
      if (row === 0 && sym >= 1) {
        bricks.push(b(col, row, 130, 'rect', 'armored'));
      } else if (row >= 1 && row <= 4 && sym >= 2 && sym <= 4) {
        bricks.push(b(col, row, sym === 4 ? 140 : 95, 'rect', sym === 4 ? 'gold' : 'slate'));
      } else if (row === 5 && (sym === 0 || sym === 2 || sym === 3)) {
        bricks.push(b(col, row, 88, sym === 2 ? 'tri-tl' : 'rect', 'slate'));
      } else if (row === 6 && sym >= 1 && sym <= 3) {
        bricks.push(b(col, row, 85, 'rect', 'slate'));
      }
    }
  }
  items.push(
    it(0, 0, 'scatter'),
    it(10, 0, 'scatter'),
    it(1, 2, 'plus1'),
    it(9, 2, 'plus1'),
    it(5, 5, 'laser-x'),
    it(5, 6, 'plus1'),
  );

  return {
    meta: {
      index: 10,
      name: 'Golden Citadel',
      startBalls: 95,
      starThresholds: [5500, 17500, 32000],
      description: 'Breach the outer ramparts to shatter the golden inner keep.',
    },
    bricks,
    items,
  };
}

function buildStage12(): StageDefinition {
  const bricks: BrickBlueprint[] = [];
  const items: ItemBlueprint[] = [];

  for (let row = 0; row <= 7; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if (row === 0) {
        if (col === 0 || col === 10) items.push(it(col, row, 'scatter'));
        else bricks.push(b(col, row, 160, 'rect', 'armored'));
      } else if (row === 1) {
        if (col === 5) items.push(it(col, row, 'laser-x'));
        else bricks.push(b(col, row, 120, col === 1 ? 'tri-tr' : col === 9 ? 'tri-tl' : 'rect', 'gold'));
      } else if (row <= 5) {
        if (col === 2 || col === 8) {
          if (row === 3) items.push(it(col, row, 'laser-h'));
          else if (row === 5) items.push(it(col, row, 'plus1'));
        } else {
          const shape: BrickShape =
            row === 5 && col === 0
              ? 'tri-tr'
              : row === 5 && col === 10
                ? 'tri-tl'
                : 'rect';
          const variant: BrickVariant = (row === 3 && col === 5) ? 'gold' : (col === 4 || col === 6) ? 'armored' : 'slate';
          bricks.push(b(col, row, variant === 'gold' ? 180 : variant === 'armored' ? 135 : 95, shape, variant));
        }
      } else if (row === 6) {
        if (col === 1 || col === 9) items.push(it(col, row, 'plus1'));
        else if (col >= 3 && col <= 7) bricks.push(b(col, row, 90, 'rect', 'slate'));
      } else if (row === 7) {
        if (col === 5) items.push(it(col, row, 'laser-v'));
        else if (col === 2 || col === 8) bricks.push(b(col, row, 85, col === 2 ? 'tri-bl' : 'tri-br', 'slate'));
      }
    }
  }

  return {
    meta: {
      index: 11,
      name: 'Grand Finale',
      startBalls: 100,
      starThresholds: [6500, 20000, 38000],
      description: 'Every brick, wedge, scatter, and laser united in one ultimate siege.',
    },
    bricks,
    items,
  };
}

export const STAGES: readonly StageDefinition[] = [
  buildStage1(),
  buildStage2(),
  buildStage3(),
  buildStage4(),
  buildStage5(),
  buildStage6(),
  buildStage7(),
  buildStage8(),
  buildStage9(),
  buildStage10(),
  buildStage11(),
  buildStage12(),
];

export function getStageMetaList(): StageMeta[] {
  return STAGES.map((s) => ({ ...s.meta, starThresholds: [...s.meta.starThresholds] as [number, number, number] }));
}

export function instantiateStage(
  stageIndex: number,
  nextId: () => number,
): { meta: StageMeta; bricks: Brick[]; items: GridItem[] } {
  const clamped = Math.max(0, Math.min(STAGES.length - 1, stageIndex));
  const def = STAGES[clamped];

  const bricks: Brick[] = def.bricks.map((bp) => ({
    id: nextId(),
    col: bp.col,
    row: bp.row,
    hp: bp.hp,
    maxHp: bp.hp,
    shape: bp.shape ?? 'rect',
    hitFlash: 0,
    variant: bp.variant ?? 'slate',
  }));

  const items: GridItem[] = def.items.map((ip) => ({
    id: nextId(),
    col: ip.col,
    row: ip.row,
    type: ip.type,
    triggeredThisTurn: false,
    flash: 0,
  }));

  return {
    meta: {
      ...def.meta,
      starThresholds: [...def.meta.starThresholds] as [number, number, number],
    },
    bricks,
    items,
  };
}

/**
 * Generates a balanced new row at row 0 for Endless mode.
 * Scales smoothly with turn and current ball count, guarantees at least one +1 orb,
 * and introduces scatter orbs, lasers, and triangle bricks progressively.
 */
export function generateEndlessRow(
  turn: number,
  ballCount: number = 1,
  nextId: () => number,
  rng: () => number = Math.random,
): { bricks: Brick[]; items: GridItem[] } {
  const bricks: Brick[] = [];
  const items: GridItem[] = [];

  // Choose guaranteed +1 orb slot
  const plusCol = Math.floor(rng() * GRID_COLS);
  items.push({
    id: nextId(),
    col: plusCol,
    row: 0,
    type: 'plus1',
    triggeredThisTurn: false,
    flash: 0,
  });

  // Optional special orb (scatter or laser) from turn 2+
  let specialCol = -1;
  if (turn >= 2 && rng() < 0.42) {
    const candidates: number[] = [];
    for (let c = 0; c < GRID_COLS; c++) {
      if (c !== plusCol) candidates.push(c);
    }
    specialCol = candidates[Math.floor(rng() * candidates.length)];
    const roll = rng();
    const specialType: GridItemType =
      roll < 0.36 ? 'scatter' : roll < 0.66 ? 'laser-h' : roll < 0.88 ? 'laser-v' : 'laser-x';
    items.push({
      id: nextId(),
      col: specialCol,
      row: 0,
      type: specialType,
      triggeredThisTurn: false,
      flash: 0,
    });
  }

  // Base HP scales smoothly with turn & ballCount
  const baseHp = Math.max(1, Math.round(turn * 1.15 + Math.max(0, ballCount - 1) * 0.45));
  const fillChance = Math.min(0.76, 0.42 + turn * 0.015);
  const shapes: BrickShape[] = ['tri-tl', 'tri-tr', 'tri-bl', 'tri-br'];

  let bricksPlaced = 0;
  for (let col = 0; col < GRID_COLS; col++) {
    if (col === plusCol || col === specialCol) {
      continue;
    }
    if (rng() < fillChance) {
      const isArmored = turn >= 4 && rng() < 0.18;
      const isGold = !isArmored && turn >= 3 && rng() < 0.1;
      const mult = isArmored ? 2 : isGold ? 1.5 : 1;
      const variance = 0.85 + rng() * 0.3;
      const hp = Math.max(1, Math.round(baseHp * mult * variance));
      const shape: BrickShape =
        turn >= 5 && rng() < 0.2 ? shapes[Math.floor(rng() * shapes.length)] : 'rect';
      const variant: BrickVariant = isArmored ? 'armored' : isGold ? 'gold' : 'slate';

      bricks.push({
        id: nextId(),
        col,
        row: 0,
        hp,
        maxHp: hp,
        shape,
        hitFlash: 0,
        variant,
      });
      bricksPlaced++;
    }
  }

  // Guarantee at least 2 bricks per endless row
  if (bricksPlaced < 2) {
    for (let col = 0; col < GRID_COLS && bricksPlaced < 2; col++) {
      if (col === plusCol || col === specialCol) continue;
      if (bricks.some((br) => br.col === col)) continue;
      bricks.push({
        id: nextId(),
        col,
        row: 0,
        hp: baseHp,
        maxHp: baseHp,
        shape: 'rect',
        hitFlash: 0,
        variant: 'slate',
      });
      bricksPlaced++;
    }
  }

  return { bricks, items };
}
