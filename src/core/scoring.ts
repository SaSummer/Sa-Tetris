import type { LevelDef, ScoreResult } from './types';

export function scoreLevel(level: LevelDef, paintGrid: Uint8Array): ScoreResult {
  const totalUnits = countTotal(level.targetLayerMask);
  const remainingUnits = countTotal(paintGrid);
  const clearedRate = totalUnits > 0 ? (totalUnits - remainingUnits) / totalUnits : 0;
  const passed = remainingUnits === 0;

  let stars: 1 | 2 | 3 = 1;
  if (passed && clearedRate >= 0.99) {
    stars = 3;
  } else if (passed) {
    stars = 2;
  }

  return {
    targetCoverage: clearedRate,
    layerMatch: clearedRate,
    overflowRate: 0,
    remainingUnits,
    totalUnits,
    passed,
    stars,
  };
}

function countTotal(grid: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < grid.length; i += 1) {
    count += grid[i];
  }
  return count;
}
