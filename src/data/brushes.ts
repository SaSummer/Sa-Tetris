import type { BrushDef } from '../core/types';

function maskFromPattern(pattern: string[]): Uint8Array {
  const width = pattern[0].length;
  const height = pattern.length;
  const mask = new Uint8Array(width * height);

  for (let y = 0; y < height; y += 1) {
    const row = pattern[y];
    for (let x = 0; x < width; x += 1) {
      if (row[x] === '1') {
        mask[y * width + x] = 1;
      }
    }
  }

  return mask;
}

function piece(id: string, pattern: string[]): BrushDef {
  return {
    id,
    shapeMask: maskFromPattern(pattern),
    maskWidth: pattern[0].length,
    maskHeight: pattern.length,
    defaultScale: 1,
  };
}

export const brushes: BrushDef[] = [
  piece('leaf-i3', ['111']),
  piece('leaf-l3', ['10', '10', '11']),
  piece('leaf-o2', ['11', '11']),
  piece('leaf-t4', ['111', '010']),
  piece('leaf-z4', ['110', '011']),
  piece('leaf-j4', ['01', '01', '11']),
  piece('leaf-i4', ['1111']),
];

export function getBrushById(brushId: string): BrushDef {
  const brush = brushes.find((item) => item.id === brushId);
  if (!brush) {
    throw new Error(`Brush not found: ${brushId}`);
  }
  return brush;
}

export function getBrushCellCount(brushId: string): number {
  const brush = getBrushById(brushId);
  let count = 0;
  for (let i = 0; i < brush.shapeMask.length; i += 1) {
    if (brush.shapeMask[i] > 0) {
      count += 1;
    }
  }
  return count;
}
