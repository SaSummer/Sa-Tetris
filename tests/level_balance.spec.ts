import { describe, expect, it } from 'vitest';
import { eraseBrushFromGrid } from '../src/core/grid';
import { scoreLevel } from '../src/core/scoring';
import { getBrushById } from '../src/data/brushes';
import { levels } from '../src/data/levels';

describe('level balance rules', () => {
  it('provides exactly 15 progression levels', () => {
    expect(levels).toHaveLength(15);
  });

  it('keeps fixed leaf inventory for every level', () => {
    for (const level of levels) {
      const totalCount = level.leafInventory.reduce((sum, item) => sum + item.count, 0);
      expect(level.leafInventory.length).toBeGreaterThan(0);
      expect(totalCount).toBeGreaterThanOrEqual(4);
      expect(totalCount).toBeLessThanOrEqual(17);
      expect(totalCount).toBe(level.solutionPlacements.length);
    }
  });

  it('is solvable by the built-in solution placements', () => {
    for (const level of levels) {
      const current = Uint8Array.from(level.targetLayerMask);
      for (const placement of level.solutionPlacements) {
        eraseBrushFromGrid(current, level.width, level.height, getBrushById(placement.leafId), {
          x: placement.x,
          y: placement.y,
          rotationStep: placement.rotationStep,
        });
      }
      const score = scoreLevel(level, current);
      expect(score.remainingUnits).toBe(0);
      expect(score.passed).toBe(true);
    }
  });

  it('advanced levels include mandatory 3-layer regions (13+)', () => {
    for (const level of levels.slice(12)) {
      const hasLayer3 = level.targetLayerMask.some((cell) => cell >= 3);
      expect(hasLayer3).toBe(true);
    }
  });

  it('entry levels do not force high rotation demand', () => {
    for (const level of levels.slice(0, 4)) {
      expect(level.difficulty.rotationDemand).toBeLessThanOrEqual(40);
    }
  });

  it('uses overlap as core from level 2 onward', () => {
    const maxLayerLevel1 = Math.max(...levels[0].targetLayerMask);
    expect(maxLayerLevel1).toBeLessThanOrEqual(1);

    for (const level of levels.slice(1)) {
      const hasOverlap = level.targetLayerMask.some((cell) => cell >= 2);
      expect(hasOverlap).toBe(true);

      const allOverlapped = level.targetLayerMask.every((cell) => cell === 0 || cell >= 2);
      expect(allOverlapped).toBe(false);
    }
  });
});
