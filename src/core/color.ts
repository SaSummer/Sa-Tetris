import type { ColorLayer } from './types';

export function toDisplayLayer(layer: number): ColorLayer {
  if (layer <= 0) {
    return 0;
  }
  if (layer === 1) {
    return 1;
  }
  if (layer === 2) {
    return 2;
  }
  return 3;
}

export function layerToHex(layer: ColorLayer): number {
  switch (layer) {
    case 0:
      return 0x000000;
    case 1:
      return 0x8ecf72;
    case 2:
      return 0x3f8a4f;
    case 3:
      return 0x3d72d6;
    default:
      return 0x000000;
  }
}
