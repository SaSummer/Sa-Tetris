import { applyBrushToGrid, createGrid, eraseBrushFromGrid, getBrushCells } from '../core/grid';
import type { DifficultyCheckResult, DifficultyMeta, LevelDef, LeafStock, SolutionPlacement } from '../core/types';
import { getBrushById } from './brushes';

const GRID_SIZE = 10;
const TARGET_DIFFICULTY_SERIES = [18, 21, 24, 28, 32, 36, 41, 46, 52, 58, 64, 71, 78, 86, 95] as const;
const LEVEL_PIECE_COUNTS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 14, 15, 16, 17] as const;
const LEAF_CYCLE = ['leaf-o2', 'leaf-i3', 'leaf-l3', 'leaf-t4', 'leaf-z4', 'leaf-j4', 'leaf-i4'] as const;
const CANDIDATE_OFFSETS = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: -1 },
  { x: 2, y: 0 },
  { x: 0, y: 2 },
  { x: -2, y: 0 },
  { x: 0, y: -2 },
  { x: 2, y: 1 },
  { x: 1, y: 2 },
  { x: -2, y: 1 },
  { x: -1, y: 2 },
  { x: 2, y: -1 },
  { x: 1, y: -2 },
  { x: -2, y: -1 },
  { x: -1, y: -2 },
  { x: 2, y: 2 },
  { x: -2, y: 2 },
  { x: 2, y: -2 },
  { x: -2, y: -2 },
] as const;

export const TOTAL_LEVELS = TARGET_DIFFICULTY_SERIES.length;

function p(leafId: string, x: number, y: number, rotationStep: 0 | 1 | 2 | 3): SolutionPlacement {
  return { leafId, x, y, rotationStep };
}

function countBrushCells(leafId: string): number {
  const brush = getBrushById(leafId);
  let count = 0;
  for (let i = 0; i < brush.shapeMask.length; i += 1) {
    if (brush.shapeMask[i] > 0) {
      count += 1;
    }
  }
  return count;
}

function overlapCount(mask: Uint8Array, placement: SolutionPlacement): number {
  const cells = getBrushCells(getBrushById(placement.leafId), placement);
  let overlap = 0;
  for (const point of cells) {
    const idx = point.y * GRID_SIZE + point.x;
    if (mask[idx] > 0) {
      overlap += 1;
    }
  }
  return overlap;
}

function generateLevelPlacements(levelNumber: number, pieceCount: number): SolutionPlacement[] {
  const placements: SolutionPlacement[] = [];
  const layerMask = createGrid(GRID_SIZE, GRID_SIZE);
  const centerBase = Math.floor(GRID_SIZE / 2);
  const center = {
    x: centerBase,
    y: centerBase,
  };
  const highDensity = levelNumber >= 2;
  const targetOverlapRatio = highDensity ? Math.min(0.82, 0.38 + levelNumber * 0.02) : 0;
  const earlyRotationCap = levelNumber <= 4 ? Math.max(0, Math.floor(pieceCount / 4)) : pieceCount;
  let nonZeroRotationUsed = 0;

  for (let step = 0; step < pieceCount; step += 1) {
    const leafId = LEAF_CYCLE[(levelNumber * 3 + step * 2 + (step >= 4 ? levelNumber : 0)) % LEAF_CYCLE.length];
    const cellCount = countBrushCells(leafId);
    const rotationCandidates: Array<0 | 1 | 2 | 3> =
      levelNumber <= 4 && nonZeroRotationUsed >= earlyRotationCap ? [0] : [0, 1, 2, 3];

    let best: SolutionPlacement | null = null;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (let o = 0; o < CANDIDATE_OFFSETS.length; o += 1) {
      const offset = CANDIDATE_OFFSETS[(o + levelNumber + step) % CANDIDATE_OFFSETS.length];
      for (let r = 0; r < rotationCandidates.length; r += 1) {
        const rotationStep = rotationCandidates[(r + levelNumber + step) % rotationCandidates.length];
        const placement = p(leafId, center.x + offset.x, center.y + offset.y, rotationStep);
        if (!isPlacementInsideBoard(placement)) {
          continue;
        }

        const overlap = overlapCount(layerMask, placement);
        if (step === 0) {
          if (overlap !== 0) {
            continue;
          }
        } else if (highDensity) {
          if (overlap <= 0 || overlap >= cellCount) {
            continue;
          }
        } else if (overlap !== 0) {
          continue;
        }

        const ratio = overlap / Math.max(1, cellCount);
        const dist = Math.abs(offset.x) + Math.abs(offset.y);
        const rotationPenalty = levelNumber <= 4 ? (rotationStep === 0 ? 0 : 0.8) : 0;
        const score =
          (highDensity ? 8 - Math.abs(ratio - targetOverlapRatio) * 12 : 2) - dist * 0.25 - rotationPenalty + overlap * 0.15;

        if (score > bestScore) {
          bestScore = score;
          best = placement;
        }
      }
    }

    if (!best) {
      // Fallback: relax overlap rule to keep level generation robust and avoid startup crash.
      for (let o = 0; o < CANDIDATE_OFFSETS.length; o += 1) {
        const offset = CANDIDATE_OFFSETS[o];
        for (let r = 0; r < rotationCandidates.length; r += 1) {
          const rotationStep = rotationCandidates[r];
          const placement = p(leafId, center.x + offset.x, center.y + offset.y, rotationStep);
          if (!isPlacementInsideBoard(placement)) {
            continue;
          }
          const overlap = overlapCount(layerMask, placement);
          if (highDensity && step > 0 && overlap <= 0) {
            continue;
          }
          best = placement;
          break;
        }
        if (best) {
          break;
        }
      }
    }

    if (!best) {
      // Last-resort fallback: pick nearest in-bounds placement.
      const fallback = p(leafId, center.x, center.y, 0);
      best = isPlacementInsideBoard(fallback) ? fallback : p(leafId, centerBase, centerBase, 0);
    }

    if (best.rotationStep !== 0) {
      nonZeroRotationUsed += 1;
    }
    placements.push(best);
    applyBrushToGrid(layerMask, GRID_SIZE, GRID_SIZE, getBrushById(best.leafId), best);
  }

  return placements;
}

