import { YARD } from './field';
import type { Vec3 } from './types';

/**
 * Return Yards for a Return that ended at `endSpot` after a catch at `catchSpot`: the downfield
 * (+z) distance between them in yards, rounded to the nearest whole yard with exact halves
 * rounding downfield (Math.round). Negative when the Return ended behind the catch spot. Every
 * end condition after a catch (Tackle, out of bounds, touchdown) scores through this.
 */
export function returnYards(catchSpot: Vec3, endSpot: Vec3): number {
  const yards = Math.round((endSpot.z - catchSpot.z) / YARD);
  return yards === 0 ? 0 : yards; // never -0
}
