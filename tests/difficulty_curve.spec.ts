import { describe, expect, it } from 'vitest';
import { checkDifficultyCurve, levels } from '../src/data/levels';

describe('difficulty curve', () => {
  it('uses 15 progression levels', () => {
    expect(levels).toHaveLength(15);
  });

  it('keeps scores increasing globally with small tolerance', () => {
    const scores = levels.map((x) => x.difficulty.targetDifficultyScore);
    for (let i = 1; i < scores.length; i += 1) {
      expect(scores[i]).toBeGreaterThanOrEqual(scores[i - 1]);
    }
  });

  it('keeps segment boundary stable without sharp drop', () => {
    const result = checkDifficultyCurve(levels, 2);
    expect(result.monotonicSegmentAverages).toBe(true);
    expect(result.boundaryDropWithinTolerance).toBe(true);
    expect(result.endToStartRatioMet).toBe(true);
    expect(result.expectedTimeCurveMet).toBe(true);
    expect(result.warnings).toHaveLength(0);
  });

  it('matches 5-tier split across 15 levels', () => {
    const tiers = levels.map((x) => x.difficulty.tier);
    expect(tiers.slice(0, 3).every((x) => x === 1)).toBe(true);
    expect(tiers.slice(3, 6).every((x) => x === 2)).toBe(true);
    expect(tiers.slice(6, 9).every((x) => x === 3)).toBe(true);
    expect(tiers.slice(9, 12).every((x) => x === 4)).toBe(true);
    expect(tiers.slice(12, 15).every((x) => x === 5)).toBe(true);
  });
});