function recenterPlacements(placements: SolutionPlacement[]): SolutionPlacement[] {
  if (placements.length === 0) {
    return placements;
  }

  let minX = GRID_SIZE - 1;
  let minY = GRID_SIZE - 1;
  let maxX = 0;
  let maxY = 0;

  for (const placement of placements) {
    const cells = getBrushCells(getBrushById(placement.leafId), placement);
    for (const point of cells) {
      if (point.x < minX) {
        minX = point.x;
      }
      if (point.y < minY) {
        minY = point.y;
      }
      if (point.x > maxX) {
        maxX = point.x;
      }
      if (point.y > maxY) {
        maxY = point.y;
      }
    }
  }

  const boardCenter = (GRID_SIZE - 1) / 2;
  const shapeCenterX = (minX + maxX) / 2;
  const shapeCenterY = (minY + maxY) / 2;

  const desiredDx = Math.round(boardCenter - shapeCenterX);
  const desiredDy = Math.round(boardCenter - shapeCenterY);

  const minDx = -minX;
  const maxDx = GRID_SIZE - 1 - maxX;
  const minDy = -minY;
  const maxDy = GRID_SIZE - 1 - maxY;

  const dx = clamp(desiredDx, minDx, maxDx);
  const dy = clamp(desiredDy, minDy, maxDy);
  if (dx === 0 && dy === 0) {
    return placements;
  }

  return placements.map((item) => ({
    ...item,
    x: item.x + dx,
    y: item.y + dy,
  }));
}

const LEVEL_BLUEPRINTS: Array<{
  score: number;
  quoteId: string;
  placements: SolutionPlacement[];
}> = TARGET_DIFFICULTY_SERIES.map((score, idx) => ({
  score,
  quoteId: `q${(idx % 5) + 1}`,
  placements: recenterPlacements(generateLevelPlacements(idx + 1, LEVEL_PIECE_COUNTS[idx])),
}));

function clamp(num: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, num));
}

function tierForLevel(levelNumber: number): DifficultyMeta['tier'] {
  if (levelNumber <= 3) {
    return 1;
  }
  if (levelNumber <= 6) {
    return 2;
  }
  if (levelNumber <= 9) {
    return 3;
  }
  if (levelNumber <= 12) {
    return 4;
  }
  return 5;
}

function inventoryFromPlacements(placements: SolutionPlacement[]): LeafStock[] {
  const order: string[] = [];
  const counts = new Map<string, number>();

  for (const placement of placements) {
    if (!counts.has(placement.leafId)) {
      order.push(placement.leafId);
      counts.set(placement.leafId, 0);
    }
    counts.set(placement.leafId, (counts.get(placement.leafId) ?? 0) + 1);
  }

  return order.map((leafId) => ({ leafId, count: counts.get(leafId) ?? 0 }));
}

