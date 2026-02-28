import { describe, expect, it } from 'vitest';
import { toDisplayLayer } from '../src/core/color';
import { eraseBrushFromGrid } from '../src/core/grid';
import { scoreLevel } from '../src/core/scoring';
import type { BrushDef, LevelDef } from '../src/core/types';

describe('core paint and scoring', () => {
  it('maps layer counts to 3 display layers', () => {
    expect(toDisplayLayer(0)).toBe(0);
    expect(toDisplayLayer(1)).toBe(1);
    expect(toDisplayLayer(2)).toBe(2);
    expect(toDisplayLayer(3)).toBe(3);
    expect(toDisplayLayer(9)).toBe(3);
  });

  it('erases all layers and then passes', () => {
    const brush: BrushDef = {
      id: 't',
      maskWidth: 1,
      maskHeight: 1,
      shapeMask: new Uint8Array([1]),
      defaultScale: 1,
    };
    const targetMask = new Uint8Array(16);
    targetMask[1 + 1 * 4] = 1;

    const targetLayerMask = new Uint8Array(16);
    targetLayerMask[1 + 1 * 4] = 2;

    const currentGrid = Uint8Array.from(targetLayerMask);

    const level: LevelDef = {
      id: 'x',
      name: 'x',
      targetMask,
      targetLayerMask,
      width: 4,
      height: 4,
      leafInventory: [{ leafId: 't', count: 1 }],
      solutionPlacements: [{ leafId: 't', x: 1, y: 1, rotationStep: 0 }],
      passThreshold: { targetCoverage: 1, layerMatch: 1 },
      quoteId: 'q1',
      difficulty: {
        tier: 1,
        shapeComplexity: 10,
        precisionDemand: 10,
        rotationDemand: 10,
        layerDemand: 60,
        brushEntropy: 10,
        expectedSolveSec: 10,
        targetDifficultyScore: 18,
      },
    };

    eraseBrushFromGrid(currentGrid, 4, 4, brush, { x: 1, y: 1, rotationStep: 0 });
    eraseBrushFromGrid(currentGrid, 4, 4, brush, { x: 1, y: 1, rotationStep: 0 });

    const result = scoreLevel(level, currentGrid);
    expect(result.targetCoverage).toBe(1);
    expect(result.remainingUnits).toBe(0);
    expect(result.passed).toBe(true);
  });
});
