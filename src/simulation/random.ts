/** A deterministic pseudo-random sequence of numbers in [0, 1). */
export type Random = () => number;

/** Mulberry32: small, fast and deterministic for a given 32-bit seed. */
export function createRandom(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value drawn uniformly from [min, max]. */
export function between(random: Random, range: { readonly min: number; readonly max: number }): number {
  return range.min + (range.max - range.min) * random();
}
