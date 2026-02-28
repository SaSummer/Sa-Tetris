import type { BrushDef } from './types';

export interface BrushPlacement {
  x: number;
  y: number;
  rotationStep: 0 | 1 | 2 | 3;
}

export interface CellPoint {
  x: number;
  y: number;
}

export function createGrid(width: number, height: number): Uint8Array {
  return new Uint8Array(width * height);
}

export function applyBrushToGrid(
  grid: Uint8Array,
  width: number,
  height: number,
  brush: BrushDef,
  placement: BrushPlacement,
): void {
  const cells = getBrushCells(brush, placement);

  for (const cell of cells) {
    if (cell.x < 0 || cell.y < 0 || cell.x >= width || cell.y >= height) {
      continue;
    }
    const index = cell.y * width + cell.x;
    grid[index] = Math.min(255, grid[index] + 1);
  }
}

export function eraseBrushFromGrid(
  grid: Uint8Array,
  width: number,
  height: number,
  brush: BrushDef,
  placement: BrushPlacement,
): void {
  const cells = getBrushCells(brush, placement);

  for (const cell of cells) {
    if (cell.x < 0 || cell.y < 0 || cell.x >= width || cell.y >= height) {
      continue;
    }
    const index = cell.y * width + cell.x;
    if (grid[index] > 0) {
      grid[index] -= 1;
    }
  }
}

export function getBrushCells(brush: BrushDef, placement: BrushPlacement): CellPoint[] {
  const result: CellPoint[] = [];
  const cx = Math.floor(brush.maskWidth / 2);
  const cy = Math.floor(brush.maskHeight / 2);

  for (let by = 0; by < brush.maskHeight; by += 1) {
    for (let bx = 0; bx < brush.maskWidth; bx += 1) {
      const idx = by * brush.maskWidth + bx;
      if (brush.shapeMask[idx] === 0) {
        continue;
      }

      const ox = bx - cx;
      const oy = by - cy;
      const rotated = rotateOffset(ox, oy, placement.rotationStep);
      result.push({
        x: placement.x + rotated.x,
        y: placement.y + rotated.y,
      });
    }
  }

  return result;
}

function rotateOffset(x: number, y: number, rotationStep: 0 | 1 | 2 | 3): CellPoint {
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
