export type ColorLayer = 0 | 1 | 2 | 3;

export interface BrushDef {
  id: string;
  shapeMask: Uint8Array;
  maskWidth: number;
  maskHeight: number;
  defaultScale: number;
}

export interface LeafStock {
  leafId: string;
  count: number;
}

export interface SolutionPlacement {
  leafId: string;
  x: number;
  y: number;
  rotationStep: 0 | 1 | 2 | 3;
}

export interface DifficultyMeta {
  tier: 1 | 2 | 3 | 4 | 5;
  shapeComplexity: number;
  precisionDemand: number;
  rotationDemand: number;
  layerDemand: number;
  brushEntropy: number;
  expectedSolveSec: number;
  targetDifficultyScore: number;
}

export interface LevelDef {
  id: string;
  name: string;
  targetMask: Uint8Array;
  targetLayerMask: Uint8Array;
  width: number;
  height: number;
  leafInventory: LeafStock[];
  solutionPlacements: SolutionPlacement[];
  passThreshold: {
    targetCoverage: number;
    layerMatch: number;
  };
  quoteId: string;
  difficulty: DifficultyMeta;
}

export interface ScoreResult {
  targetCoverage: number;
  layerMatch: number;
  overflowRate: number;
  remainingUnits: number;
  totalUnits: number;
  passed: boolean;
  stars: 1 | 2 | 3;
}

export interface SaveData {
  unlockedLevel: number;
  bestStarsByLevel: Record<string, 1 | 2 | 3>;
  updatedAt: string;
}

export interface QuoteDef {
  id: string;
  reflection: string;
  quote: string;
  author: string;
  source: string;
}

export interface DifficultyCheckResult {
  monotonicSegmentAverages: boolean;
  boundaryDropWithinTolerance: boolean;
  endToStartRatioMet: boolean;
  expectedTimeCurveMet: boolean;
  warnings: string[];
}
