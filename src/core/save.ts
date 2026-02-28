import type { SaveData } from './types';

const SAVE_KEY = 'fourseasons-save-v1';

export function loadSave(): SaveData {
  const fallback: SaveData = {
    unlockedLevel: 1,
    bestStarsByLevel: {},
    updatedAt: new Date().toISOString(),
  };

  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      unlockedLevel: Math.max(1, parsed.unlockedLevel ?? 1),
      bestStarsByLevel: parsed.bestStarsByLevel ?? {},
      updatedAt: parsed.updatedAt ?? fallback.updatedAt,
    };
  } catch {
    return fallback;
  }
}

export function persistSave(save: SaveData): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

export function updateLevelProgress(
  save: SaveData,
  levelId: string,
  levelNumber: number,
  stars: 1 | 2 | 3,
): SaveData {
  const prev = save.bestStarsByLevel[levelId] ?? 0;
  const nextStars = (Math.max(prev, stars) as 1 | 2 | 3);
  return {
    unlockedLevel: Math.max(save.unlockedLevel, levelNumber + 1),
    bestStarsByLevel: {
      ...save.bestStarsByLevel,
      [levelId]: nextStars,
    },
    updatedAt: new Date().toISOString(),
  };
}