function isPlacementInsideBoard(placement: SolutionPlacement): boolean {
  const brush = getBrushById(placement.leafId);
  const cells = brush.shapeMask;

  for (let by = 0; by < brush.maskHeight; by += 1) {
    for (let bx = 0; bx < brush.maskWidth; bx += 1) {
      const idx = by * brush.maskWidth + bx;
      if (cells[idx] === 0) {
        continue;
      }

      const ox = bx - Math.floor(brush.maskWidth / 2);
      const oy = by - Math.floor(brush.maskHeight / 2);
      const rotated = rotateOffset(ox, oy, placement.rotationStep);
      const x = placement.x + rotated.x;
      const y = placement.y + rotated.y;
      if (x < 0 || y < 0 || x >= GRID_SIZE || y >= GRID_SIZE) {
        return false;
      }
    }
  }

  return true;
}

function rotateOffset(x: number, y: number, rotationStep: 0 | 1 | 2 | 3): { x: number; y: number } {
  if (rotationStep === 0) {
    return { x, y };
  }
  if (rotationStep === 1) {
    return { x: -y, y: x };
  }
  if (rotationStep === 2) {
    return { x: -x, y: -y };
  }
  return { x: y, y: -x };
}

function buildLayerMaskFromPlacements(placements: SolutionPlacement[]): Uint8Array {
  const grid = createGrid(GRID_SIZE, GRID_SIZE);
  for (const placement of placements) {
    if (!isPlacementInsideBoard(placement)) {
      throw new Error(`Placement out of board: ${placement.leafId} at (${placement.x}, ${placement.y})`);
    }
    applyBrushToGrid(grid, GRID_SIZE, GRID_SIZE, getBrushById(placement.leafId), placement);
  }
  return grid;
}

function buildTargetMask(layerMask: Uint8Array): Uint8Array {
  const mask = new Uint8Array(layerMask.length);
  for (let i = 0; i < layerMask.length; i += 1) {
    if (layerMask[i] > 0) {
      mask[i] = 1;
    }
  }
  return mask;
}

function countOccupiedCells(layerMask: Uint8Array): number {
  let occupied = 0;
  for (let i = 0; i < layerMask.length; i += 1) {
    if (layerMask[i] > 0) {
      occupied += 1;
    }
  }
  return occupied;
}

function estimatePerimeter(layerMask: Uint8Array): number {
  let perimeter = 0;
  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      const idx = y * GRID_SIZE + x;
      if (layerMask[idx] === 0) {
        continue;
      }
      if (x === 0 || layerMask[idx - 1] === 0) {
        perimeter += 1;
      }
      if (x === GRID_SIZE - 1 || layerMask[idx + 1] === 0) {
        perimeter += 1;
      }
      if (y === 0 || layerMask[idx - GRID_SIZE] === 0) {
        perimeter += 1;
      }
      if (y === GRID_SIZE - 1 || layerMask[idx + GRID_SIZE] === 0) {
        perimeter += 1;
      }
    }
  }
  return perimeter;
}

function assertSolvable(layerMask: Uint8Array, placements: SolutionPlacement[], levelNumber: number): void {
  const simulation = Uint8Array.from(layerMask);
  for (let i = placements.length - 1; i >= 0; i -= 1) {
    const placement = placements[i];
    const brush = getBrushById(placement.leafId);
    const cells = getBrushCells(brush, placement);

    for (const point of cells) {
      const idx = point.y * GRID_SIZE + point.x;
      if (simulation[idx] === 0) {
        throw new Error(`Level ${levelNumber} has no legal full-target solve step at placement ${i + 1}.`);
      }
    }

    eraseBrushFromGrid(simulation, GRID_SIZE, GRID_SIZE, brush, placement);
  }
  for (let i = 0; i < simulation.length; i += 1) {
    if (simulation[i] !== 0) {
      throw new Error(`Level ${levelNumber} is not solvable by blueprint placements.`);
    }
  }
}

function assertInventoryMatchesPlacements(inventory: LeafStock[], placements: SolutionPlacement[], levelNumber: number): void {
  const inv = new Map<string, number>();
  for (const stock of inventory) {
    inv.set(stock.leafId, stock.count);
  }

  for (const placement of placements) {
    const current = inv.get(placement.leafId) ?? 0;
    inv.set(placement.leafId, current - 1);
  }

  for (const [leafId, remain] of inv.entries()) {
    if (remain !== 0) {
      throw new Error(`Level ${levelNumber} inventory mismatch for ${leafId}: remain ${remain}`);
    }
  }
}

