import type { BestReturnStore } from '../../src/simulation';

export function createInMemoryBestReturnStore(initial: number | null = null): BestReturnStore {
  let best = initial;
  return {
    load: () => best,
    save: (returnYards) => {
      best = returnYards;
    },
  };
}