function buildDifficultyMeta(
  levelNumber: number,
  score: number,
  inventory: LeafStock[],
  placements: SolutionPlacement[],
  layerMask: Uint8Array,
): DifficultyMeta {
  const tier = tierForLevel(levelNumber);
  const totalPieces = placements.length;
  const uniqueBrushes = inventory.length;
  const occupiedCells = countOccupiedCells(layerMask);
  const perimeter = estimatePerimeter(layerMask);

  let layer2Cells = 0;
  let layer3Cells = 0;
  for (let i = 0; i < layerMask.length; i += 1) {
    if (layerMask[i] >= 2) {
      layer2Cells += 1;
    }
    if (layerMask[i] >= 3) {
      layer3Cells += 1;
    }
  }

  const rotationCount = placements.filter((item) => item.rotationStep !== 0).length;
  const rotationRatio = rotationCount / Math.max(1, totalPieces);
  const layer2Ratio = layer2Cells / Math.max(1, occupiedCells);
  const layer3Ratio = layer3Cells / Math.max(1, occupiedCells);

  return {
    tier,
    shapeComplexity: clamp(12 + occupiedCells * 1.1 + perimeter * 0.6 + (tier - 1) * 6, 0, 100),
    precisionDemand: clamp(10 + totalPieces * 3 + layer2Ratio * 24 + layer3Ratio * 52 + (levelNumber - 1) * 1.8, 0, 100),
    rotationDemand: clamp(8 + rotationRatio * 75 + (levelNumber - 1) * 2.2, 0, 100),
    layerDemand: clamp(8 + layer2Ratio * 55 + layer3Ratio * 95 + (levelNumber - 1) * 2.4, 0, 100),
    brushEntropy: clamp(12 + uniqueBrushes * 11 + (totalPieces - 4) * 2 + (levelNumber - 1) * 1.2, 0, 100),
    expectedSolveSec: Math.round(32 + totalPieces * 10 + (levelNumber - 1) * 7 + layer3Ratio * 90 + rotationRatio * 35),
    targetDifficultyScore: score,
  };
}

export const levels: LevelDef[] = LEVEL_BLUEPRINTS.map((blueprint, idx) => {
  const levelNumber = idx + 1;
  const solutionPlacements = blueprint.placements;
  const leafInventory = inventoryFromPlacements(solutionPlacements);
  const targetLayerMask = buildLayerMaskFromPlacements(solutionPlacements);
  const targetMask = buildTargetMask(targetLayerMask);

  assertInventoryMatchesPlacements(leafInventory, solutionPlacements, levelNumber);
  assertSolvable(targetLayerMask, solutionPlacements, levelNumber);

  return {
    id: `level-${levelNumber}`,
    name: `第 ${levelNumber} 关`,
    targetMask,
    targetLayerMask,
    width: GRID_SIZE,
    height: GRID_SIZE,
    leafInventory,
    solutionPlacements,
    passThreshold: {
      targetCoverage: 1,
      layerMatch: 1,
    },
    quoteId: blueprint.quoteId,
    difficulty: buildDifficultyMeta(levelNumber, blueprint.score, leafInventory, solutionPlacements, targetLayerMask),
  } satisfies LevelDef;
});

export function checkDifficultyCurve(levelDefs: LevelDef[], boundaryTolerance = 2): DifficultyCheckResult {
  const warnings: string[] = [];
  if (levelDefs.length === 0) {
    return {
      monotonicSegmentAverages: true,
      boundaryDropWithinTolerance: true,
      endToStartRatioMet: true,
      expectedTimeCurveMet: true,
      warnings,
    };
  }

  const scores = levelDefs.map((x) => x.difficulty.targetDifficultyScore);
  const monotonicSegmentAverages = isNonDecreasing(scores);
  if (!monotonicSegmentAverages) {
    warnings.push('Difficulty score is decreasing between levels.');
  }

  let boundaryDropWithinTolerance = true;
  for (let i = 1; i < scores.length; i += 1) {
    if (scores[i] < scores[i - 1] - boundaryTolerance) {
      boundaryDropWithinTolerance = false;
      warnings.push(`Boundary drop too large between level ${i} and ${i + 1}.`);
    }
  }

  const endToStartRatioMet = scores[scores.length - 1] >= scores[0] * 2.2;
  if (!endToStartRatioMet) {
    warnings.push('Difficulty ratio from first to last level is below 2.2x.');
  }

  const times = levelDefs.map((x) => x.difficulty.expectedSolveSec);
  const early = average(times.slice(0, Math.min(3, times.length)));
  const mid = times[Math.floor(times.length / 2)];
  const late = average(times.slice(Math.max(0, times.length - 3)));
  const expectedTimeCurveMet = early < mid && mid < late;
  if (!expectedTimeCurveMet) {
    warnings.push('Expected solve time curve is not strictly increasing (early < mid < late).');
  }

  return {
    monotonicSegmentAverages,
    boundaryDropWithinTolerance,
    endToStartRatioMet,
    expectedTimeCurveMet,
    warnings,
  };
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, x) => sum + x, 0) / values.length;
}

function isNonDecreasing(values: number[]): boolean {
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] < values[i - 1]) {
      return false;
    }
  }
  return true;
}
